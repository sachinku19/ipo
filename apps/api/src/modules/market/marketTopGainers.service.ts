import { loadAllIpoRecords } from '../ipo/ipo.service.js';
import { getLiveStockQuote } from './marketQuote.service.js';

export interface TopGainerEntry {
  slug: string;
  companyName: string;
  logoUrl: string | null;
  symbol: string;
  exchange: 'NSE' | 'BSE';
  price: number;
  previousClose: number;
  dayChange: number;
  dayChangePct: number;
  issuePrice: number | null;
  ipoGainPct: number | null;
  marketTime: string | null;
  sparkline: number[];
  sourceProvider?: 'upstox' | 'yahoo';
  googleFinanceUrl: string;
}

export interface TopGainersSnapshot {
  byDay: TopGainerEntry[];
  byIpo: TopGainerEntry[];
  trackedCount: number;
  updatedAt: string;
  sourceName: string;
}

const CACHE_TTL_MS = 30_000;
const STALE_MAX_MS = 10 * 60_000; // Serve last real snapshot instantly (<5ms) while refreshing silently
let cached: { data: TopGainersSnapshot; expiresAt: number; staleUntil: number } | null = null;
let inFlight: Promise<TopGainersSnapshot> | null = null;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function downsample(values: number[], maxPoints = 20): number[] {
  if (values.length <= maxPoints) return values;
  const out: number[] = [];
  const step = (values.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i += 1) {
    out.push(values[Math.round(i * step)]);
  }
  return out;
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

async function computeTopGainers(): Promise<TopGainersSnapshot> {
  const { records } = await loadAllIpoRecords();

  // Only track real listed IPOs that have a verified NSE/BSE ticker symbol (plus never fabricate)
  const listedWithSymbol = records.filter(
    (r) => !r.isDevelopmentFixture && r.symbol && r.symbol.trim().length > 0 && (r.status === 'LISTED' || r.listingDate)
  );

  const fetched = await mapWithConcurrency(listedWithSymbol.slice(0, 14), 4, async (ipo) => {
    const quote = await getLiveStockQuote({
      symbol: ipo.symbol!,
      range: '1d',
      exchangeHint: ipo.exchange,
      fallbackName: ipo.companyName,
    });
    if (!quote) return null;

    const issuePrice = ipo.priceBand?.high ?? null;
    const ipoGainPct =
      issuePrice !== null && issuePrice > 0
        ? round2(((quote.price - issuePrice) / issuePrice) * 100)
        : null;

    const entry: TopGainerEntry = {
      slug: ipo.slug,
      companyName: ipo.companyName,
      logoUrl: ipo.logoUrl ?? null,
      symbol: quote.displaySymbol,
      exchange: quote.exchange,
      price: quote.price,
      previousClose: quote.previousClose,
      dayChange: quote.change,
      dayChangePct: quote.changePct,
      issuePrice,
      ipoGainPct,
      marketTime: quote.marketTime,
      sparkline: downsample(quote.points.map((p) => p.price), 20),
      sourceProvider: quote.sourceProvider,
      googleFinanceUrl: quote.googleFinanceUrl,
    };
    return entry;
  });

  const valid = fetched.filter((x): x is TopGainerEntry => x !== null);

  const byDay = [...valid]
    .sort((a, b) => b.dayChangePct - a.dayChangePct)
    .slice(0, 6);

  const byIpo = [...valid]
    .filter((x) => x.ipoGainPct !== null)
    .sort((a, b) => (b.ipoGainPct ?? -9999) - (a.ipoGainPct ?? -9999))
    .slice(0, 6);

  const upstoxCount = valid.filter((v) => v.sourceProvider === 'upstox').length;
  const sourceName =
    upstoxCount === valid.length && valid.length > 0
      ? 'Upstox Live (NSE/BSE)'
      : upstoxCount > 0
        ? 'Upstox Live + Yahoo Fallback'
        : 'Yahoo Finance (Delayed NSE/BSE)';

  return {
    byDay,
    byIpo,
    trackedCount: valid.length,
    updatedAt: new Date().toISOString(),
    sourceName,
  };
}

function refreshTopGainersInBackground(): void {
  if (inFlight) return;
  inFlight = computeTopGainers();
  inFlight
    .then((data) => {
      const now = Date.now();
      cached = { data, expiresAt: now + CACHE_TTL_MS, staleUntil: now + STALE_MAX_MS };
    })
    .catch(() => {
      // Keep last valid snapshot if background refresh fails
    })
    .finally(() => {
      inFlight = null;
    });
}

export async function getTopGainersSnapshot(): Promise<TopGainersSnapshot> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }
  // Serve-stale-while-revalidate: return immediately (< 5ms) & update in background
  if (cached && cached.staleUntil > now) {
    refreshTopGainersInBackground();
    return cached.data;
  }
  if (inFlight) return await inFlight;

  inFlight = computeTopGainers();
  try {
    const data = await inFlight;
    const savedAt = Date.now();
    cached = { data, expiresAt: savedAt + CACHE_TTL_MS, staleUntil: savedAt + STALE_MAX_MS };
    return data;
  } finally {
    inFlight = null;
  }
}
