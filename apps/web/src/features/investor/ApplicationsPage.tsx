import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, Plus, X } from 'lucide-react';
import type { ApplicationStatus } from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../services/ipoService';
import {
  createApplication,
  getApplications,
  transitionApplication,
} from '../../services/investorService';
import { formatInr } from '../../lib/format';
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, SectionHeader, Select, Skeleton } from '../../components/ui';
import { IpoCompanyLogo } from '../../components/ipo';

export function ApplicationsPage() {
  const qc = useQueryClient();
  const [selectedSlug, setSelectedSlug] = useState('custom');
  const [companyName, setCompanyName] = useState('');
  const [ipoSlug, setIpoSlug] = useState('');
  const [lots, setLots] = useState('1');
  const [lotSize, setLotSize] = useState('');
  const [price, setPrice] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({ queryKey: ['applications'], queryFn: getApplications });
  const iposQuery = useQuery({
    queryKey: ['portfolio-ipo-picker'],
    queryFn: () => fetchIpoList({ page: 1, limit: 50, sortBy: 'openDate', sortOrder: 'desc' }),
    staleTime: 5 * 60_000,
  });

  const ipoOptions = iposQuery.data?.data ?? [];
  const logoBySlug = useMemo(
    () => new Map(ipoOptions.map((i) => [i.slug.toLowerCase(), i.logoUrl ?? null])),
    [ipoOptions]
  );

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') window.setTimeout(() => setFeedback(null), 3000);
  };

  const handleSelectIpo = (slug: string) => {
    setSelectedSlug(slug);
    if (slug === 'custom') return;
    const match = ipoOptions.find((i) => i.slug === slug);
    if (!match) return;
    setCompanyName(match.companyName);
    setIpoSlug(match.slug);
    if (match.lotSize) setLotSize(String(match.lotSize));
    if (match.priceBand?.high) setPrice(String(match.priceBand.high));
  };

  const createMut = useMutation({
    mutationFn: () =>
      createApplication({
        ipoSlug: ipoSlug.trim().toLowerCase(),
        companyName: companyName.trim(),
        applicationDate: new Date().toISOString().slice(0, 10),
        category: 'RETAIL',
        lots: Number(lots),
        lotSize: Number(lotSize),
        appliedPrice: Number(price),
        initialStatus: 'SUBMITTED',
      }),
    onSuccess: (res) => {
      setSelectedSlug('custom');
      setCompanyName('');
      setIpoSlug('');
      setLots('1');
      setLotSize('');
      setPrice('');
      notify('ok', `Saved application for ${res.data.companyName}.`);
      void qc.invalidateQueries({ queryKey: ['applications'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not save application.'),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, next }: { id: string; next: ApplicationStatus }) => transitionApplication(id, next),
    onSuccess: () => {
      notify('ok', 'Status updated.');
      void qc.invalidateQueries({ queryKey: ['applications'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not update status.'),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    createMut.mutate();
  };

  const apps = query.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="My Applications"
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Applications' }]}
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
        <SectionHeader title="Record Application" />
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: 10, alignItems: 'end' }}>
          <Select
            label="Pick IPO"
            value={selectedSlug}
            onChange={(e) => handleSelectIpo(e.target.value)}
            options={[
              { value: 'custom', label: 'Custom / manual entry' },
              ...ipoOptions.map((i) => ({ value: i.slug, label: i.companyName })),
            ]}
          />
          <Input label="Company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company name" required />
          <Input label="IPO Slug" value={ipoSlug} onChange={(e) => setIpoSlug(e.target.value)} placeholder="company-ipo" required />
          <Input label="Lots" type="number" min={1} value={lots} onChange={(e) => setLots(e.target.value)} required />
          <Input label="Lot Size" type="number" min={1} value={lotSize} onChange={(e) => setLotSize(e.target.value)} placeholder="27" required />
          <Input label="Price (₹)" type="number" min={0.01} step="any" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="539" required />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={createMut.isPending}>
            {createMut.isPending ? 'Saving…' : 'Add'}
          </Button>
        </form>
      </Card>

      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton height={160} />
      ) : apps.length === 0 ? (
        <EmptyState title="No applications recorded" description="Pick an IPO above to track lots and allotment status." />
      ) : (
        <Card compact>
          <SectionHeader title={`Tracked (${apps.length})`} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {apps.map((a, idx) => (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '12px 2px',
                  borderBottom: idx < apps.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 200px' }}>
                  <IpoCompanyLogo companyName={a.companyName} logoUrl={logoBySlug.get(a.ipoSlug.toLowerCase()) ?? null} size={34} />
                  <div style={{ minWidth: 0 }}>
                    <Link to={`/ipos/${a.ipoSlug}`} style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                      {a.companyName}
                    </Link>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                      {a.lots} lot × {a.lotSize} @ ₹{a.appliedPrice} · <strong>{formatInr(a.totalAmount)}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Badge tone={a.status === 'ALLOTTED' || a.status === 'LISTED' ? 'positive' : a.status === 'NOT_ALLOTTED' || a.status === 'CANCELLED' ? 'negative' : 'accent'}>
                    {a.status.replaceAll('_', ' ')}
                  </Badge>
                  <Select
                    aria-label="Update status"
                    disabled={statusMut.isPending && statusMut.variables?.id === a.id}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) statusMut.mutate({ id: a.id, next: e.target.value as ApplicationStatus });
                    }}
                    options={[
                      { value: '', label: 'Update…' },
                      { value: 'SUBMITTED', label: 'Submitted' },
                      { value: 'MANDATE_PENDING', label: 'Mandate pending' },
                      { value: 'MANDATE_APPROVED', label: 'Mandate approved' },
                      { value: 'ALLOTMENT_PENDING', label: 'Allotment pending' },
                      { value: 'ALLOTTED', label: 'Allotted' },
                      { value: 'NOT_ALLOTTED', label: 'Not allotted' },
                      { value: 'REFUNDED', label: 'Refunded' },
                      { value: 'LISTED', label: 'Listed' },
                      { value: 'CANCELLED', label: 'Cancelled' },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
