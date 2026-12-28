import crypto from 'node:crypto';
import { Router } from 'express';
import type {
  AdminJobRecord,
  AdminOverviewMetrics,
  AdminUserSummary,
  DataReviewRecord,
  DataRevisionRecord,
  IntegrationStatusRecord,
  ManagedIpoRecord,
} from '@ipovista/shared-types';
import {
  adminIpoCreateSchema,
  adminIpoUpdateSchema,
  dataReviewDecisionSchema,
  userStatusActionSchema,
} from '@ipovista/validation';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { getRedisStatus, invalidateIpoCache } from '../../database/redis.js';
import { AppError, HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { getAiProviderStatus } from '../ai-providers/provider.factory.js';
import { REGISTRAR_DIRECTORY } from '../allotment/allotment.routes.js';
import {
  countAuditEventsAsync,
  listAuditEventsAsync,
  recordAuditEvent,
} from '../audit/audit.service.js';
import { UserModel } from '../auth/user.model.js';
import { IpoModel } from '../ipo/ipo.model.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';

const managedIpos = new Map<string, ManagedIpoRecord>();
const revisions = new Map<string, DataRevisionRecord[]>();
const dataReviews = new Map<string, DataReviewRecord>();
const jobsStore = new Map<string, AdminJobRecord>();
const usersStore = new Map<string, AdminUserSummary>([
  [
    'local-dev-user',
    {
      id: 'local-dev-user',
      name: 'Local Investor Account',
      email: 'investor@ipovista.local',
      role: 'INVESTOR',
      status: 'ACTIVE',
      registeredAt: '2026-12-27T00:00:00.000Z',
      lastActiveAt: new Date().toISOString(),
    },
  ],
]);

// Seed one honest pending review representing the Anjali Labtech development PDF fixture
dataReviews.set('rev-anjali-eps', {
  id: 'rev-anjali-eps',
  category: 'FINANCIAL',
  resourceId: 'anjali-labtech-ipo',
  fieldName: 'eps',
  existingValue: null,
  proposedValue: '13.40 (INR)',
  sourceName: 'User-provided Anjali Labtech IPO research PDF',
  sourceUrl: null,
  observedAt: '2026-12-27T00:00:00.000Z',
  status: 'PENDING',
  decisionNote: null,
  reviewedBy: null,
  reviewedAt: null,
});

async function probePythonHealth(): Promise<'ONLINE' | 'OFFLINE'> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const r = await fetch(`${env.ANALYTICS_SERVICE_URL}/health`, { signal: controller.signal });
    return r.ok ? 'ONLINE' : 'OFFLINE';
  } catch {
    return 'OFFLINE';
  } finally {
    clearTimeout(timer);
  }
}

async function buildIntegrationStatuses(): Promise<IntegrationStatusRecord[]> {
  const now = new Date().toISOString();
  const db = getDatabaseStatus();
  const redis = getRedisStatus();
  const py = await probePythonHealth();
  const ai = getAiProviderStatus();

  return [
    { id: 'int-api', name: 'Node Express API', category: 'Core Backend', configured: true, healthStatus: 'ONLINE', lastCheckedAt: now, note: `Running in ${env.NODE_ENV} mode.` },
    { id: 'int-db', name: 'MongoDB Persistence', category: 'Database', configured: db.configured, healthStatus: db.connected ? 'ONLINE' : db.configured ? 'OFFLINE' : 'NOT_CONFIGURED', lastCheckedAt: now, note: db.connected ? 'Connected.' : 'Set MONGODB_URI to enable persistent storage.' },
    { id: 'int-redis', name: 'Redis Cache (Upstash)', category: 'Cache & Sessions', configured: redis.configured, healthStatus: redis.connected ? 'ONLINE' : redis.configured ? 'OFFLINE' : 'NOT_CONFIGURED', lastCheckedAt: now, note: redis.connected ? 'Connected — caching IPO reads & refresh-token revocations.' : redis.configured ? 'Configured but unreachable; in-memory fallback active.' : 'Set REDIS_URL to enable shared caching.' },
    { id: 'int-py', name: 'Python FastAPI Analytics', category: 'Analytics & AI', configured: true, healthStatus: py, lastCheckedAt: now, note: `Probed ${env.ANALYTICS_SERVICE_URL}/health.` },
    { id: 'int-ai', name: 'LLM Provider', category: 'AI Research', configured: ai.configured, healthStatus: ai.configured ? 'ONLINE' : 'NOT_CONFIGURED', lastCheckedAt: now, note: ai.notice },
    { id: 'int-gmp', name: 'GMP Feed Gate', category: 'Compliance', configured: env.GMP_MODULE_ENABLED, healthStatus: env.GMP_MODULE_ENABLED ? 'ONLINE' : 'RESTRICTED', lastCheckedAt: now, note: env.GMP_MODULE_ENABLED ? 'Enabled by configuration.' : 'Disabled pending legal review.' },
    { id: 'int-reg', name: 'Registrar Lookup APIs', category: 'Allotment', configured: false, healthStatus: 'NOT_CONFIGURED', lastCheckedAt: now, note: `${REGISTRAR_DIRECTORY.length} portals listed; none expose verified public JSON APIs.` },
  ];
}

export const adminRouter = Router();

// Every admin route requires server-verified admin principal.
adminRouter.use(requireAdmin);

// Overview
adminRouter.get(
  '/overview',
  requirePermission('system.read'),
  asyncHandler(async (req, res) => {
    const dbConnected = getDatabaseStatus().connected;
    const [py, integrations, auditCount, dbUsersTotal, dbUsersSuspended, dbIposTotal] = await Promise.all([
      probePythonHealth(),
      buildIntegrationStatuses(),
      countAuditEventsAsync(),
      dbConnected ? UserModel.countDocuments() : Promise.resolve(usersStore.size),
      dbConnected
        ? UserModel.countDocuments({ suspended: true })
        : Promise.resolve(Array.from(usersStore.values()).filter((u) => u.status === 'SUSPENDED').length),
      dbConnected ? IpoModel.countDocuments() : Promise.resolve(0),
    ]);
    const ipos = Array.from(managedIpos.values());
    const revs = Array.from(dataReviews.values());
    const ai = getAiProviderStatus();

    const managedPublished = ipos.filter((i) => i.workflowState === 'PUBLISHED').length;
    const publishedCount = dbConnected ? Math.max(dbIposTotal, managedPublished) : managedPublished;

    const metrics: AdminOverviewMetrics = {
      ipoOperations: {
        managedTotal: dbConnected ? Math.max(ipos.length, dbIposTotal) : ipos.length,
        drafts: ipos.filter((i) => i.workflowState === 'DRAFT').length,
        published: publishedCount,
        archived: ipos.filter((i) => i.workflowState === 'ARCHIVED').length,
        pendingReviews: ipos.filter((i) => i.workflowState === 'REVIEW').length,
      },
      dataOperations: {
        pendingDataReviews: revs.filter((r) => r.status === 'PENDING').length,
        approvedReviews: revs.filter((r) => r.status === 'APPROVED').length,
        rejectedReviews: revs.filter((r) => r.status === 'REJECTED').length,
        configuredProviders: integrations.filter((i) => i.configured).length,
        totalProviders: integrations.length,
      },
      aiOperations: {
        aiProviderConfigured: ai.configured,
        aiMode: ai.mode,
      },
      userOperations: {
        registeredUsers: dbUsersTotal,
        suspendedUsers: dbUsersSuspended,
      },
      infrastructure: {
        apiStatus: 'ok',
        databaseConnected: dbConnected,
        analyticsServiceStatus: py,
        gmpModuleEnabled: env.GMP_MODULE_ENABLED,
        jobsFailed: Array.from(jobsStore.values()).filter((j) => j.status === 'FAILED').length,
        auditEventCount: auditCount,
      },
      generatedAt: new Date().toISOString(),
    };

    sendSuccess(res, metrics, 200, { requestId: req.requestId });
  })
);

// IPO Operations CRUD + revision history
adminRouter.get(
  '/ipos',
  requirePermission('ipo.read'),
  asyncHandler(async (req, res) => {
    const bySlug = new Map<string, ManagedIpoRecord>();
    for (const m of managedIpos.values()) {
      bySlug.set(m.slug, m);
    }
    if (getDatabaseStatus().connected) {
      const dbDocs = await IpoModel.find().sort({ lastUpdated: -1 }).lean<any[]>();
      for (const d of dbDocs) {
        if (!bySlug.has(d.slug)) {
          bySlug.set(d.slug, {
            id: String(d._id),
            slug: d.slug,
            companyName: d.companyName,
            category: d.category,
            exchange: d.exchange,
            workflowState: 'PUBLISHED',
            priceLow: d.priceBand?.low ?? null,
            priceHigh: d.priceBand?.high ?? null,
            lotSize: d.lotSize ?? null,
            issueSizeCr: d.issueSize ?? null,
            freshIssueCr: d.freshIssue ?? null,
            ofsCr: d.offerForSale ?? null,
            openDate: d.openDate ?? null,
            closeDate: d.closeDate ?? null,
            listingDate: d.listingDate ?? null,
            version: 1,
            updatedBy: d.source?.sourceName ?? 'mongodb',
            updatedAt: d.lastUpdated ?? new Date().toISOString(),
          });
        }
      }
    }
    sendSuccess(res, Array.from(bySlug.values()), 200, { requestId: req.requestId });
  })
);

adminRouter.post('/ipos', requirePermission('ipo.create'), validateBody(adminIpoCreateSchema), (req, res) => {
  const id = `mipo-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const record: ManagedIpoRecord = {
    id,
    slug: req.body.slug,
    companyName: req.body.companyName,
    category: req.body.category,
    exchange: req.body.exchange,
    workflowState: 'DRAFT',
    priceLow: req.body.priceLow ?? null,
    priceHigh: req.body.priceHigh ?? null,
    lotSize: req.body.lotSize ?? null,
    issueSizeCr: req.body.issueSizeCr ?? null,
    freshIssueCr: req.body.freshIssueCr ?? null,
    ofsCr: req.body.ofsCr ?? null,
    openDate: req.body.openDate ?? null,
    closeDate: req.body.closeDate ?? null,
    listingDate: req.body.listingDate ?? null,
    version: 1,
    updatedBy: req.admin!.id,
    updatedAt: now,
  };
  managedIpos.set(id, record);
  revisions.set(id, [{
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    ipoId: id,
    version: 1,
    actorId: req.admin!.id,
    timestamp: now,
    snapshot: { ...record },
    note: 'Initial draft created.',
  }]);
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'IPO_CREATED',
    resourceType: 'IPO',
    resourceId: id,
    newValue: { ...record },
    requestId: req.requestId ?? null,
  });
  sendSuccess(res, record, 201, { requestId: req.requestId });
});

adminRouter.patch('/ipos/:id', requirePermission('ipo.update'), validateBody(adminIpoUpdateSchema), (req, res) => {
  const record = managedIpos.get(String(req.params.id));
  if (!record) throw HttpErrors.notFound('Managed IPO record not found.');

  if (req.body.expectedVersion !== undefined && req.body.expectedVersion !== record.version) {
    throw new AppError(409, 'VERSION_CONFLICT', `Stale version (${req.body.expectedVersion} vs current ${record.version}).`);
  }

  const prev = { ...record };
  const { expectedVersion: _ev, note, ...patch } = req.body;
  Object.assign(record, patch);
  record.version += 1;
  record.updatedBy = req.admin!.id;
  record.updatedAt = new Date().toISOString();

  const revList = revisions.get(record.id) ?? [];
  revList.push({
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    ipoId: record.id,
    version: record.version,
    actorId: req.admin!.id,
    timestamp: record.updatedAt,
    snapshot: { ...record },
    note: note ?? 'Updated IPO record.',
  });
  revisions.set(record.id, revList);

  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'IPO_UPDATED',
    resourceType: 'IPO',
    resourceId: record.id,
    previousValue: prev,
    newValue: { ...record },
    reason: note ?? null,
    requestId: req.requestId ?? null,
  });
  sendSuccess(res, record, 200, { requestId: req.requestId });
});

adminRouter.post(
  '/ipos/:id/publish',
  requirePermission('ipo.publish'),
  asyncHandler(async (req, res) => {
    const record = managedIpos.get(String(req.params.id));
    if (!record) throw HttpErrors.notFound('Managed IPO record not found.');
    if (record.workflowState === 'ARCHIVED') {
      throw HttpErrors.badRequest('Archived IPO records cannot be published.');
    }
    const prev = { ...record };
    record.workflowState = 'PUBLISHED';
    record.version += 1;
    record.updatedBy = req.admin!.id;
    record.updatedAt = new Date().toISOString();

    if (getDatabaseStatus().connected) {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const status =
        record.listingDate && record.listingDate <= today
          ? 'LISTED'
          : record.closeDate && record.closeDate < today
            ? 'CLOSED'
            : record.openDate && record.openDate <= today
              ? 'OPEN'
              : 'UPCOMING';

      await IpoModel.findOneAndUpdate(
        { slug: record.slug },
        {
          $set: {
            name: `${record.companyName} IPO`,
            slug: record.slug,
            companyName: record.companyName,
            category: record.category,
            exchange: record.exchange,
            priceBand: {
              low: record.priceLow,
              high: record.priceHigh,
              currency: 'INR',
            },
            lotSize: record.lotSize,
            issueSize: record.issueSizeCr,
            freshIssue: record.freshIssueCr,
            offerForSale: record.ofsCr,
            issueUnit: 'INR_CRORE',
            openDate: record.openDate,
            closeDate: record.closeDate,
            listingDate: record.listingDate,
            status,
            sourceStatus: 'VERIFIED_OFFICIAL',
            isDevelopmentFixture: false,
            lastUpdated: now,
            source: {
              provider: 'ipovista-admin',
              sourceName: 'IPOVISTA Verified Admin Publishing',
              sourceType: 'exchange-official',
              classification: 'OFFICIAL',
              verificationStatus: 'VERIFIED',
              url: null,
              sourceUrl: null,
              retrievedAt: now,
              fetchedAt: now,
              reportingPeriod: null,
            },
          },
        },
        { upsert: true, new: true }
      );
    }

    await invalidateIpoCache();

    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'IPO_PUBLISHED',
      resourceType: 'IPO',
      resourceId: record.id,
      previousValue: { workflowState: prev.workflowState },
      newValue: { workflowState: record.workflowState },
      requestId: req.requestId ?? null,
    });
    sendSuccess(res, record, 200, { requestId: req.requestId });
  })
);

adminRouter.post('/ipos/:id/archive', requirePermission('ipo.archive'), (req, res) => {
  const record = managedIpos.get(String(req.params.id));
  if (!record) throw HttpErrors.notFound('Managed IPO record not found.');
  record.workflowState = 'ARCHIVED';
  record.version += 1;
  record.updatedBy = req.admin!.id;
  record.updatedAt = new Date().toISOString();
  void invalidateIpoCache();
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'IPO_ARCHIVED',
    resourceType: 'IPO',
    resourceId: record.id,
    newValue: { workflowState: 'ARCHIVED' },
    requestId: req.requestId ?? null,
  });
  sendSuccess(res, record, 200, { requestId: req.requestId });
});

adminRouter.get('/ipos/:id/revisions', requirePermission('ipo.read'), (req, res) => {
  const id = String(req.params.id);
  sendSuccess(res, revisions.get(id) ?? [], 200, { requestId: req.requestId });
});

// Data verification queue
adminRouter.get('/data-reviews', requirePermission('market_data.read'), (req, res) => {
  sendSuccess(res, Array.from(dataReviews.values()), 200, { requestId: req.requestId });
});

adminRouter.get('/data-reviews/:id', requirePermission('market_data.read'), (req, res) => {
  const item = dataReviews.get(String(req.params.id));
  if (!item) throw HttpErrors.notFound('Data review record not found.');
  sendSuccess(res, item, 200, { requestId: req.requestId });
});

adminRouter.post('/data-reviews/:id/approve', requirePermission('market_data.verify'), validateBody(dataReviewDecisionSchema), (req, res) => {
  const item = dataReviews.get(String(req.params.id));
  if (!item) throw HttpErrors.notFound('Data review record not found.');
  const prevStatus = item.status;
  item.status = 'APPROVED';
  item.decisionNote = req.body.note ?? null;
  item.reviewedBy = req.admin!.id;
  item.reviewedAt = new Date().toISOString();
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'DATA_REVIEW_APPROVED',
    resourceType: 'DATA_REVIEW',
    resourceId: item.id,
    previousValue: { status: prevStatus },
    newValue: { status: 'APPROVED', fieldName: item.fieldName, proposedValue: item.proposedValue },
    reason: req.body.note ?? null,
    requestId: req.requestId ?? null,
  });
  sendSuccess(res, item, 200, { requestId: req.requestId });
});

adminRouter.post('/data-reviews/:id/reject', requirePermission('market_data.reject'), validateBody(dataReviewDecisionSchema), (req, res) => {
  const item = dataReviews.get(String(req.params.id));
  if (!item) throw HttpErrors.notFound('Data review record not found.');
  const prevStatus = item.status;
  item.status = 'REJECTED';
  item.decisionNote = req.body.note ?? null;
  item.reviewedBy = req.admin!.id;
  item.reviewedAt = new Date().toISOString();
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'DATA_REVIEW_REJECTED',
    resourceType: 'DATA_REVIEW',
    resourceId: item.id,
    previousValue: { status: prevStatus },
    newValue: { status: 'REJECTED' },
    reason: req.body.note ?? null,
    requestId: req.requestId ?? null,
  });
  sendSuccess(res, item, 200, { requestId: req.requestId });
});

// Providers & Integrations
adminRouter.get('/providers', requirePermission('system.read'), asyncHandler(async (req, res) => {
  sendSuccess(res, await buildIntegrationStatuses(), 200, { requestId: req.requestId });
}));

adminRouter.get('/integrations', requirePermission('system.read'), asyncHandler(async (req, res) => {
  sendSuccess(res, await buildIntegrationStatuses(), 200, { requestId: req.requestId });
}));

adminRouter.post('/providers/:id/health-check', requirePermission('system.read'), asyncHandler(async (req, res) => {
  const list = await buildIntegrationStatuses();
  const match = list.find((i) => i.id === String(req.params.id));
  if (!match) throw HttpErrors.notFound('Provider not found.');
  sendSuccess(res, match, 200, { requestId: req.requestId });
}));

// Background Jobs
adminRouter.get('/jobs', requirePermission('system.read'), (req, res) => {
  sendSuccess(res, Array.from(jobsStore.values()), 200, { requestId: req.requestId });
});

// Audit Logs (read-only immutable, backed by MongoDB when connected)
adminRouter.get(
  '/audit-logs',
  requirePermission('audit.read'),
  asyncHandler(async (req, res) => {
    const resourceType = req.query.resourceType ? String(req.query.resourceType) : undefined;
    const logs = await listAuditEventsAsync({ resourceType });
    sendSuccess(res, logs, 200, { requestId: req.requestId });
  })
);

function mapMongoUserToAdminSummary(doc: any): AdminUserSummary {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role === 'ADMIN' ? 'SUPER_ADMIN' : 'INVESTOR',
    status: doc.suspended ? 'SUSPENDED' : 'ACTIVE',
    registeredAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt ?? new Date().toISOString()),
    lastActiveAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt ?? new Date().toISOString()),
  };
}

// Users (real MongoDB UserModel when connected — zero passwords/tokens exposed)
adminRouter.get(
  '/users',
  requirePermission('users.read'),
  asyncHandler(async (req, res) => {
    if (getDatabaseStatus().connected) {
      const docs = await UserModel.find({}, { passwordHash: 0 }).sort({ createdAt: -1 }).lean<any[]>();
      sendSuccess(res, docs.map(mapMongoUserToAdminSummary), 200, { requestId: req.requestId });
      return;
    }
    sendSuccess(res, Array.from(usersStore.values()), 200, { requestId: req.requestId });
  })
);

adminRouter.get(
  '/users/:id',
  requirePermission('users.read'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (getDatabaseStatus().connected) {
      const doc = await UserModel.findById(id, { passwordHash: 0 }).lean<any>();
      if (!doc) throw HttpErrors.notFound('User not found.');
      sendSuccess(res, mapMongoUserToAdminSummary(doc), 200, { requestId: req.requestId });
      return;
    }
    const u = usersStore.get(id);
    if (!u) throw HttpErrors.notFound('User not found.');
    sendSuccess(res, u, 200, { requestId: req.requestId });
  })
);

adminRouter.post(
  '/users/:id/suspend',
  requirePermission('users.suspend'),
  validateBody(userStatusActionSchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    let summary: AdminUserSummary;
    if (getDatabaseStatus().connected) {
      const doc = await UserModel.findByIdAndUpdate(id, { $set: { suspended: true } }, { new: true, projection: { passwordHash: 0 } }).lean<any>();
      if (!doc) throw HttpErrors.notFound('User not found.');
      summary = mapMongoUserToAdminSummary(doc);
    } else {
      const u = usersStore.get(id);
      if (!u) throw HttpErrors.notFound('User not found.');
      u.status = 'SUSPENDED';
      summary = u;
    }
    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'USER_SUSPENDED',
      resourceType: 'USER',
      resourceId: summary.id,
      newValue: { status: 'SUSPENDED' },
      reason: req.body.reason,
      requestId: req.requestId ?? null,
    });
    sendSuccess(res, summary, 200, { requestId: req.requestId });
  })
);

adminRouter.post(
  '/users/:id/reactivate',
  requirePermission('users.suspend'),
  validateBody(userStatusActionSchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    let summary: AdminUserSummary;
    if (getDatabaseStatus().connected) {
      const doc = await UserModel.findByIdAndUpdate(id, { $set: { suspended: false } }, { new: true, projection: { passwordHash: 0 } }).lean<any>();
      if (!doc) throw HttpErrors.notFound('User not found.');
      summary = mapMongoUserToAdminSummary(doc);
    } else {
      const u = usersStore.get(id);
      if (!u) throw HttpErrors.notFound('User not found.');
      u.status = 'ACTIVE';
      summary = u;
    }
    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'USER_REACTIVATED',
      resourceType: 'USER',
      resourceId: summary.id,
      newValue: { status: 'ACTIVE' },
      reason: req.body.reason,
      requestId: req.requestId ?? null,
    });
    sendSuccess(res, summary, 200, { requestId: req.requestId });
  })
);

// System Health
adminRouter.get('/system-health', requirePermission('system.read'), asyncHandler(async (req, res) => {
  const integrations = await buildIntegrationStatuses();
  sendSuccess(
    res,
    {
      api: 'ONLINE',
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      integrations,
      timestamp: new Date().toISOString(),
    },
    200,
    { requestId: req.requestId }
  );
}));
