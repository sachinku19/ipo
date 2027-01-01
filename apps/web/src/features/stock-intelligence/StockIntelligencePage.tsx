import { useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Download,
  GitBranch,
  Info,
  Plus,
  Radar as RadarIcon,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiMutate } from '../../lib/apiClient';
import { downloadCsv } from '../../lib/csvExport';
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import styles from './StockIntelligencePage.module.css';

type TerminalRange = '1m' | '6m' | 'ytd' | '1y' | '5y' | 'max';
type TerminalTab = 'overview' | 'quant' | 'correlation' | 'portfolio' | 'dna' | 'methodology';

interface StockQuantMetrics {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  sourceProvider: 'upstox' | 'yahoo';
  isRealtime: boolean;
  barsCount: number;
  startDate: string | null;
  endDate: string | null;
  latestPrice: number;
  startPrice: number;
  dataCoveragePct: number;
  totalReturnPct: number | null;
  cagrPct: number | null;
  excessReturnPct: number | null;
  volatilityPct: number | null;
  downsideDevPct: number | null;
  maxDrawdownPct: number | null;
  maxDrawdownDurationBars: number | null;
  var95Pct: number | null;
  cvar95Pct: number | null;
  skewness: number | null;
  kurtosis: number | null;
  winRatePct: number | null;
  sharpeRatio: number | null;
  sortinoRatio: number | null;
  calmarRatio: number | null;
  beta: number | null;
  alphaAnnualPct: number | null;
  correlationToBenchmark: number | null;
  trackingErrorPct: number | null;
  informationRatio: number | null;
  upsideCapturePct: number | null;
  downsideCapturePct: number | null;
  rsi14: number | null;
  sma20: number | null;
  sma50: number | null;
  ema12: number | null;
  ema20: number | null;
  roc20Pct: number | null;
  atr14Pct: number | null;
  trendState: string;
  technicalSignals: Array<{ label: string; signal: 'BULLISH' | 'BEARISH' | 'NEUTRAL'; value: string }>;
  conflictingSignals: boolean;
}

interface StockFactorScores {
  symbol: string;
  name: string;
  momentum: number | null;
  trend: number | null;
  resilience: number | null;
  quality: number | null;
  relativeStrength: number | null;
  composite: number | null;
  dataCoveragePct: number;
}

interface AnalyzeResponse {
  range: TerminalRange;
  benchmark: string;
  requestedCount: number;
  analyzedCount: number;
  unavailableSymbols: string[];
  regime: {
    label: string;
    displayName: string;
    description: string;
    annualizedVolPct: number | null;
    trendSlopePct: number | null;
    benchmarkReturnPct: number | null;
  };
  metrics: StockQuantMetrics[];
  factors: StockFactorScores[];
  correlation: {
    symbols: string[];
    matrix: Array<Array<number | null>>;
    highRiskPairs: Array<{ a: string; b: string; correlation: number }>;
  };
  portfolioLab: {
    portfolios: Array<{
      method: string;
      label: string;
      weights: Array<{ symbol: string; weightPct: number }>;
      expectedAnnualReturnPct: number | null;
      annualizedVolatilityPct: number | null;
      sharpeRatio: number | null;
      maxDrawdownPct: number | null;
      diversificationRatio: number | null;
    }>;
    monteCarlo6m: {
      simulations: number;
      horizonDays: number;
      p10Pct: number;
      p25Pct: number;
      p50Pct: number;
      p75Pct: number;
      p90Pct: number;
      lossProbabilityPct: number;
      disclaimer: string;
    } | null;
    stressTests: Array<{
      scenario: string;
      shockPct: number;
      portfolioImpactPct: number;
      impacts: Array<{ symbol: string; beta: number; estimatedImpactPct: number }>;
    }>;
  };
  normalizedSeries: Array<Record<string, string | number | null>>;
  methodology: {
    annualizationDays: number;
    riskFreeRatePct: number;
    highCorrelationThreshold: number;
    disclaimer: string;
  };
  generatedAt: string;
}

const PRESETS: Record<string, string[]> = {
  'Core 5': ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK'],
  'IT Leaders': ['TCS', 'INFY', 'WIPRO', 'HCLTECH', 'TECHM'],
  'Listed IPOs': ['KITEX', 'ANJALILAB', 'LALBABA', 'ATOMBERG', 'VBL'],
};

const LINE_COLORS = [
  '#10B981',
  '#3B82F6',
  '#F59E0B',
  '#F47299',
  '#A78BFA',
  '#06B6D4',
  '#EA580C',
  '#84CC16',
];

const RANGES: Array<{ key: TerminalRange; label: string }> = [
  { key: '1m', label: '1M' },
  { key: '6m', label: '6M' },
  { key: 'ytd', label: 'YTD' },
  { key: '1y', label: '1Y' },
  { key: '5y', label: '5Y' },
  { key: 'max', label: 'Max' },
];

function fmtVal(v: number | null | undefined, suffix = '', digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v.toFixed(digits)}${suffix}`;
}

function fmtSigned(v: number | null | undefined, suffix = '%', digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}${suffix}`;
}

function scoreToneClass(score: number | null): string {
  if (score === null) return styles.scoreMuted;
  if (score >= 68) return styles.scoreHigh;
  if (score >= 42) return styles.scoreMid;
  return styles.scoreLow;
}

function corrCellBg(v: number | null): string {
  if (v === null) return 'transparent';
  const abs = Math.min(1, Math.abs(v));
  if (v >= 0) {
    return `color-mix(in srgb, var(--color-positive) ${Math.round(abs * 42)}%, transparent)`;
  }
  return `color-mix(in srgb, var(--color-negative) ${Math.round(abs * 42)}%, transparent)`;
}

export function StockIntelligencePage() {
  const [symbols, setSymbols] = useState<string[]>(PRESETS['Core 5']);
  const [range, setRange] = useState<TerminalRange>('1y');
  const [tab, setTab] = useState<TerminalTab>('overview');
  const [inputSym, setInputSym] = useState('');
  const [selectedDnaSym, setSelectedDnaSym] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['stock-intel', symbols.slice().sort().join(','), range],
    queryFn: () =>
      apiMutate<AnalyzeResponse>('POST', '/stock-intelligence/analyze', { symbols, range, benchmark: '^NSEI' }),
    staleTime: 4 * 60_000,
    enabled: symbols.length > 0,
  });

  const data = query.data?.data ?? null;

  const addSymbol = (e: FormEvent) => {
    e.preventDefault();
    const clean = inputSym.trim().toUpperCase().replace(/[^A-Z0-9.&-]/g, '');
    if (!clean) return;
    setSymbols((prev) => (prev.length >= 20 || prev.includes(clean) ? prev : [...prev, clean]));
    setInputSym('');
  };

  const removeSymbol = (sym: string) => {
    setSymbols((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s !== sym)));
  };

  const summary = useMemo(() => {
    if (!data) return null;
    const validScores = data.factors.map((f) => f.composite).filter((v): v is number => v !== null);
    const validVols = data.metrics.map((m) => m.volatilityPct).filter((v): v is number => v !== null);
    return {
      avgScore: validScores.length > 0 ? validScores.reduce((s, v) => s + v, 0) / validScores.length : null,
      avgVol: validVols.length > 0 ? validVols.reduce((s, v) => s + v, 0) / validVols.length : null,
    };
  }, [data]);

  const dnaStock = useMemo(() => {
    if (!data || data.metrics.length === 0) return null;
    const chosen = selectedDnaSym
      ? data.metrics.find((m) => m.symbol === selectedDnaSym)
      : data.metrics[0];
    const m = chosen ?? data.metrics[0];
    const f = data.factors.find((x) => x.symbol === m.symbol) ?? null;
    return { metrics: m, factors: f };
  }, [data, selectedDnaSym]);

  const exportMatrixCsv = () => {
    if (!data) return;
    downloadCsv(
      `ipovista-stock-intelligence-${range}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Symbol', 'Name', 'Price', 'Total Return %', 'CAGR %', 'Vol %', 'Sharpe', 'Sortino',
        'Max DD %', 'Beta', 'Alpha %', 'VaR95 %', 'CVaR95 %', 'RSI14',
        'Momentum', 'Trend', 'Resilience', 'Quality', 'Rel Strength', 'Composite Score',
      ],
      data.metrics.map((m) => {
        const f = data.factors.find((x) => x.symbol === m.symbol);
        return [
          m.symbol, m.name, m.latestPrice, m.totalReturnPct ?? '', m.cagrPct ?? '',
          m.volatilityPct ?? '', m.sharpeRatio ?? '', m.sortinoRatio ?? '',
          m.maxDrawdownPct ?? '', m.beta ?? '', m.alphaAnnualPct ?? '',
          m.var95Pct ?? '', m.cvar95Pct ?? '', m.rsi14 ?? '',
          f?.momentum ?? '', f?.trend ?? '', f?.resilience ?? '',
          f?.quality ?? '', f?.relativeStrength ?? '', f?.composite ?? '',
        ];
      })
    );
  };

  return (
    <div className={styles.terminal}>
      {/* Top Research Basket Control Strip */}
      <div className={styles.controlStrip}>
        <div className={styles.presetRow}>
          {Object.entries(PRESETS).map(([label, list]) => {
            const active = list.join(',') === symbols.join(',');
            return (
              <button
                key={label}
                type="button"
                onClick={() => setSymbols(list)}
                className={`${styles.presetBtn} ${active ? styles.presetActive : ''}`}
              >
                {label}
              </button>
            );
          })}

          <form onSubmit={addSymbol} className={styles.addForm}>
            <input
              type="text"
              value={inputSym}
              onChange={(e) => setInputSym(e.target.value)}
              placeholder="+ Symbol (max 20)"
              className={styles.addInput}
              aria-label="Add NSE or BSE symbol"
            />
            <button type="submit" className={styles.addBtn} aria-label="Add stock">
              <Plus size={14} />
            </button>
          </form>
        </div>

        <div className={styles.rightControls}>
          <div className={styles.rangeGroup} role="tablist" aria-label="Research timeframe">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                role="tab"
                aria-selected={range === r.key}
                onClick={() => setRange(r.key)}
                className={`${styles.rangeBtn} ${range === r.key ? styles.rangeActive : ''}`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {data && (
            <Button variant="secondary" size="sm" leftIcon={<Download size={13} />} onClick={exportMatrixCsv}>
              CSV
            </Button>
          )}
        </div>
      </div>

      {/* Active Basket Chips */}
      <div className={styles.chipsRow}>
        {symbols.map((sym, i) => (
          <span key={sym} className={styles.symChip}>
            <span
              className={styles.symDot}
              style={{ background: LINE_COLORS[i % LINE_COLORS.length] }}
              aria-hidden="true"
            />
            <span>{sym}</span>
            {symbols.length > 1 && (
              <button
                type="button"
                className={styles.symRemove}
                aria-label={`Remove ${sym}`}
                onClick={() => removeSymbol(sym)}
              >
                <X size={11} />
              </button>
            )}
          </span>
        ))}
        <span className={styles.basketCount}>{symbols.length}/20</span>
      </div>

      {/* Unified Horizontal Summary Strip */}
      <div className={styles.kpiStrip}>
        <div className={styles.kpiCell}>
          <span className={styles.kpiLabel}>Tracked</span>
          <span className={styles.kpiVal}>{data ? data.analyzedCount : symbols.length}</span>
        </div>
        <div className={styles.kpiCell}>
          <span className={styles.kpiLabel}>Avg Score</span>
          <span className={styles.kpiVal}>
            {summary?.avgScore != null ? summary.avgScore.toFixed(1) : '—'}
          </span>
        </div>
        <div className={styles.kpiCell}>
          <span className={styles.kpiLabel}>Market Regime</span>
          <span className={`${styles.kpiVal} ${styles.kpiValSm}`}>
            {data ? data.regime.displayName : '—'}
          </span>
        </div>
        <div className={styles.kpiCell}>
          <span className={styles.kpiLabel}>Avg Volatility</span>
          <span className={styles.kpiVal}>
            {summary?.avgVol != null ? `${summary.avgVol.toFixed(1)}%` : '—'}
          </span>
        </div>
        <div className={styles.kpiCell}>
          <span className={styles.kpiLabel}>High-Corr Pairs</span>
          <span className={`${styles.kpiVal} ${(data?.correlation.highRiskPairs.length ?? 0) > 0 ? styles.negText : ''}`}>
            {data ? data.correlation.highRiskPairs.length : '—'}
          </span>
        </div>
      </div>

      {/* Sticky Terminal Section Tabs */}
      <div className={styles.tabsBar} role="tablist" aria-label="Intelligence terminal views">
        {[
          { id: 'overview' as TerminalTab, label: 'Overview & Chart', icon: BarChart3 },
          { id: 'quant' as TerminalTab, label: 'Quant & Risk', icon: Activity },
          { id: 'correlation' as TerminalTab, label: 'Correlation', icon: GitBranch },
          { id: 'portfolio' as TerminalTab, label: 'Portfolio & Sim', icon: ShieldAlert },
          { id: 'dna' as TerminalTab, label: 'Stock DNA', icon: RadarIcon },
          { id: 'methodology' as TerminalTab, label: 'Methodology', icon: Info },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`${styles.tabBtn} ${active ? styles.tabActive : ''}`}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      {query.isError ? (
        <ErrorState
          message={(query.error as Error).message}
          onRetry={() => void query.refetch()}
        />
      ) : query.isLoading || !data ? (
        <div className={styles.loadingStack}>
          <Skeleton height={280} />
          <Skeleton height={200} />
        </div>
      ) : data.analyzedCount === 0 ? (
        <EmptyState
          title="No historical data returned"
          description="Try adding valid NSE/BSE ticker symbols such as RELIANCE, TCS, or KITEX."
        />
      ) : (
        <>
          {data.unavailableSymbols.length > 0 && (
            <div className={styles.noticeRow}>
              <AlertTriangle size={14} aria-hidden="true" />
              <span>No sufficient history for: {data.unavailableSymbols.join(', ')}</span>
            </div>
          )}

          {/* TAB 1: Overview & Multi-Stock Chart + Factor Matrix */}
          {tab === 'overview' && (
            <div className={styles.stack}>
              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>Normalized Return Comparison (%)</h2>
                  <span className={styles.panelMeta}>vs {data.benchmark} (dashed)</span>
                </div>
                <div className={styles.chartBox}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.normalizedSeries} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }} minTickGap={34} />
                      <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10.5, fill: 'var(--color-text-muted)' }} width={52} />
                      <ReferenceLine y={0} stroke="var(--color-border-strong)" />
                      <Tooltip
                        formatter={(val: number, name: string) => [`${val >= 0 ? '+' : ''}${val.toFixed(2)}%`, name]}
                        contentStyle={{
                          background: 'var(--color-tooltip-bg)',
                          color: 'var(--color-tooltip-text)',
                          border: '1px solid var(--color-tooltip-border)',
                          borderRadius: 6,
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11.5 }} />
                      {data.metrics.slice(0, 8).map((m, i) => (
                        <Line
                          key={m.symbol}
                          type="monotone"
                          dataKey={m.symbol}
                          stroke={LINE_COLORS[i % LINE_COLORS.length]}
                          strokeWidth={1.9}
                          dot={false}
                          connectNulls
                          isAnimationActive={false}
                        />
                      ))}
                      <Line
                        type="monotone"
                        dataKey="BENCHMARK"
                        name={data.benchmark}
                        stroke="var(--color-text-muted)"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        dot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>Quantitative Intelligence Matrix</h2>
                  <span className={styles.panelMeta}>Cross-sectional percentile scores (0–100)</span>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Stock</th>
                        <th className={styles.num}>Price</th>
                        <th className={styles.num}>Return</th>
                        <th className={styles.num}>Momentum</th>
                        <th className={styles.num}>Trend</th>
                        <th className={styles.num}>Resilience</th>
                        <th className={styles.num}>Quality</th>
                        <th className={styles.num}>Rel. Str.</th>
                        <th className={styles.num}>Composite</th>
                        <th className={styles.num}>Coverage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.factors
                        .slice()
                        .sort((a, b) => (b.composite ?? -1) - (a.composite ?? -1))
                        .map((f) => {
                          const m = data.metrics.find((x) => x.symbol === f.symbol);
                          const isUp = (m?.totalReturnPct ?? 0) >= 0;
                          return (
                            <tr
                              key={f.symbol}
                              className={styles.clickRow}
                              onClick={() => {
                                setSelectedDnaSym(f.symbol);
                                setTab('dna');
                              }}
                            >
                              <td>
                                <div className={styles.stockCell}>
                                  <strong>{f.symbol}</strong>
                                  <span className={styles.subText}>{m?.sourceProvider === 'upstox' ? 'Upstox Live' : 'Delayed'}</span>
                                </div>
                              </td>
                              <td className={styles.num}>₹{m?.latestPrice.toLocaleString('en-IN') ?? '—'}</td>
                              <td className={`${styles.num} ${isUp ? styles.posText : styles.negText}`}>
                                {fmtSigned(m?.totalReturnPct)}
                              </td>
                              <td className={styles.num}><span className={`${styles.scorePill} ${scoreToneClass(f.momentum)}`}>{f.momentum ?? '—'}</span></td>
                              <td className={styles.num}><span className={`${styles.scorePill} ${scoreToneClass(f.trend)}`}>{f.trend ?? '—'}</span></td>
                              <td className={styles.num}><span className={`${styles.scorePill} ${scoreToneClass(f.resilience)}`}>{f.resilience ?? '—'}</span></td>
                              <td className={styles.num}><span className={`${styles.scorePill} ${scoreToneClass(f.quality)}`}>{f.quality ?? '—'}</span></td>
                              <td className={styles.num}><span className={`${styles.scorePill} ${scoreToneClass(f.relativeStrength)}`}>{f.relativeStrength ?? '—'}</span></td>
                              <td className={styles.num}><strong>{f.composite !== null ? f.composite.toFixed(1) : '—'}</strong></td>
                              <td className={styles.num}>{f.dataCoveragePct}%</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: Full Quant & Risk Metrics */}
          {tab === 'quant' && (
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>Quantitative Risk &amp; Return Telemetry</h2>
                <span className={styles.panelMeta}>252 trading days · Rf {data.methodology.riskFreeRatePct}%</span>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Stock</th>
                      <th className={styles.num}>Total Ret</th>
                      <th className={styles.num}>CAGR</th>
                      <th className={styles.num}>Vol (Ann)</th>
                      <th className={styles.num}>Sharpe</th>
                      <th className={styles.num}>Sortino</th>
                      <th className={styles.num}>Calmar</th>
                      <th className={styles.num}>Max DD</th>
                      <th className={styles.num}>Beta</th>
                      <th className={styles.num}>Alpha</th>
                      <th className={styles.num}>VaR 95%</th>
                      <th className={styles.num}>CVaR 95%</th>
                      <th className={styles.num}>Info Ratio</th>
                      <th className={styles.num}>Win %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.metrics.map((m) => (
                      <tr key={m.symbol}>
                        <td><strong>{m.symbol}</strong></td>
                        <td className={`${styles.num} ${(m.totalReturnPct ?? 0) >= 0 ? styles.posText : styles.negText}`}>{fmtSigned(m.totalReturnPct)}</td>
                        <td className={styles.num}>{fmtSigned(m.cagrPct)}</td>
                        <td className={styles.num}>{fmtVal(m.volatilityPct, '%')}</td>
                        <td className={styles.num}>{fmtVal(m.sharpeRatio)}</td>
                        <td className={styles.num}>{fmtVal(m.sortinoRatio)}</td>
                        <td className={styles.num}>{fmtVal(m.calmarRatio)}</td>
                        <td className={`${styles.num} ${styles.negText}`}>{fmtVal(m.maxDrawdownPct, '%')}</td>
                        <td className={styles.num}>{fmtVal(m.beta)}</td>
                        <td className={`${styles.num} ${(m.alphaAnnualPct ?? 0) >= 0 ? styles.posText : styles.negText}`}>{fmtSigned(m.alphaAnnualPct)}</td>
                        <td className={`${styles.num} ${styles.negText}`}>{fmtVal(m.var95Pct, '%')}</td>
                        <td className={`${styles.num} ${styles.negText}`}>{fmtVal(m.cvar95Pct, '%')}</td>
                        <td className={styles.num}>{fmtVal(m.informationRatio)}</td>
                        <td className={styles.num}>{fmtVal(m.winRatePct, '%', 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 3: Correlation Matrix & Hidden Exposure */}
          {tab === 'correlation' && (
            <div className={styles.stack}>
              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>Pearson Correlation Heatmap</h2>
                  <span className={styles.panelMeta}>Daily return alignment</span>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.corrTable}>
                    <thead>
                      <tr>
                        <th />
                        {data.correlation.symbols.map((s) => (
                          <th key={s}>{s}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.correlation.symbols.map((rowSym, i) => (
                        <tr key={rowSym}>
                          <th>{rowSym}</th>
                          {data.correlation.matrix[i].map((val, j) => (
                            <td key={`${rowSym}-${j}`} style={{ background: corrCellBg(val) }}>
                              {val !== null ? val.toFixed(2) : '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>Hidden Exposure Alerts (|r| ≥ 0.70)</h2>
                  <span className={styles.panelMeta}>Overlapping risk pairs</span>
                </div>
                {data.correlation.highRiskPairs.length === 0 ? (
                  <p className={styles.mutedNote}>No highly correlated pairs detected in the current window.</p>
                ) : (
                  <div className={styles.pairsGrid}>
                    {data.correlation.highRiskPairs.map((pair) => (
                      <div key={`${pair.a}-${pair.b}`} className={styles.pairItem}>
                        <strong>{pair.a} ↔ {pair.b}</strong>
                        <span className={pair.correlation >= 0 ? styles.negText : styles.posText}>
                          r = {pair.correlation.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: Portfolio Lab, Monte Carlo Bootstrap & Stress Tests */}
          {tab === 'portfolio' && (
            <div className={styles.stack}>
              <section className={styles.panel}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>Portfolio Allocation Comparison</h2>
                  <span className={styles.panelMeta}>Equal Weight vs Risk Parity</span>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Strategy</th>
                        <th className={styles.num}>Exp. Annual Ret</th>
                        <th className={styles.num}>Ann. Volatility</th>
                        <th className={styles.num}>Sharpe</th>
                        <th className={styles.num}>Max DD</th>
                        <th className={styles.num}>Div. Ratio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.portfolioLab.portfolios.map((p) => (
                        <tr key={p.method}>
                          <td><strong>{p.label}</strong></td>
                          <td className={`${styles.num} ${(p.expectedAnnualReturnPct ?? 0) >= 0 ? styles.posText : styles.negText}`}>
                            {fmtSigned(p.expectedAnnualReturnPct)}
                          </td>
                          <td className={styles.num}>{fmtVal(p.annualizedVolatilityPct, '%')}</td>
                          <td className={styles.num}>{fmtVal(p.sharpeRatio)}</td>
                          <td className={`${styles.num} ${styles.negText}`}>{fmtVal(p.maxDrawdownPct, '%')}</td>
                          <td className={styles.num}>{fmtVal(p.diversificationRatio)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className={styles.twoCol}>
                <section className={styles.panel}>
                  <div className={styles.panelHead}>
                    <h2 className={styles.panelTitle}>Monte Carlo 6M Bootstrap</h2>
                    <span className={styles.panelMeta}>
                      {data.portfolioLab.monteCarlo6m
                        ? `${data.portfolioLab.monteCarlo6m.simulations} paths · Loss Prob ${data.portfolioLab.monteCarlo6m.lossProbabilityPct}%`
                        : 'Insufficient history'}
                    </span>
                  </div>
                  {data.portfolioLab.monteCarlo6m ? (
                    <>
                      <div className={styles.simChart}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={[
                              { label: 'P10', val: data.portfolioLab.monteCarlo6m.p10Pct },
                              { label: 'P25', val: data.portfolioLab.monteCarlo6m.p25Pct },
                              { label: 'P50', val: data.portfolioLab.monteCarlo6m.p50Pct },
                              { label: 'P75', val: data.portfolioLab.monteCarlo6m.p75Pct },
                              { label: 'P90', val: data.portfolioLab.monteCarlo6m.p90Pct },
                            ]}
                            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                          >
                            <CartesianGrid strokeDasharray="2 3" stroke="var(--color-chart-grid)" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                            <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} width={48} />
                            <ReferenceLine y={0} stroke="var(--color-border-strong)" />
                            <Tooltip
                              formatter={(v: number) => [`${v >= 0 ? '+' : ''}${v.toFixed(1)}%`, 'Outcome']}
                              contentStyle={{
                                background: 'var(--color-tooltip-bg)',
                                color: 'var(--color-tooltip-text)',
                                border: '1px solid var(--color-tooltip-border)',
                                borderRadius: 6,
                                fontSize: 12,
                              }}
                            />
                            <Bar dataKey="val" radius={[4, 4, 0, 0]} maxBarSize={44}>
                              {[
                                data.portfolioLab.monteCarlo6m.p10Pct,
                                data.portfolioLab.monteCarlo6m.p25Pct,
                                data.portfolioLab.monteCarlo6m.p50Pct,
                                data.portfolioLab.monteCarlo6m.p75Pct,
                                data.portfolioLab.monteCarlo6m.p90Pct,
                              ].map((v, i) => (
                                <Cell key={i} fill={v >= 0 ? 'var(--color-positive)' : 'var(--color-negative)'} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <p className={styles.mutedNote}>{data.portfolioLab.monteCarlo6m.disclaimer}</p>
                    </>
                  ) : (
                    <p className={styles.mutedNote}>Select a longer timeframe (6M / 1Y+) to run bootstrap simulation.</p>
                  )}
                </section>

                <section className={styles.panel}>
                  <div className={styles.panelHead}>
                    <h2 className={styles.panelTitle}>Hypothetical Stress Scenarios</h2>
                    <span className={styles.panelMeta}>Beta-estimated impact</span>
                  </div>
                  <div className={styles.stressList}>
                    {data.portfolioLab.stressTests.map((st) => {
                      const pos = st.portfolioImpactPct >= 0;
                      return (
                        <div key={st.scenario} className={styles.stressRow}>
                          <div className={styles.stressLeft}>
                            {pos ? <TrendingUp size={15} color="var(--color-positive)" /> : <TrendingDown size={15} color="var(--color-negative)" />}
                            <span>{st.scenario}</span>
                          </div>
                          <strong className={pos ? styles.posText : styles.negText}>
                            {fmtSigned(st.portfolioImpactPct, '%', 1)}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 5: Stock DNA Multidimensional Profile */}
          {tab === 'dna' && dnaStock && (
            <div className={styles.stack}>
              <div className={styles.dnaPicker}>
                {data.metrics.map((m) => (
                  <button
                    key={m.symbol}
                    type="button"
                    onClick={() => setSelectedDnaSym(m.symbol)}
                    className={`${styles.presetBtn} ${dnaStock.metrics.symbol === m.symbol ? styles.presetActive : ''}`}
                  >
                    {m.symbol}
                  </button>
                ))}
              </div>

              <div className={styles.twoCol}>
                <section className={styles.panel}>
                  <div className={styles.panelHead}>
                    <h2 className={styles.panelTitle}>Stock DNA — {dnaStock.metrics.symbol}</h2>
                    <span className={styles.panelMeta}>
                      Composite {dnaStock.factors?.composite !== null ? dnaStock.factors?.composite?.toFixed(1) : '—'} / 100
                    </span>
                  </div>
                  <div className={styles.radarBox}>
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart
                        data={[
                          { axis: 'Momentum', val: dnaStock.factors?.momentum ?? 0 },
                          { axis: 'Trend', val: dnaStock.factors?.trend ?? 0 },
                          { axis: 'Resilience', val: dnaStock.factors?.resilience ?? 0 },
                          { axis: 'Quality', val: dnaStock.factors?.quality ?? 0 },
                          { axis: 'Rel. Str.', val: dnaStock.factors?.relativeStrength ?? 0 },
                        ]}
                      >
                        <PolarGrid stroke="var(--color-chart-grid)" />
                        <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11.5, fill: 'var(--color-text-secondary)' }} />
                        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                        <Radar
                          dataKey="val"
                          stroke="var(--color-positive)"
                          fill="var(--color-positive)"
                          fillOpacity={0.26}
                          strokeWidth={2}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className={styles.panel}>
                  <div className={styles.panelHead}>
                    <h2 className={styles.panelTitle}>Technical Signals</h2>
                    <span className={styles.panelMeta}>
                      {dnaStock.metrics.trendState.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {dnaStock.metrics.conflictingSignals && (
                    <div className={styles.noticeRow}>
                      <AlertTriangle size={13} aria-hidden="true" />
                      <span>Mixed / conflicting signals detected — review carefully.</span>
                    </div>
                  )}
                  <div className={styles.sigList}>
                    {dnaStock.metrics.technicalSignals.map((sig) => (
                      <div key={sig.label} className={styles.sigRow}>
                        <span>{sig.label}</span>
                        <span className={styles.mutedText}>{sig.value}</span>
                        <span
                          className={`${styles.sigBadge} ${
                            sig.signal === 'BULLISH'
                              ? styles.scoreHigh
                              : sig.signal === 'BEARISH'
                                ? styles.scoreLow
                                : styles.scoreMid
                          }`}
                        >
                          {sig.signal}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 6: Methodology & Disclosures */}
          {tab === 'methodology' && (
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>Methodology &amp; Data Integrity</h2>
                <span className={styles.panelMeta}>Deterministic quantitative research</span>
              </div>
              <div className={styles.methodGrid}>
                <div>
                  <h3>Return &amp; Risk Conventions</h3>
                  <ul>
                    <li>Annualization: <strong>252 trading days / year</strong></li>
                    <li>Risk-free rate (Rf): <strong>{data.methodology.riskFreeRatePct}% p.a.</strong> (India 10Y G-Sec / T-Bill proxy)</li>
                    <li>Sharpe = (Annualized Return − Rf) / Annualized Volatility</li>
                    <li>Sortino uses downside deviation below MAR = 0</li>
                    <li>VaR / CVaR computed historically at the 5th percentile (95% confidence)</li>
                    <li>Beta &amp; Jensen&apos;s Alpha aligned strictly on matching trading dates vs {data.benchmark}</li>
                  </ul>
                </div>
                <div>
                  <h3>Honesty &amp; Limitations</h3>
                  <ul>
                    <li>Missing or insufficient history always displays <strong>—</strong> (`null`), never fabricated zeros.</li>
                    <li>Cross-sectional factor scores rank stocks relative to the selected basket, not buy/sell signals.</li>
                    <li>Monte Carlo simulations resample historical returns deterministically (1,000 paths, seed 42).</li>
                    <li>{data.methodology.disclaimer}</li>
                  </ul>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
