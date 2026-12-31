import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown,
  Check,
  Download,
  ExternalLink,
  Layers,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { fetchIpoList } from '../../services/ipoService';
import { addWatchlist, getWatchlist, removeWatchlist } from '../../services/investorService';
import {
  formatCrore,
  formatExchange,
  formatPriceBand,
  formatStatusLabel,
  formatSubscription,
} from '../../lib/format';
import { Button, EmptyState, ErrorState, Input, Select, Skeleton } from '../../components/ui';
import { downloadCsv } from '../../lib/csvExport';
import { IpoCompanyLogo } from '../../components/ipo';
import styles from './WatchlistPage.module.css';

type StatusFilter = 'ALL' | 'OPEN' | 'LISTED';
type SortMode = 'recent' | 'name' | 'size';

export function WatchlistPage() {
  const qc = useQueryClient();
  const [selectedSlug, setSelectedSlug] = useState('custom');
  const [slug, setSlug] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [notes, setNotes] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({ queryKey: ['watchlist'], queryFn: getWatchlist });
  const iposQuery = useQuery({
    queryKey: ['portfolio-ipo-picker'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }),
    staleTime: 5 * 60_000,
  });

  const ipoOptions = iposQuery.data?.data ?? [];
  const ipoBySlug = useMemo(
    () => new Map(ipoOptions.map((i) => [i.slug.toLowerCase(), i])),
    [ipoOptions]
  );

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') window.setTimeout(() => setFeedback(null), 3000);
  };

  const handleSelectIpo = (val: string) => {
    setSelectedSlug(val);
    if (val === 'custom') return;
    const match = ipoOptions.find((i) => i.slug === val);
    if (!match) return;
    setSlug(match.slug);
    setCompanyName(match.companyName);
  };

  const addMut = useMutation({
    mutationFn: () =>
      addWatchlist({
        ipoSlug: slug.trim().toLowerCase(),
        companyName: companyName.trim() || undefined,
        notes: notes.trim() || undefined,
      }),
    onSuccess: (res) => {
      setSelectedSlug('custom');
      setNotes('');
      setSlug('');
      setCompanyName('');
      notify('ok', `Added ${res.data.companyName} to watchlist.`);
      void qc.invalidateQueries({ queryKey: ['watchlist'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not add to watchlist.'),
  });

  const delMut = useMutation({
    mutationFn: removeWatchlist,
    onSuccess: () => {
      notify('ok', 'Removed from watchlist.');
      void qc.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not remove item.'),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!slug.trim()) return;
    setFeedback(null);
    addMut.mutate();
  };

  const items = query.data?.data ?? [];

  const counts = useMemo(() => {
    let open = 0;
    let listed = 0;
    for (const w of items) {
      const m = ipoBySlug.get(w.ipoSlug.toLowerCase());
      if (m?.status === 'OPEN') open += 1;
      if (m?.status === 'LISTED') listed += 1;
    }
    return { all: items.length, open, listed };
  }, [items, ipoBySlug]);

  const visibleItems = useMemo(() => {
    const filtered = items.filter((w) => {
      if (statusFilter === 'ALL') return true;
      const m = ipoBySlug.get(w.ipoSlug.toLowerCase());
      return m?.status === statusFilter;
    });
    if (sortMode === 'name') {
      return [...filtered].sort((a, b) => a.companyName.localeCompare(b.companyName));
    }
    if (sortMode === 'size') {
      return [...filtered].sort((a, b) => {
        const sa = ipoBySlug.get(a.ipoSlug.toLowerCase())?.issueSize ?? 0;
        const sb = ipoBySlug.get(b.ipoSlug.toLowerCase())?.issueSize ?? 0;
        return sb - sa;
      });
    }
    return filtered;
  }, [items, statusFilter, sortMode, ipoBySlug]);

  return (
    <div className={styles.stack}>
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`${styles.feedback} ${feedback.type === 'ok' ? styles.feedbackOk : styles.feedbackErr}`}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {feedback.type === 'ok' && <Check size={14} />}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'flex' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Add IPO to Watchlist */}
      <section className={styles.sectionCard} aria-label="Add IPO to Watchlist">
        <div className={styles.cardHeadLeft}>
          <span className={styles.plusBadge} aria-hidden="true">
            <Plus size={18} strokeWidth={2.4} />
          </span>
          <div>
            <h2 className={styles.cardTitle}>Add IPO to Watchlist</h2>
            <p className={styles.cardSub}>Add an IPO you want to track with a custom note.</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className={styles.formGrid}>
          <Select
            label="Pick IPO"
            value={selectedSlug}
            onChange={(e) => handleSelectIpo(e.target.value)}
            options={[
              { value: 'custom', label: 'Custom / manual entry' },
              ...ipoOptions.map((i) => ({ value: i.slug, label: i.companyName })),
            ]}
          />
          <Input
            label="IPO Slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="company-ipo"
            required
          />
          <Input
            label="Company Name"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Company name"
          />
          <Input
            label="Note (Optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Check RHP debt ratio"
          />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={addMut.isPending}>
            {addMut.isPending ? 'Adding…' : 'Add to Watchlist'}
          </Button>
        </form>
      </section>

      {/* Saved IPOs Table */}
      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton height={180} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Watchlist is empty"
          description="Pick an IPO above or tap the bookmark icon on any IPO card."
        />
      ) : (
        <section className={styles.tableCard} aria-label="Saved IPOs">
          <div className={styles.tableHeader}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
              <Layers size={18} color="var(--color-positive)" strokeWidth={2.1} aria-hidden="true" />
              <h2 className={styles.cardTitle}>Saved IPOs ({items.length})</h2>
            </div>

            <div className={styles.controlsRight}>
              <div className={styles.pillsGroup} role="group" aria-label="Filter saved IPOs">
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className={`${styles.pill} ${statusFilter === 'ALL' ? styles.pillActive : ''}`}
                >
                  All ({counts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('OPEN')}
                  className={`${styles.pill} ${statusFilter === 'OPEN' ? styles.pillActive : ''}`}
                >
                  Open ({counts.open})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('LISTED')}
                  className={`${styles.pill} ${statusFilter === 'LISTED' ? styles.pillActive : ''}`}
                >
                  Listed ({counts.listed})
                </button>
              </div>

              <label className={styles.sortWrap}>
                <ArrowUpDown size={12} aria-hidden="true" />
                <select
                  className={styles.sortSelect}
                  aria-label="Sort watchlist"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                >
                  <option value="recent">Recently Added</option>
                  <option value="name">Name A–Z</option>
                  <option value="size">Issue Size</option>
                </select>
              </label>

              {visibleItems.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download size={13} />}
                  onClick={() =>
                    downloadCsv(
                      `ipovista-watchlist-${new Date().toISOString().slice(0, 10)}.csv`,
                      ['Company', 'Slug', 'Status', 'Issue Size (Cr)', 'Price Band', 'Subscription', 'Note'],
                      visibleItems.map((w) => {
                        const ipo = ipoBySlug.get(w.ipoSlug.toLowerCase());
                        return [
                          w.companyName,
                          w.ipoSlug,
                          ipo?.status ?? '',
                          ipo?.issueSize ?? '',
                          ipo ? formatPriceBand(ipo.priceBand) : '',
                          ipo ? formatSubscription(ipo.subscriptionSummary?.total) : '',
                          w.notes ?? '',
                        ];
                      })
                    )
                  }
                >
                  CSV
                </Button>
              )}
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'center', width: 34 }}>#</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Issue Size</th>
                  <th>Price Band</th>
                  <th>Subscription</th>
                  <th>Listing Gain</th>
                  <th>My Note</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((w, idx) => {
                  const matched = ipoBySlug.get(w.ipoSlug.toLowerCase());
                  const statusCls =
                    matched?.status === 'OPEN'
                      ? styles.statusOpen
                      : matched?.status === 'LISTED'
                        ? styles.statusListed
                        : styles.statusOther;
                  const subVal = matched?.subscriptionSummary?.total ?? null;
                  const gain = matched?.listingGainPct ?? null;

                  return (
                    <tr key={w.id}>
                      <td className={styles.idxCell}>{idx + 1}</td>
                      <td>
                        <div className={styles.companyCell}>
                          <IpoCompanyLogo
                            companyName={w.companyName}
                            logoUrl={matched?.logoUrl ?? null}
                            size={34}
                          />
                          <div>
                            <Link to={`/ipos/${w.ipoSlug}`} className={styles.companyName}>
                              {w.companyName}
                            </Link>
                            <div className={styles.companyEx}>
                              {matched ? formatExchange(matched.exchange) : 'NSE / BSE'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {matched ? (
                          <span className={`${styles.statusDotPill} ${statusCls}`}>
                            <span className={styles.statusDot} aria-hidden="true" />
                            {formatStatusLabel(matched.status)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {matched ? formatCrore(matched.issueSize) : '—'}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {matched ? formatPriceBand(matched.priceBand) : '—'}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: subVal !== null ? 700 : 400, color: subVal !== null ? 'var(--color-positive)' : 'var(--color-text-muted)' }}>
                        {subVal !== null ? formatSubscription(subVal) : '—'}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {typeof gain === 'number' && Number.isFinite(gain) ? (
                          <span className={`${styles.gainPill} ${gain >= 0 ? styles.gainPos : styles.gainNeg}`}>
                            {gain >= 0 ? '+' : ''}
                            {gain.toFixed(2)}%
                          </span>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                        )}
                      </td>
                      <td>
                        {w.notes ? (
                          <span className={styles.noteCell} title={w.notes}>
                            <StickyNote size={13} color="var(--color-highlight)" style={{ flexShrink: 0 }} aria-hidden="true" />
                            <span className={styles.noteText}>{w.notes}</span>
                          </span>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div className={styles.actionsCell}>
                          <Link to={`/ipos/${w.ipoSlug}`} className={styles.viewLink}>
                            View <ExternalLink size={11} aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            className={styles.delBtn}
                            disabled={delMut.isPending && delMut.variables === w.id}
                            onClick={() => delMut.mutate(w.id)}
                            aria-label={`Remove ${w.companyName}`}
                            title="Remove from watchlist"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
