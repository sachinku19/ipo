import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { COMPLIANCE_COPY, ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { fetchGmpConsensusDetail, fetchGmpDetail } from '../../services/stage4Service';
import { ErrorState, PageHeader, Skeleton } from '../../components/ui';
import { GmpHistoryTable, GmpTrendChart, MarketDataDisclaimer } from '../../components/market/MarketBlocks';
import { ConsensusBreakdownCard } from './GmpDashboardPage';

export function GmpDetailPage() {
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const detailQuery = useQuery({
    queryKey: ['gmp-detail', slug],
    queryFn: ({ signal }) => fetchGmpDetail(slug, signal),
    enabled: Boolean(slug),
  });

  const consensusQuery = useQuery({
    queryKey: ['gmp-consensus-detail', slug],
    queryFn: ({ signal }) => fetchGmpConsensusDetail(slug, signal),
    enabled: Boolean(slug),
  });

  if (detailQuery.error) {
    return <ErrorState message={(detailQuery.error as Error).message} onRetry={() => void detailQuery.refetch()} />;
  }
  if (detailQuery.isLoading || !detailQuery.data) return <Skeleton height={280} />;

  const consensus = consensusQuery.data?.data?.consensus ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <Link to={ROUTE_PATHS.gmp} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-text-secondary)' }}>
        <ArrowLeft size={13} /> Back to GMP Consensus
      </Link>
      <PageHeader
        title={`GMP Consensus & History — ${slug}`}
        description="Timestamped source observations aggregated with outlier filtering and recency decay weighting."
        breadcrumb={[
          { label: 'GMP Consensus', to: ROUTE_PATHS.gmp },
          { label: slug },
        ]}
      />
      <MarketDataDisclaimer title="Unofficial Observation" body={COMPLIANCE_COPY.gmpNotice} />
      {consensus && (
        <ConsensusBreakdownCard
          item={consensus}
          isAdmin={isAdmin}
          onDeleted={() => {
            void consensusQuery.refetch();
            void detailQuery.refetch();
          }}
        />
      )}
      <GmpTrendChart history={detailQuery.data.data.history} />
      <GmpHistoryTable rows={detailQuery.data.data.history} />
    </div>
  );
}
