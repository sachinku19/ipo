export type WorkspaceRole =
  | 'ORG_OWNER'
  | 'WORKSPACE_ADMIN'
  | 'RESEARCH_ANALYST'
  | 'RESEARCH_REVIEWER'
  | 'VIEWER';

export type EnterpriseApiScope =
  | 'ipo:read'
  | 'market:read'
  | 'research:read'
  | 'documents:read';

export interface Organization {
  id: string;
  name: string;
  ownerId: string;
  planTier: 'ENTERPRISE_TRIAL' | 'ENTERPRISE_CONTRACT';
  seatLimit: number;
  apiMonthlyQuota: number;
  createdAt: string;
}

export interface WorkspaceMember {
  userId: string;
  role: WorkspaceRole;
  addedAt: string;
}

export interface WorkspaceComment {
  id: string;
  workspaceId: string;
  ipoSlug: string | null;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface WorkspaceActivity {
  id: string;
  workspaceId: string;
  actorId: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface ResearchWorkspace {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  members: WorkspaceMember[];
  sharedReportIds: string[];
  retentionDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface EnterpriseApiKeyRecord {
  id: string;
  organizationId: string;
  label: string;
  keyPrefix: string; // e.g. "ipov_ent_abcd" (safe to display)
  keyHash: string;   // SHA-256 hex (raw secret NEVER persisted)
  scopes: EnterpriseApiScope[];
  monthlyQuota: number;
  requestsUsed: number;
  revoked: boolean;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface ModelRegistryEntry {
  id: string;
  provider: string;
  modelName: string;
  status: 'UNCONFIGURED' | 'EVALUATION' | 'ACTIVE' | 'DEPRECATED';
  evaluationNote: string;
}

export interface PromptRegistryEntry {
  id: string;
  name: string;
  version: string;
  purpose: string;
  groundingRequired: boolean;
  updatedAt: string;
}

export interface IngestionPipelineStageStatus {
  category: string;
  layer: 'RAW' | 'NORMALIZED' | 'VERIFIED' | 'DERIVED';
  providerConfigured: boolean;
  lastRunAt: string | null;
  status: 'IDLE_UNCONFIGURED' | 'READY' | 'DEGRADED';
  note: string;
}
