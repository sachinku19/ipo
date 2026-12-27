import type { HealthResponse, MarketOverviewResponse } from '@ipovista/shared-types';
import { apiGet } from '../lib/apiClient';

export function fetchSystemHealth(signal?: AbortSignal) {
  return apiGet<HealthResponse>('/health', signal);
}

export function fetchMarketOverview(signal?: AbortSignal) {
  return apiGet<MarketOverviewResponse>('/market/overview', signal);
}
