import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import type { AllotmentOutcomeRecord } from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import { getAllotmentOverview, recordManualAllotment } from '../../services/investorService';
import { Badge, Button, Card, EmptyState, Input, PageHeader, SectionHeader, Select } from '../../components/ui';

export function AllotmentCentrePage() {
  const qc = useQueryClient();
  const [companyName, setCompanyName] = useState('Anjali Labtech');
  const [ipoSlug, setIpoSlug] = useState('anjali-labtech-ipo');
  const [outcome, setOutcome] = useState<AllotmentOutcomeRecord['outcome']>('ALLOTTED');
  const [qty, setQty] = useState('27');

  const query = useQuery({ queryKey: ['allotment'], queryFn: getAllotmentOverview });
  const mut = useMutation({
    mutationFn: () =>
      recordManualAllotment({
        ipoSlug: ipoSlug.trim(),
        companyName: companyName.trim(),
        outcome,
        allottedQuantity: outcome === 'NOT_ALLOTTED' ? 0 : Number(qty) || null,
        refundStatus: outcome === 'NOT_ALLOTTED' ? 'PENDING' : 'NOT_APPLICABLE',
        dematCreditStatus: outcome === 'ALLOTTED' ? 'PENDING' : 'NOT_APPLICABLE',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['allotment'] }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    mut.mutate();
  };

  const registrars = query.data?.data.registrars ?? [];
  const outcomes = query.data?.data.outcomes ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="Allotment Centre"
        description="Official registrar portals and personal allotment tracking."
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Allotment Centre' }]}
        actions={<Badge tone="positive"><ShieldCheck size={12} /> No PAN / OTP Storage</Badge>}
      />

      <Card>
        <SectionHeader title="Official Registrar Portals" subtitle="Check your status directly on the authorized registrar website." />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 12 }}>
          {registrars.map((r) => (
            <div key={r.id} style={{ padding: 12, borderRadius: 10, background: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{r.name}</div>
              <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', margin: '6px 0 10px' }}>{r.availabilityNote}</p>
              <a href={r.officialPortalUrl} target="_blank" rel="noreferrer">
                <Button variant="secondary" size="sm" rightIcon={<ExternalLink size={12} />}>Open Portal</Button>
              </a>
            </div>
          ))}
        </div>
      </Card>

      <Card compact>
        <SectionHeader title="Log Allotment Result" subtitle="Save your allotment status after checking the registrar portal." />
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
          <Input label="Company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
          <Input label="IPO Slug" value={ipoSlug} onChange={(e) => setIpoSlug(e.target.value)} required />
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
          <Input label="Allotted Shares" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
          <Button type="submit" variant="primary" loading={mut.isPending}>
            {mut.isPending ? 'Saving…' : 'Save Outcome'}
          </Button>
        </form>
      </Card>

      {outcomes.length === 0 ? (
        <EmptyState title="No allotment outcomes recorded" description="Record an outcome manually after checking on the official registrar site." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {outcomes.map((o) => (
            <Card key={o.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong>{o.companyName}</strong>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    Allotted Qty: {o.allottedQuantity ?? '—'} • Refund: {o.refundStatus}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Badge tone="accent">{o.outcome}</Badge>
                  <Badge tone="highlight">{o.dataOrigin}</Badge>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
