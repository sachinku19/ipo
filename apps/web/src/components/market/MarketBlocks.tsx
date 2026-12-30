import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  ChevronsUp,
  Coins,
  Equal,
  Info,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Legend,
  ReferenceDot,
  ReferenceLine,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  computeNiceScale,
  computePriceAnalytics,
  formatCompactAxisTick,
} from '../../lib/chartAlgorithms';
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
  const points = history
    .filter((h): h is { observedAt: string; value: number; sourceName?: string } => h.value !== null)
    .map((h) => ({
      ...h,
      label: formatTimestamp(h.observedAt).replace(/,\s*\d{4}/, ''),
    }));
  const vals = points.map((p) => p.value);
  const scale = computeNiceScale(vals, { tickCount: 5, includeZero: false, padRatio: 0.08 });
  const analytics = computePriceAnalytics(vals);
  const highPt = analytics ? points[analytics.highIdx] : null;
  const lowPt = analytics ? points[analytics.lowIdx] : null;

  return (
    <Card compact>
      <SectionHeader
        title="GMP Observations"
        action={
          analytics && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
              <Badge tone="positive">H ₹{analytics.high.toFixed(0)}</Badge>
              <Badge tone="negative">L ₹{analytics.low.toFixed(0)}</Badge>
              <Badge tone="neutral">Avg ₹{analytics.mean.toFixed(0)}</Badge>
            </div>
          )
        }
      />
      {points.length === 0 ? (
        <EmptyState
          title="No historical GMP observations"
          description="Only real timestamped observations are plotted."
        />
      ) : (
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <AreaChart data={points} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gmp-area-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-chart-primary)" stopOpacity={0.26} />
                  <stop offset="96%" stopColor="var(--color-chart-primary)" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
                minTickGap={34}
                height={20}
              />
              <YAxis
                domain={scale.domain}
                ticks={scale.ticks}
                width={46}
                tickFormatter={(v: number) => formatCompactAxisTick(v, 'inr')}
                tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              {analytics && points.length > 1 && (
                <ReferenceLine
                  y={analytics.mean}
                  stroke="var(--color-highlight)"
                  strokeDasharray="3 4"
                  strokeWidth={1.1}
                />
              )}
              <Tooltip
                contentStyle={{
                  background: 'var(--color-tooltip-bg)',
                  color: 'var(--color-tooltip-text)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-tooltip-border)',
                  fontSize: 12,
                  padding: '7px 10px',
                  fontVariantNumeric: 'tabular-nums',
                }}
                formatter={(v: number) => [formatInr(v), 'GMP']}
              />
              <Area
                type="monotone"
                dataKey="value"
                name="GMP (₹)"
                stroke="var(--color-chart-primary)"
                strokeWidth={2}
                fill="url(#gmp-area-grad)"
                connectNulls={false}
                activeDot={{ r: 4, fill: 'var(--color-chart-primary)', stroke: 'var(--color-surface)', strokeWidth: 2 }}
              />
              {highPt && highPt !== lowPt && (
                <ReferenceDot x={highPt.label} y={highPt.value} r={3.5} fill="var(--color-positive)" stroke="var(--color-surface)" strokeWidth={1.5} />
              )}
              {lowPt && highPt !== lowPt && (
                <ReferenceDot x={lowPt.label} y={lowPt.value} r={3.5} fill="var(--color-negative)" stroke="var(--color-surface)" strokeWidth={1.5} />
              )}
            </AreaChart>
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
  const scale = computeNiceScale(
    data.flatMap((d) => [d.QIB, d.NII, d.Retail, d.Total]),
    { tickCount: 5, includeZero: true, padRatio: 0.06 }
  );

  return (
    <Card compact>
      <SectionHeader title="Category Subscription (×)" />
      {data.length === 0 ? (
        <EmptyState
          title="No category-level data to chart"
          description="Populates automatically once exchange bidding snapshots are recorded."
        />
      ) : (
        <div style={{ width: '100%', height: 225 }}>
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10.5, fill: 'var(--color-text-secondary)' }}
                axisLine={false}
                tickLine={false}
                height={22}
              />
              <YAxis
                domain={scale.domain}
                ticks={scale.ticks}
                width={42}
                tickFormatter={(v: number) => formatCompactAxisTick(v, 'mult')}
                tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--color-surface-hover)' }}
                formatter={(v: number) => [`${v.toFixed(2)}×`, undefined]}
                contentStyle={{
                  background: 'var(--color-tooltip-bg)',
                  color: 'var(--color-tooltip-text)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-tooltip-border)',
                  fontSize: 12,
                  padding: '7px 10px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
              <Bar dataKey="QIB" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={26} />
              <Bar dataKey="NII" fill="var(--color-chart-secondary)" radius={[3, 3, 0, 0]} maxBarSize={26} />
              <Bar dataKey="Retail" fill="var(--color-info)" radius={[3, 3, 0, 0]} maxBarSize={26} />
              <Bar dataKey="Total" fill="var(--color-chart-tertiary)" radius={[3, 3, 0, 0]} maxBarSize={26} />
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
    <section className={styles.openSection} aria-label="Scenario Results">
      <div className={styles.openSectionHeader}>
        <h2 className={styles.openSectionTitle}>Scenario Results</h2>
      </div>
      <div className={styles.scenarioResultsGrid}>
        {outcomes.map((o) => {
          const isNeg = o.assumedReturnPct < 0 || o.profitOrLoss < 0;
          const isPos = o.assumedReturnPct > 0 || o.profitOrLoss > 0;
          const iconColor = isNeg
            ? 'var(--color-negative)'
            : isPos
              ? 'var(--color-positive)'
              : 'var(--color-text-secondary)';
          const diffLabel = isNeg ? 'Loss' : isPos ? 'Gain' : 'Change';
          const pillClass = isNeg
            ? `${styles.scenarioPill} ${styles.scenarioPillNegative}`
            : isPos
              ? `${styles.scenarioPill} ${styles.scenarioPillPositive}`
              : styles.scenarioPill;
          const valueClass = isNeg
            ? `${styles.scenarioValue} ${styles.scenarioValueNegative}`
            : isPos
              ? `${styles.scenarioValue} ${styles.scenarioValuePositive}`
              : styles.scenarioValue;

          return (
            <div key={o.name} className={styles.scenarioCol}>
              <div className={styles.scenarioTop}>
                <span className={styles.scenarioLabel}>
                  {isNeg ? (
                    <ArrowDown size={15} strokeWidth={2.2} color={iconColor} aria-hidden="true" />
                  ) : isPos ? (
                    <ArrowUpRight size={15} strokeWidth={2.2} color={iconColor} aria-hidden="true" />
                  ) : (
                    <Equal size={15} strokeWidth={2.2} color={iconColor} aria-hidden="true" />
                  )}
                  <span>{o.name} Scenario</span>
                </span>
                <span className={pillClass}>
                  {o.assumedReturnPct > 0 ? `+${o.assumedReturnPct}%` : `${o.assumedReturnPct}%`}
                </span>
              </div>

              <div className={valueClass}>{formatInr(o.listingValue)}</div>

              <div className={styles.scenarioMeta}>
                {diffLabel}:{' '}
                <strong style={{ color: isNeg ? 'var(--color-negative)' : isPos ? 'var(--color-positive)' : 'var(--color-text)' }}>
                  {isPos ? '+' : ''}
                  {formatInr(o.profitOrLoss)}
                </strong>
              </div>

              <div className={styles.scenarioSub}>
                Assumed Listing Price: <strong>{formatInr(o.assumedListingPrice)}</strong>
              </div>
            </div>
          );
        })}
      </div>
    </section>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className={styles.openSection} aria-label="Scenario Inputs">
        <div className={styles.openSectionHeader}>
          <h2 className={styles.openSectionTitle}>Scenario Inputs</h2>
          <Button variant="ghost" size="sm" leftIcon={<RotateCcw size={13} />} onClick={reset}>
            Reset
          </Button>
        </div>
        <div className={styles.formGrid}>
          <Input label="Issue Price (₹)" type="number" min={1} value={issuePrice} onChange={(e) => setIssuePrice(e.target.value)} />
          <Input label="Lot Size (Shares)" type="number" min={1} value={lotSize} onChange={(e) => setLotSize(e.target.value)} />
          <Input label="Number of Lots" type="number" min={1} value={lots} onChange={(e) => setLots(e.target.value)} />
          <Input label="Bearish (%)" type="number" value={bearishPct} onChange={(e) => setBearishPct(e.target.value)} />
          <Input label="Neutral (%)" type="number" value={neutralPct} onChange={(e) => setNeutralPct(e.target.value)} />
          <Input label="Bullish (%)" type="number" value={bullishPct} onChange={(e) => setBullishPct(e.target.value)} />
        </div>
        {valid && (
          <div className={styles.calcMetaRow}>
            <span className={styles.calcMetaItem}>
              <Coins size={15} color="var(--color-positive)" aria-hidden="true" />
              Total Shares: <strong>{Math.floor(ls) * Math.floor(l)}</strong>
            </span>
            <span className={styles.calcMetaDivider} aria-hidden="true" />
            <span className={styles.calcMetaItem}>
              <Wallet size={15} color="var(--color-positive)" aria-hidden="true" />
              Investment Amount: <strong className="tabular-nums">{formatInr(outcomes[0].investmentAmount)}</strong>
            </span>
          </div>
        )}
      </section>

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
  const statusLabel =
    result.quadrant === 'INSUFFICIENT_DATA'
      ? 'Insufficient Data'
      : result.quadrant
          .replaceAll('_', ' ')
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase());

  const rows = [
    {
      key: 'HIGH_GMP_HIGH_SUB',
      title: 'High GMP + High Subscription',
      desc: 'Both unofficial sentiment and reported subscription demand are elevated.',
      toneClass: styles.sentimentRowPositive,
      icon: <ChevronsUp size={16} strokeWidth={2.2} color="var(--color-positive)" aria-hidden="true" />,
    },
    {
      key: 'HIGH_GMP_LOW_SUB',
      title: 'High GMP + Low Subscription',
      desc: 'Unofficial sentiment and actual subscription participation differ.',
      toneClass: styles.sentimentRowNeutral,
      icon: <ArrowUp size={15} strokeWidth={2.2} color="var(--color-positive)" aria-hidden="true" />,
    },
    {
      key: 'LOW_GMP_HIGH_SUB',
      title: 'Low GMP + High Subscription',
      desc: 'Subscription is strong, but current GMP is muted or low.',
      toneClass: styles.sentimentRowNeutral,
      icon: <ArrowLeftRight size={15} strokeWidth={2.1} color="var(--color-text)" aria-hidden="true" />,
    },
    {
      key: 'LOW_GMP_LOW_SUB',
      title: 'Low GMP + Low Subscription',
      desc: 'Both sentiment and demand are weak, indicating limited listing support.',
      toneClass: styles.sentimentRowNegative,
      icon: <ArrowDown size={15} strokeWidth={2.2} color="var(--color-negative)" aria-hidden="true" />,
    },
  ];

  return (
    <section className={styles.openSection} aria-label="GMP vs Subscription Sentiment Matrix" style={{ borderBottom: 'none', paddingBottom: 4 }}>
      <div className={styles.openSectionHeader}>
        <h2 className={styles.openSectionTitle}>
          <BarChart3 size={18} strokeWidth={2.2} color="var(--color-positive)" aria-hidden="true" />
          <span>GMP vs Subscription Sentiment Matrix</span>
        </h2>
        <span className={`${styles.statusPill} ${result.quadrant !== 'INSUFFICIENT_DATA' ? styles.statusPillActive : ''}`}>
          <Info size={13} aria-hidden="true" />
          <span>{statusLabel}</span>
        </span>
      </div>
      <div className={styles.sentimentList}>
        {rows.map((r) => (
          <div
            key={r.key}
            className={`${styles.sentimentRow} ${r.toneClass} ${result.quadrant === r.key ? styles.sentimentRowActive : ''}`}
          >
            <span className={styles.sentimentIcon}>{r.icon}</span>
            <span className={styles.sentimentRowTitle}>{r.title}</span>
            <span className={styles.sentimentRowDesc}>{r.desc}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
