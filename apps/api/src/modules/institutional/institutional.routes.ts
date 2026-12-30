import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import {
  ANCHOR_CATEGORIES,
  LOCKIN_HOLDER_CATEGORIES,
  SOURCE_TYPES,
  VERIFICATION_STATUSES,
} from './institutional.model.js';
import {
  createAnchorAllocation,
  createLockInEvent,
  createShareholdingSnapshot,
  deleteAnchorAllocation,
  deleteLockInEvent,
  deleteShareholdingSnapshot,
  generateDraftLockInScheduleFromIpo,
  getInstitutionalDossier,
  getInstitutionalOverview,
  listAnchorAllocations,
  listLockInEvents,
} from './institutional.service.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use ISO date YYYY-MM-DD');
const safeUrl = z
  .string()
  .trim()
  .url()
  .refine((u) => /^https?:\/\//i.test(u), 'URL must use http(s)://')
  .nullable()
  .optional();

const slugParamSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(140)
    .regex(/^[a-z0-9-]+$/i, 'Invalid IPO slug'),
});

const idParamSchema = z.object({
  id: z.string().trim().min(2).max(120),
});

const anchorsQuerySchema = z.object({
  ipoSlug: z.string().trim().max(140).optional(),
  category: z.enum(ANCHOR_CATEGORIES).optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['investmentDesc', 'sharesDesc', 'dateDesc', 'nameAsc']).default('investmentDesc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const lockInsQuerySchema = z.object({
  ipoSlug: z.string().trim().max(140).optional(),
  holderCategory: z.enum(LOCKIN_HOLDER_CATEGORIES).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  windowDays: z.coerce.number().int().min(1).max(3650).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const createAnchorSchema = z.object({
  ipoSlug: z.string().trim().min(2).max(140),
  companyName: z.string().trim().max(160).optional(),
  investorName: z.string().trim().min(2).max(180),
  investorLogoUrl: safeUrl,
  category: z.enum(ANCHOR_CATEGORIES),
  sharesAllocated: z.coerce.number().int().positive().nullable().optional(),
  allocationPrice: z.coerce.number().positive().nullable().optional(),
  investmentAmountCr: z.coerce.number().positive().nullable().optional(),
  pctOfTotalIssue: z.coerce.number().min(0).max(100).nullable().optional(),
  pctOfAnchorBook: z.coerce.number().min(0).max(100).nullable().optional(),
  allocationDate: isoDate,
  sourceName: z.string().trim().min(2).max(160),
  sourceUrl: safeUrl,
  sourceType: z.enum(SOURCE_TYPES).default('sebi-filing'),
  verificationStatus: z.enum(VERIFICATION_STATUSES).default('PENDING_REVIEW'),
  notes: z.string().trim().max(400).nullable().optional(),
});

const createLockInSchema = z.object({
  ipoSlug: z.string().trim().min(2).max(140),
  companyName: z.string().trim().max(160).optional(),
  holderCategory: z.enum(LOCKIN_HOLDER_CATEGORIES),
  holderLabel: z.string().trim().min(2).max(160),
  lockInDays: z.coerce.number().int().min(1).max(3650).optional(),
  baseDate: isoDate,
  expiryDate: isoDate.optional(),
  sharesUnlocking: z.coerce.number().int().positive().nullable().optional(),
  totalOutstandingShares: z.coerce.number().int().positive().nullable().optional(),
  pctOfOutstandingShares: z.coerce.number().min(0).max(100).nullable().optional(),
  issuePriceRef: z.coerce.number().positive().nullable().optional(),
  sourceName: z.string().trim().min(2).max(160),
  sourceUrl: safeUrl,
  sourceType: z.enum(SOURCE_TYPES).default('sebi-filing'),
  verificationStatus: z.enum(VERIFICATION_STATUSES).default('PENDING_REVIEW'),
  notes: z.string().trim().max(400).nullable().optional(),
});

const createShareholdingSchema = z.object({
  ipoSlug: z.string().trim().min(2).max(140),
  companyName: z.string().trim().max(160).optional(),
  periodLabel: z.string().trim().min(2).max(60),
  periodDate: isoDate,
  promoterPct: z.coerce.number().min(0).max(100).nullable().optional(),
  fiiPct: z.coerce.number().min(0).max(100).nullable().optional(),
  diiPct: z.coerce.number().min(0).max(100).nullable().optional(),
  publicPct: z.coerce.number().min(0).max(100).nullable().optional(),
  otherPct: z.coerce.number().min(0).max(100).nullable().optional(),
  sourceName: z.string().trim().min(2).max(160),
  sourceUrl: safeUrl,
  sourceType: z.enum(SOURCE_TYPES).default('shareholding-disclosure'),
  verificationStatus: z.enum(VERIFICATION_STATUSES).default('PENDING_REVIEW'),
  notes: z.string().trim().max(400).nullable().optional(),
});

export const institutionalRouter = Router();

// Public cached research endpoints
institutionalRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const data = await getInstitutionalOverview();
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

institutionalRouter.get(
  '/anchors',
  validateQuery(anchorsQuerySchema),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof anchorsQuerySchema>;
    const data = await listAnchorAllocations(q);
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

institutionalRouter.get(
  '/lockins',
  validateQuery(lockInsQuerySchema),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof lockInsQuerySchema>;
    const data = await listLockInEvents(q);
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

institutionalRouter.get(
  '/ipo/:slug',
  validateParams(slugParamSchema),
  asyncHandler(async (req, res) => {
    const data = await getInstitutionalDossier(String(req.params.slug));
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

// Admin-only verified data management endpoints
institutionalRouter.post(
  '/anchors',
  requireAdmin,
  requirePermission('ipo.update'),
  validateBody(createAnchorSchema),
  asyncHandler(async (req, res) => {
    const created = await createAnchorAllocation(req.body, req.admin!.id);
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'institutional.anchor.created',
      resourceType: 'anchor_allocation',
      resourceId: created.id,
      newValue: { ipoSlug: created.ipoSlug, investorName: created.investorName, category: created.category },
      requestId: req.requestId,
    });
    sendSuccess(res, created, 201, { requestId: req.requestId });
  })
);

institutionalRouter.delete(
  '/anchors/:id',
  requireAdmin,
  requirePermission('ipo.update'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const result = await deleteAnchorAllocation(String(req.params.id));
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'institutional.anchor.deleted',
      resourceType: 'anchor_allocation',
      resourceId: String(req.params.id),
      requestId: req.requestId,
    });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

institutionalRouter.post(
  '/lockins',
  requireAdmin,
  requirePermission('ipo.update'),
  validateBody(createLockInSchema),
  asyncHandler(async (req, res) => {
    const created = await createLockInEvent(req.body, req.admin!.id);
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'institutional.lockin.created',
      resourceType: 'lockin_event',
      resourceId: created.id,
      newValue: { ipoSlug: created.ipoSlug, holderCategory: created.holderCategory, expiryDate: created.expiryDate },
      requestId: req.requestId,
    });
    sendSuccess(res, created, 201, { requestId: req.requestId });
  })
);

institutionalRouter.delete(
  '/lockins/:id',
  requireAdmin,
  requirePermission('ipo.update'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const result = await deleteLockInEvent(String(req.params.id));
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'institutional.lockin.deleted',
      resourceType: 'lockin_event',
      resourceId: String(req.params.id),
      requestId: req.requestId,
    });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

institutionalRouter.post(
  '/shareholding',
  requireAdmin,
  requirePermission('ipo.update'),
  validateBody(createShareholdingSchema),
  asyncHandler(async (req, res) => {
    const created = await createShareholdingSnapshot(req.body, req.admin!.id);
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'institutional.shareholding.created',
      resourceType: 'institutional_shareholding',
      resourceId: created.id,
      newValue: { ipoSlug: created.ipoSlug, periodLabel: created.periodLabel },
      requestId: req.requestId,
    });
    sendSuccess(res, created, 201, { requestId: req.requestId });
  })
);

institutionalRouter.delete(
  '/shareholding/:id',
  requireAdmin,
  requirePermission('ipo.update'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const result = await deleteShareholdingSnapshot(String(req.params.id));
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'institutional.shareholding.deleted',
      resourceType: 'institutional_shareholding',
      resourceId: String(req.params.id),
      requestId: req.requestId,
    });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

institutionalRouter.post(
  '/import-from-ipo/:slug',
  requireAdmin,
  requirePermission('ipo.update'),
  validateParams(slugParamSchema),
  asyncHandler(async (req, res) => {
    const result = await generateDraftLockInScheduleFromIpo(String(req.params.slug), req.admin!.id);
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'institutional.lockin.schedule_generated',
      resourceType: 'ipo',
      resourceId: result.ipoSlug,
      newValue: { createdCount: result.createdCount, baseDate: result.baseDate },
      requestId: req.requestId,
    });
    sendSuccess(res, result, 201, { requestId: req.requestId });
  })
);
