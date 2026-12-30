/**
 * Financial-grade charting algorithms (zero external dependencies).
 *
 * Includes:
 * - Heckbert / Wilkinson Nice-Scale Y-axis tick generator
 * - LTTB (Largest-Triangle-Three-Buckets) peak-preserving downsampling
 * - Exponential Moving Average (EMA) overlay
 * - Ordinary Least Squares linear trend + R²
 * - Compound Annual Growth Rate (CAGR)
 * - Peak / Trough / Max-Drawdown / Volatility analytics
 * - Smooth SVG cubic-bezier sparkline path generator
 * - Indian-market compact axis formatters
 */

export interface NiceScaleResult {
  min: number;
  max: number;
  step: number;
  ticks: number[];
  domain: [number, number];
}

function niceNum(range: number, round: boolean): number {
  if (!Number.isFinite(range) || range === 0) return 1;
  const exponent = Math.floor(Math.log10(Math.abs(range)));
  const fraction = Math.abs(range) / Math.pow(10, exponent);
  let niceFraction: number;
  if (round) {
    if (fraction < 1.5) niceFraction = 1;
    else if (fraction < 3) niceFraction = 2;
    else if (fraction < 7) niceFraction = 5;
    else niceFraction = 10;
  } else {
    if (fraction <= 1) niceFraction = 1;
    else if (fraction <= 2) niceFraction = 2;
    else if (fraction <= 5) niceFraction = 5;
    else niceFraction = 10;
  }
  return niceFraction * Math.pow(10, exponent);
}

/**
 * Computes human-readable axis bounds and evenly spaced tick marks.
 * Eliminates ugly fractional ticks and wasted empty space above/below curves.
 */
export function computeNiceScale(
  values: Array<number | null | undefined>,
  options: {
    tickCount?: number;
    includeZero?: boolean;
    padRatio?: number;
  } = {}
): NiceScaleResult {
  const { tickCount = 5, includeZero = false, padRatio = 0.06 } = options;
  const clean = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (clean.length === 0) {
    return { min: 0, max: 100, step: 25, ticks: [0, 25, 50, 75, 100], domain: [0, 100] };
  }

  let dataMin = Math.min(...clean);
  let dataMax = Math.max(...clean);

  if (includeZero) {
    dataMin = Math.min(0, dataMin);
    dataMax = Math.max(0, dataMax);
  }

  const rawSpan = dataMax - dataMin;
  if (rawSpan === 0) {
    const pad = dataMax === 0 ? 1 : Math.abs(dataMax) * 0.1;
    dataMin -= pad;
    dataMax += pad;
  } else {
    const pad = rawSpan * padRatio;
    if (!includeZero || dataMin < 0) dataMin -= pad;
    if (!includeZero || dataMax > 0) dataMax += pad;
  }

  const safeTicks = Math.max(2, tickCount);
  const niceRange = niceNum(dataMax - dataMin, false);
  const step = niceNum(niceRange / (safeTicks - 1), true);
  const min = Math.floor(dataMin / step) * step;
  const max = Math.ceil(dataMax / step) * step;

  const ticks: number[] = [];
  // Guard against floating-point drift (e.g. 0.30000000000000004)
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  const roundTick = (n: number) => Number(n.toFixed(Math.min(6, decimals)));
  for (let v = min; v <= max + step * 0.001; v += step) {
    ticks.push(roundTick(v));
    if (ticks.length > 16) break;
  }

  return {
    min: roundTick(min),
    max: roundTick(max),
    step: roundTick(step),
    ticks,
    domain: [roundTick(min), roundTick(max)],
  };
}

/**
 * Largest-Triangle-Three-Buckets (LTTB) downsampling (Steinarsson, 2013).
 * Preserves local extrema (peaks, troughs, breakouts) while keeping SVG paths fast.
 */
export function lttbDownsample<T>(
  data: T[],
  threshold: number,
  getValue: (item: T) => number
): T[] {
  const len = data.length;
  if (threshold >= len || threshold <= 2) return data;

  const sampled: T[] = [data[0]];
  const bucketSize = (len - 2) / (threshold - 2);
  let a = 0;

  for (let i = 0; i < threshold - 2; i += 1) {
    const avgStart = Math.floor((i + 1) * bucketSize) + 1;
    const avgEnd = Math.min(len, Math.floor((i + 2) * bucketSize) + 1);

    let avgX = 0;
    let avgY = 0;
    const avgCount = Math.max(1, avgEnd - avgStart);
    for (let j = avgStart; j < avgEnd; j += 1) {
      avgX += j;
      avgY += getValue(data[j]);
    }
    avgX /= avgCount;
    avgY /= avgCount;

    const rangeOffs = Math.floor(i * bucketSize) + 1;
    const rangeTo = Math.min(len - 1, Math.floor((i + 1) * bucketSize) + 1);

    const pointAx = a;
    const pointAy = getValue(data[a]);

    let maxArea = -1;
    let nextA = rangeOffs;
    for (let j = rangeOffs; j < rangeTo; j += 1) {
      const area =
        Math.abs((pointAx - avgX) * (getValue(data[j]) - pointAy) - (pointAx - j) * (avgY - pointAy)) * 0.5;
      if (area > maxArea) {
        maxArea = area;
        nextA = j;
      }
    }

    sampled.push(data[nextA]);
    a = nextA;
  }

  sampled.push(data[len - 1]);
  return sampled;
}

/**
 * Exponential Moving Average (EMA) series.
 * Returns null for indices before the seed period? No — seeds smoothly at index 0
 * so the line flows across the entire range without an awkward gap.
 */
export function computeEma(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (Math.max(2, period) + 1);
  const out: number[] = [values[0]];
  for (let i = 1; i < values.length; i += 1) {
    out.push(Number((values[i] * k + out[i - 1] * (1 - k)).toFixed(2)));
  }
  return out;
}

/**
 * Compound Annual Growth Rate (CAGR %).
 * Returns null when start/end are non-positive or periods <= 0.
 */
export function computeCagr(startValue: number | null, endValue: number | null, periods: number): number | null {
  if (
    startValue === null ||
    endValue === null ||
    !Number.isFinite(startValue) ||
    !Number.isFinite(endValue) ||
    startValue <= 0 ||
    endValue <= 0 ||
    periods <= 0
  ) {
    return null;
  }
  const cagr = (Math.pow(endValue / startValue, 1 / periods) - 1) * 100;
  return Number.isFinite(cagr) ? Number(cagr.toFixed(1)) : null;
}

export interface PriceSeriesAnalytics {
  high: number;
  highIdx: number;
  low: number;
  lowIdx: number;
  maxDrawdownPct: number;
  volatilityPct: number;
  mean: number;
}

/**
 * Single-pass analytics: exact high/low markers, max drawdown %, and step volatility %.
 */
export function computePriceAnalytics(values: number[]): PriceSeriesAnalytics | null {
  if (values.length === 0) return null;
  let high = values[0];
  let highIdx = 0;
  let low = values[0];
  let lowIdx = 0;
  let runningPeak = values[0];
  let maxDrawdownPct = 0;
  let sum = 0;

  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    sum += v;
    if (v > high) {
      high = v;
      highIdx = i;
    }
    if (v < low) {
      low = v;
      lowIdx = i;
    }
    if (v > runningPeak) runningPeak = v;
    if (runningPeak > 0) {
      const dd = ((v - runningPeak) / runningPeak) * 100;
      if (dd < maxDrawdownPct) maxDrawdownPct = dd;
    }
  }

  // Standard deviation of bar-to-bar percentage returns
  const returns: number[] = [];
  for (let i = 1; i < values.length; i += 1) {
    if (values[i - 1] > 0) {
      returns.push(((values[i] - values[i - 1]) / values[i - 1]) * 100);
    }
  }
  let volatilityPct = 0;
  if (returns.length > 1) {
    const rMean = returns.reduce((s, r) => s + r, 0) / returns.length;
    const variance = returns.reduce((s, r) => s + (r - rMean) ** 2, 0) / (returns.length - 1);
    volatilityPct = Math.sqrt(variance);
  }

  return {
    high,
    highIdx,
    low,
    lowIdx,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    volatilityPct: Number(volatilityPct.toFixed(2)),
    mean: sum / values.length,
  };
}

/**
 * Compact Indian-market axis tick formatter.
 */
export function formatCompactAxisTick(
  value: number,
  mode: 'price' | 'inr' | 'crore' | 'pct' | 'mult' | 'plain' = 'plain'
): string {
  if (!Number.isFinite(value)) return '';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (mode === 'pct') {
    const rounded = abs >= 10 || Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1);
    return `${rounded}%`;
  }
  if (mode === 'mult') {
    return `${abs >= 10 || Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}x`;
  }
  if (mode === 'crore') {
    if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
    return `${sign}₹${Math.round(abs)}`;
  }
  if (mode === 'inr') {
    if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(abs % 100_000 === 0 ? 0 : 1)}L`;
    if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}k`;
    return `${sign}₹${Math.round(abs)}`;
  }
  if (mode === 'price') {
    if (abs >= 10_000) return `${(value / 1000).toFixed(1)}k`;
    if (abs >= 1000) return value.toFixed(0);
    if (abs >= 100) return value.toFixed(abs % 1 === 0 ? 0 : 1);
    return value.toFixed(2);
  }
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1)}k`;
  return String(Math.round(value * 100) / 100);
}

/**
 * Generates smooth SVG quadratic-bezier sparkline & area paths with peak/last coords.
 */
export function buildSmoothSparkline(
  points: number[],
  width: number,
  height: number,
  pad = 3
): {
  linePath: string;
  areaPath: string;
  lastX: number;
  lastY: number;
} | null {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;

  const coords = points.map((v, i) => ({
    x: pad + (i / (points.length - 1)) * (width - pad * 2),
    y: height - pad - ((v - min) / span) * (height - pad * 2),
  }));

  // Smooth midpoint quadratic bezier curve (preserves monotonicity without overshoot)
  let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length - 1; i += 1) {
    const midX = (coords[i].x + coords[i + 1].x) / 2;
    const midY = (coords[i].y + coords[i + 1].y) / 2;
    linePath += ` Q ${coords[i].x.toFixed(1)} ${coords[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = coords[coords.length - 1];
  linePath += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;

  const baseY = height - pad;
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`;

  return { linePath, areaPath, lastX: last.x, lastY: last.y };
}
