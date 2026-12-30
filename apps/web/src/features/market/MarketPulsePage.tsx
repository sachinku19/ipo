import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, Radio, RefreshCw, Search } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList, fetchMarketOverview } from '../../services/ipoService';
import { formatCrore, formatDateShort, formatPriceBand } from '../../lib/format';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, Input, PageHeader, Skeleton, StatDisplay } from '../../components/ui';
import { LiveStockChartCard } from '../../components/market/LiveStockChartCard';

const QUICK_SYMBOLS = ['ANJALILAB', 'KITEX', 'LALBABA', 'ATOMBERG'];

export function MarketPulsePage() {
  const [quoteInput, setQuoteInput] = useState('KITEX');
  const [activeSymbol, setActiveSymbol] = useState('KITEX');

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Market Pulse"
        actions={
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
        }
      />

      {/* Live NSE/BSE Quote Lookup */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <form
          onSubmit={handleQuoteSearch}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
        >
          <div style={{ flex: 1, minWidth: 'min(100%, 220px)', maxWidth: 360 }}>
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {QUICK_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  setQuoteInput(sym);
                  setActiveSymbol(sym);
                }}
                style={{
                  border: `1px solid ${activeSymbol.toUpperCase() === sym ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                  background: activeSymbol.toUpperCase() === sym ? 'var(--color-accent-light)' : 'var(--color-surface)',
                  color: activeSymbol.toUpperCase() === sym ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                  borderRadius: 'var(--radius-full)',
                  padding: '5px 10px',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {sym}
              </button>
            ))}
          </div>
        </form>

        <LiveStockChartCard
          symbol={activeSymbol}
          companyName={activeSymbol.toUpperCase()}
        />
      </div>

      {overviewQuery.isLoading || !ov ? (
        <Skeleton height={110} />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: 10 }}>
            <Card compact>
              <StatDisplay label="Open IPOs" value={ov.counts.open} tone={ov.counts.open > 0 ? 'positive' : 'default'} />
            </Card>
            <Card compact>
              <StatDisplay label="Upcoming" value={ov.counts.upcoming} />
            </Card>
            <Card compact>
              <StatDisplay label="Closing Soon" value={ov.counts.closingSoon} tone={ov.counts.closingSoon > 0 ? 'positive' : 'default'} />
            </Card>
            <Card compact>
              <StatDisplay label="Closed / Allotted" value={ov.counts.closed} />
            </Card>
            <Card compact>
              <StatDisplay label="Recently Listed" value={ov.counts.listed} />
            </Card>
            <Card compact>
              <StatDisplay
                label="Analytics Engine"
                value={ov.availability.analyticsService}
                tone={ov.availability.analyticsService === 'ONLINE' ? 'positive' : 'negative'}
              />
            </Card>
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
