import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  CheckSquare,
  Cpu,
  Database,
  FileText,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Plug,
  Shield,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { getAdminId } from '../../services/adminService';
import { SeoHead } from '../../components/seo/SeoHead';
import { ThemeToggleButton } from '../settings/ThemeSelector';
import { Badge } from '../../components/ui';
import styles from './AdminLayout.module.css';

const ADMIN_NAV = [
  { to: ROUTE_PATHS.admin, label: 'Overview', icon: LayoutDashboard, end: true },
  { to: ROUTE_PATHS.adminIpos, label: 'IPO Operations', icon: FileText },
  { to: ROUTE_PATHS.adminDataQuality, label: 'Data Verification', icon: CheckSquare },
  { to: ROUTE_PATHS.adminDataSources, label: 'Data Sources', icon: Database },
  { to: ROUTE_PATHS.adminIntegrations, label: 'Integrations', icon: Plug },
  { to: ROUTE_PATHS.adminJobs, label: 'Background Jobs', icon: ListChecks },
  { to: ROUTE_PATHS.adminUsers, label: 'Users', icon: Users },
  { to: ROUTE_PATHS.adminGrowth, label: 'Growth Analytics', icon: TrendingUp },
  { to: ROUTE_PATHS.adminContent, label: 'Content Publishing', icon: FileText },
  { to: ROUTE_PATHS.adminFeedback, label: 'Feedback Queue', icon: MessageSquare },
  { to: ROUTE_PATHS.adminBilling, label: 'Billing & Plans', icon: Database },
  { to: ROUTE_PATHS.adminSupport, label: 'Support Queue', icon: Users },
  { to: ROUTE_PATHS.adminAuditLogs, label: 'Audit Logs', icon: Shield },
  { to: ROUTE_PATHS.adminSystemHealth, label: 'System Health', icon: Cpu },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <SeoHead
        title="Admin Control Centre"
        description="Internal IPOVISTA operational dashboard."
        canonicalPath="/admin"
        noindex
      />
      <aside className={styles.sidebar} aria-label="Admin navigation">
        <div className={styles.brand}>
          <Activity size={17} color="#5BBF9E" />
          <span>IPOVISTA Admin</span>
        </div>

        <nav className={styles.nav}>
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `${styles.link} ${isActive ? styles.linkActive : ''}`}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <Link to={ROUTE_PATHS.overview} className={styles.link}>
          <ArrowLeft size={14} />
          <span>Back to App</span>
        </Link>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
            Control Centre &amp; Data Operations
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ThemeToggleButton />
            <Badge tone="highlight">Admin ID: {getAdminId()}</Badge>
          </div>
        </header>
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
