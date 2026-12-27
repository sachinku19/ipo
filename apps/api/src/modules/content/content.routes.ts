import { Router } from 'express';
import {
  articleCategorySchema,
  articleStatusSchema,
  createArticleSchema,
  reviewArticleSchema,
  updateArticleSchema,
} from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import {
  createArticle,
  getArticleById,
  getMethodologyDocument,
  getPublishedArticleBySlug,
  listArticleCategories,
  listArticleRevisions,
  listArticles,
  publishArticle,
  reviewArticle,
  updateArticle,
} from './content.service.js';

export const contentRouter = Router();
export const methodologyRouter = Router();
export const adminContentRouter = Router();

// Public educational content
contentRouter.get('/articles', (req, res) => {
  const category = req.query.category ? articleCategorySchema.safeParse(req.query.category) : null;
  if (category && !category.success) {
    res.status(400).json({ success: false, error: { code: 'INVALID_CATEGORY', message: 'Invalid article category.' } });
    return;
  }
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const articles = listArticles({
    category: category?.data,
    search,
    includeUnpublished: false,
  });
  sendSuccess(res, articles, 200, { requestId: req.requestId });
});

contentRouter.get('/articles/:slug', (req, res, next) => {
  const article = getPublishedArticleBySlug(String(req.params.slug));
  if (!article) {
    next(HttpErrors.notFound('Published article not found.'));
    return;
  }
  sendSuccess(res, article, 200, { requestId: req.requestId });
});

contentRouter.get('/categories', (req, res) => {
  sendSuccess(res, listArticleCategories(), 200, { requestId: req.requestId });
});

// Public methodology endpoint
methodologyRouter.get('/', (req, res) => {
  sendSuccess(res, getMethodologyDocument(), 200, { requestId: req.requestId });
});

// Admin content management workflow
adminContentRouter.use(requireAdmin);

adminContentRouter.get('/articles', requirePermission('ipo.read'), (req, res) => {
  const statusParsed = req.query.status ? articleStatusSchema.safeParse(req.query.status) : null;
  const categoryParsed = req.query.category ? articleCategorySchema.safeParse(req.query.category) : null;
  const articles = listArticles({
    status: statusParsed?.success ? statusParsed.data : undefined,
    category: categoryParsed?.success ? categoryParsed.data : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    includeUnpublished: true,
  });
  sendSuccess(res, articles, 200, { requestId: req.requestId });
});

adminContentRouter.post('/articles', requirePermission('ipo.create'), (req, res, next) => {
  const parsed = createArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid article payload.', parsed.error.flatten()));
    return;
  }
  const { article, conflict } = createArticle(
    {
      ...parsed.data,
      sources: parsed.data.sources.map((s) => ({ ...s, url: s.url ?? null })),
    },
    req.admin!.id
  );
  if (conflict || !article) {
    next(HttpErrors.conflict('An article with that slug already exists.'));
    return;
  }
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'content.article.create',
    resourceType: 'EducationalArticle',
    resourceId: article.id,
    newValue: { slug: article.slug, status: article.status, title: article.title },
  });
  sendSuccess(res, article, 201, { requestId: req.requestId });
});

adminContentRouter.patch('/articles/:id', requirePermission('ipo.update'), (req, res, next) => {
  const parsed = updateArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid article update payload.', parsed.error.flatten()));
    return;
  }
  const patch = {
    ...parsed.data,
    sources: parsed.data.sources?.map((s) => ({ ...s, url: s.url ?? null })),
  };
  const updated = updateArticle(String(req.params.id), patch, req.admin!.id);
  if (!updated) {
    next(HttpErrors.notFound('Article not found.'));
    return;
  }
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'content.article.update',
    resourceType: 'EducationalArticle',
    resourceId: updated.id,
    newValue: { version: updated.version, status: updated.status },
  });
  sendSuccess(res, updated, 200, { requestId: req.requestId });
});

adminContentRouter.post('/articles/:id/review', requirePermission('ipo.update'), (req, res, next) => {
  const parsed = reviewArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid review action.', parsed.error.flatten()));
    return;
  }
  const updated = reviewArticle(String(req.params.id), parsed.data.action, req.admin!.id, parsed.data.note);
  if (!updated) {
    next(HttpErrors.notFound('Article not found.'));
    return;
  }
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: `content.article.${parsed.data.action.toLowerCase()}`,
    resourceType: 'EducationalArticle',
    resourceId: updated.id,
    newValue: { status: updated.status, note: parsed.data.note ?? null },
  });
  sendSuccess(res, updated, 200, { requestId: req.requestId });
});

adminContentRouter.post('/articles/:id/publish', requirePermission('ipo.publish'), (req, res, next) => {
  const existing = getArticleById(String(req.params.id));
  if (!existing) {
    next(HttpErrors.notFound('Article not found.'));
    return;
  }
  const updated = publishArticle(existing.id, req.admin!.id);
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'content.article.publish',
    resourceType: 'EducationalArticle',
    resourceId: existing.id,
    newValue: { status: updated?.status, version: updated?.version },
  });
  sendSuccess(res, updated, 200, { requestId: req.requestId });
});

adminContentRouter.get('/articles/:id/revisions', requirePermission('ipo.read'), (req, res, next) => {
  const existing = getArticleById(String(req.params.id));
  if (!existing) {
    next(HttpErrors.notFound('Article not found.'));
    return;
  }
  sendSuccess(res, listArticleRevisions(existing.id), 200, { requestId: req.requestId });
});
