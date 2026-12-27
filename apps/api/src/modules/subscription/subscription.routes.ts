import { Router } from 'express';
import type { SubscriptionSnapshotRecord } from '@ipovista/shared-types';
import { ipoIdParamSchema, subscriptionQuerySchema } from '@ipovista/validation';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import { loadAllIpoRecords } from '../ipo/ipo.service.js';
import { getSubscriptionSnapshots } from './subscription.service.js';

export const subscriptionRouter = Router();

subscriptionRouter.get(
  '/',
  validateQuery(subscriptionQuerySchema),
  asyncHandler(async (req, res) => {
    const query = req.query as any;
    const { records, includesDevelopmentFixtures } = await loadAllIpoRecords();

    let items: SubscriptionSnapshotRecord[] = records
      .filter((r) => r.subscriptionSummary !== null && r.subscriptionSummary.total !== null)
      .map((r) => ({
        id: `sub-${r.id}`,
        ipoId: r.id,
        slug: r.slug,
        companyName: r.companyName,
        category: r.category,
        status: r.status,
        issueSizeCr: r.issueSize,
        qib: r.subscriptionSummary?.qib ?? null,
        nii: r.subscriptionSummary?.nii ?? null,
        retail: r.subscriptionSummary?.retail ?? null,
        employee: r.subscriptionSummary?.employee ?? null,
        shareholder: r.subscriptionSummary?.shareholder ?? null,
        total: r.subscriptionSummary?.total ?? null,
        previousTotal: null,
        absoluteChange: null,
        relativeChangePct: null,
        sharesBid: null,
        sharesOffered: null,
        recordedAt: r.subscriptionSummary?.recordedAt ?? r.lastUpdated,
        reportingPeriod: r.source.reportingPeriod,
        sourceName: r.subscriptionSummary?.sourceName ?? r.source.sourceName,
        verificationStatus: r.subscriptionSummary?.verificationStatus ?? 'UNVERIFIED',
        isDevelopmentFixture: r.isDevelopmentFixture,
      }));

    if (query.category) items = items.filter((i) => i.category === query.category);
    if (query.status) items = items.filter((i) => i.status === query.status);
    if (query.search) {
      const needle = String(query.search).toLowerCase();
      items = items.filter((i) => i.companyName.toLowerCase().includes(needle) || i.slug.includes(needle));
    }

    const dir = query.sortOrder === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      if (query.sortBy === 'companyName') return a.companyName.localeCompare(b.companyName) * dir;
      if (query.sortBy === 'recordedAt') return a.recordedAt.localeCompare(b.recordedAt) * dir;
      const av = (a as any)[query.sortBy] ?? -1;
      const bv = (b as any)[query.sortBy] ?? -1;
      return (av - bv) * dir;
    });

    const total = items.length;
    const start = (query.page - 1) * query.limit;
    const paged = items.slice(start, start + query.limit);

    sendSuccess(res, paged, 200, {
      requestId: req.requestId,
      dataStatus: total > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
      includesDevelopmentFixtures,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
      },
      notice:
        includesDevelopmentFixtures
          ? 'Includes reported final subscription from development research PDF. Not a live exchange feed.'
          : undefined,
    });
  })
);

subscriptionRouter.get(
  '/:ipoId/history',
  validateParams(ipoIdParamSchema.extend({ ipoId: ipoIdParamSchema.shape.id }).omit({ id: true })),
  asyncHandler(async (req, res) => {
    const result = await getSubscriptionSnapshots(String(req.params.ipoId));
    sendSuccess(res, result.snapshots, 200, {
      requestId: req.requestId,
      dataStatus: result.dataStatus,
      notice: result.notice,
    });
  })
);

subscriptionRouter.get(
  '/:ipoId',
  validateParams(ipoIdParamSchema.extend({ ipoId: ipoIdParamSchema.shape.id }).omit({ id: true })),
  asyncHandler(async (req, res) => {
    const result = await getSubscriptionSnapshots(String(req.params.ipoId));
    sendSuccess(res, result.snapshots[0] ?? null, 200, {
      requestId: req.requestId,
      dataStatus: result.dataStatus,
      notice: result.notice,
    });
  })
);
