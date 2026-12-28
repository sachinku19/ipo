export type IpoAnalysisVerdict =
  | 'ATTRACTIVE'
  | 'BALANCED'
  | 'CAUTIOUS'
  | 'EXPENSIVE'
  | 'INSUFFICIENT_DATA';

export type IpoAnalysisCheckKey =
  | 'revenue_growth'
  | 'pat_growth'
  | 'cash_flow'
  | 'order_book'
  | 'valuation';

export type IpoAnalysisCheckRating =
  | 'STRONG'
  | 'GOOD'
  | 'MIXED'
  | 'WEAK'
  | 'UNAVAILABLE';

export type IpoAnalysisFactorRating =
  | 'EXCELLENT'
  | 'STRONG'
  | 'MODERATE'
  | 'CONCERNING'
  | 'VERY_EXPENSIVE'
  | 'UNAVAILABLE';

export interface IpoAnalysisFinancialPoint {
  period: string;
  revenueCr: number | null;
  patCr: number | null;
  ebitdaMarginPct: number | null;
  patMarginPct: number | null;
  eps: number | null;
  operatingCashFlowCr: number | null;
  isEstimate?: boolean;
}

export interface IpoAnalysisValuationHighlights {
  upperPrice: number | null;
  postIssueMarketCapCr: number | null;
  peRatio: number | null;
  priceToSales: number | null;
  pbRatio: number | null;
  summary: string;
}

export interface IpoAnalysisConcern {
  title: string;
  detail: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  metricLabel: string | null;
}

export interface IpoAnalysisCheckItem {
  key: IpoAnalysisCheckKey;
  label: string;
  question: string;
  rating: IpoAnalysisCheckRating;
  note: string;
}

export interface IpoAnalysisAssessmentRow {
  factor: string;
  rating: IpoAnalysisFactorRating;
  note: string;
}

export interface IpoAnalysisPeerItem {
  name: string;
  peRatio: number | null;
  note: string;
}

export interface IpoDeepAnalysisRecord {
  slug: string;
  companyName: string;
  headline: string;
  thesisSummary: string;
  verdict: IpoAnalysisVerdict;
  financialSnapshot: IpoAnalysisFinancialPoint[];
  growthTakeaway: string | null;
  valuationHighlights: IpoAnalysisValuationHighlights | null;
  keyConcerns: IpoAnalysisConcern[];
  fivePointCheck: IpoAnalysisCheckItem[];
  assessmentMatrix: IpoAnalysisAssessmentRow[];
  peerContext: {
    peers: IpoAnalysisPeerItem[];
    summary: string;
  } | null;
  sentimentNote: string | null;
  keyTakeaway: string;
  dataCompleteness: 'HIGH' | 'MODERATE' | 'LIMITED';
  missingDataNotes: string[];
  disclaimer: string;
  provider: string;
  model: string;
  generatedAt: string;
  dataFingerprint: string;
}

export interface IpoDeepAnalysisResponse {
  analysis: IpoDeepAnalysisRecord | null;
  cached: boolean;
  aiConfigured: boolean;
  hasResearchData: boolean;
}
