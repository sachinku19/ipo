import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Briefcase,
  CalendarCheck,
  ChevronRight,
  Coins,
  FileText,
  Layers,
  Star,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../services/ipoService';
import {
  getApplications,
  getNotifications,
  getPortfolio,
  getPortfolioPerformance,
  getWatchlist,
} from '../../services/investorService';
import { formatDateShort, formatExchange, formatInr } from '../../lib/format';
import { IpoCompanyLogo } from '../../components/ipo';
import { Badge, Button, EmptyState, Skeleton } from '../../components/ui';
import styles from './InvestorDashboardPage.module.css';

type WorkspaceTab = 'portfolio' | 'applications' | 'watchlist' | 'allotment';

function MiniHoldingsSparkline({ values, positive }: { values: number[]; positive: boolean }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const w = 115;
  const h = 40;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = positive ? 'var(--color-positive)' : 'var(--color-negative)';
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={styles.sparkWrap} aria-hidden="true">
      <defs>
        <linearGradient id="my-ipo-spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${pts.join(' ')} ${w},${h}`} fill="url(#my-ipo-spark)" />
      <polyline points={pts.join(' ')} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function InvestorDashboardPage() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('portfolio');

  const wlQuery = useQuery({ queryKey: ['watchlist'], queryFn: getWatchlist });
  const appQuery = useQuery({ queryKey: ['applications'], queryFn: getApplications });
  const pfListQuery = useQuery({ queryKey: ['portfolio'], queryFn: getPortfolio, staleTime: 25_000 });
  const pfQuery = useQuery({ queryKey: ['portfolio-perf'], queryFn: getPortfolioPerformance, staleTime: 25_000 });
  const ntQuery = useQuery({ queryKey: ['notifications'], queryFn: getNotifications });
  const ipoQuery = useQuery({
    queryKey: ['my-ipo-logos'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50 }),
    staleTime: 120_000,
  });

  const watchlist = wlQuery.data?.data ?? [];
  const apps = appQuery.data?.data ?? [];
  const holdings = pfListQuery.data?.data ?? [];
  const perf = pfQuery.data?.data;
  const notifs = ntQuery.data?.data ?? [];
  const ipos = ipoQuery.data?.data ?? [];

  const ipoBySlug = useMemo(() => {
    const map = new Map<string, (typeof ipos)[number]>();
    ipos.forEach((i) => map.set(i.slug, i));
    return map;
  }, [ipos]);

  const activeApps = apps.filter((a) => !['CANCELLED', 'LISTED', 'REFUNDED'].includes(a.status));
  const allotted = apps.filter((a) => a.status === 'ALLOTTED' || a.status === 'PARTIALLY_ALLOTTED').length;
  const notAllotted = apps.filter((a) => a.status === 'NOT_ALLOTTED').length;
  const totalAppAmt = apps.reduce((s, a) => s + a.totalAmount, 0);

  const returnPct =
    perf && perf.totalInvestmentValue > 0 && perf.totalUnrealizedPnl !== null
      ? (perf.totalUnrealizedPnl / perf.totalInvestmentValue) * 100
      : null;

  const unrealized = perf?.totalUnrealizedPnl ?? null;
  const realized = perf?.totalRealizedPnl ?? 0;
  const heroValue =
    perf?.totalCurrentValue !== null && perf?.totalCurrentValue !== undefined
      ? perf.totalCurrentValue
      : perf?.totalInvestmentValue ?? 0;

  // Build real cumulative holdings curve for inline sparkline (only if >= 2 holdings exist)
  const sparkValues = useMemo(() => {
    if (holdings.length < 2) return [];
    let running = 0;
    return holdings.map((h) => {
      const val = h.currentPrice !== null ? h.currentPrice * h.allottedQuantity : h.investmentValue;
      running += val;
      return running;
    });
  }, [holdings]);

  return (
    <div className={styles.stack}>
      {/* Unified Portfolio Hero Strip */}
      <section className={styles.heroStrip} aria-label="Portfolio summary">
        <div className={styles.heroPrimary}>
          <div className={styles.heroPrimaryLeft}>
            <span className={styles.heroIconBadge} aria-hidden="true">
              <Briefcase size={20} strokeWidth={2} />
            </span>
            <div>
              <div className={styles.heroLabel}>Portfolio Value</div>
              <div className={styles.heroBigVal}>{formatInr(heroValue)}</div>
              <div className={styles.heroMeta}>
                {perf?.entriesWithLivePrice
                  ? `${perf.entriesWithLivePrice} live-priced holding${perf.entriesWithLivePrice === 1 ? '' : 's'}`
                  : `${perf?.totalAllottedShares ?? 0} allotted shares`}
              </div>
            </div>
          </div>
          {sparkValues.length >= 2 && (
            <MiniHoldingsSparkline values={sparkValues} positive={(unrealized ?? 0) >= 0} />
          )}
        </div>

        <div className={styles.heroStat}>
          <span className={styles.heroLabel}>Unrealized P/L</span>
          <span
            className={`${styles.heroStatVal} ${
              unrealized !== null ? (unrealized >= 0 ? styles.valPos : styles.valNeg) : ''
            }`}
          >
            {unrealized !== null ? `${unrealized >= 0 ? '+' : ''}${formatInr(unrealized)}` : '—'}
          </span>
          <span className={styles.heroMeta}>
            {returnPct !== null ? `(${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%)` : 'No live prices yet'}
          </span>
        </div>

        <div className={styles.heroStat}>
          <span className={styles.heroLabel}>Realized P/L</span>
          <span
            className={`${styles.heroStatVal} ${
              realized > 0 ? styles.valPos : realized < 0 ? styles.valNeg : ''
            }`}
          >
            {formatInr(realized)}
          </span>
          <span className={styles.heroMeta}>Exited positions</span>
        </div>

        <div className={styles.appliedCard}>
          <Coins size={24} color="var(--color-positive)" strokeWidth={1.9} aria-hidden="true" />
          <div>
            <div className={styles.heroLabel}>Applied Amt</div>
            <div className={styles.heroStatVal}>{formatInr(totalAppAmt)}</div>
          </div>
        </div>
      </section>

      {/* 4 Shortcut Cards */}
      <section className={styles.shortcutsGrid} aria-label="Investor workspace shortcuts">
        <Link to={ROUTE_PATHS.watchlist} className={styles.shortcutCard}>
          <div className={styles.shortcutLeft}>
            <Star size={22} color="var(--color-highlight)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.shortcutText}>
              <span className={styles.shortcutLabel}>Watchlist</span>
              <span className={styles.shortcutCount}>{wlQuery.isLoading ? '—' : watchlist.length}</span>
              <span className={styles.shortcutSub}>Saved IPOs</span>
            </div>
          </div>
          <span className={styles.chevronCircle} aria-hidden="true"><ChevronRight size={14} /></span>
        </Link>

        <Link to={ROUTE_PATHS.myApplications} className={styles.shortcutCard}>
          <div className={styles.shortcutLeft}>
            <FileText size={22} color="var(--color-positive)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.shortcutText}>
              <span className={styles.shortcutLabel}>Active Apps</span>
              <span className={styles.shortcutCount}>{appQuery.isLoading ? '—' : activeApps.length}</span>
              <span className={styles.shortcutSub}>{allotted} allotted · {notAllotted} missed</span>
            </div>
          </div>
          <span className={styles.chevronCircle} aria-hidden="true"><ChevronRight size={14} /></span>
        </Link>

        <Link to={ROUTE_PATHS.myApplications} className={styles.shortcutCard}>
          <div className={styles.shortcutLeft}>
            <Layers size={22} color="var(--color-accent)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.shortcutText}>
              <span className={styles.shortcutLabel}>Applications</span>
              <span className={styles.shortcutCount}>{appQuery.isLoading ? '—' : apps.length}</span>
              <span className={styles.shortcutSub}>Track your IPO applications</span>
            </div>
          </div>
          <span className={styles.chevronCircle} aria-hidden="true"><ChevronRight size={14} /></span>
        </Link>

        <Link to={ROUTE_PATHS.allotmentCentre} className={styles.shortcutCard}>
          <div className={styles.shortcutLeft}>
            <CalendarCheck size={22} color="var(--color-positive)" strokeWidth={1.9} aria-hidden="true" />
            <div className={styles.shortcutText}>
              <span className={styles.shortcutLabel}>Allotment</span>
              <span className={styles.shortcutCount}>{allotted > 0 ? allotted : '—'}</span>
              <span className={styles.shortcutSub}>Check allotment status</span>
            </div>
          </div>
          <span className={styles.chevronCircle} aria-hidden="true"><ChevronRight size={14} /></span>
        </Link>
      </section>

      {/* Workspace Tabs */}
      <div className={styles.tabsBar} role="tablist" aria-label="My IPO sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'portfolio'}
          onClick={() => setActiveTab('portfolio')}
          className={`${styles.tabBtn} ${activeTab === 'portfolio' ? styles.tabBtnActive : ''}`}
        >
          <Layers size={14} aria-hidden="true" /> Portfolio ({holdings.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'applications'}
          onClick={() => setActiveTab('applications')}
          className={`${styles.tabBtn} ${activeTab === 'applications' ? styles.tabBtnActive : ''}`}
        >
          <FileText size={14} aria-hidden="true" /> Applications ({apps.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'watchlist'}
          onClick={() => setActiveTab('watchlist')}
          className={`${styles.tabBtn} ${activeTab === 'watchlist' ? styles.tabBtnActive : ''}`}
        >
          <Star size={14} aria-hidden="true" /> Watchlist ({watchlist.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'allotment'}
          onClick={() => setActiveTab('allotment')}
          className={`${styles.tabBtn} ${activeTab === 'allotment' ? styles.tabBtnActive : ''}`}
        >
          <CalendarCheck size={14} aria-hidden="true" /> Allotment
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className={styles.contentGrid}>
        {/* Left: Active Tab Content */}
        <div className={styles.panelCard}>
          {activeTab === 'portfolio' && (
            <>
              <div className={styles.panelHead}>
                <div>
                  <h2 className={styles.panelTitle}>My Portfolio</h2>
                  <p className={styles.panelSub}>Your allotted IPO holdings and live performance.</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={styles.totalPill}>Total: {holdings.length} Holdings</span>
                  <Link to={ROUTE_PATHS.myPortfolio}>
                    <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={12} />}>
                      Manage
                    </Button>
                  </Link>
                </div>
              </div>

              {pfListQuery.isLoading ? (
                <div style={{ padding: 14 }}><Skeleton height={130} /></div>
              ) : holdings.length === 0 ? (
                <div style={{ padding: 20 }}>
                  <EmptyState
                    title="No allotted holdings yet"
                    description="Add an allotted IPO holding to track real-time NSE/BSE profit & loss."
                    action={
                      <Link to={ROUTE_PATHS.myPortfolio}>
                        <Button variant="primary" size="sm">Open Portfolio</Button>
                      </Link>
                    }
                  />
                </div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Shares</th>
                        <th>CMP (₹)</th>
                        <th>Invested (₹)</th>
                        <th>Current Value (₹)</th>
                        <th>P/L (₹)</th>
                        <th>P/L (%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {holdings.map((h) => {
                        const ipo = ipoBySlug.get(h.ipoSlug);
                        const currVal = h.currentPrice !== null ? h.currentPrice * h.allottedQuantity : null;
                        const pnl = h.unrealizedPnl;
                        const pct = pnl !== null && h.investmentValue > 0 ? (pnl / h.investmentValue) * 100 : null;
                        return (
                          <tr key={h.id}>
                            <td>
                              <div className={styles.companyCell}>
                                <IpoCompanyLogo companyName={h.companyName} logoUrl={ipo?.logoUrl} size={32} />
                                <div>
                                  <Link to={`/ipos/${h.ipoSlug}`} className={styles.companyName}>
                                    {h.companyName}
                                  </Link>
                                  <div className={styles.companyEx}>
                                    {ipo ? formatExchange(ipo.exchange) : 'NSE / BSE'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>{h.allottedQuantity.toLocaleString('en-IN')}</td>
                            <td>{h.currentPrice !== null ? `₹${h.currentPrice.toFixed(2)}` : '—'}</td>
                            <td>{formatInr(h.investmentValue)}</td>
                            <td>{currVal !== null ? formatInr(currVal) : '—'}</td>
                            <td className={pnl !== null ? (pnl >= 0 ? styles.valPos : styles.valNeg) : ''}>
                              <strong>{pnl !== null ? `${pnl >= 0 ? '+' : ''}${formatInr(pnl)}` : '—'}</strong>
                            </td>
                            <td>
                              {pct !== null ? (
                                <span className={`${styles.pnlPill} ${pct >= 0 ? styles.pnlPillPos : styles.pnlPillNeg}`}>
                                  {pct >= 0 ? '+' : ''}{pct.toFixed(2)}%
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {activeTab === 'applications' && (
            <>
              <div className={styles.panelHead}>
                <div>
                  <h2 className={styles.panelTitle}>IPO Applications</h2>
                  <p className={styles.panelSub}>Track UPI mandates, lots, and allotment progress.</p>
                </div>
                <Link to={ROUTE_PATHS.myApplications}>
                  <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={12} />}>Open Tracker</Button>
                </Link>
              </div>
              {apps.length === 0 ? (
                <div style={{ padding: 20 }}>
                  <EmptyState title="No applications tracked" description="Log your IPO bids to monitor mandate and allotment statuses." />
                </div>
              ) : (
                <div>
                  {apps.slice(0, 8).map((a) => (
                    <div key={a.id} className={styles.simpleListItem}>
                      <div className={styles.companyCell}>
                        <IpoCompanyLogo companyName={a.companyName} logoUrl={ipoBySlug.get(a.ipoSlug)?.logoUrl} size={30} />
                        <div>
                          <Link to={`/ipos/${a.ipoSlug}`} className={styles.companyName}>{a.companyName}</Link>
                          <div className={styles.companyEx}>{a.lots} lot{a.lots > 1 ? 's' : ''} · {formatInr(a.totalAmount)}</div>
                        </div>
                      </div>
                      <Badge tone={a.status === 'ALLOTTED' ? 'positive' : a.status === 'NOT_ALLOTTED' ? 'negative' : 'neutral'}>
                        {a.status.replaceAll('_', ' ')}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'watchlist' && (
            <>
              <div className={styles.panelHead}>
                <div>
                  <h2 className={styles.panelTitle}>Saved Watchlist</h2>
                  <p className={styles.panelSub}>Quickly jump to IPOs you are researching.</p>
                </div>
                <Link to={ROUTE_PATHS.watchlist}>
                  <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={12} />}>Manage</Button>
                </Link>
              </div>
              {watchlist.length === 0 ? (
                <div style={{ padding: 20 }}>
                  <EmptyState title="Watchlist is empty" description="Save any IPO from Explorer to monitor it here." />
                </div>
              ) : (
                <div>
                  {watchlist.slice(0, 8).map((w) => {
                    const ipo = ipoBySlug.get(w.ipoSlug);
                    const name = w.companyName ?? ipo?.companyName ?? w.ipoSlug;
                    return (
                      <div key={w.id} className={styles.simpleListItem}>
                        <div className={styles.companyCell}>
                          <IpoCompanyLogo companyName={name} logoUrl={ipo?.logoUrl} size={30} />
                          <div>
                            <Link to={`/ipos/${w.ipoSlug}`} className={styles.companyName}>{name}</Link>
                            <div className={styles.companyEx}>{ipo ? formatExchange(ipo.exchange) : 'NSE / BSE'}</div>
                          </div>
                        </div>
                        <Link to={`/ipos/${w.ipoSlug}`}>
                          <Button variant="ghost" size="sm" rightIcon={<ArrowRight size={12} />}>View</Button>
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'allotment' && (
            <div style={{ padding: 24 }}>
              <EmptyState
                title="Check Registrar Allotment Status"
                description="Verify official allotment results across KFintech, Link Intime, Bigshare, and Skyline registrars."
                action={
                  <Link to={ROUTE_PATHS.allotmentCentre}>
                    <Button variant="primary" size="sm" rightIcon={<ArrowRight size={13} />}>
                      Open Allotment Centre
                    </Button>
                  </Link>
                }
              />
            </div>
          )}
        </div>

        {/* Right: Recent Alerts Card */}
        <aside className={styles.panelCard} aria-label="Recent Alerts">
          <div className={styles.panelHead}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Bell size={18} color="var(--color-positive)" strokeWidth={2.1} aria-hidden="true" />
              <h2 className={styles.panelTitle}>Recent Alerts</h2>
            </div>
            <Link to={ROUTE_PATHS.notifications} style={{ fontSize: 12, color: 'var(--color-positive)', fontWeight: 650 }}>
              View all →
            </Link>
          </div>

          {ntQuery.isLoading ? (
            <div style={{ padding: 14 }}><Skeleton height={110} /></div>
          ) : notifs.length === 0 ? (
            <div style={{ padding: 18, fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
              No alerts yet.
            </div>
          ) : (
            <div className={styles.alertsList}>
              {notifs.slice(0, 5).map((n, idx) => {
                const dotColor = !n.isRead
                  ? 'var(--color-positive)'
                  : idx % 2 === 1
                    ? 'var(--color-info)'
                    : 'var(--color-text-muted)';
                return (
                  <div key={n.id} className={`${styles.alertItem} ${!n.isRead ? styles.alertItemUnread : ''}`}>
                    <span className={styles.alertDot} style={{ background: dotColor }} aria-hidden="true" />
                    <div style={{ minWidth: 0 }}>
                      <div className={styles.alertTitle}>{n.title}</div>
                      <div className={styles.alertMeta}>
                        {n.createdAt ? formatDateShort(n.createdAt) : ''}
                        {n.message ? ` · ${n.message}` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
