import crypto from 'node:crypto';
import type {
  EnterpriseApiKeyRecord,
  EnterpriseApiScope,
  IngestionPipelineStageStatus,
  ModelRegistryEntry,
  Organization,
  PromptRegistryEntry,
  ResearchWorkspace,
  WorkspaceActivity,
  WorkspaceComment,
  WorkspaceRole,
} from '@ipovista/shared-types';
import { env } from '../../config/env.js';

const orgsStore = new Map<string, Organization>();
const workspacesStore = new Map<string, ResearchWorkspace>();
const commentsStore: WorkspaceComment[] = [];
const activityStore: WorkspaceActivity[] = [];
const apiKeysStore = new Map<string, EnterpriseApiKeyRecord>();

export const MODEL_REGISTRY: ModelRegistryEntry[] = [
  {
    id: 'mdl-none',
    provider: 'none',
    modelName: 'disabled',
    status: 'ACTIVE',
    evaluationNote: 'Default safe mode: AI responses disabled until credentials and evaluation dataset are configured.',
  },
  {
    id: 'mdl-openai',
    provider: 'openai',
    modelName: 'configurable',
    status: env.AI_PROVIDER === 'openai' ? 'EVALUATION' : 'UNCONFIGURED',
    evaluationNote: 'No comparative quality claim made without measured citation & hallucination benchmarks.',
  },
  {
    id: 'mdl-gemini',
    provider: 'gemini',
    modelName: 'configurable',
    status: env.AI_PROVIDER === 'gemini' ? 'EVALUATION' : 'UNCONFIGURED',
    evaluationNote: 'No comparative quality claim made without measured citation & hallucination benchmarks.',
  },
];

export const PROMPT_REGISTRY: PromptRegistryEntry[] = [
  {
    id: 'prm-rhp-qa',
    name: 'ipo-rhp-grounded-qa',
    version: '1.0.0',
    purpose: 'Answer IPO questions strictly using retrieved prospectus chunks and deterministic Python calculations.',
    groundingRequired: true,
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'prm-risk-summary',
    name: 'ipo-risk-classification',
    version: '1.0.0',
    purpose: 'Categorize disclosed RHP risk factors with page references and plain-language notes.',
    groundingRequired: true,
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
];

export function getIngestionPipelineStatus(): IngestionPipelineStageStatus[] {
  return [
    { category: 'IPO Master Data', layer: 'RAW', providerConfigured: false, lastRunAt: null, status: 'IDLE_UNCONFIGURED', note: 'Authorize official exchange/provider adapter before enabling scheduled ingestion.' },
    { category: 'Subscription Snapshots', layer: 'NORMALIZED', providerConfigured: false, lastRunAt: null, status: 'IDLE_UNCONFIGURED', note: 'Idempotent snapshot schema ready; awaiting live provider feed.' },
    { category: 'GMP Observations', layer: 'RAW', providerConfigured: env.GMP_MODULE_ENABLED, lastRunAt: null, status: env.GMP_MODULE_ENABLED ? 'READY' : 'IDLE_UNCONFIGURED', note: 'Disabled by default pending legal & redistribution review.' },
    { category: 'Financial Ratios & Anomalies', layer: 'DERIVED', providerConfigured: true, lastRunAt: new Date().toISOString(), status: 'READY', note: 'Deterministic Python FastAPI analytics engine active on verified/labeled inputs.' },
  ];
}

function logActivity(workspaceId: string, actorId: string, action: string, detail: string) {
  activityStore.unshift({
    id: `act-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId,
    actorId,
    action,
    detail,
    createdAt: new Date().toISOString(),
  });
}

export function createOrganization(name: string, ownerId: string): Organization {
  const org: Organization = {
    id: `org-${crypto.randomUUID().slice(0, 8)}`,
    name,
    ownerId,
    planTier: 'ENTERPRISE_TRIAL',
    seatLimit: 10,
    apiMonthlyQuota: 50_000,
    createdAt: new Date().toISOString(),
  };
  orgsStore.set(org.id, org);
  return org;
}

export function getOrganization(orgId: string): Organization | null {
  return orgsStore.get(orgId) ?? null;
}

export function listOrganizationsForUser(userId: string): Organization[] {
  return Array.from(orgsStore.values()).filter((o) => {
    if (o.ownerId === userId) return true;
    return Array.from(workspacesStore.values()).some(
      (w) => w.organizationId === o.id && w.members.some((m) => m.userId === userId)
    );
  });
}

export function isOrgOwner(orgId: string, userId: string): boolean {
  return orgsStore.get(orgId)?.ownerId === userId;
}

export function createWorkspace(
  input: { organizationId: string; name: string; description?: string | null; retentionDays: number },
  creatorId: string
): ResearchWorkspace {
  const ts = new Date().toISOString();
  const ws: ResearchWorkspace = {
    id: `ws-${crypto.randomUUID().slice(0, 8)}`,
    organizationId: input.organizationId,
    name: input.name,
    description: input.description ?? null,
    members: [{ userId: creatorId, role: 'ORG_OWNER', addedAt: ts }],
    sharedReportIds: [],
    retentionDays: input.retentionDays,
    createdAt: ts,
    updatedAt: ts,
  };
  workspacesStore.set(ws.id, ws);
  logActivity(ws.id, creatorId, 'workspace.created', `Created workspace "${ws.name}".`);
  return ws;
}

export function getWorkspace(wsId: string): ResearchWorkspace | null {
  return workspacesStore.get(wsId) ?? null;
}

export function getMemberRole(ws: ResearchWorkspace, userId: string): WorkspaceRole | null {
  if (isOrgOwner(ws.organizationId, userId)) return 'ORG_OWNER';
  return ws.members.find((m) => m.userId === userId)?.role ?? null;
}

export function listWorkspacesForUser(userId: string): ResearchWorkspace[] {
  return Array.from(workspacesStore.values()).filter((w) => getMemberRole(w, userId) !== null);
}

export function addMemberToWorkspace(ws: ResearchWorkspace, userId: string, role: WorkspaceRole, actorId: string): ResearchWorkspace {
  const existing = ws.members.find((m) => m.userId === userId);
  if (existing) existing.role = role;
  else ws.members.push({ userId, role, addedAt: new Date().toISOString() });
  ws.updatedAt = new Date().toISOString();
  logActivity(ws.id, actorId, 'member.updated', `Set ${userId} role to ${role}.`);
  return ws;
}

export function addComment(wsId: string, authorId: string, body: string, ipoSlug?: string | null): WorkspaceComment {
  const comment: WorkspaceComment = {
    id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    ipoSlug: ipoSlug ?? null,
    authorId,
    body,
    createdAt: new Date().toISOString(),
  };
  commentsStore.unshift(comment);
  logActivity(wsId, authorId, 'comment.added', `Added research note${ipoSlug ? ` on ${ipoSlug}` : ''}.`);
  return comment;
}

export function listComments(wsId: string): WorkspaceComment[] {
  return commentsStore.filter((c) => c.workspaceId === wsId);
}

export function listActivity(wsId: string): WorkspaceActivity[] {
  return activityStore.filter((a) => a.workspaceId === wsId);
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function createEnterpriseApiKey(input: {
  organizationId: string;
  label: string;
  scopes: EnterpriseApiScope[];
  monthlyQuota: number;
  createdBy: string;
}): { record: Omit<EnterpriseApiKeyRecord, 'keyHash'>; secretOnce: string } {
  const rawSecret = `ipov_ent_${crypto.randomBytes(20).toString('hex')}`;
  const rec: EnterpriseApiKeyRecord = {
    id: `key-${crypto.randomUUID().slice(0, 8)}`,
    organizationId: input.organizationId,
    label: input.label,
    keyPrefix: rawSecret.slice(0, 14),
    keyHash: hashApiKey(rawSecret),
    scopes: input.scopes,
    monthlyQuota: input.monthlyQuota,
    requestsUsed: 0,
    revoked: false,
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
    revokedAt: null,
  };
  apiKeysStore.set(rec.id, rec);
  const { keyHash: _omitted, ...safe } = rec;
  return { record: safe, secretOnce: rawSecret };
}

export function listApiKeysForOrg(orgId: string): Array<Omit<EnterpriseApiKeyRecord, 'keyHash'>> {
  return Array.from(apiKeysStore.values())
    .filter((k) => k.organizationId === orgId)
    .map(({ keyHash: _omitted, ...safe }) => safe);
}

export function revokeApiKey(keyId: string): EnterpriseApiKeyRecord | null {
  const key = apiKeysStore.get(keyId);
  if (!key) return null;
  key.revoked = true;
  key.revokedAt = new Date().toISOString();
  return key;
}

export function verifyExternalApiKey(rawKey: string, requiredScope: EnterpriseApiScope): { ok: boolean; organizationId?: string; reason?: string } {
  const hash = hashApiKey(rawKey);
  const match = Array.from(apiKeysStore.values()).find((k) => k.keyHash === hash);
  if (!match) return { ok: false, reason: 'Invalid API key.' };
  if (match.revoked) return { ok: false, reason: 'API key has been revoked.' };
  if (match.requestsUsed >= match.monthlyQuota) return { ok: false, reason: 'API monthly quota exceeded.' };
  if (!match.scopes.includes(requiredScope)) return { ok: false, reason: `Missing required scope: ${requiredScope}` };
  match.requestsUsed += 1;
  return { ok: true, organizationId: match.organizationId };
}

export function getEnterpriseAdminOverview() {
  return {
    organizationsCount: orgsStore.size,
    workspacesCount: workspacesStore.size,
    apiKeysCount: apiKeysStore.size,
    activeApiKeysCount: Array.from(apiKeysStore.values()).filter((k) => !k.revoked).length,
    models: MODEL_REGISTRY,
    prompts: PROMPT_REGISTRY,
    ingestionPipeline: getIngestionPipelineStatus(),
    generatedAt: new Date().toISOString(),
  };
}
