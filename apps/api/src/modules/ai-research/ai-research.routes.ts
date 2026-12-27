import { Router } from 'express';
import { aiChatRequestSchema, compareIposSchema } from '@ipovista/validation';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { getAiProviderStatus } from '../ai-providers/provider.factory.js';
import { resolveOwnerId } from '../documents/document.repository.js';
import { getIpoBySlug } from '../ipo/ipo.service.js';
import { computeIssueStructure, getFinancialStatements, getValuationAnalysis } from '../ipo-details/ipo-details.service.js';
import {
  analyzeIpoRisksFromDocs,
  deleteConversation,
  getConversation,
  listConversations,
  runAiChat,
} from './ai-research.service.js';

export const aiResearchRouter = Router();

aiResearchRouter.get('/status', (req, res) => {
  sendSuccess(res, getAiProviderStatus(), 200, { requestId: req.requestId });
});

aiResearchRouter.post(
  '/chat',
  validateBody(aiChatRequestSchema),
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const result = await runAiChat({ ownerId, ...req.body });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

aiResearchRouter.get('/conversations', (req, res) => {
  const ownerId = resolveOwnerId(req.headers['x-user-id']);
  sendSuccess(res, listConversations(ownerId), 200, { requestId: req.requestId });
});

aiResearchRouter.get('/conversations/:id', (req, res) => {
  const ownerId = resolveOwnerId(req.headers['x-user-id']);
  const c = getConversation(ownerId, String(req.params.id));
  if (!c) throw HttpErrors.notFound('Conversation not found or access denied.');
  sendSuccess(res, c, 200, { requestId: req.requestId });
});

aiResearchRouter.delete('/conversations/:id', (req, res) => {
  const ownerId = resolveOwnerId(req.headers['x-user-id']);
  if (!deleteConversation(ownerId, String(req.params.id))) {
    throw HttpErrors.notFound('Conversation not found or access denied.');
  }
  sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
});

aiResearchRouter.post(
  '/:ipoSlug/summary',
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const ipoSlug = String(req.params.ipoSlug);
    const result = await runAiChat({
      ownerId,
      ipoSlug,
      question: 'Summarize this IPO business model, issue structure, and valuation using available evidence.',
    });
    sendSuccess(res, result.reply, 200, { requestId: req.requestId });
  })
);

aiResearchRouter.post(
  '/:ipoSlug/risks',
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const findings = await analyzeIpoRisksFromDocs(ownerId, String(req.params.ipoSlug));
    sendSuccess(res, findings, 200, {
      requestId: req.requestId,
      dataStatus: findings.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    });
  })
);

aiResearchRouter.post(
  '/:ipoSlug/compare',
  validateBody(compareIposSchema),
  asyncHandler(async (req, res) => {
    const slugs: string[] = Array.from(new Set([String(req.params.ipoSlug), ...req.body.slugs]));
    const rows = [];
    for (const s of slugs) {
      const ipo = await getIpoBySlug(s);
      if (!ipo) continue;
      const st = computeIssueStructure(ipo);
      const val = getValuationAnalysis(ipo, getFinancialStatements(ipo));
      rows.push({
        slug: ipo.slug,
        companyName: ipo.companyName,
        issueSizeCr: st.totalIssueSize,
        freshIssuePct: st.freshIssuePct,
        ofsPct: st.ofsPct,
        eps: val.eps,
        peUpper: val.upperBand?.peRatio ?? null,
        subscriptionTotal: ipo.subscriptionSummary?.total ?? null,
        sourceName: ipo.source.sourceName,
        verificationStatus: ipo.source.verificationStatus,
      });
    }
    sendSuccess(res, rows, 200, { requestId: req.requestId });
  })
);
