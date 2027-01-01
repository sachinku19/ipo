import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart2,
  Bell,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Compass,
  Grid,
  Home,
  Layers,
  Menu,
  Search,
  Shield,
  User,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { NAV_ITEMS, type NavItem } from '../navigation/navConfig';
import { prefetchRouteChunk } from '../../app/router/routePreloaders';
import { useTheme } from '../../app/providers/ThemeProvider';
import { useAuth } from '../../app/providers/AuthProvider';
import { getNotifications } from '../../services/investorService';
import { ThemeToggleButton } from '../../features/settings/ThemeSelector';
import { Drawer, IconButton, Modal, SearchInput, Skeleton, Tooltip } from '../ui';
import styles from './AppShell.module.css';

const QUICK_JUMPS = [
  { label: 'IPO Explorer', to: ROUTE_PATHS.ipoExplorer },
  { label: 'Stock Intelligence', to: ROUTE_PATHS.stocks },
  { label: 'Multi-Chart', to: `${ROUTE_PATHS.marketPulse}?tab=multi` },
  { label: 'Market Pulse', to: ROUTE_PATHS.marketPulse },
  { label: 'Institutional', to: ROUTE_PATHS.institutional },
  { label: 'Allotment', to: ROUTE_PATHS.allotmentCentre },
  { label: 'Sherlock AI', to: ROUTE_PATHS.aiResearch },
];

const ITEM_DESCRIPTIONS: Record<string, string> = {
  [ROUTE_PATHS.marketPulse]: 'Live NSE/BSE prices & charts',
  [ROUTE_PATHS.stocks]: 'Quant, factors, risk & Stock DNA',
  [`${ROUTE_PATHS.marketPulse}?tab=multi`]: 'Compare up to 10 live stocks',
  [ROUTE_PATHS.subscription]: 'QIB, NII & retail demand',
  [ROUTE_PATHS.gmp]: 'Grey market consensus view',
  [ROUTE_PATHS.newsIntelligence]: 'Latest IPO news & alerts',
  [ROUTE_PATHS.ipoCalendar]: 'Open, close & listing dates',
  [ROUTE_PATHS.aiResearch]: 'AI insights & filing Q&A',
  [ROUTE_PATHS.intelligence]: 'Market signals & key events',
  [ROUTE_PATHS.institutional]: 'FII/DII, anchor & lock-in data',
  [ROUTE_PATHS.compareAdvanced]: 'Side-by-side IPO comparison',
  [ROUTE_PATHS.listingCalculator]: 'Estimate listing price & gains',
  [ROUTE_PATHS.dataReliability]: 'Source health & data accuracy',
  [ROUTE_PATHS.learn]: 'IPO & market learning hub',
  [ROUTE_PATHS.methodology]: 'Our data & analysis approach',
  [ROUTE_PATHS.myIpo]: 'Personal IPO overview desk',
  [ROUTE_PATHS.allotmentCentre]: 'Track registrar allotment status',
  [ROUTE_PATHS.watchlist]: 'Saved IPOs & quick notes',
  [ROUTE_PATHS.myApplications]: 'Track your bid applications',
  [ROUTE_PATHS.myPortfolio]: 'Allotted shares & returns',
  [ROUTE_PATHS.settings]: 'Theme, profile & preferences',
  [ROUTE_PATHS.admin]: 'Operations & data controls',
};

type MenuKey = 'markets' | 'research' | 'myspace';

interface MenuSection {
  key: MenuKey;
  label: string;
  icon: typeof Layers;
  hubTitle: string;
  hubSubtitle: string;
  ctaLabel: string;
  ctaTo: string;
  alignRight?: boolean;
  items: NavItem[];
}

const GROUPS: Array<'Discover' | 'Research' | 'Investor Desk'> = [
  'Discover',
  'Research',
  'Investor Desk',
];

function isNavItemActive(item: NavItem, pathname: string, search: string): boolean {
  const [targetPath, targetQuery] = item.to.split('?');
  if (targetQuery) {
    return pathname === targetPath && search.includes(targetQuery);
  }
  if (item.to === ROUTE_PATHS.marketPulse) {
    return pathname === targetPath && !search.includes('tab=multi');
  }
  if (item.end) {
    return pathname === targetPath;
  }
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}

function findByPath(to: string): NavItem | undefined {
  return NAV_ITEMS.find((i) => i.to === to);
}

function HubArtwork() {
  return (
    <svg
      viewBox="0 0 180 68"
      className={styles.hubArt}
      aria-hidden="true"
      fill="none"
    >
      <rect x="116" y="42" width="7" height="24" rx="2" fill="#34D399" fillOpacity="0.24" />
      <rect x="129" y="34" width="7" height="32" rx="2" fill="#34D399" fillOpacity="0.34" />
      <rect x="142" y="24" width="7" height="42" rx="2" fill="#34D399" fillOpacity="0.52" />
      <rect x="155" y="12" width="7" height="54" rx="2" fill="#34D399" fillOpacity="0.82" />
      <path
        d="M8 56L36 42L56 48L88 26L110 34L142 16L164 12"
        stroke="#4ADE80"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="164" cy="12" r="3.5" fill="#6EE7B7" />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const navRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  const { resolved } = useTheme();
  const { user, loading } = useAuth();

  const menus = useMemo<MenuSection[]>(() => {
    const pick = (paths: string[]) =>
      paths.map(findByPath).filter((x): x is NavItem => Boolean(x));

    return [
      {
        key: 'markets',
        label: 'Markets',
        icon: Layers,
        hubTitle: 'Markets Hub',
        hubSubtitle: 'Live quotes, demand & IPO updates in one place',
        ctaLabel: 'Explore Markets',
        ctaTo: ROUTE_PATHS.marketPulse,
        items: pick([
          ROUTE_PATHS.marketPulse,
          `${ROUTE_PATHS.marketPulse}?tab=multi`,
          ROUTE_PATHS.subscription,
          ROUTE_PATHS.gmp,
          ROUTE_PATHS.newsIntelligence,
          ROUTE_PATHS.ipoCalendar,
        ]),
      },
      {
        key: 'research',
        label: 'Research',
        icon: BookOpen,
        hubTitle: 'Research Hub',
        hubSubtitle: 'Advanced tools & market analytics in one place',
        ctaLabel: 'Open Sherlock AI',
        ctaTo: ROUTE_PATHS.aiResearch,
        items: pick([
          ROUTE_PATHS.stocks,
          ROUTE_PATHS.aiResearch,
          ROUTE_PATHS.intelligence,
          ROUTE_PATHS.institutional,
          ROUTE_PATHS.compareAdvanced,
          ROUTE_PATHS.listingCalculator,
          ROUTE_PATHS.dataReliability,
          ROUTE_PATHS.learn,
        ]),
      },
      {
        key: 'myspace',
        label: 'My Space',
        icon: User,
        hubTitle: 'My IPO Desk',
        hubSubtitle: 'Track bids, watchlist & allotment outcomes',
        ctaLabel: 'Open My IPO',
        ctaTo: ROUTE_PATHS.myIpo,
        alignRight: true,
        items: pick([
          ROUTE_PATHS.myIpo,
          ROUTE_PATHS.allotmentCentre,
          ROUTE_PATHS.watchlist,
          ROUTE_PATHS.myApplications,
          ROUTE_PATHS.myPortfolio,
          ROUTE_PATHS.settings,
        ]),
      },
    ];
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setOpenMenu(null);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((open) => !open);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const scheduleClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => setOpenMenu(null), 170);
  };

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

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
      <header className={styles.topbar} data-app-topbar>
        <div className={styles.topbarInner}>
          {/* Left: Mobile trigger + Brand */}
          <div className={styles.brandZone}>
            <div className={styles.mobileMenuTrigger}>
              <IconButton label="Open menu" bordered onClick={() => setMobileDrawerOpen(true)}>
                <Menu size={18} />
              </IconButton>
            </div>
            <Link to={ROUTE_PATHS.overview} className={styles.brandLink} aria-label="IPOVISTA Home">
              <img src={logoSrc} alt="IPOVISTA" height={30} />
            </Link>
          </div>

          {/* Center: Icon-Enhanced Nav + Mega-Menu Dropdowns */}
          <nav ref={navRef} className={styles.desktopNav} aria-label="Primary navigation">
            <NavLink
              to={ROUTE_PATHS.overview}
              end
              onMouseEnter={() => prefetchRouteChunk(ROUTE_PATHS.overview)}
              onFocus={() => prefetchRouteChunk(ROUTE_PATHS.overview)}
              className={({ isActive }) =>
                `${styles.navPill} ${isActive ? styles.navPillActive : ''}`
              }
            >
              <Home size={15} strokeWidth={1.9} className={styles.navIcon} aria-hidden="true" />
              <span>Dashboard</span>
            </NavLink>

            <NavLink
              to={ROUTE_PATHS.ipoExplorer}
              onMouseEnter={() => prefetchRouteChunk(ROUTE_PATHS.ipoExplorer)}
              onFocus={() => prefetchRouteChunk(ROUTE_PATHS.ipoExplorer)}
              className={({ isActive }) =>
                `${styles.navPill} ${isActive ? styles.navPillActive : ''}`
              }
            >
              <Compass size={15} strokeWidth={1.9} className={styles.navIcon} aria-hidden="true" />
              <span>Explorer</span>
            </NavLink>

            <NavLink
              to={`${ROUTE_PATHS.marketPulse}?tab=multi`}
              onMouseEnter={() => prefetchRouteChunk(ROUTE_PATHS.marketPulse)}
              onFocus={() => prefetchRouteChunk(ROUTE_PATHS.marketPulse)}
              className={() =>
                `${styles.navPill} ${
                  location.pathname === ROUTE_PATHS.marketPulse &&
                  location.search.includes('tab=multi')
                    ? styles.navPillActive
                    : ''
                }`
              }
            >
              <BarChart2 size={15} strokeWidth={1.9} className={styles.navIcon} aria-hidden="true" />
              <span>Multi-Chart</span>
              <span className={styles.liveDot} aria-hidden="true" />
            </NavLink>

            {menus.map((menu) => {
              const MenuIcon = menu.icon;
              const isOpen = openMenu === menu.key;
              const isSectionActive =
                menu.items.some((i) =>
                  isNavItemActive(i, location.pathname, location.search)
                ) ||
                (menu.key === 'myspace' &&
                  user?.role === 'ADMIN' &&
                  location.pathname.startsWith(ROUTE_PATHS.admin));

              return (
                <div
                  key={menu.key}
                  className={styles.menuWrap}
                  onMouseEnter={() => {
                    cancelClose();
                    setOpenMenu(menu.key);
                  }}
                  onMouseLeave={scheduleClose}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => setOpenMenu(isOpen ? null : menu.key)}
                    className={`${styles.navPill} ${
                      isSectionActive ? styles.navPillActive : ''
                    } ${isOpen ? styles.navPillOpen : ''}`}
                  >
                    <MenuIcon
                      size={15}
                      strokeWidth={1.95}
                      className={styles.navIcon}
                      aria-hidden="true"
                    />
                    <span>{menu.label}</span>
                    <ChevronDown
                      size={14}
                      strokeWidth={2.2}
                      className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      className={`${styles.megaMenu} ${
                        menu.alignRight ? styles.megaMenuRight : ''
                      }`}
                    >
                      <span
                        className={`${styles.megaArrow} ${
                          menu.alignRight ? styles.megaArrowRight : ''
                        }`}
                        aria-hidden="true"
                      />

                      {/* Left Rich Emerald Spotlight Card */}
                      <div className={styles.hubCard}>
                        <div className={styles.hubTop}>
                          <h3 className={styles.hubTitle}>{menu.hubTitle}</h3>
                          <p className={styles.hubSub}>{menu.hubSubtitle}</p>
                        </div>
                        <HubArtwork />
                        <Link
                          to={menu.ctaTo}
                          className={styles.hubBtn}
                          onClick={() => setOpenMenu(null)}
                        >
                          <span>{menu.ctaLabel}</span>
                          <ArrowRight size={13} strokeWidth={2.2} />
                        </Link>
                      </div>

                      {/* Right 2-Column Rich Navigation Grid */}
                      <div className={styles.megaRight}>
                        <div className={styles.megaGrid}>
                          {menu.items.map((item) => {
                            const Icon = item.icon;
                            const active = isNavItemActive(
                              item,
                              location.pathname,
                              location.search
                            );
                            return (
                              <Link
                                key={item.to}
                                to={item.to}
                                role="menuitem"
                                onMouseEnter={() => prefetchRouteChunk(item.to)}
                                onFocus={() => prefetchRouteChunk(item.to)}
                                onClick={() => setOpenMenu(null)}
                                className={`${styles.megaItem} ${
                                  active ? styles.megaItemActive : ''
                                }`}
                              >
                                <span className={styles.megaIcon} aria-hidden="true">
                                  <Icon size={17} strokeWidth={1.9} />
                                </span>
                                <span className={styles.megaText}>
                                  <span className={styles.megaLabel}>{item.label}</span>
                                  <span className={styles.megaDesc}>
                                    {ITEM_DESCRIPTIONS[item.to] ?? ''}
                                  </span>
                                </span>
                                <ChevronRight
                                  size={14}
                                  className={styles.megaChevron}
                                  aria-hidden="true"
                                />
                              </Link>
                            );
                          })}
                        </div>

                        {menu.key === 'myspace' && user?.role === 'ADMIN' && (
                          <div className={styles.megaAdminBar}>
                            <Link
                              to={ROUTE_PATHS.admin}
                              role="menuitem"
                              onMouseEnter={() => prefetchRouteChunk(ROUTE_PATHS.admin)}
                              onClick={() => setOpenMenu(null)}
                              className={styles.megaItem}
                            >
                              <span className={styles.megaIcon} aria-hidden="true">
                                <Shield size={16} strokeWidth={1.9} />
                              </span>
                              <span className={styles.megaText}>
                                <span className={styles.megaLabel}>Admin Centre</span>
                                <span className={styles.megaDesc}>
                                  {ITEM_DESCRIPTIONS[ROUTE_PATHS.admin]}
                                </span>
                              </span>
                              <ChevronRight
                                size={14}
                                className={styles.megaChevron}
                                aria-hidden="true"
                              />
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className={styles.topbarRight}>
            <button
              type="button"
              className={styles.searchTrigger}
              onClick={() => setSearchModalOpen(true)}
              aria-label="Search IPOs and stocks"
            >
              <Search size={14} strokeWidth={2.1} aria-hidden="true" />
              <span className={styles.searchText}>Ctrl + K</span>
            </button>

            <div className={styles.mobileSearchBtn}>
              <IconButton
                label="Search"
                bordered
                onClick={() => setSearchModalOpen(true)}
              >
                <Search size={16} strokeWidth={1.95} />
              </IconButton>
            </div>

            <ThemeToggleButton />

            <Tooltip
              content={
                unreadNotifs > 0
                  ? `Notifications (${unreadNotifs} unread)`
                  : 'Notifications'
              }
            >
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
              <div
                className={styles.profilePill}
                aria-hidden="true"
                style={{ cursor: 'default', gap: 8 }}
              >
                <Skeleton width={22} height={22} radius="999px" />
                <Skeleton width={52} height={12} radius="4px" />
              </div>
            ) : (
              <button
                type="button"
                className={styles.profilePill}
                onClick={() => navigate(user ? ROUTE_PATHS.settings : '/login')}
                aria-label={user ? 'Open user settings' : 'Sign in'}
              >
                <span className={styles.avatar}>
                  {user ? (
                    user.name.slice(0, 1).toUpperCase()
                  ) : (
                    <User size={13} strokeWidth={2} />
                  )}
                </span>
                <span className={styles.profileLabel}>
                  {user ? user.name : 'Sign in'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main
        key={location.pathname}
        className={`${styles.content} ipovista-route-enter`}
      >
        {children}
      </main>

      {/* Native 5-tab mobile bottom navigation: Home · IPOs · Markets · Watchlist · More */}
      <nav className={styles.mobileBottomNav} aria-label="Mobile navigation">
        <NavLink
          to={ROUTE_PATHS.overview}
          end
          className={({ isActive }) =>
            `${styles.mobileTab} ${isActive ? styles.mobileTabActive : ''}`
          }
        >
          <Home size={20} strokeWidth={1.9} />
          <span>Home</span>
        </NavLink>
        <NavLink
          to={ROUTE_PATHS.ipoExplorer}
          className={({ isActive }) =>
            `${styles.mobileTab} ${isActive ? styles.mobileTabActive : ''}`
          }
        >
          <Compass size={20} strokeWidth={1.9} />
          <span>IPOs</span>
        </NavLink>
        <NavLink
          to={ROUTE_PATHS.marketPulse}
          className={() =>
            `${styles.mobileTab} ${
              location.pathname.startsWith(ROUTE_PATHS.marketPulse)
                ? styles.mobileTabActive
                : ''
            }`
          }
        >
          <BarChart2 size={20} strokeWidth={1.9} />
          <span>Markets</span>
        </NavLink>
        <NavLink
          to={ROUTE_PATHS.watchlist}
          className={({ isActive }) =>
            `${styles.mobileTab} ${isActive ? styles.mobileTabActive : ''}`
          }
        >
          <Bookmark size={20} strokeWidth={1.9} />
          <span>Watchlist</span>
        </NavLink>
        <button
          type="button"
          className={`${styles.mobileTab} ${mobileDrawerOpen ? styles.mobileTabActive : ''}`}
          aria-label="More pages"
          aria-expanded={mobileDrawerOpen}
          onClick={() => setMobileDrawerOpen(true)}
        >
          <Grid size={20} strokeWidth={1.9} />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile slide-out full navigation drawer */}
      <Drawer
        open={mobileDrawerOpen}
        side="left"
        title="IPOVISTA"
        onClose={() => setMobileDrawerOpen(false)}
      >
        <div className={styles.drawerStack}>
          {GROUPS.map((group) => (
            <div key={group}>
              <div className={styles.groupLabel}>{group}</div>
              <div className={styles.drawerList}>
                {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = isNavItemActive(
                    item,
                    location.pathname,
                    location.search
                  );
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileDrawerOpen(false)}
                      className={`${styles.drawerLink} ${
                        active ? styles.drawerLinkActive : ''
                      }`}
                    >
                      <Icon size={17} strokeWidth={1.85} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
          {user?.role === 'ADMIN' && (
            <div>
              <div className={styles.groupLabel}>Administration</div>
              <div className={styles.drawerList}>
                <Link
                  to={ROUTE_PATHS.admin}
                  onClick={() => setMobileDrawerOpen(false)}
                  className={`${styles.drawerLink} ${
                    location.pathname.startsWith(ROUTE_PATHS.admin)
                      ? styles.drawerLinkActive
                      : ''
                  }`}
                >
                  <Shield size={17} strokeWidth={1.85} />
                  <span>Admin Centre</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </Drawer>

      {/* Global search modal */}
      <Modal
        open={searchModalOpen}
        title="Search & Quick Jump"
        onClose={() => setSearchModalOpen(false)}
      >
        <form
          onSubmit={submitSearch}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <SearchInput
            autoFocus
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Type company name, symbol, or sector…"
          />
          <div>
            <div className={styles.quickJumpLabel}>Quick Jump</div>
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
