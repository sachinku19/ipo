import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ExternalLink, RefreshCw } from 'lucide-react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiGet } from '../../lib/apiClient';
import {
  computeEma,
  computeNiceScale,
  computePriceAnalytics,
  formatCompactAxisTick,
  lttbDownsample,
} from '../../lib/chartAlgorithms';
import { Button, Card, Skeleton } from '../ui';
import styles from './LiveStockChartCard.module.css';

export type QuoteRange = '1d' | '5d' | '1m' | '6m' | 'ytd' | '1y' | '5y' | 'max';

export interface LiveStockQuote {
  requestedSymbol: string;
  yahooSymbol: string;
  displaySymbol: string;
  exchange: 'NSE' | 'BSE';
  shortName: string;
  currency: string;
  price: number;
  previousClose: number;
  rangeBaseline: number;
  change: number;
  changePct: number;
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  volume: number | null;
  marketTime: string | null;
  range: QuoteRange;
  interval: string;
  points: Array<{ t: number; timeLabel: string; price: number; volume: number | null }>;
  sourceName: string;
  googleFinanceUrl: string;
  fetchedAt: string;
}

const RANGES: Array<{ key: QuoteRange; label: string; caption: string }> = [
  { key: '1d', label: '1D', caption: 'today' },
  { key: '5d', label: '5D', caption: 'past 5 days' },
  { key: '1m', label: '1M', caption: 'past month' },
  { key: '6m', label: '6M', caption: 'past 6 months' },
  { key: 'ytd', label: 'YTD', caption: 'year to date' },
  { key: '1y', label: '1Y', caption: 'past year' },
  { key: '5y', label: '5Y', caption: 'past 5 years' },
  { key: 'max', label: 'Max', caption: 'all time' },
];

function fmtPrice(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtMarketTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return (
    d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }) + ' IST'
  );
}

function fmtVolume(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  if (v >= 1_00_00_000) return `${(v / 1_00_00_000).toFixed(2)} Cr`;
  if (v >= 1_00_000) return `${(v / 1_00_000).toFixed(2)} L`;
  return v.toLocaleString('en-IN');
}

export function LiveStockChartCard({
  symbol,
  companyName,
  exchangeHint,
  issuePrice,
  hideWhenUnavailable = false,
}: {
  symbol?: string | null;
  companyName: string;
  exchangeHint?: 'NSE' | 'BSE' | 'NSE_BSE';
  issuePrice?: number | null;
  hideWhenUnavailable?: boolean;
}) {
  const [range, setRange] = useState<QuoteRange>('1d');
  const [showEma, setShowEma] = useState(true);

  const lookupSymbol = (symbol && symbol.trim()) || companyName;
  const exParam = exchangeHint === 'BSE' ? '&exchange=BSE' : exchangeHint === 'NSE' ? '&exchange=NSE' : '';
  const nameParam = `&name=${encodeURIComponent(companyName)}`;

  const query = useQuery({
    queryKey: ['live-quote', lookupSymbol, range, exchangeHint ?? ''],
    queryFn: ({ signal }) =>
      apiGet<LiveStockQuote>(
        `/market/quote/${encodeURIComponent(lookupSymbol)}?range=${range}${exParam}${nameParam}`,
        signal
      ),
    staleTime: 30_000,
    retry: 0,
    enabled: Boolean(lookupSymbol),
  });

  const quote = query.data?.data ?? null;
  const emaPeriod = range === '1d' || range === '5d' ? 12 : 20;

  const chartModel = useMemo(() => {
    if (!quote || quote.points.length === 0) {
      return null;
    }
    // LTTB preserves true highs/lows while keeping dense multi-year charts silky fast
    const sampled = lttbDownsample(quote.points, 150, (p) => p.price);
    const prices = sampled.map((p) => p.price);
    const emaSeries = computeEma(prices, emaPeriod);
    const analytics = computePriceAnalytics(prices);

    const data = sampled.map((p, i) => ({
      ...p,
      ema: emaSeries[i],
    }));

    const scaleValues = [...prices, quote.rangeBaseline];
    if (showEma) scaleValues.push(...emaSeries);
    const scale = computeNiceScale(scaleValues, { tickCount: 5, includeZero: false, padRatio: 0.05 });

    const isUp = quote.change >= 0;
    const strokeColor = isUp ? 'var(--color-positive)' : 'var(--color-negative)';
    const highPt = analytics ? data[analytics.highIdx] : null;
    const lowPt = analytics ? data[analytics.lowIdx] : null;

    return {
      data,
      scale,
      analytics,
      strokeColor,
      isUp,
      highPt,
      lowPt,
      rawCount: quote.points.length,
    };
  }, [quote, emaPeriod, showEma]);

  if (query.isLoading) {
    return (
      <Card compact>
        <div className={styles.card}>
          <Skeleton height={20} width="42%" />
          <Skeleton height={38} width="52%" />
          <Skeleton height={225} />
        </div>
      </Card>
    );
  }

  if (query.error || !quote || !chartModel) {
    if (hideWhenUnavailable) return null;
    return (
      <Card compact>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
            Live NSE/BSE quote unavailable for <strong>{companyName}</strong>.
          </span>
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const { isUp, strokeColor, scale, analytics, highPt, lowPt, data } = chartModel;
  const gradId = `live-grad-${quote.displaySymbol.replace(/[^a-zA-Z0-9]/g, '')}-${isUp ? 'up' : 'dn'}`;
  const activeRangeMeta = RANGES.find((r) => r.key === range) ?? RANGES[0];

  const ipoGainPct =
    issuePrice && issuePrice > 0 ? ((quote.price - issuePrice) / issuePrice) * 100 : null;

  return (
    <Card compact>
      <div className={styles.card}>
        {/* Top eyebrow */}
        <div className={styles.eyebrowRow}>
          <div className={styles.eyebrow}>
            <span className={styles.eyebrowName}>{companyName}</span>
            <span>·</span>
            <span>
              {quote.exchange}: <strong>{quote.displaySymbol}</strong>
            </span>
          </div>
          <div className={styles.symGroup}>
            <a
              href={quote.googleFinanceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.extLink}
            >
              Google Finance <ExternalLink size={11} />
            </a>
            <Button
              variant="ghost"
              size="sm"
              loading={query.isFetching}
              leftIcon={<RefreshCw size={12} />}
              onClick={() => void query.refetch()}
              aria-label="Refresh quote"
            />
          </div>
        </div>

        {/* Price + Pill delta */}
        <div className={styles.priceRow}>
          <div className={styles.priceMain}>
            {fmtPrice(quote.price)}
            <span className={styles.currency}>{quote.currency}</span>
          </div>
          <span className={`${styles.deltaPill} ${isUp ? styles.deltaPos : styles.deltaNeg}`}>
            {isUp ? <ArrowUp size={12} strokeWidth={2.5} /> : <ArrowDown size={12} strokeWidth={2.5} />}
            {Math.abs(quote.changePct).toFixed(2)}%
          </span>
          <span
            className={styles.deltaText}
            style={{ color: isUp ? 'var(--color-positive)' : 'var(--color-negative)' }}
          >
            {isUp ? '+' : ''}
            {fmtPrice(quote.change)} {activeRangeMeta.caption}
          </span>
        </div>

        {/* Meta strip with real computed analytics */}
        <div className={styles.timestampRow}>
          {quote.marketTime && <span>{fmtMarketTime(quote.marketTime)}</span>}
          {analytics && analytics.maxDrawdownPct < 0 && (
            <span className={styles.metricChip}>DD {analytics.maxDrawdownPct.toFixed(1)}%</span>
          )}
          {analytics && analytics.volatilityPct > 0 && (
            <span className={styles.metricChip}>σ {analytics.volatilityPct.toFixed(2)}%</span>
          )}
          {ipoGainPct !== null && (
            <span
              className={styles.ipoGainChip}
              style={{ color: ipoGainPct >= 0 ? 'var(--color-positive)' : 'var(--color-negative)' }}
            >
              {ipoGainPct >= 0 ? '+' : ''}
              {ipoGainPct.toFixed(1)}% vs ₹{issuePrice} IPO
            </span>
          )}
        </div>

        {/* Timeframe tabs + EMA overlay toggle */}
        <div className={styles.rangesBar}>
          <div className={styles.rangesRow} role="tablist" aria-label="Chart range">
            {RANGES.map((r) => {
              const active = r.key === range;
              return (
                <button
                  key={r.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`${styles.rangeTab} ${
                    active ? `${styles.rangeTabActive} ${!isUp ? styles.rangeTabActiveNeg : ''}` : ''
                  }`}
                  onClick={() => setRange(r.key)}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`${styles.emaToggle} ${showEma ? styles.emaToggleActive : ''}`}
            title="Toggle Exponential Moving Average trendline"
          >
            <span className={styles.emaDot} />
            EMA {emaPeriod}
          </button>
        </div>

        {/* Composed Area + EMA chart with Heckbert nice ticks & LTTB sampling */}
        <div className={styles.chartWrap}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 10, right: 6, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity={0.28} />
                  <stop offset="96%" stopColor={strokeColor} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--color-chart-grid)"
                strokeDasharray="2 3"
              />
              <XAxis
                dataKey="timeLabel"
                tick={{ fill: 'var(--color-text-muted)', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                minTickGap={44}
                height={20}
              />
              <YAxis
                domain={scale.domain}
                ticks={scale.ticks}
                tick={{ fill: 'var(--color-text-muted)', fontSize: 10.5 }}
                axisLine={false}
                tickLine={false}
                width={48}
                tickFormatter={(v: number) => formatCompactAxisTick(v, 'price')}
              />
              <ReferenceLine
                y={quote.rangeBaseline}
                stroke="var(--color-text-muted)"
                strokeDasharray="3 4"
                strokeWidth={1.1}
                label={{
                  value: range === '1d' ? `Prev ${fmtPrice(quote.rangeBaseline)}` : `Start ${fmtPrice(quote.rangeBaseline)}`,
                  position: 'insideTopRight',
                  fill: 'var(--color-text-secondary)',
                  fontSize: 10,
                }}
              />
              <Tooltip
                cursor={{ stroke: 'var(--color-border-strong)', strokeWidth: 1, strokeDasharray: '3 3' }}
                contentStyle={{
                  backgroundColor: 'var(--color-tooltip-bg)',
                  border: '1px solid var(--color-tooltip-border)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--color-tooltip-text)',
                  fontSize: 12,
                  padding: '8px 10px',
                  fontVariantNumeric: 'tabular-nums',
                }}
                formatter={(val: number, name: string) => {
                  if (name === 'ema') return [`₹${fmtPrice(val)}`, `EMA ${emaPeriod}`];
                  const diff = val - quote.rangeBaseline;
                  const pct = quote.rangeBaseline > 0 ? (diff / quote.rangeBaseline) * 100 : 0;
                  return [
                    `₹${fmtPrice(val)} (${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%)`,
                    quote.displaySymbol,
                  ];
                }}
              />
              <Area
                type="monotone"
                dataKey="price"
                stroke={strokeColor}
                strokeWidth={2}
                fill={`url(#${gradId})`}
                isAnimationActive={false}
                dot={false}
                activeDot={{ r: 4, fill: strokeColor, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              />
              {showEma && (
                <Line
                  type="monotone"
                  dataKey="ema"
                  stroke="var(--color-highlight)"
                  strokeWidth={1.4}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 3, fill: 'var(--color-highlight)' }}
                />
              )}
              {highPt && highPt !== lowPt && (
                <ReferenceDot
                  x={highPt.timeLabel}
                  y={highPt.price}
                  r={3.5}
                  fill="var(--color-positive)"
                  stroke="var(--color-surface)"
                  strokeWidth={1.5}
                />
              )}
              {lowPt && highPt !== lowPt && (
                <ReferenceDot
                  x={lowPt.timeLabel}
                  y={lowPt.price}
                  r={3.5}
                  fill="var(--color-negative)"
                  stroke="var(--color-surface)"
                  strokeWidth={1.5}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Compact 3-column key market stats */}
        <div className={styles.statsGrid}>
          <div className={styles.statRow}>
            <span className={styles.statLabel}>Open</span>
            <span className={styles.statValue}>{fmtPrice(quote.open)}</span>
          </div>
          <div className={styles.statRow}>
            <span className={styles.statLabel}>Prev close</span>
            <span className={styles.statValue}>{fmtPrice(quote.previousClose)}</span>
          </div>
          <div className={styles.statRow}>
            <span className={styles.statLabel}>52W high</span>
            <span className={styles.statValue}>{fmtPrice(quote.fiftyTwoWeekHigh)}</span>
          </div>
          <div className={styles.statRow}>
            <span className={styles.statLabel}>High</span>
            <span className={styles.statValue}>{fmtPrice(quote.dayHigh)}</span>
          </div>
          <div className={styles.statRow}>
            <span className={styles.statLabel}>Low</span>
            <span className={styles.statValue}>{fmtPrice(quote.dayLow)}</span>
          </div>
          <div className={styles.statRow}>
            <span className={styles.statLabel}>52W low</span>
            <span className={styles.statValue}>{fmtPrice(quote.fiftyTwoWeekLow)}</span>
          </div>
          {quote.volume !== null && (
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Volume</span>
              <span className={styles.statValue}>{fmtVolume(quote.volume)}</span>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
