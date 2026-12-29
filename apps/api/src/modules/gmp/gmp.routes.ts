import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { gmpQuerySchema, ipoIdParamSchema, ipoSlugParamSchema } from '@ipovista/validation';
import { COMPLIANCE_COPY } from '@ipovista/config';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { AppError, HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { getIpoBySlug } from '../ipo/ipo.service.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import {
  getTokenFromRequest,
  isGmpProtectionEnabled,
  requireGmpAccess,
  verifyGmpCode,
  verifyGmpUnlockToken,
} from './gmp.access.js';
import { getAlphaveLiveGmp } from './alphave.extractor.js';
import { GmpObservationModel } from './gmp.model.js';
import { computeGmpConsensus, type RawGmpObservationInput } from './gmp.consensus.js';

const unlockLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many unlock attempts. Please wait 15 minutes.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

const liveRefreshLimiter = rateLimit({
  windowMs: 60_000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Please wait a moment before refreshing live GMP again.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

const createObservationSchema = z.object({
  ipoSlug: z.string().trim().min(1).max(160),
  value: z.number().finite().min(-5000).max(50000),
  sourceName: z.string().trim().min(2).max(120),
  sourceUrl: z
    .string()
    .trim()
    .url()
    .refine((u) => /^https?:\/\//i.test(u), 'Source URL must use http(s)://')
    .nullable()
    .optional(),
  sourceType: z
    .enum(['unofficial-tracker', 'authorized-api', 'user-submitted'])
    .default('unofficial-tracker'),
  observedAt: z.string().datetime().optional(),
  verificationStatus: z.enum(['VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED']).default('UNVERIFIED'),
  reportingNotes: z.string().trim().max(400).nullable().optional(),
});

function toRawInput(doc: any): RawGmpObservationInput {
  return {
    id: String(doc._id),
    ipoId: String(doc.ipoId),
    ipoSlug: String(doc.ipoSlug),
    companyName: String(doc.companyName),
    category: doc.category === 'SME' ? 'SME' : 'MAINBOARD',
    value: typeof doc.value === 'number' ? doc.value : null,
    sourceName: String(doc.sourceName),
    sourceUrl: doc.sourceUrl ?? null,
    sourceType: doc.sourceType ?? 'unofficial-tracker',
    observedAt: String(doc.observedAt),
    fetchedAt: String(doc.fetchedAt ?? doc.observedAt),
    verificationStatus: doc.verificationStatus ?? 'UNVERIFIED',
    reportingNotes: doc.reportingNotes ?? null,
  };
}

export const gmpRouter = Router();

// Public access-status check (never exposes the access code)
gmpRouter.get('/access-status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const isProtected = isGmpProtectionEnabled();
  const unlocked = !isProtected || verifyGmpUnlockToken(getTokenFromRequest(req));
  sendSuccess(
    res,
    { enabled: env.GMP_MODULE_ENABLED, protected: isProtected, unlocked },
    200,
    { requestId: req.requestId }
  );
});

// Server-side passcode verification -> issues signed 12h HMAC token
gmpRouter.post(
  '/unlock',
  unlockLimiter,
  validateBody(z.object({ code: z.string().min(1).max(128) })),
  (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!env.GMP_MODULE_ENABLED) {
      throw HttpErrors.forbidden('GMP module is currently disabled.');
    }
    const { code } = req.body as { code: string };
    const result = verifyGmpCode(code, req);
    if (!result.ok) {
      throw new AppError(result.status, result.status === 429 ? 'GMP_LOCKED_OUT' : 'GMP_INVALID_CODE', result.message);
    }
    sendSuccess(
      res,
      { unlocked: true, token: result.token, expiresIn: result.expiresIn },
      200,
      { requestId: req.requestId }
    );
  }
);

// All GMP data routes below require a valid signed unlock token whenever GMP_ACCESS_CODE is set.
gmpRouter.use(requireGmpAccess);

gmpRouter.get(
  '/',
  validateQuery(gmpQuerySchema),
  asyncHandler(async (req, res) => {
    const query = req.query as any;
    if (!env.GMP_MODULE_ENABLED) {
      sendSuccess(
        res,
        { enabled: false, disclaimer: COMPLIANCE_COPY.gmpNotice, items: [] },
        200,
        {
          requestId: req.requestId,
          dataStatus: 'RESTRICTED',
          pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
          notice: 'GMP module is disabled by GMP_MODULE_ENABLED=false pending applicable legal review.',
        }
      );
      return;
    }

    const db = getDatabaseStatus();
    if (!db.connected) {
      sendSuccess(
        res,
        { enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, items: [] },
        200,
        {
          requestId: req.requestId,
          dataStatus: 'UNAVAILABLE',
          pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
          notice: 'No licensed GMP provider or MongoDB connection active. Zero observations fabricated.',
        }
      );
      return;
    }

    const filter: Record<string, unknown> = {};
    if (query.category) filter.category = query.category;
    if (query.search) {
      const escaped = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.companyName = { $regex: escaped, $options: 'i' };
    }
    if (query.dateFrom || query.dateTo) {
      const range: Record<string, string> = {};
      if (query.dateFrom) range.$gte = query.dateFrom;
      if (query.dateTo) range.$lte = `${query.dateTo}T23:59:59.999Z`;
      filter.observedAt = range;
    }

    const skip = (query.page - 1) * query.limit;
    const [docs, total] = await Promise.all([
      GmpObservationModel.find(filter).sort({ observedAt: -1 }).skip(skip).limit(query.limit).lean<any[]>(),
      GmpObservationModel.countDocuments(filter),
    ]);

    sendSuccess(
      res,
      { enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, items: docs },
      200,
      {
        requestId: req.requestId,
        dataStatus: total > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
        pagination: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
        },
      }
    );
  })
);

// Live extracted GMP feed from public Alphave IPO page (respects GMP_MODULE_ENABLED)
gmpRouter.get(
  '/live',
  asyncHandler(async (req, res) => {
    if (!env.GMP_MODULE_ENABLED) {
      sendSuccess(
        res,
        { enabled: false, disclaimer: COMPLIANCE_COPY.gmpNotice, snapshot: null },
        200,
        {
          requestId: req.requestId,
          dataStatus: 'RESTRICTED',
          notice: 'GMP module is disabled by GMP_MODULE_ENABLED=false pending applicable legal review.',
        }
      );
      return;
    }
    try {
      const snapshot = await getAlphaveLiveGmp({ force: false });
      sendSuccess(
        res,
        { enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, snapshot },
        200,
        { requestId: req.requestId, dataStatus: 'AVAILABLE' }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to extract live GMP data.';
      console.error('[gmp-live] extract failed:', msg);
      throw new AppError(502, 'GMP_LIVE_EXTRACT_FAILED', msg);
    }
  })
);

gmpRouter.post(
  '/live/refresh',
  liveRefreshLimiter,
  asyncHandler(async (req, res) => {
    if (!env.GMP_MODULE_ENABLED) {
      throw HttpErrors.forbidden('GMP module is disabled by GMP_MODULE_ENABLED=false.');
    }
    try {
      const snapshot = await getAlphaveLiveGmp({ force: true });
      sendSuccess(
        res,
        { enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, snapshot },
        200,
        { requestId: req.requestId, dataStatus: 'AVAILABLE' }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Live GMP refresh failed.';
      console.error('[gmp-live] refresh failed:', msg);
      throw new AppError(502, 'GMP_LIVE_REFRESH_FAILED', msg);
    }
  })
);

// Multi-source outlier-resistant consensus list (static route BEFORE /:slug)
gmpRouter.get(
  '/consensus',
  validateQuery(gmpQuerySchema),
  asyncHandler(async (req, res) => {
    const query = req.query as any;
    if (!env.GMP_MODULE_ENABLED) {
      sendSuccess(
        res,
        { enabled: false, disclaimer: COMPLIANCE_COPY.gmpNotice, items: [] },
        200,
        {
          requestId: req.requestId,
          dataStatus: 'RESTRICTED',
          notice: 'Market observation consensus is disabled by GMP_MODULE_ENABLED=false pending legal review.',
        }
      );
      return;
    }

    if (!getDatabaseStatus().connected) {
      sendSuccess(
        res,
        { enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, items: [] },
        200,
        {
          requestId: req.requestId,
          dataStatus: 'UNAVAILABLE',
          notice: 'Observation store unavailable without MongoDB connection.',
        }
      );
      return;
    }

    const filter: Record<string, unknown> = {};
    if (query.category && query.category !== 'ALL') filter.category = query.category;
    if (query.search) {
      const escaped = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.companyName = { $regex: escaped, $options: 'i' };
    }

    const docs = await GmpObservationModel.find(filter).sort({ observedAt: -1 }).limit(1000).lean<any[]>();
    const bySlug = new Map<string, RawGmpObservationInput[]>();
    for (const d of docs) {
      const key = String(d.ipoSlug).toLowerCase();
      const arr = bySlug.get(key) ?? [];
      arr.push(toRawInput(d));
      bySlug.set(key, arr);
    }

    const summaries = [];
    for (const [slug, entries] of bySlug.entries()) {
      const ipo = await getIpoBySlug(slug);
      const consensus = computeGmpConsensus(entries, {
        upperPriceBand: ipo?.priceBand?.high ?? null,
        lotSize: ipo?.lotSize ?? null,
      });
      if (consensus) summaries.push(consensus);
    }

    summaries.sort((a, b) => Date.parse(b.latestObservedAt ?? '') - Date.parse(a.latestObservedAt ?? ''));

    sendSuccess(
      res,
      { enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, items: summaries },
      200,
      {
        requestId: req.requestId,
        dataStatus: summaries.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
      }
    );
  })
);

// Admin-only cited observation entry (append-only, never fabricates or scrapes)
gmpRouter.post(
  '/observations',
  requireAdmin,
  requirePermission('ipo.update'),
  validateBody(createObservationSchema),
  asyncHandler(async (req, res) => {
    if (!env.GMP_MODULE_ENABLED) {
      throw HttpErrors.forbidden('GMP observation ingestion is disabled by GMP_MODULE_ENABLED=false.');
    }
    if (!getDatabaseStatus().connected) {
      throw HttpErrors.unavailable('Database unavailable.');
    }
    const body = req.body as z.infer<typeof createObservationSchema>;
    const ipo = await getIpoBySlug(body.ipoSlug.toLowerCase());
    if (!ipo) throw HttpErrors.notFound(`IPO "${body.ipoSlug}" not found.`);

    const now = new Date().toISOString();
    const doc = await GmpObservationModel.create({
      ipoId: ipo.id,
      ipoSlug: ipo.slug,
      companyName: ipo.companyName,
      category: ipo.category,
      value: body.value,
      currency: 'INR',
      sourceName: body.sourceName,
      sourceUrl: body.sourceUrl ?? null,
      sourceType: body.sourceType,
      observedAt: body.observedAt ?? now,
      fetchedAt: now,
      verificationStatus: body.verificationStatus,
      reportingNotes: body.reportingNotes ?? null,
    });

    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'GMP_OBSERVATION_ADDED',
      resourceType: 'GMP_OBSERVATION',
      resourceId: String(doc._id),
      newValue: {
        ipoSlug: ipo.slug,
        value: body.value,
        sourceName: body.sourceName,
        sourceUrl: body.sourceUrl ?? null,
      },
      requestId: req.requestId ?? null,
    });

    sendSuccess(res, toRawInput(doc), 201, { requestId: req.requestId });
  })
);

gmpRouter.delete(
  '/observations/:id',
  requireAdmin,
  requirePermission('ipo.update'),
  asyncHandler(async (req, res) => {
    if (!getDatabaseStatus().connected) throw HttpErrors.unavailable('Database unavailable.');
    const deleted = await GmpObservationModel.findByIdAndDelete(String(req.params.id));
    if (!deleted) throw HttpErrors.notFound('Observation not found.');
    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'GMP_OBSERVATION_DELETED',
      resourceType: 'GMP_OBSERVATION',
      resourceId: String(req.params.id),
      requestId: req.requestId ?? null,
    });
    sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
  })
);

gmpRouter.get(
  '/:id/history',
  validateParams(ipoIdParamSchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!env.GMP_MODULE_ENABLED) {
      sendSuccess(res, [], 200, {
        requestId: req.requestId,
        dataStatus: 'RESTRICTED',
        notice: COMPLIANCE_COPY.gmpNotice,
      });
      return;
    }
    const db = getDatabaseStatus();
    if (!db.connected) {
      sendSuccess(res, [], 200, {
        requestId: req.requestId,
        dataStatus: 'UNAVAILABLE',
        notice: 'Historical GMP store unavailable without MongoDB connection.',
      });
      return;
    }
    const history = await GmpObservationModel.find({
      $or: [{ ipoId: id }, { ipoSlug: id }],
    })
      .sort({ observedAt: -1 })
      .limit(100)
      .lean();
    sendSuccess(res, history, 200, {
      requestId: req.requestId,
      dataStatus: history.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    });
  })
);

gmpRouter.get(
  '/:slug/consensus',
  validateParams(ipoSlugParamSchema),
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug).toLowerCase();
    if (!env.GMP_MODULE_ENABLED) {
      sendSuccess(
        res,
        { slug, enabled: false, disclaimer: COMPLIANCE_COPY.gmpNotice, consensus: null },
        200,
        { requestId: req.requestId, dataStatus: 'RESTRICTED', notice: COMPLIANCE_COPY.gmpNotice }
      );
      return;
    }
    if (!getDatabaseStatus().connected) {
      sendSuccess(
        res,
        { slug, enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, consensus: null },
        200,
        { requestId: req.requestId, dataStatus: 'UNAVAILABLE' }
      );
      return;
    }
    const [ipo, docs] = await Promise.all([
      getIpoBySlug(slug),
      GmpObservationModel.find({ ipoSlug: slug }).sort({ observedAt: -1 }).limit(200).lean<any[]>(),
    ]);
    const consensus = computeGmpConsensus(docs.map(toRawInput), {
      upperPriceBand: ipo?.priceBand?.high ?? null,
      lotSize: ipo?.lotSize ?? null,
    });
    sendSuccess(
      res,
      { slug, enabled: true, disclaimer: COMPLIANCE_COPY.gmpNotice, consensus },
      200,
      {
        requestId: req.requestId,
        dataStatus: consensus ? 'AVAILABLE' : 'UNAVAILABLE',
      }
    );
  })
);

gmpRouter.get(
  '/:slug',
  validateParams(ipoSlugParamSchema),
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    sendSuccess(
      res,
      {
        slug,
        enabled: env.GMP_MODULE_ENABLED,
        disclaimer: COMPLIANCE_COPY.gmpNotice,
        latest: null,
        history: [],
      },
      200,
      {
        requestId: req.requestId,
        dataStatus: env.GMP_MODULE_ENABLED ? 'UNAVAILABLE' : 'RESTRICTED',
        notice: COMPLIANCE_COPY.gmpNotice,
      }
    );
  })
);
