import { Router } from 'express';
import { getUpstoxConfigStatus, syncUpstoxIposToMongo } from '../../integrations/upstoxProvider.js';
import { resetUpstoxAuthCooldown } from '../../integrations/upstoxMarket.service.js';
import { env } from '../../config/env.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';

export const upstoxRouter = Router();

upstoxRouter.get('/status', (req, res) => {
  sendSuccess(res, getUpstoxConfigStatus(), 200, { requestId: req.requestId });
});

upstoxRouter.post(
  '/sync',
  requireAdmin,
  requirePermission('integrations.manage'),
  asyncHandler(async (req, res) => {
    if (!env.UPSTOX_ACCESS_TOKEN) {
      throw HttpErrors.unavailable(
        'UPSTOX_ACCESS_TOKEN is not configured. Add a valid OAuth token to enable live IPO syncing.'
      );
    }
    const result = await syncUpstoxIposToMongo();
    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'INTEGRATION_UPSTOX_SYNC',
      resourceType: 'INTEGRATION',
      resourceId: 'upstox',
      newValue: { fetched: result.fetched, enriched: result.enriched, upserted: result.upserted, errorCount: result.errors.length },
      requestId: req.requestId ?? null,
    });
    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

upstoxRouter.post(
  '/reset-cooldown',
  requireAdmin,
  requirePermission('integrations.manage'),
  (req, res) => {
    resetUpstoxAuthCooldown();
    sendSuccess(res, getUpstoxConfigStatus(), 200, { requestId: req.requestId });
  }
);
