export type ReliabilityLevel = 'HIGH' | 'MODERATE' | 'LOW' | 'INSUFFICIENT_DATA';

export type AnomalySeverity = 'INFO' | 'WATCH' | 'NOTABLE';

export type AnomalyType =
  | 'GMP_SUDDEN_MOVE'
  | 'GMP_SOURCE_CONFLICT'
  | 'SUBSCRIPTION_ACCELERATION'
  | 'REVENUE_CASHFLOW_DIVERGENCE'
  | 'MARGIN_SWING'
  | 'VALUATION_OUTLIER'
  | 'DATA_STALENESS'
  | 'FRESH_OFS_CONCENTRATION';

export interface AnomalyObservation {
  id: string;
  anomalyType: AnomalyType;
  ipoSlug: string;
  companyName: string;
  detectedAt: string;
  observedValue: number | null;
  baselineValue: number | null;
  deviation: number | null;
  unit: 'PERCENT' | 'MULTIPLE' | 'INR' | 'Z_SCORE' | 'HOURS';
  method: string;
  severity: AnomalySeverity;
  explanation: string;
  evidenceRefs: string[];
  calculationVersion: string;
  isDevelopmentFixture: boolean;
}

export interface IntelligenceInsight {
  id: string;
  ipoSlug: string | null;
  companyName: string | null;
  category:
    | 'VALUATION'
    | 'FINANCIALS'
    | 'DEMAND'
    | 'GMP'
    | 'STRUCTURE'
    | 'RISK'
    | 'SECTOR'
    | 'DATA_QUALITY';
  title: string;
  whatChanged: string;
  whyItMatters: string;
  supportingEvidence: string[];
  sourceName: string;
  observedAt: string;
  reliability: ReliabilityLevel;
  limitations: string[];
  isDevelopmentFixture: boolean;
}

export type ScoreDimensionId =
  | 'FINANCIAL_STRENGTH'
  | 'BUSINESS_FUNDAMENTALS'
  | 'VALUATION_CONTEXT'
  | 'IPO_STRUCTURE'
  | 'MARKET_DEMAND'
  | 'RISK_DISCLOSURES'
  | 'DATA_RELIABILITY';

export interface ResearchScoreDimension {
  dimension: ScoreDimensionId;
  label: string;
  status: 'AVAILABLE' | 'INSUFFICIENT_DATA';
  score: number | null; // 0..100 transparent deterministic indicator when available
  methodology: string;
  inputsUsed: Array<{ metric: string; value: string | number | null }>;
  missingInputs: string[];
  weightNote: string;
  explanation: string;
  limitations: string;
}

export interface ResearchScoreBreakdownResult {
  ipoSlug: string;
  companyName: string;
  calculationVersion: string;
  generatedAt: string;
  disclaimer: string;
  dimensions: ResearchScoreDimension[];
}

export interface CompareIpoMetricRow {
  metric: string;
  group: 'FUNDAMENTALS' | 'STRUCTURE' | 'VALUATION' | 'MARKET';
  unit: string;
  values: Record<string, number | string | null>;
  strongestSlug: string | null;
  weakestSlug: string | null;
  note: string | null;
}

export interface AdvancedComparisonResult {
  ipos: Array<{
    slug: string;
    companyName: string;
    category: string;
    industry: string | null;
    status: string;
    isDevelopmentFixture: boolean;
  }>;
  rows: CompareIpoMetricRow[];
  comparabilityNotes: string[];
  missingDataSummary: Array<{ slug: string; missingMetrics: string[] }>;
  disclaimer: string;
  generatedAt: string;
}

export interface HistoricalBacktestObservation {
  slug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  sector: string | null;
  listingDate: string;
  issuePrice: number;
  listingPrice: number;
  listingReturnPct: number;
  oneWeekReturnPct?: number | null;
  oneMonthReturnPct?: number | null;
  threeMonthReturnPct?: number | null;
  sixMonthReturnPct?: number | null;
  gmpAtClose?: number | null;
}

export interface HistoricalBacktestResult {
  status: 'COMPLETED' | 'INSUFFICIENT_DATA';
  sampleSize: number;
  dateRange: { from: string | null; to: string | null };
  splitPolicy: string;
  metrics: {
    meanListingReturnPct: number | null;
    medianListingReturnPct: number | null;
    positiveListingRatePct: number | null;
    meanGmpErrorPct: number | null;
  };
  splits: {
    trainCount: number;
    validationCount: number;
    testCount: number;
  };
  missingDataCoverage: Record<string, number>;
  leakageCheckPassed: boolean;
  benchmarkNote: string;
  limitations: string[];
  calculationVersion: string;
}

export interface SectorAnalyticsEntry {
  sector: string;
  ipoCount: number;
  mainboardCount: number;
  smeCount: number;
  totalIssueSizeCr: number | null;
  averageIssueSizeCr: number | null;
  averagePeRatio: number | null;
  averageSubscriptionTotal: number | null;
  averageListingGainPct: number | null;
  includedSlugs: string[];
}

export interface SectorAnalyticsResult {
  periodNote: string;
  totalEligibleRecords: number;
  excludedFixtureCount: number;
  sectors: SectorAnalyticsEntry[];
  generatedAt: string;
  limitations: string[];
}

export interface PersonalizedInsight {
  id: string;
  userId: string;
  ipoSlug: string;
  companyName: string;
  whySeeingThis: string;
  whatChanged: string;
  evidence: string[];
  reliability: ReliabilityLevel;
  status: 'UNREAD' | 'READ' | 'SAVED' | 'DISMISSED';
  createdAt: string;
}

export interface StructuredResearchReportSection {
  number: number;
  title: string;
  content: string;
  available: boolean;
  sources: string[];
}

export interface StructuredResearchReport {
  id: string;
  version: number;
  title: string;
  ipoSlugs: string[];
  generatedAt: string;
  dataCutoffAt: string;
  calculationVersion: string;
  sections: StructuredResearchReportSection[];
  sourcesUsed: string[];
  missingDataWarnings: string[];
  aiDisclosure: string;
  createdBy: string | null;
}

export interface IntelligenceOverviewResponse {
  status: 'READY' | 'LIMITED_DATA';
  summary: {
    totalRecordsAnalyzed: number;
    officialCount: number;
    developmentFixtureCount: number;
    anomaliesDetected: number;
    insightsGenerated: number;
    sectorsCovered: number;
    historicalSampleSize: number;
  };
  insights: IntelligenceInsight[];
  anomalies: AnomalyObservation[];
  analyticsServiceStatus: 'ONLINE' | 'FALLBACK_LOCAL';
  generatedAt: string;
  limitations: string[];
}
