import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bell, Menu, PanelLeftClose, PanelLeftOpen, Shield, User } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { NAV_ITEMS } from '../navigation/navConfig';
import { prefetchRouteChunk } from '../../app/router/routePreloaders';
import { useTheme } from '../../app/providers/ThemeProvider';
import { useAuth } from '../../app/providers/AuthProvider';
import { getNotifications } from '../../services/investorService';
import { ThemeToggleButton } from '../../features/settings/ThemeSelector';
import { Drawer, IconButton, Modal, SearchInput, Skeleton, Tooltip } from '../ui';
import styles from './AppShell.module.css';

const QUICK_JUMPS = [
  { label: 'IPO Explorer', to: ROUTE_PATHS.ipoExplorer },
  { label: 'Institutional', to: ROUTE_PATHS.institutional },
  { label: 'Market Pulse', to: ROUTE_PATHS.marketPulse },
  { label: 'Portfolio', to: ROUTE_PATHS.myPortfolio },
  { label: 'Allotment', to: ROUTE_PATHS.allotmentCentre },
  { label: 'AI Research', to: ROUTE_PATHS.aiResearch },
];

const GROUPS: Array<'Discover' | 'Research' | 'Investor Desk'> = ['Discover', 'Research', 'Investor Desk'];

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const { resolved } = useTheme();
  const { user, loading } = useAuth();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  // Ctrl+K / Cmd+K opens global search modal from anywhere
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: getNotifications,
    enabled: Boolean(user),
    staleTime: 60_000,
    refetchInterval: 120_000,
    refetchIntervalInBackground: false,
  });
  const unreadNotifs = user ? (notifQuery.data?.data ?? []).filter((n) => !n.isRead).length : 0;
  const logoSrc = resolved === 'dark' ? '/brand/logo-dark.svg' : '/brand/logo.svg';
  const symbolSrc = resolved === 'dark' ? '/brand/logo-symbol-dark.svg' : '/brand/logo-symbol.svg';

  const mobileTabs = NAV_ITEMS.filter((item) => item.mobilePrimary);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchValue.trim();
    setSearchModalOpen(false);
    navigate(
      trimmed
        ? `${ROUTE_PATHS.ipoExplorer}?search=${encodeURIComponent(trimmed)}`
        : ROUTE_PATHS.ipoExplorer
    );
  };

  return (
    <div className={styles.shell}>
      <aside
        className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ''}`}
        aria-label="Primary navigation"
      >
        <div className={styles.brandBar}>
          <Link to={ROUTE_PATHS.overview} style={{ display: 'flex', alignItems: 'center' }}>
            <img
              src={collapsed ? symbolSrc : logoSrc}
              alt="IPOVISTA"
              height={32}
            />
          </Link>
        </div>

        <nav className={styles.navScroll}>
          {GROUPS.map((group) => (
            <div key={group}>
              {!collapsed && <div className={styles.groupLabel}>{group}</div>}
              <div className={styles.navList}>
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = item.icon;
                  const link = (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onMouseEnter={() => prefetchRouteChunk(item.to)}
                      onFocus={() => prefetchRouteChunk(item.to)}
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                      style={collapsed ? { justifyContent: 'center' } : undefined}
                    >
                      <Icon size={17} strokeWidth={1.85} style={{ flexShrink: 0 }} />
                      {!collapsed && <span>{item.label}</span>}
                    </NavLink>
                  );
                  return collapsed ? (
                    <Tooltip key={item.to} content={item.label} placement="right">
                      {link}
                    </Tooltip>
                  ) : (
                    link
                  );
                })}
              </div>
            </div>
          ))}
          {user?.role === 'ADMIN' && (
            <div>
              {!collapsed && <div className={styles.groupLabel}>Administration</div>}
              <div className={styles.navList}>
                {collapsed ? (
                  <Tooltip content="Admin Control Centre" placement="right">
                    <NavLink
                      to={ROUTE_PATHS.admin}
                      onMouseEnter={() => prefetchRouteChunk(ROUTE_PATHS.admin)}
                      onFocus={() => prefetchRouteChunk(ROUTE_PATHS.admin)}
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                      style={{ justifyContent: 'center' }}
                    >
                      <Shield size={17} strokeWidth={1.85} style={{ flexShrink: 0 }} />
                    </NavLink>
                  </Tooltip>
                ) : (
                  <NavLink
                    to={ROUTE_PATHS.admin}
                    onMouseEnter={() => prefetchRouteChunk(ROUTE_PATHS.admin)}
                    onFocus={() => prefetchRouteChunk(ROUTE_PATHS.admin)}
                    className={({ isActive }) =>
                      `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                    }
                  >
                    <Shield size={17} strokeWidth={1.85} style={{ flexShrink: 0 }} />
                    <span>Admin Centre</span>
                  </NavLink>
                )}
              </div>
            </div>
          )}
        </nav>

        <div className={styles.sidebarFooter}>
          <IconButton
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </IconButton>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar} data-app-topbar>
          <div className={styles.topbarLeft}>
            <div className={styles.mobileMenuTrigger}>
              <IconButton label="Open menu" bordered onClick={() => setMobileDrawerOpen(true)}>
                <Menu size={18} />
              </IconButton>
            </div>
            <Link to={ROUTE_PATHS.overview} className={styles.mobileBrand}>
              <img src={logoSrc} alt="IPOVISTA" height={28} />
            </Link>
            <div className={styles.topbarSearch} style={{ width: '100%' }}>
              <SearchInput
                placeholder="Search IPOs, symbols… (Ctrl+K)"
                aria-label="Global IPO search"
                readOnly
                onClick={() => setSearchModalOpen(true)}
                onFocus={() => setSearchModalOpen(true)}
              />
            </div>
          </div>

          <div className={styles.topbarRight}>
            <ThemeToggleButton />
            <Tooltip content={unreadNotifs > 0 ? `Notifications (${unreadNotifs} unread)` : 'Notifications'}>
              <span className={styles.bellWrap}>
                <IconButton
                  label="Notifications"
                  bordered
                  onClick={() => navigate(ROUTE_PATHS.notifications)}
                >
                  <Bell size={16} strokeWidth={1.85} />
                </IconButton>
                {unreadNotifs > 0 && (
                  <span className={styles.bellBadge} aria-hidden="true">
                    {unreadNotifs > 9 ? '9+' : unreadNotifs}
                  </span>
                )}
              </span>
            </Tooltip>
            {loading && !user ? (
              <div className={styles.profilePill} aria-hidden="true" style={{ cursor: 'default', gap: 8 }}>
                <Skeleton width={22} height={22} radius="999px" />
                <Skeleton width={56} height={12} radius="4px" />
              </div>
            ) : (
              <button
                type="button"
                className={styles.profilePill}
                onClick={() => navigate(user ? ROUTE_PATHS.settings : '/login')}
                aria-label={user ? 'Open user settings' : 'Sign in'}
              >
                <span className={styles.avatar}>
                  {user ? user.name.slice(0, 1).toUpperCase() : <User size={13} strokeWidth={2} />}
                </span>
                <span className={styles.profileLabel}>{user ? user.name : 'Sign in'}</span>
              </button>
            )}
          </div>
        </header>

        <main key={location.pathname} className={`${styles.content} ipovista-route-enter`}>
          {children}
        </main>
      </div>

      {/* Mobile bottom tab navigation (touch-friendly & Capacitor-ready) */}
      <nav className={styles.mobileBottomNav} aria-label="Mobile navigation">
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `${styles.mobileTab} ${isActive ? styles.mobileTabActive : ''}`
              }
            >
              <Icon size={18} strokeWidth={1.85} />
              <span>{tab.label.split(' ')[0]}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Mobile full navigation drawer */}
      <Drawer
        open={mobileDrawerOpen}
        side="left"
        title="IPOVISTA Navigation"
        onClose={() => setMobileDrawerOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {GROUPS.map((group) => (
            <div key={group}>
              <div className={styles.groupLabel}>{group}</div>
              <div className={styles.navList}>
                {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileDrawerOpen(false)}
                      className={({ isActive }) =>
                        `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                      }
                    >
                      <Icon size={17} strokeWidth={1.85} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
          {user?.role === 'ADMIN' && (
            <div>
              <div className={styles.groupLabel}>Administration</div>
              <div className={styles.navList}>
                <NavLink
                  to={ROUTE_PATHS.admin}
                  onClick={() => setMobileDrawerOpen(false)}
                  className={({ isActive }) =>
                    `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                  }
                >
                  <Shield size={17} strokeWidth={1.85} />
                  <span>Admin Centre</span>
                </NavLink>
              </div>
            </div>
          )}
        </div>
      </Drawer>

      {/* Global search modal entry point */}
      <Modal
        open={searchModalOpen}
        title="Search & Quick Jump"
        onClose={() => setSearchModalOpen(false)}
      >
        <form onSubmit={submitSearch} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <SearchInput
            autoFocus
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Type company name, symbol, or sector…"
          />
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
              Quick Jump
            </div>
            <div className={styles.quickJumpGrid}>
              {QUICK_JUMPS.map((item) => (
                <button
                  key={item.to}
                  type="button"
                  className={styles.quickJumpBtn}
                  onClick={() => {
                    setSearchModalOpen(false);
                    navigate(item.to);
                  }}
                >
                  <span>{item.label}</span>
                  <ArrowRight size={12} />
                </button>
              ))}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
