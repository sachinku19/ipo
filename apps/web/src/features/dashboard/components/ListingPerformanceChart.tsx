import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import type { HistoricalListingPoint } from '@ipovista/shared-types';
import { computeNiceScale, formatCompactAxisTick } from '../../../lib/chartAlgorithms';
import { formatDateShort } from '../../../lib/format';

export function ListingPerformanceChart({
  data,
}: {
  data: HistoricalListingPoint[];
}) {
  const { scale, avgGain } = useMemo(() => {
    const vals = data.map((d) => d.listingGainPct);
    const mean = vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
    return {
      scale: computeNiceScale(vals, { tickCount: 5, includeZero: true, padRatio: 0.08 }),
      avgGain: Number(mean.toFixed(1)),
    };
  }, [data]);

  return (
    <div style={{ width: '100%', height: 215 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
          <XAxis
            dataKey="companyName"
            tick={{ fontSize: 10.5, fill: 'var(--color-text-secondary)' }}
            axisLine={false}
            tickLine={false}
            height={22}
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
          <ReferenceLine y={0} stroke="var(--color-border-strong)" />
          {data.length > 1 && (
            <ReferenceLine
              y={avgGain}
              stroke="var(--color-highlight)"
              strokeDasharray="3 4"
              label={{
                value: `Avg ${avgGain > 0 ? '+' : ''}${avgGain}%`,
                position: 'insideTopRight',
                fill: 'var(--color-text-secondary)',
                fontSize: 10,
              }}
            />
          )}
          <Tooltip
            cursor={{ fill: 'var(--color-surface-hover)' }}
            formatter={(val: number) => [`${val >= 0 ? '+' : ''}${val.toFixed(2)}%`, 'Listing Gain']}
            labelFormatter={(label: string, payload) => {
              const item = payload?.[0]?.payload as HistoricalListingPoint | undefined;
              return item ? `${label} (${formatDateShort(item.listingDate)})` : label;
            }}
            contentStyle={{
              background: 'var(--color-tooltip-bg)',
              color: 'var(--color-tooltip-text)',
              border: '1px solid var(--color-tooltip-border)',
              borderRadius: 'var(--radius-md)',
              fontSize: 12,
              padding: '7px 10px',
              fontVariantNumeric: 'tabular-nums',
            }}
          />
          <Bar dataKey="listingGainPct" radius={[4, 4, 0, 0]} maxBarSize={42}>
            {data.map((entry) => (
              <Cell
                key={entry.companyName}
                fill={entry.listingGainPct >= 0 ? 'var(--color-positive)' : 'var(--color-negative)'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default ListingPerformanceChart;
