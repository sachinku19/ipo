export type ConfidenceStatus = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNVERIFIED';

export interface GmpObservationEntry {
  id: string;
  ipoId: string;
  slug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  upperPriceBand: number | null;
  lotSize: number | null;
  value: number | null; // INR per share (can be negative)
  percentage: number | null; // (GMP / Upper Band) * 100
  previousValue: number | null;
  changeAmount: number | null;
  changePct: number | null;
  hypotheticalListingPrice: number | null;
  hypotheticalLotGain: number | null;
  currency: 'INR';
  sourceName: string;
  sourceUrl: string | null;
  sourceType: 'unofficial-tracker' | 'authorized-api' | 'user-submitted' | 'none';
  observedAt: string; // Source observation time
  fetchedAt: string;  // Platform fetch time
  verificationStatus: 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';
  confidenceStatus: ConfidenceStatus;
  availabilityStatus: 'AVAILABLE' | 'UNAVAILABLE' | 'RESTRICTED';
  reportingNotes: string | null;
}

export interface GmpListResponse {
  enabled: boolean;
  disclaimer: string;
  items: GmpObservationEntry[];
}

export interface SubscriptionSnapshotRecord {
  id: string;
  ipoId: string;
  slug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  status: string;
  issueSizeCr: number | null;
  qib: number | null;
  nii: number | null;
  retail: number | null;
  employee: number | null;
  shareholder: number | null;
  total: number | null;
  previousTotal: number | null;
  absoluteChange: number | null;
  relativeChangePct: number | null;
  sharesBid: number | null;
  sharesOffered: number | null;
  recordedAt: string;
  reportingPeriod: string | null;
  sourceName: string;
  verificationStatus: 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';
  isDevelopmentFixture: boolean;
}

export interface ListingScenarioAssumption {
  name: 'Bearish' | 'Neutral' | 'Bullish' | 'Custom';
  assumedReturnPct: number;
}

export interface ListingScenarioOutcome {
  name: string;
  assumedReturnPct: number;
  assumedListingPrice: number;
  investmentAmount: number;
  listingValue: number;
  profitOrLoss: number;
  returnPct: number;
}

export interface SentimentMatrixAssessment {
  gmpLevel: 'HIGH' | 'LOW' | 'UNAVAILABLE';
  subscriptionLevel: 'HIGH' | 'LOW' | 'UNAVAILABLE';
  quadrant:
    | 'HIGH_GMP_HIGH_SUB'
    | 'HIGH_GMP_LOW_SUB'
    | 'LOW_GMP_HIGH_SUB'
    | 'LOW_GMP_LOW_SUB'
    | 'INSUFFICIENT_DATA';
  summary: string;
  caveat: string;
}

export interface AiMarketInterpretationContract {
  ipoSlug: string;
  status: 'PENDING_STAGE_5_SHERLOCK_AI';
  facts: {
    latestGmpInr: number | null;
    totalSubscription: number | null;
    dataFreshness: string;
  };
  disclaimer: string;
  sources: string[];
}
