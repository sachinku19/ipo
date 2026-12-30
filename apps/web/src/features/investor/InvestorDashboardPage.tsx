import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import {
  getApplications,
  getNotifications,
  getPortfolioPerformance,
  getWatchlist,
} from '../../services/investorService';
import { formatInr } from '../../lib/format';
import { Button, Card, PageHeader, SectionHeader, Skeleton, StatDisplay } from '../../components/ui';

export function InvestorDashboardPage() {
  const wlQuery = useQuery({ queryKey: ['watchlist'], queryFn: getWatchlist });
  const appQuery = useQuery({ queryKey: ['applications'], queryFn: getApplications });
  const pfQuery = useQuery({
    queryKey: ['portfolio-perf'],
    queryFn: getPortfolioPerformance,
    staleTime: 25_000,
  });
  const ntQuery = useQuery({ queryKey: ['notifications'], queryFn: getNotifications });

  const watchlist = wlQuery.data?.data ?? [];
  const apps = appQuery.data?.data ?? [];
  const perf = pfQuery.data?.data;
  const notifs = ntQuery.data?.data ?? [];

  const activeApps = apps.filter((a) => !['CANCELLED', 'LISTED', 'REFUNDED'].includes(a.status));
  const allotted = apps.filter((a) => a.status === 'ALLOTTED' || a.status === 'PARTIALLY_ALLOTTED').length;
  const notAllotted = apps.filter((a) => a.status === 'NOT_ALLOTTED').length;
  const totalAppAmt = apps.reduce((s, a) => s + a.totalAmount, 0);

  const returnPct =
    perf && perf.totalInvestmentValue > 0 && perf.totalUnrealizedPnl !== null
      ? (perf.totalUnrealizedPnl / perf.totalInvestmentValue) * 100
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="My IPO"
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'My IPO' }]}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: 10 }}>
        <Card compact><StatDisplay label="Watchlist" value={wlQuery.isLoading ? null : watchlist.length} /></Card>
        <Card compact><StatDisplay label="Active Apps" value={appQuery.isLoading ? null : activeApps.length} meta={`${allotted} allotted · ${notAllotted} missed`} /></Card>
        <Card compact><StatDisplay label="Applied Amt" value={formatInr(totalAppAmt)} /></Card>
        <Card compact>
          <StatDisplay
            label="Portfolio Value"
            value={
              perf?.totalCurrentValue !== null && perf?.totalCurrentValue !== undefined
                ? formatInr(perf.totalCurrentValue)
                : formatInr(perf?.totalInvestmentValue ?? 0)
            }
            meta={perf?.entriesWithLivePrice ? `${perf.entriesWithLivePrice} live-priced` : `${perf?.totalAllottedShares ?? 0} shares`}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Unrealized P/L"
            value={
              perf?.totalUnrealizedPnl !== null && perf?.totalUnrealizedPnl !== undefined
                ? `${perf.totalUnrealizedPnl >= 0 ? '+' : ''}${formatInr(perf.totalUnrealizedPnl)}`
                : '—'
            }
            meta={returnPct !== null ? `${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%` : 'Add holdings'}
            tone={
              perf?.totalUnrealizedPnl !== null && perf?.totalUnrealizedPnl !== undefined
                ? perf.totalUnrealizedPnl >= 0
                  ? 'positive'
                  : 'negative'
                : 'default'
            }
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Realized P/L"
            value={formatInr(perf?.totalRealizedPnl ?? 0)}
            tone={(perf?.totalRealizedPnl ?? 0) > 0 ? 'positive' : (perf?.totalRealizedPnl ?? 0) < 0 ? 'negative' : 'default'}
          />
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', gap: 10 }}>
        <Card compact>
          <SectionHeader title="Portfolio" subtitle={`${perf?.totalAllottedShares ?? 0} allotted shares`} />
          <Link to={ROUTE_PATHS.myPortfolio}><Button variant="primary" size="sm" rightIcon={<ArrowRight size={13} />}>Open Portfolio</Button></Link>
        </Card>
        <Card compact>
          <SectionHeader title="Applications" subtitle={`${apps.length} tracked`} />
          <Link to={ROUTE_PATHS.myApplications}><Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>Track Apps</Button></Link>
        </Card>
        <Card compact>
          <SectionHeader title="Watchlist" subtitle={`${watchlist.length} saved`} />
          <Link to={ROUTE_PATHS.watchlist}><Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>Manage</Button></Link>
        </Card>
        <Card compact>
          <SectionHeader title="Allotment" subtitle="Registrar links & results" />
          <Link to={ROUTE_PATHS.allotmentCentre}><Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>Check</Button></Link>
        </Card>
      </div>

      <Card compact>
        <SectionHeader
          title="Recent Alerts"
          subtitle={`${notifs.filter((n) => !n.isRead).length} unread`}
          action={
            <Link to={ROUTE_PATHS.notifications} style={{ fontSize: 12, color: 'var(--color-accent)', fontWeight: 600 }}>
              View all →
            </Link>
          }
        />
        {ntQuery.isLoading ? (
          <Skeleton height={80} />
        ) : notifs.length === 0 ? (
          <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>No alerts yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {notifs.slice(0, 4).map((n, idx) => (
              <div
                key={n.id}
                style={{
                  padding: '10px 2px',
                  fontSize: 13,
                  borderBottom: idx < Math.min(notifs.length, 4) - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <strong>{n.title}</strong> — <span style={{ color: 'var(--color-text-secondary)' }}>{n.message}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
