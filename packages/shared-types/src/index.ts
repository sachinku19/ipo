export type DataClassification = 'OFFICIAL' | 'ESTIMATED' | 'UNOFFICIAL_OBSERVATION';

export type VerificationStatus = 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';

export type AvailabilityStatus = 'AVAILABLE' | 'UNAVAILABLE' | 'RESTRICTED';

export type SourceType =
  | 'exchange-official'
  | 'sebi-filing'
  | 'registrar'
  | 'authorized-api'
  | 'research-document'
  | 'unofficial-tracker'
  | 'none';

export type FreshnessLevel =
  | 'VERIFIED_OFFICIAL'
  | 'PROVIDER_REPORTED'
  | 'HISTORICAL'
  | 'UNVERIFIED_OBSERVATION'
  | 'UNAVAILABLE';

export type ExtractionMethod = 'MANUAL_ENTRY' | 'STRUCTURED_FEED' | 'DOCUMENT_EXTRACTION' | 'DERIVED_FORMULA';

export type MonetaryUnit = 'INR_CRORE' | 'INR_LAKH' | 'INR';

export type CurrencyCode = 'INR';

export interface DataSource {
  provider: string;
  sourceName: string;
  sourceType: SourceType;
  classification: DataClassification;
  verificationStatus: VerificationStatus;
  url: string | null;
  sourceUrl: string | null;
  retrievedAt: string; // ISO-8601 UTC timestamp
  fetchedAt: string;   // ISO-8601 UTC timestamp
  reportingPeriod: string | null;
  recordedAt?: string | null;
  pageReference?: string | null;
  extractionMethod?: ExtractionMethod;
  environment?: 'development' | 'production' | 'test';
}

export interface ProvenanceField<T> {
  companyId: string;
  metricName: string;
  value: T | null;
  unit: MonetaryUnit | 'PERCENT' | 'MULTIPLE' | 'SHARES' | 'TEXT';
  reportingPeriod: string | null;
  sourceDocument: string | null;
  sourceUrl: string | null;
  pageReference: string | null;
  extractionMethod: ExtractionMethod;
  verificationStatus: VerificationStatus;
  lastUpdated: string;
}

export type IpoCategory = 'MAINBOARD' | 'SME';

export type IpoExchange = 'NSE' | 'BSE' | 'NSE_BSE';

export type IpoStatus =
  | 'ANNOUNCED'
  | 'UPCOMING'
  | 'OPEN'
  | 'CLOSED'
  | 'ALLOTTED'
  | 'LISTED'
  | 'WITHDRAWN';

export interface PriceBand {
  low: number | null;
  high: number | null;
  currency: CurrencyCode;
}

export interface IpoSubscriptionSummaryData {
  total: number | null;
  qib: number | null;
  nii: number | null;
  retail: number | null;
  employee: number | null;
  shareholder: number | null;
  recordedAt: string | null;
  sourceName: string;
  verificationStatus: VerificationStatus;
}

export interface IpoRecord {
  id: string;
  name: string;
  slug: string;
  companyName: string;
  symbol: string | null;
  category: IpoCategory;
  exchange: IpoExchange;
  logoUrl: string | null;
  industry: string | null;
  priceBand: PriceBand | null;
  lotSize: number | null;
  issueSize: number | null;
  freshIssue: number | null;
  offerForSale: number | null;
  issueUnit: MonetaryUnit;
  announcementDate: string | null;
  openDate: string | null;
  closeDate: string | null;
  allotmentDate: string | null;
  dematRefundDate: string | null;
  listingDate: string | null;
  status: IpoStatus;
  sourceStatus: FreshnessLevel;
  subscriptionSummary: IpoSubscriptionSummaryData | null;
  listingGainPct: number | null;
  source: DataSource;
  isDevelopmentFixture: boolean;
  lastUpdated: string;
}

export interface CompanyProfile {
  companyId: string;
  ipoSlug: string;
  description: string | null;
  industry: string | null;
  businessModel: string | null;
  simpleExplanation: string | null;
  productsAndServices: string[];
  revenueSources: string[];
  geographicalPresence: string | null;
  majorCustomers: string[];
  competitiveAdvantages: string[];
  source: DataSource;
  lastUpdated: string;
}

export interface IssueStructureSummary {
  totalIssueSize: number | null;
  freshIssue: number | null;
  offerForSale: number | null;
  freshIssuePct: number | null;
  ofsPct: number | null;
  promoterSharesSold: number | null;
  postIssuePromoterHoldingPct: number | null;
  minimumRetailInvestment: number | null;
  unit: MonetaryUnit;
  source: DataSource;
}

export interface FinancialStatementPeriod {
  companyId: string;
  financialYear: string; // e.g., "FY24", "FY25", "FY26"
  isEstimate: boolean;
  currency: CurrencyCode;
  unit: MonetaryUnit;
  revenueFromOperations: number | null;
  otherIncome: number | null;
  totalIncome: number | null;
  ebitda: number | null;
  ebitdaMarginPct: number | null;
  profitBeforeTax: number | null;
  profitAfterTax: number | null;
  patMarginPct: number | null;
  eps: number | null; // INR per share
  totalAssets: number | null;
  totalLiabilities: number | null;
  netWorth: number | null;
  borrowings: number | null;
  cashAndEquivalents: number | null;
  operatingCashFlow: number | null;
  investingCashFlow: number | null;
  financingCashFlow: number | null;
  source: DataSource;
}

export interface ValuationMetricsAtPrice {
  price: number | null;
  peRatio: number | null;
  pbRatio: number | null;
  priceToSales: number | null;
  marketCapCr: number | null;
  enterpriseValueCr: number | null;
  evToEbitda: number | null;
}

export interface ValuationAnalysis {
  companyId: string;
  reportingPeriod: string | null;
  eps: number | null;
  bookValuePerShare: number | null;
  revenuePerShare: number | null;
  postIssueSharesCr: number | null;
  lowerBand: ValuationMetricsAtPrice | null;
  upperBand: ValuationMetricsAtPrice | null;
  interpretation: string;
  caveats: string[];
  source: DataSource;
}

export interface PeerComparisonEntry {
  companyName: string;
  ticker: string | null;
  businessSegment: string | null;
  reportingPeriod: string | null;
  revenue: number | null;
  revenueGrowthPct: number | null;
  ebitdaMarginPct: number | null;
  pat: number | null;
  patMarginPct: number | null;
  eps: number | null;
  peRatio: number | null;
  debtToEquity: number | null;
  isIssuer?: boolean;
  source: DataSource;
}

export interface ShareholdingEntry {
  label: string;
  category: 'PROMOTER' | 'PUBLIC' | 'OFS' | 'OTHER';
  preIpoPct: number | null;
  postIpoPct: number | null;
}

export interface ShareholdingStructure {
  companyId: string;
  reportingPeriod: string | null;
  preIpoPromoterPct: number | null;
  postIpoPromoterPct: number | null;
  publicPct: number | null;
  sharesOfferedThroughOfs: number | null;
  breakdown: ShareholdingEntry[];
  notes: string[];
  source: DataSource;
}

export interface IssueObjective {
  id: string;
  category:
    | 'CAPEX'
    | 'DEBT_REPAYMENT'
    | 'WORKING_CAPITAL'
    | 'GENERAL_CORPORATE'
    | 'ACQUISITION'
    | 'OTHER';
  title: string;
  description: string | null;
  amountCr: number | null;
  percentageOfFreshIssue: number | null;
  source: DataSource;
}

export type RiskCategory =
  | 'BUSINESS'
  | 'FINANCIAL'
  | 'INDUSTRY'
  | 'CUSTOMER_CONCENTRATION'
  | 'SUPPLIER_CONCENTRATION'
  | 'LEGAL_REGULATORY'
  | 'PROMOTER'
  | 'OPERATIONAL'
  | 'MARKET';

export interface RiskDisclosure {
  id: string;
  category: RiskCategory;
  title: string;
  simpleExplanation: string;
  supportingDisclosure: string | null;
  sourceDocument: string;
  pageReference: string | null;
  isAiInterpretation: boolean;
  verificationStatus: VerificationStatus;
}

export type IpoDocumentType =
  | 'DRHP'
  | 'RHP'
  | 'PROSPECTUS'
  | 'FINANCIAL_STATEMENTS'
  | 'EXCHANGE_DISCLOSURE'
  | 'REGISTRAR_PORTAL'
  | 'COMPANY_WEBSITE'
  | 'RESEARCH_PDF';

export interface IpoDocument {
  id: string;
  title: string;
  type: IpoDocumentType;
  url: string | null;
  publishedDate: string | null;
  source: string;
  verificationStatus: VerificationStatus;
  notes?: string | null;
}

export interface DerivedAnalyticsSummary {
  engine: 'python-fastapi' | 'node-decimal-fallback' | 'unavailable';
  revenueGrowthPct: number | null;
  profitGrowthPct: number | null;
  ebitdaMarginPct: number | null;
  patMarginPct: number | null;
  debtToEquity: number | null;
  freshIssuePct: number | null;
  ofsPct: number | null;
  peAtUpperBand: number | null;
  peAtLowerBand: number | null;
  notes: string[];
}

export interface SubscriptionSnapshot {
  ipoId: string;
  qib: number | null;
  nii: number | null;
  retail: number | null;
  employee: number | null;
  shareholder: number | null;
  total: number | null;
  recordedAt: string;
  source: DataSource;
}

export interface GmpObservation {
  ipoId: string;
  value: number | null;
  percentage: number | null;
  source: DataSource;
  observedAt: string;
  verificationStatus: VerificationStatus;
  availabilityStatus: AvailabilityStatus;
}

export interface FinancialMetrics {
  ipoId: string;
  revenue: number | null;
  ebitda: number | null;
  profitAfterTax: number | null;
  eps: number | null;
  peRatio: number | null;
  debt: number | null;
  financialYear: string;
  currency: CurrencyCode;
  unit: MonetaryUnit;
  source: DataSource;
}

export interface IpoTabCounts {
  all: number;
  upcoming: number;
  open: number;
  closed: number;
  listed: number;
}

export interface IpoFilterOptions {
  categories: IpoCategory[];
  statuses: IpoStatus[];
  exchanges: IpoExchange[];
  priceRange: { min: number | null; max: number | null };
  issueSizeRange: { min: number | null; max: number | null };
  totalRecords: number;
  includesDevelopmentFixtures: boolean;
}

export interface HistoricalListingPoint {
  slug: string;
  companyName: string;
  listingDate: string;
  listingGainPct: number;
  category: IpoCategory;
  sourceName: string;
}

export interface MarketOverviewResponse {
  status: 'READY' | 'NO_DATA_SOURCE_CONNECTED';
  counts: {
    open: number;
    upcoming: number;
    closed: number;
    listed: number;
    closingSoon: number;
  };
  developmentFixtureCount: number;
  featuredIpo: IpoRecord | null;
  featuredRankingRule: string;
  recentActivity: IpoRecord[];
  listingPerformance: HistoricalListingPoint[];
  availability: {
    ipoData: AvailabilityStatus;
    subscriptionData: AvailabilityStatus;
    historicalPerformanceData: AvailabilityStatus;
    gmpData: AvailabilityStatus;
    marketStatus: AvailabilityStatus;
    analyticsService: 'ONLINE' | 'OFFLINE' | 'UNKNOWN';
  };
  lastSyncedAt: string | null;
  sourceNote: string;
  notice: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: {
    timestamp: string;
    requestId?: string;
    pagination?: PaginationMeta;
    tabCounts?: IpoTabCounts;
    includesDevelopmentFixtures?: boolean;
    dataStatus?: AvailabilityStatus;
    notice?: string;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta: {
    timestamp: string;
    requestId?: string;
  };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  database: {
    configured: boolean;
    connected: boolean;
    status: 'connected' | 'disconnected';
  };
  analyticsService: {
    url: string;
  };
  gmpModuleEnabled: boolean;
  devFixturesEnabled: boolean;
  uptimeSeconds: number;
  timestamp: string;
}

export * from './stage4.js';
export * from './stage5.js';
export * from './stage6.js';
export * from './stage7.js';
export * from './stage9.js';
export * from './stage10.js';
export * from './stage12.js';
export * from './stage13.js';
export * from './ipoAnalysis.js';
