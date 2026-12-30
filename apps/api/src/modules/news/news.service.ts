import crypto from 'node:crypto';
import { getDatabaseStatus } from '../../database/connection.js';
import { cacheDelete, cacheGetJson, cacheSetJson } from '../../database/redis.js';
import { HttpErrors } from '../../utils/apiError.js';
import { getAiProvider } from '../ai-providers/provider.factory.js';
import { loadAllIpoRecords } from '../ipo/ipo.service.js';
import { dispatchNotification } from '../notifications/notification.service.js';
import { recordProviderCall } from '../reliability/providerTelemetry.js';
import {
  NewsArticleModel,
  NewsIngestionRunModel,
  NewsSourceFeedModel,
  type NewsAiAnalysis,
  type NewsArticleCategory,
  type NewsArticleDoc,
  type NewsIngestionRunDoc,
  type NewsSentiment,
  type NewsSourceFeedDoc,
} from './news.model.js';
import {
  classifyNewsRuleBased,
  computeNewsFingerprint,
  matchArticleToIpo,
  parseRssOrAtomFeed,
} from './news.parser.js';

const CACHE_TTL_SEC = 180;
const OVERVIEW_KEY = 'ipovista:news:overview';

const DEFAULT_FEEDS: Array<Omit<NewsSourceFeedDoc, 'lastFetchedAt' | 'lastError' | 'totalInserted' | 'consecutiveFailures' | 'updatedAt'>> = [
  {
    _id: 'feed-google-ipo',
    name: 'Google News — India IPO',
    feedUrl: 'https://news.google.com/rss/search?q=India+IPO+NSE+BSE&hl=en-IN&gl=IN&ceid=IN:en',
    feedType: 'GOOGLE_NEWS_RSS',
    enabled: true,
  },
  {
    _id: 'feed-google-sebi',
    name: 'Google News — SEBI DRHP & RHP',
    feedUrl: 'https://news.google.com/rss/search?q=SEBI+DRHP+OR+RHP+IPO+India&hl=en-IN&gl=IN&ceid=IN:en',
    feedType: 'SEBI_RSS',
    enabled: true,
  },
  {
    _id: 'feed-et-markets',
    name: 'Economic Times — Markets RSS',
    feedUrl: 'https://economictimes.indiatimes.com/markets/ipos/fpos/rssfeeds/14655708.cms',
    feedType: 'PUBLIC_RSS',
    enabled: true,
  },
];

// In-memory fallbacks for offline dev / unit tests only
const memArticles = new Map<string, NewsArticleDoc>();
const memFeeds = new Map<string, NewsSourceFeedDoc>(
  DEFAULT_FEEDS.map((f) => [
    f._id,
    {
      ...f,
      lastFetchedAt: null,
      lastError: null,
      totalInserted: 0,
      consecutiveFailures: 0,
      updatedAt: new Date().toISOString(),
    },
  ])
);
const memRuns: NewsIngestionRunDoc[] = [];

function isDbConnected(): boolean {
  return getDatabaseStatus().connected;
}

export async function invalidateNewsCache(): Promise<void> {
  await cacheDelete(OVERVIEW_KEY);
}

function toArticleDto(doc: NewsArticleDoc) {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

async function ensureDefaultFeeds(): Promise<NewsSourceFeedDoc[]> {
  if (!isDbConnected()) return Array.from(memFeeds.values());
  const existing = await NewsSourceFeedModel.find().lean<NewsSourceFeedDoc[]>();
  const existingIds = new Set(existing.map((e) => e._id));
  const now = new Date().toISOString();
  for (const def of DEFAULT_FEEDS) {
    if (!existingIds.has(def._id)) {
      await NewsSourceFeedModel.create({
        ...def,
        lastFetchedAt: null,
        lastError: null,
        totalInserted: 0,
        consecutiveFailures: 0,
        updatedAt: now,
      });
    }
  }
  return NewsSourceFeedModel.find().sort({ _id: 1 }).lean<NewsSourceFeedDoc[]>();
}

async function fetchXmlWithRetry(url: string, retries = 1): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const startedAt = Date.now();
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'IPOVISTA-Research/1.0 (+https://ipo-roan.vercel.app)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
        signal: controller.signal,
      });
      recordProviderCall({
        id: 'news-rss-feeds',
        name: 'Public IPO News RSS Feeds',
        category: 'News Intelligence',
        ok: res.ok,
        durationMs: Date.now() - startedAt,
      });
      if (!res.ok) throw new Error(`RSS feed returned HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
      recordProviderCall({
        id: 'news-rss-feeds',
        name: 'Public IPO News RSS Feeds',
        category: 'News Intelligence',
        ok: false,
        durationMs: Date.now() - startedAt,
      });
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('RSS fetch failed.');
}

async function saveArticleIfUnique(doc: NewsArticleDoc): Promise<boolean> {
  if (isDbConnected()) {
    const exists = await NewsArticleModel.findOne({ fingerprint: doc.fingerprint }).lean();
    if (exists) return false;
    await NewsArticleModel.create(doc);
    return true;
  }
  for (const row of memArticles.values()) {
    if (row.fingerprint === doc.fingerprint) return false;
  }
  memArticles.set(doc._id, doc);
  return true;
}

/**
 * Dispatches deduplicated notifications for high-importance / negative regulatory news.
 */
function notifyIfMaterial(article: NewsArticleDoc, targetUserId?: string): void {
  if (!targetUserId) return;
  const isMaterial =
    article.effectiveImportance >= 8 ||
    (article.effectiveSentiment === 'NEGATIVE' && article.ruleClassification.financialImpact === 'HIGH');
  if (!isMaterial) return;
  dispatchNotification({
    userId: targetUserId,
    category: 'WATCHLIST_UPDATE',
    title: article.effectiveSentiment === 'NEGATIVE' ? `Risk Alert: ${article.companyName ?? 'IPO Market'}` : `Key IPO Update: ${article.companyName ?? 'IPO Market'}`,
    message: article.headline,
    ipoSlug: article.ipoSlug,
    priority: article.effectiveImportance >= 8 ? 'HIGH' : 'NORMAL',
    source: article.publisher,
    dedupeKey: `news-alert-${article.fingerprint}`,
  });
}

export async function ingestNewsFeeds(options: {
  ipoSlug?: string;
  actorId?: string;
  notifyUserId?: string;
} = {}) {
  const [{ records: ipos }, feeds] = await Promise.all([
    loadAllIpoRecords(),
    ensureDefaultFeeds(),
  ]);

  const targets: Array<{ feed: NewsSourceFeedDoc; url: string; query: string | null; hintSlug?: string }> = [];

  if (options.ipoSlug) {
    const ipo = ipos.find((i) => i.slug.toLowerCase() === options.ipoSlug!.toLowerCase());
    if (!ipo) throw HttpErrors.notFound(`IPO "${options.ipoSlug}" not found.`);
    const cleanName = ipo.companyName.replace(/\b(limited|ltd\.?)\b/gi, '').trim();
    const q = `${cleanName} IPO India`;
    targets.push({
      feed: feeds[0] ?? {
        _id: 'feed-google-ipo',
        name: 'Google News — Company Search',
        feedUrl: '',
        feedType: 'GOOGLE_NEWS_RSS',
        enabled: true,
        lastFetchedAt: null,
        lastError: null,
        totalInserted: 0,
        consecutiveFailures: 0,
        updatedAt: new Date().toISOString(),
      },
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`,
      query: q,
      hintSlug: ipo.slug,
    });
  } else {
    for (const feed of feeds) {
      if (feed.enabled) targets.push({ feed, url: feed.feedUrl, query: null });
    }
  }

  let totalFetched = 0;
  let totalInserted = 0;
  let totalDuplicates = 0;
  const runs: NewsIngestionRunDoc[] = [];

  for (const target of targets) {
    const startedAtMs = Date.now();
    const startedAt = new Date(startedAtMs).toISOString();
    let fetchedCount = 0;
    let insertedCount = 0;
    let duplicateCount = 0;
    let errorMessage: string | null = null;

    try {
      const xml = await fetchXmlWithRetry(target.url, 1);
      const parsed = parseRssOrAtomFeed(xml, target.feed.name).slice(0, 30);
      fetchedCount = parsed.length;

      for (const item of parsed) {
        const fingerprint = computeNewsFingerprint(item.headline, item.canonicalUrl);
        const matchedIpo = matchArticleToIpo(item.headline, item.excerpt, ipos, target.hintSlug);
        const rule = classifyNewsRuleBased(item.headline, item.excerpt);
        const now = new Date().toISOString();
        const doc: NewsArticleDoc = {
          _id: `nws-${crypto.randomUUID().slice(0, 10)}`,
          headline: item.headline,
          publisher: item.publisher,
          canonicalUrl: item.canonicalUrl,
          publishedAt: item.publishedAt,
          companyName: matchedIpo?.companyName ?? null,
          ipoSlug: matchedIpo?.slug ?? null,
          ipoCategory: matchedIpo?.category ?? null,
          sector: matchedIpo?.industry ?? null,
          articleCategory: rule.category,
          excerpt: item.excerpt,
          sourceFeedId: target.feed._id,
          ingestedAt: now,
          fingerprint,
          processingStatus: 'RULE_CLASSIFIED',
          ruleClassification: rule,
          aiAnalysis: null,
          effectiveSentiment: rule.sentiment,
          effectiveImportance: rule.importance,
          updatedAt: now,
        };

        const inserted = await saveArticleIfUnique(doc);
        if (inserted) {
          insertedCount += 1;
          notifyIfMaterial(doc, options.notifyUserId);
        } else {
          duplicateCount += 1;
        }
      }

      if (isDbConnected()) {
        await NewsSourceFeedModel.findByIdAndUpdate(target.feed._id, {
          $set: { lastFetchedAt: new Date().toISOString(), lastError: null, consecutiveFailures: 0, updatedAt: new Date().toISOString() },
          $inc: { totalInserted: insertedCount },
        });
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Feed ingestion failed';
      if (isDbConnected()) {
        await NewsSourceFeedModel.findByIdAndUpdate(target.feed._id, {
          $set: { lastError: errorMessage, updatedAt: new Date().toISOString() },
          $inc: { consecutiveFailures: 1 },
        });
      }
    }

    const run: NewsIngestionRunDoc = {
      _id: `run-${crypto.randomUUID().slice(0, 10)}`,
      sourceFeedId: target.feed._id,
      sourceName: target.feed.name,
      query: target.query,
      fetchedCount,
      insertedCount,
      duplicateCount,
      errorMessage,
      durationMs: Date.now() - startedAtMs,
      startedAt,
      finishedAt: new Date().toISOString(),
    };
    if (isDbConnected()) await NewsIngestionRunModel.create(run);
    else memRuns.unshift(run);

    runs.push(run);
    totalFetched += fetchedCount;
    totalInserted += insertedCount;
    totalDuplicates += duplicateCount;
  }

  await invalidateNewsCache();
  return { totalFetched, totalInserted, totalDuplicates, runs };
}

async function loadAllArticles(): Promise<NewsArticleDoc[]> {
  if (isDbConnected()) {
    return NewsArticleModel.find().sort({ publishedAt: -1 }).limit(400).lean<NewsArticleDoc[]>();
  }
  return Array.from(memArticles.values()).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function getNewsOverview() {
  const cached = await cacheGetJson<Record<string, unknown>>(OVERVIEW_KEY);
  if (cached) return cached;

  const [articles, ipoData] = await Promise.all([loadAllArticles(), loadAllIpoRecords()]);
  const logoBySlug = new Map(ipoData.records.map((r) => [r.slug.toLowerCase(), r.logoUrl ?? null]));

  const positiveCount = articles.filter((a) => a.effectiveSentiment === 'POSITIVE').length;
  const negativeCount = articles.filter((a) => a.effectiveSentiment === 'NEGATIVE').length;
  const neutralCount = articles.filter((a) => a.effectiveSentiment === 'NEUTRAL').length;
  const highImportanceCount = articles.filter((a) => a.effectiveImportance >= 7).length;

  const byIpo = new Map<string, { slug: string; companyName: string; count: number; negative: number; positive: number; logoUrl: string | null }>();
  const bySector = new Map<string, number>();
  for (const a of articles) {
    if (a.ipoSlug && a.companyName) {
      const cur = byIpo.get(a.ipoSlug) ?? {
        slug: a.ipoSlug,
        companyName: a.companyName,
        count: 0,
        negative: 0,
        positive: 0,
        logoUrl: logoBySlug.get(a.ipoSlug) ?? null,
      };
      cur.count += 1;
      if (a.effectiveSentiment === 'NEGATIVE') cur.negative += 1;
      if (a.effectiveSentiment === 'POSITIVE') cur.positive += 1;
      byIpo.set(a.ipoSlug, cur);
    }
    const sec = a.sector || 'General IPO';
    bySector.set(sec, (bySector.get(sec) ?? 0) + 1);
  }

  const trendingCompanies = Array.from(byIpo.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const sectorBreakdown = Array.from(bySector.entries())
    .map(([sector, count]) => ({ sector, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const payload = {
    counts: {
      total: articles.length,
      positive: positiveCount,
      negative: negativeCount,
      neutral: neutralCount,
      highImportance: highImportanceCount,
      aiAnalyzed: articles.filter((a) => Boolean(a.aiAnalysis)).length,
    },
    sentimentChart: [
      { label: 'Positive', count: positiveCount },
      { label: 'Neutral', count: neutralCount },
      { label: 'Negative', count: negativeCount },
    ],
    sectorBreakdown,
    trendingCompanies,
    disclaimer: 'Article sentiment & AI summaries are informational only — never investment advice. Always verify with original publishers and official filings.',
    updatedAt: new Date().toISOString(),
  };

  await cacheSetJson(OVERVIEW_KEY, payload, CACHE_TTL_SEC);
  return payload;
}

export async function listNewsArticles(params: {
  ipoSlug?: string;
  ipoCategory?: 'MAINBOARD' | 'SME';
  sector?: string;
  sentiment?: NewsSentiment;
  articleCategory?: NewsArticleCategory;
  minImportance?: number;
  search?: string;
  from?: string;
  to?: string;
  sortBy?: 'latest' | 'importance';
  page: number;
  limit: number;
}) {
  const [articles, ipoData] = await Promise.all([loadAllArticles(), loadAllIpoRecords()]);
  const logoBySlug = new Map(ipoData.records.map((r) => [r.slug.toLowerCase(), r.logoUrl ?? null]));
  const q = params.search?.trim().toLowerCase() ?? '';

  const filtered = articles.filter((a) => {
    if (params.ipoSlug && a.ipoSlug !== params.ipoSlug.toLowerCase()) return false;
    if (params.ipoCategory && a.ipoCategory !== params.ipoCategory) return false;
    if (params.sector && (a.sector ?? '').toLowerCase() !== params.sector.toLowerCase()) return false;
    if (params.sentiment && a.effectiveSentiment !== params.sentiment) return false;
    if (params.articleCategory && a.articleCategory !== params.articleCategory) return false;
    if (params.minImportance !== undefined && a.effectiveImportance < params.minImportance) return false;
    if (params.from && a.publishedAt.slice(0, 10) < params.from) return false;
    if (params.to && a.publishedAt.slice(0, 10) > params.to) return false;
    if (q && !a.headline.toLowerCase().includes(q) && !a.publisher.toLowerCase().includes(q) && !(a.companyName ?? '').toLowerCase().includes(q) && !a.excerpt.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (params.sortBy === 'importance') {
      return b.effectiveImportance - a.effectiveImportance || b.publishedAt.localeCompare(a.publishedAt);
    }
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  const total = sorted.length;
  const start = (params.page - 1) * params.limit;
  return {
    items: sorted.slice(start, start + params.limit).map((a) => ({
      ...toArticleDto(a),
      logoUrl: a.ipoSlug ? (logoBySlug.get(a.ipoSlug) ?? null) : null,
    })),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

/**
 * Generates one-time structured AI analysis for an article and permanently caches it in MongoDB.
 * Returns cached analysis immediately on repeat requests (never re-calls LLM unnecessarily).
 */
export async function analyzeNewsArticleOnce(id: string) {
  const article = isDbConnected()
    ? await NewsArticleModel.findById(id).lean<NewsArticleDoc>()
    : memArticles.get(id) ?? null;
  if (!article) throw HttpErrors.notFound('News article not found.');
  if (article.aiAnalysis) {
    return { article: toArticleDto(article), cached: true };
  }

  const provider = getAiProvider();
  if (!provider.isConfigured()) {
    throw HttpErrors.unavailable('AI provider is not configured on this server.');
  }

  const limitedEvidence = article.excerpt.length < 60;
  const systemPrompt =
    'You are an institutional IPO research analyst. Return ONLY valid JSON with keys: ' +
    'summary (string, <= 2 concise sentences), sentiment ("POSITIVE"|"NEGATIVE"|"NEUTRAL"), ' +
    'importance (integer 1-10), financialImpact ("LOW"|"MEDIUM"|"HIGH"), ' +
    'ipoRelevance ("LOW"|"MEDIUM"|"HIGH"), riskClassification (short string), ' +
    'entities (string array, max 5), keyNumbers (string array, max 5), reasoning (string, <= 2 sentences). ' +
    'Use ONLY evidence present in the headline and excerpt. Do NOT invent facts or give buy/sell advice.';
  const userPrompt = `Headline: ${article.headline}\nPublisher: ${article.publisher}\nExcerpt: ${article.excerpt || '(no excerpt available — headline only)'}\nCompany: ${article.companyName ?? 'Unmatched / General IPO market'}`;

  const resp = await provider.generate({ systemPrompt, userPrompt, maxTokens: 520, jsonMode: true });
  const cleaned = resp.text.trim().replace(/^```json\s*/i, '').replace(/\s*```$/, '');
  const parsed = JSON.parse(cleaned) as Partial<NewsAiAnalysis>;

  const safeSentiment: NewsSentiment =
    parsed.sentiment === 'POSITIVE' || parsed.sentiment === 'NEGATIVE' ? parsed.sentiment : 'NEUTRAL';
  const safeImpact = (v: unknown) => (v === 'HIGH' || v === 'MEDIUM' ? v : 'LOW');
  const safeImp = Math.max(1, Math.min(10, Math.round(Number(parsed.importance) || article.effectiveImportance)));

  const ai: NewsAiAnalysis = {
    summary: String(parsed.summary ?? article.headline).slice(0, 420),
    sentiment: safeSentiment,
    importance: safeImp,
    financialImpact: safeImpact(parsed.financialImpact),
    ipoRelevance: safeImpact(parsed.ipoRelevance),
    riskClassification: String(parsed.riskClassification ?? 'Standard Disclosure').slice(0, 80),
    entities: Array.isArray(parsed.entities) ? parsed.entities.slice(0, 5).map(String) : [],
    keyNumbers: Array.isArray(parsed.keyNumbers) ? parsed.keyNumbers.slice(0, 5).map(String) : [],
    reasoning: String(parsed.reasoning ?? 'Based solely on the provided headline and excerpt.').slice(0, 400),
    limitedEvidence,
    provider: resp.provider,
    model: resp.model,
    analyzedAt: new Date().toISOString(),
  };

  const now = new Date().toISOString();
  const updated: NewsArticleDoc = {
    ...article,
    aiAnalysis: ai,
    processingStatus: 'AI_ANALYZED',
    effectiveSentiment: ai.sentiment,
    effectiveImportance: ai.importance,
    updatedAt: now,
  };

  if (isDbConnected()) {
    await NewsArticleModel.findByIdAndUpdate(id, {
      $set: {
        aiAnalysis: ai,
        processingStatus: 'AI_ANALYZED',
        effectiveSentiment: ai.sentiment,
        effectiveImportance: ai.importance,
        updatedAt: now,
      },
    });
  } else {
    memArticles.set(id, updated);
  }

  await invalidateNewsCache();
  return { article: toArticleDto(updated), cached: false };
}

export async function listNewsSources() {
  return ensureDefaultFeeds();
}

export async function toggleNewsSource(id: string, enabled: boolean) {
  if (isDbConnected()) {
    const updated = await NewsSourceFeedModel.findByIdAndUpdate(
      id,
      { $set: { enabled, updatedAt: new Date().toISOString() } },
      { new: true }
    ).lean<NewsSourceFeedDoc>();
    if (!updated) throw HttpErrors.notFound('News source feed not found.');
    return updated;
  }
  const existing = memFeeds.get(id);
  if (!existing) throw HttpErrors.notFound('News source feed not found.');
  existing.enabled = enabled;
  existing.updatedAt = new Date().toISOString();
  return existing;
}

export async function listIngestionRuns(limit = 20) {
  if (isDbConnected()) {
    return NewsIngestionRunModel.find().sort({ startedAt: -1 }).limit(limit).lean<NewsIngestionRunDoc[]>();
  }
  return memRuns.slice(0, limit);
}

export async function updateArticleAssociation(
  id: string,
  patch: Partial<{ ipoSlug: string | null; companyName: string | null; articleCategory: NewsArticleCategory; effectiveSentiment: NewsSentiment }>
) {
  const now = new Date().toISOString();
  if (isDbConnected()) {
    const updated = await NewsArticleModel.findByIdAndUpdate(
      id,
      { $set: { ...patch, updatedAt: now } },
      { new: true }
    ).lean<NewsArticleDoc>();
    if (!updated) throw HttpErrors.notFound('News article not found.');
    await invalidateNewsCache();
    return toArticleDto(updated);
  }
  const existing = memArticles.get(id);
  if (!existing) throw HttpErrors.notFound('News article not found.');
  Object.assign(existing, patch, { updatedAt: now });
  await invalidateNewsCache();
  return toArticleDto(existing);
}

export async function deleteNewsArticle(id: string) {
  if (isDbConnected()) {
    const deleted = await NewsArticleModel.findByIdAndDelete(id).lean();
    if (!deleted) throw HttpErrors.notFound('News article not found.');
  } else if (!memArticles.delete(id)) {
    throw HttpErrors.notFound('News article not found.');
  }
  await invalidateNewsCache();
  return { deleted: true };
}
