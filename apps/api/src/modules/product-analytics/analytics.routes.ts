import { Router } from 'express';
import { trackProductEventSchema } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { buildGrowthOverview, recordProductEvent } from './analytics.service.js';

export const productAnalyticsRouter = Router();
export const adminGrowthRouter = Router();

productAnalyticsRouter.post('/events', (req, res, next) => {
  const parsed = trackProductEventSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid analytics event payload.', parsed.error.flatten()));
    return;
  }
  const userId = String(req.headers['x-user-id'] ?? '').trim() || null;
  const result = recordProductEvent({
    ...parsed.data,
    userId,
  });
  sendSuccess(
    res,
    {
      accepted: true,
      deduplicated: result.deduplicated,
      eventId: result.event?.id ?? null,
      strippedMetadataKeys: result.strippedKeys,
    },
    result.deduplicated ? 200 : 201,
    { requestId: req.requestId }
  );
});

adminGrowthRouter.use(requireAdmin, requirePermission('system.read'));

adminGrowthRouter.get('/overview', (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  sendSuccess(res, buildGrowthOverview(from, to), 200, { requestId: req.requestId });
});

adminGrowthRouter.get('/acquisition', (req, res) => {
  const ov = buildGrowthOverview(
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined
  );
  sendSuccess(res, { dateRange: ov.dateRange, ...ov.acquisition, dataSource: ov.dataSource }, 200, {
    requestId: req.requestId,
  });
});

adminGrowthRouter.get('/engagement', (req, res) => {
  const ov = buildGrowthOverview(
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined
  );
  sendSuccess(res, { dateRange: ov.dateRange, ...ov.engagement, activation: ov.activation, dataSource: ov.dataSource }, 200, {
    requestId: req.requestId,
  });
});

adminGrowthRouter.get('/retention', (req, res) => {
  const ov = buildGrowthOverview(
    typeof req.query.from === 'string' ? req.query.from : undefined,
    typeof req.query.to === 'string' ? req.query.to : undefined
  );
  sendSuccess(res, { dateRange: ov.dateRange, ...ov.retention, dataSource: ov.dataSource }, 200, {
    requestId: req.requestId,
  });
});
