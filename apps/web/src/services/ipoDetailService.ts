import type {
  ApiSuccessResponse,
  CompanyProfile,
  DerivedAnalyticsSummary,
  FinancialStatementPeriod,
  IpoDeepAnalysisResponse,
  IpoDocument,
  IssueObjective,
  IssueStructureSummary,
  PeerComparisonEntry,
  RiskDisclosure,
  ShareholdingStructure,
  ValuationAnalysis,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError, apiGet } from '../lib/apiClient';

export function fetchCompanyProfile(slug: string, signal?: AbortSignal) {
  return apiGet<CompanyProfile | null>(`/ipo/${encodeURIComponent(slug)}/profile`, signal);
}

export function fetchIssueStructure(slug: string, signal?: AbortSignal) {
  return apiGet<IssueStructureSummary>(`/ipo/${encodeURIComponent(slug)}/issue-structure`, signal);
}

export function fetchFinancialStatements(slug: string, signal?: AbortSignal) {
  return apiGet<{
    statements: FinancialStatementPeriod[];
    analytics: DerivedAnalyticsSummary;
  }>(`/ipo/${encodeURIComponent(slug)}/financials`, signal);
}

export function fetchValuation(slug: string, price?: number, signal?: AbortSignal) {
  const qs = price && price > 0 ? `?price=${encodeURIComponent(price)}` : '';
  return apiGet<ValuationAnalysis>(`/ipo/${encodeURIComponent(slug)}/valuation${qs}`, signal);
}

export function fetchPeers(slug: string, signal?: AbortSignal) {
  return apiGet<PeerComparisonEntry[]>(`/ipo/${encodeURIComponent(slug)}/peers`, signal);
}

export function fetchShareholding(slug: string, signal?: AbortSignal) {
  return apiGet<ShareholdingStructure | null>(`/ipo/${encodeURIComponent(slug)}/shareholding`, signal);
}

export function fetchObjectives(slug: string, signal?: AbortSignal) {
  return apiGet<IssueObjective[]>(`/ipo/${encodeURIComponent(slug)}/objectives`, signal);
}

export function fetchRisks(slug: string, category?: string, signal?: AbortSignal) {
  const qs = category && category !== 'ALL' ? `?category=${encodeURIComponent(category)}` : '';
  return apiGet<RiskDisclosure[]>(`/ipo/${encodeURIComponent(slug)}/risks${qs}`, signal);
}

export function fetchDocuments(slug: string, signal?: AbortSignal) {
  return apiGet<IpoDocument[]>(`/ipo/${encodeURIComponent(slug)}/documents`, signal);
}

export function fetchIpoAiAnalysis(slug: string, signal?: AbortSignal) {
  return apiGet<IpoDeepAnalysisResponse>(`/ipo/${encodeURIComponent(slug)}/ai-analysis`, signal);
}

export async function generateIpoAiAnalysis(
  slug: string,
  options: { force?: boolean } = {}
): Promise<ApiSuccessResponse<IpoDeepAnalysisResponse>> {
  let token: string | null = null;
  try {
    token = window.localStorage.getItem('ipovista_access_token');
  } catch {
    token = null;
  }
  const response = await fetch(`${API_CONFIG.baseUrl}/ipo/${encodeURIComponent(slug)}/ai-analysis`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ force: Boolean(options.force) }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiClientError(
      response.status,
      payload?.error?.code ?? 'REQUEST_ERROR',
      payload?.error?.message ?? `Request failed with HTTP ${response.status}`
    );
  }
  return payload as ApiSuccessResponse<IpoDeepAnalysisResponse>;
}
