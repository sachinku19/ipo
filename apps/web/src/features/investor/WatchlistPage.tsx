import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { addWatchlist, getWatchlist, removeWatchlist } from '../../services/investorService';
import { Button, Card, EmptyState, Input, PageHeader, Skeleton } from '../../components/ui';

export function WatchlistPage() {
  const qc = useQueryClient();
  const [slug, setSlug] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({ queryKey: ['watchlist'], queryFn: getWatchlist });
  const addMut = useMutation({
    mutationFn: () => addWatchlist({ ipoSlug: slug.trim(), companyName: companyName.trim() || undefined, notes: notes.trim() || undefined }),
    onSuccess: () => {
      setNotes('');
      setSlug('');
      setCompanyName('');
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: ['watchlist'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (e) => setErrorMsg((e as Error).message),
  });
  const delMut = useMutation({
    mutationFn: removeWatchlist,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['watchlist'] }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!slug.trim()) return;
    addMut.mutate();
  };

  const items = query.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="IPO Watchlist"
        description="IPOs you saved for research and quick tracking."
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myIpo }, { label: 'Watchlist' }]}
      />

      <Card compact>
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
          <Input label="IPO Slug" value={slug} onChange={(e) => setSlug(e.target.value)} required />
          <Input label="Company Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
          <Input label="Personal Note" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Check RHP debt ratio" />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={addMut.isPending}>
            {addMut.isPending ? 'Adding…' : 'Add to Watchlist'}
          </Button>
        </form>
        {errorMsg && <p style={{ color: 'var(--color-negative)', fontSize: 12, marginTop: 8 }}>{errorMsg}</p>}
      </Card>

      {query.isLoading ? (
        <Skeleton height={160} />
      ) : items.length === 0 ? (
        <EmptyState title="Watchlist is empty" description="Add an IPO above to start tracking milestones and personal notes." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((w) => (
            <Card key={w.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <Link to={`/ipos/${w.ipoSlug}`} style={{ fontWeight: 600 }}>{w.companyName}</Link>
                  {w.notes && <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{w.notes}</div>}
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  loading={delMut.isPending && delMut.variables === w.id}
                  onClick={() => delMut.mutate(w.id)}
                >
                  <Trash2 size={13} />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
