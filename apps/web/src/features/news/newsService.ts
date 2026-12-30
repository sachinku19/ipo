import { apiGet, apiMutate } from '../../lib/apiClient';

export type NewsSentiment = 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
export type NewsImpactLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type NewsArticleCategory =
  | 'IPO_UPDATE'
  | 'FINANCIAL_RESULTS'
  | 'REGULATORY'
  | 'BUSINESS_EXPANSION'
  | 'MANAGEMENT_CHANGE'
  | 'MATERIAL_ANNOUNCEMENT'
  | 'MARKET_SENTIMENT';

export interface NewsArticleItem {
  id: string;
  headline: string;
  publisher: string;
  canonicalUrl: string;
  publishedAt: string;
  companyName: string | null;
  ipoSlug: string | null;
  logoUrl?: string | null;
  ipoCategory: 'MAINBOARD' | 'SME' | null;
  sector: string | null;
  articleCategory: NewsArticleCategory;
  excerpt: string;
  processingStatus: string;
  effectiveSentiment: NewsSentiment;
  effectiveImportance: number;
  ruleClassification: {
    sentiment: NewsSentiment;
    importance: number;
    financialImpact: NewsImpactLevel;
    ipoRelevance: NewsImpactLevel;
    category: NewsArticleCategory;
    riskTag: string | null;
    matchedSignals: string[];
    reasoning: string;
  };
  aiAnalysis: {
    summary: string;
    sentiment: NewsSentiment;
    importance: number;
    financialImpact: NewsImpactLevel;
    ipoRelevance: NewsImpactLevel;
    riskClassification: string;
    entities: string[];
    keyNumbers: string[];
    reasoning: string;
    limitedEvidence: boolean;
    provider: string;
    model: string;
    analyzedAt: string;
  } | null;
}

export interface NewsOverview {
  counts: {
    total: number;
    positive: number;
    negative: number;
    neutral: number;
    highImportance: number;
    aiAnalyzed: number;
  };
  sentimentChart: Array<{ label: string; count: number }>;
  sectorBreakdown: Array<{ sector: string; count: number }>;
  trendingCompanies: Array<{
    slug: string;
    companyName: string;
    count: number;
    negative: number;
    positive: number;
    logoUrl: string | null;
  }>;
  disclaimer: string;
  updatedAt: string;
}

export interface NewsSourceFeed {
  _id: string;
  name: string;
  feedUrl: string;
  feedType: string;
  enabled: boolean;
  lastFetchedAt: string | null;
  lastError: string | null;
  totalInserted: number;
  consecutiveFailures: number;
}

export interface NewsIngestionRun {
  _id: string;
  sourceName: string;
  query: string | null;
  fetchedCount: number;
  insertedCount: number;
  duplicateCount: number;
  errorMessage: string | null;
  durationMs: number;
  startedAt: string;
}

export interface Paginated<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const fetchNewsOverview = (signal?: AbortSignal) =>
  apiGet<NewsOverview>('/news/overview', signal);

export function fetchNewsArticles(
  params: {
    ipoSlug?: string;
    ipoCategory?: string;
    sentiment?: string;
    articleCategory?: string;
    minImportance?: number;
    search?: string;
    sortBy?: 'latest' | 'importance';
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.ipoSlug) qs.set('ipoSlug', params.ipoSlug);
  if (params.ipoCategory) qs.set('ipoCategory', params.ipoCategory);
  if (params.sentiment) qs.set('sentiment', params.sentiment);
  if (params.articleCategory) qs.set('articleCategory', params.articleCategory);
  if (params.minImportance) qs.set('minImportance', String(params.minImportance));
  if (params.search) qs.set('search', params.search);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 15));
  return apiGet<Paginated<NewsArticleItem>>(`/news/articles?${qs.toString()}`, signal);
}

export const fetchIpoNews = (slug: string, signal?: AbortSignal) =>
  apiGet<Paginated<NewsArticleItem>>(`/news/ipo/${encodeURIComponent(slug)}`, signal);

export const analyzeArticleWithAi = (id: string) =>
  apiMutate<{ article: NewsArticleItem; cached: boolean }>('POST', `/news/articles/${encodeURIComponent(id)}/analyze`);

export const triggerNewsIngestion = (ipoSlug?: string) =>
  apiMutate<{ totalFetched: number; totalInserted: number; totalDuplicates: number }>(
    'POST',
    '/news/admin/ingest',
    ipoSlug ? { ipoSlug } : {}
  );

export const fetchNewsSources = (signal?: AbortSignal) =>
  apiGet<NewsSourceFeed[]>('/news/admin/sources', signal);

export const toggleNewsSourceFeed = (id: string, enabled: boolean) =>
  apiMutate<NewsSourceFeed>('PATCH', `/news/admin/sources/${encodeURIComponent(id)}`, { enabled });

export const fetchNewsRuns = (signal?: AbortSignal) =>
  apiGet<NewsIngestionRun[]>('/news/admin/runs', signal);

export const deleteNewsArticleItem = (id: string) =>
  apiMutate<{ deleted: boolean }>('DELETE', `/news/admin/articles/${encodeURIComponent(id)}`);
