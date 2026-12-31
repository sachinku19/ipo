import { gunzipSync } from 'node:zlib';
import { env } from '../config/env.js';
import { recordProviderCall } from '../modules/reliability/providerTelemetry.js';
import type { LiveStockPoint, LiveStockQuote, QuoteRange } from '../modules/market/marketQuote.service.js';

export type UpstoxAuthState = 'ACTIVE' | 'EXPIRED' | 'RATE_LIMITED' | 'DEGRADED' | 'NOT_CONFIGURED';

interface UpstoxInstrumentEntry {
  instrument_key: string;
  trading_symbol: string;
  exchange_token?: string;
  name?: string;
  short_name?: string;
  segment: string;
  exchange: string;
}

interface AuthHealthInternal {
  state: UpstoxAuthState;
  lastError: string | null;
  lastCheckedAt: string | null;
  cooldownUntilMs: number;
  lastWarnedAtMs: number;
}

const INSTRUMENT_TTL_MS = 12 * 3600_000;
const EXPIRED_COOLDOWN_MS = 5 * 60_000; // 5 minutes cooldown after HTTP 401/403
const RATE_LIMIT_COOLDOWN_MS = 60_000; // 60 seconds cooldown after HTTP 429
const REQUEST_TIMEOUT_MS = 7_500;

const authHealth: AuthHealthInternal = {
  state: 'NOT_CONFIGURED',
  lastError: null,
  lastCheckedAt: null,
  cooldownUntilMs: 0,
  lastWarnedAtMs: 0,
};

let nseMap: Map<string, UpstoxInstrumentEntry> = new Map();
let bseMap: Map<string, UpstoxInstrumentEntry> = new Map();
let bseTokenMap: Map<string, UpstoxInstrumentEntry> = new Map();
let instrumentsLoadedAtMs = 0;
let instrumentsInFlight: Promise<void> | null = null;
let bseInFlight: Promise<void> | null = null;
let bseLoadedAtMs = 0;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatTimeLabel(date: Date, range: QuoteRange): string {
  if (range === '1d') {
    return date.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  }
  if (range === '5d') {
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  }
  if (range === '1y' || range === '5y' || range === 'max') {
    return date.toLocaleDateString('en-IN', {
      month: 'short',
      year: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  }
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

export function isUpstoxTokenConfigured(): boolean {
  return Boolean(env.UPSTOX_ACCESS_TOKEN && env.UPSTOX_ACCESS_TOKEN.trim().length > 20);
}

export function getUpstoxAuthHealth() {
  const configured = isUpstoxTokenConfigured();
  const inCooldown = authHealth.cooldownUntilMs > Date.now();
  const effectiveState: UpstoxAuthState = !configured
    ? 'NOT_CONFIGURED'
    : inCooldown
      ? authHealth.state
      : authHealth.state === 'NOT_CONFIGURED'
        ? 'ACTIVE'
        : authHealth.state === 'EXPIRED' && !inCooldown
          ? 'ACTIVE'
          : authHealth.state;

  return {
    state: effectiveState,
    configured,
    inCooldown,
    cooldownUntil: inCooldown ? new Date(authHealth.cooldownUntilMs).toISOString() : null,
    lastError: authHealth.lastError,
    lastCheckedAt: authHealth.lastCheckedAt,
    instruments: {
      nseCount: nseMap.size,
      bseCount: bseMap.size,
      loadedAt: instrumentsLoadedAtMs > 0 ? new Date(instrumentsLoadedAtMs).toISOString() : null,
    },
  };
}

export function resetUpstoxAuthCooldown(): void {
  authHealth.state = isUpstoxTokenConfigured() ? 'ACTIVE' : 'NOT_CONFIGURED';
  authHealth.lastError = null;
  authHealth.cooldownUntilMs = 0;
  authHealth.lastCheckedAt = new Date().toISOString();
}

export function markUpstoxAuthSuccess(): void {
  authHealth.state = 'ACTIVE';
  authHealth.lastError = null;
  authHealth.cooldownUntilMs = 0;
  authHealth.lastCheckedAt = new Date().toISOString();
}

export function markUpstoxAuthFailure(httpStatus: number, message: string): void {
  const now = Date.now();
  authHealth.lastCheckedAt = new Date(now).toISOString();
  authHealth.lastError = message;

  if (httpStatus === 401 || httpStatus === 403) {
    authHealth.state = 'EXPIRED';
    authHealth.cooldownUntilMs = now + EXPIRED_COOLDOWN_MS;
    if (now - authHealth.lastWarnedAtMs > EXPIRED_COOLDOWN_MS) {
      authHealth.lastWarnedAtMs = now;
      console.warn(
        `[upstox] Token expired or rejected (HTTP ${httpStatus}). Seamlessly falling back to Yahoo Finance for 5m.`
      );
    }
    return;
  }

  if (httpStatus === 429) {
    authHealth.state = 'RATE_LIMITED';
    authHealth.cooldownUntilMs = now + RATE_LIMIT_COOLDOWN_MS;
    if (now - authHealth.lastWarnedAtMs > RATE_LIMIT_COOLDOWN_MS) {
      authHealth.lastWarnedAtMs = now;
      console.warn('[upstox] Rate limited (HTTP 429). Falling back to Yahoo Finance for 60s.');
    }
    return;
  }

  authHealth.state = 'DEGRADED';
}

export function isUpstoxAvailable(): boolean {
  if (!isUpstoxTokenConfigured()) return false;
  if (authHealth.cooldownUntilMs > Date.now()) return false;
  return true;
}

async function downloadInstrumentMaster(exchange: 'NSE' | 'BSE'): Promise<UpstoxInstrumentEntry[]> {
  const url = `https://assets.upstox.com/market-quote/instruments/exchange/${exchange}.json.gz`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18_000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'IPOVISTA/1.0', Accept: 'application/gzip' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Instrument master HTTP ${res.status} for ${exchange}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const text = gunzipSync(buf).toString('utf8');
    const parsed = JSON.parse(text) as unknown;
    return Array.isArray(parsed) ? (parsed as UpstoxInstrumentEntry[]) : [];
  } finally {
    clearTimeout(timer);
  }
}

async function ensureNseInstrumentsLoaded(): Promise<void> {
  if (nseMap.size > 0 && Date.now() - instrumentsLoadedAtMs < INSTRUMENT_TTL_MS) return;
  if (instrumentsInFlight) return await instrumentsInFlight;

  instrumentsInFlight = (async () => {
    try {
      const items = await downloadInstrumentMaster('NSE');
      const next = new Map<string, UpstoxInstrumentEntry>();
      for (const item of items) {
        if (item?.segment === 'NSE_EQ' && item.trading_symbol && item.instrument_key) {
          next.set(item.trading_symbol.trim().toUpperCase(), item);
        }
      }
      if (next.size > 0) {
        nseMap = next;
        instrumentsLoadedAtMs = Date.now();
      }
    } catch (err) {
      console.warn('[upstox] Failed loading NSE instrument master:', err instanceof Error ? err.message : err);
    } finally {
      instrumentsInFlight = null;
    }
  })();

  await instrumentsInFlight;
}

async function ensureBseInstrumentsLoaded(): Promise<void> {
  if (bseMap.size > 0 && Date.now() - bseLoadedAtMs < INSTRUMENT_TTL_MS) return;
  if (bseInFlight) return await bseInFlight;

  bseInFlight = (async () => {
    try {
      const items = await downloadInstrumentMaster('BSE');
      const nextSym = new Map<string, UpstoxInstrumentEntry>();
      const nextTok = new Map<string, UpstoxInstrumentEntry>();
      for (const item of items) {
        if (item?.segment === 'BSE_EQ' && item.instrument_key) {
          if (item.trading_symbol) {
            nextSym.set(item.trading_symbol.trim().toUpperCase(), item);
          }
          if (item.exchange_token) {
            nextTok.set(String(item.exchange_token).trim(), item);
          }
        }
      }
      if (nextSym.size > 0) {
        bseMap = nextSym;
        bseTokenMap = nextTok;
        bseLoadedAtMs = Date.now();
      }
    } catch (err) {
      console.warn('[upstox] Failed loading BSE instrument master:', err instanceof Error ? err.message : err);
    } finally {
      bseInFlight = null;
    }
  })();

  await bseInFlight;
}

async function resolveInstrument(
  rawSymbol: string,
  exchangeHint?: string
): Promise<UpstoxInstrumentEntry | null> {
  const clean = rawSymbol
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '')
    .replace(/[^A-Z0-9.&-]/g, '');
  if (!clean) return null;

  // Numeric scrip code -> BSE_EQ lookup directly
  if (/^\d{5,7}$/.test(clean)) {
    await ensureBseInstrumentsLoaded();
    return bseTokenMap.get(clean) ?? null;
  }

  if (exchangeHint?.toUpperCase() === 'BSE') {
    await ensureBseInstrumentsLoaded();
    const bseHit = bseMap.get(clean);
    if (bseHit) return bseHit;
  }

  await ensureNseInstrumentsLoaded();
  const nseHit = nseMap.get(clean);
  if (nseHit) return nseHit;

  // Try BSE as fallback if ticker wasn't on NSE
  await ensureBseInstrumentsLoaded();
  return bseMap.get(clean) ?? null;
}

async function fetchUpstoxApiJson(path: string, requiresAuth = true): Promise<any | null> {
  const base = env.UPSTOX_BASE_URL.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const startedAt = Date.now();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (requiresAuth) {
    headers.Authorization = `Bearer ${env.UPSTOX_ACCESS_TOKEN.trim()}`;
  }

  try {
    const res = await fetch(`${base}${path}`, { headers, signal: controller.signal });
    const dur = Date.now() - startedAt;

    if (res.status === 401 || res.status === 403 || res.status === 429) {
      markUpstoxAuthFailure(res.status, `HTTP ${res.status} on ${path}`);
      recordProviderCall({
        id: 'upstox-broker',
        name: 'Upstox Live API',
        category: 'Authorized Market Feed',
        ok: false,
        durationMs: dur,
      });
      return null;
    }

    recordProviderCall({
      id: 'upstox-broker',
      name: 'Upstox Live API',
      category: 'Authorized Market Feed',
      ok: res.ok,
      durationMs: dur,
    });

    if (!res.ok) {
      return null;
    }
    if (requiresAuth) {
      markUpstoxAuthSuccess();
    }
    return await res.json();
  } catch (err) {
    recordProviderCall({
      id: 'upstox-broker',
      name: 'Upstox Live API',
      category: 'Authorized Market Feed',
      ok: false,
      durationMs: Date.now() - startedAt,
    });
    markUpstoxAuthFailure(0, err instanceof Error ? err.message : 'Network error');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseCandles(rawCandles: unknown, range: QuoteRange): LiveStockPoint[] {
  if (!Array.isArray(rawCandles)) return [];
  const points: LiveStockPoint[] = [];
  for (const row of rawCandles) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const tsMs = Date.parse(String(row[0]));
    const open = Number(row[1]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    const vol = row.length >= 6 && Number.isFinite(Number(row[5])) ? Number(row[5]) : null;
    if (!Number.isFinite(tsMs) || !Number.isFinite(close)) continue;
    const o = Number.isFinite(open) ? round2(open) : round2(close);
    const c = round2(close);
    points.push({
      t: tsMs,
      timeLabel: formatTimeLabel(new Date(tsMs), range),
      open: o,
      high: Number.isFinite(high) ? Math.max(round2(high), o, c) : Math.max(o, c),
      low: Number.isFinite(low) ? Math.min(round2(low), o, c) : Math.min(o, c),
      price: c,
      volume: vol,
    });
  }
  // Upstox returns newest candle first — sort oldest → newest for charts
  points.sort((a, b) => a.t - b.t);
  return points;
}

function rangeDateWindow(range: QuoteRange): { interval: string; fromDate: string; toDate: string } {
  const now = new Date();
  const toDate = isoDate(now);
  const from = new Date(now);
  switch (range) {
    case '1d':
      from.setDate(now.getDate() - 5);
      return { interval: '30minute', fromDate: isoDate(from), toDate };
    case '5d':
      from.setDate(now.getDate() - 8);
      return { interval: '30minute', fromDate: isoDate(from), toDate };
    case '1m':
      from.setMonth(now.getMonth() - 1);
      return { interval: 'day', fromDate: isoDate(from), toDate };
    case '6m':
      from.setMonth(now.getMonth() - 6);
      return { interval: 'day', fromDate: isoDate(from), toDate };
    case 'ytd':
      return { interval: 'day', fromDate: `${now.getFullYear()}-01-01`, toDate };
    case '1y':
      from.setFullYear(now.getFullYear() - 1);
      return { interval: 'week', fromDate: isoDate(from), toDate };
    case '5y':
      from.setFullYear(now.getFullYear() - 5);
      return { interval: 'month', fromDate: isoDate(from), toDate };
    case 'max':
    default:
      from.setFullYear(now.getFullYear() - 10);
      return { interval: 'month', fromDate: isoDate(from), toDate };
  }
}

function downsampleTo5m(points: LiveStockPoint[]): LiveStockPoint[] {
  if (points.length <= 80) return points;
  const bucketMs = 5 * 60_000;
  const buckets = new Map<number, LiveStockPoint[]>();
  for (const p of points) {
    const key = Math.floor(p.t / bucketMs) * bucketMs;
    const arr = buckets.get(key) ?? [];
    arr.push(p);
    buckets.set(key, arr);
  }
  const out: LiveStockPoint[] = [];
  for (const [, slice] of Array.from(buckets.entries()).sort(([a], [b]) => a - b)) {
    const first = slice[0];
    const last = slice[slice.length - 1];
    const vol = slice.reduce((s, x) => s + (x.volume ?? 0), 0);
    out.push({
      t: last.t,
      timeLabel: last.timeLabel,
      open: first.open ?? first.price,
      high: Math.max(...slice.map((x) => x.high ?? x.price)),
      low: Math.min(...slice.map((x) => x.low ?? x.price)),
      price: last.price,
      volume: vol > 0 ? vol : last.volume,
    });
  }
  return out;
}

export async function fetchUpstoxLiveQuote(params: {
  symbol: string;
  range: QuoteRange;
  exchangeHint?: string;
}): Promise<LiveStockQuote | null> {
  if (!isUpstoxAvailable()) return null;

  const instrument = await resolveInstrument(params.symbol, params.exchangeHint);
  if (!instrument) return null;

  const encodedKey = encodeURIComponent(instrument.instrument_key);
  const { interval, fromDate, toDate } = rangeDateWindow(params.range);

  const quotePromise = fetchUpstoxApiJson(`/market-quote/quotes?instrument_key=${encodedKey}`, true);
  const candlesPromise =
    params.range === '1d'
      ? fetchUpstoxApiJson(`/historical-candle/intraday/${encodedKey}/1minute`, true)
      : fetchUpstoxApiJson(`/historical-candle/${encodedKey}/${interval}/${toDate}/${fromDate}`, true);

  const [quoteJson, candleJson] = await Promise.all([quotePromise, candlesPromise]);
  if (!isUpstoxAvailable()) {
    // Token expired or rate limited mid-flight — let Yahoo take over immediately
    return null;
  }

  let points = parseCandles(candleJson?.data?.candles, params.range);

  // If intraday is empty (before open / weekend / holiday), grab latest trading session
  if (params.range === '1d' && points.length === 0) {
    const fallbackHist = await fetchUpstoxApiJson(
      `/historical-candle/${encodedKey}/30minute/${toDate}/${fromDate}`,
      true
    );
    const recent = parseCandles(fallbackHist?.data?.candles, '1d');
    if (recent.length > 0) {
      const latestDay = isoDate(new Date(recent[recent.length - 1].t));
      points = recent.filter((p) => isoDate(new Date(p.t)) === latestDay);
    }
  } else if (params.range === '1d' && points.length > 80) {
    points = downsampleTo5m(points);
  }

  // Upstox quote data key uses ':' separator instead of '|' (e.g. "NSE_EQ:KITEX")
  const quoteDataMap = quoteJson?.data && typeof quoteJson.data === 'object' ? quoteJson.data : null;
  const quoteEntry = quoteDataMap
    ? (quoteDataMap[instrument.instrument_key.replace('|', ':')] ??
        quoteDataMap[instrument.instrument_key] ??
        Object.values(quoteDataMap)[0])
    : null;

  const q = quoteEntry as any;
  const livePrice =
    typeof q?.last_price === 'number' && Number.isFinite(q.last_price)
      ? round2(q.last_price)
      : points.length > 0
        ? points[points.length - 1].price
        : null;

  if (livePrice === null) return null;

  // Ensure the last point reflects real-time quote price
  if (points.length > 0 && Math.abs(points[points.length - 1].price - livePrice) > 0.01) {
    const last = points[points.length - 1];
    last.price = livePrice;
    last.high = Math.max(last.high ?? livePrice, livePrice);
    last.low = Math.min(last.low ?? livePrice, livePrice);
  }

  const netChange = typeof q?.net_change === 'number' && Number.isFinite(q.net_change) ? round2(q.net_change) : null;
  const prevClose =
    netChange !== null
      ? round2(livePrice - netChange)
      : typeof q?.ohlc?.close === 'number' && Number.isFinite(q.ohlc.close)
        ? round2(q.ohlc.close)
        : points.length > 0
          ? points[0].price
          : livePrice;

  const rangeBaseline =
    params.range === '1d'
      ? prevClose
      : points.length > 0
        ? points[0].price
        : prevClose;

  const change = round2(livePrice - rangeBaseline);
  const changePct = rangeBaseline > 0 ? round2((change / rangeBaseline) * 100) : 0;

  const isBse = instrument.exchange === 'BSE' || instrument.segment === 'BSE_EQ';
  const exchange: 'NSE' | 'BSE' = isBse ? 'BSE' : 'NSE';
  const displaySymbol = instrument.trading_symbol.toUpperCase();
  const marketTimeMs = Number(q?.last_trade_time);
  const marketTime =
    Number.isFinite(marketTimeMs) && marketTimeMs > 0
      ? new Date(marketTimeMs).toISOString()
      : points.length > 0
        ? new Date(points[points.length - 1].t).toISOString()
        : null;

  const parseLevels = (arr: unknown) =>
    Array.isArray(arr)
      ? arr
          .slice(0, 5)
          .map((row: any) => ({
            price: Number.isFinite(Number(row?.price)) ? round2(Number(row.price)) : 0,
            quantity: Number.isFinite(Number(row?.quantity)) ? Math.round(Number(row.quantity)) : 0,
            orders: Number.isFinite(Number(row?.orders)) ? Math.round(Number(row.orders)) : 0,
          }))
          .filter((lvl) => lvl.price > 0 || lvl.quantity > 0)
      : [];

  const buyLevels = parseLevels(q?.depth?.buy);
  const sellLevels = parseLevels(q?.depth?.sell);
  const hasDepth = buyLevels.length > 0 || sellLevels.length > 0;

  return {
    requestedSymbol: displaySymbol,
    yahooSymbol: `${displaySymbol}.${isBse ? 'BO' : 'NS'}`,
    displaySymbol,
    exchange,
    shortName: String(instrument.name || instrument.short_name || displaySymbol),
    currency: 'INR',
    price: livePrice,
    previousClose: prevClose,
    rangeBaseline,
    change,
    changePct,
    open: typeof q?.ohlc?.open === 'number' && Number.isFinite(q.ohlc.open) ? round2(q.ohlc.open) : null,
    dayHigh: typeof q?.ohlc?.high === 'number' && Number.isFinite(q.ohlc.high) ? round2(q.ohlc.high) : null,
    dayLow: typeof q?.ohlc?.low === 'number' && Number.isFinite(q.ohlc.low) ? round2(q.ohlc.low) : null,
    fiftyTwoWeekHigh: null,
    fiftyTwoWeekLow: null,
    volume: typeof q?.volume === 'number' && Number.isFinite(q.volume) ? q.volume : null,
    averagePrice:
      typeof q?.average_price === 'number' && Number.isFinite(q.average_price) && q.average_price > 0
        ? round2(q.average_price)
        : null,
    upperCircuitLimit:
      typeof q?.upper_circuit_limit === 'number' && Number.isFinite(q.upper_circuit_limit) && q.upper_circuit_limit > 0
        ? round2(q.upper_circuit_limit)
        : null,
    lowerCircuitLimit:
      typeof q?.lower_circuit_limit === 'number' && Number.isFinite(q.lower_circuit_limit) && q.lower_circuit_limit > 0
        ? round2(q.lower_circuit_limit)
        : null,
    totalBuyQuantity:
      typeof q?.total_buy_quantity === 'number' && Number.isFinite(q.total_buy_quantity)
        ? Math.round(q.total_buy_quantity)
        : null,
    totalSellQuantity:
      typeof q?.total_sell_quantity === 'number' && Number.isFinite(q.total_sell_quantity)
        ? Math.round(q.total_sell_quantity)
        : null,
    depth: hasDepth ? { buy: buyLevels, sell: sellLevels } : null,
    marketTime,
    range: params.range,
    interval: params.range === '1d' ? '5m' : interval,
    points,
    sourceName: 'Upstox Live (NSE/BSE)',
    sourceProvider: 'upstox',
    isRealtime: true,
    fallbackReason: null,
    googleFinanceUrl: `https://www.google.com/finance/quote/${encodeURIComponent(
      `${displaySymbol}:${isBse ? 'BOM' : 'NSE'}`
    )}`,
    fetchedAt: new Date().toISOString(),
  };
}

export interface UpstoxIndexRaw {
  id: string;
  label: string;
  exchange: 'NSE' | 'BSE';
  price: number;
  change: number;
  changePct: number;
  marketTime: string | null;
}

const INDEX_DEFS: Array<{ id: string; label: string; exchange: 'NSE' | 'BSE'; key: string; responseKey: string }> = [
  { id: 'nifty50', label: 'NIFTY 50', exchange: 'NSE', key: 'NSE_INDEX|Nifty 50', responseKey: 'NSE_INDEX:Nifty 50' },
  { id: 'sensex', label: 'SENSEX', exchange: 'BSE', key: 'BSE_INDEX|SENSEX', responseKey: 'BSE_INDEX:SENSEX' },
  { id: 'banknifty', label: 'BANK NIFTY', exchange: 'NSE', key: 'NSE_INDEX|Nifty Bank', responseKey: 'NSE_INDEX:Nifty Bank' },
  { id: 'indiavix', label: 'INDIA VIX', exchange: 'NSE', key: 'NSE_INDEX|India VIX', responseKey: 'NSE_INDEX:India VIX' },
];

export async function fetchUpstoxBatchIndices(): Promise<UpstoxIndexRaw[] | null> {
  if (!isUpstoxAvailable()) return null;

  const keysParam = INDEX_DEFS.map((d) => encodeURIComponent(d.key)).join(',');
  const json = await fetchUpstoxApiJson(`/market-quote/quotes?instrument_key=${keysParam}`, true);
  if (!json?.data || typeof json.data !== 'object') return null;

  const out: UpstoxIndexRaw[] = [];
  for (const def of INDEX_DEFS) {
    const entry = (json.data as Record<string, any>)[def.responseKey];
    const price = typeof entry?.last_price === 'number' && Number.isFinite(entry.last_price)
      ? round2(entry.last_price)
      : null;
    if (price === null) continue;

    const netChange = typeof entry?.net_change === 'number' && Number.isFinite(entry.net_change)
      ? round2(entry.net_change)
      : null;
    const prevClose = netChange !== null
      ? round2(price - netChange)
      : typeof entry?.ohlc?.close === 'number' && Number.isFinite(entry.ohlc.close)
        ? round2(entry.ohlc.close)
        : price;
    const change = round2(price - prevClose);
    const changePct = prevClose > 0 ? round2((change / prevClose) * 100) : 0;
    const ts = Number(entry?.last_trade_time ?? Date.parse(String(entry?.timestamp ?? '')));

    out.push({
      id: def.id,
      label: def.label,
      exchange: def.exchange,
      price,
      change,
      changePct,
      marketTime: Number.isFinite(ts) && ts > 0 ? new Date(ts).toISOString() : null,
    });
  }
  return out.length > 0 ? out : null;
}

export interface ExchangeMarketStatus {
  state: 'OPEN' | 'PRE_OPEN' | 'CLOSED';
  label: string;
  source: 'upstox' | 'clock';
}

export async function fetchUpstoxNseStatus(): Promise<ExchangeMarketStatus | null> {
  if (!isUpstoxAvailable()) return null;
  const json = await fetchUpstoxApiJson('/market/status/NSE', true);
  const raw = String(json?.data?.status ?? '').toUpperCase();
  if (!raw) return null;
  if (raw.includes('NORMAL_OPEN') || raw === 'OPEN') {
    return { state: 'OPEN', label: 'NSE Open', source: 'upstox' };
  }
  if (raw.includes('PRE_OPEN') || raw.includes('PREOPEN')) {
    return { state: 'PRE_OPEN', label: 'Pre-Open', source: 'upstox' };
  }
  if (raw.includes('CLOSE')) {
    return { state: 'CLOSED', label: 'NSE Closed', source: 'upstox' };
  }
  return null;
}
