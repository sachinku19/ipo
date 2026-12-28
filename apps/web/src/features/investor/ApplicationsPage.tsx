import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import type { ApplicationStatus } from '@ipovista/shared-types';
import { ROUTE_PATHS } from '@ipovista/config';
import {
  createApplication,
  getApplications,
  transitionApplication,
} from '../../services/investorService';
import { formatInr } from '../../lib/format';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select } from '../../components/ui';

export function ApplicationsPage() {
  const qc = useQueryClient();
  const [companyName, setCompanyName] = useState('Anjali Labtech');
  const [ipoSlug, setIpoSlug] = useState('anjali-labtech-ipo');
  const [lots, setLots] = useState('1');
  const [lotSize, setLotSize] = useState('27');
  const [price, setPrice] = useState('539');
  const [feedback, setFeedback] = useState<string | null>(null);

  const query = useQuery({ queryKey: ['applications'], queryFn: getApplications });
  const createMut = useMutation({
    mutationFn: () =>
      createApplication({
        ipoSlug: ipoSlug.trim(),
        companyName: companyName.trim(),
        applicationDate: new Date().toISOString().slice(0, 10),
        category: 'RETAIL',
        lots: Number(lots),
        lotSize: Number(lotSize),
        appliedPrice: Number(price),
        initialStatus: 'DRAFT',
      }),
    onSuccess: () => {
      setFeedback('Application added.');
      void qc.invalidateQueries({ queryKey: ['applications'] });
    },
    onError: (e) => setFeedback((e as Error).message),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, next }: { id: string; next: ApplicationStatus }) => transitionApplication(id, next),
    onSuccess: () => {
      setFeedback('Status updated.');
      void qc.invalidateQueries({ queryKey: ['applications'] });
    },
    onError: (e) => setFeedback((e as Error).message),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMut.mutate();
  };

  const apps = query.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="My Applications"
        description="Track your IPO applications, lot sizes, and allotment status."
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Applications' }]}
      />

      <Card compact>
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10, alignItems: 'end' }}>
          <Input label="Company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
          <Input label="IPO Slug" value={ipoSlug} onChange={(e) => setIpoSlug(e.target.value)} required />
          <Input label="Lots" type="number" min={1} value={lots} onChange={(e) => setLots(e.target.value)} required />
          <Input label="Lot Size" type="number" min={1} value={lotSize} onChange={(e) => setLotSize(e.target.value)} required />
          <Input label="Applied Price (₹)" type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} required />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={createMut.isPending}>
            {createMut.isPending ? 'Saving…' : 'Add Application'}
          </Button>
        </form>
        {feedback && <p style={{ fontSize: 12, marginTop: 8, color: 'var(--color-text-secondary)' }}>{feedback}</p>}
      </Card>

      {apps.length === 0 ? (
        <EmptyState title="No applications recorded" description="Record an IPO application above to track its lifecycle timeline." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {apps.map((a) => (
            <Card key={a.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{a.companyName}</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    {a.lots} lot(s) × {a.lotSize} sh. @ ₹{a.appliedPrice} = <strong>{formatInr(a.totalAmount)}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Badge tone="accent">{a.status}</Badge>
                  <Select
                    aria-label="Update status"
                    disabled={statusMut.isPending && statusMut.variables?.id === a.id}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) statusMut.mutate({ id: a.id, next: e.target.value as ApplicationStatus });
                    }}
                    options={[
                      { value: '', label: 'Transition to…' },
                      { value: 'SUBMITTED', label: 'SUBMITTED' },
                      { value: 'MANDATE_PENDING', label: 'MANDATE_PENDING' },
                      { value: 'MANDATE_APPROVED', label: 'MANDATE_APPROVED' },
                      { value: 'ALLOTMENT_PENDING', label: 'ALLOTMENT_PENDING' },
                      { value: 'ALLOTTED', label: 'ALLOTTED' },
                      { value: 'NOT_ALLOTTED', label: 'NOT_ALLOTTED' },
                      { value: 'REFUNDED', label: 'REFUNDED' },
                      { value: 'LISTED', label: 'LISTED' },
                      { value: 'CANCELLED', label: 'CANCELLED' },
                    ]}
                  />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
