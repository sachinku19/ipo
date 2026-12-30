import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../services/ipoService';
import { addWatchlist, getWatchlist, removeWatchlist } from '../../services/investorService';
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, SectionHeader, Select, Skeleton } from '../../components/ui';
import { IpoCompanyLogo, IpoStatusBadge } from '../../components/ipo';

export function WatchlistPage() {
  const qc = useQueryClient();
  const [selectedSlug, setSelectedSlug] = useState('custom');
  const [slug, setSlug] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [notes, setNotes] = useState('');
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
    mutationFn: () => addWatchlist({ ipoSlug: slug.trim().toLowerCase(), companyName: companyName.trim() || undefined, notes: notes.trim() || undefined }),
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="IPO Watchlist"
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myIpo }, { label: 'Watchlist' }]}
      />

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            border: `1px solid ${feedback.type === 'ok' ? 'var(--color-accent-border)' : 'var(--color-negative-border)'}`,
            background: feedback.type === 'ok' ? 'var(--color-accent-light)' : 'var(--color-negative-soft)',
            color: feedback.type === 'ok' ? 'var(--color-accent)' : 'var(--color-negative)',
            fontSize: 12.5,
            fontWeight: 500,
          }}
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

      <Card compact>
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 10, alignItems: 'end' }}>
          <Select
            label="Pick IPO"
            value={selectedSlug}
            onChange={(e) => handleSelectIpo(e.target.value)}
            options={[
              { value: 'custom', label: 'Custom / manual entry' },
              ...ipoOptions.map((i) => ({ value: i.slug, label: i.companyName })),
            ]}
          />
          <Input label="IPO Slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="company-ipo" required />
          <Input label="Company Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Optional" />
          <Input label="Note" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Check RHP debt ratio" />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={addMut.isPending}>
            {addMut.isPending ? 'Adding…' : 'Add'}
          </Button>
        </form>
      </Card>

      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton height={160} />
      ) : items.length === 0 ? (
        <EmptyState title="Watchlist is empty" description="Pick an IPO above or tap the bookmark icon on any IPO card." />
      ) : (
        <Card compact>
          <SectionHeader title={`Saved IPOs (${items.length})`} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {items.map((w, idx) => {
              const matched = ipoBySlug.get(w.ipoSlug.toLowerCase());
              return (
                <div
                  key={w.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                    padding: '12px 2px',
                    borderBottom: idx < items.length - 1 ? '1px solid var(--color-border)' : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 200px' }}>
                    <IpoCompanyLogo companyName={w.companyName} logoUrl={matched?.logoUrl ?? null} size={34} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Link to={`/ipos/${w.ipoSlug}`} style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                          {w.companyName}
                        </Link>
                        {matched && <IpoStatusBadge status={matched.status} />}
                      </div>
                      {w.notes && <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 2 }}>{w.notes}</div>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Link to={`/ipos/${w.ipoSlug}`}>
                      <Button variant="secondary" size="sm">View</Button>
                    </Link>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={delMut.isPending && delMut.variables === w.id}
                      onClick={() => delMut.mutate(w.id)}
                      aria-label={`Remove ${w.companyName}`}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
