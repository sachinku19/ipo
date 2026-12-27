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
