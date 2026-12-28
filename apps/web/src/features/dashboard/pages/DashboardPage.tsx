import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Clock,
  Flame,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { APP_IDENTITY, ROUTE_PATHS } from '@ipovista/config';
import { fetchMarketOverview } from '../../../services/ipoService';
import { formatCrore, formatDateShort, formatTimestamp } from '../../../lib/format';
import { useLocalWatchlist } from '../../../hooks/useLocalWatchlist';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SectionHeader,
  Skeleton,
  StatDisplay,
} from '../../../components/ui';
import {
  DataFreshnessIndicator,
  IpoCard,
  IpoCategoryBadge,
  IpoCompanyIdentity,
  IpoStatusBadge,
  IpoSubscriptionSummary,
} from '../../../components/ipo';
import { AiEntryPanel } from '../components/AiEntryPanel';
import styles from './DashboardPage.module.css';

const ListingPerformanceChart = lazy(
  () => import('../components/ListingPerformanceChart')
);

type RangeKey = '3M' | '6M' | '1Y' | 'ALL';

export function DashboardPage() {
  const [range, setRange] = useState<RangeKey>('6M');
  const watchlist = useLocalWatchlist();

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['market-overview'],
    queryFn: ({ signal }) => fetchMarketOverview(signal),
    staleTime: 60_000,
    retry: 1,
  });

  const overview = data?.data;
  const officialAvailable = overview?.availability.ipoData === 'AVAILABLE';

  const statItems = [
    {
      label: 'Open IPOs',
      value: officialAvailable ? overview!.counts.open : null,
      meta: officialAvailable ? `As of ${formatTimestamp(overview!.lastSyncedAt)}` : 'Data unavailable',
      to: `${ROUTE_PATHS.ipoExplorer}?status=OPEN`,
      icon: Flame,
    },
    {
      label: 'Upcoming IPOs',
      value: officialAvailable ? overview!.counts.upcoming : null,
      meta: officialAvailable ? 'Scheduled pipeline' : 'Data unavailable',
      to: `${ROUTE_PATHS.ipoExplorer}?status=UPCOMING`,
      icon: Clock,
    },
    {
      label: 'Recently Listed',
      value: officialAvailable ? overview!.counts.listed : null,
      meta: officialAvailable ? 'Verified listings' : 'Data unavailable',
      to: `${ROUTE_PATHS.ipoExplorer}?status=LISTED`,
      icon: TrendingUp,
    },
    {
      label: 'Closing Soon',
      value: officialAvailable ? overview!.counts.closingSoon : null,
      meta: officialAvailable ? 'Next 3 days' : 'Data unavailable',
      to: `${ROUTE_PATHS.ipoExplorer}?status=OPEN`,
      icon: Activity,
    },
  ];

  const performancePoints = overview?.listingPerformance ?? [];

  return (
    <motion.div
      className={styles.stack}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="Investor Dashboard"
        description={`Good day — ${APP_IDENTITY.tagline} Official IPO disclosures, activity, and research entry points.`}
        breadcrumb={[{ label: 'IPOVISTA', to: ROUTE_PATHS.overview }, { label: 'Dashboard' }]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            leftIcon={<RefreshCw size={14} className={isFetching ? 'spin' : undefined} />}
          >
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />

      <div className={styles.metaRow}>
        <DataFreshnessIndicator
          level={officialAvailable ? 'VERIFIED_OFFICIAL' : 'UNAVAILABLE'}
          sourceName={overview?.sourceNote ?? 'Checking API…'}
          updatedAt={overview?.lastSyncedAt ?? data?.meta?.timestamp ?? null}
        />
        <Badge tone="neutral">Market status: Unavailable</Badge>
      </div>

      {error && (
        <ErrorState
          title="Unable to reach IPOVISTA API"
          message={(error as Error).message}
          onRetry={() => void refetch()}
        />
      )}

      {/* B. Four compact KPI statistics */}
      <section aria-label="IPO overview statistics" className={styles.statsGrid}>
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.label} to={item.to} className={styles.statLink}>
              <Card compact>
                <div className={styles.statHeader}>
                  <span style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
                    {item.label}
                  </span>
                  <span className={styles.iconPill} aria-hidden="true">
                    <Icon size={15} strokeWidth={1.9} />
                  </span>
                </div>
                {isLoading ? (
                  <Skeleton height={34} width="45%" />
                ) : (
                  <StatDisplay label="" value={item.value} meta={item.meta} />
                )}
              </Card>
            </Link>
          );
        })}
      </section>

      {overview && overview.developmentFixtureCount > 0 && (
        <Card variant="subtle" compact>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 'var(--text-caption)', color: 'var(--color-text)' }}>
            <ShieldCheck size={16} color="var(--color-highlight)" style={{ flexShrink: 0 }} />
            <span>
              Official counts exclude {overview.developmentFixtureCount} unverified development research fixture
              {overview.developmentFixtureCount > 1 ? 's' : ''}. Fixtures are disabled in production and never contain unofficial GMP.
            </span>
          </div>
        </Card>
      )}

      {/* C. Featured IPO section */}
      <section aria-label="Featured IPO">
        <SectionHeader
          title="Featured IPO"
          subtitle="Selected using IPOVISTA's documented ranking rule (status, verification level, and completeness)."
          action={
            <Link to={ROUTE_PATHS.ipoExplorer} style={{ fontSize: 'var(--text-caption)', color: 'var(--color-accent)', fontWeight: 600 }}>
              Explore all IPOs →
            </Link>
          }
        />
        {isLoading ? (
          <Skeleton height={210} />
        ) : overview?.featuredIpo ? (
          <>
            <IpoCard
              ipo={overview.featuredIpo}
              saved={watchlist.isSaved(overview.featuredIpo.slug)}
              onToggleWatchlist={() => watchlist.toggle(overview.featuredIpo!.slug, overview.featuredIpo!.companyName)}
            />
            <p className={styles.fixtureNote}>
              Ranking rule: {overview.featuredRankingRule}
            </p>
          </>
        ) : (
          <EmptyState
            title="No featured IPO available"
            description="No verified IPO records or development fixtures are loaded right now."
          />
        )}
      </section>

      {/* D. Market Overview + E. Historical Performance Chart */}
      <div className={styles.twoCol}>
        <Card>
          <SectionHeader
            title="IPO Listing Performance"
            subtitle="Verified historical listing-day gains (%)."
            action={
              <div className={styles.rangeTabs} role="group" aria-label="Time range">
                {(['3M', '6M', '1Y', 'ALL'] as RangeKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`${styles.rangeBtn} ${range === key ? styles.rangeBtnActive : ''}`}
                    onClick={() => setRange(key)}
                  >
                    {key}
                  </button>
                ))}
              </div>
            }
          />
          {isLoading ? (
            <Skeleton height={220} />
          ) : performancePoints.length === 0 ? (
            <EmptyState
              icon={<BarChart3 size={24} strokeWidth={1.75} color="var(--color-text-muted)" />}
              title="Verified historical listing data unavailable"
              description="IPOVISTA never draws charts from fictional listing gains. Connect an official historical feed to populate this chart."
            />
          ) : (
            <Suspense fallback={<Skeleton height={240} />}>
              <ListingPerformanceChart data={performancePoints} />
            </Suspense>
          )}
        </Card>

        <Card>
          <SectionHeader
            title="Market Overview"
            subtitle="Current source availability & verified activity."
          />
          <div>
            <div className={styles.marketRow}>
              <span>Official IPO feed</span>
              <Badge tone={officialAvailable ? 'positive' : 'neutral'}>
                {overview?.availability.ipoData ?? 'UNAVAILABLE'}
              </Badge>
            </div>
            <div className={styles.marketRow}>
              <span>Subscription snapshots</span>
              <Badge tone={overview?.availability.subscriptionData === 'AVAILABLE' ? 'highlight' : 'neutral'}>
                {overview?.availability.subscriptionData ?? 'UNAVAILABLE'}
              </Badge>
            </div>
            <div className={styles.marketRow}>
              <span>GMP module (compliance gate)</span>
              <Badge tone="neutral">{overview?.availability.gmpData ?? 'RESTRICTED'}</Badge>
            </div>
            <div className={styles.marketRow}>
              <span>Python analytics engine</span>
              <Badge tone={overview?.availability.analyticsService === 'ONLINE' ? 'positive' : 'highlight'}>
                {overview?.availability.analyticsService ?? 'UNKNOWN'}
              </Badge>
            </div>
            <div className={styles.marketRow}>
              <span>Tracked official open / upcoming</span>
              <span className="tabular-nums" style={{ fontWeight: 600 }}>
                {officialAvailable ? `${overview!.counts.open} / ${overview!.counts.upcoming}` : '—'}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* F. Latest IPO Activity */}
      <Card>
        <SectionHeader
          title="Latest IPO Activity"
          subtitle="Most recently scheduled or updated IPO records."
          action={
            <Link to={ROUTE_PATHS.ipoExplorer} style={{ fontSize: 'var(--text-caption)', color: 'var(--color-accent)', fontWeight: 600 }}>
              Open Explorer →
            </Link>
          }
        />
        {isLoading ? (
          <Skeleton height={120} />
        ) : !overview || overview.recentActivity.length === 0 ? (
          <EmptyState
            title="No recent IPO activity"
            description="Activity rows will populate automatically when official IPO disclosures are ingested."
          />
        ) : (
          <div className={styles.activityList}>
            {overview.recentActivity.map((ipo) => (
              <div key={ipo.id} className={styles.activityRow}>
                <IpoCompanyIdentity ipo={ipo} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <IpoCategoryBadge category={ipo.category} />
                  <IpoStatusBadge status={ipo.status} />
                  <span className="tabular-nums" style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
                    {formatCrore(ipo.issueSize)}
                  </span>
                  <span className="tabular-nums" style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
                    {formatDateShort(ipo.closeDate)}
                  </span>
                  <IpoSubscriptionSummary subscription={ipo.subscriptionSummary} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* G. AI Research entry point */}
      <AiEntryPanel />
    </motion.div>
  );
}
