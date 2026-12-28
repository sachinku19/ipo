import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchSubscriptionList } from '../../services/stage4Service';
import { Card, ErrorState, PageHeader, SearchInput, Skeleton } from '../../components/ui';
import {
  DemandMomentumCard,
  MarketDataDisclaimer,
  SubscriptionCategoryChart,
  SubscriptionTable,
} from '../../components/market/MarketBlocks';

export function SubscriptionDashboardPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | 'MAINBOARD' | 'SME'>('ALL');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['subscription-list', search, category],
    queryFn: ({ signal }) => fetchSubscriptionList({ search: search || undefined, category }, signal),
  });

  const rows = data?.data ?? [];

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="Subscription Analytics"
        description="Category-wise IPO demand across QIB, NII, Retail, Employee, and Shareholder pools."
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'Subscription Analytics' }]}
      />

      <MarketDataDisclaimer
        title="Reported Demand Notice"
        body="Subscription multiples reflect reported bid volume relative to offered shares. They do not guarantee allotment probability or listing gains."
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 'min(100%, 220px)', maxWidth: 360 }}>
          <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search IPO..." />
        </div>
        <div style={{ display: 'inline-flex', gap: 4, padding: 3, borderRadius: 8, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          {(['ALL', 'MAINBOARD', 'SME'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              style={{
                border: 'none',
                borderRadius: 6,
                padding: '6px 12px',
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
          <DemandMomentumCard
            absoluteChange={rows[0]?.absoluteChange ?? null}
            relativeChangePct={rows[0]?.relativeChangePct ?? null}
          />
          <SubscriptionCategoryChart rows={rows} />
          <SubscriptionTable rows={rows} />
          <Card compact>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 14, fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
              <div><strong>QIB (Qualified Institutional Buyers):</strong> Mutual funds, banks, insurers, and FPIs bidding in the institutional pool.</div>
              <div><strong>NII / HNI:</strong> Non-institutional investors bidding above ₹2 lakh (sHNI &amp; bHNI segments).</div>
              <div><strong>Retail (RII):</strong> Individual investors bidding up to ₹2 lakh per application.</div>
            </div>
          </Card>
        </>
      )}
    </motion.div>
  );
}
