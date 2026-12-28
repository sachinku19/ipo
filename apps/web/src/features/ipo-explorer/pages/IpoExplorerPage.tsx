import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpDown, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../../services/ipoService';
import { useDebounce } from '../../../hooks/useDebounce';
import { useLocalWatchlist } from '../../../hooks/useLocalWatchlist';
import { formatCrore, formatDateShort, formatLotSize } from '../../../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
} from '../../../components/ui';
import {
  DataFreshnessIndicator,
  IpoCategoryBadge,
  IpoCompanyIdentity,
  IpoListItem,
  IpoPriceBand,
  IpoStatusBadge,
  IpoSubscriptionSummary,
  IpoWatchlistButton,
} from '../../../components/ipo';
import styles from './IpoExplorerPage.module.css';

const STATUS_TABS = [
  { id: 'ALL', label: 'All IPOs', countKey: 'all' as const },
  { id: 'UPCOMING', label: 'Upcoming', countKey: 'upcoming' as const },
  { id: 'OPEN', label: 'Open', countKey: 'open' as const },
  { id: 'CLOSED', label: 'Closed', countKey: 'closed' as const },
  { id: 'LISTED', label: 'Listed', countKey: 'listed' as const },
];

export function IpoExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showAdvanced, setShowAdvanced] = useState(false);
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

  const queryParams = {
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
    page,
    limit: 12,
  };

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['ipo-explorer', queryParams],
    queryFn: ({ signal }) => fetchIpoList(queryParams, signal),
    staleTime: 30_000,
    retry: 1,
  });

  const items = data?.data ?? [];
  const pagination = data?.meta?.pagination;
  const tabCounts = data?.meta?.tabCounts;
  const includesDevFixtures = Boolean(data?.meta?.includesDevelopmentFixtures);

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

  return (
    <motion.div
      className={styles.stack}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="IPO Explorer"
        description="Discover, track and understand India's IPO opportunities."
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'IPO Explorer' }]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            leftIcon={<RefreshCw size={14} />}
          >
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />

      <DataFreshnessIndicator
        level={includesDevFixtures ? 'UNVERIFIED_OBSERVATION' : items.length > 0 ? 'VERIFIED_OFFICIAL' : 'UNAVAILABLE'}
        sourceName={
          includesDevFixtures
            ? 'Includes unverified development research fixture'
            : items.length > 0
              ? 'Connected IPO source'
              : 'No official feed connected'
        }
        updatedAt={data?.meta?.timestamp ?? null}
      />

      {/* Status tabs with dynamic counts */}
      <div className={styles.tabsRow} role="tablist" aria-label="IPO status tabs">
        {STATUS_TABS.map((tab) => {
          const active = status === tab.id;
          const count = tabCounts?.[tab.countKey] ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`${styles.tabBtn} ${active ? styles.tabBtnActive : ''}`}
              onClick={() => updateParam({ status: tab.id })}
            >
              <span>{tab.label}</span>
              <span className={`${styles.tabCount} ${active ? styles.tabCountActive : ''}`}>{count}</span>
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
            placeholder="Search company, symbol, exchange..."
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

        <Button
          variant={showAdvanced ? 'primary' : 'secondary'}
          size="sm"
          leftIcon={<SlidersHorizontal size={14} />}
          onClick={() => setShowAdvanced((v) => !v)}
        >
          Filters
        </Button>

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
            <Input
              label="Min Price (₹)"
              type="number"
              min={0}
              value={minPrice}
              onChange={(e) => updateParam({ minPrice: e.target.value || null })}
              placeholder="e.g. 100"
            />
            <Input
              label="Max Price (₹)"
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => updateParam({ maxPrice: e.target.value || null })}
              placeholder="e.g. 1000"
            />
            <Input
              label="Min Issue (₹ Cr)"
              type="number"
              min={0}
              value={minIssueSize}
              onChange={(e) => updateParam({ minIssueSize: e.target.value || null })}
              placeholder="e.g. 200"
            />
            <Input
              label="Max Issue (₹ Cr)"
              type="number"
              min={0}
              value={maxIssueSize}
              onChange={(e) => updateParam({ maxIssueSize: e.target.value || null })}
              placeholder="e.g. 5000"
            />
            <Input
              label="Listing From"
              type="date"
              value={listingDateFrom}
              onChange={(e) => updateParam({ listingDateFrom: e.target.value || null })}
            />
            <Input
              label="Listing To"
              type="date"
              value={listingDateTo}
              onChange={(e) => updateParam({ listingDateTo: e.target.value || null })}
            />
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
          action={
            <Button variant="secondary" size="sm" onClick={clearAllFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <Card compact className={styles.desktopTable}>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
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
                    <th>
                      <button type="button" className={styles.sortHeader} onClick={() => toggleSort('openDate')}>
                        Open <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className={styles.sortHeader} onClick={() => toggleSort('closeDate')}>
                        Close <ArrowUpDown size={11} />
                      </button>
                    </th>
                    <th>Subscription</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((ipo) => (
                    <tr key={ipo.id}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <IpoCompanyIdentity ipo={ipo} />
                          {ipo.isDevelopmentFixture && (
                            <div><Badge tone="highlight">Dev Fixture • Reported</Badge></div>
                          )}
                        </div>
                      </td>
                      <td><IpoCategoryBadge category={ipo.category} /></td>
                      <td><IpoPriceBand priceBand={ipo.priceBand} /></td>
                      <td className="tabular-nums">{formatLotSize(ipo.lotSize)}</td>
                      <td className="tabular-nums">{formatCrore(ipo.issueSize)}</td>
                      <td className="tabular-nums">{formatDateShort(ipo.openDate)}</td>
                      <td className="tabular-nums">{formatDateShort(ipo.closeDate)}</td>
                      <td><IpoSubscriptionSummary subscription={ipo.subscriptionSummary} /></td>
                      <td><IpoStatusBadge status={ipo.status} /></td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <IpoWatchlistButton
                            saved={watchlist.isSaved(ipo.slug)}
                            onToggle={() => watchlist.toggle(ipo.slug, ipo.companyName)}
                            compact
                          />
                          <Link to={`/ipos/${ipo.slug}`}>
                            <Button variant="secondary" size="sm">View</Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination && (
              <div className={styles.pagination}>
                <span>
                  Page {pagination.page} of {Math.max(1, pagination.totalPages)} • {pagination.total} record{pagination.total === 1 ? '' : 's'}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => updateParam({ page: String(page - 1) }, false)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => updateParam({ page: String(page + 1) }, false)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Mobile card list (zero horizontal page overflow) */}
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
