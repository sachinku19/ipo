import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Check,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { SeoHead } from '../../components/seo/SeoHead';
import { computeNiceScale, formatCompactAxisTick } from '../../lib/chartAlgorithms';
import { formatTimestamp } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  SectionHeader,
  Select,
  Skeleton,
  StatDisplay,
  Tabs,
  type BadgeProps,
} from '../../components/ui';
import {
  fetchCompleteness,
  fetchConflicts,
  fetchReliabilityOverview,
  fetchVerificationHistory,
  resolveConflict,
  rollbackConflict,
  runReliabilityScan,
  type ConflictSeverity,
  type DataConflictItem,
  type ProviderHealthState,
} from './reliabilityService';

const PROVIDER_TONE: Record<ProviderHealthState, BadgeProps['tone']> = {
  OPERATIONAL: 'positive',
  DEGRADED: 'highlight',
  UNAVAILABLE: 'negative',
  STALE: 'highlight',
  NOT_CONFIGURED: 'neutral',
};

const SEV_TONE: Record<ConflictSeverity, BadgeProps['tone']> = {
  CRITICAL: 'negative',
  HIGH: 'negative',
  MEDIUM: 'highlight',
  LOW: 'neutral',
};

const TOOLTIP_STYLE = {
  background: 'var(--color-tooltip-bg)',
  color: 'var(--color-tooltip-text)',
  border: '1px solid var(--color-tooltip-border)',
  borderRadius: 'var(--radius-md)',
  fontSize: 12,
  padding: '7px 10px',
  fontVariantNumeric: 'tabular-nums' as const,
};

export function DataReliabilityPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const qc = useQueryClient();

  const [tab, setTab] = useState<'overview' | 'completeness' | 'conflicts' | 'history'>('overview');
  const [compSearch, setCompSearch] = useState('');
  const [compCat, setCompCat] = useState('');
  const [compSort, setCompSort] = useState<'scoreDesc' | 'scoreAsc' | 'nameAsc'>('scoreDesc');
  const [compPage, setCompPage] = useState(1);

  const [confSearch, setConfSearch] = useState('');
  const [confSev, setConfSev] = useState('');
  const [confStatus, setConfStatus] = useState('OPEN');
  const [confPage, setConfPage] = useState(1);

  const [activeConflict, setActiveConflict] = useState<DataConflictItem | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['reliability-overview'],
    queryFn: ({ signal }) => fetchReliabilityOverview(signal),
    staleTime: 60_000,
  });

  const compQuery = useQuery({
    queryKey: ['reliability-completeness', compSearch, compCat, compSort, compPage],
    queryFn: ({ signal }) =>
      fetchCompleteness(
        {
          search: compSearch.trim() || undefined,
          category: compCat || undefined,
          sortBy: compSort,
          page: compPage,
          limit: 15,
        },
        signal
      ),
    enabled: tab === 'completeness',
    staleTime: 60_000,
  });

  const conflictsQuery = useQuery({
    queryKey: ['reliability-conflicts', confSearch, confSev, confStatus, confPage],
    queryFn: ({ signal }) =>
      fetchConflicts(
        {
          search: confSearch.trim() || undefined,
          severity: confSev || undefined,
          status: confStatus || undefined,
          page: confPage,
          limit: 15,
        },
        signal
      ),
    enabled: tab === 'conflicts' && isAdmin,
    staleTime: 30_000,
  });

  const historyQuery = useQuery({
    queryKey: ['reliability-history'],
    queryFn: ({ signal }) => fetchVerificationHistory(1, 25, signal),
    enabled: tab === 'history' && isAdmin,
    staleTime: 30_000,
  });

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') window.setTimeout(() => setFeedback(null), 3500);
  };

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['reliability-overview'] });
    void qc.invalidateQueries({ queryKey: ['reliability-completeness'] });
    void qc.invalidateQueries({ queryKey: ['reliability-conflicts'] });
    void qc.invalidateQueries({ queryKey: ['reliability-history'] });
    void qc.invalidateQueries({ queryKey: ['public-trust'] });
  };

  const scanMut = useMutation({
    mutationFn: runReliabilityScan,
    onSuccess: (res) => {
      invalidateAll();
      notify(
        'ok',
        `Scanned ${res.data.scannedIpos} IPOs — ${res.data.newConflicts} new conflicts found (${res.data.skippedDuplicates} duplicates skipped).`
      );
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const resolveMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED_A' | 'APPROVED_B' | 'REJECTED' | 'RESOLVED_MANUAL' }) =>
      resolveConflict(id, decision, decisionNote),
    onSuccess: () => {
      setActiveConflict(null);
      setDecisionNote('');
      invalidateAll();
      notify('ok', 'Resolution recorded in audit trail.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const rollbackMut = useMutation({
    mutationFn: rollbackConflict,
    onSuccess: () => {
      invalidateAll();
      notify('ok', 'Conflict rolled back to previous state.');
    },
    onError: (e) => notify('err', (e as Error).message),
  });

  const ov = overviewQuery.data?.data;

  const distScale = useMemo(
    () =>
      computeNiceScale(
        (ov?.distribution ?? []).map((d) => d.count),
        { tickCount: 5, includeZero: true, padRatio: 0.1 }
      ),
    [ov?.distribution]
  );

  const failScale = useMemo(
    () =>
      computeNiceScale(
        (ov?.failureHistory ?? []).flatMap((f) => [f.failures, f.successes]),
        { tickCount: 4, includeZero: true, padRatio: 0.1 }
      ),
    [ov?.failureHistory]
  );

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <SeoHead
        title="Data Reliability & Verification Centre"
        description="Live source health monitor, IPO completeness scoring, cross-source conflict detection, and transparent source provenance."
        canonicalPath="/data-reliability"
      />

      <PageHeader
        title="Data Reliability Centre"
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'Data Reliability' }]}
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isAdmin && (
              <Button
                variant="primary"
                size="sm"
                loading={scanMut.isPending}
                onClick={() => scanMut.mutate()}
              >
                {scanMut.isPending ? 'Scanning…' : 'Run Validation Scan'}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              loading={overviewQuery.isFetching}
              leftIcon={<RefreshCw size={13} />}
              onClick={invalidateAll}
            >
              Refresh
            </Button>
          </div>
        }
      />

      <div
        role="note"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          background: 'var(--color-surface-secondary)',
          fontSize: 12,
          color: 'var(--color-text-secondary)',
        }}
      >
        <ShieldCheck size={15} color="var(--color-accent)" style={{ flexShrink: 0 }} />
        <span>
          <strong>Completeness ≠ Accuracy:</strong> A 100% score means required fields are present, not guaranteed accurate. Provider health uses passive telemetry — zero artificial requests to NSE/BSE.
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '9px 12px',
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
          <button type="button" onClick={() => setFeedback(null)} style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'flex' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 10 }}>
        <Card compact>
          <StatDisplay
            label="Data Health Score"
            value={ov ? `${ov.overallHealthScore}/100` : null}
            tone={ov ? (ov.overallHealthScore >= 75 ? 'positive' : ov.overallHealthScore >= 50 ? 'default' : 'negative') : 'default'}
            meta={ov ? `${ov.operationalCount}/${ov.configuredCount} active` : undefined}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Avg Completeness"
            value={ov ? `${ov.avgCompletenessPct}%` : null}
            meta={ov ? `${ov.trackedIpos} IPOs evaluated` : undefined}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Open Conflicts"
            value={ov ? ov.unresolvedConflicts : null}
            tone={ov && ov.unresolvedConflicts > 0 ? 'negative' : 'positive'}
            meta={ov ? `${ov.criticalConflicts} high/critical` : undefined}
          />
        </Card>
        <Card compact>
          <StatDisplay
            label="Pending Verification"
            value={ov ? ov.pendingVerifications : null}
            meta={ov ? `${ov.staleRecords} stale GMP` : undefined}
          />
        </Card>
      </div>

      <Tabs
        items={[
          { id: 'overview', label: 'Source Health & Charts' },
          { id: 'completeness', label: 'Completeness Scores' },
          ...(isAdmin
            ? [
                { id: 'conflicts', label: `Conflicts (${ov?.unresolvedConflicts ?? 0})` },
                { id: 'history', label: 'Audit History' },
              ]
            : []),
        ]}
        activeId={tab}
        onChange={(id) => setTab(id as typeof tab)}
      />

      {overviewQuery.isError && (
        <ErrorState message={(overviewQuery.error as Error).message} onRetry={() => void overviewQuery.refetch()} />
      )}

      {/* TAB 1: Source Health + Charts */}
      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 12 }}>
            <Card compact>
              <SectionHeader title="IPO Completeness Distribution" />
              {overviewQuery.isLoading || !ov ? (
                <Skeleton height={200} />
              ) : (
                <div style={{ width: '100%', height: 200 }}>
                  <ResponsiveContainer>
                    <BarChart data={ov.distribution} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                      <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} height={22} />
                      <YAxis
                        domain={distScale.domain}
                        ticks={distScale.ticks}
                        width={36}
                        tickFormatter={(v: number) => formatCompactAxisTick(v, 'plain')}
                        tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip cursor={{ fill: 'var(--color-surface-hover)' }} contentStyle={TOOLTIP_STYLE} />
                      <Bar dataKey="count" name="IPOs" radius={[3, 3, 0, 0]} maxBarSize={44}>
                        {ov.distribution.map((d) => (
                          <Cell
                            key={d.bucket}
                            fill={d.bucket === '75–100%' ? 'var(--color-positive)' : d.bucket === '50–75%' ? 'var(--color-chart-primary)' : d.bucket === '25–50%' ? 'var(--color-highlight)' : 'var(--color-negative)'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card compact>
              <SectionHeader title="Passive Source Call Telemetry (Hourly)" />
              {overviewQuery.isLoading || !ov ? (
                <Skeleton height={200} />
              ) : ov.failureHistory.length === 0 ? (
                <EmptyState
                  title="No external fetches recorded yet"
                  description="Telemetry populates passively when live quotes or GMP feeds are requested."
                />
              ) : (
                <div style={{ width: '100%', height: 200 }}>
                  <ResponsiveContainer>
                    <BarChart data={ov.failureHistory} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="hourLabel"
                        tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
                        axisLine={false}
                        tickLine={false}
                        height={22}
                        tickFormatter={(v: string) => v.slice(11, 16)}
                      />
                      <YAxis
                        domain={failScale.domain}
                        ticks={failScale.ticks}
                        width={36}
                        tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip cursor={{ fill: 'var(--color-surface-hover)' }} contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                      <Bar dataKey="successes" name="Success" fill="var(--color-positive)" radius={[3, 3, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="failures" name="Failures" fill="var(--color-negative)" radius={[3, 3, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {/* Source Health Table */}
          <Card compact>
            <SectionHeader
              title="Provider Health Monitor"
              action={ov ? <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Updated {formatTimestamp(ov.updatedAt)}</span> : undefined}
            />
            {overviewQuery.isLoading || !ov ? (
              <Skeleton height={220} />
            ) : (
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                      <th style={{ padding: '9px 8px' }}>Provider</th>
                      <th style={{ padding: '9px 8px' }}>Status</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Success %</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Avg Latency</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Cons. Fails</th>
                      <th style={{ padding: '9px 8px' }}>Last Success</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ov.sources.map((src) => (
                      <tr key={src.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '9px 8px', minWidth: 190 }}>
                          <div style={{ fontWeight: 600 }}>{src.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{src.category}</div>
                        </td>
                        <td style={{ padding: '9px 8px' }}>
                          <Badge tone={PROVIDER_TONE[src.status]}>{src.status.replaceAll('_', ' ')}</Badge>
                        </td>
                        <td style={{ padding: '9px 8px', textAlign: 'right' }}>
                          {src.successPct !== null ? `${src.successPct}%` : '—'}
                        </td>
                        <td style={{ padding: '9px 8px', textAlign: 'right' }}>
                          {src.avgResponseMs !== null ? `${src.avgResponseMs} ms` : '—'}
                        </td>
                        <td style={{ padding: '9px 8px', textAlign: 'right', color: src.consecutiveFailures > 0 ? 'var(--color-negative)' : undefined, fontWeight: src.consecutiveFailures > 0 ? 700 : 400 }}>
                          {src.consecutiveFailures}
                        </td>
                        <td style={{ padding: '9px 8px', fontSize: 11.5, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                          {src.lastSuccessAt ? formatTimestamp(src.lastSuccessAt) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: Completeness Scores */}
      {tab === 'completeness' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 'min(100%, 220px)', maxWidth: 340 }}>
              <SearchInput
                value={compSearch}
                onChange={(e) => { setCompSearch(e.target.value); setCompPage(1); }}
                placeholder="Search IPO…"
              />
            </div>
            <Select
              aria-label="Category"
              value={compCat}
              onChange={(e) => { setCompCat(e.target.value); setCompPage(1); }}
              options={[
                { value: '', label: 'All categories' },
                { value: 'MAINBOARD', label: 'Mainboard' },
                { value: 'SME', label: 'SME' },
              ]}
            />
            <Select
              aria-label="Sort completeness"
              value={compSort}
              onChange={(e) => setCompSort(e.target.value as typeof compSort)}
              options={[
                { value: 'scoreDesc', label: 'Highest completeness' },
                { value: 'scoreAsc', label: 'Lowest completeness' },
                { value: 'nameAsc', label: 'Name A–Z' },
              ]}
            />
          </div>

          {compQuery.isError ? (
            <ErrorState message={(compQuery.error as Error).message} onRetry={() => void compQuery.refetch()} />
          ) : compQuery.isLoading ? (
            <Skeleton height={220} />
          ) : (
            <Card compact>
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                      <th style={{ padding: '9px 8px' }}>IPO</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right' }}>Score</th>
                      <th style={{ padding: '9px 8px' }}>Progress</th>
                      <th style={{ padding: '9px 8px' }}>Missing Count</th>
                      <th style={{ padding: '9px 8px' }}>Unverified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(compQuery.data?.data.items ?? []).map((item) => (
                      <tr key={item.slug} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '9px 8px', minWidth: 190 }}>
                          <Link to={`/ipos/${item.slug}`} style={{ fontWeight: 600, color: 'var(--color-text)' }}>
                            {item.companyName}
                          </Link>
                          <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                            {item.category} · {item.status}
                          </div>
                        </td>
                        <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 700, color: item.overallPct >= 75 ? 'var(--color-positive)' : item.overallPct >= 50 ? 'var(--color-accent)' : 'var(--color-highlight)' }}>
                          {item.overallPct.toFixed(1)}%
                        </td>
                        <td style={{ padding: '9px 8px', minWidth: 120 }}>
                          <div style={{ height: 6, borderRadius: 999, background: 'var(--color-surface-secondary)', overflow: 'hidden' }}>
                            <div
                              style={{
                                height: '100%',
                                width: `${Math.min(100, item.overallPct)}%`,
                                background: item.overallPct >= 75 ? 'var(--color-positive)' : item.overallPct >= 50 ? 'var(--color-accent)' : 'var(--color-highlight)',
                              }}
                            />
                          </div>
                        </td>
                        <td style={{ padding: '9px 8px', color: 'var(--color-text-secondary)', fontSize: 11.5 }}>
                          {item.missingFields.length} field{item.missingFields.length !== 1 ? 's' : ''}
                          {item.missingFields.length > 0 && (
                            <span style={{ color: 'var(--color-text-muted)' }}> ({item.missingFields.slice(0, 3).join(', ')}{item.missingFields.length > 3 ? '…' : ''})</span>
                          )}
                        </td>
                        <td style={{ padding: '9px 8px' }}>
                          {item.unverifiedFields.length === 0 ? (
                            <Badge tone="positive">Core verified</Badge>
                          ) : (
                            <Badge tone="highlight">{item.unverifiedFields.length} pending</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {compQuery.data && compQuery.data.data.pagination.totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, fontSize: 12 }}>
                  <span style={{ color: 'var(--color-text-muted)' }}>
                    Page {compQuery.data.data.pagination.page} of {compQuery.data.data.pagination.totalPages}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button size="sm" variant="secondary" disabled={compPage <= 1} onClick={() => setCompPage((p) => p - 1)}>Prev</Button>
                    <Button size="sm" variant="secondary" disabled={compPage >= compQuery.data.data.pagination.totalPages} onClick={() => setCompPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: Admin Conflicts & Resolution Workspace */}
      {tab === 'conflicts' && isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 'min(100%, 200px)', maxWidth: 320 }}>
              <SearchInput
                value={confSearch}
                onChange={(e) => { setConfSearch(e.target.value); setConfPage(1); }}
                placeholder="Search company or rule…"
              />
            </div>
            <Select
              aria-label="Severity"
              value={confSev}
              onChange={(e) => { setConfSev(e.target.value); setConfPage(1); }}
              options={[
                { value: '', label: 'All severities' },
                { value: 'CRITICAL', label: 'Critical' },
                { value: 'HIGH', label: 'High' },
                { value: 'MEDIUM', label: 'Medium' },
                { value: 'LOW', label: 'Low' },
              ]}
            />
            <Select
              aria-label="Resolution status"
              value={confStatus}
              onChange={(e) => { setConfStatus(e.target.value); setConfPage(1); }}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'OPEN', label: 'Open' },
                { value: 'APPROVED_A', label: 'Approved A' },
                { value: 'APPROVED_B', label: 'Approved B' },
                { value: 'REJECTED', label: 'Rejected' },
              ]}
            />
          </div>

          {conflictsQuery.isError ? (
            <ErrorState message={(conflictsQuery.error as Error).message} onRetry={() => void conflictsQuery.refetch()} />
          ) : conflictsQuery.isLoading ? (
            <Skeleton height={200} />
          ) : (conflictsQuery.data?.data.items.length ?? 0) === 0 ? (
            <EmptyState
              title="No conflicts found"
              description="Click Run Validation Scan above to cross-check issue arithmetic, shareholding totals, price bands, and external snapshots."
            />
          ) : (
            <Card compact>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {conflictsQuery.data!.data.items.map((c, idx) => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 12,
                      flexWrap: 'wrap',
                      padding: '12px 2px',
                      borderBottom: idx < conflictsQuery.data!.data.items.length - 1 ? '1px solid var(--color-border)' : 'none',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: '1 1 280px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
                        <Badge tone={SEV_TONE[c.severity]}>{c.severity}</Badge>
                        <Badge tone={c.status === 'OPEN' ? 'highlight' : 'positive'}>{c.status.replaceAll('_', ' ')}</Badge>
                        <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{c.ruleCode}</span>
                      </div>
                      <Link to={`/ipos/${c.ipoSlug}`} style={{ fontWeight: 650, fontSize: 13.5, color: 'var(--color-text)' }}>
                        {c.companyName} — <code>{c.fieldName}</code>
                      </Link>
                      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 4 }}>
                        <span><strong>A ({c.sourceAName}):</strong> {c.sourceAValue}</span>
                        <span><strong>B ({c.sourceBName}):</strong> {c.sourceBValue}</span>
                        <span style={{ color: 'var(--color-negative)', fontWeight: 600 }}>Δ {c.difference}</span>
                      </div>
                      {c.verificationNotes && (
                        <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)', marginTop: 4 }}>
                          Note: {c.verificationNotes}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      {c.status === 'OPEN' ? (
                        <Button size="sm" variant="primary" onClick={() => { setActiveConflict(c); setDecisionNote(''); }}>
                          Review
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<RotateCcw size={12} />}
                          loading={rollbackMut.isPending && rollbackMut.variables === c.id}
                          onClick={() => rollbackMut.mutate(c.id)}
                        >
                          Rollback
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: Admin Verification Audit History */}
      {tab === 'history' && isAdmin && (
        <Card compact>
          <SectionHeader title="Verification Decisions & Audit Log" />
          {historyQuery.isLoading ? (
            <Skeleton height={180} />
          ) : (historyQuery.data?.data.items.length ?? 0) === 0 ? (
            <EmptyState title="No verification decisions yet" description="Approvals, rejections, and rollbacks appear here automatically." />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-border-strong)', textAlign: 'left', fontSize: 11, textTransform: 'uppercase', color: 'var(--color-text-secondary)' }}>
                    <th style={{ padding: '8px' }}>Time</th>
                    <th style={{ padding: '8px' }}>IPO / Field</th>
                    <th style={{ padding: '8px' }}>Decision</th>
                    <th style={{ padding: '8px' }}>Value / Source</th>
                    <th style={{ padding: '8px' }}>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {historyQuery.data!.data.items.map((h) => (
                    <tr key={h.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '8px', whiteSpace: 'nowrap', fontSize: 11.5 }}>{formatTimestamp(h.verifiedAt)}</td>
                      <td style={{ padding: '8px' }}><strong>{h.companyName}</strong> · <code>{h.fieldName}</code></td>
                      <td style={{ padding: '8px' }}><Badge tone={h.action === 'ROLLBACK' || h.action === 'REJECTED' ? 'negative' : 'positive'}>{h.action}</Badge></td>
                      <td style={{ padding: '8px', fontSize: 11.5 }}>
                        {h.selectedValue ?? '—'} <span style={{ color: 'var(--color-text-muted)' }}>({h.sourceName})</span>
                        {h.sourceUrl && (
                          <a href={h.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 4, color: 'var(--color-accent)' }}>
                            <ExternalLink size={10} />
                          </a>
                        )}
                      </td>
                      <td style={{ padding: '8px', color: 'var(--color-text-secondary)', fontSize: 11.5 }}>{h.verificationNotes ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Resolve Conflict Modal */}
      <Modal
        open={Boolean(activeConflict)}
        title={activeConflict ? `Resolve ${activeConflict.companyName}` : 'Resolve Conflict'}
        onClose={() => setActiveConflict(null)}
      >
        {activeConflict && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
              Field: <strong>{activeConflict.fieldName}</strong> · Rule: <code>{activeConflict.ruleCode}</code>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{ padding: 10, borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Source A · {activeConflict.sourceAName}</div>
                <div style={{ fontWeight: 650, marginTop: 4 }}>{activeConflict.sourceAValue}</div>
              </div>
              <div style={{ padding: 10, borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Source B · {activeConflict.sourceBName}</div>
                <div style={{ fontWeight: 650, marginTop: 4 }}>{activeConflict.sourceBValue}</div>
              </div>
            </div>
            <Input
              label="Verification Notes"
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              placeholder="Verified against official RHP / exchange filing"
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
              <Button size="sm" variant="danger" loading={resolveMut.isPending} onClick={() => resolveMut.mutate({ id: activeConflict.id, decision: 'REJECTED' })}>
                Reject
              </Button>
              <Button size="sm" variant="secondary" loading={resolveMut.isPending} onClick={() => resolveMut.mutate({ id: activeConflict.id, decision: 'APPROVED_A' })}>
                Approve A
              </Button>
              <Button size="sm" variant="primary" loading={resolveMut.isPending} onClick={() => resolveMut.mutate({ id: activeConflict.id, decision: 'APPROVED_B' })}>
                Approve B
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </motion.div>
  );
}
