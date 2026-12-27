export type AdminRole =
  | 'SUPER_ADMIN'
  | 'PLATFORM_ADMIN'
  | 'IPO_EDITOR'
  | 'DATA_VERIFIER'
  | 'RESEARCH_REVIEWER'
  | 'SUPPORT_ADMIN'
  | 'READ_ONLY_ADMIN';

export type AdminPermission =
  | 'ipo.read'
  | 'ipo.create'
  | 'ipo.update'
  | 'ipo.publish'
  | 'ipo.archive'
  | 'market_data.read'
  | 'market_data.verify'
  | 'market_data.reject'
  | 'documents.review'
  | 'research.review'
  | 'users.read'
  | 'users.suspend'
  | 'notifications.manage'
  | 'integrations.manage'
  | 'audit.read'
  | 'system.read'
  | 'settings.manage';

export type WorkflowState = 'DRAFT' | 'REVIEW' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';

export interface AdminAuditEvent {
  id: string;
  actorId: string;
  actorRole: AdminRole;
  action: string;
  resourceType: string;
  resourceId: string;
  timestamp: string;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  reason: string | null;
  requestId: string | null;
}

export interface ManagedIpoRecord {
  id: string;
  slug: string;
  companyName: string;
  category: 'MAINBOARD' | 'SME';
  exchange: 'NSE' | 'BSE' | 'NSE_BSE';
  workflowState: WorkflowState;
  priceLow: number | null;
  priceHigh: number | null;
  lotSize: number | null;
  issueSizeCr: number | null;
  freshIssueCr: number | null;
  ofsCr: number | null;
  openDate: string | null;
  closeDate: string | null;
  listingDate: string | null;
  version: number;
  updatedBy: string;
  updatedAt: string;
}

export interface DataRevisionRecord {
  id: string;
  ipoId: string;
  version: number;
  actorId: string;
  timestamp: string;
  snapshot: Record<string, unknown>;
  note: string | null;
}

export interface DataReviewRecord {
  id: string;
  category: 'IPO' | 'FINANCIAL' | 'GMP' | 'SUBSCRIPTION' | 'DOCUMENT_EXTRACTION';
  resourceId: string;
  fieldName: string;
  existingValue: string | null;
  proposedValue: string;
  sourceName: string;
  sourceUrl: string | null;
  observedAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'DISPUTED' | 'UNAVAILABLE';
  decisionNote: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface IntegrationStatusRecord {
  id: string;
  name: string;
  category: string;
  configured: boolean;
  healthStatus: 'ONLINE' | 'OFFLINE' | 'NOT_CONFIGURED' | 'RESTRICTED';
  lastCheckedAt: string;
  note: string;
}

export interface AdminJobRecord {
  id: string;
  type: 'PDF_INGESTION' | 'AI_REPORT' | 'DATA_SYNC' | 'NOTIFICATION_DISPATCH';
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  provider: string;
  attempts: number;
  idempotencyKey: string;
  startedAt: string;
  finishedAt: string | null;
  errorMessage: string | null;
}

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  role: 'INVESTOR' | AdminRole;
  status: 'ACTIVE' | 'SUSPENDED';
  registeredAt: string;
  lastActiveAt: string;
}

export interface AdminOverviewMetrics {
  ipoOperations: {
    managedTotal: number;
    drafts: number;
    published: number;
    archived: number;
    pendingReviews: number;
  };
  dataOperations: {
    pendingDataReviews: number;
    approvedReviews: number;
    rejectedReviews: number;
    configuredProviders: number;
    totalProviders: number;
  };
  aiOperations: {
    aiProviderConfigured: boolean;
    aiMode: string;
  };
  userOperations: {
    registeredUsers: number;
    suspendedUsers: number;
  };
  infrastructure: {
    apiStatus: 'ok';
    databaseConnected: boolean;
    analyticsServiceStatus: 'ONLINE' | 'OFFLINE';
    gmpModuleEnabled: boolean;
    jobsFailed: number;
    auditEventCount: number;
  };
  generatedAt: string;
}
