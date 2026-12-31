import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchSubscriptionList } from '../../services/stage4Service';
import { formatTimestamp } from '../../lib/format';
import { Badge, Card, ErrorState, PageHeader, SearchInput, Skeleton, StatDisplay } from '../../components/ui';
import {
  MarketDataDisclaimer,
  SubscriptionCategoryChart,
  SubscriptionTable,
} from '../../components/market/MarketBlocks';

export function SubscriptionDashboardPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | 'MAINBOARD' | 'SME'>('ALL');
  const [status, setStatus] = useState<'OPEN' | 'CLOSED' | 'LISTED' | 'ALL'>('OPEN');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['subscription-list', search, category, status],
    queryFn: ({ signal }) => fetchSubscriptionList({ search: search || undefined, category, status, limit: 50 }, signal),
    staleTime: 45_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  const rows = data?.data ?? [];
  const topRow = rows[0];
  const latestTs = rows.length > 0 ? rows.reduce((max, r) => (r.recordedAt > max ? r.recordedAt : max), rows[0].recordedAt) : null;
  const liveCount = rows.filter((r) => r.sourceName.toLowerCase().includes('live')).length;

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="Subscription Analytics"
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'Subscription Analytics' }]}
        actions={
          liveCount > 0 ? <Badge tone="positive">● LIVE</Badge> : undefined
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 10 }}>
        <Card compact>
          <StatDisplay label="Tracked" value={rows.length} meta={status === 'ALL' ? 'All statuses' : status} />
        </Card>
        <Card compact>
          <StatDisplay
            label="Highest Total"
            value={topRow?.total !== null && topRow?.total !== undefined ? `${topRow.total.toFixed(2)}×` : '—'}
            meta={topRow?.companyName.split(' ').slice(0, 2).join(' ')}
            tone="positive"
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Live Updated"
            value={liveCount}
            meta={latestTs ? formatTimestamp(latestTs) : '—'}
          />
        </Card>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <div style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
          {(['OPEN', 'CLOSED', 'LISTED', 'ALL'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatus(st)}
              style={{
                border: `1px solid ${status === st ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                borderRadius: 'var(--radius-full)',
                padding: '5px 12px',
                fontSize: 12,
                fontWeight: status === st ? 600 : 500,
                background: status === st ? 'var(--color-accent-light)' : 'var(--color-surface)',
                color: status === st ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                cursor: 'pointer',
              }}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 'min(100%, 200px)', maxWidth: 320 }}>
          <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search IPO…" />
        </div>
        <div style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 'var(--radius-md)', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          {(['ALL', 'MAINBOARD', 'SME'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              style={{
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                padding: '5px 10px',
                fontSize: 12,
                fontWeight: category === cat ? 600 : 500,
                background: category === cat ? 'var(--color-accent-light)' : 'transparent',
                color: category === cat ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                cursor: 'pointer',
              }}
            >
              {cat === 'ALL' ? 'All' : cat === 'MAINBOARD' ? 'Mainboard' : 'SME'}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={280} />
      ) : (
        <>
          <SubscriptionCategoryChart rows={rows.slice(0, 8)} />
          <SubscriptionTable rows={rows} />
          <MarketDataDisclaimer
            title="Live Public Feed Notice"
            body="Subscription multiples reflect reported bid volume relative to offered shares from free public disclosures. They do not guarantee allotment probability or listing gains."
          />
        </>
      )}
    </motion.div>
  );
}
