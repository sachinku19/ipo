import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ExternalLink,
  Info,
  Maximize2,
  Minimize2,
  TrendingUp,
} from 'lucide-react';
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
import { IpoCompanyLogo } from '../ipo';
import { ShareButton } from '../seo/ShareButton';
import { AnimatedNumber } from './AnimatedNumber';
import { MarketDepthCard } from './MarketDepthCard';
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
  averagePrice?: number | null;
  upperCircuitLimit?: number | null;
  lowerCircuitLimit?: number | null;
  totalBuyQuantity?: number | null;
  totalSellQuantity?: number | null;
  depth?: {
    buy: Array<{ price: number; quantity: number; orders: number }>;
    sell: Array<{ price: number; quantity: number; orders: number }>;
  } | null;
  marketTime: string | null;
  range: QuoteRange;
  interval: string;
  points: Array<{
    t: number;
    timeLabel: string;
    price: number;
    open?: number;
    high?: number;
    low?: number;
    volume: number | null;
  }>;
  sourceName: string;
  sourceProvider?: 'upstox' | 'yahoo';
  isRealtime?: boolean;
  fallbackReason?: 'token_expired' | 'not_configured' | 'unavailable' | 'symbol_unmapped' | null;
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
  logoUrl,
  industry,
  saved,
  onToggleWatchlist,
  sharePath,
  hideWhenUnavailable = false,
}: {
  symbol?: string | null;
  companyName: string;
  exchangeHint?: 'NSE' | 'BSE' | 'NSE_BSE';
  issuePrice?: number | null;
  logoUrl?: string | null;
  industry?: string | null;
  saved?: boolean;
  onToggleWatchlist?: () => void;
  sharePath?: string;
  hideWhenUnavailable?: boolean;
}) {
  const [range, setRange] = useState<QuoteRange>('1d');
  const [showEma, setShowEma] = useState(true);
  const [expanded, setExpanded] = useState(false);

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
    staleTime: 10_000,
    refetchInterval: 15_000,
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
  const resolvedTitle =
    companyName && companyName.toUpperCase() !== quote.displaySymbol.toUpperCase()
      ? companyName
      : quote.shortName || companyName || quote.displaySymbol;

  return (
    <Card compact>
      <div className={styles.card}>
        {/* Company Identity Header */}
        <div className={styles.identityRow}>
          <div className={styles.identityLeft}>
            <IpoCompanyLogo companyName={resolvedTitle} logoUrl={logoUrl} size={44} />
            <div className={styles.identityMeta}>
              <h2 className={styles.companyHeading}>{resolvedTitle}</h2>
              <div className={styles.subMetaRow}>
                <span className={styles.tickerText}>
                  {quote.displaySymbol} · {quote.exchange}
                </span>
                <span className={styles.listedPill}>Listed</span>
                {industry && <span className={styles.sectorChip}>{industry}</span>}
              </div>
            </div>
          </div>

          <div className={styles.identityActions}>
            <a
              href={quote.googleFinanceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.extLink}
              title="Open on Google Finance"
            >
              Google Finance <ExternalLink size={11} />
            </a>
            {onToggleWatchlist && (
              <Button
                variant={saved ? 'primary' : 'secondary'}
                size="sm"
                leftIcon={<Bookmark size={13} fill={saved ? 'currentColor' : 'none'} />}
                onClick={onToggleWatchlist}
              >
                {saved ? 'Saved' : 'Watchlist'}
              </Button>
            )}
            <ShareButton title={`${resolvedTitle} (${quote.displaySymbol})`} path={sharePath} />
          </div>
        </div>

        {/* Unified Hero Price + Inline 7-Metric Strip */}
        <div className={styles.heroStrip}>
          <div className={styles.heroLeft}>
            <div className={styles.priceRow}>
              <AnimatedNumber value={quote.price} prefix="₹" className={styles.priceMain} />
              <span className={`${styles.deltaPill} ${isUp ? styles.deltaPos : styles.deltaNeg}`}>
                {isUp ? <ArrowUp size={12} strokeWidth={2.5} /> : <ArrowDown size={12} strokeWidth={2.5} />}
                <AnimatedNumber
                  value={quote.change}
                  prefix={isUp ? '+' : ''}
                  flashOnChange={false}
                />{' '}
                (
                <AnimatedNumber
                  value={quote.changePct}
                  prefix={isUp ? '+' : ''}
                  suffix="%"
                  flashOnChange={false}
                />
                )
              </span>
              <span className={styles.deltaCaption}>
                {activeRangeMeta.key === '1d' ? 'Today' : activeRangeMeta.caption}
              </span>
            </div>

            <div className={styles.timestampRow}>
              <span
                title={
                  quote.sourceProvider === 'upstox'
                    ? 'Real-time authorized feed from Upstox API'
                    : quote.fallbackReason === 'token_expired'
                      ? 'Upstox token expired — showing automatic delayed fallback feed'
                      : quote.sourceName
                }
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '2px 7px',
                  borderRadius: 999,
                  fontSize: 10.5,
                  fontWeight: 700,
                  background:
                    quote.sourceProvider === 'upstox'
                      ? 'color-mix(in srgb, var(--color-positive) 14%, transparent)'
                      : 'var(--color-surface-secondary)',
                  color:
                    quote.sourceProvider === 'upstox'
                      ? 'var(--color-positive)'
                      : 'var(--color-text-muted)',
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    background: 'currentColor',
                  }}
                  aria-hidden="true"
                />
                {quote.sourceProvider === 'upstox'
                  ? 'Upstox Live'
                  : quote.fallbackReason === 'token_expired'
                    ? 'Fallback (Token Expired)'
                    : 'Delayed Feed'}
              </span>
              {quote.marketTime && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  {fmtMarketTime(quote.marketTime)} <Info size={11} aria-hidden="true" />
                </span>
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
          </div>

          <span className={styles.heroDivider} aria-hidden="true" />

          <div className={styles.metricsStrip}>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>Open</span>
              <span className={styles.metricVal}>{quote.open !== null ? `₹${fmtPrice(quote.open)}` : '—'}</span>
            </div>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>High</span>
              <span className={styles.metricVal}>{quote.dayHigh !== null ? `₹${fmtPrice(quote.dayHigh)}` : '—'}</span>
            </div>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>Low</span>
              <span className={styles.metricVal}>{quote.dayLow !== null ? `₹${fmtPrice(quote.dayLow)}` : '—'}</span>
            </div>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>Prev. Close</span>
              <span className={styles.metricVal}>₹{fmtPrice(quote.previousClose)}</span>
            </div>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>Volume</span>
              <span className={styles.metricVal}>{fmtVolume(quote.volume)}</span>
            </div>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>52W High</span>
              <span className={`${styles.metricVal} ${styles.metricValPos}`}>
                {quote.fiftyTwoWeekHigh !== null ? `₹${fmtPrice(quote.fiftyTwoWeekHigh)}` : '—'}
              </span>
            </div>
            <div className={styles.metricItem}>
              <span className={styles.metricLabel}>52W Low</span>
              <span className={`${styles.metricVal} ${styles.metricValNeg}`}>
                {quote.fiftyTwoWeekLow !== null ? `₹${fmtPrice(quote.fiftyTwoWeekLow)}` : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Timeframe pill bar + EMA & expand controls */}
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

          <div className={styles.chartTools}>
            <button
              type="button"
              onClick={() => setShowEma((v) => !v)}
              className={`${styles.emaToggle} ${showEma ? styles.emaToggleActive : ''}`}
              title="Toggle Exponential Moving Average trendline"
            >
              <TrendingUp size={13} color={showEma ? 'var(--color-positive)' : 'var(--color-text-muted)'} aria-hidden="true" />
              <span>EMA ({emaPeriod})</span>
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className={styles.iconToolBtn}
              aria-label={expanded ? 'Collapse chart' : 'Expand chart'}
              title={expanded ? 'Collapse chart' : 'Expand chart'}
            >
              {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>
        </div>

        {/* Composed Area + EMA chart with Heckbert nice ticks & LTTB sampling */}
        <div className={`${styles.chartWrap} ${expanded ? styles.chartWrapExpanded : ''}`}>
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
                  value: range === '1d' ? `Prev: ₹${fmtPrice(quote.rangeBaseline)}` : `Start: ₹${fmtPrice(quote.rangeBaseline)}`,
                  position: 'insideBottomRight',
                  fill: 'var(--color-text-secondary)',
                  fontSize: 10.5,
                }}
              />
              <Tooltip
                cursor={{ stroke: 'var(--color-border-strong)', strokeWidth: 1, strokeDasharray: '3 3' }}
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const priceEntry = payload.find((p) => p.dataKey === 'price');
                  const emaEntry = payload.find((p) => p.dataKey === 'ema');
                  const pVal = typeof priceEntry?.value === 'number' ? priceEntry.value : null;
                  const eVal = typeof emaEntry?.value === 'number' ? emaEntry.value : null;
                  const diff = pVal !== null ? pVal - quote.rangeBaseline : 0;
                  const pct = quote.rangeBaseline > 0 ? (diff / quote.rangeBaseline) * 100 : 0;
                  return (
                    <div className={styles.tooltipBox}>
                      <div className={styles.tooltipTime}>{label}</div>
                      {pVal !== null && (
                        <div className={styles.tooltipRow}>
                          <span className={styles.tooltipDot} style={{ background: strokeColor }} />
                          <span style={{ color: strokeColor, fontWeight: 600 }}>
                            {quote.displaySymbol}: ₹{fmtPrice(pVal)} ({diff >= 0 ? '+' : ''}
                            {pct.toFixed(2)}%)
                          </span>
                        </div>
                      )}
                      {showEma && eVal !== null && (
                        <div className={styles.tooltipRow}>
                          <span className={styles.tooltipDot} style={{ background: 'var(--color-highlight)' }} />
                          <span style={{ color: 'var(--color-highlight)', fontWeight: 600 }}>
                            EMA ({emaPeriod}): ₹{fmtPrice(eVal)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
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
                activeDot={{ r: 4.5, fill: strokeColor, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              />
              {showEma && (
                <Line
                  type="monotone"
                  dataKey="ema"
                  stroke="var(--color-chart-ema12)"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 3.5, fill: 'var(--color-chart-ema12)' }}
                />
              )}
              {highPt && highPt !== lowPt && (
                <ReferenceDot
                  x={highPt.timeLabel}
                  y={highPt.price}
                  r={4}
                  fill="var(--color-positive)"
                  stroke="var(--color-surface)"
                  strokeWidth={1.5}
                />
              )}
              {lowPt && highPt !== lowPt && (
                <ReferenceDot
                  x={lowPt.timeLabel}
                  y={lowPt.price}
                  r={4}
                  fill="var(--color-negative)"
                  stroke="var(--color-surface)"
                  strokeWidth={1.5}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <MarketDepthCard quote={quote} />
      </div>
    </Card>
  );
}
