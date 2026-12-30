import crypto from 'node:crypto';
import type { IpoRecord } from '@ipovista/shared-types';
import type {
  NewsArticleCategory,
  NewsImpactLevel,
  NewsRuleClassification,
  NewsSentiment,
} from './news.model.js';

export interface ParsedFeedItem {
  headline: string;
  publisher: string;
  canonicalUrl: string;
  publishedAt: string; // ISO
  excerpt: string;
}

const STRIP_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'oc',
  'gclid',
  'fbclid',
]);

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function extractAtomLink(block: string): string {
  const m = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (m) return decodeXmlEntities(m[1]);
  return extractTag(block, 'link');
}

export function canonicalizeNewsUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return rawUrl.trim();
    for (const key of Array.from(u.searchParams.keys())) {
      if (STRIP_QUERY_PARAMS.has(key.toLowerCase())) u.searchParams.delete(key);
    }
    u.hash = '';
    const str = u.toString();
    return str.endsWith('/') && u.pathname.length > 1 ? str.slice(0, -1) : str;
  } catch {
    return rawUrl.trim();
  }
}

export function computeNewsFingerprint(headline: string, canonicalUrl: string): string {
  const normTitle = headline
    .toLowerCase()
    .replace(/\s+-\s+[^-]+$/, '') // strip trailing " - Publisher" suffix in Google News
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return crypto
    .createHash('sha256')
    .update(`${normTitle}|${canonicalUrl.toLowerCase().trim()}`)
    .digest('hex')
    .slice(0, 32);
}

/**
 * Parses RSS 2.0 (<item>) and Atom (<entry>) XML without external dependencies.
 * Strictly truncates excerpts to 400 chars so full copyrighted articles are never stored.
 */
export function parseRssOrAtomFeed(xml: string, defaultPublisher = 'Financial News'): ParsedFeedItem[] {
  const items: ParsedFeedItem[] = [];
  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const entryMatches = itemMatches.length === 0 ? (xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? []) : [];
  const blocks = itemMatches.length > 0 ? itemMatches : entryMatches;

  for (const block of blocks) {
    let headline = extractTag(block, 'title');
    if (!headline) continue;

    let publisher = extractTag(block, 'source') || defaultPublisher;
    // Google News titles often end with " - Publisher Name"
    const tailDash = headline.match(/\s+-\s+([^-]{2,55})$/);
    if (tailDash && (!extractTag(block, 'source') || publisher === defaultPublisher)) {
      publisher = tailDash[1].trim();
      headline = headline.slice(0, tailDash.index).trim();
    }

    const rawLink = itemMatches.length > 0 ? extractTag(block, 'link') : extractAtomLink(block);
    if (!rawLink || !/^https?:\/\//i.test(rawLink)) continue;

    const rawDate = extractTag(block, 'pubDate') || extractTag(block, 'published') || extractTag(block, 'updated');
    const parsedDate = rawDate ? Date.parse(rawDate) : NaN;
    const publishedAt = Number.isNaN(parsedDate) ? new Date().toISOString() : new Date(parsedDate).toISOString();

    const rawDesc = extractTag(block, 'description') || extractTag(block, 'summary');
    const cleanedExcerpt = rawDesc
      .replace(new RegExp(headline.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 400);

    items.push({
      headline: headline.slice(0, 260),
      publisher: publisher.slice(0, 100),
      canonicalUrl: canonicalizeNewsUrl(rawLink),
      publishedAt,
      excerpt: cleanedExcerpt,
    });
  }

  return items;
}

const GENERIC_COMPANY_WORDS = new Set([
  'limited',
  'ltd',
  'india',
  'indian',
  'pvt',
  'private',
  'technologies',
  'technology',
  'industries',
  'industry',
  'engineering',
  'corporation',
  'corp',
  'group',
  'holdings',
  'enterprises',
  'international',
  'services',
  'solutions',
  'chemicals',
  'energy',
  'finance',
  'capital',
  'global',
]);

/**
 * Matches a news headline/excerpt to the best IPO record in the database.
 */
export function matchArticleToIpo(
  headline: string,
  excerpt: string,
  ipos: IpoRecord[],
  hintSlug?: string | null
): IpoRecord | null {
  if (hintSlug) {
    const exact = ipos.find((i) => i.slug.toLowerCase() === hintSlug.toLowerCase());
    if (exact) return exact;
  }

  const text = `${headline} ${excerpt}`.toLowerCase();
  let best: { ipo: IpoRecord; score: number } | null = null;

  for (const ipo of ipos) {
    let score = 0;
    const fullClean = ipo.companyName
      .toLowerCase()
      .replace(/\b(limited|ltd\.?|private|pvt\.?)\b/g, '')
      .trim();

    if (fullClean.length >= 4 && text.includes(fullClean)) {
      score += 10;
    } else {
      const tokens = fullClean
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4 && !GENERIC_COMPANY_WORDS.has(t));
      const hits = tokens.filter((t) => new RegExp(`\\b${t}\\b`, 'i').test(text)).length;
      if (tokens.length > 0 && hits === tokens.length && hits >= 2) score += 8;
      else if (tokens.length === 1 && hits === 1 && tokens[0].length >= 5) score += 6;
    }

    if (ipo.symbol && ipo.symbol.length >= 4 && new RegExp(`\\b${ipo.symbol}\\b`, 'i').test(text)) {
      score += 7;
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { ipo, score };
    }
  }

  return best && best.score >= 6 ? best.ipo : null;
}

/**
 * Transparent rule-based News Impact Engine.
 * Clearly separates article sentiment from actual financial impact — never investment advice.
 */
export function classifyNewsRuleBased(headline: string, excerpt: string): NewsRuleClassification {
  const text = `${headline} ${excerpt}`.toLowerCase();
  const matchedSignals: string[] = [];

  let sentiment: NewsSentiment = 'NEUTRAL';
  let importance = 5;
  let financialImpact: NewsImpactLevel = 'LOW';
  let ipoRelevance: NewsImpactLevel = 'MEDIUM';
  let category: NewsArticleCategory = 'IPO_UPDATE';
  let riskTag: string | null = null;

  // High-risk regulatory & governance signals
  if (/(sebi\s+(probe|ban|notice|penalty|order|inquiry)|investigation|fraud|default|scam|raids?|penalty)/i.test(text)) {
    matchedSignals.push('Regulatory / investigation risk');
    sentiment = 'NEGATIVE';
    importance = 9;
    financialImpact = 'HIGH';
    category = 'REGULATORY';
    riskTag = 'REGULATORY_RISK';
  } else if (/(auditor\s+resign|cfo\s+resign|ceo\s+resign|director\s+resign|resigns?)/i.test(text)) {
    matchedSignals.push('Leadership / auditor change');
    sentiment = 'NEGATIVE';
    importance = 8;
    financialImpact = 'HIGH';
    category = 'MANAGEMENT_CHANGE';
    riskTag = 'GOVERNANCE_RISK';
  } else if (/(debt\s+restructur|loss\s+widens?|net\s+loss|downgrade|delay(ed|s)?\s+ipo|withdraws?\s+ipo|cut(s|ting)?\s+price)/i.test(text)) {
    matchedSignals.push('Financial / IPO pressure');
    sentiment = 'NEGATIVE';
    importance = 7;
    financialImpact = 'MEDIUM';
    riskTag = 'FINANCIAL_PRESSURE';
  } else if (/(revenue\s+(jumps?|soars?|surges?|rises?|grows?|doubles?)|profit\s+(jumps?|surges?|rises?|grows?)|q[1-4]\s+results?|fy\d{2}\s+results?|order\s+book)/i.test(text)) {
    matchedSignals.push('Financial growth / earnings');
    sentiment = 'POSITIVE';
    importance = 7;
    financialImpact = 'HIGH';
    category = 'FINANCIAL_RESULTS';
  } else if (/(new\s+(plant|facility|contract|order|deal)|expansion|acquisition|bags?\s+order|wins?\s+order|partnership|launches?)/i.test(text)) {
    matchedSignals.push('Business expansion / order win');
    sentiment = 'POSITIVE';
    importance = 6;
    financialImpact = 'MEDIUM';
    category = 'BUSINESS_EXPANSION';
  } else if (/(drhp|rhp|draft\s+papers?|sebi\s+approv|price\s+band|opens?\s+for\s+sub|oversubscrib|subscribed|anchor\s+investor|allotment|listing\s+debut|lists?\s+at)/i.test(text)) {
    matchedSignals.push('Core IPO milestone');
    category = 'IPO_UPDATE';
    importance = /(drhp|rhp|price\s+band|lists?\s+at|oversubscrib)/i.test(text) ? 7 : 6;
    ipoRelevance = 'HIGH';
    financialImpact = /(oversubscrib|lists?\s+at)/i.test(text) ? 'MEDIUM' : 'LOW';
    if (/(strong\s+debut|bumper\s+listing|oversubscrib|premium\s+debut|surges?\s+on\s+debut)/i.test(text)) {
      sentiment = 'POSITIVE';
    } else if (/(weak\s+debut|discount\s+listing|slumps?\s+on\s+debut|muted\s+listing)/i.test(text)) {
      sentiment = 'NEGATIVE';
    }
  } else if (/(appoints?|named\s+ceo|new\s+cfo|board\s+approves?)/i.test(text)) {
    matchedSignals.push('Corporate / management update');
    category = 'MANAGEMENT_CHANGE';
    importance = 5;
  } else if (/(sebi|rbi|regulation|compliance|guideline)/i.test(text)) {
    matchedSignals.push('Regulatory update');
    category = 'REGULATORY';
    importance = 6;
  } else {
    category = 'MARKET_SENTIMENT';
    ipoRelevance = 'LOW';
    importance = 4;
  }

  return {
    sentiment,
    importance,
    financialImpact,
    ipoRelevance,
    category,
    riskTag,
    matchedSignals,
    reasoning:
      matchedSignals.length > 0
        ? `Rule match: ${matchedSignals.join(', ')}. Informational signal only — not investment advice.`
        : 'No high-impact keywords detected in headline or excerpt.',
  };
}
