import type { IpoCategory, IpoExchange, IpoRecord, IpoStatus } from '@ipovista/shared-types';
import { env } from '../config/env.js';
import { getDatabaseStatus } from '../database/connection.js';
import { invalidateIpoCache } from '../database/redis.js';
import { IpoModel } from '../modules/ipo/ipo.model.js';
import { recordProviderCall } from '../modules/reliability/providerTelemetry.js';
import {
  getUpstoxAuthHealth,
  markUpstoxAuthFailure,
  markUpstoxAuthSuccess,
} from './upstoxMarket.service.js';

export interface UpstoxIpoSummary {
  id?: string;
  slug?: string;
  company_name?: string;
  name?: string;
  symbol?: string | null;
  exchange?: string | null;
  status?: string | null;
  issue_type?: string | null;
  price_start?: number | null;
  price_end?: number | null;
  minimum_price?: number | null;
  maximum_price?: number | null;
  lot_size?: number | null;
  issue_size?: number | null;
  open_date?: string | null;
  close_date?: string | null;
  allotment_date?: string | null;
  refund_date?: string | null;
  credit_to_demat_date?: string | null;
  listing_date?: string | null;
  prospectus_url?: string | null;
  subscription?: {
    total?: number | null;
    qib?: number | null;
    nii?: number | null;
    retail?: number | null;
    employee?: number | null;
    updated_at?: string | null;
  } | null;
}

function toIsoDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

function normalizeExchange(raw?: string | null): IpoExchange {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('nse') && s.includes('bse')) return 'NSE_BSE';
  if (s.includes('bse')) return 'BSE';
  return 'NSE';
}

function normalizeCategory(raw?: string | null): IpoCategory {
  return String(raw ?? '').toLowerCase().includes('sme') ? 'SME' : 'MAINBOARD';
}

function normalizeStatus(raw?: string | null): IpoStatus {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('open') || s.includes('live') || s.includes('active')) return 'OPEN';
  if (s.includes('allot')) return 'ALLOTTED';
  if (s.includes('list')) return 'LISTED';
  if (s.includes('close')) return 'CLOSED';
  if (s.includes('withdraw') || s.includes('cancel')) return 'WITHDRAWN';
  return 'UPCOMING';
}

function normalizeSlug(raw: UpstoxIpoSummary): string | null {
  const base = raw.id || raw.slug || raw.company_name || raw.name;
  if (!base) return null;
  const slug = String(base)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length >= 2 ? slug : null;
}

function normalizeIssueSizeCr(raw?: number | null): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return null;
  // Upstox documents issue_size in INR rupees; convert values >= 1 lakh to INR Crore safely
  if (raw >= 100_000) {
    return Math.round((raw / 10_000_000) * 100) / 100;
  }
  return Math.round(raw * 100) / 100;
}

export function normalizeUpstoxIpo(raw: UpstoxIpoSummary, fetchedAt = new Date().toISOString()): IpoRecord | null {
  const slug = normalizeSlug(raw);
  const companyName = (raw.company_name || raw.name || '').trim();
  if (!slug || !companyName) return null;

  const low = raw.minimum_price ?? raw.price_start ?? null;
  const high = raw.maximum_price ?? raw.price_end ?? null;
  const sub = raw.subscription;

  return {
    id: `upstox-${slug}`,
    name: `${companyName} IPO`,
    slug,
    companyName,
    symbol: raw.symbol ?? null,
    category: normalizeCategory(raw.issue_type),
    exchange: normalizeExchange(raw.exchange),
    logoUrl: null,
    industry: null,
    priceBand:
      typeof low === 'number' || typeof high === 'number'
        ? {
            low: typeof low === 'number' ? low : null,
            high: typeof high === 'number' ? high : null,
            currency: 'INR',
          }
        : null,
    lotSize: typeof raw.lot_size === 'number' && raw.lot_size > 0 ? raw.lot_size : null,
    issueSize: normalizeIssueSizeCr(raw.issue_size),
    freshIssue: null,
    offerForSale: null,
    issueUnit: 'INR_CRORE',
    announcementDate: null,
    openDate: toIsoDate(raw.open_date),
    closeDate: toIsoDate(raw.close_date),
    allotmentDate: toIsoDate(raw.allotment_date),
    dematRefundDate: toIsoDate(raw.credit_to_demat_date ?? raw.refund_date),
    listingDate: toIsoDate(raw.listing_date),
    status: normalizeStatus(raw.status),
    sourceStatus: 'PROVIDER_REPORTED',
    subscriptionSummary:
      sub && (typeof sub.total === 'number' || typeof sub.qib === 'number' || typeof sub.retail === 'number')
        ? {
            total: typeof sub.total === 'number' ? sub.total : null,
            qib: typeof sub.qib === 'number' ? sub.qib : null,
            nii: typeof sub.nii === 'number' ? sub.nii : null,
            retail: typeof sub.retail === 'number' ? sub.retail : null,
            employee: typeof sub.employee === 'number' ? sub.employee : null,
            shareholder: null,
            recordedAt: sub.updated_at ?? fetchedAt,
            sourceName: 'Upstox IPO API',
            verificationStatus: 'VERIFIED',
          }
        : null,
    listingGainPct: null,
    source: {
      provider: 'upstox',
      sourceName: 'Upstox IPO API',
      sourceType: 'authorized-api',
      classification: 'OFFICIAL',
      verificationStatus: 'VERIFIED',
      url: raw.prospectus_url ?? null,
      sourceUrl: raw.prospectus_url ?? null,
      retrievedAt: fetchedAt,
      fetchedAt,
      reportingPeriod: null,
    },
    isDevelopmentFixture: false,
    lastUpdated: fetchedAt,
  };
}

export function getUpstoxConfigStatus() {
  const health = getUpstoxAuthHealth();
  return {
    provider: 'upstox',
    configured: health.configured,
    authState: health.state,
    inCooldown: health.inCooldown,
    cooldownUntil: health.cooldownUntil,
    lastError: health.lastError,
    lastCheckedAt: health.lastCheckedAt,
    instruments: health.instruments,
    apiKeySet: Boolean(env.UPSTOX_API_KEY),
    baseUrl: env.UPSTOX_BASE_URL,
    note: !health.configured
      ? 'UPSTOX_ACCESS_TOKEN is not configured. Live quotes fall back to Yahoo Finance automatically.'
      : health.state === 'EXPIRED'
        ? 'Upstox token expired or rejected (HTTP 401/403). Live quotes automatically fall back to Yahoo Finance until refreshed.'
        : 'Upstox Analytics Tokens stay valid for 1 year (read-only); standard Algo OAuth tokens expire daily at 3:30 AM IST. Auto-fallback to Yahoo Finance is active.',
  };
}

async function fetchUpstoxJson(path: string): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  const startedAt = Date.now();
  try {
    const res = await fetch(`${env.UPSTOX_BASE_URL.replace(/\/+$/, '')}${path}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${env.UPSTOX_ACCESS_TOKEN.trim()}`,
      },
      signal: controller.signal,
    });
    recordProviderCall({
      id: 'upstox-broker',
      name: 'Upstox Live API',
      category: 'Authorized Market Feed',
      ok: res.ok,
      durationMs: Date.now() - startedAt,
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        markUpstoxAuthFailure(res.status, `HTTP ${res.status} for ${path}`);
      }
      throw new Error(`Upstox API returned HTTP ${res.status} for ${path}`);
    }
    markUpstoxAuthSuccess();
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function syncUpstoxIposToMongo(): Promise<{
  fetched: number;
  enriched: number;
  upserted: number;
  errors: string[];
  syncedAt: string;
}> {
  if (!env.UPSTOX_ACCESS_TOKEN) {
    throw new Error('UPSTOX_ACCESS_TOKEN is not configured.');
  }
  if (!getDatabaseStatus().connected) {
    throw new Error('MongoDB must be connected before syncing Upstox IPO records.');
  }

  const syncedAt = new Date().toISOString();
  const listPayload = await fetchUpstoxJson('/ipos');
  const rawList: UpstoxIpoSummary[] = Array.isArray(listPayload?.data) ? listPayload.data : [];

  let enriched = 0;
  let upserted = 0;
  const errors: string[] = [];

  for (const item of rawList.slice(0, 60)) {
    let merged: UpstoxIpoSummary = item;
    const itemId = item.id || item.slug;
    if (itemId) {
      try {
        const detailPayload = await fetchUpstoxJson(`/ipos/${encodeURIComponent(itemId)}`);
        if (detailPayload?.data && typeof detailPayload.data === 'object') {
          merged = { ...item, ...detailPayload.data };
          enriched += 1;
        }
      } catch (err) {
        errors.push(`detail:${itemId}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }

    const normalized = normalizeUpstoxIpo(merged, syncedAt);
    if (!normalized) continue;

    await IpoModel.findOneAndUpdate(
      { slug: normalized.slug },
      { $set: normalized },
      { upsert: true, new: true }
    );
    upserted += 1;
  }

  if (upserted > 0) {
    await invalidateIpoCache();
  }

  return {
    fetched: rawList.length,
    enriched,
    upserted,
    errors: errors.slice(0, 10),
    syncedAt,
  };
}
