import type {
  AdminAuditEvent,
  AdminJobRecord,
  AdminOverviewMetrics,
  AdminUserSummary,
  ApiSuccessResponse,
  DataReviewRecord,
  DataRevisionRecord,
  IntegrationStatusRecord,
  ManagedIpoRecord,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError } from '../lib/apiClient';

const ACCESS_TOKEN_KEY = 'ipovista_access_token';

// Sends verified Bearer JWT for admin authentication (never trusts client-supplied roles).
export function getAdminAuthHeaders(): Record<string, string> {
  try {
    const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

async function adminRequest<T>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: unknown
): Promise<ApiSuccessResponse<T>> {
  const res = await fetch(`${API_CONFIG.baseUrl}/admin${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...getAdminAuthHeaders(),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? 'ADMIN_ERROR',
      json?.error?.message ?? `Admin request failed (${res.status})`
    );
  }
  return json as ApiSuccessResponse<T>;
}

export const getAdminOverview = () => adminRequest<AdminOverviewMetrics>('GET', '/overview');
export const getAdminIpos = () => adminRequest<ManagedIpoRecord[]>('GET', '/ipos');
export const createAdminIpo = (body: Record<string, unknown>) => adminRequest<ManagedIpoRecord>('POST', '/ipos', body);
export const publishAdminIpo = (id: string) => adminRequest<ManagedIpoRecord>('POST', `/ipos/${id}/publish`);
export const archiveAdminIpo = (id: string) => adminRequest<ManagedIpoRecord>('POST', `/ipos/${id}/archive`);
export const getAdminIpoRevisions = (id: string) => adminRequest<DataRevisionRecord[]>('GET', `/ipos/${id}/revisions`);

export const getDataReviews = () => adminRequest<DataReviewRecord[]>('GET', '/data-reviews');
export const approveDataReview = (id: string, note?: string) =>
  adminRequest<DataReviewRecord>('POST', `/data-reviews/${id}/approve`, { note });
export const rejectDataReview = (id: string, note?: string) =>
  adminRequest<DataReviewRecord>('POST', `/data-reviews/${id}/reject`, { note });

export const getAdminIntegrations = () => adminRequest<IntegrationStatusRecord[]>('GET', '/integrations');
export const getAdminJobs = () => adminRequest<AdminJobRecord[]>('GET', '/jobs');
export const getAdminAuditLogs = () => adminRequest<AdminAuditEvent[]>('GET', '/audit-logs');
export const getAdminUsers = () => adminRequest<AdminUserSummary[]>('GET', '/users');
export const suspendAdminUser = (id: string, reason: string) =>
  adminRequest<AdminUserSummary>('POST', `/users/${id}/suspend`, { reason });
export const reactivateAdminUser = (id: string, reason: string) =>
  adminRequest<AdminUserSummary>('POST', `/users/${id}/reactivate`, { reason });
export const getSystemHealth = () =>
  adminRequest<{
    api: string;
    nodeVersion: string;
    uptimeSeconds: number;
    memoryMb: number;
    integrations: IntegrationStatusRecord[];
    timestamp: string;
  }>('GET', '/system-health');

export interface ExtractedIpoDraftPayload {
  companyName: string;
  slug: string;
  symbol: string | null;
  category: 'MAINBOARD' | 'SME';
  exchange: 'NSE' | 'BSE' | 'NSE_BSE';
  industry: string | null;
  status: 'ANNOUNCED' | 'UPCOMING' | 'OPEN' | 'CLOSED' | 'ALLOTTED' | 'LISTED' | 'WITHDRAWN';
  priceBandLow: number | null;
  priceBandHigh: number | null;
  lotSize: number | null;
  issueSizeCr: number | null;
  freshIssueCr: number | null;
  offerForSaleCr: number | null;
  openDate: string | null;
  closeDate: string | null;
  allotmentDate: string | null;
  dematRefundDate: string | null;
  listingDate: string | null;
  listingGainPct: number | null;
  registrar: string | null;
  leadManagers: string[];
  subscription: {
    total: number | null;
    qib: number | null;
    nii: number | null;
    retail: number | null;
    employee: number | null;
  };
  profile: {
    description: string | null;
    businessModel: string | null;
    simpleExplanation: string | null;
    productsAndServices: string[];
    revenueSources: string[];
    geographicalPresence: string | null;
    majorCustomers: string[];
    competitiveAdvantages: string[];
  };
  financials: Array<{
    financialYear: string;
    isEstimate: boolean;
    revenueCr: number | null;
    ebitdaCr: number | null;
    ebitdaMarginPct: number | null;
    patCr: number | null;
    patMarginPct: number | null;
    eps: number | null;
    netWorthCr: number | null;
    borrowingsCr: number | null;
    operatingCashFlowCr: number | null;
  }>;
  shareholding: {
    preIpoPromoterPct: number | null;
    postIpoPromoterPct: number | null;
    publicPct: number | null;
    promoters: string[];
    notes: string[];
  };
  objectives: Array<{
    category: 'CAPEX' | 'DEBT_REPAYMENT' | 'WORKING_CAPITAL' | 'GENERAL_CORPORATE' | 'ACQUISITION' | 'OTHER';
    title: string;
    description: string | null;
    amountCr: number | null;
    percentageOfFreshIssue: number | null;
  }>;
  peers: Array<{
    companyName: string;
    ticker: string | null;
    reportingPeriod: string | null;
    revenueCr: number | null;
    ebitdaMarginPct: number | null;
    patMarginPct: number | null;
    eps: number | null;
    peRatio: number | null;
    debtToEquity: number | null;
  }>;
  risks: Array<{
    category:
      | 'BUSINESS'
      | 'FINANCIAL'
      | 'INDUSTRY'
      | 'CUSTOMER_CONCENTRATION'
      | 'SUPPLIER_CONCENTRATION'
      | 'LEGAL_REGULATORY'
      | 'PROMOTER'
      | 'OPERATIONAL'
      | 'MARKET';
    title: string;
    simpleExplanation: string;
    pageReference: string | null;
  }>;
}

export interface IngestionDraftRecord {
  _id: string;
  filename: string;
  status: 'EXTRACTED' | 'PUBLISHED' | 'FAILED';
  pageCount: number;
  extractedFieldsCount: number;
  totalTrackableFields: number;
  missingFields: string[];
  modelUsed: string;
  providerUsed: string;
  publishedSlug: string | null;
  payload: ExtractedIpoDraftPayload;
  errorMessage: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

async function adminDelete<T>(path: string): Promise<ApiSuccessResponse<T>> {
  const res = await fetch(`${API_CONFIG.baseUrl}/admin${path}`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      ...getAdminAuthHeaders(),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? 'ADMIN_ERROR',
      json?.error?.message ?? `Admin request failed (${res.status})`
    );
  }
  return json as ApiSuccessResponse<T>;
}

export const extractPdfToIpoDraft = (filename: string, contentBase64: string) =>
  adminRequest<IngestionDraftRecord>('POST', '/pdf-ingest/extract', { filename, contentBase64 });

export const listIngestionDrafts = () =>
  adminRequest<IngestionDraftRecord[]>('GET', '/pdf-ingest/drafts');

export const publishIngestionDraft = (id: string, payload: ExtractedIpoDraftPayload) =>
  adminRequest<{ slug: string; draft: IngestionDraftRecord }>('POST', `/pdf-ingest/drafts/${id}/publish`, { payload });

export const deleteIngestionDraft = (id: string) =>
  adminDelete<{ deleted: boolean }>(`/pdf-ingest/drafts/${id}`);
