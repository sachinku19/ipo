import type {
  AllotmentOutcomeRecord,
  ApiSuccessResponse,
  ApplicationEventRecord,
  ApplicationRecord,
  ApplicationStatus,
  NotificationPreferencesRecord,
  NotificationRecord,
  PortfolioEntryRecord,
  PortfolioPerformanceSummary,
  RegistrarInfo,
  WatchlistItemRecord,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError, apiGet } from '../lib/apiClient';

async function mutate<T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown
): Promise<ApiSuccessResponse<T>> {
  let token: string | null = null;
  try {
    token = window.localStorage.getItem('ipovista_access_token');
  } catch {
    token = null;
  }
  const res = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? 'REQUEST_ERROR',
      json?.error?.message ?? `Request failed (${res.status})`
    );
  }
  return json as ApiSuccessResponse<T>;
}

export const getWatchlist = () => apiGet<WatchlistItemRecord[]>('/watchlist');
export const addWatchlist = (body: { ipoSlug: string; companyName?: string; notes?: string; tag?: string }) =>
  mutate<WatchlistItemRecord>('POST', '/watchlist', body);
export const removeWatchlist = (id: string) => mutate<{ deleted: boolean }>('DELETE', `/watchlist/${id}`);

export const getApplications = () => apiGet<ApplicationRecord[]>('/applications');
export const createApplication = (body: {
  ipoSlug: string;
  companyName: string;
  applicationDate: string;
  category: ApplicationRecord['category'];
  lots: number;
  lotSize: number;
  appliedPrice: number;
  upiMandateStatus?: ApplicationRecord['upiMandateStatus'];
  applicationRef?: string;
  notes?: string;
  initialStatus?: 'DRAFT' | 'SUBMITTED';
}) => mutate<ApplicationRecord>('POST', '/applications', body);
export const transitionApplication = (id: string, newStatus: ApplicationStatus, note?: string) =>
  mutate<{ application: ApplicationRecord; event: ApplicationEventRecord }>('POST', `/applications/${id}/status`, {
    newStatus,
    note,
  });
export const getApplicationEvents = (id: string) => apiGet<ApplicationEventRecord[]>(`/applications/${id}/events`);

export const getAllotmentOverview = () =>
  apiGet<{ outcomes: AllotmentOutcomeRecord[]; registrars: RegistrarInfo[] }>('/allotment');
export const recordManualAllotment = (body: {
  ipoSlug: string;
  companyName: string;
  outcome: AllotmentOutcomeRecord['outcome'];
  allottedQuantity?: number | null;
  refundStatus: AllotmentOutcomeRecord['refundStatus'];
  dematCreditStatus: AllotmentOutcomeRecord['dematCreditStatus'];
  referenceNote?: string;
}) => mutate<AllotmentOutcomeRecord>('POST', '/allotment/manual-result', body);

export const getPortfolio = () => apiGet<PortfolioEntryRecord[]>('/portfolio');
export const getPortfolioPerformance = () => apiGet<PortfolioPerformanceSummary>('/portfolio/performance');
export const addPortfolioEntry = (body: {
  ipoSlug: string;
  companyName: string;
  appliedQuantity: number;
  allottedQuantity: number;
  issuePrice: number;
  currentPrice?: number | null;
  exitPrice?: number | null;
  charges?: number;
}) => mutate<PortfolioEntryRecord>('POST', '/portfolio', body);
export const removePortfolioEntry = (id: string) => mutate<{ deleted: boolean }>('DELETE', `/portfolio/${id}`);

export const getNotifications = () => apiGet<NotificationRecord[]>('/notifications');
export const markNotificationRead = (id: string) => mutate<{ read: boolean }>('PATCH', `/notifications/${id}/read`);
export const markAllNotificationsRead = () => mutate<{ updated: number }>('POST', '/notifications/read-all');
export const getNotificationPrefs = () => apiGet<NotificationPreferencesRecord>('/notifications/preferences');
export const updateNotificationPrefs = (patch: Partial<NotificationPreferencesRecord>) =>
  mutate<NotificationPreferencesRecord>('PATCH', '/notifications/preferences', patch);
