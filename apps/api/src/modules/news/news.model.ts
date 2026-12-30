import mongoose, { Schema } from 'mongoose';

export const NEWS_SENTIMENTS = ['POSITIVE', 'NEGATIVE', 'NEUTRAL'] as const;
export type NewsSentiment = (typeof NEWS_SENTIMENTS)[number];

export const NEWS_IMPACTS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type NewsImpactLevel = (typeof NEWS_IMPACTS)[number];

export const NEWS_CATEGORIES = [
  'IPO_UPDATE',
  'FINANCIAL_RESULTS',
  'REGULATORY',
  'BUSINESS_EXPANSION',
  'MANAGEMENT_CHANGE',
  'MATERIAL_ANNOUNCEMENT',
  'MARKET_SENTIMENT',
] as const;
export type NewsArticleCategory = (typeof NEWS_CATEGORIES)[number];

export const NEWS_PROCESSING_STATUSES = [
  'INGESTED',
  'RULE_CLASSIFIED',
  'AI_ANALYZED',
  'FAILED',
] as const;
export type NewsProcessingStatus = (typeof NEWS_PROCESSING_STATUSES)[number];

export interface NewsRuleClassification {
  sentiment: NewsSentiment;
  importance: number; // 1–10
  financialImpact: NewsImpactLevel;
  ipoRelevance: NewsImpactLevel;
  category: NewsArticleCategory;
  riskTag: string | null;
  matchedSignals: string[];
  reasoning: string;
}

export interface NewsAiAnalysis {
  summary: string;
  sentiment: NewsSentiment;
  importance: number; // 1–10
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
}

export interface NewsArticleDoc {
  _id: string;
  headline: string;
  publisher: string;
  canonicalUrl: string;
  publishedAt: string; // ISO
  companyName: string | null;
  ipoSlug: string | null;
  ipoCategory: 'MAINBOARD' | 'SME' | null;
  sector: string | null;
  articleCategory: NewsArticleCategory;
  excerpt: string; // Strictly capped short snippet — never full copyrighted article
  sourceFeedId: string;
  ingestedAt: string;
  fingerprint: string; // SHA-256 unique dedupe hash
  processingStatus: NewsProcessingStatus;
  ruleClassification: NewsRuleClassification;
  aiAnalysis: NewsAiAnalysis | null;
  effectiveSentiment: NewsSentiment;
  effectiveImportance: number;
  updatedAt: string;
}

export interface NewsSourceFeedDoc {
  _id: string;
  name: string;
  feedUrl: string;
  feedType: 'GOOGLE_NEWS_RSS' | 'PUBLIC_RSS' | 'SEBI_RSS';
  enabled: boolean;
  lastFetchedAt: string | null;
  lastError: string | null;
  totalInserted: number;
  consecutiveFailures: number;
  updatedAt: string;
}

export interface NewsIngestionRunDoc {
  _id: string;
  sourceFeedId: string;
  sourceName: string;
  query: string | null;
  fetchedCount: number;
  insertedCount: number;
  duplicateCount: number;
  errorMessage: string | null;
  durationMs: number;
  startedAt: string;
  finishedAt: string;
}

const NewsArticleSchema = new Schema<NewsArticleDoc>(
  {
    _id: { type: String, required: true },
    headline: { type: String, required: true, trim: true },
    publisher: { type: String, required: true, trim: true, index: true },
    canonicalUrl: { type: String, required: true, trim: true },
    publishedAt: { type: String, required: true, index: true },
    companyName: { type: String, default: null },
    ipoSlug: { type: String, default: null, lowercase: true, trim: true, index: true },
    ipoCategory: { type: String, enum: ['MAINBOARD', 'SME', null], default: null, index: true },
    sector: { type: String, default: null, index: true },
    articleCategory: { type: String, enum: NEWS_CATEGORIES, default: 'IPO_UPDATE', index: true },
    excerpt: { type: String, default: '' },
    sourceFeedId: { type: String, required: true, index: true },
    ingestedAt: { type: String, required: true },
    fingerprint: { type: String, required: true, unique: true },
    processingStatus: { type: String, enum: NEWS_PROCESSING_STATUSES, default: 'RULE_CLASSIFIED', index: true },
    ruleClassification: { type: Schema.Types.Mixed, required: true },
    aiAnalysis: { type: Schema.Types.Mixed, default: null },
    effectiveSentiment: { type: String, enum: NEWS_SENTIMENTS, default: 'NEUTRAL', index: true },
    effectiveImportance: { type: Number, default: 5, index: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'news_articles' }
);

NewsArticleSchema.index({ publishedAt: -1, effectiveImportance: -1 });
NewsArticleSchema.index({ ipoSlug: 1, publishedAt: -1 });
NewsArticleSchema.index({ effectiveSentiment: 1, publishedAt: -1 });
NewsArticleSchema.index({ articleCategory: 1, publishedAt: -1 });

const NewsSourceFeedSchema = new Schema<NewsSourceFeedDoc>(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    feedUrl: { type: String, required: true },
    feedType: { type: String, enum: ['GOOGLE_NEWS_RSS', 'PUBLIC_RSS', 'SEBI_RSS'], default: 'GOOGLE_NEWS_RSS' },
    enabled: { type: Boolean, default: true },
    lastFetchedAt: { type: String, default: null },
    lastError: { type: String, default: null },
    totalInserted: { type: Number, default: 0 },
    consecutiveFailures: { type: Number, default: 0 },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'news_sources' }
);

const NewsIngestionRunSchema = new Schema<NewsIngestionRunDoc>(
  {
    _id: { type: String, required: true },
    sourceFeedId: { type: String, required: true, index: true },
    sourceName: { type: String, required: true },
    query: { type: String, default: null },
    fetchedCount: { type: Number, default: 0 },
    insertedCount: { type: Number, default: 0 },
    duplicateCount: { type: Number, default: 0 },
    errorMessage: { type: String, default: null },
    durationMs: { type: Number, default: 0 },
    startedAt: { type: String, required: true, index: true },
    finishedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'news_ingestion_runs' }
);

export const NewsArticleModel =
  (mongoose.models.NewsArticle as mongoose.Model<NewsArticleDoc>) ||
  mongoose.model<NewsArticleDoc>('NewsArticle', NewsArticleSchema);

export const NewsSourceFeedModel =
  (mongoose.models.NewsSourceFeed as mongoose.Model<NewsSourceFeedDoc>) ||
  mongoose.model<NewsSourceFeedDoc>('NewsSourceFeed', NewsSourceFeedSchema);

export const NewsIngestionRunModel =
  (mongoose.models.NewsIngestionRun as mongoose.Model<NewsIngestionRunDoc>) ||
  mongoose.model<NewsIngestionRunDoc>('NewsIngestionRun', NewsIngestionRunSchema);
