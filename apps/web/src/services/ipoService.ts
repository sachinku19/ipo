import type { IpoFilterOptions, IpoRecord, MarketOverviewResponse } from '@ipovista/shared-types';
import { apiGet } from '../lib/apiClient';

export interface IpoQueryParams {
  status?: string;
  category?: string;
  exchange?: string;
  search?: string;
  minPrice?: string;
  maxPrice?: string;
  minIssueSize?: string;
  maxIssueSize?: string;
  listingDateFrom?: string;
  listingDateTo?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export function buildIpoQueryString(params: IpoQueryParams): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'ALL') {
      search.set(key, String(value));
    }
  });
  return search.toString();
}

export function fetchIpoList(params: IpoQueryParams, signal?: AbortSignal) {
  const qs = buildIpoQueryString(params);
  return apiGet<IpoRecord[]>(`/ipo${qs ? `?${qs}` : ''}`, signal);
}

export function fetchIpoFilters(signal?: AbortSignal) {
  return apiGet<IpoFilterOptions>('/ipo/filters', signal);
}

export function fetchIpoBySlug(slug: string, signal?: AbortSignal) {
  return apiGet<IpoRecord>(`/ipo/${encodeURIComponent(slug)}`, signal);
}

export function fetchMarketOverview(signal?: AbortSignal) {
  return apiGet<MarketOverviewResponse>('/market/overview', signal);
}
