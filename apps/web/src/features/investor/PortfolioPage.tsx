import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import {
  addPortfolioEntry,
  getPortfolio,
  getPortfolioPerformance,
  removePortfolioEntry,
} from '../../services/investorService';
import { formatInr } from '../../lib/format';
import { Badge, Button, Card, EmptyState, Input, PageHeader, StatDisplay } from '../../components/ui';

export function PortfolioPage() {
  const qc = useQueryClient();
  const [companyName, setCompanyName] = useState('Anjali Labtech');
  const [ipoSlug, setIpoSlug] = useState('anjali-labtech-ipo');
  const [qty, setQty] = useState('27');
  const [issuePrice, setIssuePrice] = useState('539');
  const [currentPrice, setCurrentPrice] = useState('');

  const listQuery = useQuery({ queryKey: ['portfolio'], queryFn: getPortfolio });
  const perfQuery = useQuery({ queryKey: ['portfolio-perf'], queryFn: getPortfolioPerformance });

  const addMut = useMutation({
    mutationFn: () =>
      addPortfolioEntry({
        ipoSlug: ipoSlug.trim(),
        companyName: companyName.trim(),
        appliedQuantity: Number(qty),
        allottedQuantity: Number(qty),
        issuePrice: Number(issuePrice),
        currentPrice: currentPrice ? Number(currentPrice) : null,
      }),
    onSuccess: () => {
      setCurrentPrice('');
      void qc.invalidateQueries({ queryKey: ['portfolio'] });
      void qc.invalidateQueries({ queryKey: ['portfolio-perf'] });
    },
  });

  const delMut = useMutation({
    mutationFn: removePortfolioEntry,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['portfolio'] });
      void qc.invalidateQueries({ queryKey: ['portfolio-perf'] });
    },
  });

  const perf = perfQuery.data?.data;
  const entries = listQuery.data?.data ?? [];

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    addMut.mutate();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="IPO Portfolio"
        description="Track allotted shares, cost basis, and returns."
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Portfolio' }]}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
        <Card compact><StatDisplay label="Investment Value" value={formatInr(perf?.totalInvestmentValue ?? 0)} /></Card>
        <Card compact><StatDisplay label="Allotted Shares" value={perf?.totalAllottedShares ?? 0} /></Card>
        <Card compact><StatDisplay label="Unrealized P/L" value={perf?.totalUnrealizedPnl !== null && perf?.totalUnrealizedPnl !== undefined ? formatInr(perf.totalUnrealizedPnl) : null} meta="Manual/verified price needed" /></Card>
        <Card compact><StatDisplay label="Realized P/L" value={formatInr(perf?.totalRealizedPnl ?? 0)} /></Card>
      </div>

      <Card compact>
        <form onSubmit={onSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10, alignItems: 'end' }}>
          <Input label="Company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
          <Input label="IPO Slug" value={ipoSlug} onChange={(e) => setIpoSlug(e.target.value)} required />
          <Input label="Allotted Qty" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} required />
          <Input label="Issue Price (₹)" type="number" min={1} value={issuePrice} onChange={(e) => setIssuePrice(e.target.value)} required />
          <Input label="Current Price (opt.)" type="number" min={1} value={currentPrice} onChange={(e) => setCurrentPrice(e.target.value)} placeholder="Manual" />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={addMut.isPending}>
            {addMut.isPending ? 'Saving…' : 'Add Holding'}
          </Button>
        </form>
      </Card>

      {entries.length === 0 ? (
        <EmptyState title="No portfolio holdings recorded" description="Add your allotted IPO shares above to track investment cost and returns." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {entries.map((e) => (
            <Card key={e.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <strong>{e.companyName}</strong>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    {e.allottedQuantity} shares • Cost: {formatInr(e.investmentValue)} • Price source:{' '}
                    <Badge tone="neutral">{e.currentPriceSource}</Badge>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {e.unrealizedPnl !== null && <Badge tone={e.unrealizedPnl >= 0 ? 'positive' : 'negative'}>Unrealized: {formatInr(e.unrealizedPnl)}</Badge>}
                  <Button
                    variant="danger"
                    size="sm"
                    loading={delMut.isPending && delMut.variables === e.id}
                    onClick={() => delMut.mutate(e.id)}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
