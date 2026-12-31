import { recordProviderCall } from '../reliability/providerTelemetry.js';
import {
  fetchUpstoxLiveQuote,
  getUpstoxAuthHealth,
  isUpstoxTokenConfigured,
} from '../../integrations/upstoxMarket.service.js';

export type QuoteRange = '1d' | '5d' | '1m' | '6m' | 'ytd' | '1y' | '5y' | 'max';

export interface LiveStockPoint {
  t: number; // unix epoch ms
  timeLabel: string;
  price: number;
  open?: number;
  high?: number;
  low?: number;
  volume: number | null;
}

export interface MarketDepthLevel {
  price: number;
  quantity: number;
  orders: number;
}

export interface MarketDepth {
  buy: MarketDepthLevel[];
  sell: MarketDepthLevel[];
}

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
  depth?: MarketDepth | null;
  marketTime: string | null;
  range: QuoteRange;
  interval: string;
  points: LiveStockPoint[];
  sourceName: string;
  sourceProvider?: 'upstox' | 'yahoo';
  isRealtime?: boolean;
  fallbackReason?: 'token_expired' | 'not_configured' | 'unavailable' | 'symbol_unmapped' | null;
  googleFinanceUrl: string;
  fetchedAt: string;
}

const RANGE_INTERVAL_MAP: Record<QuoteRange, string> = {
  '1d': '5m',
  '5d': '15m',
  '1m': '1d',
  '6m': '1d',
  ytd: '1d',
  '1y': '1wk',
  '5y': '1mo',
  max: '1mo',
};

const VALID_RANGES = new Set<string>(Object.keys(RANGE_INTERVAL_MAP));
const QUOTE_CACHE_TTL_MS = 12_000;
const QUOTE_STALE_MAX_MS = 5 * 60_000; // Serve stale quote immediately while revalidating silently
const SYMBOL_CACHE_TTL_MS = 24 * 3600_000;

const quoteCache = new Map<string, { data: LiveStockQuote; expiresAt: number; staleUntil: number }>();
const quoteInFlight = new Map<string, Promise<LiveStockQuote>>();
const symbolLookupCache = new Map<string, { yahooSymbol: string | null; expiresAt: number }>();

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatTimeLabel(epochSec: number, range: QuoteRange): string {
  const d = new Date(epochSec * 1000);
  if (range === '1d') {
    return d.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  }
  if (range === '5d') {
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  }
  if (range === '1y' || range === '5y' || range === 'max') {
    return d.toLocaleDateString('en-IN', {
      month: 'short',
      year: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  }
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

function normalizeRange(raw?: string): QuoteRange {
  const r = String(raw ?? '1d').trim().toLowerCase();
  return VALID_RANGES.has(r) ? (r as QuoteRange) : '1d';
}

function buildCandidates(rawSymbol: string, exchangeHint?: string): string[] {
  const clean = rawSymbol.trim().toUpperCase().replace(/[^A-Z0-9.&-]/g, '');
  if (!clean) return [];
  if (clean.endsWith('.NS') || clean.endsWith('.BO')) {
    return [clean];
  }
  // Numeric scrip code (e.g. 545072) is always BSE
  if (/^\d{5,7}$/.test(clean)) {
    return [`${clean}.BO`];
  }
  if (exchangeHint?.toUpperCase() === 'BSE') {
    return [`${clean}.BO`, `${clean}.NS`];
  }
  return [`${clean}.NS`, `${clean}.BO`];
}

async function fetchYahooChart(yahooSymbol: string, range: QuoteRange): Promise<LiveStockQuote | null> {
  const interval = RANGE_INTERVAL_MAP[range];
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol
  )}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}&includePrePost=false`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const startedAt = Date.now();
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IPOVISTA/1.0)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    recordProviderCall({
      id: 'yahoo-nse-bse',
      name: 'NSE / BSE Quote Feed (Delayed)',
      category: 'Market Prices',
      ok: res.ok,
      durationMs: Date.now() - startedAt,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    const result = json?.chart?.result?.[0];
    if (!result?.meta) return null;

    const meta = result.meta;
    const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
    const quote = result.indicators?.quote?.[0] ?? {};
    const closes: Array<number | null> = Array.isArray(quote.close) ? quote.close : [];
    const opens: Array<number | null> = Array.isArray(quote.open) ? quote.open : [];
    const highs: Array<number | null> = Array.isArray(quote.high) ? quote.high : [];
    const lows: Array<number | null> = Array.isArray(quote.low) ? quote.low : [];
    const volumes: Array<number | null> = Array.isArray(quote.volume) ? quote.volume : [];

    const points: LiveStockPoint[] = [];
    for (let i = 0; i < timestamps.length; i += 1) {
      const c = closes[i];
      if (typeof c === 'number' && Number.isFinite(c)) {
        const o = typeof opens[i] === 'number' && Number.isFinite(opens[i]) ? round2(opens[i]!) : round2(c);
        const h = typeof highs[i] === 'number' && Number.isFinite(highs[i]) ? round2(highs[i]!) : Math.max(o, round2(c));
        const l = typeof lows[i] === 'number' && Number.isFinite(lows[i]) ? round2(lows[i]!) : Math.min(o, round2(c));
        points.push({
          t: timestamps[i] * 1000,
          timeLabel: formatTimeLabel(timestamps[i], range),
          price: round2(c),
          open: o,
          high: Math.max(h, o, round2(c)),
          low: Math.min(l, o, round2(c)),
          volume: typeof volumes[i] === 'number' ? volumes[i] : null,
        });
      }
    }

    const price =
      typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
        ? round2(meta.regularMarketPrice)
        : points.length > 0
          ? points[points.length - 1].price
          : null;
    if (price === null) return null;

    const prevClose =
      typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose)
        ? round2(meta.previousClose)
        : typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)
          ? round2(meta.chartPreviousClose)
          : points.length > 0
            ? points[0].price
            : price;

    // For 1D change is vs previous close; for multi-day ranges change is vs period start close (matches Google Finance!)
    const rangeBaseline =
      range === '1d'
        ? prevClose
        : typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)
          ? round2(meta.chartPreviousClose)
          : points.length > 0
            ? points[0].price
            : prevClose;

    const change = round2(price - rangeBaseline);
    const changePct = rangeBaseline > 0 ? round2((change / rangeBaseline) * 100) : 0;

    const firstOpen = opens.find((v): v is number => typeof v === 'number' && Number.isFinite(v)) ?? null;
    const isBse = yahooSymbol.endsWith('.BO');
    const displaySymbol = yahooSymbol.replace(/\.(NS|BO)$/i, '');
    const exchange: 'NSE' | 'BSE' = isBse ? 'BSE' : 'NSE';

    return {
      requestedSymbol: displaySymbol,
      yahooSymbol,
      displaySymbol,
      exchange,
      shortName: String(meta.shortName || meta.longName || displaySymbol),
      currency: String(meta.currency || 'INR'),
      price,
      previousClose: prevClose,
      rangeBaseline,
      change,
      changePct,
      open: firstOpen !== null ? round2(firstOpen) : null,
      dayHigh: typeof meta.regularMarketDayHigh === 'number' ? round2(meta.regularMarketDayHigh) : null,
      dayLow: typeof meta.regularMarketDayLow === 'number' ? round2(meta.regularMarketDayLow) : null,
      fiftyTwoWeekHigh: typeof meta.fiftyTwoWeekHigh === 'number' ? round2(meta.fiftyTwoWeekHigh) : null,
      fiftyTwoWeekLow: typeof meta.fiftyTwoWeekLow === 'number' ? round2(meta.fiftyTwoWeekLow) : null,
      volume: typeof meta.regularMarketVolume === 'number' ? meta.regularMarketVolume : null,
      marketTime:
        typeof meta.regularMarketTime === 'number'
          ? new Date(meta.regularMarketTime * 1000).toISOString()
          : null,
      range,
      interval,
      points,
      sourceName: 'Yahoo Finance (Delayed NSE/BSE)',
      sourceProvider: 'yahoo',
      isRealtime: false,
      fallbackReason: null,
      googleFinanceUrl: `https://www.google.com/finance/quote/${encodeURIComponent(
        `${displaySymbol}:${isBse ? 'BOM' : 'NSE'}`
      )}`,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveIndianSymbol(query: string): Promise<string | null> {
  const key = query.trim().toLowerCase().replace(/\b(limited|ltd|ipo|private|pvt)\b/g, '').replace(/\s+/g, ' ').trim();
  if (!key) return null;

  const cached = symbolLookupCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.yahooSymbol;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
      key
    )}&quotesCount=6&newsCount=0&region=IN&lang=en-IN`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IPOVISTA/1.0)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    const quotes: any[] = Array.isArray(json?.quotes) ? json.quotes : [];
    const indian = quotes.find(
      (q) =>
        q?.quoteType === 'EQUITY' &&
        typeof q?.symbol === 'string' &&
        (q.symbol.endsWith('.NS') || q.symbol.endsWith('.BO'))
    );
    const yahooSymbol = indian ? String(indian.symbol) : null;
    if (symbolLookupCache.size > 300) symbolLookupCache.clear();
    symbolLookupCache.set(key, { yahooSymbol, expiresAt: Date.now() + SYMBOL_CACHE_TTL_MS });
    return yahooSymbol;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getLiveStockQuote(params: {
  symbol: string;
  range?: string;
  exchangeHint?: string;
  fallbackName?: string;
}): Promise<LiveStockQuote | null> {
  const range = normalizeRange(params.range);
  const candidates = buildCandidates(params.symbol, params.exchangeHint);
  const cacheKey = `${candidates[0] ?? params.fallbackName ?? ''}:${range}`.toUpperCase();

  const cached = quoteCache.get(cacheKey);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const runFetch = () => {
    const existing = quoteInFlight.get(cacheKey);
    if (existing) return existing;
    const task = (async (): Promise<LiveStockQuote | null> => {
      // 1. Primary: Authorized Upstox Live API (if token configured and not in cooldown)
      let fallbackReason: LiveStockQuote['fallbackReason'] = isUpstoxTokenConfigured()
        ? null
        : 'not_configured';

      if (isUpstoxTokenConfigured()) {
        const healthBefore = getUpstoxAuthHealth();
        if (healthBefore.state === 'EXPIRED' && healthBefore.inCooldown) {
          fallbackReason = 'token_expired';
        } else {
          const upstoxQuote = await fetchUpstoxLiveQuote({
            symbol: params.symbol,
            range,
            exchangeHint: params.exchangeHint,
          });
          if (upstoxQuote) {
            return upstoxQuote;
          }
          const healthAfter = getUpstoxAuthHealth();
          fallbackReason =
            healthAfter.state === 'EXPIRED'
              ? 'token_expired'
              : healthAfter.state === 'RATE_LIMITED' || healthAfter.state === 'DEGRADED'
                ? 'unavailable'
                : 'symbol_unmapped';
        }
      }

      // 2. Seamless Fallback: Yahoo Finance delayed feed (zero downtime if token expires/unmapped)
      for (const sym of candidates) {
        const quote = await fetchYahooChart(sym, range);
        if (quote) return { ...quote, fallbackReason };
      }
      if (params.fallbackName) {
        const resolved = await resolveIndianSymbol(params.fallbackName);
        if (resolved) {
          const quote = await fetchYahooChart(resolved, range);
          if (quote) return { ...quote, fallbackReason };
        }
      }
      return null;
    })();

    quoteInFlight.set(cacheKey, task as Promise<LiveStockQuote>);
    task
      .then((result) => {
        if (result) {
          if (quoteCache.size > 300) quoteCache.clear();
          const savedAt = Date.now();
          quoteCache.set(cacheKey, {
            data: result,
            expiresAt: savedAt + QUOTE_CACHE_TTL_MS,
            staleUntil: savedAt + QUOTE_STALE_MAX_MS,
          });
        }
      })
      .finally(() => {
        quoteInFlight.delete(cacheKey);
      });
    return task;
  };

  // Serve-stale-while-revalidate: return cached quote immediately (< 5ms), refresh in background
  if (cached && cached.staleUntil > now) {
    void runFetch();
    return cached.data;
  }

  return await runFetch();
}
