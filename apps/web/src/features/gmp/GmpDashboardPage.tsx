import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  GitMerge,
  Plus,
  ShieldAlert,
  Timer,
  Trash2,
} from 'lucide-react';
import { COMPLIANCE_COPY, ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import {
  createGmpObservation,
  deleteGmpObservation,
  fetchGmpConsensusList,
  type GmpConsensusItem,
} from '../../services/stage4Service';
import { formatDateShort, formatInr } from '../../lib/format';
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
  Skeleton,
  StatDisplay,
  type BadgeProps,
} from '../../components/ui';
import { MarketDataDisclaimer } from '../../components/market/MarketBlocks';

const CONF_TONE: Record<GmpConsensusItem['confidence'], BadgeProps['tone']> = {
  HIGH: 'positive',
  MEDIUM: 'accent',
  LOW: 'highlight',
  UNVERIFIED: 'neutral',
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
          <Link
            to={`/gmp/${item.slug}`}
            style={{ fontWeight: 650, fontSize: '1rem', color: 'var(--color-text)' }}
          >
            {item.companyName}
          </Link>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            <Badge tone={item.category === 'SME' ? 'highlight' : 'neutral'}>
              {item.category === 'SME' ? 'SME' : 'Mainboard'}
            </Badge>
            <Badge tone={CONF_TONE[item.confidence]}>
              {item.confidence} confidence
            </Badge>
            <Badge tone="neutral">
              {item.includedSourcesCount} active source{item.includedSourcesCount === 1 ? '' : 's'}
            </Badge>
            {item.outlierCount > 0 && (
              <Badge tone="negative">{item.outlierCount} outlier filtered</Badge>
            )}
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
          value={
            item.min !== null && item.max !== null
              ? `${formatInr(item.min)} – ${formatInr(item.max)}`
              : '—'
          }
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
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={delMutation.isPending}
                        onClick={() => delMutation.mutate(src.id)}
                      >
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

export function GmpDashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | 'MAINBOARD' | 'SME'>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);
  const [ipoSlug, setIpoSlug] = useState('');
  const [value, setValue] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [notes, setNotes] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['gmp-consensus', search, category],
    queryFn: ({ signal }) => fetchGmpConsensusList({ search: search || undefined, category }, signal),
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

  const resp = data?.data;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!ipoSlug.trim() || !sourceName.trim() || !Number.isFinite(Number(value))) return;
    addMutation.mutate();
  };

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <PageHeader
        title="GMP Consensus"
        description="Multi-source unofficial observations aggregated with outlier filtering and recency weighting — kept strictly separate from official filings."
        breadcrumb={[{ label: 'Dashboard', to: ROUTE_PATHS.overview }, { label: 'GMP Consensus' }]}
        actions={
          isAdmin && resp?.enabled ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus size={14} />}
              onClick={() => setShowAddForm((v) => !v)}
            >
              Add Cited Source
            </Button>
          ) : undefined
        }
      />

      <MarketDataDisclaimer title="Unofficial Observation" body={COMPLIANCE_COPY.gmpNotice} />

      {isAdmin && resp?.enabled && showAddForm && (
        <Card>
          <SectionHeader title="Log Cited Observation" subtitle="Record an attributed external source quote — never fabricated." />
          <form
            onSubmit={onSubmit}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 10, alignItems: 'end' }}
          >
            <Input label="IPO Slug" value={ipoSlug} onChange={(e) => setIpoSlug(e.target.value)} placeholder="conceptia-technologies-ipo" required />
            <Input label="Quote (₹ / share)" type="number" step="0.5" value={value} onChange={(e) => setValue(e.target.value)} placeholder="20" required />
            <Input label="Source Name" value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder="Tracker Name" required />
            <Input label="Source URL" type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://..." />
            <Input label="Note (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Date or context" />
            <Button type="submit" loading={addMutation.isPending}>Save Observation</Button>
          </form>
          {addMutation.error && (
            <p style={{ marginTop: 8, fontSize: 12, color: 'var(--color-negative)' }}>
              {(addMutation.error as Error).message}
            </p>
          )}
        </Card>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 'min(100%, 220px)', maxWidth: 360 }}>
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search IPO company..."
          />
        </div>
        <div style={{ display: 'inline-flex', gap: 4, padding: 3, borderRadius: 'var(--radius-md)', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          {(['ALL', 'MAINBOARD', 'SME'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              style={{
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                padding: '6px 12px',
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
      </div>

      {error ? (
        <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton height={220} />
      ) : !resp?.enabled ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <Card>
            <EmptyState
              icon={<ShieldAlert size={24} color="var(--color-highlight)" />}
              title="GMP module restricted by compliance configuration"
              description="Consensus engine is ready and tested. Enable GMP_MODULE_ENABLED=true only after legal review and licensed source integration. No unofficial prices are fabricated or scraped."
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
              subtitle="recency-weighted-iqr-consensus-v1 — activates automatically when sources are enabled"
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
      ) : resp.items.length === 0 ? (
        <EmptyState
          title="No cited observations recorded yet"
          description={
            isAdmin
              ? 'Use "Add Cited Source" above to record attributed observations for an IPO.'
              : 'No licensed or reviewed source observations have been added yet.'
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {resp.items.map((item) => (
            <ConsensusBreakdownCard
              key={item.slug}
              item={item}
              isAdmin={isAdmin}
              onDeleted={() => void refetch()}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}
