import { getDatabaseStatus } from '../../database/connection.js';
import { recordProviderCall } from '../reliability/providerTelemetry.js';
import { IpoModel } from '../ipo/ipo.model.js';
import { GmpObservationModel } from './gmp.model.js';

const ALPHAVE_IPO_URL = 'https://www.alphave.in/ipo';
const CACHE_TTL_MS = 5 * 60_000; // 5 min cache so normal page loads are instant
const MANUAL_REFRESH_COOLDOWN_MS = 20_000; // polite 20s cooldown between live fetches

export interface AlphaveLiveGmpItem {
  externalSlug: string;
  matchedIpoSlug: string | null;
  logoUrl: string | null;
  companyName: string;
  symbol: string | null;
  category: 'MAINBOARD' | 'SME';
  status: 'OPEN' | 'UPCOMING' | 'CLOSED' | 'LISTED';
  openDate: string | null;
  closeDate: string | null;
  listingDate: string | null;
  priceLow: number | null;
  priceHigh: number | null;
  lotSize: number | null;
  minInvestment: number | null;
  issueSizeCr: number | null;
  gmp: number | null;
  gmpImpliedPct: number | null;
  estimatedListingPrice: number | null;
  gmpAsOf: string | null;
  subscriptionTotal: number | null;
  subscriptionQib: number | null;
  subscriptionNii: number | null;
  subscriptionRetail: number | null;
  subscriptionAsOf: string | null;
  listingPrice: number | null;
  currentPrice: number | null;
  registrar: string | null;
  sourceName: 'Alphave';
  sourceUrl: string;
}

export interface AlphaveLiveGmpSnapshot {
  sourceName: 'Alphave';
  sourceUrl: string;
  fetchedAt: string;
  fromCache: boolean;
  cooldownActive: boolean;
  nextRefreshAllowedAt: string;
  syncedNewObservations: number;
  counts: {
    totalInSource: number;
    withGmp: number;
    open: number;
    upcoming: number;
    closed: number;
    listed: number;
    avgOpenGmpPct: number | null;
  };
  items: AlphaveLiveGmpItem[];
}

let cachedSnapshot: AlphaveLiveGmpSnapshot | null = null;
let cachedAtMs = 0;
let inFlightFetch: Promise<AlphaveLiveGmpSnapshot> | null = null;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeStatus(raw: unknown): AlphaveLiveGmpItem['status'] {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'open') return 'OPEN';
  if (s === 'upcoming' || s === 'announced') return 'UPCOMING';
  if (s === 'listed') return 'LISTED';
  return 'CLOSED';
}

function toFiniteNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function baseSlug(slug: string): string {
  return slug.trim().toLowerCase().replace(/-ipo$/, '');
}

/**
 * Extracts the structured IPO array from the publicly allowed Next.js RSC
 * payload embedded in https://www.alphave.in/ipo (robots.txt: Allow: /).
 * Never calls disallowed /api/ or /backend/ paths.
 */
export function parseAlphaveIpoHtml(html: string): any[] {
  const pushRe = /self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g;
  let match: RegExpExecArray | null;

  while ((match = pushRe.exec(html)) !== null) {
    const escaped = match[1];
    if (!escaped.includes('\\"gmpAsOf\\"') || !escaped.includes('\\"priceHigh\\"')) {
      continue;
    }

    // Properly decode the JS string literal without regex guesswork
    let decoded: string;
    try {
      decoded = JSON.parse(`"${escaped}"`) as string;
    } catch {
      continue;
    }

    // Locate the array holding IPO records by finding the first {"slug":"...","name":
    const marker = decoded.indexOf('{"slug":"');
    if (marker < 0) continue;

    let arrStart = decoded.lastIndexOf('[', marker);
    while (arrStart >= 0) {
      // Walk bracket depth respecting strings to find matching ']'
      let depth = 0;
      let inString = false;
      let escaping = false;
      let arrEnd = -1;
      for (let i = arrStart; i < decoded.length; i += 1) {
        const ch = decoded[i];
        if (inString) {
          if (escaping) escaping = false;
          else if (ch === '\\') escaping = true;
          else if (ch === '"') inString = false;
          continue;
        }
        if (ch === '"') inString = true;
        else if (ch === '[') depth += 1;
        else if (ch === ']') {
          depth -= 1;
          if (depth === 0) {
            arrEnd = i;
            break;
          }
        }
      }
      if (arrEnd > arrStart) {
        try {
          const parsed = JSON.parse(decoded.slice(arrStart, arrEnd + 1));
          if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.slug && 'gmp' in parsed[0]) {
            return parsed;
          }
        } catch {
          // Try next outer bracket if needed
        }
      }
      arrStart = decoded.lastIndexOf('[', arrStart - 1);
    }
  }

  return [];
}

async function loadLocalIpoLookup(): Promise<Map<string, { slug: string; id: string; logoUrl: string | null }>> {
  const map = new Map<string, { slug: string; id: string; logoUrl: string | null }>();
  if (!getDatabaseStatus().connected) return map;
  try {
    const docs = await IpoModel.find({}, { slug: 1, logoUrl: 1 }).lean<any[]>();
    for (const d of docs) {
      if (!d.slug) continue;
      const slug = String(d.slug).toLowerCase();
      map.set(baseSlug(slug), {
        slug,
        id: String(d._id),
        logoUrl: d.logoUrl ?? null,
      });
    }
  } catch {
    // Non-fatal: continue without local slug/logo linking
  }
  return map;
}

async function persistNewObservations(
  items: AlphaveLiveGmpItem[],
  localLookup: Map<string, { slug: string; id: string; logoUrl: string | null }>
): Promise<number> {
  if (!getDatabaseStatus().connected) return 0;
  let inserted = 0;
  const now = new Date().toISOString();

  // Only sync active/recent items with valid GMP values into the append-only observations log
  const candidates = items.filter(
    (it) => it.gmp !== null && it.gmpAsOf && (it.status === 'OPEN' || it.status === 'UPCOMING' || it.status === 'CLOSED')
  );
  if (candidates.length === 0) return 0;

  try {
    const ops = candidates.map((it) => {
      const local = localLookup.get(baseSlug(it.externalSlug));
      const ipoSlug = local?.slug ?? `${it.externalSlug}-ipo`;
      const ipoId = local?.id ?? ipoSlug;
      return {
        updateOne: {
          filter: {
            ipoSlug,
            sourceName: 'Alphave',
            observedAt: it.gmpAsOf!,
          },
          update: {
            $setOnInsert: {
              ipoId,
              ipoSlug,
              companyName: it.companyName,
              category: it.category,
              value: it.gmp,
              currency: 'INR',
              sourceName: 'Alphave',
              sourceUrl: it.sourceUrl,
              sourceType: 'unofficial-tracker',
              observedAt: it.gmpAsOf!,
              fetchedAt: now,
              verificationStatus: 'UNVERIFIED',
              confidenceStatus: 'LOW',
              reportingNotes:
                it.gmpImpliedPct !== null
                  ? `Extracted from Alphave (${it.gmpImpliedPct >= 0 ? '+' : ''}${it.gmpImpliedPct}% implied)`
                  : 'Extracted from Alphave public IPO listing',
            },
          },
          upsert: true,
        },
      };
    });
    const res = await GmpObservationModel.bulkWrite(ops, { ordered: false });
    inserted = res.upsertedCount ?? 0;
  } catch (err) {
    console.warn('[alphave] Observation sync skipped:', err instanceof Error ? err.message : 'error');
  }
  return inserted;
}

const STATUS_PRIORITY: Record<AlphaveLiveGmpItem['status'], number> = {
  OPEN: 0,
  UPCOMING: 1,
  CLOSED: 2,
  LISTED: 3,
};

async function fetchAndParseAlphave(): Promise<AlphaveLiveGmpSnapshot> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16_000);
  const startedAt = Date.now();
  let html = '';
  try {
    const res = await fetch(ALPHAVE_IPO_URL, {
      method: 'GET',
      headers: {
        'User-Agent': 'IPOVISTA-Research/1.0 (+https://ipo-roan.vercel.app)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: controller.signal,
    });
    recordProviderCall({
      id: 'alphave-gmp',
      name: 'Alphave Public GMP Feed',
      category: 'Unofficial GMP',
      ok: res.ok,
      durationMs: Date.now() - startedAt,
    });
    if (!res.ok) {
      throw new Error(`Alphave returned HTTP ${res.status}`);
    }
    html = await res.text();
  } catch (err) {
    recordProviderCall({
      id: 'alphave-gmp',
      name: 'Alphave Public GMP Feed',
      category: 'Unofficial GMP',
      ok: false,
      durationMs: Date.now() - startedAt,
    });
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const rawList = parseAlphaveIpoHtml(html);
  if (rawList.length === 0) {
    throw new Error('Could not parse IPO records from Alphave page markup.');
  }

  const localLookup = await loadLocalIpoLookup();
  const nowMs = Date.now();
  const fetchedAt = new Date(nowMs).toISOString();

  const items: AlphaveLiveGmpItem[] = [];
  for (const r of rawList) {
    const extSlug = String(r.slug ?? '').trim();
    const companyName = String(r.name ?? '').trim();
    if (!extSlug || !companyName) continue;

    const category: 'MAINBOARD' | 'SME' =
      String(r.type ?? '').toLowerCase() === 'sme' ? 'SME' : 'MAINBOARD';
    const status = normalizeStatus(r.status);
    const priceLow = toFiniteNumber(r.priceLow);
    const priceHigh = toFiniteNumber(r.priceHigh);
    const lotSize = toFiniteNumber(r.lotSize);
    const gmp = toFiniteNumber(r.gmp);
    let gmpImpliedPct = toFiniteNumber(r.gmpImpliedPct);
    if (gmpImpliedPct === null && gmp !== null && priceHigh !== null && priceHigh > 0) {
      gmpImpliedPct = round2((gmp / priceHigh) * 100);
    }

    const sub = r.subscription && typeof r.subscription === 'object' ? r.subscription : null;
    const localMatch = localLookup.get(baseSlug(extSlug));

    items.push({
      externalSlug: extSlug,
      matchedIpoSlug: localMatch?.slug ?? null,
      logoUrl: localMatch?.logoUrl ?? null,
      companyName,
      symbol: r.symbol ? String(r.symbol).trim() : null,
      category,
      status,
      openDate: r.openDate ? String(r.openDate) : null,
      closeDate: r.closeDate ? String(r.closeDate) : null,
      listingDate: r.listingDate ? String(r.listingDate) : null,
      priceLow,
      priceHigh,
      lotSize,
      minInvestment: priceHigh !== null && lotSize !== null ? round2(priceHigh * lotSize) : null,
      issueSizeCr: toFiniteNumber(r.issueSizeCr),
      gmp: gmp !== null ? round2(gmp) : null,
      gmpImpliedPct: gmpImpliedPct !== null ? round2(gmpImpliedPct) : null,
      estimatedListingPrice: gmp !== null && priceHigh !== null ? round2(priceHigh + gmp) : null,
      gmpAsOf: r.gmpAsOf ? String(r.gmpAsOf) : null,
      subscriptionTotal: sub ? (toFiniteNumber(sub.total) !== null ? round2(toFiniteNumber(sub.total)!) : null) : null,
      subscriptionQib: sub ? (toFiniteNumber(sub.qib) !== null ? round2(toFiniteNumber(sub.qib)!) : null) : null,
      subscriptionNii: sub ? (toFiniteNumber(sub.nii) !== null ? round2(toFiniteNumber(sub.nii)!) : null) : null,
      subscriptionRetail: sub ? (toFiniteNumber(sub.retail) !== null ? round2(toFiniteNumber(sub.retail)!) : null) : null,
      subscriptionAsOf: sub?.asOf ? String(sub.asOf) : null,
      listingPrice: toFiniteNumber(r.listingPrice),
      currentPrice: toFiniteNumber(r.currentPrice),
      registrar: r.registrar ? String(r.registrar) : null,
      sourceName: 'Alphave',
      sourceUrl: `https://www.alphave.in/ipo/${encodeURIComponent(extSlug)}`,
    });
  }

  // Sort: Open -> Upcoming -> Closed -> Listed, newest openDate first within each bucket
  items.sort((a, b) => {
    const pDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;
    return (b.openDate ?? '').localeCompare(a.openDate ?? '');
  });

  // Keep only IPOs that have GMP data OR are Open/Upcoming/Closed (capped sensibly for fast payloads)
  const relevantItems = items.filter(
    (it) => it.status === 'OPEN' || it.status === 'UPCOMING' || it.status === 'CLOSED' || it.gmp !== null
  );

  const openItems = relevantItems.filter((it) => it.status === 'OPEN');
  const openWithGmpPct = openItems
    .map((it) => it.gmpImpliedPct)
    .filter((v): v is number => v !== null);
  const avgOpenGmpPct =
    openWithGmpPct.length > 0
      ? round2(openWithGmpPct.reduce((s, v) => s + v, 0) / openWithGmpPct.length)
      : null;

  const syncedNewObservations = await persistNewObservations(relevantItems, localLookup);

  const snapshot: AlphaveLiveGmpSnapshot = {
    sourceName: 'Alphave',
    sourceUrl: ALPHAVE_IPO_URL,
    fetchedAt,
    fromCache: false,
    cooldownActive: false,
    nextRefreshAllowedAt: new Date(nowMs + MANUAL_REFRESH_COOLDOWN_MS).toISOString(),
    syncedNewObservations,
    counts: {
      totalInSource: items.length,
      withGmp: relevantItems.filter((it) => it.gmp !== null).length,
      open: openItems.length,
      upcoming: relevantItems.filter((it) => it.status === 'UPCOMING').length,
      closed: relevantItems.filter((it) => it.status === 'CLOSED').length,
      listed: relevantItems.filter((it) => it.status === 'LISTED').length,
      avgOpenGmpPct,
    },
    items: relevantItems,
  };

  cachedSnapshot = snapshot;
  cachedAtMs = nowMs;
  return snapshot;
}

export async function getAlphaveLiveGmp(options: { force?: boolean } = {}): Promise<AlphaveLiveGmpSnapshot> {
  const nowMs = Date.now();
  const ageMs = nowMs - cachedAtMs;

  if (cachedSnapshot) {
    if (!options.force && ageMs < CACHE_TTL_MS) {
      return { ...cachedSnapshot, fromCache: true, cooldownActive: false };
    }
    if (options.force && ageMs < MANUAL_REFRESH_COOLDOWN_MS) {
      return {
        ...cachedSnapshot,
        fromCache: true,
        cooldownActive: true,
        nextRefreshAllowedAt: new Date(cachedAtMs + MANUAL_REFRESH_COOLDOWN_MS).toISOString(),
      };
    }
  }

  if (inFlightFetch) {
    return await inFlightFetch;
  }

  inFlightFetch = fetchAndParseAlphave();
  try {
    return await inFlightFetch;
  } catch (err) {
    // Graceful degradation: serve last cached snapshot rather than crashing UI
    if (cachedSnapshot) {
      console.warn('[alphave] Live refresh failed; returning last cached snapshot:', err instanceof Error ? err.message : 'error');
      return { ...cachedSnapshot, fromCache: true, cooldownActive: false };
    }
    throw err;
  } finally {
    inFlightFetch = null;
  }
}
