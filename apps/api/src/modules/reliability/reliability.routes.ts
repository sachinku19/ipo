import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { CONFLICT_SEVERITIES, CONFLICT_STATUSES } from './reliability.model.js';
import {
  getPublicTrustForIpo,
  getReliabilityOverview,
  getSourceHealthList,
  listCompletenessScores,
  listConflicts,
  listVerificationHistory,
  resolveConflictRecord,
  rollbackConflictRecord,
  runValidationAndConflictScan,
} from './reliability.service.js';

const scanLimiter = rateLimit({
  windowMs: 60_000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Validation scan rate limit reached. Please wait a moment.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

const slugParamSchema = z.object({
  slug: z.string().trim().min(2).max(140).regex(/^[a-z0-9-]+$/i, 'Invalid slug'),
});

const idParamSchema = z.object({
  id: z.string().trim().min(2).max(120),
});

const completenessQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.enum(['MAINBOARD', 'SME']).optional(),
  minScore: z.coerce.number().min(0).max(100).optional(),
  maxScore: z.coerce.number().min(0).max(100).optional(),
  sortBy: z.enum(['scoreDesc', 'scoreAsc', 'nameAsc']).default('scoreDesc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const conflictsQuerySchema = z.object({
  severity: z.enum(CONFLICT_SEVERITIES).optional(),
  status: z.enum(CONFLICT_STATUSES).optional(),
  ipoSlug: z.string().trim().max(140).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const resolveSchema = z.object({
  decision: z.enum(['APPROVED_A', 'APPROVED_B', 'REJECTED', 'RESOLVED_MANUAL']),
  notes: z.string().trim().max(400).nullable().optional(),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const reliabilityRouter = Router();

// Public safe endpoints (zero sensitive admin info leaked)
reliabilityRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const data = await getReliabilityOverview();
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

reliabilityRouter.get(
  '/sources',
  asyncHandler(async (req, res) => {
    const data = await getSourceHealthList();
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

reliabilityRouter.get(
  '/completeness',
  validateQuery(completenessQuerySchema),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof completenessQuerySchema>;
    const data = await listCompletenessScores(q);
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

reliabilityRouter.get(
  '/trust/:slug',
  validateParams(slugParamSchema),
  asyncHandler(async (req, res) => {
    const data = await getPublicTrustForIpo(String(req.params.slug));
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

// Admin-only verification workspace endpoints
reliabilityRouter.get(
  '/admin/conflicts',
  requireAdmin,
  requirePermission('market_data.read'),
  validateQuery(conflictsQuerySchema),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof conflictsQuerySchema>;
    const data = await listConflicts(q);
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

reliabilityRouter.post(
  '/admin/run-scan',
  requireAdmin,
  requirePermission('market_data.verify'),
  scanLimiter,
  asyncHandler(async (req, res) => {
    const result = await runValidationAndConflictScan({ includeExternalGmp: true });
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'reliability.scan.completed',
      resourceType: 'reliability_scan',
      resourceId: 'full-scan',
      newValue: result,
      requestId: req.requestId,
    });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

reliabilityRouter.post(
  '/admin/conflicts/:id/resolve',
  requireAdmin,
  requirePermission('market_data.verify'),
  validateParams(idParamSchema),
  validateBody(resolveSchema),
  asyncHandler(async (req, res) => {
    const result = await resolveConflictRecord(String(req.params.id), req.body, {
      id: req.admin!.id,
      role: req.admin!.role,
    });
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: `reliability.conflict.${req.body.decision.toLowerCase()}`,
      resourceType: 'data_conflict',
      resourceId: String(req.params.id),
      previousValue: result.previous,
      newValue: { status: result.conflict.status, notes: result.conflict.verificationNotes },
      requestId: req.requestId,
    });
    sendSuccess(res, result.conflict, 200, { requestId: req.requestId });
  })
);

reliabilityRouter.post(
  '/admin/conflicts/:id/rollback',
  requireAdmin,
  requirePermission('market_data.verify'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const conflict = await rollbackConflictRecord(String(req.params.id), {
      id: req.admin!.id,
      role: req.admin!.role,
    });
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'reliability.conflict.rollback',
      resourceType: 'data_conflict',
      resourceId: String(req.params.id),
      newValue: { status: conflict.status },
      requestId: req.requestId,
    });
    sendSuccess(res, conflict, 200, { requestId: req.requestId });
  })
);

reliabilityRouter.get(
  '/admin/history',
  requireAdmin,
  requirePermission('market_data.read'),
  validateQuery(paginationSchema),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof paginationSchema>;
    const data = await listVerificationHistory(q.page, q.limit);
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);
