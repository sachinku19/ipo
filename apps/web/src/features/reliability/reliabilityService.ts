import { apiGet, apiMutate } from '../../lib/apiClient';

export type ProviderHealthState =
  | 'OPERATIONAL'
  | 'DEGRADED'
  | 'UNAVAILABLE'
  | 'STALE'
  | 'NOT_CONFIGURED';

export type ConflictSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type ConflictResolutionStatus = 'OPEN' | 'APPROVED_A' | 'APPROVED_B' | 'REJECTED' | 'RESOLVED_MANUAL';
export type PublicTrustStatus = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNVERIFIED' | 'STALE' | 'CONFLICTING';

export interface ProviderHealthRecord {
  id: string;
  name: string;
  category: string;
  configured: boolean;
  status: ProviderHealthState;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  avgResponseMs: number | null;
  successPct: number | null;
  totalCalls: number;
  consecutiveFailures: number;
  note: string;
}

export interface ReliabilityOverview {
  overallHealthScore: number;
  availabilityPct: number;
  operationalCount: number;
  configuredCount: number;
  totalProviders: number;
  avgCompletenessPct: number;
  trackedIpos: number;
  unresolvedConflicts: number;
  criticalConflicts: number;
  staleRecords: number;
  pendingVerifications: number;
  distribution: Array<{ bucket: string; count: number }>;
  failureHistory: Array<{ hourLabel: string; failures: number; successes: number }>;
  sources: ProviderHealthRecord[];
  recentActivity: Array<{
    id: string;
    ipoSlug: string;
    companyName: string;
    fieldName: string;
    action: string;
    provenanceClass: string;
    verifiedAt: string;
  }>;
  disclaimer: string;
  updatedAt: string;
}

export interface IpoCompletenessItem {
  slug: string;
  companyName: string;
  status: string;
  category: string;
  overallPct: number;
  categories: Array<{
    key: string;
    label: string;
    filled: number;
    total: number;
    pct: number;
    missingFields: string[];
  }>;
  missingFields: string[];
  unverifiedFields: string[];
  lastUpdated: string;
  disclaimer: string;
}

export interface DataConflictItem {
  id: string;
  ipoSlug: string;
  companyName: string;
  fieldName: string;
  ruleCode: string;
  sourceAName: string;
  sourceAValue: string;
  sourceAUrl: string | null;
  sourceBName: string;
  sourceBValue: string;
  sourceBUrl: string | null;
  difference: string;
  differencePct: number | null;
  severity: ConflictSeverity;
  status: ConflictResolutionStatus;
  verificationNotes: string | null;
  detectedAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
}

export interface VerificationHistoryItem {
  id: string;
  ipoSlug: string;
  companyName: string;
  fieldName: string;
  action: string;
  selectedValue: string | null;
  sourceName: string;
  sourceUrl: string | null;
  provenanceClass: string;
  confidenceLevel: string;
  verificationNotes: string | null;
  actorId: string;
  actorRole: string;
  verifiedAt: string;
}

export interface PublicTrustResponse {
  slug: string;
  companyName: string;
  trustStatus: PublicTrustStatus;
  completenessPct: number;
  unresolvedConflicts: number;
  missingFieldCount: number;
  lastUpdated: string;
  sources: Array<{
    name: string;
    url: string | null;
    classification: string;
    verificationStatus: string;
    retrievedAt: string | null;
  }>;
  disclaimer: string;
}

export interface Paginated<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const fetchReliabilityOverview = (signal?: AbortSignal) =>
  apiGet<ReliabilityOverview>('/reliability/overview', signal);

export const fetchPublicTrust = (slug: string, signal?: AbortSignal) =>
  apiGet<PublicTrustResponse>(`/reliability/trust/${encodeURIComponent(slug)}`, signal);

export function fetchCompleteness(
  params: { search?: string; category?: string; sortBy?: string; page?: number; limit?: number },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.category) qs.set('category', params.category);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  return apiGet<Paginated<IpoCompletenessItem>>(`/reliability/completeness?${qs.toString()}`, signal);
}

export function fetchConflicts(
  params: { severity?: string; status?: string; search?: string; page?: number; limit?: number },
  signal?: AbortSignal
) {
  const qs = new URLSearchParams();
  if (params.severity) qs.set('severity', params.severity);
  if (params.status) qs.set('status', params.status);
  if (params.search) qs.set('search', params.search);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  return apiGet<Paginated<DataConflictItem>>(`/reliability/admin/conflicts?${qs.toString()}`, signal);
}

export const runReliabilityScan = () =>
  apiMutate<{ scannedIpos: number; newConflicts: number; skippedDuplicates: number; scannedAt: string }>(
    'POST',
    '/reliability/admin/run-scan'
  );

export const resolveConflict = (
  id: string,
  decision: 'APPROVED_A' | 'APPROVED_B' | 'REJECTED' | 'RESOLVED_MANUAL',
  notes?: string
) => apiMutate<DataConflictItem>('POST', `/reliability/admin/conflicts/${encodeURIComponent(id)}/resolve`, { decision, notes: notes || null });

export const rollbackConflict = (id: string) =>
  apiMutate<DataConflictItem>('POST', `/reliability/admin/conflicts/${encodeURIComponent(id)}/rollback`);

export const fetchVerificationHistory = (page = 1, limit = 20, signal?: AbortSignal) =>
  apiGet<Paginated<VerificationHistoryItem>>(`/reliability/admin/history?page=${page}&limit=${limit}`, signal);
