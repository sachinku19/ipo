import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import type { HistoricalListingPoint } from '@ipovista/shared-types';
import { formatDateShort } from '../../../lib/format';

export function ListingPerformanceChart({
  data,
}: {
  data: HistoricalListingPoint[];
}) {
  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-chart-grid)" vertical={false} />
          <XAxis
            dataKey="companyName"
            tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            unit="%"
            tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine y={0} stroke="var(--color-border-strong)" />
          <Tooltip
            formatter={(val: number) => [`${val.toFixed(2)}%`, 'Listing Gain']}
            labelFormatter={(label: string, payload) => {
              const item = payload?.[0]?.payload as HistoricalListingPoint | undefined;
              return item ? `${label} (${formatDateShort(item.listingDate)})` : label;
            }}
            contentStyle={{
              background: 'var(--color-surface-elevated)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: 10,
              fontSize: 12,
            }}
          />
          <Bar dataKey="listingGainPct" fill="var(--color-chart-primary)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default ListingPerformanceChart;
