import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  BarChart3,
  Check,
  ChevronRight,
  ExternalLink,
  Layers,
  LayoutGrid,
  List,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { IpoRecord } from '@ipovista/shared-types';
import { apiGet } from '../../lib/apiClient';
import { computeEma, computeNiceScale, formatCompactAxisTick } from '../../lib/chartAlgorithms';
import type { LiveStockQuote, QuoteRange } from './LiveStockChartCard';
import { AnimatedNumber } from './AnimatedNumber';
import { Skeleton } from '../ui';
import styles from './MultiChartPanel.module.css';

interface WatchStock {
  symbol: string;
  name: string;
  color: string;
  visible: boolean;
}

type ChartType = 'candlestick' | 'line' | 'area';
type ViewMode = 'grid' | 'list';

const PALETTE = [
  '#16A34A',
  '#2563EB',
  '#EA580C',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
  '#CA8A04',
  '#4F46E5',
  '#DC2626',
  '#0D9488',
];
const MAX_STOCKS = 10;
const STORAGE_KEY = 'ipovista:multi-chart-stocks:v1';

const RANGES: Array<{ key: QuoteRange; label: string }> = [
  { key: '1d', label: '1D' },
  { key: '5d', label: '5D' },
  { key: '1m', label: '1M' },
  { key: '6m', label: '6M' },
  { key: 'ytd', label: 'YTD' },
  { key: '1y', label: '1Y' },
  { key: 'max', label: 'Max' },
];

const DEFAULT_STOCKS: WatchStock[] = [
  { symbol: 'KITEX', name: 'Kitex Garments Ltd', color: PALETTE[0], visible: true },
  { symbol: 'ANJALILAB', name: 'Anjali LabTech Ltd', color: PALETTE[1], visible: true },
  { symbol: 'LALBABA', name: 'Lalbaba Engineering', color: PALETTE[2], visible: true },
  { symbol: 'ATOMBERG', name: 'Atomberg Tech', color: PALETTE[3], visible: true },
  { symbol: 'VBL', name: 'Varun Beverages Ltd', color: PALETTE[4], visible: true },
];

function getMonogram(symbol: string, name: string): string {
  const words = name
    .replace(/\b(Ltd|Limited|Pvt|Private|India|Tech|Engineering|Corp|Inc)\b/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0]?.[0] ?? symbol[0] ?? '?').toUpperCase();
}

function loadSavedStocks(): WatchStock[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STOCKS;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_STOCKS;
    const cleaned = parsed
      .filter(
        (item): item is WatchStock =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as WatchStock).symbol === 'string' &&
          (item as WatchStock).symbol.trim().length > 0
      )
      .slice(0, MAX_STOCKS)
      .map((item, idx) => ({
        symbol: item.symbol.trim().toUpperCase(),
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim()
            : item.symbol.trim().toUpperCase(),
        color: typeof item.color === 'string' && item.color ? item.color : PALETTE[idx % PALETTE.length],
        visible: item.visible !== false,
      }));
    return cleaned.length > 0 ? cleaned : DEFAULT_STOCKS;
  } catch {
    return DEFAULT_STOCKS;
  }
}

function computeRsi(closes: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = closes.map(() => null);
  if (closes.length <= period) return out;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i += 1) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gainSum += d;
    else lossSum += Math.abs(d);
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i += 1) {
    const d = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(0, d)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -d)) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function computeMacd(closes: number[]): { macd: number[]; signal: number[]; hist: number[] } {
  if (closes.length === 0) return { macd: [], signal: [], hist: [] };
  const ema12 = computeEma(closes, 12);
  const ema26 = computeEma(closes, 26);
  const macd = closes.map((_, i) => ema12[i] - ema26[i]);
  const signal = computeEma(macd, 9);
  const hist = macd.map((v, i) => v - signal[i]);
  return { macd, signal, hist };
}

function downsampleCandles(points: LiveStockQuote['points'], maxCount = 52) {
  if (points.length <= maxCount) return points;
  const bucketSize = points.length / maxCount;
  const out: LiveStockQuote['points'] = [];
  for (let i = 0; i < maxCount; i += 1) {
    const start = Math.floor(i * bucketSize);
    const end = Math.min(points.length, Math.floor((i + 1) * bucketSize));
    const slice = points.slice(start, Math.max(start + 1, end));
    const first = slice[0];
    const last = slice[slice.length - 1];
    const high = Math.max(...slice.map((p) => p.high ?? p.price));
    const low = Math.min(...slice.map((p) => p.low ?? p.price));
    const vol = slice.reduce((s, p) => s + (p.volume ?? 0), 0);
    out.push({
      t: last.t,
      timeLabel: last.timeLabel,
      open: first.open ?? first.price,
      high,
      low,
      price: last.price,
      volume: vol > 0 ? vol : last.volume,
    });
  }
  return out;
}

interface StockChartCardProps {
  stock: WatchStock;
  quote: LiveStockQuote | null;
  isLoading: boolean;
  isError: boolean;
  chartType: ChartType;
  showEma12: boolean;
  showEma20: boolean;
  showVolume: boolean;
  showRsi: boolean;
  showMacd: boolean;
  onRemove: () => void;
  onOpenFull: () => void;
  onRetry: () => void;
}

function SingleMultiChartCard({
  stock,
  quote,
  isLoading,
  isError,
  chartType,
  showEma12,
  showEma20,
  showVolume,
  showRsi,
  showMacd,
  onRemove,
  onOpenFull,
  onRetry,
}: StockChartCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [flashDir, setFlashDir] = useState<'up' | 'down' | null>(null);
  const prevPxRef = useRef<number | null>(null);

  useEffect(() => {
    if (!quote) return;
    if (prevPxRef.current !== null && prevPxRef.current !== quote.price) {
      setFlashDir(quote.price > prevPxRef.current ? 'up' : 'down');
      const timer = window.setTimeout(() => setFlashDir(null), 950);
      prevPxRef.current = quote.price;
      return () => window.clearTimeout(timer);
    }
    prevPxRef.current = quote.price;
  }, [quote?.price]);

  const model = useMemo(() => {
    if (!quote || quote.points.length === 0) return null;
    const candles = downsampleCandles(quote.points, 50);
    const closes = candles.map((c) => c.price);
    const highs = candles.map((c) => c.high ?? c.price);
    const lows = candles.map((c) => c.low ?? c.price);
    const ema12 = computeEma(closes, 12);
    const ema20 = computeEma(closes, 20);
    const rsi = showRsi ? computeRsi(closes, 14) : [];
    const macd = showMacd ? computeMacd(closes) : null;

    const allPriceVals = [...highs, ...lows];
    if (showEma12) allPriceVals.push(...ema12);
    if (showEma20) allPriceVals.push(...ema20);
    const scale = computeNiceScale(allPriceVals, { tickCount: 4, includeZero: false, padRatio: 0.08 });
    const maxVol = Math.max(1, ...candles.map((c) => c.volume ?? 0));

    return { candles, ema12, ema20, rsi, macd, scale, maxVol };
  }, [quote, showEma12, showEma20, showRsi, showMacd]);

  const W = 460;
  const H = 186;
  const PAD_L = 4;
  const PAD_R = 58;
  const PAD_T = 10;
  const VOL_H = showVolume ? 30 : 0;
  const PAD_B = 18;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B - VOL_H - (showVolume ? 8 : 0);

  const isUp = (quote?.change ?? 0) >= 0;
  const monogram = getMonogram(quote?.displaySymbol ?? stock.symbol, quote?.shortName || stock.name);
  const cardFlashClass =
    flashDir === 'up' ? styles.chartCardUp : flashDir === 'down' ? styles.chartCardDown : '';

  return (
    <article
      className={`${styles.chartCard} ${styles.chartCardClickable} ${cardFlashClass}`}
      role="button"
      tabIndex={0}
      aria-label={`Open ${quote?.displaySymbol ?? stock.symbol} full chart`}
      title={`Open ${quote?.displaySymbol ?? stock.symbol}`}
      onClick={onOpenFull}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenFull();
        }
      }}
    >
      {/* Card Header: Monogram + Ticker/Sub on Left | Price + % + Menu on Right */}
      <div className={styles.cardTop}>
        <div className={styles.cardIdentity}>
          <span
            className={styles.monogram}
            style={{
              background: `color-mix(in srgb, ${stock.color} 18%, transparent)`,
              color: stock.color,
              borderColor: `color-mix(in srgb, ${stock.color} 32%, transparent)`,
            }}
            aria-hidden="true"
          >
            {monogram}
          </span>
          <div className={styles.tickerStack}>
            <span className={styles.ticker}>{quote?.displaySymbol ?? stock.symbol}</span>
            <span className={styles.subMeta}>
              {quote?.exchange ?? 'NSE'} · {stock.name}
            </span>
          </div>
        </div>

        <div className={styles.cardRight}>
          {quote ? (
            <div className={styles.priceCluster}>
              <AnimatedNumber value={quote.price} prefix="₹" className={styles.priceMain} />
              <span className={`${styles.pctPill} ${isUp ? styles.pctPos : styles.pctNeg}`}>
                <AnimatedNumber
                  value={quote.changePct}
                  prefix={quote.changePct >= 0 ? '+' : ''}
                  suffix="%"
                  flashOnChange={false}
                />
              </span>
            </div>
          ) : (
            <span className={styles.subMeta}>{isLoading ? 'Syncing…' : '—'}</span>
          )}

          <div
            className={styles.menuWrap}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={styles.menuBtn}
              aria-label={`Actions for ${stock.symbol}`}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <MoreHorizontal size={16} />
            </button>
            {menuOpen && (
              <div className={styles.menuPopover} onMouseLeave={() => setMenuOpen(false)}>
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenFull();
                  }}
                >
                  <Maximize2 size={12} /> Full Chart
                </button>
                {quote && (
                  <a
                    href={quote.googleFinanceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.menuItem}
                    onClick={() => setMenuOpen(false)}
                  >
                    <ExternalLink size={12} /> Google Finance
                  </a>
                )}
                <button
                  type="button"
                  className={`${styles.menuItem} ${styles.menuDanger}`}
                  onClick={() => {
                    setMenuOpen(false);
                    onRemove();
                  }}
                >
                  <Trash2 size={12} /> Remove
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Chart Canvas */}
      {isLoading && !quote ? (
        <Skeleton height={186} />
      ) : isError || !quote || !model ? (
        <div className={styles.errorBox}>
          <span>Quote unavailable</span>
          <button
            type="button"
            className={styles.retryBtn}
            onClick={(e) => {
              e.stopPropagation();
              onRetry();
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <div className={styles.svgWrap}>
          {(() => {
            const { candles, ema12, ema20, scale, maxVol } = model;
            const [yMin, yMax] = scale.domain;
            const ySpan = Math.max(0.01, yMax - yMin);
            const toY = (v: number) => PAD_T + ((yMax - v) / ySpan) * plotH;
            const stepX = candles.length > 0 ? plotW / candles.length : plotW;
            const toX = (i: number) => PAD_L + (i + 0.5) * stepX;
            const candleW = Math.max(2.6, Math.min(8.5, stepX * 0.64));
            const volBaseY = H - PAD_B;
            const lastY = Math.max(PAD_T + 9, Math.min(PAD_T + plotH - 9, toY(quote.price)));
            const gradId = `mc-area-${stock.symbol.replace(/[^a-zA-Z0-9]/g, '')}`;
            const lineColor = isUp ? 'var(--color-positive)' : 'var(--color-negative)';

            const pricePts = candles.map((c, i) => `${toX(i).toFixed(1)},${toY(c.price).toFixed(1)}`).join(' ');
            const ema12Pts = ema12.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
            const ema20Pts = ema20.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
            const tickIdxs = [
              0,
              Math.floor((candles.length - 1) * 0.25),
              Math.floor((candles.length - 1) * 0.5),
              Math.floor((candles.length - 1) * 0.75),
              candles.length - 1,
            ];

            return (
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className={styles.miniSvg}
                role="img"
                aria-label={`${quote.displaySymbol} ${chartType} chart`}
              >
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={lineColor} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={lineColor} stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {scale.ticks.map((t) => {
                  const y = toY(t);
                  if (y < PAD_T - 2 || y > PAD_T + plotH + 2) return null;
                  return (
                    <g key={t}>
                      <line
                        x1={PAD_L}
                        x2={W - PAD_R}
                        y1={y}
                        y2={y}
                        stroke="var(--color-chart-grid)"
                        strokeWidth="1"
                        strokeDasharray="2 3"
                      />
                      <text
                        x={W - PAD_R + 6}
                        y={y + 3.2}
                        fill="var(--color-text-muted)"
                        fontSize="10"
                        fontWeight="500"
                      >
                        {formatCompactAxisTick(t, 'price')}
                      </text>
                    </g>
                  );
                })}

                {showVolume &&
                  candles.map((c, i) => {
                    const vol = c.volume ?? 0;
                    const vh = Math.max(1.2, (vol / maxVol) * VOL_H);
                    const up = c.price >= (c.open ?? c.price);
                    return (
                      <rect
                        key={`v-${c.t}-${i}`}
                        x={toX(i) - candleW / 2}
                        y={volBaseY - vh}
                        width={candleW}
                        height={vh}
                        rx="0.9"
                        fill={up ? 'var(--color-positive)' : 'var(--color-negative)'}
                        fillOpacity="0.4"
                      />
                    );
                  })}

                {chartType === 'candlestick' &&
                  candles.map((c, i) => {
                    const o = c.open ?? c.price;
                    const h = c.high ?? Math.max(o, c.price);
                    const l = c.low ?? Math.min(o, c.price);
                    const up = c.price >= o;
                    const col = up ? 'var(--color-positive)' : 'var(--color-negative)';
                    const bodyTop = toY(Math.max(o, c.price));
                    const bodyBot = toY(Math.min(o, c.price));
                    const bodyH = Math.max(1.8, bodyBot - bodyTop);
                    const cx = toX(i);
                    return (
                      <g key={`c-${c.t}-${i}`}>
                        <line x1={cx} x2={cx} y1={toY(h)} y2={toY(l)} stroke={col} strokeWidth="1.25" />
                        <rect x={cx - candleW / 2} y={bodyTop} width={candleW} height={bodyH} rx="0.9" fill={col} />
                      </g>
                    );
                  })}

                {chartType === 'area' && (
                  <>
                    <polygon
                      points={`${toX(0).toFixed(1)},${(PAD_T + plotH).toFixed(1)} ${pricePts} ${toX(candles.length - 1).toFixed(1)},${(PAD_T + plotH).toFixed(1)}`}
                      fill={`url(#${gradId})`}
                    />
                    <polyline
                      points={pricePts}
                      fill="none"
                      stroke={lineColor}
                      strokeWidth="1.9"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </>
                )}

                {chartType === 'line' && (
                  <polyline
                    points={pricePts}
                    fill="none"
                    stroke={lineColor}
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {showEma12 && (
                  <polyline
                    points={ema12Pts}
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="1.35"
                    strokeOpacity="0.92"
                    strokeLinejoin="round"
                  />
                )}
                {showEma20 && (
                  <polyline
                    points={ema20Pts}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="1.35"
                    strokeOpacity="0.92"
                    strokeLinejoin="round"
                  />
                )}

                <line
                  x1={PAD_L}
                  x2={W - PAD_R}
                  y1={lastY}
                  y2={lastY}
                  stroke={lineColor}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  strokeOpacity="0.65"
                />
                <rect x={W - PAD_R + 3} y={lastY - 8.5} width={PAD_R - 5} height={17} rx="4" fill={lineColor} />
                <text
                  x={W - PAD_R + 3 + (PAD_R - 5) / 2}
                  y={lastY + 3.6}
                  fill="var(--color-text-inverse)"
                  fontSize="9.6"
                  fontWeight="800"
                  textAnchor="middle"
                >
                  {quote.price.toFixed(2)}
                </text>

                {tickIdxs
                  .filter((idx, pos, arr) => idx >= 0 && idx < candles.length && arr.indexOf(idx) === pos)
                  .map((idx) => (
                    <text
                      key={`tx-${idx}`}
                      x={toX(idx)}
                      y={H - 3}
                      fill="var(--color-text-muted)"
                      fontSize="9.5"
                      textAnchor={idx === 0 ? 'start' : idx === candles.length - 1 ? 'end' : 'middle'}
                    >
                      {candles[idx].timeLabel}
                    </text>
                  ))}
              </svg>
            );
          })()}

          {showRsi && model.rsi.some((v) => v !== null) && (
            <>
              <div className={styles.oscLabel}>
                <span>RSI (14)</span>
                <span className={styles.oscVal}>
                  {(() => {
                    const last = [...model.rsi].reverse().find((v): v is number => v !== null);
                    return last !== undefined ? last.toFixed(1) : '—';
                  })()}
                </span>
              </div>
              <svg viewBox="0 0 460 40" className={styles.miniSvg} aria-hidden="true">
                <line x1="4" x2="402" y1="12" y2="12" stroke="var(--color-negative)" strokeOpacity="0.35" strokeDasharray="2 3" />
                <line x1="4" x2="402" y1="28" y2="28" stroke="var(--color-positive)" strokeOpacity="0.35" strokeDasharray="2 3" />
                <polyline
                  fill="none"
                  stroke="#8B5CF6"
                  strokeWidth="1.5"
                  points={model.rsi
                    .map((v, i) =>
                      v === null
                        ? null
                        : `${(4 + (i / Math.max(1, model.rsi.length - 1)) * 398).toFixed(1)},${(38 - (v / 100) * 34).toFixed(1)}`
                    )
                    .filter((p): p is string => Boolean(p))
                    .join(' ')}
                />
              </svg>
            </>
          )}

          {showMacd && model.macd && model.macd.hist.length > 0 && (
            <>
              <div className={styles.oscLabel}>
                <span>MACD</span>
                <span className={styles.oscVal}>{model.macd.macd[model.macd.macd.length - 1].toFixed(2)}</span>
              </div>
              <svg viewBox="0 0 460 42" className={styles.miniSvg} aria-hidden="true">
                {(() => {
                  const vals = [...model.macd!.macd, ...model.macd!.signal, ...model.macd!.hist];
                  const absMax = Math.max(0.01, ...vals.map((v) => Math.abs(v)));
                  const mid = 21;
                  const scaleY = (v: number) => mid - (v / absMax) * 16;
                  const n = model.macd!.hist.length;
                  const step = 398 / Math.max(1, n);
                  return (
                    <>
                      <line x1="4" x2="402" y1={mid} y2={mid} stroke="var(--color-border-strong)" strokeWidth="1" />
                      {model.macd!.hist.map((h, i) => {
                        const y = scaleY(Math.max(0, h));
                        const bh = Math.max(1, Math.abs(scaleY(h) - mid));
                        return (
                          <rect
                            key={i}
                            x={4 + i * step + 0.5}
                            y={y}
                            width={Math.max(1.6, step * 0.6)}
                            height={bh}
                            fill={h >= 0 ? 'var(--color-positive)' : 'var(--color-negative)'}
                            fillOpacity="0.65"
                          />
                        );
                      })}
                      <polyline
                        fill="none"
                        stroke="#3B82F6"
                        strokeWidth="1.2"
                        points={model.macd!.macd.map((v, i) => `${(4 + i * step).toFixed(1)},${scaleY(v).toFixed(1)}`).join(' ')}
                      />
                      <polyline
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="1.1"
                        points={model.macd!.signal.map((v, i) => `${(4 + i * step).toFixed(1)},${scaleY(v).toFixed(1)}`).join(' ')}
                      />
                    </>
                  );
                })()}
              </svg>
            </>
          )}
        </div>
      )}
    </article>
  );
}

function MiniSparkline({ points, isUp }: { points: LiveStockQuote['points']; isUp: boolean }) {
  if (points.length < 2) return null;
  const vals = points.map((p) => p.price);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(0.01, max - min);
  const W = 96;
  const H = 28;
  const pts = vals
    .map((v, i) => `${((i / (vals.length - 1)) * W).toFixed(1)},${(H - 3 - ((v - min) / span) * (H - 6)).toFixed(1)}`)
    .join(' ');
  const col = isUp ? 'var(--color-positive)' : 'var(--color-negative)';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.sparkSvg} aria-hidden="true">
      <polyline points={pts} fill="none" stroke={col} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function MultiChartPanel({
  ipoOptions = [],
  onSelectSingleSymbol,
}: {
  ipoOptions?: IpoRecord[];
  onSelectSingleSymbol?: (symbol: string) => void;
}) {
  const [stocks, setStocks] = useState<WatchStock[]>(loadSavedStocks);
  const [range, setRange] = useState<QuoteRange>('1d');
  const [chartType, setChartType] = useState<ChartType>('candlestick');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [showEma12, setShowEma12] = useState(true);
  const [showEma20, setShowEma20] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showRsi, setShowRsi] = useState(false);
  const [showMacd, setShowMacd] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerInput, setPickerInput] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stocks));
    } catch {
      // Ignore storage quota/private-mode errors
    }
  }, [stocks]);

  const queries = useQueries({
    queries: stocks.map((s) => ({
      queryKey: ['multi-quote', s.symbol, range],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        apiGet<LiveStockQuote>(
          `/market/quote/${encodeURIComponent(s.symbol)}?range=${range}&name=${encodeURIComponent(s.name)}`,
          signal
        ),
      staleTime: 10_000,
      refetchInterval: autoSync ? 15_000 : false,
      retry: 0,
    })),
  });

  const isAnyFetching = queries.some((q) => q.isFetching);

  const stats = useMemo(() => {
    const loaded = queries.map((q) => q.data?.data).filter((d): d is LiveStockQuote => Boolean(d));
    const gainers = loaded.filter((d) => d.changePct >= 0).length;
    const losers = loaded.filter((d) => d.changePct < 0).length;
    const avg = loaded.length > 0 ? loaded.reduce((sum, d) => sum + d.changePct, 0) / loaded.length : null;
    const times = loaded.map((d) => d.fetchedAt).filter(Boolean).sort().reverse();
    const upstoxCount = loaded.filter((d) => d.sourceProvider === 'upstox').length;
    const anyExpired = loaded.some((d) => d.fallbackReason === 'token_expired');
    const updated = times[0]
      ? new Date(times[0]).toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      : null;
    return { gainers, losers, avg, updated, loadedCount: loaded.length, upstoxCount, anyExpired };
  }, [queries]);

  const refetchAll = () => {
    queries.forEach((q) => {
      void q.refetch();
    });
  };

  const toggleStockVisible = (symbol: string) => {
    setStocks((prev) => prev.map((s) => (s.symbol === symbol ? { ...s, visible: !s.visible } : s)));
  };

  const removeStock = (symbol: string) => {
    setStocks((prev) => prev.filter((s) => s.symbol !== symbol));
  };

  const addStock = (symbolRaw: string, name?: string) => {
    const clean = symbolRaw.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, '');
    if (!clean) return;
    setStocks((prev) => {
      if (prev.length >= MAX_STOCKS || prev.some((s) => s.symbol === clean)) return prev;
      const used = new Set(prev.map((s) => s.color));
      const color = PALETTE.find((c) => !used.has(c)) ?? PALETTE[prev.length % PALETTE.length];
      return [...prev, { symbol: clean, name: name || clean, color, visible: true }];
    });
    setPickerInput('');
    setPickerOpen(false);
  };

  const filteredIpos = useMemo(() => {
    const q = pickerInput.trim().toLowerCase();
    const existing = new Set(stocks.map((s) => s.symbol));
    return ipoOptions
      .filter((i) => i.status === 'LISTED' && i.symbol && !existing.has(i.symbol.toUpperCase()))
      .filter((i) => !q || i.companyName.toLowerCase().includes(q) || (i.symbol ?? '').toLowerCase().includes(q))
      .slice(0, 12);
  }, [ipoOptions, pickerInput, stocks]);

  const visibleEntries = stocks
    .map((stock, idx) => ({ stock, query: queries[idx] }))
    .filter(({ stock }) => stock.visible);

  return (
    <div className={styles.wrapper}>
      {/* Compact Header */}
      <div className={styles.headerRow}>
        <div className={styles.headerLeft}>
          <span className={styles.headerIcon} aria-hidden="true">
            <LayoutGrid size={18} strokeWidth={2.1} />
          </span>
          <h2 className={styles.title}>Multi-Chart</h2>
          <span
            className={`${styles.liveBadge} ${!autoSync ? styles.liveBadgePaused : ''}`}
            title={
              stats.anyExpired
                ? 'Upstox token expired — auto-fallback active'
                : stats.upstoxCount > 0
                  ? `${stats.upstoxCount}/${stats.loadedCount} real-time from Upstox`
                  : 'Delayed market feed'
            }
          >
            <span className={styles.liveDot} aria-hidden="true" />
            {!autoSync
              ? 'Paused'
              : stats.anyExpired
                ? 'Fallback'
                : stats.upstoxCount > 0
                  ? 'Upstox Live'
                  : 'Live'}
          </span>
          {stats.updated && <span className={styles.updatedMeta}>{stats.updated}</span>}
        </div>
      </div>

      {/* Unified Summary Pills + Controls Bar */}
      <div className={styles.controlBar}>
        <div className={styles.statPills}>
          <span className={styles.statPill}>
            <Layers size={13} aria-hidden="true" />
            <span>{stocks.length} Stocks</span>
          </span>
          <span className={`${styles.statPill} ${styles.statPos}`}>
            <TrendingUp size={13} aria-hidden="true" />
            <span>{stats.gainers} Gainers</span>
          </span>
          <span className={`${styles.statPill} ${styles.statNeg}`}>
            <TrendingDown size={13} aria-hidden="true" />
            <span>{stats.losers} Losers</span>
          </span>
          <span
            className={`${styles.statPill} ${
              stats.avg === null ? '' : stats.avg >= 0 ? styles.statPos : styles.statNeg
            }`}
          >
            <BarChart3 size={13} aria-hidden="true" />
            <span>
              {stats.avg === null ? '—' : `${stats.avg >= 0 ? '+' : ''}${stats.avg.toFixed(2)}% Avg`}
            </span>
          </span>
        </div>

        <div className={styles.headerControls}>
          <div className={styles.rangeGroup} role="tablist" aria-label="Timeframe">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                role="tab"
                aria-selected={range === r.key}
                className={`${styles.rangeBtn} ${range === r.key ? styles.rangeBtnActive : ''}`}
                onClick={() => setRange(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className={styles.viewToggle} role="group" aria-label="Layout view">
            <button
              type="button"
              className={`${styles.viewBtn} ${viewMode === 'grid' ? styles.viewBtnActive : ''}`}
              aria-label="Grid view"
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              className={`${styles.viewBtn} ${viewMode === 'list' ? styles.viewBtnActive : ''}`}
              aria-label="List view"
              onClick={() => setViewMode('list')}
            >
              <List size={14} />
            </button>
          </div>

          <button
            type="button"
            className={styles.iconBtn}
            title={autoSync ? 'Pause live sync' : 'Resume live sync'}
            aria-label={autoSync ? 'Pause live sync' : 'Resume live sync'}
            onClick={() => setAutoSync((v) => !v)}
          >
            {autoSync ? <Pause size={14} /> : <Play size={14} />}
          </button>

          <button
            type="button"
            className={styles.iconBtn}
            title="Refresh"
            aria-label="Refresh"
            onClick={refetchAll}
          >
            <RefreshCw size={14} className={isAnyFetching ? 'ipovista-spin' : undefined} />
          </button>

          <button
            type="button"
            className={styles.iconBtn}
            title={expanded ? 'Show sidebar' : 'Expand'}
            aria-label={expanded ? 'Show sidebar' : 'Expand'}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {/* Main Content + Right Sidebar */}
      <div className={`${styles.mainLayout} ${expanded ? styles.mainLayoutExpanded : ''}`}>
        {viewMode === 'grid' ? (
          <div className={styles.chartsGrid}>
            {visibleEntries.map(({ stock, query }) => (
              <SingleMultiChartCard
                key={stock.symbol}
                stock={stock}
                quote={query?.data?.data ?? null}
                isLoading={Boolean(query?.isLoading)}
                isError={Boolean(query?.isError)}
                chartType={chartType}
                showEma12={showEma12}
                showEma20={showEma20}
                showVolume={showVolume}
                showRsi={showRsi}
                showMacd={showMacd}
                onRemove={() => removeStock(stock.symbol)}
                onRetry={() => void query?.refetch()}
                onOpenFull={() => onSelectSingleSymbol?.(stock.symbol)}
              />
            ))}
          </div>
        ) : (
          <div className={styles.listWrap}>
            {visibleEntries.map(({ stock, query }) => {
              const quote = query?.data?.data ?? null;
              const isUp = (quote?.change ?? 0) >= 0;
              const mono = getMonogram(quote?.displaySymbol ?? stock.symbol, quote?.shortName || stock.name);
              return (
                <div
                  key={stock.symbol}
                  role="button"
                  tabIndex={0}
                  className={styles.listRow}
                  onClick={() => onSelectSingleSymbol?.(stock.symbol)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSingleSymbol?.(stock.symbol);
                    }
                  }}
                >
                  <div className={styles.cardIdentity}>
                    <span
                      className={styles.monogram}
                      style={{
                        background: `color-mix(in srgb, ${stock.color} 18%, transparent)`,
                        color: stock.color,
                        borderColor: `color-mix(in srgb, ${stock.color} 32%, transparent)`,
                      }}
                    >
                      {mono}
                    </span>
                    <div className={styles.tickerStack}>
                      <span className={styles.ticker}>{quote?.displaySymbol ?? stock.symbol}</span>
                      <span className={styles.subMeta}>
                        {quote?.exchange ?? 'NSE'} · {stock.name}
                      </span>
                    </div>
                  </div>
                  <div className={styles.listSpark}>
                    {quote ? <MiniSparkline points={quote.points} isUp={isUp} /> : null}
                  </div>
                  <div className={styles.listRight}>
                    {quote ? (
                      <>
                        <AnimatedNumber value={quote.price} prefix="₹" className={styles.priceMain} />
                        <span className={`${styles.pctPill} ${isUp ? styles.pctPos : styles.pctNeg}`}>
                          <AnimatedNumber
                            value={quote.changePct}
                            prefix={quote.changePct >= 0 ? '+' : ''}
                            suffix="%"
                            flashOnChange={false}
                          />
                        </span>
                      </>
                    ) : (
                      <span className={styles.subMeta}>{query?.isLoading ? 'Syncing…' : '—'}</span>
                    )}
                    <ChevronRight size={15} className={styles.listChevron} aria-hidden="true" />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!expanded && (
          <aside className={styles.sidebar} aria-label="Controls">
            <div className={styles.sideCard}>
              <div className={styles.sideHead}>
                <h3 className={styles.sideTitle}>Stocks</h3>
                <span className={styles.countPill}>
                  {stocks.length}/{MAX_STOCKS}
                </span>
              </div>

              <div className={styles.stockList}>
                {stocks.map((s) => (
                  <div key={s.symbol} className={styles.stockRow}>
                    <button
                      type="button"
                      className={styles.checkBtn}
                      aria-label={`Toggle ${s.symbol}`}
                      onClick={() => toggleStockVisible(s.symbol)}
                    >
                      <span
                        className={styles.colorCheck}
                        style={{
                          background: s.visible ? s.color : 'transparent',
                          borderColor: s.color,
                        }}
                      >
                        {s.visible && <Check size={11} strokeWidth={3} />}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.stockOpenBtn}
                      title={`Open ${s.symbol}`}
                      onClick={() => onSelectSingleSymbol?.(s.symbol)}
                    >
                      <span className={styles.stockSym}>{s.symbol}</span>
                      <span className={styles.stockName}>{s.name}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.removeBtn}
                      aria-label={`Remove ${s.symbol}`}
                      onClick={() => removeStock(s.symbol)}
                    >
                      <X size={13} />
                    </button>
                    <ChevronRight size={13} className={styles.rowChevron} aria-hidden="true" />
                  </div>
                ))}
              </div>

              <button
                type="button"
                className={styles.addStockBtn}
                disabled={stocks.length >= MAX_STOCKS}
                onClick={() => setPickerOpen((v) => !v)}
              >
                <Plus size={14} /> Add Stock
              </button>

              {pickerOpen && stocks.length < MAX_STOCKS && (
                <div className={styles.addPicker}>
                  <div className={styles.addSearchRow}>
                    <input
                      type="text"
                      autoFocus
                      className={styles.addInput}
                      placeholder="Symbol…"
                      value={pickerInput}
                      onChange={(e) => setPickerInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addStock(pickerInput);
                        }
                      }}
                    />
                    <button type="button" className={styles.addGoBtn} onClick={() => addStock(pickerInput)}>
                      Add
                    </button>
                  </div>
                  {filteredIpos.length > 0 && (
                    <div className={styles.pickerResults}>
                      {filteredIpos.map((i) => (
                        <button
                          key={i.slug}
                          type="button"
                          className={styles.pickerItem}
                          onClick={() => addStock(i.symbol!, i.companyName)}
                        >
                          <span className={styles.pickerSym}>{i.symbol}</span>
                          <span className={styles.pickerName}>{i.companyName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className={styles.sideCard}>
              <h3 className={styles.sideTitle}>
                <Settings2 size={14} aria-hidden="true" /> Chart Settings
              </h3>

              <div>
                <div className={styles.settingLabel}>Chart Type</div>
                <div className={styles.segmented} role="group" aria-label="Chart type">
                  {(['candlestick', 'line', 'area'] as ChartType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setChartType(t)}
                      className={`${styles.segBtn} ${chartType === t ? styles.segBtnActive : ''}`}
                    >
                      {t === 'candlestick' ? 'Candles' : t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={styles.settingLabel}>Indicators</div>
                <div className={styles.indicatorList}>
                  {[
                    { label: 'EMA (12)', active: showEma12, toggle: () => setShowEma12((v) => !v) },
                    { label: 'EMA (20)', active: showEma20, toggle: () => setShowEma20((v) => !v) },
                    { label: 'Volume', active: showVolume, toggle: () => setShowVolume((v) => !v) },
                    { label: 'RSI', active: showRsi, toggle: () => setShowRsi((v) => !v) },
                    { label: 'MACD', active: showMacd, toggle: () => setShowMacd((v) => !v) },
                  ].map((ind) => (
                    <label key={ind.label} className={styles.indRow}>
                      <input type="checkbox" checked={ind.active} onChange={ind.toggle} style={{ display: 'none' }} />
                      <span className={`${styles.indBox} ${ind.active ? styles.indBoxActive : ''}`} aria-hidden="true">
                        {ind.active && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span>{ind.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
