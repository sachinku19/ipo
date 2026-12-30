import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { SubscriptionSnapshotRecord } from '@ipovista/shared-types';
import { ipoIdParamSchema, subscriptionQuerySchema } from '@ipovista/validation';
import { getDatabaseStatus } from '../../database/connection.js';
import { invalidateIpoCache } from '../../database/redis.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import { getAlphaveLiveGmp, type AlphaveLiveGmpItem } from '../gmp/alphave.extractor.js';
import { IpoModel } from '../ipo/ipo.model.js';
import { loadAllIpoRecords } from '../ipo/ipo.service.js';
import { getSubscriptionSnapshots } from './subscription.service.js';

const refreshLimiter = rateLimit({
  windowMs: 60_000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Please wait a moment before refreshing live subscription again.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

/**
 * Normalizes company name for safe matching between Alphave and local IPO records.
 */
function normName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(limited|ltd\.?|private|pvt\.?|ipo)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

/**
 * Persists strictly live subscription multiples (NEVER GMP values) into matching MongoDB IPOs
 * whenever the live timestamp is newer than what is currently stored.
 */
async function syncLiveSubscriptionsToMongo(liveItems: AlphaveLiveGmpItem[]): Promise<number> {
  if (!getDatabaseStatus().connected) return 0;
  let updated = 0;
  const candidates = liveItems.filter(
    (it) => it.subscriptionTotal !== null && it.subscriptionTotal > 0 && it.subscriptionAsOf
  );
  if (candidates.length === 0) return 0;

  const { records } = await loadAllIpoRecords();
  const bySlug = new Map(records.map((r) => [r.slug.toLowerCase(), r]));
  const byNorm = new Map(records.map((r) => [normName(r.companyName), r]));

  for (const it of candidates) {
    const matched =
      (it.matchedIpoSlug ? bySlug.get(it.matchedIpoSlug.toLowerCase()) : undefined) ??
      byNorm.get(normName(it.companyName));
    if (!matched) continue;

    const existingTs = matched.subscriptionSummary?.recordedAt
      ? Date.parse(matched.subscriptionSummary.recordedAt)
      : 0;
    const liveTs = Date.parse(it.subscriptionAsOf!);
    if (!Number.isNaN(existingTs) && !Number.isNaN(liveTs) && liveTs <= existingTs) {
      continue;
    }

    await IpoModel.updateOne(
      { slug: matched.slug },
      {
        $set: {
          subscriptionSummary: {
            total: it.subscriptionTotal,
            qib: it.subscriptionQib,
            nii: it.subscriptionNii,
            retail: it.subscriptionRetail,
            employee: null,
            shareholder: null,
            recordedAt: it.subscriptionAsOf!,
            sourceName: 'Alphave Live Feed',
            verificationStatus: 'PENDING_REVIEW',
          },
          lastUpdated: it.subscriptionAsOf!,
        },
      }
    );
    updated += 1;
  }

  if (updated > 0) {
    await invalidateIpoCache();
  }
  return updated;
}

async function buildLiveSubscriptionRows(force = false): Promise<{
  items: SubscriptionSnapshotRecord[];
  liveFetchedAt: string | null;
  liveAvailable: boolean;
  syncedCount: number;
  includesDevelopmentFixtures: boolean;
}> {
  const [{ records, includesDevelopmentFixtures }, liveSnap] = await Promise.all([
    loadAllIpoRecords(),
    getAlphaveLiveGmp({ force }).catch(() => null),
  ]);

  let syncedCount = 0;
  if (liveSnap && force) {
    syncedCount = await syncLiveSubscriptionsToMongo(liveSnap.items);
  }

  const bySlug = new Map<string, SubscriptionSnapshotRecord>();
  const matchedNorm = new Map<string, string>();

  // 1. Seed with MongoDB IPO records
  for (const r of records) {
    matchedNorm.set(normName(r.companyName), r.slug);
    if (r.subscriptionSummary && r.subscriptionSummary.total !== null) {
      bySlug.set(r.slug, {
        id: `sub-${r.id}`,
        ipoId: r.id,
        slug: r.slug,
        companyName: r.companyName,
        category: r.category,
        status: r.status,
        issueSizeCr: r.issueSize,
        qib: r.subscriptionSummary.qib ?? null,
        nii: r.subscriptionSummary.nii ?? null,
        retail: r.subscriptionSummary.retail ?? null,
        employee: r.subscriptionSummary.employee ?? null,
        shareholder: r.subscriptionSummary.shareholder ?? null,
        total: r.subscriptionSummary.total ?? null,
        previousTotal: null,
        absoluteChange: null,
        relativeChangePct: null,
        sharesBid: null,
        sharesOffered: null,
        recordedAt: r.subscriptionSummary.recordedAt ?? r.lastUpdated,
        reportingPeriod: r.source.reportingPeriod,
        sourceName: r.subscriptionSummary.sourceName ?? r.source.sourceName,
        verificationStatus: r.subscriptionSummary.verificationStatus ?? 'UNVERIFIED',
        isDevelopmentFixture: r.isDevelopmentFixture,
      });
    }
  }

  // 2. Overlay REAL LIVE subscription multiples from Alphave (strictly NO GMP fields exposed!)
  if (liveSnap) {
    for (const it of liveSnap.items) {
      if (it.subscriptionTotal === null || !Number.isFinite(it.subscriptionTotal)) continue;
      const keySlug = it.matchedIpoSlug || matchedNorm.get(normName(it.companyName)) || it.externalSlug;
      const existing = bySlug.get(keySlug);
      const liveTs = it.subscriptionAsOf ?? liveSnap.fetchedAt;

      if (existing) {
        const existingMs = Date.parse(existing.recordedAt);
        const liveMs = Date.parse(liveTs);
        // Only overwrite if live timestamp is newer or missing
        if (Number.isNaN(existingMs) || (!Number.isNaN(liveMs) && liveMs >= existingMs)) {
          const prevTotal = existing.total;
          const absChange =
            prevTotal !== null && prevTotal !== it.subscriptionTotal
              ? Math.round((it.subscriptionTotal - prevTotal) * 100) / 100
              : null;
          const relChange =
            absChange !== null && prevTotal && prevTotal > 0
              ? Math.round((absChange / prevTotal) * 1000) / 10
              : null;

          bySlug.set(keySlug, {
            ...existing,
            status: it.status,
            issueSizeCr: existing.issueSizeCr ?? it.issueSizeCr,
            qib: it.subscriptionQib ?? existing.qib,
            nii: it.subscriptionNii ?? existing.nii,
            retail: it.subscriptionRetail ?? existing.retail,
            total: it.subscriptionTotal,
            previousTotal: absChange !== null ? prevTotal : null,
            absoluteChange: absChange,
            relativeChangePct: relChange,
            recordedAt: liveTs,
            sourceName: 'Alphave Live Feed',
            verificationStatus: 'PENDING_REVIEW',
          });
        }
      } else {
        bySlug.set(keySlug, {
          id: `sub-live-${it.externalSlug}`,
          ipoId: it.externalSlug,
          slug: keySlug,
          companyName: it.companyName,
          category: it.category,
          status: it.status,
          issueSizeCr: it.issueSizeCr,
          qib: it.subscriptionQib,
          nii: it.subscriptionNii,
          retail: it.subscriptionRetail,
          employee: null,
          shareholder: null,
          total: it.subscriptionTotal,
          previousTotal: null,
          absoluteChange: null,
          relativeChangePct: null,
          sharesBid: null,
          sharesOffered: null,
          recordedAt: liveTs,
          reportingPeriod: null,
          sourceName: 'Alphave Live Feed',
          verificationStatus: 'PENDING_REVIEW',
          isDevelopmentFixture: false,
        });
      }
    }
  }

  return {
    items: Array.from(bySlug.values()),
    liveFetchedAt: liveSnap?.fetchedAt ?? null,
    liveAvailable: Boolean(liveSnap),
    syncedCount,
    includesDevelopmentFixtures,
  };
}

export const subscriptionRouter = Router();

subscriptionRouter.post(
  '/refresh',
  refreshLimiter,
  asyncHandler(async (req, res) => {
    const result = await buildLiveSubscriptionRows(true);
    sendSuccess(
      res,
      {
        syncedCount: result.syncedCount,
        totalTracked: result.items.length,
        openCount: result.items.filter((i) => i.status === 'OPEN').length,
        liveFetchedAt: result.liveFetchedAt,
        liveAvailable: result.liveAvailable,
      },
      200,
      { requestId: req.requestId }
    );
  })
);

subscriptionRouter.get(
  '/',
  validateQuery(subscriptionQuerySchema),
  asyncHandler(async (req, res) => {
    const query = req.query as any;
    const { items: rawItems, liveFetchedAt, liveAvailable, includesDevelopmentFixtures } =
      await buildLiveSubscriptionRows(false);

    let items = rawItems;
    if (query.category) items = items.filter((i) => i.category === query.category);
    if (query.status) items = items.filter((i) => i.status === query.status);
    if (query.search) {
      const needle = String(query.search).toLowerCase();
      items = items.filter((i) => i.companyName.toLowerCase().includes(needle) || i.slug.includes(needle));
    }

    const dir = query.sortOrder === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      // Prioritize OPEN IPOs at top on default latest/total view when no explicit sortBy=companyName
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
      notice: liveAvailable
        ? `Live public subscription multiples updated ${liveFetchedAt ?? 'recently'} (strictly excludes GMP).`
        : 'Live subscription feed unavailable — displaying stored database snapshots.',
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
