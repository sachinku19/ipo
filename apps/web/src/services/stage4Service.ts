import type { ApiSuccessResponse, ConfidenceStatus, GmpListResponse, SubscriptionSnapshotRecord } from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError } from '../lib/apiClient';

const GMP_TOKEN_KEY = 'ipovista_gmp_token';

export function getGmpToken(): string | null {
  try {
    return window.sessionStorage.getItem(GMP_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setGmpToken(token: string): void {
  try {
    window.sessionStorage.setItem(GMP_TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearGmpToken(): void {
  try {
    window.sessionStorage.removeItem(GMP_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function gmpFetch<T>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  signal?: AbortSignal
): Promise<ApiSuccessResponse<T>> {
  let authToken: string | null = null;
  try {
    authToken = window.localStorage.getItem('ipovista_access_token');
  } catch {
    authToken = null;
  }
  const gmpToken = getGmpToken();
  const res = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(gmpToken ? { 'x-gmp-token': gmpToken } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    if (res.status === 401 && json?.error?.code === 'GMP_LOCKED') {
      clearGmpToken();
    }
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? 'REQUEST_ERROR',
      json?.error?.message ?? `Request failed with HTTP ${res.status}`
    );
  }
  return json as ApiSuccessResponse<T>;
}

export interface GmpAccessStatus {
  enabled: boolean;
  protected: boolean;
  unlocked: boolean;
}

export function fetchGmpAccessStatus(signal?: AbortSignal) {
  return gmpFetch<GmpAccessStatus>('GET', '/gmp/access-status', undefined, signal);
}

export async function unlockGmpAccess(code: string) {
  const res = await gmpFetch<{ unlocked: boolean; token: string; expiresIn: number }>(
    'POST',
    '/gmp/unlock',
    { code }
  );
  if (res.data.token) {
    setGmpToken(res.data.token);
  }
  return res;
}

export interface ScoredGmpObservationItem {
  id: string;
  ipoId: string;
  ipoSlug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  value: number;
  sourceName: string;
  sourceUrl?: string | null;
  sourceType: 'unofficial-tracker' | 'authorized-api' | 'user-submitted' | 'none';
  observedAt: string;
  fetchedAt: string;
  verificationStatus: 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';
  reportingNotes?: string | null;
  ageHours: number;
  isStale: boolean;
  isSuperseded: boolean;
  isOutlier: boolean;
  rawWeight: number;
  weightPct: number;
  deviationFromMedian: number;
  excludeReason: 'SUPERSEDED' | 'STALE' | 'OUTLIER' | null;
}

export interface GmpConsensusItem {
  ipoId: string;
  slug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  upperPriceBand: number | null;
  lotSize: number | null;
  weightedAverage: number | null;
  simpleAverage: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  stdDev: number | null;
  spreadInr: number | null;
  spreadPct: number | null;
  consensusPctOfBand: number | null;
  impliedListingPrice: number | null;
  impliedLotEstimate: number | null;
  totalObservations: number;
  uniqueSourcesCount: number;
  includedSourcesCount: number;
  outlierCount: number;
  staleCount: number;
  confidence: ConfidenceStatus;
  latestObservedAt: string | null;
  algorithm: {
    name: string;
    halfLifeHours: number;
    maxAgeHours: number;
    outlierMethod: 'IQR_TUKEY_1.5' | 'MAD_3.0' | 'NONE';
  };
  sources: ScoredGmpObservationItem[];
}

export interface GmpConsensusListResponse {
  enabled: boolean;
  disclaimer: string;
  items: GmpConsensusItem[];
}

export function fetchGmpList(params: { search?: string; category?: string; page?: number } = {}, signal?: AbortSignal) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params.page) qs.set('page', String(params.page));
  return gmpFetch<GmpListResponse>('GET', `/gmp${qs.toString() ? `?${qs.toString()}` : ''}`, undefined, signal);
}

export function fetchGmpConsensusList(params: { search?: string; category?: string } = {}, signal?: AbortSignal) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  return gmpFetch<GmpConsensusListResponse>('GET', `/gmp/consensus${qs.toString() ? `?${qs.toString()}` : ''}`, undefined, signal);
}

export function fetchGmpConsensusDetail(slug: string, signal?: AbortSignal) {
  return gmpFetch<{ slug: string; enabled: boolean; disclaimer: string; consensus: GmpConsensusItem | null }>(
    'GET',
    `/gmp/${encodeURIComponent(slug)}/consensus`,
    undefined,
    signal
  );
}

export function createGmpObservation(payload: {
  ipoSlug: string;
  value: number;
  sourceName: string;
  sourceUrl?: string | null;
  sourceType?: 'unofficial-tracker' | 'authorized-api' | 'user-submitted';
  reportingNotes?: string | null;
}) {
  return gmpFetch<unknown>('POST', '/gmp/observations', payload);
}

export function deleteGmpObservation(id: string) {
  return gmpFetch<{ deleted: boolean }>('DELETE', `/gmp/observations/${encodeURIComponent(id)}`);
}

export interface AlphaveLiveGmpItem {
  externalSlug: string;
  matchedIpoSlug: string | null;
  logoUrl: string | null;
  companyName: string;
  symbol: string | null;
  category: 'MAINBOARD' | 'SME';
  status: 'OPEN' | 'UPCOMING' | 'CLOSED' | 'LISTED';
  openDate: string | null;
  closeDate: string | null;
  listingDate: string | null;
  priceLow: number | null;
  priceHigh: number | null;
  lotSize: number | null;
  minInvestment: number | null;
  issueSizeCr: number | null;
  gmp: number | null;
  gmpImpliedPct: number | null;
  estimatedListingPrice: number | null;
  gmpAsOf: string | null;
  subscriptionTotal: number | null;
  subscriptionQib: number | null;
  subscriptionNii: number | null;
  subscriptionRetail: number | null;
  subscriptionAsOf: string | null;
  listingPrice: number | null;
  currentPrice: number | null;
  registrar: string | null;
  sourceName: 'Alphave';
  sourceUrl: string;
}

export interface AlphaveLiveGmpSnapshot {
  sourceName: 'Alphave';
  sourceUrl: string;
  fetchedAt: string;
  fromCache: boolean;
  cooldownActive: boolean;
  nextRefreshAllowedAt: string;
  syncedNewObservations: number;
  counts: {
    totalInSource: number;
    withGmp: number;
    open: number;
    upcoming: number;
    closed: number;
    listed: number;
    avgOpenGmpPct: number | null;
  };
  items: AlphaveLiveGmpItem[];
}

export interface LiveGmpResponse {
  enabled: boolean;
  disclaimer: string;
  snapshot: AlphaveLiveGmpSnapshot | null;
}

export function fetchLiveGmp(signal?: AbortSignal) {
  return gmpFetch<LiveGmpResponse>('GET', '/gmp/live', undefined, signal);
}

export function refreshLiveGmp() {
  return gmpFetch<LiveGmpResponse>('POST', '/gmp/live/refresh');
}

export function fetchGmpDetail(slug: string, signal?: AbortSignal) {
  return gmpFetch<{ slug: string; enabled: boolean; disclaimer: string; latest: any; history: any[] }>(
    'GET',
    `/gmp/${encodeURIComponent(slug)}`,
    undefined,
    signal
  );
}

export function fetchSubscriptionList(
  params: { search?: string; category?: string; status?: string; sortBy?: string; sortOrder?: string; limit?: number } = {},
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.sortOrder) qs.set('sortOrder', params.sortOrder);
  if (params.limit) qs.set('limit', String(params.limit));
  return gmpFetch<SubscriptionSnapshotRecord[]>('GET', `/subscription${qs.toString() ? `?${qs.toString()}` : ''}`, undefined, signal);
}

export async function refreshLiveSubscriptions(): Promise<{
  syncedCount: number;
  totalTracked: number;
  openCount: number;
  liveFetchedAt: string | null;
}> {
  const res = await fetch(`${API_CONFIG.baseUrl}/subscription/refresh`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message ?? 'Failed to refresh live subscriptions.');
  }
  return json.data;
}

export function computeListingScenarioLocal(
  issuePrice: number,
  lotSize: number,
  lots: number,
  assumedReturnPct: number
) {
  if (issuePrice <= 0 || lotSize <= 0 || lots <= 0) return null;
  const totalShares = lotSize * lots;
  const investmentAmount = Math.round(issuePrice * totalShares * 100) / 100;
  const assumedListingPrice = Math.round(issuePrice * (1 + assumedReturnPct / 100) * 100) / 100;
  const listingValue = Math.round(assumedListingPrice * totalShares * 100) / 100;
  const profitOrLoss = Math.round((listingValue - investmentAmount) * 100) / 100;
  const returnPct = Math.round((profitOrLoss / investmentAmount) * 100 * 100) / 100;
  return {
    assumedReturnPct,
    assumedListingPrice,
    investmentAmount,
    listingValue,
    profitOrLoss,
    returnPct,
  };
}

export function evaluateSentimentQuadrant(gmpPct: number | null, totalSub: number | null) {
  if (gmpPct === null || totalSub === null) {
    return {
      quadrant: 'INSUFFICIENT_DATA' as const,
      summary: 'Both an available GMP observation and a reported subscription multiple are required.',
    };
  }
  const highGmp = gmpPct >= 15;
  const highSub = totalSub >= 10;
  if (highGmp && highSub) {
    return {
      quadrant: 'HIGH_GMP_HIGH_SUB' as const,
      summary: 'Both unofficial sentiment and reported subscription demand are elevated. Neither guarantees listing gains.',
    };
  }
  if (highGmp && !highSub) {
    return {
      quadrant: 'HIGH_GMP_LOW_SUB' as const,
      summary: 'Unofficial sentiment and actual subscription participation differ.',
    };
  }
  if (!highGmp && highSub) {
    return {
      quadrant: 'LOW_GMP_HIGH_SUB' as const,
      summary: 'Strong subscription demand does not necessarily imply strong unofficial market sentiment.',
    };
  }
  return {
    quadrant: 'LOW_GMP_LOW_SUB' as const,
    summary: 'Both observed indicators are relatively weak, subject to data freshness and context.',
  };
}
