import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Hourglass,
  Layers,
  LayoutList,
  Rocket,
  X,
} from 'lucide-react';
import type { IpoExchange, IpoRecord } from '@ipovista/shared-types';
import { fetchIpoList } from '../../../services/ipoService';
import { useDebounce } from '../../../hooks/useDebounce';
import { useLocalWatchlist } from '../../../hooks/useLocalWatchlist';
import { formatCrore, formatDateShort, formatLotSize } from '../../../lib/format';
import { downloadCsv } from '../../../lib/csvExport';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  SearchInput,
  Select,
  Skeleton,
} from '../../../components/ui';
import {
  IpoCategoryBadge,
  IpoCompanyIdentity,
  IpoListItem,
  IpoPriceBand,
  IpoStatusBadge,
  IpoSubscriptionSummary,
  IpoWatchlistButton,
} from '../../../components/ipo';
import styles from './IpoExplorerPage.module.css';

const BASE_STATUS_TILES = [
  { id: 'ALL', label: 'All IPOs', sub: 'Full pipeline', countKey: 'all' as const, icon: Layers, iconClass: styles.iconAll },
  { id: 'OPEN', label: 'Open', sub: 'Bidding live', countKey: 'open' as const, icon: Rocket, iconClass: styles.iconOpen },
  { id: 'UPCOMING', label: 'Upcoming', sub: 'To open soon', countKey: 'upcoming' as const, icon: Hourglass, iconClass: styles.iconUpcoming },
  { id: 'CLOSED', label: 'Closed', sub: 'Awaiting listing', countKey: 'closed' as const, icon: Clock, iconClass: styles.iconClosed },
  { id: 'LISTED', label: 'Listed', sub: 'Trading on NSE/BSE', countKey: 'listed' as const, icon: CheckCircle2, iconClass: styles.iconListed },
];

function renderExchangeChips(exchange: IpoExchange) {
  const list = exchange === 'NSE_BSE' ? ['NSE', 'BSE'] : [exchange];
  return (
    <span className={styles.exchangeGroup}>
      {list.map((ex) => (
        <span key={ex} className={styles.exchangeChip}>
          {ex}
        </span>
      ))}
    </span>
  );
}

interface GroupedSection {
  key: string;
  title: string;
  subtitle: string;
  accentColor: string;
  rows: IpoRecord[];
}

export function IpoExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(searchInput, 300);
  const watchlist = useLocalWatchlist();

  const status = searchParams.get('status') ?? 'ALL';
  const category = searchParams.get('category') ?? 'ALL';
  const exchange = searchParams.get('exchange') ?? 'ALL';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const minIssueSize = searchParams.get('minIssueSize') ?? '';
  const maxIssueSize = searchParams.get('maxIssueSize') ?? '';
  const listingDateFrom = searchParams.get('listingDateFrom') ?? '';
  const listingDateTo = searchParams.get('listingDateTo') ?? '';
  const sortBy = searchParams.get('sortBy') ?? 'openDate';
  const sortOrder = (searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const updateParam = (patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([k, v]) => {
      if (!v || v === 'ALL') next.delete(k);
      else next.set(k, v);
    });
    if (resetPage) next.set('page', '1');
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const currentUrlSearch = searchParams.get('search') ?? '';
    if (debouncedSearch !== currentUrlSearch) {
      updateParam({ search: debouncedSearch || null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const useGrouped = viewMode === 'grouped' && status === 'ALL';

  const queryParams = useMemo(
    () => ({
      status,
      category,
      exchange,
      search: debouncedSearch || undefined,
      minPrice: minPrice || undefined,
      maxPrice: maxPrice || undefined,
      minIssueSize: minIssueSize || undefined,
      maxIssueSize: maxIssueSize || undefined,
      listingDateFrom: listingDateFrom || undefined,
      listingDateTo: listingDateTo || undefined,
      sortBy,
      sortOrder,
      page: useGrouped ? 1 : page,
      limit: useGrouped ? 50 : 18,
    }),
    [
      status,
      category,
      exchange,
      debouncedSearch,
      minPrice,
      maxPrice,
      minIssueSize,
      maxIssueSize,
      listingDateFrom,
      listingDateTo,
      sortBy,
      sortOrder,
      page,
      useGrouped,
    ]
  );

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ipo-explorer', queryParams],
    queryFn: ({ signal }) => fetchIpoList(queryParams, signal),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });

  const items = data?.data ?? [];
  const pagination = data?.meta?.pagination;
  const tabCounts = data?.meta?.tabCounts;

  const visibleTiles = useMemo(() => {
    const hasClosed = (tabCounts?.closed ?? 0) > 0 || status === 'CLOSED';
    return hasClosed ? BASE_STATUS_TILES : BASE_STATUS_TILES.filter((t) => t.id !== 'CLOSED');
  }, [tabCounts?.closed, status]);

  const groupedSections: GroupedSection[] = useMemo(() => {
    if (!useGrouped) return [];
    const open = items.filter((i) => i.status === 'OPEN');
    const upcoming = items.filter((i) => i.status === 'UPCOMING' || i.status === 'ANNOUNCED');
    const unlistedClosed = items.filter((i) => i.status === 'CLOSED' || i.status === 'ALLOTTED');
    const listed = items.filter((i) => i.status === 'LISTED');
    const withdrawn = items.filter((i) => i.status === 'WITHDRAWN');

    const sections: GroupedSection[] = [
      { key: 'open', title: 'Open Now', subtitle: 'Bidding active today', accentColor: 'var(--color-positive)', rows: open },
      { key: 'upcoming', title: 'Upcoming (Unlisted)', subtitle: 'Opening soon', accentColor: 'var(--color-highlight)', rows: upcoming },
      { key: 'closed', title: 'Closed & Allotted (Unlisted)', subtitle: 'Awaiting listing debut', accentColor: 'var(--color-negative)', rows: unlistedClosed },
      { key: 'listed', title: 'Listed on NSE / BSE', subtitle: 'Live secondary market trading', accentColor: 'var(--color-text-muted)', rows: listed },
    ];
    if (withdrawn.length > 0) {
      sections.push({ key: 'withdrawn', title: 'Withdrawn', subtitle: 'Issue withdrawn', accentColor: 'var(--color-negative)', rows: withdrawn });
    }
    return sections.filter((s) => s.rows.length > 0);
  }, [items, useGrouped]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      updateParam({ sortOrder: sortOrder === 'asc' ? 'desc' : 'asc' }, false);
    } else {
      updateParam({ sortBy: col, sortOrder: col === 'companyName' ? 'asc' : 'desc' }, false);
    }
  };

  const clearAllFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  };

  const appliedChips: Array<{ label: string; clear: () => void }> = [];
  if (category !== 'ALL') appliedChips.push({ label: `Category: ${category}`, clear: () => updateParam({ category: null }) });
  if (exchange !== 'ALL') appliedChips.push({ label: `Exchange: ${exchange}`, clear: () => updateParam({ exchange: null }) });
  if (minPrice) appliedChips.push({ label: `Min ₹${minPrice}`, clear: () => updateParam({ minPrice: null }) });
  if (maxPrice) appliedChips.push({ label: `Max ₹${maxPrice}`, clear: () => updateParam({ maxPrice: null }) });
  if (minIssueSize) appliedChips.push({ label: `Min Size ₹${minIssueSize} Cr`, clear: () => updateParam({ minIssueSize: null }) });
  if (maxIssueSize) appliedChips.push({ label: `Max Size ₹${maxIssueSize} Cr`, clear: () => updateParam({ maxIssueSize: null }) });
  if (listingDateFrom) appliedChips.push({ label: `Listing ≥ ${listingDateFrom}`, clear: () => updateParam({ listingDateFrom: null }) });
  if (listingDateTo) appliedChips.push({ label: `Listing ≤ ${listingDateTo}`, clear: () => updateParam({ listingDateTo: null }) });

  const renderSubBar = (subTotal: number | null | undefined, maxTotal: number) => {
    if (subTotal === null || subTotal === undefined || !Number.isFinite(subTotal)) {
      return <span style={{ color: 'var(--color-text-muted)' }}>—</span>;
    }
    const pct =
      maxTotal > 0
        ? Math.max(8, Math.min(100, (Math.log10(subTotal + 1) / Math.log10(maxTotal + 1)) * 100))
        : 0;
    return (
      <div className={styles.subBarWrap}>
        <span className={styles.subBarVal}>{subTotal.toFixed(2)}×</span>
        <span className={styles.subTrack} aria-hidden="true">
          <span className={styles.subFill} style={{ width: `${pct.toFixed(0)}%` }} />
        </span>
      </div>
    );
  };

  const renderTableBlock = (rows: IpoRecord[], variant: 'default' | 'listed' = 'default') => {
    const maxSub = rows.reduce((m, r) => Math.max(m, r.subscriptionSummary?.total ?? 0), 0);
    if (variant === 'listed') {
      return (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th style={{ textAlign: 'center', width: 34 }}>#</th>
                <th>
                  <button type="button" className={styles.sortHeader} onClick={() => toggleSort('companyName')}>
                    Company <ArrowUpDown size={11} />
                  </button>
                </th>
                <th>Category</th>
                <th>Issue Price</th>
                <th>
                  <button type="button" className={styles.sortHeader} onClick={() => toggleSort('issueSize')}>
                    Issue Size <ArrowUpDown size={11} />
                  </button>
                </th>
                <th>Subscription</th>
                <th>Listing Gain</th>
                <th>
                  <button type="button" className={styles.sortHeader} onClick={() => toggleSort('listingDate')}>
                    Listing Date <ArrowUpDown size={11} />
                  </button>
                </th>
                <th>Exchange</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((ipo, idx) => (
                <tr key={ipo.id}>
                  <td className={styles.rowIdx}>{idx + 1}</td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <IpoCompanyIdentity ipo={ipo} />
                      {ipo.isDevelopmentFixture && (
                        <div><Badge tone="highlight">Dev Fixture</Badge></div>
                      )}
                    </div>
                  </td>
                  <td className={styles.nowrap}><IpoCategoryBadge category={ipo.category} /></td>
                  <td className={styles.nowrap}><IpoPriceBand priceBand={ipo.priceBand} /></td>
                  <td className={`tabular-nums ${styles.nowrap}`}>{formatCrore(ipo.issueSize)}</td>
                  <td className={styles.nowrap}>
                    {renderSubBar(ipo.subscriptionSummary?.total, maxSub)}
                  </td>
                  <td className={styles.nowrap}>
                    {typeof ipo.listingGainPct === 'number' && Number.isFinite(ipo.listingGainPct) ? (
                      <span className={ipo.listingGainPct >= 0 ? styles.gainPos : styles.gainNeg}>
                        {ipo.listingGainPct >= 0 ? '+' : ''}
                        {ipo.listingGainPct.toFixed(2)}%
                      </span>
                    ) : (
                      <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                    )}
                  </td>
                  <td className={`tabular-nums ${styles.nowrap}`}>
                    <span className={styles.dateCell}>
                      <Calendar size={12} aria-hidden="true" />
                      {formatDateShort(ipo.listingDate)}
                    </span>
                  </td>
                  <td className={styles.nowrap}>{renderExchangeChips(ipo.exchange)}</td>
                  <td className={styles.nowrap} style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <IpoWatchlistButton
                        saved={watchlist.isSaved(ipo.slug)}
                        onToggle={() => watchlist.toggle(ipo.slug, ipo.companyName)}
                        compact
                      />
                      <Link to={`/ipos/${ipo.slug}`} className={styles.viewBtn}>
                        <span>View</span>
                        <ArrowRight size={12} strokeWidth={2.2} />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return (
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th style={{ textAlign: 'center', width: 34 }}>#</th>
              <th>
                <button type="button" className={styles.sortHeader} onClick={() => toggleSort('companyName')}>
                  Company <ArrowUpDown size={11} />
                </button>
              </th>
              <th>Category</th>
              <th>Price Band</th>
              <th>Lot Size</th>
              <th>
                <button type="button" className={styles.sortHeader} onClick={() => toggleSort('issueSize')}>
                  Issue Size <ArrowUpDown size={11} />
                </button>
              </th>
              <th>Subscription</th>
              <th>
                <button type="button" className={styles.sortHeader} onClick={() => toggleSort('openDate')}>
                  Open – Close <ArrowUpDown size={11} />
                </button>
              </th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((ipo, idx) => (
              <tr key={ipo.id}>
                <td className={styles.rowIdx}>{idx + 1}</td>
                <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <IpoCompanyIdentity ipo={ipo} />
                    {ipo.isDevelopmentFixture && (
                      <div><Badge tone="highlight">Dev Fixture</Badge></div>
                    )}
                  </div>
                </td>
                <td className={styles.nowrap}><IpoCategoryBadge category={ipo.category} /></td>
                <td className={styles.nowrap}><IpoPriceBand priceBand={ipo.priceBand} /></td>
                <td className={`tabular-nums ${styles.nowrap}`}>{formatLotSize(ipo.lotSize)}</td>
                <td className={`tabular-nums ${styles.nowrap}`}>{formatCrore(ipo.issueSize)}</td>
                <td className={styles.nowrap}>
                  {renderSubBar(ipo.subscriptionSummary?.total, maxSub)}
                </td>
                <td className={`tabular-nums ${styles.nowrap}`}>
                  <span className={styles.dateCell}>
                    <Calendar size={12} aria-hidden="true" />
                    {formatDateShort(ipo.openDate)} – {formatDateShort(ipo.closeDate)}
                  </span>
                </td>
                <td className={styles.nowrap}><IpoStatusBadge status={ipo.status} /></td>
                <td className={styles.nowrap} style={{ textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <IpoWatchlistButton
                      saved={watchlist.isSaved(ipo.slug)}
                      onToggle={() => watchlist.toggle(ipo.slug, ipo.companyName)}
                      compact
                    />
                    <Link to={`/ipos/${ipo.slug}`} className={styles.viewBtn}>
                      <span>View</span>
                      <ArrowRight size={12} strokeWidth={2.2} />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <motion.div
      className={styles.stack}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      {/* Unified Deep-Emerald Status Strip Bar */}
      <div className={styles.statusStripCard} role="tablist" aria-label="Filter IPOs by lifecycle status">
        {visibleTiles.map((tile, idx) => {
          const active = status === tile.id;
          const count = tabCounts?.[tile.countKey] ?? 0;
          const Icon = tile.icon;
          return (
            <button
              key={tile.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`${styles.tile} ${active ? styles.tileActive : ''} ${idx > 0 && !active ? styles.tileDivider : ''}`}
              onClick={() => updateParam({ status: tile.id })}
            >
              <span className={`${styles.tileIconWrap} ${active ? styles.iconActive : tile.iconClass}`} aria-hidden="true">
                <Icon size={18} strokeWidth={2} />
              </span>
              <span className={styles.tileContent}>
                <span className={styles.tileLabel}>{tile.label}</span>
                <span className={styles.tileCount}>{count}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Primary toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <SearchInput
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search company, symbol, or exchange…"
            aria-label="Search IPOs"
          />
        </div>

        <div className={styles.categoryGroup} role="group" aria-label="IPO category">
          {(['ALL', 'MAINBOARD', 'SME'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`${styles.catBtn} ${category === cat ? styles.catBtnActive : ''}`}
              onClick={() => updateParam({ category: cat })}
            >
              {cat === 'ALL' ? 'All' : cat === 'MAINBOARD' ? 'Mainboard' : 'SME'}
            </button>
          ))}
        </div>

        {status === 'ALL' && (
          <>
            <span className={styles.toolbarDivider} aria-hidden="true" />
            <div className={styles.categoryGroup} role="group" aria-label="Layout view">
              <button
                type="button"
                className={`${styles.catBtn} ${viewMode === 'grouped' ? styles.catBtnActive : ''}`}
                onClick={() => setViewMode('grouped')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Layers size={13} /> Grouped
              </button>
              <button
                type="button"
                className={`${styles.catBtn} ${viewMode === 'table' ? styles.catBtnActive : ''}`}
                onClick={() => setViewMode('table')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <LayoutList size={13} /> Table
              </button>
            </div>
          </>
        )}

        <Button
          variant={showAdvanced ? 'primary' : 'secondary'}
          size="sm"
          leftIcon={<Filter size={13} />}
          onClick={() => setShowAdvanced((v) => !v)}
        >
          Filters
        </Button>

        {items.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download size={13} />}
            onClick={() =>
              downloadCsv(
                `ipovista-ipos-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Company', 'Symbol', 'Exchange', 'Segment', 'Status', 'Price Low', 'Price High', 'Lot Size', 'Issue Size (Cr)', 'Subscription (x)', 'Listing Gain (%)', 'Open Date', 'Close Date', 'Listing Date'],
                items.map((r) => [
                  r.companyName,
                  r.symbol ?? '',
                  r.exchange,
                  r.category,
                  r.status,
                  r.priceBand?.low ?? '',
                  r.priceBand?.high ?? '',
                  r.lotSize ?? '',
                  r.issueSize ?? '',
                  r.subscriptionSummary?.total ?? '',
                  r.listingGainPct ?? '',
                  r.openDate ?? '',
                  r.closeDate ?? '',
                  r.listingDate ?? '',
                ])
              )
            }
          >
            Export CSV
          </Button>
        )}

        {(appliedChips.length > 0 || searchInput || status !== 'ALL') && (
          <Button variant="ghost" size="sm" onClick={clearAllFilters}>
            Clear all
          </Button>
        )}
      </div>

      {/* Advanced filters panel */}
      {showAdvanced && (
        <Card compact>
          <div className={styles.filtersGrid}>
            <Select
              label="Exchange"
              value={exchange}
              onChange={(e) => updateParam({ exchange: e.target.value })}
              options={[
                { value: 'ALL', label: 'All exchanges' },
                { value: 'NSE_BSE', label: 'NSE & BSE' },
                { value: 'NSE', label: 'NSE' },
                { value: 'BSE', label: 'BSE' },
              ]}
            />
            <Input label="Min Price (₹)" type="number" min={0} value={minPrice} onChange={(e) => updateParam({ minPrice: e.target.value || null })} placeholder="e.g. 100" />
            <Input label="Max Price (₹)" type="number" min={0} value={maxPrice} onChange={(e) => updateParam({ maxPrice: e.target.value || null })} placeholder="e.g. 1000" />
            <Input label="Min Issue (₹ Cr)" type="number" min={0} value={minIssueSize} onChange={(e) => updateParam({ minIssueSize: e.target.value || null })} placeholder="e.g. 200" />
            <Input label="Max Issue (₹ Cr)" type="number" min={0} value={maxIssueSize} onChange={(e) => updateParam({ maxIssueSize: e.target.value || null })} placeholder="e.g. 5000" />
            <Input label="Listing From" type="date" value={listingDateFrom} onChange={(e) => updateParam({ listingDateFrom: e.target.value || null })} />
            <Input label="Listing To" type="date" value={listingDateTo} onChange={(e) => updateParam({ listingDateTo: e.target.value || null })} />
            <Select
              label="Sort By"
              value={sortBy}
              onChange={(e) => updateParam({ sortBy: e.target.value }, false)}
              options={[
                { value: 'openDate', label: 'Opening date' },
                { value: 'closeDate', label: 'Closing date' },
                { value: 'listingDate', label: 'Listing date' },
                { value: 'issueSize', label: 'Issue size' },
                { value: 'companyName', label: 'Company name' },
              ]}
            />
          </div>
        </Card>
      )}

      {appliedChips.length > 0 && (
        <div className={styles.chipsRow}>
          {appliedChips.map((chip) => (
            <span key={chip.label} className={styles.chip}>
              {chip.label}
              <button type="button" className={styles.chipClear} onClick={chip.clear} aria-label={`Remove ${chip.label}`}>
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Results */}
      {error ? (
        <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Card compact>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[1, 2, 3, 4].map((n) => <Skeleton key={n} height={44} />)}
          </div>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          title="No IPOs match your filters"
          description={data?.meta?.notice ?? 'Try clearing filters or broadening your search term.'}
          action={<Button variant="secondary" size="sm" onClick={clearAllFilters}>Reset filters</Button>}
        />
      ) : useGrouped ? (
        <div className={styles.groupsStack}>
          {groupedSections.map((sec) => (
            <section key={sec.key} aria-label={sec.title}>
              <div className={styles.groupHeader}>
                <div className={styles.groupTitleWrap}>
                  <span className={styles.groupBar} style={{ background: sec.accentColor }} aria-hidden="true" />
                  <span className={styles.groupTitle}>{sec.title}</span>
                  <span className={styles.groupCount}>{sec.rows.length}</span>
                </div>
                <span className={styles.groupSubtitle}>
                  {sec.key === 'listed' && <span className={styles.liveDotInline} aria-hidden="true" />}
                  {sec.subtitle}
                </span>
              </div>

              <div className={`${styles.tableCard} ${styles.desktopTable}`}>
                {renderTableBlock(sec.rows, sec.key === 'listed' ? 'listed' : 'default')}
              </div>

              <div className={styles.mobileList}>
                {sec.rows.map((ipo) => (
                  <IpoListItem
                    key={ipo.id}
                    ipo={ipo}
                    saved={watchlist.isSaved(ipo.slug)}
                    onToggleWatchlist={() => watchlist.toggle(ipo.slug, ipo.companyName)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <>
          <div className={`${styles.tableCard} ${styles.desktopTable}`}>
            {renderTableBlock(items, status === 'LISTED' ? 'listed' : 'default')}
            {pagination && pagination.totalPages > 1 && (
              <div className={styles.pagination}>
                <span>
                  Page {pagination.page} of {pagination.totalPages} • {pagination.total} record{pagination.total === 1 ? '' : 's'}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => updateParam({ page: String(page - 1) }, false)}>
                    Previous
                  </Button>
                  <Button variant="secondary" size="sm" disabled={page >= pagination.totalPages} onClick={() => updateParam({ page: String(page + 1) }, false)}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className={styles.mobileList}>
            {items.map((ipo) => (
              <IpoListItem
                key={ipo.id}
                ipo={ipo}
                saved={watchlist.isSaved(ipo.slug)}
                onToggleWatchlist={() => watchlist.toggle(ipo.slug, ipo.companyName)}
              />
            ))}
          </div>
        </>
      )}
    </motion.div>
  );
}
