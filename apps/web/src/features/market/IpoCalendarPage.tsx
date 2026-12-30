import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { IpoRecord } from '@ipovista/shared-types';
import { fetchIpoList } from '../../services/ipoService';
import {
  formatCrore,
  formatExchange,
  formatPriceBand,
  formatSubscription,
} from '../../lib/format';
import { IpoCompanyLogo, IpoStatusBadge } from '../../components/ipo';
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import styles from './IpoCalendarPage.module.css';

type EventKind = 'ALL' | 'OPEN' | 'CLOSE' | 'ALLOTMENT' | 'REFUND' | 'LISTING';
type PeriodMode = 'ALL' | 'MONTH' | 'UPCOMING';

interface CalendarEvent {
  id: string;
  isoDate: string; // YYYY-MM-DD
  kind: Exclude<EventKind, 'ALL'>;
  label: string;
  ipo: IpoRecord;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const KIND_META: Record<
  Exclude<EventKind, 'ALL'>,
  { label: string; color: string; tintClass: string; pillClass: string; dayClass: string }
> = {
  OPEN: {
    label: 'Open',
    color: 'var(--color-positive)',
    tintClass: styles.tintOpen,
    pillClass: styles.kindOpen,
    dayClass: styles.dayHasOpen,
  },
  CLOSE: {
    label: 'Close',
    color: 'var(--color-info)',
    tintClass: styles.tintClose,
    pillClass: styles.kindClose,
    dayClass: styles.dayHasClose,
  },
  ALLOTMENT: {
    label: 'Allotment',
    color: 'var(--color-highlight)',
    tintClass: styles.tintAllotment,
    pillClass: styles.kindAllotment,
    dayClass: styles.dayHasAllotment,
  },
  REFUND: {
    label: 'Refund',
    color: '#8b5cf6',
    tintClass: styles.tintRefund,
    pillClass: styles.kindRefund,
    dayClass: styles.dayHasRefund,
  },
  LISTING: {
    label: 'Listing',
    color: 'var(--color-negative)',
    tintClass: styles.tintListing,
    pillClass: styles.kindListing,
    dayClass: styles.dayHasListing,
  },
};

function toDateKey(raw: string): string {
  return raw.slice(0, 10);
}

function splitDateBadge(iso: string): { day: string; monthYear: string } {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return { day: iso, monthYear: '' };
  return {
    day: String(d).padStart(2, '0'),
    monthYear: `${MONTH_SHORT[m - 1] ?? ''} ${y}`,
  };
}

export function IpoCalendarPage() {
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [now]);

  const [filter, setFilter] = useState<EventKind>('ALL');
  const [period, setPeriod] = useState<PeriodMode>('ALL');
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth()); // 0-indexed
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['ipo-calendar-records'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }),
  });

  const allEvents = useMemo(() => {
    const out: CalendarEvent[] = [];
    for (const ipo of query.data?.data ?? []) {
      const push = (kind: Exclude<EventKind, 'ALL'>, label: string, date: string | null) => {
        if (!date) return;
        out.push({
          id: `${ipo.slug}-${kind}`,
          isoDate: toDateKey(date),
          kind,
          label,
          ipo,
        });
      };
      push('OPEN', 'Open', ipo.openDate);
      push('CLOSE', 'Close', ipo.closeDate);
      push('ALLOTMENT', 'Allotment', ipo.allotmentDate);
      push('REFUND', 'Refund', ipo.dematRefundDate);
      push('LISTING', 'Listing', ipo.listingDate);
    }
    return out.sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  }, [query.data?.data]);

  // Map day ISO -> primary event kind for calendar dots/highlighting
  const dayPrimaryKind = useMemo(() => {
    const map = new Map<string, Exclude<EventKind, 'ALL'>>();
    for (const ev of allEvents) {
      if (filter !== 'ALL' && ev.kind !== filter) continue;
      if (!map.has(ev.isoDate)) map.set(ev.isoDate, ev.kind);
    }
    return map;
  }, [allEvents, filter]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const visibleEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      if (filter !== 'ALL' && ev.kind !== filter) return false;
      if (selectedDay) return ev.isoDate === selectedDay;
      if (period === 'MONTH') return ev.isoDate.startsWith(monthPrefix);
      if (period === 'UPCOMING') return ev.isoDate >= todayIso;
      return true;
    });
  }, [allEvents, filter, selectedDay, period, monthPrefix, todayIso]);

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDay(null);
  };

  if (query.isError) {
    return <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />;
  }

  return (
    <div className={styles.layout}>
      {/* Left Interactive Calendar + Legend */}
      <aside className={styles.sidebar} aria-label="IPO Event Calendar">
        <div className={styles.monthHeader}>
          <button
            type="button"
            className={styles.monthNavBtn}
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>
          <span className={styles.monthTitle}>
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            className={styles.monthNavBtn}
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div>
          <div className={styles.weekdays}>
            {WEEKDAYS.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>
          <div className={styles.daysGrid}>
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <span key={`empty-${i}`} className={styles.dayEmpty} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const iso = `${monthPrefix}-${String(day).padStart(2, '0')}`;
              const kind = dayPrimaryKind.get(iso);
              const isSelected = selectedDay === iso;
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDay((prev) => (prev === iso ? null : iso))}
                  className={`${styles.dayCell} ${kind ? KIND_META[kind].dayClass : ''} ${isSelected ? styles.daySelected : ''} ${isToday && !isSelected ? styles.dayToday : ''}`}
                  aria-label={`${day} ${MONTH_NAMES[viewMonth]} ${viewYear}${kind ? ` (${KIND_META[kind].label})` : ''}`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.legendBlock}>
          <span className={styles.legendTitle}>Event Legend</span>
          <div className={styles.legendGrid}>
            {(['OPEN', 'CLOSE', 'ALLOTMENT', 'REFUND', 'LISTING'] as const).map((k) => (
              <span key={k} className={styles.legendItem}>
                <span className={styles.legendDot} style={{ background: KIND_META[k].color }} aria-hidden="true" />
                <span>{KIND_META[k].label}</span>
              </span>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Filters & Event Rows */}
      <main className={styles.mainPanel}>
        <div className={styles.filterBar}>
          <div className={styles.pillsRow} role="group" aria-label="Filter by event type">
            {(['ALL', 'OPEN', 'CLOSE', 'ALLOTMENT', 'REFUND', 'LISTING'] as EventKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`${styles.pill} ${filter === k ? styles.pillActive : ''}`}
              >
                {k === 'ALL' ? 'All Events' : KIND_META[k].label}
              </button>
            ))}
            {selectedDay && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<X size={12} />}
                onClick={() => setSelectedDay(null)}
              >
                {selectedDay}
              </Button>
            )}
          </div>

          <label className={styles.periodWrap}>
            <CalendarDays size={14} aria-hidden="true" />
            <select
              className={styles.periodSelect}
              aria-label="Filter by date range"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as PeriodMode);
                setSelectedDay(null);
              }}
            >
              <option value="ALL">All Dates</option>
              <option value="MONTH">This Month</option>
              <option value="UPCOMING">Upcoming</option>
            </select>
          </label>
        </div>

        {query.isLoading ? (
          <div className={styles.eventsStack}>
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} height={68} />
            ))}
          </div>
        ) : visibleEvents.length === 0 ? (
          <EmptyState
            icon={<CalendarDays size={24} color="var(--color-text-muted)" />}
            title="No IPO calendar milestones found"
            description="Try selecting All Dates or clearing the active day filter."
            action={
              (selectedDay || period !== 'ALL' || filter !== 'ALL') ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSelectedDay(null);
                    setPeriod('ALL');
                    setFilter('ALL');
                  }}
                >
                  Show All Events
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={styles.eventsStack}>
            {visibleEvents.map((ev) => {
              const meta = KIND_META[ev.kind];
              const badge = splitDateBadge(ev.isoDate);
              const subVal = ev.ipo.subscriptionSummary?.total ?? null;
              return (
                <article key={ev.id} className={styles.eventCard}>
                  <div className={`${styles.dateBlock} ${meta.tintClass}`}>
                    <span className={styles.dateDay}>{badge.day}</span>
                    <span className={styles.dateMonth}>{badge.monthYear}</span>
                  </div>

                  <div className={styles.identity}>
                    <IpoCompanyLogo companyName={ev.ipo.companyName} logoUrl={ev.ipo.logoUrl} size={36} />
                    <div className={styles.identityText}>
                      <Link to={`/ipos/${ev.ipo.slug}`} className={styles.companyName}>
                        {ev.ipo.companyName}
                      </Link>
                      <div className={styles.metaRow}>
                        <span>
                          {formatExchange(ev.ipo.exchange)} · {ev.ipo.category === 'SME' ? 'SME' : 'Mainboard'}
                        </span>
                        <span className={`${styles.kindPill} ${meta.pillClass}`}>{meta.label}</span>
                        <IpoStatusBadge status={ev.ipo.status} />
                      </div>
                    </div>
                  </div>

                  <div className={styles.metricCell}>
                    <span className={styles.metricLabel}>Price Band</span>
                    <span className={styles.metricVal}>{formatPriceBand(ev.ipo.priceBand)}</span>
                  </div>

                  <div className={styles.metricCell}>
                    <span className={styles.metricLabel}>Issue Size</span>
                    <span className={styles.metricVal}>{formatCrore(ev.ipo.issueSize)}</span>
                  </div>

                  <div className={styles.metricCell}>
                    <span className={styles.metricLabel}>Subscription</span>
                    <span className={`${styles.metricVal} ${subVal !== null ? styles.metricValPos : ''}`}>
                      {subVal !== null ? formatSubscription(subVal) : '—'}
                    </span>
                  </div>

                  <Link to={`/ipos/${ev.ipo.slug}`} className={styles.viewBtn}>
                    View IPO <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
