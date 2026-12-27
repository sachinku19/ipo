import { useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type {
  GmpObservationEntry,
  ListingScenarioOutcome,
  SubscriptionSnapshotRecord,
} from '@ipovista/shared-types';
import {
  formatCrore,
  formatInr,
  formatSubscription,
  formatTimestamp,
} from '../../lib/format';
import {
  computeListingScenarioLocal,
  evaluateSentimentQuadrant,
} from '../../services/stage4Service';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Input,
  SectionHeader,
  StatDisplay,
} from '../ui';
import styles from './MarketBlocks.module.css';

export function MarketDataDisclaimer({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className={styles.disclaimer} role="note">
      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
      <div>
        <strong>{title}:</strong> {body}
      </div>
    </div>
  );
}

export function GmpSourceBadge({
  sourceType,
  verificationStatus,
}: {
  sourceType: GmpObservationEntry['sourceType'];
  verificationStatus: GmpObservationEntry['verificationStatus'];
}) {
  const label =
    sourceType === 'authorized-api'
      ? 'Authorized provider'
      : sourceType === 'user-submitted'
        ? 'User-submitted'
        : sourceType === 'unofficial-tracker'
          ? 'Unofficial observation'
          : 'No source';
  return (
    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
      <Badge tone={sourceType === 'authorized-api' ? 'accent' : 'highlight'}>{label}</Badge>
      <Badge tone={verificationStatus === 'VERIFIED' ? 'positive' : 'neutral'}>{verificationStatus}</Badge>
    </span>
  );
}

export function GmpFreshnessIndicator({
  observedAt,
  sourceName,
}: {
  observedAt: string | null;
  sourceName: string | null;
}) {
  return (
    <span style={{ fontSize: 'var(--text-meta)', color: 'var(--color-text-secondary)' }}>
      {sourceName ? `Source: ${sourceName} • ` : ''}
      Observed: {observedAt ? formatTimestamp(observedAt) : 'Unavailable'}
    </span>
  );
}

export function GmpOverviewCard({
  item,
}: {
  item: GmpObservationEntry;
}) {
  return (
    <Card compact>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <Link to={`/gmp/${item.slug}`} style={{ fontWeight: 600, color: 'var(--color-text)' }}>
            {item.companyName}
          </Link>
          <div style={{ marginTop: 4 }}>
            <GmpSourceBadge sourceType={item.sourceType} verificationStatus={item.verificationStatus} />
          </div>
        </div>
        <Badge tone="neutral">{item.category}</Badge>
      </div>
      <div className={styles.grid3} style={{ marginTop: 12 }}>
        <StatDisplay label="Latest GMP" value={item.value !== null ? formatInr(item.value) : 'N/A'} />
        <StatDisplay label="GMP %" value={item.percentage !== null ? `${item.percentage.toFixed(2)}%` : 'N/A'} />
        <StatDisplay label="Hyp. Listing" value={item.hypotheticalListingPrice !== null ? formatInr(item.hypotheticalListingPrice) : 'N/A'} />
      </div>
      <div style={{ marginTop: 10 }}>
        <GmpFreshnessIndicator observedAt={item.observedAt} sourceName={item.sourceName} />
      </div>
    </Card>
  );
}

export function GmpTrendChart({
  history,
}: {
  history: Array<{ observedAt: string; value: number | null; sourceName?: string }>;
}) {
  const points = history.filter((h) => h.value !== null);
  return (
    <Card>
      <SectionHeader
        title="GMP Historical Observations"
        subtitle="Plots only actual timestamped observations — missing points are never interpolated."
      />
      {points.length === 0 ? (
        <EmptyState
          title="No historical GMP observations available"
          description="IPOVISTA does not invent or interpolate unofficial grey market prices."
        />
      ) : (
        <div style={{ width: '100%', height: 250 }}>
          <ResponsiveContainer>
            <LineChart data={points} margin={{ top: 8, right: 14, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis dataKey="observedAt" tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} />
              <Tooltip contentStyle={{ background: 'var(--color-surface-elevated)', color: 'var(--color-text)', borderRadius: 10, border: '1px solid var(--color-border)', fontSize: 12 }} />
              <Line type="linear" dataKey="value" name="GMP (₹)" stroke="var(--color-chart-secondary)" strokeWidth={2.2} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function GmpHistoryTable({
  rows,
}: {
  rows: Array<{ id: string; observedAt: string; value: number | null; sourceName: string; verificationStatus: string }>;
}) {
  return (
    <Card compact>
      <DataTable
        rows={rows}
        getRowKey={(r) => r.id}
        emptyMessage="No historical GMP records stored."
        columns={[
          { key: 'time', header: 'Observed At', render: (r) => formatTimestamp(r.observedAt) },
          { key: 'val', header: 'GMP (₹)', align: 'right', render: (r) => (r.value !== null ? formatInr(r.value) : 'N/A') },
          { key: 'src', header: 'Source', render: (r) => r.sourceName },
          { key: 'ver', header: 'Status', render: (r) => <Badge tone={r.verificationStatus === 'VERIFIED' ? 'positive' : 'highlight'}>{r.verificationStatus}</Badge> },
        ]}
      />
    </Card>
  );
}

export function SubscriptionTable({
  rows,
}: {
  rows: SubscriptionSnapshotRecord[];
}) {
  return (
    <Card compact>
      <DataTable
        rows={rows}
        getRowKey={(r) => r.id}
        emptyMessage="No subscription snapshots available yet."
        columns={[
          {
            key: 'company',
            header: 'IPO',
            render: (r) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Link to={`/ipos/${r.slug}`} style={{ fontWeight: 600 }}>{r.companyName}</Link>
                {r.isDevelopmentFixture && <span><Badge tone="highlight">Dev Fixture • Reported</Badge></span>}
              </div>
            ),
          },
          { key: 'size', header: 'Issue Size', align: 'right', render: (r) => formatCrore(r.issueSizeCr) },
          { key: 'qib', header: 'QIB', align: 'right', render: (r) => formatSubscription(r.qib) },
          { key: 'nii', header: 'NII', align: 'right', render: (r) => formatSubscription(r.nii) },
          { key: 'retail', header: 'Retail', align: 'right', render: (r) => formatSubscription(r.retail) },
          { key: 'total', header: 'Total', align: 'right', render: (r) => <strong style={{ color: 'var(--color-accent)' }}>{formatSubscription(r.total)}</strong> },
          { key: 'updated', header: 'Recorded', render: (r) => <span style={{ fontSize: 11.5, color: 'var(--color-text-secondary)' }}>{formatTimestamp(r.recordedAt)}</span> },
        ]}
      />
    </Card>
  );
}

export function SubscriptionCategoryChart({
  rows,
}: {
  rows: SubscriptionSnapshotRecord[];
}) {
  const data = rows.map((r) => ({
    name: r.companyName.split(' ')[0],
    QIB: r.qib ?? 0,
    NII: r.nii ?? 0,
    Retail: r.retail ?? 0,
    Total: r.total ?? 0,
  }));

  return (
    <Card>
      <SectionHeader
        title="Category Subscription Comparison (x)"
        subtitle="QIB, NII, Retail, and Total reported multiples."
      />
      {data.length === 0 ? (
        <EmptyState
          title="No category-level data to chart"
          description="Category charts populate automatically once exchange bidding snapshots are recorded."
        />
      ) : (
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} />
              <Tooltip contentStyle={{ background: 'var(--color-surface-elevated)', color: 'var(--color-text)', borderRadius: 10, border: '1px solid var(--color-border)', fontSize: 12 }} />
              <Bar dataKey="QIB" fill="var(--color-chart-primary)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="NII" fill="var(--color-chart-secondary)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Retail" fill="var(--color-info)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Total" fill="var(--color-chart-tertiary)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function SubscriptionTimeline({
  snapshots,
}: {
  snapshots: Array<{ recordedAt: string; total: number | null; sourceName: string }>;
}) {
  return (
    <Card>
      <SectionHeader title="Snapshot Timeline" subtitle="Successive reporting snapshots are preserved append-only." />
      {snapshots.length === 0 ? (
        <EmptyState title="No timeline snapshots" description="Add snapshots to track Day 1 → Day 3 momentum." />
      ) : (
        <DataTable
          rows={snapshots}
          getRowKey={(s) => `${s.recordedAt}-${s.sourceName}`}
          columns={[
            { key: 'time', header: 'Recorded At', render: (s) => formatTimestamp(s.recordedAt) },
            { key: 'total', header: 'Total Multiple', align: 'right', render: (s) => formatSubscription(s.total) },
            { key: 'src', header: 'Source', render: (s) => s.sourceName },
          ]}
        />
      )}
    </Card>
  );
}

export function DemandMomentumCard({
  absoluteChange,
  relativeChangePct,
}: {
  absoluteChange: number | null;
  relativeChangePct: number | null;
}) {
  return (
    <Card compact>
      <SectionHeader title="Demand Momentum" subtitle="Snapshot-to-snapshot change in subscription multiple." />
      <div className={styles.grid3}>
        <StatDisplay
          label="Absolute Change"
          value={absoluteChange !== null ? `${absoluteChange > 0 ? '+' : ''}${absoluteChange.toFixed(2)}x` : null}
        />
        <StatDisplay
          label="Relative Change"
          value={relativeChangePct !== null ? `${relativeChangePct > 0 ? '+' : ''}${relativeChangePct.toFixed(2)}%` : null}
        />
        <StatDisplay label="Interpretation" value={absoluteChange !== null ? 'Snapshot delta' : 'Needs ≥2 snapshots'} />
      </div>
    </Card>
  );
}

export function PotentialReturnSummary({ outcome }: { outcome: ListingScenarioOutcome }) {
  const positive = outcome.profitOrLoss >= 0;
  return (
    <Card compact>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong>{outcome.name}</strong>
        <Badge tone={positive ? 'positive' : 'negative'}>
          {outcome.assumedReturnPct >= 0 ? '+' : ''}{outcome.assumedReturnPct}%
        </Badge>
      </div>
      <div style={{ fontSize: 20, fontWeight: 700 }} className={`tabular-nums ${positive ? styles.positive : styles.negative}`}>
        {positive ? '+' : ''}{formatInr(outcome.profitOrLoss)}
      </div>
      <div style={{ marginTop: 6, fontSize: 'var(--text-meta)', color: 'var(--color-text-secondary)' }}>
        Assumed listing: {formatInr(outcome.assumedListingPrice)} • Value: {formatInr(outcome.listingValue)}
      </div>
    </Card>
  );
}

export function ScenarioComparison({ outcomes }: { outcomes: ListingScenarioOutcome[] }) {
  return (
    <div className={styles.grid3}>
      {outcomes.map((o) => (
        <PotentialReturnSummary key={o.name} outcome={o} />
      ))}
    </div>
  );
}

export function ListingScenarioCalculator({
  defaultPrice = 539,
  defaultLotSize = 27,
}: {
  defaultPrice?: number;
  defaultLotSize?: number;
}) {
  const [issuePrice, setIssuePrice] = useState(String(defaultPrice));
  const [lotSize, setLotSize] = useState(String(defaultLotSize));
  const [lots, setLots] = useState('1');
  const [bearishPct, setBearishPct] = useState('-10');
  const [neutralPct, setNeutralPct] = useState('0');
  const [bullishPct, setBullishPct] = useState('25');

  const p = Number(issuePrice);
  const ls = Number(lotSize);
  const l = Number(lots);
  const valid = p > 0 && ls > 0 && l > 0;

  const outcomes: ListingScenarioOutcome[] = valid
    ? [
        { name: 'Bearish', pct: Number(bearishPct) },
        { name: 'Neutral', pct: Number(neutralPct) },
        { name: 'Bullish', pct: Number(bullishPct) },
      ].map((s) => {
        const calc = computeListingScenarioLocal(p, Math.floor(ls), Math.floor(l), s.pct)!;
        return { name: s.name, ...calc };
      })
    : [];

  const reset = () => {
    setIssuePrice(String(defaultPrice));
    setLotSize(String(defaultLotSize));
    setLots('1');
    setBearishPct('-10');
    setNeutralPct('0');
    setBullishPct('25');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <SectionHeader
          title="Scenario Inputs"
          subtitle="Adjust issue price, lot size, lots, and hypothetical listing return assumptions."
          action={
            <Button variant="ghost" size="sm" leftIcon={<RotateCcw size={13} />} onClick={reset}>
              Reset
            </Button>
          }
        />
        <div className={styles.formGrid}>
          <Input label="Issue Price (₹)" type="number" min={1} value={issuePrice} onChange={(e) => setIssuePrice(e.target.value)} />
          <Input label="Lot Size (shares)" type="number" min={1} value={lotSize} onChange={(e) => setLotSize(e.target.value)} />
          <Input label="Number of Lots" type="number" min={1} value={lots} onChange={(e) => setLots(e.target.value)} />
          <Input label="Bearish (%)" type="number" value={bearishPct} onChange={(e) => setBearishPct(e.target.value)} />
          <Input label="Neutral (%)" type="number" value={neutralPct} onChange={(e) => setNeutralPct(e.target.value)} />
          <Input label="Bullish (%)" type="number" value={bullishPct} onChange={(e) => setBullishPct(e.target.value)} />
        </div>
        {valid && (
          <div style={{ marginTop: 12, fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
            Total shares: <strong>{Math.floor(ls) * Math.floor(l)}</strong> • Investment amount:{' '}
            <strong className="tabular-nums">{formatInr(outcomes[0].investmentAmount)}</strong>
          </div>
        )}
      </Card>

      {valid ? (
        <ScenarioComparison outcomes={outcomes} />
      ) : (
        <EmptyState title="Enter positive values" description="Issue price, lot size, and lots must all be greater than zero." />
      )}
    </div>
  );
}

export function SentimentMatrix({
  gmpPct,
  totalSubscription,
}: {
  gmpPct: number | null;
  totalSubscription: number | null;
}) {
  const result = evaluateSentimentQuadrant(gmpPct, totalSubscription);
  const cells = [
    { key: 'HIGH_GMP_HIGH_SUB', title: 'High GMP + High Subscription', desc: 'Both unofficial sentiment and reported subscription demand are elevated. Neither guarantees listing gains.' },
    { key: 'HIGH_GMP_LOW_SUB', title: 'High GMP + Low Subscription', desc: 'Unofficial sentiment and actual subscription participation differ.' },
    { key: 'LOW_GMP_HIGH_SUB', title: 'Low GMP + High Subscription', desc: 'Strong subscription demand does not necessarily imply strong unofficial market sentiment.' },
    { key: 'LOW_GMP_LOW_SUB', title: 'Low GMP + Low Subscription', desc: 'Both observed indicators are relatively weak, subject to data freshness and context.' },
  ];

  return (
    <Card>
      <SectionHeader
        title="GMP vs Subscription Sentiment Matrix"
        subtitle="Descriptive combinations only — never a probability of listing gains."
        action={<Badge tone={result.quadrant === 'INSUFFICIENT_DATA' ? 'neutral' : 'accent'}>{result.quadrant.replaceAll('_', ' ')}</Badge>}
      />
      <div className={styles.matrixGrid}>
        {cells.map((c) => (
          <div key={c.key} className={`${styles.matrixCell} ${result.quadrant === c.key ? styles.matrixCellActive : ''}`}>
            <strong style={{ display: 'block', marginBottom: 4 }}>{c.title}</strong>
            <span>{c.desc}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
