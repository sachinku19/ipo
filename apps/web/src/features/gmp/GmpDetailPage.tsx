import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { COMPLIANCE_COPY, ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { SeoHead } from '../../components/seo/SeoHead';
import { fetchGmpAccessStatus, fetchGmpConsensusDetail, fetchGmpDetail } from '../../services/stage4Service';
import { ErrorState, PageHeader, Skeleton } from '../../components/ui';
import { GmpHistoryTable, GmpTrendChart, MarketDataDisclaimer } from '../../components/market/MarketBlocks';
import { ConsensusBreakdownCard } from './GmpDashboardPage';
import { GmpLockGate } from './GmpLockGate';

export function GmpDetailPage() {
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const accessQuery = useQuery({
    queryKey: ['gmp-access-status'],
    queryFn: ({ signal }) => fetchGmpAccessStatus(signal),
    staleTime: 0,
  });

  const access = accessQuery.data?.data;
  const isUnlocked = Boolean(access && (!access.protected || access.unlocked));

  const detailQuery = useQuery({
    queryKey: ['gmp-detail', slug],
    queryFn: ({ signal }) => fetchGmpDetail(slug, signal),
    enabled: Boolean(slug) && isUnlocked && Boolean(access?.enabled),
  });

  const consensusQuery = useQuery({
    queryKey: ['gmp-consensus-detail', slug],
    queryFn: ({ signal }) => fetchGmpConsensusDetail(slug, signal),
    enabled: Boolean(slug) && isUnlocked && Boolean(access?.enabled),
  });

  if (accessQuery.isLoading) return <Skeleton height={240} />;
  if (access?.enabled && access.protected && !access.unlocked) {
    return <GmpLockGate onUnlocked={() => void accessQuery.refetch()} />;
  }

  if (detailQuery.error) {
    return <ErrorState message={(detailQuery.error as Error).message} onRetry={() => void detailQuery.refetch()} />;
  }
  if (detailQuery.isLoading || !detailQuery.data) return <Skeleton height={280} />;

  const consensus = consensusQuery.data?.data?.consensus ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <SeoHead title={`GMP — ${slug}`} description="Protected section." canonicalPath={`/gmp/${slug}`} noindex />
      <Link to={ROUTE_PATHS.gmp} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-text-secondary)' }}>
        <ArrowLeft size={13} /> Back to GMP Tracker
      </Link>
      <PageHeader
        title={`GMP History — ${slug}`}
        breadcrumb={[
          { label: 'GMP Tracker', to: ROUTE_PATHS.gmp },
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
