import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Filter,
  GitMerge,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Timer,
  Trash2,
} from 'lucide-react';
import { COMPLIANCE_COPY, ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { SeoHead } from '../../components/seo/SeoHead';
import {
  clearGmpToken,
  createGmpObservation,
  deleteGmpObservation,
  fetchGmpAccessStatus,
  fetchGmpConsensusList,
  fetchLiveGmp,
  refreshLiveGmp,
  type AlphaveLiveGmpItem,
  type GmpConsensusItem,
} from '../../services/stage4Service';
import { GmpLockGate } from './GmpLockGate';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeNiceScale, formatCompactAxisTick } from '../../lib/chartAlgorithms';
import { formatCrore, formatDateShort, formatInr, formatTimestamp } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
  StatDisplay,
  Tabs,
  type BadgeProps,
} from '../../components/ui';
import { IpoCompanyLogo } from '../../components/ipo';
import { MarketDataDisclaimer } from '../../components/market/MarketBlocks';

const CONF_TONE: Record<GmpConsensusItem['confidence'], BadgeProps['tone']> = {
  HIGH: 'positive',
  MEDIUM: 'accent',
  LOW: 'highlight',
  UNVERIFIED: 'neutral',
};

const STATUS_BADGE_TONE: Record<AlphaveLiveGmpItem['status'], BadgeProps['tone']> = {
  OPEN: 'positive',
  UPCOMING: 'accent',
  CLOSED: 'highlight',
  LISTED: 'neutral',
};

const ALGORITHM_STEPS = [
  {
    icon: GitMerge,
    title: '1. Source Deduplication',
    body: 'Keeps only the newest valid report per unique source so one noisy tracker cannot skew the average.',
  },
  {
    icon: Filter,
    title: '2. IQR Outlier Rejection',
    body: 'Flags extreme spikes using Tukey 1.5×IQR (or MAD for 3 sources) and excludes them from weighting while keeping them visible.',
  },
  {
    icon: Timer,
    title: '3. 24h Decay Weighting',
    body: 'Newer reports carry exponentially more weight than older ones (entries older than 72h are marked stale).',
  },
  {
    icon: Activity,
    title: '4. Spread & Confidence',
    body: 'Reports weighted average, median, range, and standard deviation alongside every attached source URL.',
  },
];

function fmtPriceBand(low: number | null, high: number | null): string {
  if (low !== null && high !== null) {
    return low === high ? formatInr(high) : `${formatInr(low)}–${high}`;
  }
  if (high !== null) return formatInr(high);
  return '—';
}

function fmtPct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function gmpColor(val: number | null): string {
  if (val === null || val === 0) return 'var(--color-text-secondary)';
  return val > 0 ? 'var(--color-positive)' : 'var(--color-negative)';
}

function formatAsOfShort(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function ConsensusBreakdownCard({
  item,
  isAdmin = false,
  onDeleted,
}: {
  item: GmpConsensusItem;
  isAdmin?: boolean;
  onDeleted?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const delMutation = useMutation({
    mutationFn: (id: string) => deleteGmpObservation(id),
    onSuccess: () => onDeleted?.(),
  });

  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ minWidth: 0 }}>
          <Link to={`/gmp/${item.slug}`} style={{ fontWeight: 650, fontSize: '1rem', color: 'var(--color-text)' }}>
            {item.companyName}
          </Link>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            <Badge tone={item.category === 'SME' ? 'highlight' : 'neutral'}>
              {item.category === 'SME' ? 'SME' : 'Mainboard'}
            </Badge>
            <Badge tone={CONF_TONE[item.confidence]}>{item.confidence} confidence</Badge>
            <Badge tone="neutral">
              {item.includedSourcesCount} active source{item.includedSourcesCount === 1 ? '' : 's'}
            </Badge>
            {item.outlierCount > 0 && <Badge tone="negative">{item.outlierCount} outlier filtered</Badge>}
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          rightIcon={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Hide sources' : `${item.totalObservations} source log${item.totalObservations === 1 ? '' : 's'}`}
        </Button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))', gap: 12 }}>
        <StatDisplay
          label="Weighted Avg"
          value={item.weightedAverage !== null ? formatInr(item.weightedAverage) : '—'}
          meta={item.consensusPctOfBand !== null ? `${item.consensusPctOfBand}% of band` : undefined}
          tone={item.weightedAverage !== null ? (item.weightedAverage >= 0 ? 'positive' : 'negative') : 'default'}
        />
        <StatDisplay
          label="Median"
          value={item.median !== null ? formatInr(item.median) : '—'}
          meta={item.simpleAverage !== null ? `Simple avg ${formatInr(item.simpleAverage)}` : undefined}
        />
        <StatDisplay
          label="Range"
          value={item.min !== null && item.max !== null ? `${formatInr(item.min)} – ${formatInr(item.max)}` : '—'}
          meta={item.spreadInr !== null ? `Spread ${formatInr(item.spreadInr)}` : undefined}
        />
        <StatDisplay
          label="Implied Price"
          value={item.impliedListingPrice !== null ? formatInr(item.impliedListingPrice) : '—'}
          meta={item.stdDev !== null ? `σ = ₹${item.stdDev}` : undefined}
        />
      </div>

      {expanded && (
        <div style={{ marginTop: 14, overflowX: 'auto', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: 'var(--color-surface-secondary)' }}>
                <th style={{ textAlign: 'left', padding: '8px 10px' }}>Source</th>
                <th style={{ textAlign: 'right', padding: '8px 10px' }}>Quote</th>
                <th style={{ textAlign: 'right', padding: '8px 10px' }}>Weight</th>
                <th style={{ textAlign: 'left', padding: '8px 10px' }}>Status</th>
                <th style={{ textAlign: 'left', padding: '8px 10px' }}>Observed</th>
                {isAdmin && <th style={{ padding: '8px 10px' }} />}
              </tr>
            </thead>
            <tbody>
              {item.sources.map((src) => (
                <tr key={src.id} style={{ borderTop: '1px solid var(--color-border)' }}>
                  <td style={{ padding: '8px 10px' }}>
                    {src.sourceUrl ? (
                      <a
                        href={src.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--color-accent)', fontWeight: 500 }}
                      >
                        {src.sourceName}
                        <ExternalLink size={11} />
                      </a>
                    ) : (
                      <span style={{ fontWeight: 500 }}>{src.sourceName}</span>
                    )}
                    {src.reportingNotes && (
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>{src.reportingNotes}</div>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', padding: '8px 10px', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {formatInr(src.value)}
                  </td>
                  <td style={{ textAlign: 'right', padding: '8px 10px', fontVariantNumeric: 'tabular-nums' }}>
                    {src.weightPct > 0 ? `${src.weightPct}%` : '0%'}
                  </td>
                  <td style={{ padding: '8px 10px' }}>
                    {src.excludeReason === 'OUTLIER' ? (
                      <Badge tone="negative">Outlier</Badge>
                    ) : src.excludeReason === 'STALE' ? (
                      <Badge tone="neutral">Stale ({Math.round(src.ageHours)}h)</Badge>
                    ) : src.excludeReason === 'SUPERSEDED' ? (
                      <Badge tone="neutral">Superseded</Badge>
                    ) : (
                      <Badge tone="positive">Included</Badge>
                    )}
                  </td>
                  <td style={{ padding: '8px 10px', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatDateShort(src.observedAt)} ({Math.round(src.ageHours)}h ago)
                  </td>
                  {isAdmin && (
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                      <Button variant="ghost" size="sm" loading={delMutation.isPending} onClick={() => delMutation.mutate(src.id)}>
                        <Trash2 size={13} />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

type SortKey = 'default' | 'gmpPctDesc' | 'gmpDesc' | 'subDesc' | 'openDateDesc';
type StatusTab = 'OPEN' | 'UPCOMING' | 'CLOSED' | 'LISTED' | 'ALL';

export function GmpDashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [viewTab, setViewTab] = useState<'live' | 'consensus'>('live');
  const [statusFilter, setStatusFilter] = useState<StatusTab>('OPEN');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | 'MAINBOARD' | 'SME'>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('gmpPctDesc');
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(30);

  // Admin cited-source form
  const [ipoSlug, setIpoSlug] = useState('');
  const [value, setValue] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [notes, setNotes] = useState('');

  const accessQuery = useQuery({
    queryKey: ['gmp-access-status'],
    queryFn: ({ signal }) => fetchGmpAccessStatus(signal),
    staleTime: 0,
  });

  const access = accessQuery.data?.data;
  const isUnlocked = Boolean(access && (!access.protected || access.unlocked));

  const liveQuery = useQuery({
    queryKey: ['gmp-live'],
    queryFn: ({ signal }) => fetchLiveGmp(signal),
    staleTime: 60_000,
    enabled: isUnlocked && Boolean(access?.enabled),
  });

  const consensusQuery = useQuery({
    queryKey: ['gmp-consensus', search, category],
    queryFn: ({ signal }) => fetchGmpConsensusList({ search: search || undefined, category }, signal),
    enabled: isUnlocked && Boolean(access?.enabled) && viewTab === 'consensus',
  });

  const handleLock = () => {
    clearGmpToken();
    queryClient.removeQueries({ queryKey: ['gmp-live'] });
    queryClient.removeQueries({ queryKey: ['gmp-consensus'] });
    void accessQuery.refetch();
  };

  const refreshMutation = useMutation({
    mutationFn: () => refreshLiveGmp(),
    onSuccess: (res) => {
      queryClient.setQueryData(['gmp-live'], res);
      void queryClient.invalidateQueries({ queryKey: ['gmp-consensus'] });
      const snap = res.data.snapshot;
      if (snap?.cooldownActive) {
        setRefreshMessage('Already refreshed recently — showing latest snapshot.');
      } else if (snap) {
        setRefreshMessage(
          snap.syncedNewObservations > 0
            ? `Updated · ${snap.counts.withGmp} GMP entries loaded (${snap.syncedNewObservations} new saved)`
            : `Updated · ${snap.counts.withGmp} GMP entries loaded`
        );
      }
      setTimeout(() => setRefreshMessage(null), 5000);
    },
    onError: (err) => {
      setRefreshMessage((err as Error).message || 'Live refresh failed.');
    },
  });

  const addMutation = useMutation({
    mutationFn: () =>
      createGmpObservation({
        ipoSlug: ipoSlug.trim(),
        value: Number(value),
        sourceName: sourceName.trim(),
        sourceUrl: sourceUrl.trim() || null,
        reportingNotes: notes.trim() || null,
      }),
    onSuccess: () => {
      setIpoSlug('');
      setValue('');
      setSourceName('');
      setSourceUrl('');
      setNotes('');
      setShowAddForm(false);
      void queryClient.invalidateQueries({ queryKey: ['gmp-consensus'] });
    },
  });

  const liveEnabled = liveQuery.data?.data?.enabled;
  const snapshot = liveQuery.data?.data?.snapshot ?? null;

  const filteredItems = useMemo(() => {
    const raw = snapshot?.items ?? [];
    const q = search.trim().toLowerCase();
    const filtered = raw.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (category !== 'ALL' && item.category !== category) return false;
      if (q) {
        const hay = `${item.companyName} ${item.symbol ?? ''} ${item.externalSlug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortKey === 'gmpPctDesc') {
      sorted.sort((a, b) => (b.gmpImpliedPct ?? -9999) - (a.gmpImpliedPct ?? -9999));
    } else if (sortKey === 'gmpDesc') {
      sorted.sort((a, b) => (b.gmp ?? -9999) - (a.gmp ?? -9999));
    } else if (sortKey === 'subDesc') {
      sorted.sort((a, b) => (b.subscriptionTotal ?? -1) - (a.subscriptionTotal ?? -1));
    } else if (sortKey === 'openDateDesc') {
      sorted.sort((a, b) => (b.openDate ?? '').localeCompare(a.openDate ?? ''));
    }
    return sorted;
  }, [snapshot, statusFilter, category, search, sortKey]);

  const visibleItems = filteredItems.slice(0, visibleLimit);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!ipoSlug.trim() || !sourceName.trim() || !Number.isFinite(Number(value))) return;
    addMutation.mutate();
  };

  if (accessQuery.isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Skeleton height={82} />
        <Skeleton height={240} />
      </div>
    );
  }

  if (access?.enabled && access.protected && !access.unlocked) {
    return (
      <GmpLockGate
        onUnlocked={() => {
          void accessQuery.refetch();
        }}
      />
    );
  }

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <SeoHead title="GMP Tracker" description="Protected section." canonicalPath="/gmp" noindex />
      <PageHeader
        title="GMP Tracker"
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'GMP Tracker' }]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {liveEnabled && viewTab === 'live' && (
              <Button
                variant="primary"
                size="sm"
                loading={refreshMutation.isPending}
                leftIcon={<RefreshCw size={14} />}
                onClick={() => refreshMutation.mutate()}
              >
                {refreshMutation.isPending ? 'Refreshing…' : 'Refresh Live Data'}
              </Button>
            )}
            {isAdmin && liveEnabled && viewTab === 'consensus' && (
              <Button variant="primary" size="sm" leftIcon={<Plus size={14} />} onClick={() => setShowAddForm((v) => !v)}>
                Add Cited Source
              </Button>
            )}
            {access?.protected && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Lock size={13} />}
                onClick={handleLock}
              >
                Lock
              </Button>
            )}
          </div>
        }
      />

      <MarketDataDisclaimer title="Unofficial Observation" body={COMPLIANCE_COPY.gmpNotice} />

      {liveQuery.error ? (
        <ErrorState message={(liveQuery.error as Error).message} onRetry={() => void liveQuery.refetch()} />
      ) : liveQuery.isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12 }}>
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} height={82} />)}
          </div>
          <Skeleton height={280} />
        </div>
      ) : !liveEnabled ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <Card>
            <EmptyState
              icon={<ShieldAlert size={24} color="var(--color-highlight)" />}
              title="GMP module restricted by compliance configuration"
              description="Enable GMP_MODULE_ENABLED=true only after legal review. No unofficial observations are displayed while disabled."
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 14 }}>
              <Link to={ROUTE_PATHS.subscription}>
                <Button variant="primary" size="sm">View Official Subscription Demand</Button>
              </Link>
              <Link to="/market-pulse">
                <Button variant="secondary" size="sm">Open Market Pulse</Button>
              </Link>
            </div>
          </Card>

          <Card>
            <SectionHeader
              title="Consensus Algorithm Ready"
              subtitle="recency-weighted-iqr-consensus-v1 — activates when GMP is enabled"
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 12 }}>
              {ALGORITHM_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    style={{
                      padding: 14,
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-bg)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
                      <Icon size={14} color="var(--color-accent)" />
                      {step.title}
                    </div>
                    <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: 'var(--color-text-secondary)' }}>
                      {step.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      ) : (
        <>
          {/* Source meta + refresh feedback */}
          {snapshot && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <a
                  href={snapshot.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--color-accent)', fontWeight: 600 }}
                >
                  Source: {snapshot.sourceName}
                  <ExternalLink size={12} />
                </a>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} />
                  Extracted {formatTimestamp(snapshot.fetchedAt)}
                </span>
                {snapshot.fromCache && <Badge tone="neutral">Cached</Badge>}
              </div>
              {refreshMessage && (
                <span style={{ color: 'var(--color-accent)', fontWeight: 500 }}>{refreshMessage}</span>
              )}
            </div>
          )}

          {/* KPI strip */}
          {snapshot && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: 10 }}>
              <Card compact>
                <StatDisplay label="Open IPOs" value={snapshot.counts.open} meta="Live bidding" />
              </Card>
              <Card compact>
                <StatDisplay label="With GMP" value={snapshot.counts.withGmp} meta={`of ${snapshot.counts.totalInSource} tracked`} />
              </Card>
              <Card compact>
                <StatDisplay
                  label="Avg Open GMP %"
                  value={snapshot.counts.avgOpenGmpPct !== null ? fmtPct(snapshot.counts.avgOpenGmpPct) : '—'}
                  tone={snapshot.counts.avgOpenGmpPct !== null ? (snapshot.counts.avgOpenGmpPct >= 0 ? 'positive' : 'negative') : 'default'}
                  meta="Unofficial average"
                />
              </Card>
              <Card compact>
                <StatDisplay label="Closed Tracked" value={snapshot.counts.closed} meta={`${snapshot.counts.listed} listed`} />
              </Card>
            </div>
          )}

          <Tabs
            items={[
              { id: 'live', label: `Live Feed (${snapshot?.items.length ?? 0})` },
              { id: 'consensus', label: 'Multi-Source Consensus' },
            ]}
            activeId={viewTab}
            onChange={(id) => setViewTab(id as 'live' | 'consensus')}
          />

          {viewTab === 'live' && snapshot && (
            <>
              {/* Compact Top GMP % Ranking Chart */}
              {(() => {
                const chartRows = filteredItems
                  .filter((it) => it.gmpImpliedPct !== null && Number.isFinite(it.gmpImpliedPct))
                  .slice(0, 10)
                  .map((it) => ({
                    name: it.companyName.split(' ').slice(0, 2).join(' '),
                    fullName: it.companyName,
                    pct: Number((it.gmpImpliedPct ?? 0).toFixed(2)),
                    gmp: it.gmp,
                    category: it.category,
                  }));
                if (chartRows.length < 2) return null;
                const scale = computeNiceScale(
                  chartRows.map((r) => r.pct),
                  { tickCount: 5, includeZero: true, padRatio: 0.08 }
                );
                return (
                  <Card compact>
                    <SectionHeader
                      title="Top GMP % Snapshot"
                      action={<Badge tone="neutral">Unofficial · Top {chartRows.length}</Badge>}
                    />
                    <div style={{ width: '100%', height: 195 }}>
                      <ResponsiveContainer>
                        <BarChart data={chartRows} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                          <XAxis
                            dataKey="name"
                            tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
                            axisLine={false}
                            tickLine={false}
                            height={22}
                            interval={0}
                            tickFormatter={(v: string) => (v.length > 11 ? `${v.slice(0, 10)}…` : v)}
                          />
                          <YAxis
                            domain={scale.domain}
                            ticks={scale.ticks}
                            width={42}
                            tickFormatter={(v: number) => formatCompactAxisTick(v, 'pct')}
                            tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <ReferenceLine y={0} stroke="var(--color-border-strong)" />
                          <Tooltip
                            cursor={{ fill: 'var(--color-surface-hover)' }}
                            contentStyle={{
                              background: 'var(--color-tooltip-bg)',
                              color: 'var(--color-tooltip-text)',
                              border: '1px solid var(--color-tooltip-border)',
                              borderRadius: 'var(--radius-md)',
                              fontSize: 12,
                              padding: '7px 10px',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                            labelFormatter={(_, payload) => {
                              const row = payload?.[0]?.payload as { fullName?: string; category?: string } | undefined;
                              return row ? `${row.fullName} (${row.category})` : '';
                            }}
                            formatter={(val, _, item) => {
                              const num = typeof val === 'number' ? val : Number(val);
                              const gmp = (item?.payload as { gmp?: number | null })?.gmp;
                              return [
                                `${num >= 0 ? '+' : ''}${num.toFixed(2)}%${gmp !== null && gmp !== undefined ? ` (₹${gmp})` : ''}`,
                                'Est. GMP',
                              ];
                            }}
                          />
                          <Bar dataKey="pct" radius={[3, 3, 0, 0]} maxBarSize={38}>
                            {chartRows.map((entry) => (
                              <Cell
                                key={entry.fullName}
                                fill={entry.pct >= 0 ? 'var(--color-positive)' : 'var(--color-negative)'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                );
              })()}

              {/* Status Filter Tabs */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                {(
                  [
                    ['OPEN', `Open (${snapshot.counts.open})`],
                    ['UPCOMING', `Upcoming (${snapshot.counts.upcoming})`],
                    ['CLOSED', `Closed (${snapshot.counts.closed})`],
                    ['LISTED', `Listed (${snapshot.counts.listed})`],
                    ['ALL', `All (${snapshot.items.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setStatusFilter(key);
                      setVisibleLimit(30);
                    }}
                    style={{
                      border: `1px solid ${statusFilter === key ? 'var(--color-accent-border)' : 'var(--color-border)'}`,
                      borderRadius: 'var(--radius-full)',
                      padding: '6px 12px',
                      fontSize: 12,
                      fontWeight: statusFilter === key ? 600 : 500,
                      background: statusFilter === key ? 'var(--color-accent-light)' : 'var(--color-surface)',
                      color: statusFilter === key ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Search + Category + Sort */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: 'min(100%, 220px)', maxWidth: 360 }}>
                  <SearchInput
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search IPO company or symbol..."
                  />
                </div>
                <div style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 'var(--radius-md)', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  {(['ALL', 'MAINBOARD', 'SME'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      style={{
                        border: 'none',
                        borderRadius: 'var(--radius-sm)',
                        padding: '6px 11px',
                        fontSize: 12,
                        fontWeight: category === cat ? 600 : 500,
                        background: category === cat ? 'var(--color-accent-light)' : 'transparent',
                        color: category === cat ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                        cursor: 'pointer',
                      }}
                    >
                      {cat === 'ALL' ? 'All' : cat === 'MAINBOARD' ? 'Mainboard' : 'SME'}
                    </button>
                  ))}
                </div>
                <div style={{ minWidth: 'min(100%, 170px)' }}>
                  <Select
                    aria-label="Sort GMP feed"
                    value={sortKey}
                    onChange={(e) => setSortKey(e.target.value as SortKey)}
                    options={[
                      { value: 'gmpPctDesc', label: 'Sort: Highest GMP %' },
                      { value: 'gmpDesc', label: 'Sort: Highest GMP ₹' },
                      { value: 'subDesc', label: 'Sort: Highest Sub ×' },
                      { value: 'openDateDesc', label: 'Sort: Latest Open Date' },
                    ]}
                  />
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <EmptyState
                  title="No IPOs match this filter"
                  description="Try switching status to Closed or All, or clear your search term."
                />
              ) : (
                <Card compact>
                  <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-text-secondary)' }}>
                          <th style={{ padding: '10px 10px' }}>Company</th>
                          <th style={{ padding: '10px 8px' }}>Status</th>
                          <th style={{ padding: '10px 8px', textAlign: 'right' }}>Price Band</th>
                          <th style={{ padding: '10px 8px', textAlign: 'right' }}>GMP (₹)</th>
                          <th style={{ padding: '10px 8px', textAlign: 'right' }}>Est. %</th>
                          <th style={{ padding: '10px 8px', textAlign: 'right' }}>Est. Listing</th>
                          <th style={{ padding: '10px 8px', textAlign: 'right' }}>Sub (×)</th>
                          <th style={{ padding: '10px 8px', textAlign: 'right' }}>Size</th>
                          <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>As Of</th>
                          <th style={{ padding: '10px 8px', textAlign: 'right' }}>Link</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleItems.map((it) => (
                          <tr key={it.externalSlug} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            <td style={{ padding: '10px 10px', minWidth: 210 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <IpoCompanyLogo companyName={it.companyName} logoUrl={it.logoUrl} size={32} />
                                <div style={{ minWidth: 0 }}>
                                  {it.matchedIpoSlug ? (
                                    <Link to={`/ipos/${it.matchedIpoSlug}`} style={{ fontWeight: 600, color: 'var(--color-text)' }}>
                                      {it.companyName}
                                    </Link>
                                  ) : (
                                    <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{it.companyName}</span>
                                  )}
                                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2, fontSize: 11, color: 'var(--color-text-muted)' }}>
                                    <span>{it.category === 'SME' ? 'SME' : 'Mainboard'}</span>
                                    {it.lotSize ? <span>· {it.lotSize} sh</span> : null}
                                    {it.openDate ? <span>· {formatDateShort(it.openDate)}</span> : null}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '10px 8px' }}>
                              <Badge tone={STATUS_BADGE_TONE[it.status]}>{it.status}</Badge>
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {fmtPriceBand(it.priceLow, it.priceHigh)}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, color: gmpColor(it.gmp), whiteSpace: 'nowrap' }}>
                              {it.gmp !== null ? formatInr(it.gmp) : '—'}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: gmpColor(it.gmpImpliedPct), whiteSpace: 'nowrap' }}>
                              {fmtPct(it.gmpImpliedPct)}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {it.estimatedListingPrice !== null ? formatInr(it.estimatedListingPrice) : '—'}
                            </td>
                            <td
                              style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: it.subscriptionTotal ? 600 : 400 }}
                              title={
                                it.subscriptionTotal !== null
                                  ? `QIB: ${it.subscriptionQib ?? '—'}× · NII: ${it.subscriptionNii ?? '—'}× · Retail: ${it.subscriptionRetail ?? '—'}×`
                                  : undefined
                              }
                            >
                              {it.subscriptionTotal !== null ? `${it.subscriptionTotal.toFixed(2)}×` : '—'}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {it.issueSizeCr !== null ? formatCrore(it.issueSizeCr) : '—'}
                            </td>
                            <td style={{ padding: '10px 8px', fontSize: 11.5, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                              {formatAsOfShort(it.gmpAsOf)}
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <a
                                href={it.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`View ${it.companyName} on Alphave`}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11.5, color: 'var(--color-accent)' }}
                              >
                                Source <ExternalLink size={11} />
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredItems.length > visibleLimit && (
                    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 12 }}>
                      <Button variant="secondary" size="sm" onClick={() => setVisibleLimit((n) => n + 40)}>
                        Show more ({filteredItems.length - visibleLimit} remaining)
                      </Button>
                    </div>
                  )}
                </Card>
              )}
            </>
          )}

          {viewTab === 'consensus' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {isAdmin && showAddForm && (
                <Card>
                  <SectionHeader title="Log Cited Observation" subtitle="Add an external quote to compare against Alphave in the consensus average." />
                  <form
                    onSubmit={onSubmit}
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 10, alignItems: 'end' }}
                  >
                    <Input label="IPO Slug" value={ipoSlug} onChange={(e) => setIpoSlug(e.target.value)} placeholder="conceptia-technologies-ipo" required />
                    <Input label="Quote (₹ / share)" type="number" step="0.5" value={value} onChange={(e) => setValue(e.target.value)} placeholder="45" required />
                    <Input label="Source Name" value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder="Second Tracker" required />
                    <Input label="Source URL" type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://..." />
                    <Input label="Note (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Context" />
                    <Button type="submit" loading={addMutation.isPending}>Save Observation</Button>
                  </form>
                  {addMutation.error && (
                    <p style={{ marginTop: 8, fontSize: 12, color: 'var(--color-negative)' }}>
                      {(addMutation.error as Error).message}
                    </p>
                  )}
                </Card>
              )}

              {consensusQuery.isLoading ? (
                <Skeleton height={180} />
              ) : (consensusQuery.data?.data?.items?.length ?? 0) === 0 ? (
                <EmptyState
                  title="No multi-source consensus entries yet"
                  description="Live Alphave observations sync automatically when you click Refresh Live Data. Add a second source to compute weighted averages."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {consensusQuery.data!.data.items.map((item) => (
                    <ConsensusBreakdownCard
                      key={item.slug}
                      item={item}
                      isAdmin={isAdmin}
                      onDeleted={() => void consensusQuery.refetch()}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
