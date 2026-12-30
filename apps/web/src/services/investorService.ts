import type {
  AllotmentOutcomeRecord,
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
import { apiGet, apiMutate } from '../lib/apiClient';

export const getWatchlist = () => apiGet<WatchlistItemRecord[]>('/watchlist');
export const addWatchlist = (body: { ipoSlug: string; companyName?: string; notes?: string; tag?: string }) =>
  apiMutate<WatchlistItemRecord>('POST', '/watchlist', body);
export const removeWatchlist = (id: string) =>
  apiMutate<{ deleted: boolean }>('DELETE', `/watchlist/${encodeURIComponent(id)}`);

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
}) => apiMutate<ApplicationRecord>('POST', '/applications', body);
export const transitionApplication = (id: string, newStatus: ApplicationStatus, note?: string) =>
  apiMutate<{ application: ApplicationRecord; event: ApplicationEventRecord }>(
    'POST',
    `/applications/${encodeURIComponent(id)}/status`,
    { newStatus, note }
  );
export const getApplicationEvents = (id: string) =>
  apiGet<ApplicationEventRecord[]>(`/applications/${encodeURIComponent(id)}/events`);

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
}) => apiMutate<AllotmentOutcomeRecord>('POST', '/allotment/manual-result', body);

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
  notes?: string | null;
}) => apiMutate<PortfolioEntryRecord>('POST', '/portfolio', body);
export const updatePortfolioEntry = (
  id: string,
  patch: Partial<{
    allottedQuantity: number;
    issuePrice: number;
    currentPrice: number | null;
    exitPrice: number | null;
    charges: number;
    notes: string | null;
  }>
) => apiMutate<PortfolioEntryRecord>('PATCH', `/portfolio/${encodeURIComponent(id)}`, patch);
export const removePortfolioEntry = (id: string) =>
  apiMutate<{ deleted: boolean }>('DELETE', `/portfolio/${encodeURIComponent(id)}`);

export const getNotifications = () => apiGet<NotificationRecord[]>('/notifications');
export const markNotificationRead = (id: string) =>
  apiMutate<{ read: boolean }>('PATCH', `/notifications/${encodeURIComponent(id)}/read`);
export const markAllNotificationsRead = () => apiMutate<{ updated: number }>('POST', '/notifications/read-all');
export const getNotificationPrefs = () => apiGet<NotificationPreferencesRecord>('/notifications/preferences');
export const updateNotificationPrefs = (patch: Partial<NotificationPreferencesRecord>) =>
  apiMutate<NotificationPreferencesRecord>('PATCH', '/notifications/preferences', patch);
