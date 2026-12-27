import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { COMPLIANCE_COPY, ROUTE_PATHS } from '@ipovista/config';
import { fetchGmpDetail } from '../../services/stage4Service';
import { ErrorState, PageHeader, Skeleton } from '../../components/ui';
import { GmpHistoryTable, GmpTrendChart, MarketDataDisclaimer } from '../../components/market/MarketBlocks';

export function GmpDetailPage() {
  const { slug = '' } = useParams();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gmp-detail', slug],
    queryFn: ({ signal }) => fetchGmpDetail(slug, signal),
    enabled: Boolean(slug),
  });

  if (error) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;
  if (isLoading || !data) return <Skeleton height={280} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <Link to={ROUTE_PATHS.gmp} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-text-secondary)' }}>
        <ArrowLeft size={13} /> Back to GMP Intelligence
      </Link>
      <PageHeader
        title={`GMP History — ${slug}`}
        description="Timestamped unofficial observations and source history without artificial interpolation."
        breadcrumb={[
          { label: 'GMP Intelligence', to: ROUTE_PATHS.gmp },
          { label: slug },
        ]}
      />
      <MarketDataDisclaimer title="Unofficial Observation" body={COMPLIANCE_COPY.gmpNotice} />
      <GmpTrendChart history={data.data.history} />
      <GmpHistoryTable rows={data.data.history} />
    </div>
  );
}
