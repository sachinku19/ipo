import { useMemo } from 'react';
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
import { computeNiceScale, formatCompactAxisTick } from '../../lib/chartAlgorithms';
import { Card, EmptyState, SectionHeader } from '../../components/ui';
import type { AnchorSummary, LockInEvent, ShareholdingSnapshot } from './institutionalService';

const CAT_LABELS: Record<string, string> = {
  MUTUAL_FUND: 'Mutual Funds',
  FII: 'FII / FPI',
  DII: 'DII',
  INSURANCE: 'Insurance',
  PENSION_FUND: 'Pension',
  SOVEREIGN_WEALTH: 'Sovereign',
  AIF: 'AIF',
  OTHER: 'Other',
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

export function AnchorCategoryBarChart({ summary }: { summary: AnchorSummary }) {
  const data = useMemo(
    () =>
      summary.categoryBreakdown
        .filter((c) => c.investmentAmountCr > 0)
        .map((c) => ({
          label: CAT_LABELS[c.category] ?? c.category,
          amountCr: c.investmentAmountCr,
          count: c.investorCount,
          share: c.shareOfBookPct,
        })),
    [summary]
  );

  const scale = useMemo(
    () => computeNiceScale(data.map((d) => d.amountCr), { tickCount: 5, includeZero: true, padRatio: 0.08 }),
    [data]
  );

  return (
    <Card compact>
      <SectionHeader title="Anchor Allocation by Category (₹ Cr)" />
      {data.length === 0 ? (
        <EmptyState
          title="Data unavailable"
          description="No verified anchor allocation amounts have been logged yet."
        />
      ) : (
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} height={22} />
              <YAxis
                domain={scale.domain}
                ticks={scale.ticks}
                width={48}
                tickFormatter={(v: number) => formatCompactAxisTick(v, 'crore')}
                tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--color-surface-hover)' }}
                contentStyle={TOOLTIP_STYLE}
                formatter={(val, _, item) => {
                  const num = typeof val === 'number' ? val : Number(val);
                  const payload = item?.payload as { count?: number; share?: number | null };
                  return [
                    `₹${num.toLocaleString('en-IN')} Cr${payload?.share ? ` (${payload.share}%)` : ''} · ${payload?.count ?? 0} inv.`,
                    'Allocated',
                  ];
                }}
              />
              <Bar dataKey="amountCr" radius={[3, 3, 0, 0]} maxBarSize={42}>
                {data.map((d, idx) => (
                  <Cell
                    key={d.label}
                    fill={idx % 2 === 0 ? 'var(--color-chart-primary)' : 'var(--color-chart-secondary)'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function LockInOverhangChart({ events }: { events: LockInEvent[] }) {
  const data = useMemo(
    () =>
      events
        .filter((e) => (e.pctOfOutstandingShares ?? 0) > 0 || (e.estimatedOverhangCr ?? 0) > 0)
        .slice(0, 12)
        .map((e) => ({
          label: `${e.expiryDate.slice(5)} · ${e.companyName.split(' ')[0]}`,
          pct: e.pctOfOutstandingShares ?? 0,
          overhangCr: e.estimatedOverhangCr ?? 0,
          holder: e.holderLabel,
        })),
    [events]
  );

  const scale = useMemo(
    () => computeNiceScale(data.map((d) => d.pct), { tickCount: 5, includeZero: true, padRatio: 0.08 }),
    [data]
  );

  if (data.length === 0) return null;

  return (
    <Card compact>
      <SectionHeader title="Upcoming Equity Unlock (% Outstanding)" />
      <div style={{ width: '100%', height: 215 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: 'var(--color-text-secondary)' }}
              axisLine={false}
              tickLine={false}
              height={24}
              interval={0}
              tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)}
            />
            <YAxis
              domain={scale.domain}
              ticks={scale.ticks}
              width={42}
              tickFormatter={(v: number) => formatCompactAxisTick(v, 'pct')}
              tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--color-surface-hover)' }}
              contentStyle={TOOLTIP_STYLE}
              formatter={(val, _, item) => {
                const num = typeof val === 'number' ? val : Number(val);
                const payload = item?.payload as { overhangCr?: number; holder?: string };
                return [
                  `${num.toFixed(2)}%${payload?.overhangCr ? ` (~₹${payload.overhangCr.toLocaleString('en-IN')} Cr eligible)` : ''}`,
                  payload?.holder ?? 'Unlock',
                ];
              }}
            />
            <Bar dataKey="pct" radius={[3, 3, 0, 0]} maxBarSize={36}>
              {data.map((d) => (
                <Cell
                  key={d.label + d.holder}
                  fill={d.pct >= 8 ? 'var(--color-negative)' : d.pct >= 4 ? 'var(--color-highlight)' : 'var(--color-chart-primary)'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function ShareholdingComparisonChart({ rows }: { rows: ShareholdingSnapshot[] }) {
  const data = useMemo(
    () =>
      rows.map((r) => ({
        period: r.periodLabel,
        Promoter: r.promoterPct ?? 0,
        FII: r.fiiPct ?? 0,
        DII: r.diiPct ?? 0,
        Public: r.publicPct ?? 0,
      })),
    [rows]
  );

  const scale = useMemo(
    () =>
      computeNiceScale(
        data.flatMap((d) => [d.Promoter, d.FII, d.DII, d.Public]),
        { tickCount: 5, includeZero: true, padRatio: 0.06 }
      ),
    [data]
  );

  return (
    <Card compact>
      <SectionHeader title="Pre-IPO vs Post-IPO & Historical Shareholding (%)" />
      {data.length === 0 ? (
        <EmptyState
          title="Data unavailable"
          description="No verified Promoter / FII / DII / Public shareholding snapshots found."
        />
      ) : (
        <div style={{ width: '100%', height: 235 }}>
          <ResponsiveContainer>
            <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
              <XAxis dataKey="period" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} height={22} />
              <YAxis
                domain={[0, Math.min(100, Math.max(scale.max, 20))]}
                ticks={scale.ticks.filter((t) => t <= 100)}
                width={42}
                tickFormatter={(v: number) => formatCompactAxisTick(v, 'pct')}
                tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--color-surface-hover)' }}
                contentStyle={TOOLTIP_STYLE}
                formatter={(val) => {
                  const num = typeof val === 'number' ? val : Number(val);
                  return [`${num.toFixed(2)}%`, undefined];
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
              <Bar dataKey="Promoter" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar dataKey="FII" fill="var(--color-chart-secondary)" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar dataKey="DII" fill="var(--color-info)" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar dataKey="Public" fill="var(--color-chart-tertiary)" radius={[3, 3, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
