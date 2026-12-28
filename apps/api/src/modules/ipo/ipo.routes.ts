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
ipoRouter.get('/', validateQuery(ipoListQuerySchema), asyncHandler(handleListIpos));
ipoRouter.get('/filters', asyncHandler(handleGetFilterOptions));
ipoRouter.get('/recent', validateQuery(ipoListQuerySchema), asyncHandler(handleRecentIpos));
ipoRouter.get('/upcoming', validateQuery(ipoListQuerySchema), asyncHandler(createStatusListHandler('UPCOMING')));
ipoRouter.get('/open', validateQuery(ipoListQuerySchema), asyncHandler(createStatusListHandler('OPEN')));
ipoRouter.get('/listed', validateQuery(ipoListQuerySchema), asyncHandler(createStatusListHandler('LISTED')));

ipoRouter.get('/:id/subscription', validateParams(ipoIdParamSchema), asyncHandler(handleGetSubscription));
ipoRouter.get('/:id/gmp', validateParams(ipoIdParamSchema), asyncHandler(handleGetGmp));

// Stage 3 deep financial intelligence sub-routes (on-demand loading)
ipoRouter.get('/:slug/profile', validateParams(ipoSlugParamSchema), asyncHandler(handleGetProfile));
ipoRouter.get('/:slug/issue-structure', validateParams(ipoSlugParamSchema), asyncHandler(handleGetIssueStructure));
ipoRouter.get('/:slug/financials', validateParams(ipoSlugParamSchema), asyncHandler(handleGetFinancials));
ipoRouter.get('/:slug/valuation', validateParams(ipoSlugParamSchema), validateQuery(valuationQuerySchema), asyncHandler(handleGetValuation));
ipoRouter.get('/:slug/peers', validateParams(ipoSlugParamSchema), asyncHandler(handleGetPeers));
ipoRouter.get('/:slug/shareholding', validateParams(ipoSlugParamSchema), asyncHandler(handleGetShareholding));
ipoRouter.get('/:slug/objectives', validateParams(ipoSlugParamSchema), asyncHandler(handleGetObjectives));
ipoRouter.get('/:slug/risks', validateParams(ipoSlugParamSchema), validateQuery(paginationQuerySchema), asyncHandler(handleGetRisks));
ipoRouter.get('/:slug/documents', validateParams(ipoSlugParamSchema), asyncHandler(handleGetDocuments));
ipoRouter.get('/:slug/ai-analysis', validateParams(ipoSlugParamSchema), asyncHandler(handleGetIpoAiAnalysis));
ipoRouter.post('/:slug/ai-analysis', aiAnalysisLimiter, validateParams(ipoSlugParamSchema), asyncHandler(handleGenerateIpoAiAnalysis));

ipoRouter.get('/:slug', validateParams(ipoSlugParamSchema), asyncHandler(handleGetIpoBySlug));
