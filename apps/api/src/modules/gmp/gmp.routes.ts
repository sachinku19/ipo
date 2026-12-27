import { Router } from 'express';
import { gmpQuerySchema, ipoIdParamSchema, ipoSlugParamSchema } from '@ipovista/validation';
import { COMPLIANCE_COPY } from '@ipovista/config';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { GmpObservationModel } from './gmp.model.js';

export const gmpRouter = Router();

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
