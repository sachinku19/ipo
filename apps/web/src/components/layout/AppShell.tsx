import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Menu, PanelLeftClose, PanelLeftOpen, Shield, User } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { NAV_ITEMS } from '../navigation/navConfig';
import { prefetchRouteChunk } from '../../app/router/routePreloaders';
import { useTheme } from '../../app/providers/ThemeProvider';
import { useAuth } from '../../app/providers/AuthProvider';
import { ThemeToggleButton } from '../../features/settings/ThemeSelector';
import { Drawer, IconButton, Modal, SearchInput, Skeleton, Tooltip } from '../ui';
import styles from './AppShell.module.css';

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
                placeholder="Search IPOs, symbols, sectors..."
                aria-label="Global IPO search"
                readOnly
                onClick={() => setSearchModalOpen(true)}
                onFocus={() => setSearchModalOpen(true)}
              />
            </div>
          </div>

          <div className={styles.topbarRight}>
            <ThemeToggleButton />
            <Tooltip content="Notifications">
              <IconButton
                label="Notifications"
                bordered
                onClick={() => navigate(ROUTE_PATHS.notifications)}
              >
                <Bell size={16} strokeWidth={1.85} />
              </IconButton>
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
        title="Global IPO Search"
        onClose={() => setSearchModalOpen(false)}
      >
        <form onSubmit={submitSearch} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SearchInput
            autoFocus
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Type company name, symbol, or sector..."
          />
          <p style={{ fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
            Press Enter to search across company names, symbols, and exchanges in IPO Explorer.
          </p>
        </form>
      </Modal>
    </div>
  );
}
