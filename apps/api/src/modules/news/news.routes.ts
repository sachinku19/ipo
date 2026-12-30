import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { verifyAccessToken } from '../auth/auth.crypto.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { NEWS_CATEGORIES, NEWS_SENTIMENTS } from './news.model.js';
import {
  analyzeNewsArticleOnce,
  deleteNewsArticle,
  getNewsOverview,
  ingestNewsFeeds,
  listIngestionRuns,
  listNewsArticles,
  listNewsSources,
  toggleNewsSource,
  updateArticleAssociation,
} from './news.service.js';

const ingestLimiter = rateLimit({
  windowMs: 60_000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'News ingestion rate limit reached. Wait a moment.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

const aiLimiter = rateLimit({
  windowMs: 60_000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'AI analysis rate limit reached.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

const idParamSchema = z.object({ id: z.string().trim().min(2).max(120) });
const slugParamSchema = z.object({
  slug: z.string().trim().min(2).max(140).regex(/^[a-z0-9-]+$/i, 'Invalid IPO slug'),
});

const articlesQuerySchema = z.object({
  ipoSlug: z.string().trim().max(140).optional(),
  ipoCategory: z.enum(['MAINBOARD', 'SME']).optional(),
  sector: z.string().trim().max(80).optional(),
  sentiment: z.enum(NEWS_SENTIMENTS).optional(),
  articleCategory: z.enum(NEWS_CATEGORIES).optional(),
  minImportance: z.coerce.number().int().min(1).max(10).optional(),
  search: z.string().trim().max(100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sortBy: z.enum(['latest', 'importance']).default('latest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const ingestBodySchema = z.object({
  ipoSlug: z.string().trim().max(140).optional(),
});

const toggleSourceSchema = z.object({
  enabled: z.boolean(),
});

const updateArticleSchema = z.object({
  ipoSlug: z.string().trim().max(140).nullable().optional(),
  companyName: z.string().trim().max(160).nullable().optional(),
  articleCategory: z.enum(NEWS_CATEGORIES).optional(),
  effectiveSentiment: z.enum(NEWS_SENTIMENTS).optional(),
});

function requireSignedIn(req: any, _res: any, next: any) {
  const header = String(req.headers.authorization ?? '');
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) {
    next(HttpErrors.unauthorized('Sign in required to run AI news analysis.'));
    return;
  }
  const claims = verifyAccessToken(m[1]);
  if (!claims) {
    next(HttpErrors.unauthorized('Invalid or expired session token.'));
    return;
  }
  next();
}

export const newsRouter = Router();

// Public cached research endpoints
newsRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const data = await getNewsOverview();
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

newsRouter.get(
  '/articles',
  validateQuery(articlesQuerySchema),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as z.infer<typeof articlesQuerySchema>;
    const data = await listNewsArticles(q);
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

newsRouter.get(
  '/ipo/:slug',
  validateParams(slugParamSchema),
  asyncHandler(async (req, res) => {
    const data = await listNewsArticles({
      ipoSlug: String(req.params.slug),
      sortBy: 'latest',
      page: 1,
      limit: 25,
    });
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

// One-time AI analysis (signed-in users; permanently cached in MongoDB)
newsRouter.post(
  '/articles/:id/analyze',
  aiLimiter,
  requireSignedIn,
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const result = await analyzeNewsArticleOnce(String(req.params.id));
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

// Admin-only ingestion & editorial controls
newsRouter.post(
  '/admin/ingest',
  requireAdmin,
  requirePermission('market_data.verify'),
  ingestLimiter,
  validateBody(ingestBodySchema),
  asyncHandler(async (req, res) => {
    const result = await ingestNewsFeeds({
      ipoSlug: req.body?.ipoSlug || undefined,
      actorId: req.admin!.id,
      notifyUserId: req.admin!.id,
    });
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'news.ingestion.completed',
      resourceType: 'news_ingestion',
      resourceId: req.body?.ipoSlug || 'all-feeds',
      newValue: {
        totalFetched: result.totalFetched,
        totalInserted: result.totalInserted,
        totalDuplicates: result.totalDuplicates,
      },
      requestId: req.requestId,
    });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

newsRouter.get(
  '/admin/sources',
  requireAdmin,
  requirePermission('market_data.read'),
  asyncHandler(async (req, res) => {
    const data = await listNewsSources();
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

newsRouter.patch(
  '/admin/sources/:id',
  requireAdmin,
  requirePermission('market_data.verify'),
  validateParams(idParamSchema),
  validateBody(toggleSourceSchema),
  asyncHandler(async (req, res) => {
    const updated = await toggleNewsSource(String(req.params.id), req.body.enabled);
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'news.source.toggled',
      resourceType: 'news_source',
      resourceId: String(req.params.id),
      newValue: { enabled: req.body.enabled },
      requestId: req.requestId,
    });
    sendSuccess(res, updated, 200, { requestId: req.requestId });
  })
);

newsRouter.get(
  '/admin/runs',
  requireAdmin,
  requirePermission('market_data.read'),
  asyncHandler(async (req, res) => {
    const data = await listIngestionRuns(25);
    sendSuccess(res, data, 200, { requestId: req.requestId });
  })
);

newsRouter.patch(
  '/admin/articles/:id',
  requireAdmin,
  requirePermission('market_data.verify'),
  validateParams(idParamSchema),
  validateBody(updateArticleSchema),
  asyncHandler(async (req, res) => {
    const updated = await updateArticleAssociation(String(req.params.id), req.body);
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'news.article.updated',
      resourceType: 'news_article',
      resourceId: String(req.params.id),
      newValue: req.body,
      requestId: req.requestId,
    });
    sendSuccess(res, updated, 200, { requestId: req.requestId });
  })
);

newsRouter.delete(
  '/admin/articles/:id',
  requireAdmin,
  requirePermission('market_data.verify'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const result = await deleteNewsArticle(String(req.params.id));
    await recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'news.article.deleted',
      resourceType: 'news_article',
      resourceId: String(req.params.id),
      requestId: req.requestId,
    });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);
