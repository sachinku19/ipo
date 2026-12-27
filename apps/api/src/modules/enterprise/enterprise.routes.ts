import { Router } from 'express';
import {
  addWorkspaceCommentSchema,
  addWorkspaceMemberSchema,
  createEnterpriseApiKeySchema,
  createOrgSchema,
  createWorkspaceSchema,
} from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import {
  addComment,
  addMemberToWorkspace,
  createEnterpriseApiKey,
  createOrganization,
  createWorkspace,
  getEnterpriseAdminOverview,
  getMemberRole,
  getOrganization,
  getWorkspace,
  isOrgOwner,
  listActivity,
  listApiKeysForOrg,
  listComments,
  listOrganizationsForUser,
  listWorkspacesForUser,
  revokeApiKey,
  verifyExternalApiKey,
} from './enterprise.service.js';

export const enterpriseRouter = Router();

function resolveUserId(headerVal: unknown): string {
  return String(headerVal ?? '').trim() || 'local-dev-user';
}

// Organizations
enterpriseRouter.get('/organizations', (req, res) => {
  sendSuccess(res, listOrganizationsForUser(resolveUserId(req.headers['x-user-id'])), 200, {
    requestId: req.requestId,
  });
});

enterpriseRouter.post('/organizations', (req, res, next) => {
  const parsed = createOrgSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid organization payload.', parsed.error.flatten()));
    return;
  }
  const org = createOrganization(parsed.data.name, resolveUserId(req.headers['x-user-id']));
  sendSuccess(res, org, 201, { requestId: req.requestId });
});

// Workspaces (strict organization isolation)
enterpriseRouter.get('/workspaces', (req, res) => {
  sendSuccess(res, listWorkspacesForUser(resolveUserId(req.headers['x-user-id'])), 200, {
    requestId: req.requestId,
  });
});

enterpriseRouter.post('/workspaces', (req, res, next) => {
  const parsed = createWorkspaceSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid workspace payload.', parsed.error.flatten()));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  const org = getOrganization(parsed.data.organizationId);
  if (!org) {
    next(HttpErrors.notFound('Organization not found.'));
    return;
  }
  if (!isOrgOwner(org.id, userId)) {
    next(HttpErrors.forbidden('Only organization owners can create workspaces.'));
    return;
  }
  sendSuccess(res, createWorkspace(parsed.data, userId), 201, { requestId: req.requestId });
});

enterpriseRouter.get('/workspaces/:id', (req, res, next) => {
  const ws = getWorkspace(String(req.params.id));
  if (!ws) {
    next(HttpErrors.notFound('Workspace not found.'));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  const role = getMemberRole(ws, userId);
  if (!role) {
    next(HttpErrors.forbidden('Cross-organization workspace access denied.'));
    return;
  }
  sendSuccess(
    res,
    { ...ws, myRole: role, comments: listComments(ws.id), activity: listActivity(ws.id) },
    200,
    { requestId: req.requestId }
  );
});

enterpriseRouter.post('/workspaces/:id/members', (req, res, next) => {
  const ws = getWorkspace(String(req.params.id));
  if (!ws) {
    next(HttpErrors.notFound('Workspace not found.'));
    return;
  }
  const actorId = resolveUserId(req.headers['x-user-id']);
  const role = getMemberRole(ws, actorId);
  if (role !== 'ORG_OWNER' && role !== 'WORKSPACE_ADMIN') {
    next(HttpErrors.forbidden('Workspace admin or org owner role required.'));
    return;
  }
  const parsed = addWorkspaceMemberSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid member payload.', parsed.error.flatten()));
    return;
  }
  sendSuccess(res, addMemberToWorkspace(ws, parsed.data.userId, parsed.data.role, actorId), 200, {
    requestId: req.requestId,
  });
});

enterpriseRouter.post('/workspaces/:id/comments', (req, res, next) => {
  const ws = getWorkspace(String(req.params.id));
  if (!ws) {
    next(HttpErrors.notFound('Workspace not found.'));
    return;
  }
  const authorId = resolveUserId(req.headers['x-user-id']);
  const role = getMemberRole(ws, authorId);
  if (!role) {
    next(HttpErrors.forbidden('Cross-organization workspace access denied.'));
    return;
  }
  if (role === 'VIEWER') {
    next(HttpErrors.forbidden('Viewers cannot post research comments.'));
    return;
  }
  const parsed = addWorkspaceCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid comment payload.', parsed.error.flatten()));
    return;
  }
  sendSuccess(res, addComment(ws.id, authorId, parsed.data.body, parsed.data.ipoSlug), 201, {
    requestId: req.requestId,
  });
});

// Enterprise API Key Management (hashed storage, secret shown once)
enterpriseRouter.get('/organizations/:orgId/api-keys', (req, res, next) => {
  const orgId = String(req.params.orgId);
  const userId = resolveUserId(req.headers['x-user-id']);
  if (!isOrgOwner(orgId, userId)) {
    next(HttpErrors.forbidden('Only organization owners can view API keys.'));
    return;
  }
  sendSuccess(res, listApiKeysForOrg(orgId), 200, { requestId: req.requestId });
});

enterpriseRouter.post('/api-keys', (req, res, next) => {
  const parsed = createEnterpriseApiKeySchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid API key request.', parsed.error.flatten()));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  if (!isOrgOwner(parsed.data.organizationId, userId)) {
    next(HttpErrors.forbidden('Only organization owners can issue API keys.'));
    return;
  }
  const { record, secretOnce } = createEnterpriseApiKey({ ...parsed.data, createdBy: userId });
  sendSuccess(
    res,
    { key: record, secretOnce, warning: 'Save this key now. Only its SHA-256 hash is stored.' },
    201,
    { requestId: req.requestId }
  );
});

enterpriseRouter.post('/api-keys/:keyId/revoke', (req, res, next) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  const keys = listOrganizationsForUser(userId).flatMap((o) => listApiKeysForOrg(o.id));
  const owned = keys.find((k) => k.id === req.params.keyId);
  if (!owned || !isOrgOwner(owned.organizationId, userId)) {
    next(HttpErrors.forbidden('Not authorized to revoke this API key.'));
    return;
  }
  const revoked = revokeApiKey(owned.id);
  sendSuccess(res, { id: revoked?.id, revoked: true, revokedAt: revoked?.revokedAt }, 200, {
    requestId: req.requestId,
  });
});

// Scoped external API gateway verification endpoint
enterpriseRouter.get('/v1/ping', (req, res, next) => {
  const rawKey = String(req.headers['x-api-key'] ?? '').trim();
  if (!rawKey) {
    next(HttpErrors.unauthorized('x-api-key header required.'));
    return;
  }
  const check = verifyExternalApiKey(rawKey, 'ipo:read');
  if (!check.ok) {
    next(HttpErrors.forbidden(check.reason ?? 'API key rejected.'));
    return;
  }
  sendSuccess(res, { ok: true, organizationId: check.organizationId, apiVersion: 'v1' }, 200, {
    requestId: req.requestId,
  });
});

// Platform-level Enterprise Admin (org owners do NOT get this automatically)
enterpriseRouter.get('/admin/overview', requireAdmin, requirePermission('system.read'), (req, res) => {
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'enterprise.admin.overview.read',
    resourceType: 'Platform',
    resourceId: 'enterprise',
  });
  sendSuccess(res, getEnterpriseAdminOverview(), 200, { requestId: req.requestId });
});
