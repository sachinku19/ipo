import { Router } from 'express';
import { z } from 'zod';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getLiveStockQuote, type LiveStockQuote, type QuoteRange } from '../market/marketQuote.service.js';
import {
  classifyMarketRegime,
  computeCorrelationMatrix,
  computeFactorMatrix,
  computePortfolioLab,
  computeStockMetrics,
  DEFAULT_FACTOR_WEIGHTS,
  QUANT_CONSTANTS,
  type PriceBar,
  type StockQuantMetrics,
} from './quantEngine.js';

export const stockIntelligenceRouter = Router();

const analyzeRequestSchema = z.object({
  symbols: z
    .array(z.string().trim().min(1).max(24))
    .min(1)
    .max(20),
  range: z.enum(['1m', '6m', 'ytd', '1y', '5y', 'max']).default('1y'),
  benchmark: z.string().trim().min(1).max(24).default('^NSEI'),
  weights: z
    .object({
      momentum: z.number().min(0).max(1),
      trend: z.number().min(0).max(1),
      resilience: z.number().min(0).max(1),
      quality: z.number().min(0).max(1),
      relativeStrength: z.number().min(0).max(1),
    })
    .optional(),
});

const CACHE_TTL_MS = 5 * 60_000;
const resultCache = new Map<string, { data: unknown; expiresAt: number }>();

function toDailyBars(quote: LiveStockQuote): PriceBar[] {
  const byDate = new Map<string, PriceBar>();
  for (const pt of quote.points) {
    const date = new Date(pt.t).toISOString().slice(0, 10);
    byDate.set(date, {
      date,
      close: pt.price,
      open: pt.open,
      high: pt.high,
      low: pt.low,
      volume: pt.volume,
    });
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

async function fetchBenchmarkBars(symbol: string, range: QuoteRange): Promise<PriceBar[]> {
  // Fetch ^NSEI / ^BSESN directly from Yahoo (reliable daily OHLCV for indices)
  const yahooSym = symbol === 'NIFTY' || symbol === 'NIFTY50' ? '^NSEI' : symbol === 'SENSEX' ? '^BSESN' : symbol;
  const interval = range === '1y' ? '1d' : range === '5y' || range === 'max' ? '1wk' : '1d';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      yahooSym
    )}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}&includePrePost=false`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; IPOVISTA/1.0)', Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as any;
    const result = json?.chart?.result?.[0];
    const ts: number[] = Array.isArray(result?.timestamp) ? result.timestamp : [];
    const closes: Array<number | null> = Array.isArray(result?.indicators?.quote?.[0]?.close)
      ? result.indicators.quote[0].close
      : [];
    const bars: PriceBar[] = [];
    for (let i = 0; i < ts.length; i += 1) {
      const c = closes[i];
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
        bars.push({ date: new Date(ts[i] * 1000).toISOString().slice(0, 10), close: c });
      }
    }
    return bars;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

stockIntelligenceRouter.post(
  '/analyze',
  asyncHandler(async (req, res) => {
    const parsed = analyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw HttpErrors.badRequest('Invalid analysis request.', parsed.error.flatten());
    }

    const cleanSymbols = Array.from(
      new Set(
        parsed.data.symbols
          .map((s) => s.toUpperCase().replace(/[^A-Z0-9.&-]/g, ''))
          .filter((s) => s.length >= 1)
      )
    ).slice(0, 20);

    if (cleanSymbols.length === 0) {
      throw HttpErrors.badRequest('Provide at least one valid NSE/BSE symbol.');
    }

    const { range, benchmark } = parsed.data;
    const weights = parsed.data.weights ?? DEFAULT_FACTOR_WEIGHTS;
    const cacheKey = `${cleanSymbols.slice().sort().join(',')}|${range}|${benchmark}|${JSON.stringify(weights)}`;
    const cached = resultCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      sendSuccess(res, cached.data, 200, { requestId: req.requestId });
      return;
    }

    const [benchmarkBars, quotes] = await Promise.all([
      fetchBenchmarkBars(benchmark, range),
      mapWithConcurrency(cleanSymbols, 4, async (sym) => {
        try {
          const q = await getLiveStockQuote({ symbol: sym, range });
          return { sym, quote: q };
        } catch {
          return { sym, quote: null };
        }
      }),
    ]);

    const loaded = quotes
      .filter((x): x is { sym: string; quote: LiveStockQuote } => x.quote !== null)
      .map((x) => ({
        sym: x.sym,
        quote: x.quote,
        bars: toDailyBars(x.quote),
      }))
      .filter((x) => x.bars.length >= 2);

    const unavailable = quotes
      .filter((x) => !loaded.some((l) => l.sym === x.sym))
      .map((x) => x.sym);

    const expectedMaxBars = Math.max(
      benchmarkBars.length,
      ...loaded.map((l) => l.bars.length),
      1
    );

    const metrics: StockQuantMetrics[] = loaded.map((l) =>
      computeStockMetrics({
        symbol: l.quote.displaySymbol,
        name: l.quote.shortName || l.quote.displaySymbol,
        exchange: l.quote.exchange,
        sourceProvider: l.quote.sourceProvider ?? 'yahoo',
        isRealtime: Boolean(l.quote.isRealtime),
        bars: l.bars,
        benchmarkBars,
        expectedMaxBars,
      })
    );

    const factors = computeFactorMatrix(metrics, weights);
    const regime = classifyMarketRegime(benchmarkBars);
    const correlation = computeCorrelationMatrix(
      loaded.map((l) => ({ symbol: l.quote.displaySymbol, bars: l.bars }))
    );
    const portfolioLab = computePortfolioLab(
      loaded.map((l, i) => ({
        symbol: l.quote.displaySymbol,
        bars: l.bars,
        volatilityPct: metrics[i].volatilityPct,
        beta: metrics[i].beta,
      }))
    );

    // Build normalized % return comparison series (rebased to 100 on common start date)
    const allDates = Array.from(
      new Set([
        ...loaded.flatMap((l) => l.bars.map((b) => b.date)),
        ...benchmarkBars.map((b) => b.date),
      ])
    ).sort();

    // Downsample timeline to <= 90 points for fast responsive charting
    const step = allDates.length > 90 ? allDates.length / 90 : 1;
    const sampledDates: string[] = [];
    for (let i = 0; i < allDates.length; i += step) {
      sampledDates.push(allDates[Math.min(allDates.length - 1, Math.floor(i))]);
    }
    if (allDates.length > 0 && sampledDates[sampledDates.length - 1] !== allDates[allDates.length - 1]) {
      sampledDates.push(allDates[allDates.length - 1]);
    }

    const barMaps = loaded.map((l) => new Map(l.bars.map((b) => [b.date, b.close])));
    const benchMap = new Map(benchmarkBars.map((b) => [b.date, b.close]));
    const baselines = loaded.map((l) => l.bars[0]?.close || 1);
    const benchBase = benchmarkBars[0]?.close || 1;

    const normalizedSeries = sampledDates.map((date) => {
      const point: Record<string, string | number | null> = { date };
      loaded.forEach((l, i) => {
        const c = barMaps[i].get(date);
        if (c !== undefined && baselines[i] > 0) {
          point[l.quote.displaySymbol] = Math.round(((c / baselines[i]) - 1) * 10000) / 100;
        }
      });
      const bc = benchMap.get(date);
      if (bc !== undefined && benchBase > 0) {
        point.BENCHMARK = Math.round(((bc / benchBase) - 1) * 10000) / 100;
      }
      return point;
    });

    const payload = {
      range,
      benchmark: benchmark === '^NSEI' ? 'NIFTY 50' : benchmark === '^BSESN' ? 'SENSEX' : benchmark,
      requestedCount: cleanSymbols.length,
      analyzedCount: metrics.length,
      unavailableSymbols: unavailable,
      regime,
      metrics,
      factors,
      correlation,
      portfolioLab,
      normalizedSeries,
      methodology: {
        annualizationDays: QUANT_CONSTANTS.TRADING_DAYS_PER_YEAR,
        riskFreeRatePct: QUANT_CONSTANTS.RISK_FREE_RATE_ANNUAL * 100,
        highCorrelationThreshold: QUANT_CONSTANTS.HIGH_CORR_THRESHOLD,
        weights,
        disclaimer:
          'Deterministic quantitative research computed from market price history. Not SEBI-registered investment advice; missing metrics return null rather than estimates.',
      },
      generatedAt: new Date().toISOString(),
    };

    if (resultCache.size > 40) resultCache.clear();
    resultCache.set(cacheKey, { data: payload, expiresAt: Date.now() + CACHE_TTL_MS });

    sendSuccess(res, payload, 200, { requestId: req.requestId });
  })
);
