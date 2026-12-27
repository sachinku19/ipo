import type {
  ApiSuccessResponse,
  BillingCycle,
  PlanTier,
  ReferralSummary,
  SubscriptionPlan,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  UsageSummary,
  UserSubscription,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError } from '../lib/apiClient';
import { getAdminId } from './adminService';

async function bizFetch<T>(path: string, init?: RequestInit): Promise<T> {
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

const adminHeaders = () => ({ 'x-admin-id': getAdminId() });

export const fetchPlans = () => bizFetch<ApiSuccessResponse<SubscriptionPlan[]>>('/plans');
export const fetchSubscription = () => bizFetch<ApiSuccessResponse<UserSubscription>>('/billing/subscription');
export const fetchUsage = () => bizFetch<ApiSuccessResponse<UsageSummary>>('/usage');
export const startCheckout = (tier: 'PRO' | 'PREMIUM', billingCycle: BillingCycle) =>
  bizFetch<ApiSuccessResponse<unknown>>('/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ tier, billingCycle }),
  });
export const cancelSubscription = () =>
  bizFetch<ApiSuccessResponse<UserSubscription>>('/billing/cancel', { method: 'POST' });

export const fetchMyTickets = () => bizFetch<ApiSuccessResponse<SupportTicket[]>>('/support/tickets');
export const createTicket = (payload: {
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  subject: string;
  description: string;
  relatedIpoSlug?: string | null;
}) =>
  bizFetch<ApiSuccessResponse<SupportTicket>>('/support/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const fetchReferralSummary = () => bizFetch<ApiSuccessResponse<ReferralSummary>>('/referrals');

export const fetchAdminBillingOverview = () =>
  bizFetch<
    ApiSuccessResponse<{
      subscriptions: UserSubscription[];
      webhookEvents: Array<{ id: string; provider: string; eventId: string; eventType: string; signatureVerified: boolean; receivedAt: string }>;
      usageRecordsCount: number;
      gatewayConfigured: boolean;
    }>
  >('/admin/billing/overview', { headers: adminHeaders() });

export const adminAssignUserPlan = (userId: string, tier: PlanTier, reason?: string) =>
  bizFetch<ApiSuccessResponse<UserSubscription>>('/admin/billing/assign-plan', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ userId, tier, status: 'ACTIVE', reason }),
  });

export const fetchAdminSupportTickets = () =>
  bizFetch<ApiSuccessResponse<SupportTicket[]>>('/admin/support/tickets', { headers: adminHeaders() });

export const adminUpdateTicket = (id: string, status: SupportTicketStatus, resolutionNote?: string) =>
  bizFetch<ApiSuccessResponse<SupportTicket>>(`/admin/support/tickets/${id}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify({ status, resolutionNote }),
  });
