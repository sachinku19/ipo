import type { Request, Response } from 'express';
import type { IpoDeepAnalysisResponse } from '@ipovista/shared-types';
import { getDatabaseStatus } from '../../database/connection.js';
import { AppError, HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getAiProvider } from '../ai-providers/provider.factory.js';
import { verifyAccessToken } from '../auth/auth.crypto.js';
import { UserModel } from '../auth/user.model.js';
import { getIpoBySlug } from '../ipo/ipo.service.js';
import { isConfiguredAdminEmail } from '../rbac/authorization.middleware.js';
import {
  generateAndStoreIpoAnalysis,
  getStoredIpoAnalysis,
  hasIpoResearchData,
} from './ipoAnalysis.service.js';

async function resolveCallerRole(req: Request): Promise<{ id: string; isAdmin: boolean } | null> {
  const authHeader = String(req.headers.authorization ?? '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const claims = verifyAccessToken(match[1]);
  if (!claims) return null;

  if (getDatabaseStatus().connected) {
    const user = await UserModel.findById(claims.sub).lean();
    if (!user || user.suspended) return null;
    return {
      id: String(user._id),
      isAdmin: user.role === 'ADMIN' || isConfiguredAdminEmail(user.email),
    };
  }
  return {
    id: claims.sub,
    isAdmin: claims.role === 'ADMIN' || isConfiguredAdminEmail(claims.email),
  };
}

export async function handleGetIpoAiAnalysis(req: Request, res: Response): Promise<void> {
  const slug = String(req.params.slug).trim().toLowerCase();
  const ipo = await getIpoBySlug(slug);
  if (!ipo) throw HttpErrors.notFound(`IPO "${slug}" was not found.`);

  const [analysis, hasResearchData] = await Promise.all([
    getStoredIpoAnalysis(slug),
    hasIpoResearchData(slug, ipo),
  ]);

  const payload: IpoDeepAnalysisResponse = {
    analysis,
    cached: Boolean(analysis),
    aiConfigured: getAiProvider().isConfigured(),
    hasResearchData,
  };

  sendSuccess(res, payload, 200, {
    requestId: req.requestId,
    dataStatus: analysis ? 'AVAILABLE' : 'UNAVAILABLE',
  });
}

export async function handleGenerateIpoAiAnalysis(req: Request, res: Response): Promise<void> {
  const slug = String(req.params.slug).trim().toLowerCase();
  const force = Boolean(req.body?.force);

  const ipo = await getIpoBySlug(slug);
  if (!ipo) throw HttpErrors.notFound(`IPO "${slug}" was not found.`);

  // Fast path: already analyzed and stored in MongoDB, and caller didn't request forced regeneration.
  if (!force) {
    const existing = await getStoredIpoAnalysis(slug);
    if (existing) {
      const payload: IpoDeepAnalysisResponse = {
        analysis: existing,
        cached: true,
        aiConfigured: getAiProvider().isConfigured(),
        hasResearchData: await hasIpoResearchData(slug),
      };
      sendSuccess(res, payload, 200, { requestId: req.requestId });
      return;
    }
  }

  // Require signed-in user for triggering a new AI call; require Admin to force-regenerate.
  const caller = await resolveCallerRole(req);
  if (!caller) {
    throw HttpErrors.unauthorized('Please sign in to generate AI analysis.');
  }
  if (force && !caller.isAdmin) {
    throw HttpErrors.forbidden('Only administrators can regenerate a saved AI analysis.');
  }

  let result;
  try {
    result = await generateAndStoreIpoAnalysis(slug, { force });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'AI analysis generation failed.';
    console.error('[ipo-analysis] generate failed:', rawMsg);
    if (rawMsg.includes('HTTP 429') || rawMsg.includes('HTTP 503')) {
      throw new AppError(
        503,
        'AI_TEMPORARILY_BUSY',
        'AI service is temporarily busy or rate-limited. Please retry in a few seconds.'
      );
    }
    throw new AppError(502, 'AI_ANALYSIS_FAILED', rawMsg);
  }

  const payload: IpoDeepAnalysisResponse = {
    analysis: result.analysis,
    cached: result.cached,
    aiConfigured: getAiProvider().isConfigured(),
    hasResearchData: await hasIpoResearchData(slug),
  };

  sendSuccess(res, payload, result.cached ? 200 : 201, { requestId: req.requestId });
}
