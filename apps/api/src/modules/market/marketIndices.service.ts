import {
  fetchUpstoxBatchIndices,
  fetchUpstoxNseStatus,
  isUpstoxTokenConfigured,
  type ExchangeMarketStatus,
} from '../../integrations/upstoxMarket.service.js';

export interface MarketIndexQuote {
  id: string;
  label: string;
  exchange: 'NSE' | 'BSE';
  price: number;
  change: number;
  changePct: number;
  marketTime: string | null;
}

export interface MarketIndicesSnapshot {
  indices: MarketIndexQuote[];
  marketStatus: ExchangeMarketStatus;
  sourceProvider: 'upstox' | 'yahoo';
  sourceName: string;
  isRealtime: boolean;
  updatedAt: string;
}

function getIstClockMarketStatus(): ExchangeMarketStatus {
  const istStr = new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  const ist = new Date(istStr);
  const day = ist.getDay(); // 0=Sun, 6=Sat
  const mins = ist.getHours() * 60 + ist.getMinutes();
  if (day >= 1 && day <= 5) {
    if (mins >= 540 && mins < 555) return { state: 'PRE_OPEN', label: 'Pre-Open', source: 'clock' };
    if (mins >= 555 && mins < 930) return { state: 'OPEN', label: 'NSE Open', source: 'clock' };
  }
  return { state: 'CLOSED', label: 'NSE Closed', source: 'clock' };
}

const YAHOO_INDICES: Array<{ id: string; label: string; exchange: 'NSE' | 'BSE'; symbol: string }> = [
  { id: 'nifty50', label: 'NIFTY 50', exchange: 'NSE', symbol: '^NSEI' },
  { id: 'sensex', label: 'SENSEX', exchange: 'BSE', symbol: '^BSESN' },
  { id: 'banknifty', label: 'BANK NIFTY', exchange: 'NSE', symbol: '^NSEBANK' },
  { id: 'indiavix', label: 'INDIA VIX', exchange: 'NSE', symbol: '^INDIAVIX' },
];

const CACHE_TTL_MS = 15_000;
const STALE_MAX_MS = 10 * 60_000;
let cached: { data: MarketIndicesSnapshot; expiresAt: number; staleUntil: number } | null = null;
let inFlight: Promise<MarketIndicesSnapshot> | null = null;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

async function fetchYahooIndex(def: (typeof YAHOO_INDICES)[number]): Promise<MarketIndexQuote | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      def.symbol
    )}?range=1d&interval=5m&includePrePost=false`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; IPOVISTA/1.0)', Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta || typeof meta.regularMarketPrice !== 'number') return null;
    const price = round2(meta.regularMarketPrice);
    const prevClose =
      typeof meta.previousClose === 'number'
        ? round2(meta.previousClose)
        : typeof meta.chartPreviousClose === 'number'
          ? round2(meta.chartPreviousClose)
          : price;
    const change = round2(price - prevClose);
    const changePct = prevClose > 0 ? round2((change / prevClose) * 100) : 0;
    const marketTime =
      typeof meta.regularMarketTime === 'number'
        ? new Date(meta.regularMarketTime * 1000).toISOString()
        : null;
    return {
      id: def.id,
      label: def.label,
      exchange: def.exchange,
      price,
      change,
      changePct,
      marketTime,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function computeIndices(): Promise<MarketIndicesSnapshot> {
  if (isUpstoxTokenConfigured()) {
    const [upstox, nseStatus] = await Promise.all([
      fetchUpstoxBatchIndices(),
      fetchUpstoxNseStatus(),
    ]);
    if (upstox && upstox.length > 0) {
      return {
        indices: upstox,
        marketStatus: nseStatus ?? getIstClockMarketStatus(),
        sourceProvider: 'upstox',
        sourceName: 'Upstox Live',
        isRealtime: true,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  const yahooResults = await Promise.all(YAHOO_INDICES.map(fetchYahooIndex));
  const valid = yahooResults.filter((x): x is MarketIndexQuote => x !== null);
  return {
    indices: valid,
    marketStatus: getIstClockMarketStatus(),
    sourceProvider: 'yahoo',
    sourceName: 'Yahoo Finance (Delayed)',
    isRealtime: false,
    updatedAt: new Date().toISOString(),
  };
}

function revalidateInBackground(): void {
  if (inFlight) return;
  inFlight = computeIndices();
  inFlight
    .then((data) => {
      if (data.indices.length > 0) {
        const now = Date.now();
        cached = { data, expiresAt: now + CACHE_TTL_MS, staleUntil: now + STALE_MAX_MS };
      }
    })
    .catch(() => {
      // Keep last real snapshot on transient failure
    })
    .finally(() => {
      inFlight = null;
    });
}

export async function getMarketIndicesSnapshot(): Promise<MarketIndicesSnapshot> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }
  if (cached && cached.staleUntil > now) {
    revalidateInBackground();
    return cached.data;
  }
  if (inFlight) return await inFlight;

  inFlight = computeIndices();
  try {
    const data = await inFlight;
    if (data.indices.length > 0) {
      const savedAt = Date.now();
      cached = { data, expiresAt: savedAt + CACHE_TTL_MS, staleUntil: savedAt + STALE_MAX_MS };
    }
    return data;
  } finally {
    inFlight = null;
  }
}
