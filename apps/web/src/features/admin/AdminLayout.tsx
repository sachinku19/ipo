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
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { SeoHead } from '../../components/seo/SeoHead';
import { ThemeToggleButton } from '../settings/ThemeSelector';
import { Badge, Button, Card } from '../../components/ui';
import styles from './AdminLayout.module.css';

const ADMIN_NAV = [
  { to: ROUTE_PATHS.admin, label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/pdf-ingest', label: 'PDF → IPO Studio', icon: Sparkles },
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
  const { user, loading } = useAuth();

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
            {user ? (
              <Badge tone={user.role === 'ADMIN' ? 'positive' : 'highlight'}>
                {user.role === 'ADMIN' ? `Admin: ${user.email}` : `Signed in: ${user.email}`}
              </Badge>
            ) : (
              <Badge tone="neutral">Not signed in</Badge>
            )}
          </div>
        </header>
        <main className={styles.content}>
          {loading ? (
            <Card>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>
                Verifying administrator session…
              </p>
            </Card>
          ) : !user ? (
            <Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start', maxWidth: 460 }}>
                <h2 style={{ margin: 0, fontSize: 18, color: 'var(--color-text)' }}>Administrator Sign-In Required</h2>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                  The Admin Control Centre is protected by JWT authentication. Sign in with an account whose email is
                  authorized in the server&apos;s <code>ADMIN_EMAILS</code> configuration.
                </p>
                <div style={{ display: 'flex', gap: 10 }}>
                  <Link to="/login">
                    <Button variant="primary" size="sm">Sign in</Button>
                  </Link>
                  <Link to="/register">
                    <Button variant="secondary" size="sm">Create account</Button>
                  </Link>
                </div>
              </div>
            </Card>
          ) : user.role !== 'ADMIN' ? (
            <Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start', maxWidth: 520 }}>
                <h2 style={{ margin: 0, fontSize: 18, color: 'var(--color-text)' }}>Administrator Access Required</h2>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                  You are signed in as <strong>{user.email}</strong> (<code>{user.role}</code>), which does not have
                  administrator privileges. Add this email to <code>ADMIN_EMAILS</code> in your backend environment and
                  sign in again.
                </p>
                <Link to={ROUTE_PATHS.overview}>
                  <Button variant="secondary" size="sm">Return to Dashboard</Button>
                </Link>
              </div>
            </Card>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
