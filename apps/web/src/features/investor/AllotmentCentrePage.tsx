import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, ExternalLink, ShieldCheck, X } from 'lucide-react';
import type { AllotmentOutcomeRecord } from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoList } from '../../services/ipoService';
import { getAllotmentOverview, recordManualAllotment } from '../../services/investorService';
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, SectionHeader, Select, Skeleton } from '../../components/ui';
import { IpoCompanyLogo } from '../../components/ipo';

export function AllotmentCentrePage() {
  const qc = useQueryClient();
  const [selectedSlug, setSelectedSlug] = useState('custom');
  const [companyName, setCompanyName] = useState('');
  const [ipoSlug, setIpoSlug] = useState('');
  const [outcome, setOutcome] = useState<AllotmentOutcomeRecord['outcome']>('ALLOTTED');
  const [qty, setQty] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const query = useQuery({ queryKey: ['allotment'], queryFn: getAllotmentOverview });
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
    if (match.lotSize) setQty(String(match.lotSize));
  };

  const mut = useMutation({
    mutationFn: () =>
      recordManualAllotment({
        ipoSlug: ipoSlug.trim().toLowerCase(),
        companyName: companyName.trim(),
        outcome,
        allottedQuantity: outcome === 'NOT_ALLOTTED' ? 0 : Number(qty) || null,
        refundStatus: outcome === 'NOT_ALLOTTED' ? 'PENDING' : 'NOT_APPLICABLE',
        dematCreditStatus: outcome === 'ALLOTTED' ? 'PENDING' : 'NOT_APPLICABLE',
      }),
    onSuccess: (res) => {
      setSelectedSlug('custom');
      setCompanyName('');
      setIpoSlug('');
      setQty('');
      notify('ok', `Saved allotment result for ${res.data.companyName}.`);
      void qc.invalidateQueries({ queryKey: ['allotment'] });
    },
    onError: (e) => notify('err', (e as Error).message || 'Could not save allotment result.'),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    mut.mutate();
  };

  const registrars = query.data?.data.registrars ?? [];
  const outcomes = query.data?.data.outcomes ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Allotment Centre"
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Allotment Centre' }]}
        actions={<Badge tone="positive"><ShieldCheck size={12} /> No PAN / OTP stored</Badge>}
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

      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : (
        <Card compact>
          <SectionHeader title="Official Registrar Portals" />
          {query.isLoading ? (
            <Skeleton height={110} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
              {registrars.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{r.name}</div>
                    <p style={{ fontSize: 11.5, color: 'var(--color-text-secondary)', marginTop: 4 }}>{r.availabilityNote}</p>
                  </div>
                  <a href={r.officialPortalUrl} target="_blank" rel="noreferrer" style={{ alignSelf: 'flex-start' }}>
                    <Button variant="secondary" size="sm" rightIcon={<ExternalLink size={12} />}>Open Portal</Button>
                  </a>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Card compact>
        <SectionHeader title="Log Allotment Result" />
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
          <Select
            label="Outcome"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as AllotmentOutcomeRecord['outcome'])}
            options={[
              { value: 'ALLOTTED', label: 'Allotted' },
              { value: 'PARTIALLY_ALLOTTED', label: 'Partially Allotted' },
              { value: 'NOT_ALLOTTED', label: 'Not Allotted' },
              { value: 'PENDING', label: 'Pending' },
            ]}
          />
          <Input label="Shares" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="27" disabled={outcome === 'NOT_ALLOTTED'} />
          <Button type="submit" variant="primary" loading={mut.isPending}>
            {mut.isPending ? 'Saving…' : 'Save Outcome'}
          </Button>
        </form>
      </Card>

      {outcomes.length === 0 ? (
        <EmptyState title="No allotment outcomes recorded" description="Save a result above after checking on the registrar site." />
      ) : (
        <Card compact>
          <SectionHeader title={`Saved Outcomes (${outcomes.length})`} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {outcomes.map((o, idx) => (
              <div
                key={o.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '12px 2px',
                  borderBottom: idx < outcomes.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <IpoCompanyLogo companyName={o.companyName} logoUrl={logoBySlug.get(o.ipoSlug.toLowerCase()) ?? null} size={34} />
                  <div>
                    <Link to={`/ipos/${o.ipoSlug}`} style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                      {o.companyName}
                    </Link>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                      Qty: {o.allottedQuantity ?? '—'} · Refund: {o.refundStatus.replaceAll('_', ' ')}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <Badge tone={o.outcome === 'ALLOTTED' ? 'positive' : o.outcome === 'NOT_ALLOTTED' ? 'negative' : 'accent'}>
                    {o.outcome.replaceAll('_', ' ')}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
