import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  ipoIdParamSchema,
  ipoListQuerySchema,
  ipoSlugParamSchema,
  paginationQuerySchema,
  valuationQuerySchema,
} from '@ipovista/validation';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { smartCacheHeaders } from '../../middleware/cacheHeaders.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import {
  createStatusListHandler,
  handleGetFilterOptions,
  handleGetIpoBySlug,
  handleListIpos,
  handleRecentIpos,
} from './ipo.controller.js';
import { handleGetSubscription } from '../subscription/subscription.controller.js';
import { handleGetGmp } from '../gmp/gmp.controller.js';
import {
  handleGetDocuments,
  handleGetFinancials,
  handleGetIssueStructure,
  handleGetObjectives,
  handleGetPeers,
  handleGetProfile,
  handleGetRisks,
  handleGetShareholding,
  handleGetValuation,
} from '../ipo-details/ipo-details.controller.js';
import {
  handleGenerateIpoAiAnalysis,
  handleGetIpoAiAnalysis,
} from '../ipo-analysis/ipoAnalysis.controller.js';

const aiAnalysisLimiter = rateLimit({
  windowMs: 60_000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Please wait a moment before generating another analysis.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

export const ipoRouter = Router();

// Static routes MUST be registered before /:slug to prevent collisions.
ipoRouter.get('/', smartCacheHeaders(30, 60), validateQuery(ipoListQuerySchema), asyncHandler(handleListIpos));
ipoRouter.get('/filters', smartCacheHeaders(60, 120), asyncHandler(handleGetFilterOptions));
ipoRouter.get('/recent', smartCacheHeaders(30, 60), validateQuery(ipoListQuerySchema), asyncHandler(handleRecentIpos));
ipoRouter.get('/upcoming', smartCacheHeaders(30, 60), validateQuery(ipoListQuerySchema), asyncHandler(createStatusListHandler('UPCOMING')));
ipoRouter.get('/open', smartCacheHeaders(30, 60), validateQuery(ipoListQuerySchema), asyncHandler(createStatusListHandler('OPEN')));
ipoRouter.get('/listed', smartCacheHeaders(60, 120), validateQuery(ipoListQuerySchema), asyncHandler(createStatusListHandler('LISTED')));

ipoRouter.get('/:id/subscription', smartCacheHeaders(20, 40), validateParams(ipoIdParamSchema), asyncHandler(handleGetSubscription));
ipoRouter.get('/:id/gmp', validateParams(ipoIdParamSchema), asyncHandler(handleGetGmp));

// Stage 3 deep financial intelligence sub-routes (on-demand loading)
ipoRouter.get('/:slug/profile', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), asyncHandler(handleGetProfile));
ipoRouter.get('/:slug/issue-structure', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), asyncHandler(handleGetIssueStructure));
ipoRouter.get('/:slug/financials', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), asyncHandler(handleGetFinancials));
ipoRouter.get('/:slug/valuation', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), validateQuery(valuationQuerySchema), asyncHandler(handleGetValuation));
ipoRouter.get('/:slug/peers', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), asyncHandler(handleGetPeers));
ipoRouter.get('/:slug/shareholding', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), asyncHandler(handleGetShareholding));
ipoRouter.get('/:slug/objectives', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), asyncHandler(handleGetObjectives));
ipoRouter.get('/:slug/risks', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), validateQuery(paginationQuerySchema), asyncHandler(handleGetRisks));
ipoRouter.get('/:slug/documents', smartCacheHeaders(60, 180), validateParams(ipoSlugParamSchema), asyncHandler(handleGetDocuments));
ipoRouter.get('/:slug/ai-analysis', smartCacheHeaders(30, 120), validateParams(ipoSlugParamSchema), asyncHandler(handleGetIpoAiAnalysis));
ipoRouter.post('/:slug/ai-analysis', aiAnalysisLimiter, validateParams(ipoSlugParamSchema), asyncHandler(handleGenerateIpoAiAnalysis));

ipoRouter.get('/:slug', smartCacheHeaders(30, 90), validateParams(ipoSlugParamSchema), asyncHandler(handleGetIpoBySlug));
