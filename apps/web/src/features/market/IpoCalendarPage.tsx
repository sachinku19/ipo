import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ExternalLink } from 'lucide-react';
import { fetchIpoList } from '../../services/ipoService';
import { formatDateShort } from '../../lib/format';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui';

type EventKind = 'ALL' | 'OPEN' | 'CLOSE' | 'ALLOTMENT' | 'REFUND' | 'LISTING';

interface CalendarEvent {
  id: string;
  date: string;
  kind: Exclude<EventKind, 'ALL'>;
  label: string;
  companyName: string;
  slug: string;
  category: 'MAINBOARD' | 'SME';
  status: string;
}

const KIND_TONE: Record<Exclude<EventKind, 'ALL'>, 'positive' | 'negative' | 'highlight' | 'accent' | 'neutral'> = {
  OPEN: 'positive',
  CLOSE: 'highlight',
  ALLOTMENT: 'accent',
  REFUND: 'neutral',
  LISTING: 'positive',
};

export function IpoCalendarPage() {
  const [filter, setFilter] = useState<EventKind>('ALL');
  const query = useQuery({
    queryKey: ['ipo-calendar-records'],
    queryFn: () => fetchIpoList({ page: 1, limit: 100, sortBy: 'openDate', sortOrder: 'desc' }),
  });

  const events = useMemo(() => {
    const out: CalendarEvent[] = [];
    for (const ipo of query.data?.data ?? []) {
      const push = (kind: Exclude<EventKind, 'ALL'>, label: string, date: string | null) => {
        if (!date) return;
        out.push({
          id: `${ipo.slug}-${kind}`,
          date,
          kind,
          label,
          companyName: ipo.companyName,
          slug: ipo.slug,
          category: ipo.category,
          status: ipo.status,
        });
      };
      push('OPEN', 'Bidding Opens', ipo.openDate);
      push('CLOSE', 'Bidding Closes', ipo.closeDate);
      push('ALLOTMENT', 'Allotment Finalized', ipo.allotmentDate);
      push('REFUND', 'Refund / Demat Credit', ipo.dematRefundDate);
      push('LISTING', 'Stock Exchange Listing', ipo.listingDate);
    }
    const filtered = filter === 'ALL' ? out : out.filter((e) => e.kind === filter);
    return filtered.sort((a, b) => b.date.localeCompare(a.date));
  }, [query.data?.data, filter]);

  if (query.isError) {
    return <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="IPO Calendar"
        description="Chronological schedule of bidding opens, closes, allotments, refunds, and listings derived strictly from loaded IPO records."
      />

      <Card compact>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(['ALL', 'OPEN', 'CLOSE', 'ALLOTMENT', 'REFUND', 'LISTING'] as EventKind[]).map((k) => (
            <Button
              key={k}
              size="sm"
              variant={filter === k ? 'primary' : 'secondary'}
              onClick={() => setFilter(k)}
            >
              {k === 'ALL' ? 'All Events' : k}
            </Button>
          ))}
        </div>
      </Card>

      {query.isLoading ? (
        <Skeleton height={240} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={24} color="var(--color-text-muted)" />}
          title="No IPO calendar milestones found"
          description="Publish IPOs with official dates via Admin PDF → IPO Studio or connect a live provider to populate the calendar."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {events.map((ev) => (
            <Card key={ev.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 108, fontWeight: 700, fontSize: 13, fontVariantNumeric: 'tabular-nums', color: 'var(--color-accent)' }}>
                    {formatDateShort(ev.date)}
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                      {ev.companyName}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                      <Badge tone={KIND_TONE[ev.kind]}>{ev.label}</Badge>
                      <Badge tone="neutral">{ev.category}</Badge>
                      <Badge tone="neutral">{ev.status}</Badge>
                    </div>
                  </div>
                </div>
                <Link to={`/ipos/${ev.slug}`}>
                  <Button variant="secondary" size="sm" rightIcon={<ExternalLink size={12} />}>
                    View IPO
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
