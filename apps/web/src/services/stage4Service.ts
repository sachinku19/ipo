import type { GmpListResponse, SubscriptionSnapshotRecord } from '@ipovista/shared-types';
import { apiGet } from '../lib/apiClient';

export function fetchGmpList(params: { search?: string; category?: string; page?: number } = {}, signal?: AbortSignal) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params.page) qs.set('page', String(params.page));
  return apiGet<GmpListResponse>(`/gmp${qs.toString() ? `?${qs.toString()}` : ''}`, signal);
}

export function fetchGmpDetail(slug: string, signal?: AbortSignal) {
  return apiGet<{ slug: string; enabled: boolean; disclaimer: string; latest: any; history: any[] }>(
    `/gmp/${encodeURIComponent(slug)}`,
    signal
  );
}

export function fetchSubscriptionList(
  params: { search?: string; category?: string; sortBy?: string; sortOrder?: string } = {},
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.sortOrder) qs.set('sortOrder', params.sortOrder);
  return apiGet<SubscriptionSnapshotRecord[]>(`/subscription${qs.toString() ? `?${qs.toString()}` : ''}`, signal);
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
