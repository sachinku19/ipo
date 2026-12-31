import { lazy, Suspense, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  CalendarDays,
  Clock,
  Layers,
  ShieldCheck,
  Star,
  TrendingUp,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchMarketOverview } from '../../../services/ipoService';
import {
  formatCrore,
  formatDateShort,
  formatLotSize,
  formatPriceBand,
} from '../../../lib/format';
import {
  Card,
  EmptyState,
  ErrorState,
  SectionHeader,
  Skeleton,
} from '../../../components/ui';
import {
  IpoCategoryBadge,
  IpoCompanyIdentity,
  IpoCompanyLogo,
  IpoStatusBadge,
  IpoSubscriptionSummary,
} from '../../../components/ipo';
import { AiEntryPanel } from '../components/AiEntryPanel';
import { TopGainersCard } from '../../../components/market/TopGainersCard';
import { MarketIndicesStrip } from '../../../components/market/MarketIndicesStrip';
import styles from './DashboardPage.module.css';

const ListingPerformanceChart = lazy(
  () => import('../components/ListingPerformanceChart')
);

type RangeKey = '3M' | '6M' | '1Y' | 'ALL';

function BuildingArt() {
  return (
    <svg
      viewBox="0 0 260 140"
      className={styles.heroBuildingArt}
      aria-hidden="true"
      fill="none"
    >
      {/* Subtle architectural glass office silhouette */}
      <rect x="64" y="34" width="128" height="106" rx="4" fill="#0B2D26" fillOpacity="0.88" stroke="#34D399" strokeOpacity="0.22" />
      <rect x="192" y="56" width="54" height="84" rx="3" fill="#08241E" fillOpacity="0.82" stroke="#34D399" strokeOpacity="0.16" />
      <rect x="20" y="74" width="44" height="66" rx="3" fill="#08241E" fillOpacity="0.72" stroke="#34D399" strokeOpacity="0.14" />
      {/* Glass window grid */}
      {[0, 1, 2, 3].map((row) =>
        [0, 1, 2, 3, 4].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={78 + col * 21}
            y={50 + row * 20}
            width="14"
            height="12"
            rx="1.5"
            fill="#6EE7B7"
            fillOpacity={0.07 + ((row + col) % 3) * 0.06}
          />
        ))
      )}
      {[0, 1, 2].map((row) =>
        [0, 1].map((col) => (
          <rect
            key={`r-${row}-${col}`}
            x={202 + col * 19}
            y={68 + row * 20}
            width="12"
            height="12"
            rx="1.5"
            fill="#34D399"
            fillOpacity={0.08 + ((row + col) % 2) * 0.07}
          />
        ))
      )}
      {/* Foliage accents */}
      <circle cx="48" cy="134" r="14" fill="#10B981" fillOpacity="0.22" />
      <circle cx="242" cy="134" r="18" fill="#10B981" fillOpacity="0.18" />
    </svg>
  );
}

function KpiWaveAccent() {
  return (
    <svg
      viewBox="0 0 180 60"
      className={styles.kpiWave}
      aria-hidden="true"
      fill="none"
    >
      <path
        d="M0 58 C42 52, 62 28, 102 36 C132 42, 152 14, 180 8 L180 60 L0 60 Z"
        fill="var(--color-positive)"
        fillOpacity="0.14"
      />
    </svg>
  );
}

export function DashboardPage() {
  const [range, setRange] = useState<RangeKey>('6M');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['market-overview'],
    queryFn: ({ signal }) => fetchMarketOverview(signal),
    staleTime: 45_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  const overview = data?.data;
  const officialAvailable = overview?.availability.ipoData === 'AVAILABLE';
  const allPerformancePoints = overview?.listingPerformance ?? [];

  const avgListingGain = useMemo(() => {
    if (allPerformancePoints.length === 0) return null;
    const sum = allPerformancePoints.reduce((s, p) => s + p.listingGainPct, 0);
    return Number((sum / allPerformancePoints.length).toFixed(0));
  }, [allPerformancePoints]);

  const filteredPerformance = useMemo(() => {
    if (range === 'ALL' || allPerformancePoints.length === 0) return allPerformancePoints;
    const months = range === '3M' ? 3 : range === '6M' ? 6 : 12;
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);
    const matches = allPerformancePoints.filter((p) => {
      const t = Date.parse(p.listingDate);
      return Number.isFinite(t) && t >= cutoff.getTime();
    });
    return matches.length > 0 ? matches : allPerformancePoints;
  }, [allPerformancePoints, range]);

  const statItems = [
    {
      label: 'Open IPOs',
      value: officialAvailable ? overview!.counts.open : '—',
      to: `${ROUTE_PATHS.ipoExplorer}?status=OPEN`,
      icon: Layers,
    },
    {
      label: 'Upcoming IPOs',
      value: officialAvailable ? overview!.counts.upcoming : '—',
      to: `${ROUTE_PATHS.ipoExplorer}?status=UPCOMING`,
      icon: Calendar,
    },
    {
      label: 'Recently Listed',
      value: officialAvailable ? overview!.counts.listed : '—',
      to: `${ROUTE_PATHS.ipoExplorer}?status=LISTED`,
      icon: BarChart3,
      badge: avgListingGain !== null ? `${avgListingGain >= 0 ? '↑' : '↓'} ${Math.abs(avgListingGain)}%` : null,
      badgePos: (avgListingGain ?? 0) >= 0,
    },
    {
      label: 'Closing Soon',
      value: officialAvailable ? overview!.counts.closingSoon : '—',
      to: `${ROUTE_PATHS.ipoExplorer}?status=OPEN`,
      icon: Clock,
      wave: true,
    },
  ];

  const feat = overview?.featuredIpo;

  return (
    <motion.div
      className={styles.stack}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      {/* Live Benchmark Indices Strip (Upstox Live / auto-fallback) */}
      <MarketIndicesStrip />

      {error && (
        <ErrorState
          title="Unable to reach IPOVISTA API"
          message={(error as Error).message}
          onRetry={() => void refetch()}
        />
      )}

      {/* Unified Horizontal 4-Column KPI Strip */}
      <section aria-label="IPO overview statistics" className={styles.kpiStripCard}>
        {statItems.map((item, idx) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to}
              className={`${styles.kpiCell} ${idx > 0 ? styles.kpiDivider : ''}`}
            >
              <span className={styles.kpiIconCircle} aria-hidden="true">
                <Icon size={20} strokeWidth={2} />
              </span>
              <div className={styles.kpiMeta}>
                <span className={styles.kpiLabel}>{item.label}</span>
                {isLoading ? (
                  <Skeleton height={28} width={44} />
                ) : (
                  <div className={styles.kpiValueRow}>
                    <span className={styles.kpiValue}>{item.value}</span>
                    {item.badge && (
                      <span
                        className={`${styles.kpiDelta} ${
                          item.badgePos ? styles.kpiDeltaPos : styles.kpiDeltaNeg
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </div>
              {item.wave && <KpiWaveAccent />}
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

      {/* Rich Dark-Emerald Featured IPO Hero Banner */}
      <section aria-label="Featured IPO">
        {isLoading ? (
          <Skeleton height={168} />
        ) : feat ? (
          <div className={styles.heroBanner}>
            <BuildingArt />

            <div className={styles.heroTopRow}>
              <span className={styles.featuredChip}>
                <Star size={12} strokeWidth={2.2} />
                Featured IPO
              </span>
            </div>

            <div className={styles.heroMainRow}>
              <div className={styles.heroIdentity}>
                <div className={styles.heroLogoFrame}>
                  <IpoCompanyLogo
                    companyName={feat.companyName}
                    logoUrl={feat.logoUrl}
                    size={42}
                  />
                </div>
                <div className={styles.heroNameStack}>
                  <h2 className={styles.heroCompany}>{feat.companyName}</h2>
                  <span className={styles.heroSubMeta}>
                    {feat.exchange === 'NSE_BSE' ? 'NSE & BSE' : feat.exchange}
                    {feat.industry ? ` · ${feat.industry}` : ` · ${feat.category}`}
                  </span>
                </div>
              </div>

              <div className={styles.heroStats}>
                <div className={styles.heroStatItem}>
                  <span className={styles.heroStatLabel}>Price Band</span>
                  <span className={styles.heroStatVal}>{formatPriceBand(feat.priceBand)}</span>
                </div>
                <div className={styles.heroStatItem}>
                  <span className={styles.heroStatLabel}>Lot Size</span>
                  <span className={styles.heroStatVal}>{formatLotSize(feat.lotSize)}</span>
                </div>
                <div className={styles.heroStatItem}>
                  <span className={styles.heroStatLabel}>Issue Size</span>
                  <span className={styles.heroStatVal}>{formatCrore(feat.issueSize)}</span>
                </div>
                <div className={styles.heroStatItem}>
                  <span className={styles.heroStatLabel}>Subscription</span>
                  <span className={`${styles.heroStatVal} ${styles.heroStatAccent}`}>
                    {feat.subscriptionSummary?.total !== null &&
                    feat.subscriptionSummary?.total !== undefined
                      ? `${feat.subscriptionSummary.total.toFixed(2)}×`
                      : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.heroFooterStrip}>
              <div className={styles.heroDates}>
                <span className={styles.heroDateItem}>
                  <CalendarDays size={13} aria-hidden="true" />
                  <span>Open:</span>
                  <strong>{formatDateShort(feat.openDate)}</strong>
                </span>
                <span className={styles.heroDateItem}>
                  <Calendar size={13} aria-hidden="true" />
                  <span>Close:</span>
                  <strong>{formatDateShort(feat.closeDate)}</strong>
                </span>
                <span className={styles.heroDateItem}>
                  <Layers size={13} aria-hidden="true" />
                  <span>Allotment:</span>
                  <strong>{feat.allotmentDate ? formatDateShort(feat.allotmentDate) : 'TBA'}</strong>
                </span>
                <span className={styles.heroDateItem}>
                  <TrendingUp size={13} aria-hidden="true" />
                  <span>Listing:</span>
                  <strong>{formatDateShort(feat.listingDate)}</strong>
                </span>
              </div>

              <Link to={`/ipos/${feat.slug}`} className={styles.heroCtaBtn}>
                <span>View Details</span>
                <ArrowRight size={14} strokeWidth={2.2} />
              </Link>
            </div>
          </div>
        ) : (
          <EmptyState
            title="No featured IPO available"
            description="No verified IPO records are loaded right now."
          />
        )}
      </section>

      {/* 2-Column Analytics Split: Listing Performance + Live Top Gainers */}
      <div className={styles.twoCol}>
        <Card>
          <div className={styles.chartCardHead}>
            <div className={styles.chartHeadLeft}>
              <span className={styles.chartHeadIcon} aria-hidden="true">
                <BarChart3 size={18} strokeWidth={2.1} />
              </span>
              <div>
                <h2 className={styles.chartTitle}>IPO Listing Performance</h2>
                <p className={styles.chartSubtitle}>Verified historical listing-day gains (%)</p>
              </div>
            </div>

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
          </div>

          {isLoading ? (
            <Skeleton height={215} />
          ) : filteredPerformance.length === 0 ? (
            <EmptyState
              icon={<BarChart3 size={24} strokeWidth={1.75} color="var(--color-text-muted)" />}
              title="Verified historical listing data unavailable"
              description="Charts render strictly from verified listing disclosures."
            />
          ) : (
            <Suspense fallback={<Skeleton height={215} />}>
              <ListingPerformanceChart data={filteredPerformance} />
            </Suspense>
          )}
        </Card>

        <TopGainersCard maxRows={4} />
      </div>

      {/* Latest IPO Activity */}
      <Card>
        <SectionHeader
          title="Latest IPO Activity"
          action={
            <Link
              to={ROUTE_PATHS.ipoExplorer}
              style={{ fontSize: 'var(--text-caption)', color: 'var(--color-accent)', fontWeight: 600 }}
            >
              Open Explorer →
            </Link>
          }
        />
        {isLoading ? (
          <Skeleton height={120} />
        ) : !overview || overview.recentActivity.length === 0 ? (
          <EmptyState
            title="No recent IPO activity"
            description="Activity rows populate automatically when disclosures are ingested."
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

      {/* AI Research Entry Panel */}
      <AiEntryPanel />
    </motion.div>
  );
}
