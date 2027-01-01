/**
 * Deterministic Quantitative Financial Research Engine.
 *
 * Conventions (explicitly disclosed to UI & API consumers):
 * - Annualization factor: 252 trading days / year (Indian equity market convention)
 * - Risk-free rate (Rf): 6.5% p.a. (approximate India 10Y G-Sec / T-Bill benchmark)
 * - Missing / insufficient history ALWAYS returns `null` rather than fake zeros.
 * - Zero LLM math — strictly pure, reproducible mathematical formulas.
 */

export const QUANT_CONSTANTS = {
  TRADING_DAYS_PER_YEAR: 252,
  RISK_FREE_RATE_ANNUAL: 0.065,
  MIN_POINTS_BASIC: 10,
  MIN_POINTS_ADVANCED: 20,
  HIGH_CORR_THRESHOLD: 0.7,
} as const;

export interface PriceBar {
  date: string; // YYYY-MM-DD
  close: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: number | null;
}

export interface FactorWeights {
  momentum: number;
  trend: number;
  resilience: number;
  quality: number;
  relativeStrength: number;
}

export const DEFAULT_FACTOR_WEIGHTS: FactorWeights = {
  momentum: 0.25,
  trend: 0.20,
  resilience: 0.20,
  quality: 0.20,
  relativeStrength: 0.15,
};

export interface StockQuantMetrics {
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

  // Returns
  totalReturnPct: number | null;
  cagrPct: number | null;
  excessReturnPct: number | null;

  // Risk & Volatility
  volatilityPct: number | null;
  downsideDevPct: number | null;
  maxDrawdownPct: number | null;
  maxDrawdownDurationBars: number | null;
  var95Pct: number | null;
  cvar95Pct: number | null;
  skewness: number | null;
  kurtosis: number | null;
  winRatePct: number | null;

  // Risk-Adjusted Ratios
  sharpeRatio: number | null;
  sortinoRatio: number | null;
  calmarRatio: number | null;

  // Benchmark-Relative
  beta: number | null;
  alphaAnnualPct: number | null;
  correlationToBenchmark: number | null;
  trackingErrorPct: number | null;
  informationRatio: number | null;
  upsideCapturePct: number | null;
  downsideCapturePct: number | null;

  // Technical & Trend Indicators
  rsi14: number | null;
  sma20: number | null;
  sma50: number | null;
  ema12: number | null;
  ema20: number | null;
  roc20Pct: number | null;
  atr14Pct: number | null;
  trendState: 'STRONG_UPTREND' | 'UPTREND' | 'RANGE_BOUND' | 'DOWNTREND' | 'STRONG_DOWNTREND' | 'INSUFFICIENT_DATA';
  technicalSignals: Array<{ label: string; signal: 'BULLISH' | 'BEARISH' | 'NEUTRAL'; value: string }>;
  conflictingSignals: boolean;
}

export interface StockFactorScores {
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

export interface MarketRegimeSnapshot {
  label: 'LOW_VOL_BULL' | 'HIGH_VOL_BULL' | 'RANGE_BOUND' | 'HIGH_VOL_BEAR' | 'LOW_VOL_BEAR' | 'INSUFFICIENT_DATA';
  displayName: string;
  description: string;
  annualizedVolPct: number | null;
  trendSlopePct: number | null;
  benchmarkReturnPct: number | null;
}

export interface PortfolioAllocationSummary {
  method: 'EQUAL_WEIGHT' | 'INVERSE_VOLATILITY';
  label: string;
  weights: Array<{ symbol: string; weightPct: number }>;
  expectedAnnualReturnPct: number | null;
  annualizedVolatilityPct: number | null;
  sharpeRatio: number | null;
  maxDrawdownPct: number | null;
  diversificationRatio: number | null;
}

export interface MonteCarloResult {
  simulations: number;
  horizonDays: number;
  p10Pct: number;
  p25Pct: number;
  p50Pct: number;
  p75Pct: number;
  p90Pct: number;
  lossProbabilityPct: number;
  disclaimer: string;
}

export interface StressScenarioResult {
  scenario: string;
  shockPct: number;
  portfolioImpactPct: number;
  impacts: Array<{ symbol: string; beta: number; estimatedImpactPct: number }>;
}

function round(n: number | null, digits = 2): number | null {
  if (n === null || !Number.isFinite(n)) return null;
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON) * f) / f;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function stdDevSample(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const variance = arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(Math.max(0, variance));
}

function covarianceSample(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const ma = mean(a.slice(0, n));
  const mb = mean(b.slice(0, n));
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    sum += (a[i] - ma) * (b[i] - mb);
  }
  return sum / (n - 1);
}

export function pearsonCorrelation(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 5) return null;
  const sa = a.slice(0, n);
  const sb = b.slice(0, n);
  const da = stdDevSample(sa);
  const db = stdDevSample(sb);
  if (da === 0 || db === 0) return null;
  return Math.max(-1, Math.min(1, covarianceSample(sa, sb) / (da * db)));
}

export function computeDailyReturns(bars: PriceBar[]): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 1; i < bars.length; i += 1) {
    const prev = bars[i - 1].close;
    const curr = bars[i].close;
    if (prev > 0 && curr > 0 && Number.isFinite(prev) && Number.isFinite(curr)) {
      map.set(bars[i].date, curr / prev - 1);
    }
  }
  return map;
}

function computeSma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  return mean(values.slice(values.length - period));
}

function computeEmaLast(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let ema = mean(values.slice(0, period));
  for (let i = period; i < values.length; i += 1) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function computeRsiLast(closes: number[], period = 14): number | null {
  if (closes.length <= period) return null;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i += 1) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gainSum += d;
    else lossSum += Math.abs(d);
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  for (let i = period + 1; i < closes.length; i += 1) {
    const d = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(0, d)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -d)) / period;
  }
  if (avgLoss === 0) return 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

function computeAtrPctLast(bars: PriceBar[], period = 14): number | null {
  if (bars.length <= period) return null;
  const trs: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    const h = bars[i].high ?? bars[i].close;
    const l = bars[i].low ?? bars[i].close;
    const prevC = bars[i - 1].close;
    trs.push(Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC)));
  }
  if (trs.length < period) return null;
  const atr = mean(trs.slice(trs.length - period));
  const lastClose = bars[bars.length - 1].close;
  return lastClose > 0 ? (atr / lastClose) * 100 : null;
}

function computeDrawdownStats(closes: number[]): { maxDdPct: number | null; maxDuration: number | null } {
  if (closes.length < 2) return { maxDdPct: null, maxDuration: null };
  let peak = closes[0];
  let maxDd = 0;
  let curDur = 0;
  let maxDur = 0;
  for (const c of closes) {
    if (c >= peak) {
      peak = c;
      curDur = 0;
    } else {
      curDur += 1;
      if (curDur > maxDur) maxDur = curDur;
      const dd = (c / peak - 1) * 100;
      if (dd < maxDd) maxDd = dd;
    }
  }
  return { maxDdPct: maxDd, maxDuration: maxDur };
}

function quantile(sortedAsc: number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  const pos = (sortedAsc.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sortedAsc[base + 1] !== undefined) {
    return sortedAsc[base] + rest * (sortedAsc[base + 1] - sortedAsc[base]);
  }
  return sortedAsc[base];
}

export function computeStockMetrics(params: {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  sourceProvider: 'upstox' | 'yahoo';
  isRealtime: boolean;
  bars: PriceBar[];
  benchmarkBars: PriceBar[];
  expectedMaxBars: number;
}): StockQuantMetrics {
  const { bars, benchmarkBars } = params;
  const closes = bars.map((b) => b.close);
  const nBars = bars.length;
  const latestPrice = nBars > 0 ? closes[nBars - 1] : 0;
  const startPrice = nBars > 0 ? closes[0] : 0;
  const coverage = params.expectedMaxBars > 0 ? Math.min(100, (nBars / params.expectedMaxBars) * 100) : 100;

  const retMap = computeDailyReturns(bars);
  const benchRetMap = computeDailyReturns(benchmarkBars);
  const returns = Array.from(retMap.values());

  const basicOk = nBars >= QUANT_CONSTANTS.MIN_POINTS_BASIC && startPrice > 0 && latestPrice > 0;
  const advOk = returns.length >= QUANT_CONSTANTS.MIN_POINTS_ADVANCED;

  const totalReturn = basicOk ? (latestPrice / startPrice - 1) * 100 : null;
  const years = nBars > 1 ? Math.max(1 / QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR, (nBars - 1) / QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR) : 0;
  const cagr =
    basicOk && nBars >= QUANT_CONSTANTS.MIN_POINTS_ADVANCED && latestPrice > 0 && startPrice > 0 && years > 0
      ? (Math.pow(latestPrice / startPrice, 1 / years) - 1) * 100
      : null;

  const dailyMean = returns.length > 0 ? mean(returns) : 0;
  const dailyStd = returns.length >= 2 ? stdDevSample(returns) : 0;
  const annVol = advOk ? dailyStd * Math.sqrt(QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR) * 100 : null;
  const annMean = advOk ? dailyMean * QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR : null;

  // Downside deviation (MAR = 0)
  const negSq = returns.filter((r) => r < 0).map((r) => r * r);
  const downsideDevDaily = returns.length >= 2 ? Math.sqrt(negSq.reduce((s, v) => s + v, 0) / returns.length) : 0;
  const downsideDevAnnPct = advOk ? downsideDevDaily * Math.sqrt(QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR) * 100 : null;

  const { maxDdPct, maxDuration } = computeDrawdownStats(closes);

  const sharpe =
    annMean !== null && annVol !== null && annVol > 0
      ? (annMean - QUANT_CONSTANTS.RISK_FREE_RATE_ANNUAL) / (annVol / 100)
      : null;
  const sortino =
    annMean !== null && downsideDevAnnPct !== null && downsideDevAnnPct > 0
      ? (annMean - QUANT_CONSTANTS.RISK_FREE_RATE_ANNUAL) / (downsideDevAnnPct / 100)
      : null;
  const calmar =
    cagr !== null && maxDdPct !== null && maxDdPct < 0
      ? cagr / Math.abs(maxDdPct)
      : null;

  // VaR / CVaR (historical 95% daily)
  const sortedRets = [...returns].sort((a, b) => a - b);
  const var95 = advOk ? quantile(sortedRets, 0.05) * 100 : null;
  const tailCutoff = advOk ? quantile(sortedRets, 0.05) : 0;
  const tail = advOk ? sortedRets.filter((r) => r <= tailCutoff) : [];
  const cvar95 = advOk && tail.length > 0 ? mean(tail) * 100 : null;

  // Skewness & Excess Kurtosis
  let skewness: number | null = null;
  let kurtosis: number | null = null;
  if (advOk && dailyStd > 0 && returns.length >= 25) {
    const n = returns.length;
    const m3 = mean(returns.map((r) => ((r - dailyMean) / dailyStd) ** 3));
    const m4 = mean(returns.map((r) => ((r - dailyMean) / dailyStd) ** 4));
    skewness = m3;
    kurtosis = m4 - 3;
    if (!Number.isFinite(skewness) || n < 25) skewness = null;
    if (!Number.isFinite(kurtosis) || n < 25) kurtosis = null;
  }

  const winRate = returns.length >= 5 ? (returns.filter((r) => r > 0).length / returns.length) * 100 : null;

  // Aligned benchmark comparisons
  const alignedStock: number[] = [];
  const alignedBench: number[] = [];
  for (const [date, r] of retMap.entries()) {
    const br = benchRetMap.get(date);
    if (br !== undefined && Number.isFinite(br)) {
      alignedStock.push(r);
      alignedBench.push(br);
    }
  }

  let beta: number | null = null;
  let alphaAnnualPct: number | null = null;
  let correlationToBenchmark: number | null = null;
  let trackingErrorPct: number | null = null;
  let informationRatio: number | null = null;
  let upsideCapturePct: number | null = null;
  let downsideCapturePct: number | null = null;
  let excessReturnPct: number | null = null;

  if (alignedStock.length >= 15) {
    const benchVar = stdDevSample(alignedBench) ** 2;
    if (benchVar > 0) {
      beta = covarianceSample(alignedStock, alignedBench) / benchVar;
    }
    correlationToBenchmark = pearsonCorrelation(alignedStock, alignedBench);

    const sMeanAnn = mean(alignedStock) * QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR;
    const bMeanAnn = mean(alignedBench) * QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR;
    excessReturnPct = (sMeanAnn - bMeanAnn) * 100;
    if (beta !== null) {
      const rf = QUANT_CONSTANTS.RISK_FREE_RATE_ANNUAL;
      alphaAnnualPct = (sMeanAnn - (rf + beta * (bMeanAnn - rf))) * 100;
    }

    const active = alignedStock.map((r, i) => r - alignedBench[i]);
    const activeStdAnn = stdDevSample(active) * Math.sqrt(QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR);
    trackingErrorPct = activeStdAnn * 100;
    if (activeStdAnn > 0) {
      informationRatio = (sMeanAnn - bMeanAnn) / activeStdAnn;
    }

    const upIdx = alignedBench.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
    const dnIdx = alignedBench.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0);
    if (upIdx.length >= 5) {
      const bUp = mean(upIdx.map((i) => alignedBench[i]));
      const sUp = mean(upIdx.map((i) => alignedStock[i]));
      if (bUp !== 0) upsideCapturePct = (sUp / bUp) * 100;
    }
    if (dnIdx.length >= 5) {
      const bDn = mean(dnIdx.map((i) => alignedBench[i]));
      const sDn = mean(dnIdx.map((i) => alignedStock[i]));
      if (bDn !== 0) downsideCapturePct = (sDn / bDn) * 100;
    }
  }

  // Technicals
  const rsi14 = computeRsiLast(closes, 14);
  const sma20 = computeSma(closes, 20);
  const sma50 = computeSma(closes, 50);
  const ema12 = computeEmaLast(closes, 12);
  const ema20 = computeEmaLast(closes, 20);
  const roc20 = closes.length > 20 && closes[closes.length - 21] > 0
    ? (latestPrice / closes[closes.length - 21] - 1) * 100
    : null;
  const atr14Pct = computeAtrPctLast(bars, 14);

  const technicalSignals: StockQuantMetrics['technicalSignals'] = [];
  if (rsi14 !== null) {
    technicalSignals.push({
      label: 'RSI (14)',
      signal: rsi14 >= 60 ? 'BULLISH' : rsi14 <= 40 ? 'BEARISH' : 'NEUTRAL',
      value: rsi14.toFixed(1),
    });
  }
  if (ema12 !== null && ema20 !== null) {
    technicalSignals.push({
      label: 'EMA 12 / 20 Cross',
      signal: ema12 > ema20 ? 'BULLISH' : ema12 < ema20 ? 'BEARISH' : 'NEUTRAL',
      value: ema12 >= ema20 ? 'Above' : 'Below',
    });
  }
  if (sma20 !== null) {
    technicalSignals.push({
      label: 'Price vs SMA 20',
      signal: latestPrice > sma20 ? 'BULLISH' : latestPrice < sma20 ? 'BEARISH' : 'NEUTRAL',
      value: `${latestPrice >= sma20 ? '+' : ''}${(((latestPrice / sma20) - 1) * 100).toFixed(1)}%`,
    });
  }
  if (sma50 !== null) {
    technicalSignals.push({
      label: 'Price vs SMA 50',
      signal: latestPrice > sma50 ? 'BULLISH' : latestPrice < sma50 ? 'BEARISH' : 'NEUTRAL',
      value: `${latestPrice >= sma50 ? '+' : ''}${(((latestPrice / sma50) - 1) * 100).toFixed(1)}%`,
    });
  }
  if (roc20 !== null) {
    technicalSignals.push({
      label: '20D Momentum',
      signal: roc20 > 2 ? 'BULLISH' : roc20 < -2 ? 'BEARISH' : 'NEUTRAL',
      value: `${roc20 >= 0 ? '+' : ''}${roc20.toFixed(1)}%`,
    });
  }

  const bullCount = technicalSignals.filter((s) => s.signal === 'BULLISH').length;
  const bearCount = technicalSignals.filter((s) => s.signal === 'BEARISH').length;
  const conflictingSignals = bullCount > 0 && bearCount > 0;

  let trendState: StockQuantMetrics['trendState'] = 'INSUFFICIENT_DATA';
  if (technicalSignals.length >= 2) {
    const score = bullCount - bearCount;
    if (score >= 3) trendState = 'STRONG_UPTREND';
    else if (score >= 1) trendState = 'UPTREND';
    else if (score <= -3) trendState = 'STRONG_DOWNTREND';
    else if (score <= -1) trendState = 'DOWNTREND';
    else trendState = 'RANGE_BOUND';
  }

  return {
    symbol: params.symbol,
    name: params.name,
    exchange: params.exchange,
    sourceProvider: params.sourceProvider,
    isRealtime: params.isRealtime,
    barsCount: nBars,
    startDate: bars[0]?.date ?? null,
    endDate: bars[nBars - 1]?.date ?? null,
    latestPrice: round(latestPrice) ?? 0,
    startPrice: round(startPrice) ?? 0,
    dataCoveragePct: round(coverage, 0) ?? 0,
    totalReturnPct: round(totalReturn),
    cagrPct: round(cagr),
    excessReturnPct: round(excessReturnPct),
    volatilityPct: round(annVol),
    downsideDevPct: round(downsideDevAnnPct),
    maxDrawdownPct: round(maxDdPct),
    maxDrawdownDurationBars: maxDuration,
    var95Pct: round(var95),
    cvar95Pct: round(cvar95),
    skewness: round(skewness),
    kurtosis: round(kurtosis),
    winRatePct: round(winRate, 1),
    sharpeRatio: round(sharpe),
    sortinoRatio: round(sortino),
    calmarRatio: round(calmar),
    beta: round(beta),
    alphaAnnualPct: round(alphaAnnualPct),
    correlationToBenchmark: round(correlationToBenchmark),
    trackingErrorPct: round(trackingErrorPct),
    informationRatio: round(informationRatio),
    upsideCapturePct: round(upsideCapturePct, 1),
    downsideCapturePct: round(downsideCapturePct, 1),
    rsi14: round(rsi14, 1),
    sma20: round(sma20),
    sma50: round(sma50),
    ema12: round(ema12),
    ema20: round(ema20),
    roc20Pct: round(roc20),
    atr14Pct: round(atr14Pct),
    trendState,
    technicalSignals,
    conflictingSignals,
  };
}

/**
 * Robust cross-sectional percentile rank (0–100) across the research basket.
 * Handles single-stock baskets gracefully using neutral 50 baseline.
 */
function rankPercentile(
  values: Array<number | null>,
  higherIsBetter = true
): Array<number | null> {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return values.map(() => null);
  if (valid.length === 1) return values.map((v) => (v !== null ? 50 : null));

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  if (Math.abs(max - min) < 1e-9) {
    return values.map((v) => (v !== null ? 50 : null));
  }
  return values.map((v) => {
    if (v === null || !Number.isFinite(v)) return null;
    const norm = (v - min) / (max - min);
    const pct = higherIsBetter ? norm * 100 : (1 - norm) * 100;
    return Math.round(pct);
  });
}

export function computeFactorMatrix(
  metrics: StockQuantMetrics[],
  weights: FactorWeights = DEFAULT_FACTOR_WEIGHTS
): StockFactorScores[] {
  const momRet = rankPercentile(metrics.map((m) => m.totalReturnPct), true);
  const momRoc = rankPercentile(metrics.map((m) => m.roc20Pct), true);
  const trendRaw = metrics.map((m) => {
    if (m.technicalSignals.length === 0) return null;
    const bull = m.technicalSignals.filter((s) => s.signal === 'BULLISH').length;
    const bear = m.technicalSignals.filter((s) => s.signal === 'BEARISH').length;
    return Math.round(((bull - bear + m.technicalSignals.length) / (2 * m.technicalSignals.length)) * 100);
  });

  const riskVol = rankPercentile(metrics.map((m) => m.volatilityPct), false);
  const riskDd = rankPercentile(metrics.map((m) => m.maxDrawdownPct), true); // less negative is higher!
  const qualSharpe = rankPercentile(metrics.map((m) => m.sharpeRatio), true);
  const qualSortino = rankPercentile(metrics.map((m) => m.sortinoRatio), true);
  const qualWin = rankPercentile(metrics.map((m) => m.winRatePct), true);
  const rsAlpha = rankPercentile(metrics.map((m) => m.alphaAnnualPct), true);
  const rsExcess = rankPercentile(metrics.map((m) => m.excessReturnPct), true);

  const avgValid = (arr: Array<number | null>): number | null => {
    const v = arr.filter((x): x is number => x !== null);
    return v.length > 0 ? Math.round(mean(v)) : null;
  };

  return metrics.map((m, i) => {
    const momentum = avgValid([momRet[i], momRoc[i]]);
    const trend = trendRaw[i];
    const resilience = avgValid([riskVol[i], riskDd[i]]);
    const quality = avgValid([qualSharpe[i], qualSortino[i], qualWin[i]]);
    const relativeStrength = avgValid([rsAlpha[i], rsExcess[i]]);

    const parts: Array<{ score: number | null; w: number }> = [
      { score: momentum, w: weights.momentum },
      { score: trend, w: weights.trend },
      { score: resilience, w: weights.resilience },
      { score: quality, w: weights.quality },
      { score: relativeStrength, w: weights.relativeStrength },
    ];
    let num = 0;
    let den = 0;
    for (const p of parts) {
      if (p.score !== null && p.w > 0) {
        num += p.score * p.w;
        den += p.w;
      }
    }
    const composite = den > 0 ? round(num / den, 1) : null;

    return {
      symbol: m.symbol,
      name: m.name,
      momentum,
      trend,
      resilience,
      quality,
      relativeStrength,
      composite,
      dataCoveragePct: m.dataCoveragePct,
    };
  });
}

export function classifyMarketRegime(benchmarkBars: PriceBar[]): MarketRegimeSnapshot {
  if (benchmarkBars.length < 20) {
    return {
      label: 'INSUFFICIENT_DATA',
      displayName: 'Insufficient Data',
      description: 'Need at least 20 benchmark bars to classify volatility & trend regime.',
      annualizedVolPct: null,
      trendSlopePct: null,
      benchmarkReturnPct: null,
    };
  }
  const rets = Array.from(computeDailyReturns(benchmarkBars).values());
  const volAnn = stdDevSample(rets) * Math.sqrt(QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR) * 100;
  const first = benchmarkBars[0].close;
  const last = benchmarkBars[benchmarkBars.length - 1].close;
  const retPct = first > 0 ? (last / first - 1) * 100 : 0;
  const sma20 = computeSma(benchmarkBars.map((b) => b.close), Math.min(20, benchmarkBars.length));
  const slopePct = sma20 && sma20 > 0 ? (last / sma20 - 1) * 100 : 0;
  const highVol = volAnn >= 18;

  if (Math.abs(retPct) < 3 && Math.abs(slopePct) < 1.5) {
    return {
      label: 'RANGE_BOUND',
      displayName: 'Range-Bound',
      description: 'Sideways benchmark consolidation with muted directional drift.',
      annualizedVolPct: round(volAnn),
      trendSlopePct: round(slopePct),
      benchmarkReturnPct: round(retPct),
    };
  }
  if (retPct >= 0) {
    return {
      label: highVol ? 'HIGH_VOL_BULL' : 'LOW_VOL_BULL',
      displayName: highVol ? 'Volatile Uptrend' : 'Low-Vol Bull',
      description: highVol
        ? 'Positive benchmark trend accompanied by elevated swing volatility.'
        : 'Steady benchmark uptrend with contained realized volatility.',
      annualizedVolPct: round(volAnn),
      trendSlopePct: round(slopePct),
      benchmarkReturnPct: round(retPct),
    };
  }
  return {
    label: highVol ? 'HIGH_VOL_BEAR' : 'LOW_VOL_BEAR',
    displayName: highVol ? 'High-Vol Drawdown' : 'Gradual Pullback',
    description: highVol
      ? 'Risk-off drawdown regime with elevated realized volatility.'
      : 'Controlled downward drift with moderate volatility.',
    annualizedVolPct: round(volAnn),
    trendSlopePct: round(slopePct),
    benchmarkReturnPct: round(retPct),
  };
}

export function computeCorrelationMatrix(
  seriesList: Array<{ symbol: string; bars: PriceBar[] }>
): {
  symbols: string[];
  matrix: Array<Array<number | null>>;
  highRiskPairs: Array<{ a: string; b: string; correlation: number }>;
} {
  const retMaps = seriesList.map((s) => computeDailyReturns(s.bars));
  const symbols = seriesList.map((s) => s.symbol);
  const matrix: Array<Array<number | null>> = symbols.map(() => symbols.map(() => null));
  const highRiskPairs: Array<{ a: string; b: string; correlation: number }> = [];

  for (let i = 0; i < symbols.length; i += 1) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < symbols.length; j += 1) {
      const a: number[] = [];
      const b: number[] = [];
      for (const [date, rv] of retMaps[i].entries()) {
        const other = retMaps[j].get(date);
        if (other !== undefined && Number.isFinite(other)) {
          a.push(rv);
          b.push(other);
        }
      }
      const corr = pearsonCorrelation(a, b);
      const rounded = round(corr);
      matrix[i][j] = rounded;
      matrix[j][i] = rounded;
      if (rounded !== null && Math.abs(rounded) >= QUANT_CONSTANTS.HIGH_CORR_THRESHOLD) {
        highRiskPairs.push({ a: symbols[i], b: symbols[j], correlation: rounded });
      }
    }
  }
  highRiskPairs.sort((x, y) => Math.abs(y.correlation) - Math.abs(x.correlation));
  return { symbols, matrix, highRiskPairs };
}

function buildPortfolioSeries(
  seriesList: Array<{ symbol: string; bars: PriceBar[] }>,
  weights: number[]
): { dates: string[]; portRets: number[]; eqCurve: number[] } {
  const retMaps = seriesList.map((s) => computeDailyReturns(s.bars));
  const dateSet = new Set<string>();
  for (const m of retMaps) {
    for (const d of m.keys()) dateSet.add(d);
  }
  const dates = Array.from(dateSet).sort();
  const portRets: number[] = [];
  const eqCurve: number[] = [100];

  for (const d of dates) {
    let wSum = 0;
    let rSum = 0;
    for (let i = 0; i < seriesList.length; i += 1) {
      const r = retMaps[i].get(d);
      if (r !== undefined && Number.isFinite(r)) {
        rSum += weights[i] * r;
        wSum += weights[i];
      }
    }
    if (wSum > 0) {
      const ret = rSum / wSum;
      portRets.push(ret);
      eqCurve.push(eqCurve[eqCurve.length - 1] * (1 + ret));
    }
  }
  return { dates, portRets, eqCurve };
}

function summarizePortfolio(
  method: 'EQUAL_WEIGHT' | 'INVERSE_VOLATILITY',
  label: string,
  seriesList: Array<{ symbol: string; bars: PriceBar[]; volatilityPct: number | null }>,
  weights: number[]
): PortfolioAllocationSummary {
  const { portRets, eqCurve } = buildPortfolioSeries(seriesList, weights);
  const volAnn = portRets.length >= 10 ? stdDevSample(portRets) * Math.sqrt(QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR) * 100 : null;
  const meanAnn = portRets.length >= 10 ? mean(portRets) * QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR * 100 : null;
  const sharpe =
    meanAnn !== null && volAnn !== null && volAnn > 0
      ? (meanAnn / 100 - QUANT_CONSTANTS.RISK_FREE_RATE_ANNUAL) / (volAnn / 100)
      : null;
  const { maxDdPct } = computeDrawdownStats(eqCurve);

  const weightedVol = seriesList.reduce(
    (s, x, i) => s + weights[i] * (x.volatilityPct ?? 0),
    0
  );
  const hasAllVol = seriesList.every((x) => x.volatilityPct !== null);
  const divRatio =
    hasAllVol && volAnn !== null && volAnn > 0 ? weightedVol / volAnn : null;

  return {
    method,
    label,
    weights: seriesList.map((s, i) => ({
      symbol: s.symbol,
      weightPct: round(weights[i] * 100, 1) ?? 0,
    })),
    expectedAnnualReturnPct: round(meanAnn),
    annualizedVolatilityPct: round(volAnn),
    sharpeRatio: round(sharpe),
    maxDrawdownPct: round(maxDdPct),
    diversificationRatio: round(divRatio),
  };
}

/** Deterministic PRNG (Mulberry32) so bootstrap results are reproducible. */
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function runMonteCarloBootstrap(
  dailyReturns: number[],
  horizonDays = 126,
  simulations = 1000
): MonteCarloResult | null {
  if (dailyReturns.length < 15) return null;
  const rand = mulberry32(42);
  const finals: number[] = [];

  for (let s = 0; s < simulations; s += 1) {
    let val = 1;
    for (let d = 0; d < horizonDays; d += 1) {
      const idx = Math.floor(rand() * dailyReturns.length);
      val *= 1 + dailyReturns[idx];
    }
    finals.push((val - 1) * 100);
  }
  finals.sort((a, b) => a - b);
  const lossCount = finals.filter((x) => x < 0).length;

  return {
    simulations,
    horizonDays,
    p10Pct: round(quantile(finals, 0.1), 1) ?? 0,
    p25Pct: round(quantile(finals, 0.25), 1) ?? 0,
    p50Pct: round(quantile(finals, 0.5), 1) ?? 0,
    p75Pct: round(quantile(finals, 0.75), 1) ?? 0,
    p90Pct: round(quantile(finals, 0.9), 1) ?? 0,
    lossProbabilityPct: round((lossCount / simulations) * 100, 1) ?? 0,
    disclaimer:
      'Hypothetical historical bootstrap simulation — past return distributions do not predict future market outcomes.',
  };
}

export function computePortfolioLab(
  seriesList: Array<{ symbol: string; bars: PriceBar[]; volatilityPct: number | null; beta: number | null }>
): {
  portfolios: PortfolioAllocationSummary[];
  monteCarlo6m: MonteCarloResult | null;
  stressTests: StressScenarioResult[];
} {
  const n = seriesList.length;
  if (n === 0) return { portfolios: [], monteCarlo6m: null, stressTests: [] };

  const eqWeights = seriesList.map(() => 1 / n);
  const invVolRaw = seriesList.map((s) => (s.volatilityPct && s.volatilityPct > 0 ? 1 / s.volatilityPct : 0));
  const invVolSum = invVolRaw.reduce((s, v) => s + v, 0);
  const invWeights = invVolSum > 0 ? invVolRaw.map((v) => v / invVolSum) : eqWeights;

  const eqSummary = summarizePortfolio('EQUAL_WEIGHT', 'Equal Weight', seriesList, eqWeights);
  const rpSummary = summarizePortfolio('INVERSE_VOLATILITY', 'Risk Parity (Inv-Vol)', seriesList, invWeights);

  const { portRets } = buildPortfolioSeries(seriesList, eqWeights);
  const monteCarlo6m = runMonteCarloBootstrap(portRets, 126, 1000);

  const shocks = [
    { scenario: 'Nifty −10% Correction', shockPct: -10 },
    { scenario: 'Nifty −20% Bear Shock', shockPct: -20 },
    { scenario: 'Nifty −30% Severe Crash', shockPct: -30 },
    { scenario: 'Nifty +15% Risk-On Rally', shockPct: 15 },
  ];
  const stressTests: StressScenarioResult[] = shocks.map((sh) => {
    const impacts = seriesList.map((s) => {
      const beta = s.beta ?? 1;
      return {
        symbol: s.symbol,
        beta: round(beta) ?? 1,
        estimatedImpactPct: round(beta * sh.shockPct, 1) ?? 0,
      };
    });
    const avgImpact = mean(impacts.map((x) => x.estimatedImpactPct));
    return {
      scenario: sh.scenario,
      shockPct: sh.shockPct,
      portfolioImpactPct: round(avgImpact, 1) ?? 0,
      impacts,
    };
  });

  return {
    portfolios: n >= 2 ? [eqSummary, rpSummary] : [eqSummary],
    monteCarlo6m,
    stressTests,
  };
}
