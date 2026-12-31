import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  Home,
  Hourglass,
  Layers,
  LayoutGrid,
  Radio,
  RefreshCw,
  Search,
  TrendingUp,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList, fetchMarketOverview } from '../../services/ipoService';
import { useLocalWatchlist } from '../../hooks/useLocalWatchlist';
import { formatCrore, formatDateShort, formatPriceBand } from '../../lib/format';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Input, Skeleton } from '../../components/ui';
import { LiveStockChartCard } from '../../components/market/LiveStockChartCard';
import { MultiChartPanel } from '../../components/market/MultiChartPanel';
import styles from './MarketPulsePage.module.css';

const QUICK_SYMBOLS = ['KITEX', 'ANJALILAB', 'LALBABA', 'ATOMBERG'];

export function MarketPulsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [quoteInput, setQuoteInput] = useState('KITEX');
  const [activeSymbol, setActiveSymbol] = useState('KITEX');
  const mode: 'single' | 'multi' = searchParams.get('tab') === 'multi' ? 'multi' : 'single';
  const watchlist = useLocalWatchlist();

  const setMode = (next: 'single' | 'multi') => {
    const params = new URLSearchParams(searchParams);
    if (next === 'multi') params.set('tab', 'multi');
    else params.delete('tab');
    setSearchParams(params, { replace: true });
  };

  const overviewQuery = useQuery({
    queryKey: ['market-overview'],
    queryFn: () => fetchMarketOverview(),
  });
  const listQuery = useQuery({
    queryKey: ['market-pulse-ipos'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }),
  });

  const handleQuoteSearch = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = quoteInput.trim();
    if (cleaned) setActiveSymbol(cleaned);
  };

  const ov = overviewQuery.data?.data;
  const ipos = listQuery.data?.data ?? [];

  const matchedIpo = useMemo(() => {
    const key = activeSymbol.trim().toUpperCase();
    return (
      ipos.find(
        (i) =>
          (i.symbol && i.symbol.toUpperCase() === key) ||
          i.companyName.toUpperCase().includes(key)
      ) ?? null
    );
  }, [ipos, activeSymbol]);

  if (overviewQuery.isError) {
    return (
      <ErrorState
        message={(overviewQuery.error as Error).message}
        onRetry={() => {
          void overviewQuery.refetch();
          void listQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className={styles.stack}>
      {/* Compact Breadcrumb + Lookup Bar */}
      <div className={styles.topBar}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link to={ROUTE_PATHS.overview}>
            <Home size={13} aria-hidden="true" />
          </Link>
          <ChevronRight size={12} aria-hidden="true" />
          <span>Market Pulse</span>
          <ChevronRight size={12} aria-hidden="true" />
          <span className={styles.breadcrumbCurrent}>
            {mode === 'multi' ? 'Multi-Chart' : activeSymbol.toUpperCase()}
          </span>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div className={styles.modeTabs} role="tablist" aria-label="Chart view mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => setMode('single')}
              className={`${styles.modeTab} ${mode === 'single' ? styles.modeTabActive : ''}`}
            >
              <Activity size={13} aria-hidden="true" /> Chart
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'multi'}
              onClick={() => setMode('multi')}
              className={`${styles.modeTab} ${mode === 'multi' ? styles.modeTabActive : ''}`}
            >
              <LayoutGrid size={13} aria-hidden="true" />
              <span>Multi-Chart</span>
              <span className={styles.newBadge}>New</span>
            </button>
          </div>

          <Button
            variant="secondary"
            size="sm"
            loading={overviewQuery.isFetching || listQuery.isFetching}
            leftIcon={<RefreshCw size={13} />}
            onClick={() => {
              void overviewQuery.refetch();
              void listQuery.refetch();
            }}
          >
            {overviewQuery.isFetching || listQuery.isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </div>

      {mode === 'multi' ? (
        <MultiChartPanel
          ipoOptions={ipos}
          onSelectSingleSymbol={(sym) => {
            setQuoteInput(sym);
            setActiveSymbol(sym);
            setMode('single');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : (
        <>
          {/* Live NSE/BSE Quote Lookup */}
          <form onSubmit={handleQuoteSearch} className={styles.lookupRow}>
            <div className={styles.lookupInput}>
              <Input
                aria-label="Stock symbol or company name"
                value={quoteInput}
                onChange={(e) => setQuoteInput(e.target.value)}
                placeholder="Enter NSE/BSE symbol (e.g. KITEX, ANJALILAB, TCS)"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" leftIcon={<Search size={13} />}>
              Load Chart
            </Button>
            <div className={styles.quickRow}>
              {QUICK_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    setQuoteInput(sym);
                    setActiveSymbol(sym);
                  }}
                  className={`${styles.quickPill} ${activeSymbol.toUpperCase() === sym ? styles.quickPillActive : ''}`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </form>

          <LiveStockChartCard
            symbol={activeSymbol}
            companyName={matchedIpo?.companyName ?? activeSymbol.toUpperCase()}
            exchangeHint={matchedIpo?.exchange}
            issuePrice={matchedIpo?.priceBand?.high ?? null}
            logoUrl={matchedIpo?.logoUrl}
            industry={matchedIpo?.industry}
            saved={matchedIpo ? watchlist.isSaved(matchedIpo.slug) : false}
            onToggleWatchlist={
              matchedIpo ? () => watchlist.toggle(matchedIpo.slug, matchedIpo.companyName) : undefined
            }
            sharePath={matchedIpo ? `/ipos/${matchedIpo.slug}` : ROUTE_PATHS.marketPulse}
          />
        </>
      )}

      {overviewQuery.isLoading || !ov ? (
        <Skeleton height={86} />
      ) : (
        <>
          {/* 6 Icon-Left KPI Tiles */}
          <div className={styles.kpiGrid}>
            <div className={`${styles.kpiTile} ${styles.kpiTintPositive}`}>
              <span className={styles.kpiIcon} aria-hidden="true">
                <TrendingUp size={20} color="var(--color-positive)" strokeWidth={2} />
              </span>
              <div className={styles.kpiText}>
                <span className={styles.kpiLabel}>Open IPOs</span>
                <span className={styles.kpiValue}>{ov.counts.open}</span>
              </div>
            </div>

            <div className={`${styles.kpiTile} ${styles.kpiTintHighlight}`}>
              <span className={styles.kpiIcon} aria-hidden="true">
                <Hourglass size={20} color="var(--color-highlight)" strokeWidth={2} />
              </span>
              <div className={styles.kpiText}>
                <span className={styles.kpiLabel}>Upcoming</span>
                <span className={styles.kpiValue}>{ov.counts.upcoming}</span>
              </div>
            </div>

            <div className={`${styles.kpiTile} ${styles.kpiTintAccent}`}>
              <span className={styles.kpiIcon} aria-hidden="true">
                <CalendarClock size={20} color="var(--color-accent)" strokeWidth={2} />
              </span>
              <div className={styles.kpiText}>
                <span className={styles.kpiLabel}>Closing Soon</span>
                <span className={styles.kpiValue}>{ov.counts.closingSoon}</span>
              </div>
            </div>

            <div className={`${styles.kpiTile} ${styles.kpiTintMuted}`}>
              <span className={styles.kpiIcon} aria-hidden="true">
                <Layers size={20} color="var(--color-text-secondary)" strokeWidth={2} />
              </span>
              <div className={styles.kpiText}>
                <span className={styles.kpiLabel}>Closed / Allotted</span>
                <span className={styles.kpiValue}>{ov.counts.closed}</span>
              </div>
            </div>

            <div className={`${styles.kpiTile} ${styles.kpiTintMuted}`}>
              <span className={styles.kpiIcon} aria-hidden="true">
                <CheckSquare size={20} color="var(--color-accent)" strokeWidth={2} />
              </span>
              <div className={styles.kpiText}>
                <span className={styles.kpiLabel}>Recently Listed</span>
                <span className={styles.kpiValue}>{ov.counts.listed}</span>
              </div>
            </div>

            <div className={`${styles.kpiTile} ${ov.availability.analyticsService === 'ONLINE' ? styles.kpiTintPositive : styles.kpiTintMuted}`}>
              <span className={styles.kpiIcon} aria-hidden="true">
                <BarChart3
                  size={20}
                  color={ov.availability.analyticsService === 'ONLINE' ? 'var(--color-positive)' : 'var(--color-negative)'}
                  strokeWidth={2}
                />
              </span>
              <div className={styles.kpiText}>
                <span className={styles.kpiLabel}>Analytics Engine</span>
                <span className={`${styles.kpiValue} ${ov.availability.analyticsService === 'ONLINE' ? styles.kpiValueOnline : styles.kpiValueOffline}`}>
                  {ov.availability.analyticsService}
                </span>
              </div>
            </div>
          </div>

          <Card compact>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Radio size={15} color="var(--color-accent)" />
                <strong style={{ fontSize: 13 }}>Source Status</strong>
                <Badge tone={ov.availability.ipoData === 'AVAILABLE' ? 'positive' : 'highlight'}>
                  IPO Feed: {ov.availability.ipoData}
                </Badge>
                <Badge tone={ov.availability.subscriptionData === 'AVAILABLE' ? 'positive' : 'neutral'}>
                  Subscription: {ov.availability.subscriptionData}
                </Badge>
                <Badge tone={ov.availability.gmpData === 'RESTRICTED' ? 'highlight' : 'neutral'}>
                  GMP: {ov.availability.gmpData}
                </Badge>
              </div>
              <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
                {ov.lastSyncedAt ? `Last updated: ${formatDateShort(ov.lastSyncedAt)}` : 'No verified records synced yet'}
              </span>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
              {ov.sourceNote}
            </p>
          </Card>
        </>
      )}

      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 14.5, fontFamily: 'var(--font-display)' }}>Active &amp; Recent IPO Pipeline</strong>
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to={ROUTE_PATHS.ipoCalendar}>
              <Button variant="secondary" size="sm" leftIcon={<CalendarDays size={13} />}>Calendar</Button>
            </Link>
            <Link to={ROUTE_PATHS.ipoExplorer}>
              <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>Explorer</Button>
            </Link>
          </div>
        </div>

        {listQuery.isLoading ? (
          <Skeleton height={220} />
        ) : ipos.length === 0 ? (
          <EmptyState
            title="No verified IPO records loaded yet"
            description="Publish an IPO via Admin PDF → IPO Studio or sync a verified provider to populate Market Pulse."
          />
        ) : (
          <DataTable
            rows={ipos}
            getRowKey={(r) => r.slug}
            columns={[
              {
                key: 'company',
                header: 'Company',
                render: (r) => (
                  <Link to={`/ipos/${r.slug}`} style={{ fontWeight: 600, color: 'var(--color-text)' }}>
                    {r.companyName}
                  </Link>
                ),
              },
              { key: 'cat', header: 'Segment', render: (r) => <Badge tone="neutral">{r.category}</Badge> },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Badge tone={r.status === 'OPEN' || r.status === 'LISTED' ? 'positive' : 'highlight'}>
                    {r.status}
                  </Badge>
                ),
              },
              { key: 'band', header: 'Price Band', render: (r) => formatPriceBand(r.priceBand) },
              { key: 'size', header: 'Issue Size', render: (r) => formatCrore(r.issueSize) },
              {
                key: 'sub',
                header: 'Subscription',
                render: (r) =>
                  r.subscriptionSummary?.total !== null && r.subscriptionSummary?.total !== undefined
                    ? `${r.subscriptionSummary.total.toFixed(2)}×`
                    : '—',
              },
              { key: 'open', header: 'Open → Close', render: (r) => `${formatDateShort(r.openDate)} – ${formatDateShort(r.closeDate)}` },
              { key: 'list', header: 'Listing', render: (r) => formatDateShort(r.listingDate) },
            ]}
          />
        )}
      </Card>
    </div>
  );
}
