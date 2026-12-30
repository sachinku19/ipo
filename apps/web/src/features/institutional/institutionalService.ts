import { apiGet, apiMutate } from '../../lib/apiClient';

export type AnchorCategory =
  | 'MUTUAL_FUND'
  | 'FII'
  | 'DII'
  | 'INSURANCE'
  | 'PENSION_FUND'
  | 'SOVEREIGN_WEALTH'
  | 'AIF'
  | 'OTHER';

export type LockInCategory =
  | 'ANCHOR_30D'
  | 'ANCHOR_90D'
  | 'PROMOTER_18M'
  | 'PROMOTER_3Y'
  | 'PRE_IPO_NON_PROMOTER_6M'
  | 'OTHER_CUSTOM';

export type VerificationStatus = 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';
export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'UNAVAILABLE';

export interface AnchorAllocation {
  id: string;
  ipoSlug: string;
  companyName: string;
  investorName: string;
  investorLogoUrl: string | null;
  category: AnchorCategory;
  sharesAllocated: number | null;
  allocationPrice: number | null;
  investmentAmountCr: number | null;
  pctOfTotalIssue: number | null;
  pctOfAnchorBook: number | null;
  allocationDate: string;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: string;
  verificationStatus: VerificationStatus;
  notes: string | null;
  updatedAt: string;
}

export interface AnchorSummary {
  investorCount: number;
  totalSharesAllocated: number | null;
  totalInvestmentCr: number | null;
  top3ConcentrationPct: number | null;
  herfindahlIndex: number | null;
  categoryBreakdown: Array<{
    category: AnchorCategory;
    investorCount: number;
    investmentAmountCr: number;
    sharesAllocated: number;
    shareOfBookPct: number | null;
  }>;
}

export interface LockInEvent {
  id: string;
  ipoSlug: string;
  companyName: string;
  logoUrl?: string | null;
  holderCategory: LockInCategory;
  holderLabel: string;
  lockInDays: number;
  baseDate: string;
  expiryDate: string;
  daysUntilExpiry: number;
  isExpired: boolean;
  sharesUnlocking: number | null;
  totalOutstandingShares: number | null;
  pctOfOutstandingShares: number | null;
  referencePrice: number | null;
  referencePriceSource: 'LIVE_MARKET' | 'ISSUE_PRICE' | 'UNAVAILABLE';
  estimatedOverhangCr: number | null;
  classification: 'ELIGIBLE_TO_SELL_NOT_CONFIRMED_SALE';
  sourceName: string;
  sourceUrl: string | null;
  verificationStatus: VerificationStatus;
  notes: string | null;
  updatedAt: string;
}

export interface ShareholdingSnapshot {
  id: string;
  ipoSlug: string;
  companyName: string;
  periodLabel: string;
  periodDate: string;
  promoterPct: number | null;
  fiiPct: number | null;
  diiPct: number | null;
  publicPct: number | null;
  otherPct: number | null;
  sourceName: string;
  sourceUrl: string | null;
  verificationStatus: VerificationStatus;
  notes: string | null;
  updatedAt: string;
}

export interface RiskIndicator {
  id: string;
  title: string;
  level: RiskLevel;
  metricLabel: string;
  metricValue: number | null;
  thresholdLabel: string;
  explanation: string;
  disclosureNote: string;
}

export interface InstitutionalOverview {
  counts: {
    trackedIpos: number;
    anchorRecords: number;
    lockInEvents: number;
    shareholdingSnapshots: number;
    upcoming30d: number;
    upcoming90d: number;
  };
  anchorSummary: AnchorSummary;
  nextUnlocks: LockInEvent[];
  riskIndicators: RiskIndicator[];
  dataSources: Array<{ name: string; url: string; type: string }>;
  disclosureBanner: string;
  updatedAt: string;
}

export interface InstitutionalDossier {
  ipo: {
    slug: string;
    companyName: string;
    logoUrl: string | null;
    status: string | null;
    category: string | null;
    issueSizeCr: number | null;
    priceHigh: number | null;
    allotmentDate: string | null;
    listingDate: string | null;
    livePrice: number | null;
  };
  anchors: AnchorAllocation[];
  anchorSummary: AnchorSummary;
  lockIns: LockInEvent[];
  shareholding: ShareholdingSnapshot[];
  riskIndicators: RiskIndicator[];
  updatedAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const fetchInstitutionalOverview = (signal?: AbortSignal) =>
  apiGet<InstitutionalOverview>('/institutional/overview', signal);

export const fetchInstitutionalDossier = (slug: string, signal?: AbortSignal) =>
  apiGet<InstitutionalDossier>(`/institutional/ipo/${encodeURIComponent(slug)}`, signal);

export function fetchAnchors(
  params: {
    ipoSlug?: string;
    category?: string;
    search?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.ipoSlug) qs.set('ipoSlug', params.ipoSlug);
  if (params.category) qs.set('category', params.category);
  if (params.search) qs.set('search', params.search);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  return apiGet<PaginatedResult<AnchorAllocation> & { summary: AnchorSummary }>(
    `/institutional/anchors?${qs.toString()}`,
    signal
  );
}

export function fetchLockIns(
  params: {
    ipoSlug?: string;
    holderCategory?: string;
    windowDays?: number;
    from?: string;
    to?: string;
    search?: string;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.ipoSlug) qs.set('ipoSlug', params.ipoSlug);
  if (params.holderCategory) qs.set('holderCategory', params.holderCategory);
  if (params.windowDays !== undefined) qs.set('windowDays', String(params.windowDays));
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.search) qs.set('search', params.search);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  return apiGet<PaginatedResult<LockInEvent>>(`/institutional/lockins?${qs.toString()}`, signal);
}

export const createAnchor = (body: Record<string, unknown>) =>
  apiMutate<AnchorAllocation>('POST', '/institutional/anchors', body);

export const deleteAnchor = (id: string) =>
  apiMutate<{ deleted: boolean }>('DELETE', `/institutional/anchors/${encodeURIComponent(id)}`);

export const createLockIn = (body: Record<string, unknown>) =>
  apiMutate<LockInEvent>('POST', '/institutional/lockins', body);

export const deleteLockIn = (id: string) =>
  apiMutate<{ deleted: boolean }>('DELETE', `/institutional/lockins/${encodeURIComponent(id)}`);

export const createShareholding = (body: Record<string, unknown>) =>
  apiMutate<ShareholdingSnapshot>('POST', '/institutional/shareholding', body);

export const deleteShareholding = (id: string) =>
  apiMutate<{ deleted: boolean }>('DELETE', `/institutional/shareholding/${encodeURIComponent(id)}`);

export const generateLockInSchedule = (slug: string) =>
  apiMutate<{ createdCount: number; skippedDuplicates: number; baseDate: string }>(
    'POST',
    `/institutional/import-from-ipo/${encodeURIComponent(slug)}`
  );
