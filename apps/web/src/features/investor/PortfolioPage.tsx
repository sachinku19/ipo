import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ROUTE_PATHS } from '@ipovista/config';
import type { PortfolioEntryRecord } from '@ipovista/shared-types';
import { fetchIpoList } from '../../services/ipoService';
import {
  addPortfolioEntry,
  getPortfolio,
  getPortfolioPerformance,
  removePortfolioEntry,
  updatePortfolioEntry,
} from '../../services/investorService';
import { computeNiceScale, formatCompactAxisTick } from '../../lib/chartAlgorithms';
import { formatInr } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  SectionHeader,
  Select,
  Skeleton,
  StatDisplay,
} from '../../components/ui';
import { IpoCompanyLogo } from '../../components/ipo';

export function PortfolioPage() {
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const prefillSlug = searchParams.get('ipo');
  const [selectedSlug, setSelectedSlug] = useState('custom');
  const [companyName, setCompanyName] = useState('');
  const [ipoSlug, setIpoSlug] = useState('');
  const [qty, setQty] = useState('');
  const [issuePrice, setIssuePrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [charges, setCharges] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editing, setEditing] = useState<PortfolioEntryRecord | null>(null);
  const [editQty, setEditQty] = useState('');
  const [editIssue, setEditIssue] = useState('');
  const [editCurrent, setEditCurrent] = useState('');
  const [editExit, setEditExit] = useState('');
  const [editCharges, setEditCharges] = useState('');

  const listQuery = useQuery({
    queryKey: ['portfolio'],
    queryFn: getPortfolio,
    staleTime: 25_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const perfQuery = useQuery({
    queryKey: ['portfolio-perf'],
    queryFn: getPortfolioPerformance,
    staleTime: 25_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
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

  // Auto-prefill when arriving from an IPO detail page (?ipo=<slug>)
  useEffect(() => {
    if (!prefillSlug || ipoOptions.length === 0) return;
    const match = ipoOptions.find((i) => i.slug.toLowerCase() === prefillSlug.toLowerCase());
    if (!match) return;
    setSelectedSlug(match.slug);
    setCompanyName(match.companyName);
    setIpoSlug(match.slug);
    if (match.lotSize) setQty(String(match.lotSize));
    if (match.priceBand?.high) setIssuePrice(String(match.priceBand.high));
  }, [prefillSlug, ipoOptions]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') {
      window.setTimeout(() => setFeedback(null), 3500);
    }
  };

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['portfolio'] });
    void qc.invalidateQueries({ queryKey: ['portfolio-perf'] });
  };

  const addMut = useMutation({
    mutationFn: () => {
      const q = Number(qty);
      const ip = Number(issuePrice);
      const cp = currentPrice.trim() ? Number(currentPrice) : null;
      const ch = charges.trim() ? Number(charges) : 0;
      if (!companyName.trim() || !ipoSlug.trim()) {
        throw new Error('Select an IPO or enter company name and slug.');
      }
      if (!Number.isFinite(q) || q <= 0) {
        throw new Error('Allotted quantity must be greater than 0.');
      }
      if (!Number.isFinite(ip) || ip <= 0) {
        throw new Error('Issue price must be greater than 0.');
      }
      if (cp !== null && (!Number.isFinite(cp) || cp <= 0)) {
        throw new Error('Current price must be a positive number (or leave blank for live auto-price).');
      }
      return addPortfolioEntry({
        ipoSlug: ipoSlug.trim().toLowerCase(),
        companyName: companyName.trim(),
        appliedQuantity: Math.round(q),
        allottedQuantity: Math.round(q),
        issuePrice: ip,
        currentPrice: cp,
        charges: Number.isFinite(ch) && ch >= 0 ? ch : 0,
      });
    },
    onSuccess: (res) => {
      setSelectedSlug('custom');
      setCompanyName('');
      setIpoSlug('');
      setQty('');
      setIssuePrice('');
      setCurrentPrice('');
      setCharges('');
      invalidateAll();
      showToast('ok', `Saved ${res.data.companyName} to your portfolio.`);
    },
    onError: (err) => {
      showToast('err', (err as Error).message || 'Failed to save holding.');
    },
  });

  const editMut = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error('No holding selected.');
      return updatePortfolioEntry(editing.id, {
        allottedQuantity: Math.round(Number(editQty)),
        issuePrice: Number(editIssue),
        currentPrice: editCurrent.trim() ? Number(editCurrent) : null,
        exitPrice: editExit.trim() ? Number(editExit) : null,
        charges: editCharges.trim() ? Number(editCharges) : 0,
      });
    },
    onSuccess: (res) => {
      setEditing(null);
      invalidateAll();
      showToast('ok', `Updated ${res.data.companyName}.`);
    },
    onError: (err) => {
      showToast('err', (err as Error).message || 'Update failed.');
    },
  });

  const delMut = useMutation({
    mutationFn: removePortfolioEntry,
    onSuccess: () => {
      invalidateAll();
      showToast('ok', 'Removed holding.');
    },
    onError: (err) => {
      showToast('err', (err as Error).message || 'Delete failed.');
    },
  });

  const handleSelectIpo = (slug: string) => {
    setSelectedSlug(slug);
    if (slug === 'custom') return;
    const match = ipoOptions.find((i) => i.slug === slug);
    if (!match) return;
    setCompanyName(match.companyName);
    setIpoSlug(match.slug);
    if (match.lotSize) setQty(String(match.lotSize));
    if (match.priceBand?.high) setIssuePrice(String(match.priceBand.high));
    setCurrentPrice('');
  };

  const openEdit = (entry: PortfolioEntryRecord) => {
    setEditing(entry);
    setEditQty(String(entry.allottedQuantity));
    setEditIssue(String(entry.issuePrice));
    setEditCurrent(entry.currentPriceSource === 'USER_MANUAL' && entry.currentPrice !== null ? String(entry.currentPrice) : '');
    setEditExit(entry.exitPrice !== null ? String(entry.exitPrice) : '');
    setEditCharges(entry.charges ? String(entry.charges) : '');
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    addMut.mutate();
  };

  const perf = perfQuery.data?.data;
  const entries = listQuery.data?.data ?? [];

  const totalReturnPct =
    perf && perf.totalInvestmentValue > 0 && perf.totalUnrealizedPnl !== null
      ? (perf.totalUnrealizedPnl / perf.totalInvestmentValue) * 100
      : null;

  const chartData = entries
    .filter((e) => e.currentPrice !== null && e.exitPrice === null)
    .slice(0, 8)
    .map((e) => ({
      name: e.companyName.split(' ').slice(0, 2).join(' '),
      Invested: Math.round(e.investmentValue),
      Current: Math.round(e.allottedQuantity * (e.currentPrice ?? 0)),
    }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="IPO Portfolio"
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Portfolio' }]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={listQuery.isFetching || perfQuery.isFetching}
            leftIcon={<RefreshCw size={13} />}
            onClick={invalidateAll}
          >
            Refresh Prices
          </Button>
        }
      />

      {/* Summary KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 10 }}>
        <Card compact>
          <StatDisplay label="Invested" value={formatInr(perf?.totalInvestmentValue ?? 0)} meta={`${perf?.totalAllottedShares ?? 0} shares`} />
        </Card>
        <Card compact>
          <StatDisplay
            label="Current Value"
            value={perf?.totalCurrentValue !== null && perf?.totalCurrentValue !== undefined ? formatInr(perf.totalCurrentValue) : '—'}
            meta={perf?.entriesWithLivePrice ? `${perf.entriesWithLivePrice} live-priced` : 'Waiting on quotes'}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Unrealized P/L"
            value={
              perf?.totalUnrealizedPnl !== null && perf?.totalUnrealizedPnl !== undefined
                ? `${perf.totalUnrealizedPnl >= 0 ? '+' : ''}${formatInr(perf.totalUnrealizedPnl)}`
                : '—'
            }
            meta={totalReturnPct !== null ? `${totalReturnPct >= 0 ? '+' : ''}${totalReturnPct.toFixed(2)}% overall` : undefined}
            tone={
              perf?.totalUnrealizedPnl !== null && perf?.totalUnrealizedPnl !== undefined
                ? perf.totalUnrealizedPnl >= 0
                  ? 'positive'
                  : 'negative'
                : 'default'
            }
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Realized P/L"
            value={formatInr(perf?.totalRealizedPnl ?? 0)}
            meta={`${perf?.entriesExited ?? 0} exited`}
            tone={(perf?.totalRealizedPnl ?? 0) > 0 ? 'positive' : (perf?.totalRealizedPnl ?? 0) < 0 ? 'negative' : 'default'}
          />
        </Card>
      </div>

      {/* Inline feedback banner */}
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

      {/* Add Holding Form */}
      <Card compact>
        <SectionHeader title="Add Holding" />
        <form
          onSubmit={onSubmit}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: 10, alignItems: 'end' }}
        >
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
            label="Company"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Anjali Labtech"
            required
          />
          <Input
            label="IPO Slug"
            value={ipoSlug}
            onChange={(e) => setIpoSlug(e.target.value)}
            placeholder="anjali-labtech-ipo"
            required
          />
          <Input
            label="Allotted Qty"
            type="number"
            min={1}
            step={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="27"
            required
          />
          <Input
            label="Issue Price (₹)"
            type="number"
            min={0.01}
            step="any"
            value={issuePrice}
            onChange={(e) => setIssuePrice(e.target.value)}
            placeholder="539"
            required
          />
          <Input
            label="Manual Price (optional)"
            type="number"
            min={0.01}
            step="any"
            value={currentPrice}
            onChange={(e) => setCurrentPrice(e.target.value)}
            placeholder="Auto-fetched live"
          />
          <Input
            label="Charges (₹)"
            type="number"
            min={0}
            step="any"
            value={charges}
            onChange={(e) => setCharges(e.target.value)}
            placeholder="0"
          />
          <Button type="submit" variant="primary" leftIcon={<Plus size={14} />} loading={addMut.isPending}>
            {addMut.isPending ? 'Saving…' : 'Add Holding'}
          </Button>
        </form>
      </Card>

      {/* Invested vs Current Chart */}
      {chartData.length > 0 && (() => {
        const pfScale = computeNiceScale(
          chartData.flatMap((d) => [d.Invested, d.Current]),
          { tickCount: 5, includeZero: true, padRatio: 0.08 }
        );
        return (
        <Card compact>
          <SectionHeader title="Invested vs Current Value" />
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} height={22} />
                <YAxis
                  domain={pfScale.domain}
                  ticks={pfScale.ticks}
                  tick={{ fill: 'var(--color-text-muted)', fontSize: 10.5 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tickFormatter={(v: number) => formatCompactAxisTick(v, 'inr')}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-surface-hover)' }}
                  contentStyle={{
                    backgroundColor: 'var(--color-tooltip-bg)',
                    border: '1px solid var(--color-tooltip-border)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--color-tooltip-text)',
                    fontSize: 12,
                    padding: '7px 10px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                  formatter={(v: number) => formatInr(v)}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                <Bar dataKey="Invested" fill="var(--color-chart-secondary)" radius={[3, 3, 0, 0]} maxBarSize={36} />
                <Bar dataKey="Current" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        );
      })()}

      {/* Holdings List */}
      {listQuery.isError ? (
        <ErrorState message={(listQuery.error as Error).message} onRetry={() => void listQuery.refetch()} />
      ) : listQuery.isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3].map((i) => <Skeleton key={i} height={68} />)}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState title="No holdings saved yet" description="Pick an IPO above to start tracking cost basis and live P/L." />
      ) : (
        <Card compact>
          <SectionHeader title={`Holdings (${entries.length})`} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {entries.map((e, idx) => {
              const pnl = e.realizedPnl !== null ? e.realizedPnl : e.unrealizedPnl;
              const pct = pnl !== null && e.investmentValue > 0 ? (pnl / e.investmentValue) * 100 : null;
              const isUp = pnl !== null ? pnl >= 0 : true;
              const logoUrl = logoBySlug.get(e.ipoSlug.toLowerCase()) ?? null;

              return (
                <div
                  key={e.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                    padding: '12px 2px',
                    borderBottom: idx < entries.length - 1 ? '1px solid var(--color-border)' : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 200px' }}>
                    <IpoCompanyLogo companyName={e.companyName} logoUrl={logoUrl} size={36} />
                    <div style={{ minWidth: 0 }}>
                      <Link to={`/ipos/${e.ipoSlug}`} style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                        {e.companyName}
                      </Link>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 11.5, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                        <span>{e.allottedQuantity} sh @ {formatInr(e.issuePrice)}</span>
                        <span>· Cost {formatInr(e.investmentValue)}</span>
                        {e.currentPrice !== null && (
                          <Badge tone={e.currentPriceSource === 'VERIFIED_MARKET' ? 'accent' : 'neutral'}>
                            {e.currentPriceSource === 'VERIFIED_MARKET' ? `Live ${formatInr(e.currentPrice)}` : `Manual ${formatInr(e.currentPrice)}`}
                          </Badge>
                        )}
                        {e.exitPrice !== null && <Badge tone="highlight">Exited @ {formatInr(e.exitPrice)}</Badge>}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    {pnl !== null && (
                      <div style={{ textAlign: 'right', minWidth: 88 }}>
                        <div
                          className="tabular-nums"
                          style={{ fontSize: 13, fontWeight: 700, color: isUp ? 'var(--color-positive)' : 'var(--color-negative)' }}
                        >
                          {pnl >= 0 ? '+' : ''}
                          {formatInr(pnl)}
                        </div>
                        {pct !== null && (
                          <div
                            className="tabular-nums"
                            style={{ fontSize: 11, fontWeight: 600, color: isUp ? 'var(--color-positive)' : 'var(--color-negative)' }}
                          >
                            {pct >= 0 ? '+' : ''}
                            {pct.toFixed(2)}%
                          </div>
                        )}
                      </div>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => openEdit(e)} aria-label={`Edit ${e.companyName}`}>
                      <Pencil size={13} />
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={delMut.isPending && delMut.variables === e.id}
                      onClick={() => delMut.mutate(e.id)}
                      aria-label={`Remove ${e.companyName}`}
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

      {/* Edit Holding Modal */}
      <Modal
        open={Boolean(editing)}
        title={editing ? `Edit ${editing.companyName}` : 'Edit Holding'}
        onClose={() => setEditing(null)}
      >
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            editMut.mutate();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <Input label="Allotted Qty" type="number" min={1} value={editQty} onChange={(e) => setEditQty(e.target.value)} required />
          <Input label="Issue Price (₹)" type="number" min={0.01} step="any" value={editIssue} onChange={(e) => setEditIssue(e.target.value)} required />
          <Input label="Manual Current Price (blank = live auto)" type="number" min={0.01} step="any" value={editCurrent} onChange={(e) => setEditCurrent(e.target.value)} />
          <Input label="Exit Price (₹, if sold)" type="number" min={0.01} step="any" value={editExit} onChange={(e) => setEditExit(e.target.value)} />
          <Input label="Charges (₹)" type="number" min={0} step="any" value={editCharges} onChange={(e) => setEditCharges(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={editMut.isPending}>Save Changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
