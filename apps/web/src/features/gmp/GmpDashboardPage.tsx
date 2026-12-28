import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ShieldAlert } from 'lucide-react';
import { COMPLIANCE_COPY, ROUTE_PATHS } from '@ipovista/config';
import { fetchGmpList } from '../../services/stage4Service';
import { Card, EmptyState, ErrorState, PageHeader, SearchInput, Skeleton } from '../../components/ui';
import { GmpOverviewCard, MarketDataDisclaimer } from '../../components/market/MarketBlocks';

export function GmpDashboardPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | 'MAINBOARD' | 'SME'>('ALL');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gmp-list', search, category],
    queryFn: ({ signal }) => fetchGmpList({ search: search || undefined, category }, signal),
  });

  const resp = data?.data;

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="GMP Intelligence"
        description="Unofficial grey market observations kept strictly separate from official exchange filings."
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'GMP Intelligence' }]}
      />

      <MarketDataDisclaimer title="Unofficial Observation" body={COMPLIANCE_COPY.gmpNotice} />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 'min(100%, 220px)', maxWidth: 360 }}>
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search IPO company..."
          />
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
        <Skeleton height={220} />
      ) : !resp?.enabled ? (
        <Card>
          <EmptyState
            icon={<ShieldAlert size={24} color="var(--color-highlight)" />}
            title="GMP module restricted by compliance configuration"
            description="Set GMP_MODULE_ENABLED=true only after legal review and licensed source integration. No unofficial observations are displayed or fabricated."
          />
        </Card>
      ) : resp.items.length === 0 ? (
        <EmptyState
          title="No GMP observations available"
          description={data?.meta?.notice ?? 'No authorized GMP provider is currently active.'}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 14 }}>
          {resp.items.map((item) => <GmpOverviewCard key={item.id} item={item} />)}
        </div>
      )}
    </motion.div>
  );
}
