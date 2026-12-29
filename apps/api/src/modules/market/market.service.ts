import type { HistoricalListingPoint, MarketOverviewResponse } from '@ipovista/shared-types';
import { COMPLIANCE_COPY, FEATURED_IPO_RANKING_RULE } from '@ipovista/config';
import { env } from '../../config/env.js';
import { selectFeaturedIpo, sortIpos } from '../ipo/ipo.query.js';
import { loadAllIpoRecords } from '../ipo/ipo.service.js';

const ANALYTICS_HEALTH_TTL_MS = 30_000;
let analyticsHealthCache: { status: 'ONLINE' | 'OFFLINE'; expiresAt: number } | null = null;

async function checkAnalyticsReachable(): Promise<'ONLINE' | 'OFFLINE'> {
  if (analyticsHealthCache && analyticsHealthCache.expiresAt > Date.now()) {
    return analyticsHealthCache.status;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 600);
  let status: 'ONLINE' | 'OFFLINE' = 'OFFLINE';
  try {
    const res = await fetch(`${env.ANALYTICS_SERVICE_URL}/health`, { signal: controller.signal });
    status = res.ok ? 'ONLINE' : 'OFFLINE';
  } catch {
    status = 'OFFLINE';
  } finally {
    clearTimeout(timer);
  }
  analyticsHealthCache = { status, expiresAt: Date.now() + ANALYTICS_HEALTH_TTL_MS };
  return status;
}

export async function getMarketOverview(): Promise<MarketOverviewResponse> {
  const [{ records, dbConnected }, analyticsStatus] = await Promise.all([
    loadAllIpoRecords(),
    checkAnalyticsReachable(),
  ]);

  // Official counts strictly EXCLUDE unverified development fixtures.
  const officialRecords = records.filter((r) => !r.isDevelopmentFixture);
  const fixtureRecords = records.filter((r) => r.isDevelopmentFixture);

  const nowIsoDate = new Date().toISOString().slice(0, 10);
  const threeDaysLater = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

  const open = officialRecords.filter((r) => r.status === 'OPEN').length;
  const upcoming = officialRecords.filter((r) => r.status === 'UPCOMING' || r.status === 'ANNOUNCED').length;
  const closed = officialRecords.filter((r) => r.status === 'CLOSED' || r.status === 'ALLOTTED').length;
  const listed = officialRecords.filter((r) => r.status === 'LISTED').length;
  const closingSoon = officialRecords.filter(
    (r) => r.status === 'OPEN' && r.closeDate !== null && r.closeDate >= nowIsoDate && r.closeDate <= threeDaysLater
  ).length;

  // Historical listing performance chart uses ONLY verified official listing gain records.
  const listingPerformance: HistoricalListingPoint[] = officialRecords
    .filter(
      (r) =>
        r.status === 'LISTED' &&
        r.listingDate !== null &&
        r.listingGainPct !== null &&
        r.source.verificationStatus === 'VERIFIED'
    )
    .sort((a, b) => (a.listingDate ?? '').localeCompare(b.listingDate ?? ''))
    .map((r) => ({
      slug: r.slug,
      companyName: r.companyName,
      listingDate: r.listingDate!,
      listingGainPct: r.listingGainPct!,
      category: r.category,
      sourceName: r.source.sourceName,
    }));

  const featuredIpo = selectFeaturedIpo(records);
  const recentActivity = sortIpos(records, 'openDate', 'desc').slice(0, 6);
  const hasAnySubscription = records.some(
    (r) => r.subscriptionSummary?.total !== null && r.subscriptionSummary?.total !== undefined
  );

  const latestUpdate =
    records.length > 0
      ? [...records].sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated))[0]?.lastUpdated ?? null
      : null;

  return {
    status: dbConnected && officialRecords.length > 0 ? 'READY' : 'NO_DATA_SOURCE_CONNECTED',
    counts: { open, upcoming, closed, listed, closingSoon },
    developmentFixtureCount: fixtureRecords.length,
    featuredIpo,
    featuredRankingRule: FEATURED_IPO_RANKING_RULE,
    recentActivity,
    listingPerformance,
    availability: {
      ipoData: officialRecords.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
      subscriptionData: hasAnySubscription ? 'AVAILABLE' : 'UNAVAILABLE',
      historicalPerformanceData: listingPerformance.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
      gmpData: env.GMP_MODULE_ENABLED ? 'UNAVAILABLE' : 'RESTRICTED',
      marketStatus: 'UNAVAILABLE',
      analyticsService: analyticsStatus,
    },
    lastSyncedAt: latestUpdate,
    sourceNote:
      officialRecords.length > 0
        ? 'Official records from connected database.'
        : fixtureRecords.length > 0
          ? 'Official exchange feed unavailable. Showing isolated development research fixture separately.'
          : 'No official IPO feed connected.',
    notice:
      officialRecords.length > 0 ? COMPLIANCE_COPY.officialVsUnofficial : COMPLIANCE_COPY.stageTwoNotice,
  };
}
