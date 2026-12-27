import type {
  AdvancedComparisonResult,
  AnomalyObservation,
  ApiSuccessResponse,
  HistoricalBacktestResult,
  IntelligenceOverviewResponse,
  PersonalizedInsight,
  ResearchScoreBreakdownResult,
  SectorAnalyticsResult,
  StructuredResearchReport,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError } from '../lib/apiClient';

async function intelFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiClientError(
      response.status,
      payload?.error?.code ?? 'REQUEST_ERROR',
      payload?.error?.message ?? `Request failed with HTTP ${response.status}`
    );
  }
  return payload as T;
}

export function fetchIntelligenceOverview() {
  return intelFetch<ApiSuccessResponse<IntelligenceOverviewResponse>>('/intelligence/overview');
}

export function fetchIpoIntelligence(slug: string) {
  return intelFetch<
    ApiSuccessResponse<{
      ipo: { slug: string; companyName: string; category: string; status: string; isDevelopmentFixture: boolean };
      anomalies: AnomalyObservation[];
      scores: ResearchScoreBreakdownResult;
      analyticsServiceStatus: string;
    }>
  >(`/intelligence/ipo/${encodeURIComponent(slug)}`);
}

export function compareIpos(slugs: string[]) {
  return intelFetch<ApiSuccessResponse<AdvancedComparisonResult>>('/intelligence/compare', {
    method: 'POST',
    body: JSON.stringify({ slugs }),
  });
}

export function fetchSectorAnalytics(includeFixtures = false) {
  return intelFetch<ApiSuccessResponse<SectorAnalyticsResult>>(
    `/intelligence/sectors?includeFixtures=${includeFixtures}`
  );
}

export function fetchHistoricalBacktest() {
  return intelFetch<ApiSuccessResponse<HistoricalBacktestResult>>('/intelligence/historical-performance');
}

export function fetchPersonalizedInsights() {
  return intelFetch<ApiSuccessResponse<PersonalizedInsight[]>>('/intelligence/personalized');
}

export function updatePersonalizedStatus(insightId: string, status: 'READ' | 'SAVED' | 'DISMISSED') {
  return intelFetch<ApiSuccessResponse<{ id: string; status: string }>>(
    `/intelligence/personalized/${encodeURIComponent(insightId)}`,
    { method: 'PATCH', body: JSON.stringify({ status }) }
  );
}

export function fetchIntelligenceReports() {
  return intelFetch<ApiSuccessResponse<StructuredResearchReport[]>>('/intelligence/reports');
}

export function generateIntelligenceReport(ipoSlugs: string[], title?: string) {
  return intelFetch<ApiSuccessResponse<StructuredResearchReport>>('/intelligence/reports', {
    method: 'POST',
    body: JSON.stringify({ ipoSlugs, ...(title ? { title } : {}) }),
  });
}
