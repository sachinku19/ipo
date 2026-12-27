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
import { Button, Card, PageHeader, SectionHeader, StatDisplay } from '../../components/ui';

export function InvestorDashboardPage() {
  const wlQuery = useQuery({ queryKey: ['watchlist'], queryFn: getWatchlist });
  const appQuery = useQuery({ queryKey: ['applications'], queryFn: getApplications });
  const pfQuery = useQuery({ queryKey: ['portfolio-perf'], queryFn: getPortfolioPerformance });
  const ntQuery = useQuery({ queryKey: ['notifications'], queryFn: getNotifications });

  const watchlist = wlQuery.data?.data ?? [];
  const apps = appQuery.data?.data ?? [];
  const perf = pfQuery.data?.data;
  const notifs = ntQuery.data?.data ?? [];

  const activeApps = apps.filter((a) => !['CANCELLED', 'LISTED', 'REFUNDED'].includes(a.status));
  const allotted = apps.filter((a) => a.status === 'ALLOTTED' || a.status === 'PARTIALLY_ALLOTTED').length;
  const notAllotted = apps.filter((a) => a.status === 'NOT_ALLOTTED').length;
  const totalAppAmt = apps.reduce((s, a) => s + a.totalAmount, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="My IPO Dashboard"
        description="Your personal workspace — derived strictly from your saved watchlist, applications, and portfolio records."
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'My IPO' }]}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 14 }}>
        <Card compact><StatDisplay label="Watchlist IPOs" value={watchlist.length} /></Card>
        <Card compact><StatDisplay label="Active Applications" value={activeApps.length} /></Card>
        <Card compact><StatDisplay label="Allotted / Not Allotted" value={`${allotted} / ${notAllotted}`} /></Card>
        <Card compact><StatDisplay label="Total Application Amt" value={formatInr(totalAppAmt)} /></Card>
        <Card compact><StatDisplay label="Recorded Investment" value={formatInr(perf?.totalInvestmentValue ?? 0)} /></Card>
        <Card compact><StatDisplay label="Realized P/L" value={formatInr(perf?.totalRealizedPnl ?? 0)} tone={(perf?.totalRealizedPnl ?? 0) >= 0 ? 'positive' : 'negative'} /></Card>
        <Card compact><StatDisplay label="Unrealized P/L" value={perf?.totalUnrealizedPnl !== null && perf?.totalUnrealizedPnl !== undefined ? formatInr(perf.totalUnrealizedPnl) : null} meta="Requires current price" /></Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        <Card>
          <SectionHeader title="Watchlist" subtitle={`${watchlist.length} saved IPO(s)`} />
          <Link to={ROUTE_PATHS.watchlist}><Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>Manage Watchlist</Button></Link>
        </Card>
        <Card>
          <SectionHeader title="Applications" subtitle={`${apps.length} recorded application(s)`} />
          <Link to={ROUTE_PATHS.myApplications}><Button variant="primary" size="sm" rightIcon={<ArrowRight size={13} />}>Track Applications</Button></Link>
        </Card>
        <Card>
          <SectionHeader title="Allotment Centre" subtitle="Official registrar portals & manual tracking." />
          <Link to={ROUTE_PATHS.allotmentCentre}><Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>Check Allotment</Button></Link>
        </Card>
        <Card>
          <SectionHeader title="Portfolio" subtitle={`${perf?.totalAllottedShares ?? 0} allotted shares`} />
          <Link to={ROUTE_PATHS.myPortfolio}><Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>Open Portfolio</Button></Link>
        </Card>
      </div>

      <Card>
        <SectionHeader title="Recent Notifications" subtitle={`${notifs.filter((n) => !n.isRead).length} unread`} />
        {notifs.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>No notifications yet. Activity alerts will appear here based on your preferences.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {notifs.slice(0, 4).map((n) => (
              <div key={n.id} style={{ padding: 10, borderRadius: 8, background: 'var(--color-bg)', border: '1px solid var(--color-border)', fontSize: 13 }}>
                <strong>{n.title}</strong> — <span style={{ color: 'var(--color-text-secondary)' }}>{n.message}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
