import crypto from 'node:crypto';
import { getDatabaseStatus } from '../../database/connection.js';
import { cacheDelete, cacheGetJson, cacheSetJson } from '../../database/redis.js';
import { HttpErrors } from '../../utils/apiError.js';
import { getIpoBySlug, loadAllIpoRecords } from '../ipo/ipo.service.js';
import { loadIpoResearch } from '../ipo-details/ipo-details.service.js';
import { getLiveStockQuote } from '../market/marketQuote.service.js';
import {
  AnchorAllocationModel,
  InstitutionalShareholdingModel,
  LockInEventModel,
  type AnchorAllocationDoc,
  type AnchorInvestorCategory,
  type InstitutionalShareholdingDoc,
  type InstitutionalSourceType,
  type InstitutionalVerificationStatus,
  type LockInEventDoc,
  type LockInHolderCategory,
} from './institutional.model.js';
import {
  computeAnchorSummary,
  computeLockInExpiryDate,
  computeRiskIndicators,
  daysFromTodayIst,
  enrichLockInEvent,
  getDefaultLockInDays,
  makeAnchorDedupeKey,
  makeLockInDedupeKey,
  makeShareholdingDedupeKey,
} from './institutional.analytics.js';

const CACHE_TTL_SEC = 300;
const OVERVIEW_CACHE_KEY = 'ipovista:institutional:overview';
const IPO_CACHE_PREFIX = 'ipovista:institutional:ipo:';

// In-memory fallback stores for offline dev / unit tests only
const memAnchors = new Map<string, AnchorAllocationDoc>();
const memLockIns = new Map<string, LockInEventDoc>();
const memShareholding = new Map<string, InstitutionalShareholdingDoc>();

function isDbConnected(): boolean {
  return getDatabaseStatus().connected;
}

export async function invalidateInstitutionalCache(ipoSlug?: string): Promise<void> {
  const keys = [OVERVIEW_CACHE_KEY];
  if (ipoSlug) keys.push(`${IPO_CACHE_PREFIX}${ipoSlug.toLowerCase()}`);
  await cacheDelete(...keys);
}

function toAnchorDto(doc: AnchorAllocationDoc) {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

function toShareholdingDto(doc: InstitutionalShareholdingDoc) {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

async function fetchAllAnchors(filter: Partial<{ ipoSlug: string; category: AnchorInvestorCategory; verificationStatus: InstitutionalVerificationStatus }> = {}): Promise<AnchorAllocationDoc[]> {
  if (isDbConnected()) {
    const query: Record<string, unknown> = {};
    if (filter.ipoSlug) query.ipoSlug = filter.ipoSlug.toLowerCase();
    if (filter.category) query.category = filter.category;
    if (filter.verificationStatus) query.verificationStatus = filter.verificationStatus;
    return AnchorAllocationModel.find(query).lean<AnchorAllocationDoc[]>();
  }
  return Array.from(memAnchors.values()).filter((a) => {
    if (filter.ipoSlug && a.ipoSlug !== filter.ipoSlug.toLowerCase()) return false;
    if (filter.category && a.category !== filter.category) return false;
    if (filter.verificationStatus && a.verificationStatus !== filter.verificationStatus) return false;
    return true;
  });
}

async function fetchAllLockIns(filter: Partial<{ ipoSlug: string; holderCategory: LockInHolderCategory }> = {}): Promise<LockInEventDoc[]> {
  if (isDbConnected()) {
    const query: Record<string, unknown> = {};
    if (filter.ipoSlug) query.ipoSlug = filter.ipoSlug.toLowerCase();
    if (filter.holderCategory) query.holderCategory = filter.holderCategory;
    return LockInEventModel.find(query).lean<LockInEventDoc[]>();
  }
  return Array.from(memLockIns.values()).filter((l) => {
    if (filter.ipoSlug && l.ipoSlug !== filter.ipoSlug.toLowerCase()) return false;
    if (filter.holderCategory && l.holderCategory !== filter.holderCategory) return false;
    return true;
  });
}

async function fetchShareholdingBySlug(ipoSlug: string): Promise<InstitutionalShareholdingDoc[]> {
  const slug = ipoSlug.toLowerCase();
  if (isDbConnected()) {
    return InstitutionalShareholdingModel.find({ ipoSlug: slug })
      .sort({ periodDate: 1 })
      .lean<InstitutionalShareholdingDoc[]>();
  }
  return Array.from(memShareholding.values())
    .filter((s) => s.ipoSlug === slug)
    .sort((a, b) => a.periodDate.localeCompare(b.periodDate));
}

/**
 * Reuses existing IpoResearchModel shareholding disclosure when no dedicated snapshots exist.
 * Clearly preserves original source attribution and never fabricates FII/DII splits.
 */
async function resolveShareholdingForIpo(ipoSlug: string, companyName: string): Promise<InstitutionalShareholdingDoc[]> {
  const stored = await fetchShareholdingBySlug(ipoSlug);
  if (stored.length > 0) return stored;

  const research = await loadIpoResearch(ipoSlug);
  const rows = research?.shareholding?.breakdown ?? [];
  if (rows.length === 0) return [];

  const findRow = (matcher: (lbl: string) => boolean) => rows.find((r) => matcher(r.label.toLowerCase()));
  const promoter = findRow((l) => l.includes('promoter'));
  const fii = findRow((l) => l.includes('fii') || l.includes('fpi') || l.includes('foreign'));
  const dii = findRow((l) => l.includes('dii') || l.includes('mutual') || l.includes('domestic'));
  const pub = findRow((l) => l.includes('public') || l.includes('retail') || l.includes('other'));

  const srcName = research?.shareholding?.source?.sourceName ?? 'RHP / Research Disclosure';
  const srcUrl = research?.shareholding?.source?.sourceUrl ?? null;
  const ver = research?.shareholding?.source?.verificationStatus ?? 'PENDING_REVIEW';
  const ts = research?.shareholding?.source?.fetchedAt ?? new Date().toISOString();
  const baseDate = ts.slice(0, 10);

  const synthetic: InstitutionalShareholdingDoc[] = [];
  if (rows.some((r) => r.preIpoPct !== null)) {
    synthetic.push({
      _id: `bridge-pre-${ipoSlug}`,
      ipoSlug,
      companyName,
      periodLabel: 'Pre-IPO',
      periodDate: baseDate,
      promoterPct: promoter?.preIpoPct ?? null,
      fiiPct: fii?.preIpoPct ?? null,
      diiPct: dii?.preIpoPct ?? null,
      publicPct: pub?.preIpoPct ?? null,
      otherPct: null,
      sourceName: srcName,
      sourceUrl: srcUrl,
      sourceType: 'rhp-drhp',
      verificationStatus: ver,
      notes: 'Derived from existing IPO shareholding disclosure.',
      dedupeKey: `bridge-pre-${ipoSlug}`,
      createdBy: 'system',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  if (rows.some((r) => r.postIpoPct !== null)) {
    synthetic.push({
      _id: `bridge-post-${ipoSlug}`,
      ipoSlug,
      companyName,
      periodLabel: 'Post-IPO',
      periodDate: baseDate,
      promoterPct: promoter?.postIpoPct ?? null,
      fiiPct: fii?.postIpoPct ?? null,
      diiPct: dii?.postIpoPct ?? null,
      publicPct: pub?.postIpoPct ?? null,
      otherPct: null,
      sourceName: srcName,
      sourceUrl: srcUrl,
      sourceType: 'rhp-drhp',
      verificationStatus: ver,
      notes: 'Derived from existing IPO shareholding disclosure.',
      dedupeKey: `bridge-post-${ipoSlug}`,
      createdBy: 'system',
      createdAt: ts,
      updatedAt: ts,
    });
  }
  return synthetic;
}

export async function getInstitutionalOverview() {
  const cached = await cacheGetJson<Record<string, unknown>>(OVERVIEW_CACHE_KEY);
  if (cached) return cached;

  const [anchors, lockIns, shareholdingCount, ipoData] = await Promise.all([
    fetchAllAnchors(),
    fetchAllLockIns(),
    isDbConnected() ? InstitutionalShareholdingModel.countDocuments() : Promise.resolve(memShareholding.size),
    loadAllIpoRecords(),
  ]);

  const enrichedLockIns = lockIns.map((l) => enrichLockInEvent(l));
  const upcoming30d = enrichedLockIns.filter((l) => l.daysUntilExpiry >= 0 && l.daysUntilExpiry <= 30);
  const upcoming90d = enrichedLockIns.filter((l) => l.daysUntilExpiry >= 0 && l.daysUntilExpiry <= 90);
  const anchorSummary = computeAnchorSummary(anchors);

  const uniqueSlugs = new Set([
    ...anchors.map((a) => a.ipoSlug),
    ...lockIns.map((l) => l.ipoSlug),
  ]);

  const logoBySlug = new Map(ipoData.records.map((r) => [r.slug.toLowerCase(), r.logoUrl ?? null]));

  const nextUnlocks = enrichedLockIns
    .filter((l) => l.daysUntilExpiry >= -3)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
    .slice(0, 8)
    .map((l) => ({ ...l, logoUrl: logoBySlug.get(l.ipoSlug) ?? null }));

  const riskIndicators = computeRiskIndicators({
    anchorSummary,
    lockIns: enrichedLockIns,
    shareholding: [],
    issueSizeCr: null,
  });

  const payload = {
    counts: {
      trackedIpos: uniqueSlugs.size,
      anchorRecords: anchors.length,
      lockInEvents: lockIns.length,
      shareholdingSnapshots: shareholdingCount,
      upcoming30d: upcoming30d.length,
      upcoming90d: upcoming90d.length,
    },
    anchorSummary,
    nextUnlocks,
    riskIndicators,
    dataSources: [
      { name: 'NSE Public Filings & Announcements', url: 'https://www.nseindia.com/companies-listing/corporate-filings-announcements', type: 'exchange-official' },
      { name: 'BSE Corporate Disclosures', url: 'https://www.bseindia.com/corporates/ann.html', type: 'exchange-official' },
      { name: 'SEBI Public Issue Filings (DRHP/RHP)', url: 'https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=3&ssid=15&smid=10', type: 'sebi-filing' },
    ],
    disclosureBanner:
      'Lock-in expiry indicates legal eligibility to sell only — never confirmed selling activity. Missing disclosures are shown as Data unavailable.',
    updatedAt: new Date().toISOString(),
  };

  await cacheSetJson(OVERVIEW_CACHE_KEY, payload, CACHE_TTL_SEC);
  return payload;
}

export async function listAnchorAllocations(params: {
  ipoSlug?: string;
  category?: AnchorInvestorCategory;
  verificationStatus?: InstitutionalVerificationStatus;
  search?: string;
  sortBy?: 'investmentDesc' | 'sharesDesc' | 'dateDesc' | 'nameAsc';
  page: number;
  limit: number;
}) {
  const rows = await fetchAllAnchors({
    ipoSlug: params.ipoSlug,
    category: params.category,
    verificationStatus: params.verificationStatus,
  });

  const q = params.search?.trim().toLowerCase() ?? '';
  const filtered = q
    ? rows.filter(
        (r) =>
          r.investorName.toLowerCase().includes(q) ||
          r.companyName.toLowerCase().includes(q) ||
          r.ipoSlug.includes(q)
      )
    : rows;

  const sorted = [...filtered].sort((a, b) => {
    switch (params.sortBy) {
      case 'sharesDesc':
        return (b.sharesAllocated ?? -1) - (a.sharesAllocated ?? -1);
      case 'dateDesc':
        return b.allocationDate.localeCompare(a.allocationDate);
      case 'nameAsc':
        return a.investorName.localeCompare(b.investorName);
      case 'investmentDesc':
      default:
        return (b.investmentAmountCr ?? -1) - (a.investmentAmountCr ?? -1);
    }
  });

  const total = sorted.length;
  const start = (params.page - 1) * params.limit;
  const items = sorted.slice(start, start + params.limit).map(toAnchorDto);

  return {
    items,
    summary: computeAnchorSummary(filtered),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function listLockInEvents(params: {
  ipoSlug?: string;
  holderCategory?: LockInHolderCategory;
  from?: string;
  to?: string;
  windowDays?: number;
  search?: string;
  page: number;
  limit: number;
}) {
  const [raw, ipoData] = await Promise.all([
    fetchAllLockIns({ ipoSlug: params.ipoSlug, holderCategory: params.holderCategory }),
    loadAllIpoRecords(),
  ]);

  const logoBySlug = new Map(ipoData.records.map((r) => [r.slug.toLowerCase(), r.logoUrl ?? null]));
  const q = params.search?.trim().toLowerCase() ?? '';

  const enriched = raw
    .map((doc) => ({
      ...enrichLockInEvent(doc),
      logoUrl: logoBySlug.get(doc.ipoSlug) ?? null,
    }))
    .filter((ev) => {
      if (q && !ev.companyName.toLowerCase().includes(q) && !ev.holderLabel.toLowerCase().includes(q) && !ev.ipoSlug.includes(q)) {
        return false;
      }
      if (params.from && ev.expiryDate < params.from) return false;
      if (params.to && ev.expiryDate > params.to) return false;
      if (params.windowDays !== undefined) {
        if (ev.daysUntilExpiry < 0 || ev.daysUntilExpiry > params.windowDays) return false;
      }
      return true;
    })
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const total = enriched.length;
  const start = (params.page - 1) * params.limit;
  return {
    items: enriched.slice(start, start + params.limit),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getInstitutionalDossier(slug: string) {
  const normalized = slug.trim().toLowerCase();
  const cacheKey = `${IPO_CACHE_PREFIX}${normalized}`;
  const cached = await cacheGetJson<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const ipo = await getIpoBySlug(normalized);
  const companyName = ipo?.companyName ?? normalized;

  const [anchors, lockIns, shareholding] = await Promise.all([
    fetchAllAnchors({ ipoSlug: normalized }),
    fetchAllLockIns({ ipoSlug: normalized }),
    resolveShareholdingForIpo(normalized, companyName),
  ]);

  let livePrice: number | null = null;
  if (ipo && ipo.status === 'LISTED') {
    const q = await getLiveStockQuote({
      symbol: ipo.symbol ?? ipo.companyName,
      range: '1d',
      exchangeHint: ipo.exchange,
      fallbackName: ipo.companyName,
    });
    livePrice = q?.price ?? null;
  }

  const enrichedLockIns = lockIns
    .map((l) => enrichLockInEvent(l, { livePrice }))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const anchorSummary = computeAnchorSummary(anchors);
  const riskIndicators = computeRiskIndicators({
    anchorSummary,
    lockIns: enrichedLockIns,
    shareholding,
    issueSizeCr: ipo?.issueSize ?? null,
  });

  const payload = {
    ipo: ipo
      ? {
          slug: ipo.slug,
          companyName: ipo.companyName,
          logoUrl: ipo.logoUrl ?? null,
          status: ipo.status,
          category: ipo.category,
          issueSizeCr: ipo.issueSize,
          priceHigh: ipo.priceBand?.high ?? null,
          allotmentDate: ipo.allotmentDate,
          listingDate: ipo.listingDate,
          livePrice,
        }
      : {
          slug: normalized,
          companyName,
          logoUrl: null,
          status: null,
          category: null,
          issueSizeCr: null,
          priceHigh: null,
          allotmentDate: null,
          listingDate: null,
          livePrice: null,
        },
    anchors: anchors
      .sort((a, b) => (b.investmentAmountCr ?? -1) - (a.investmentAmountCr ?? -1))
      .map(toAnchorDto),
    anchorSummary,
    lockIns: enrichedLockIns,
    shareholding: shareholding.map(toShareholdingDto),
    riskIndicators,
    updatedAt: new Date().toISOString(),
  };

  await cacheSetJson(cacheKey, payload, CACHE_TTL_SEC);
  return payload;
}

export async function createAnchorAllocation(
  input: {
    ipoSlug: string;
    companyName?: string;
    investorName: string;
    investorLogoUrl?: string | null;
    category: AnchorInvestorCategory;
    sharesAllocated?: number | null;
    allocationPrice?: number | null;
    investmentAmountCr?: number | null;
    pctOfTotalIssue?: number | null;
    pctOfAnchorBook?: number | null;
    allocationDate: string;
    sourceName: string;
    sourceUrl?: string | null;
    sourceType: InstitutionalSourceType;
    verificationStatus: InstitutionalVerificationStatus;
    notes?: string | null;
  },
  actorId: string
) {
  const slug = input.ipoSlug.trim().toLowerCase();
  const ipo = await getIpoBySlug(slug);
  const companyName = input.companyName?.trim() || ipo?.companyName || slug;

  const computedAmountCr =
    input.investmentAmountCr !== undefined && input.investmentAmountCr !== null
      ? input.investmentAmountCr
      : input.sharesAllocated && input.allocationPrice
        ? Math.round(((input.sharesAllocated * input.allocationPrice) / 10_000_000) * 100) / 100
        : null;

  const computedPctIssue =
    input.pctOfTotalIssue !== undefined && input.pctOfTotalIssue !== null
      ? input.pctOfTotalIssue
      : computedAmountCr !== null && ipo?.issueSize && ipo.issueSize > 0
        ? Math.round((computedAmountCr / ipo.issueSize) * 10000) / 100
        : null;

  const dedupeKey = makeAnchorDedupeKey(slug, input.investorName, input.allocationDate);
  const now = new Date().toISOString();
  const doc: AnchorAllocationDoc = {
    _id: `anc-${crypto.randomUUID().slice(0, 10)}`,
    ipoSlug: slug,
    companyName,
    investorName: input.investorName.trim(),
    investorLogoUrl: input.investorLogoUrl ?? null,
    category: input.category,
    sharesAllocated: input.sharesAllocated ?? null,
    allocationPrice: input.allocationPrice ?? ipo?.priceBand?.high ?? null,
    investmentAmountCr: computedAmountCr,
    pctOfTotalIssue: computedPctIssue,
    pctOfAnchorBook: input.pctOfAnchorBook ?? null,
    allocationDate: input.allocationDate,
    sourceName: input.sourceName.trim(),
    sourceUrl: input.sourceUrl ?? null,
    sourceType: input.sourceType,
    verificationStatus: input.verificationStatus,
    notes: input.notes ?? null,
    dedupeKey,
    createdBy: actorId,
    createdAt: now,
    updatedAt: now,
  };

  if (isDbConnected()) {
    const existing = await AnchorAllocationModel.findOne({ dedupeKey }).lean();
    if (existing) {
      throw HttpErrors.conflict('Duplicate anchor allocation record already exists for this IPO and date.');
    }
    await AnchorAllocationModel.create(doc);
  } else {
    for (const row of memAnchors.values()) {
      if (row.dedupeKey === dedupeKey) {
        throw HttpErrors.conflict('Duplicate anchor allocation record already exists for this IPO and date.');
      }
    }
    memAnchors.set(doc._id, doc);
  }

  await invalidateInstitutionalCache(slug);
  return toAnchorDto(doc);
}

export async function deleteAnchorAllocation(id: string) {
  if (isDbConnected()) {
    const deleted = await AnchorAllocationModel.findByIdAndDelete(id).lean();
    if (!deleted) throw HttpErrors.notFound('Anchor allocation not found.');
    await invalidateInstitutionalCache(deleted.ipoSlug);
    return { deleted: true, ipoSlug: deleted.ipoSlug };
  }
  const existing = memAnchors.get(id);
  if (!existing) throw HttpErrors.notFound('Anchor allocation not found.');
  memAnchors.delete(id);
  await invalidateInstitutionalCache(existing.ipoSlug);
  return { deleted: true, ipoSlug: existing.ipoSlug };
}

export async function createLockInEvent(
  input: {
    ipoSlug: string;
    companyName?: string;
    holderCategory: LockInHolderCategory;
    holderLabel: string;
    lockInDays?: number;
    baseDate: string;
    expiryDate?: string;
    sharesUnlocking?: number | null;
    totalOutstandingShares?: number | null;
    pctOfOutstandingShares?: number | null;
    issuePriceRef?: number | null;
    sourceName: string;
    sourceUrl?: string | null;
    sourceType: InstitutionalSourceType;
    verificationStatus: InstitutionalVerificationStatus;
    notes?: string | null;
  },
  actorId: string
) {
  const slug = input.ipoSlug.trim().toLowerCase();
  const ipo = await getIpoBySlug(slug);
  const companyName = input.companyName?.trim() || ipo?.companyName || slug;

  const lockInDays = input.lockInDays ?? getDefaultLockInDays(input.holderCategory);
  const expiryDate = input.expiryDate ?? computeLockInExpiryDate(input.baseDate, lockInDays);
  const pct =
    input.pctOfOutstandingShares !== undefined && input.pctOfOutstandingShares !== null
      ? input.pctOfOutstandingShares
      : input.sharesUnlocking && input.totalOutstandingShares && input.totalOutstandingShares > 0
        ? Math.round((input.sharesUnlocking / input.totalOutstandingShares) * 10000) / 100
        : null;

  const dedupeKey = makeLockInDedupeKey(slug, input.holderCategory, input.holderLabel, expiryDate);
  const now = new Date().toISOString();
  const doc: LockInEventDoc = {
    _id: `lck-${crypto.randomUUID().slice(0, 10)}`,
    ipoSlug: slug,
    companyName,
    holderCategory: input.holderCategory,
    holderLabel: input.holderLabel.trim(),
    lockInDays,
    baseDate: input.baseDate,
    expiryDate,
    sharesUnlocking: input.sharesUnlocking ?? null,
    totalOutstandingShares: input.totalOutstandingShares ?? null,
    pctOfOutstandingShares: pct,
    issuePriceRef: input.issuePriceRef ?? ipo?.priceBand?.high ?? null,
    sourceName: input.sourceName.trim(),
    sourceUrl: input.sourceUrl ?? null,
    sourceType: input.sourceType,
    verificationStatus: input.verificationStatus,
    notes: input.notes ?? null,
    dedupeKey,
    createdBy: actorId,
    createdAt: now,
    updatedAt: now,
  };

  if (isDbConnected()) {
    const existing = await LockInEventModel.findOne({ dedupeKey }).lean();
    if (existing) {
      throw HttpErrors.conflict('Duplicate lock-in expiry event already exists for this IPO and date.');
    }
    await LockInEventModel.create(doc);
  } else {
    for (const row of memLockIns.values()) {
      if (row.dedupeKey === dedupeKey) {
        throw HttpErrors.conflict('Duplicate lock-in expiry event already exists for this IPO and date.');
      }
    }
    memLockIns.set(doc._id, doc);
  }

  await invalidateInstitutionalCache(slug);
  return enrichLockInEvent(doc);
}

export async function deleteLockInEvent(id: string) {
  if (isDbConnected()) {
    const deleted = await LockInEventModel.findByIdAndDelete(id).lean();
    if (!deleted) throw HttpErrors.notFound('Lock-in event not found.');
    await invalidateInstitutionalCache(deleted.ipoSlug);
    return { deleted: true, ipoSlug: deleted.ipoSlug };
  }
  const existing = memLockIns.get(id);
  if (!existing) throw HttpErrors.notFound('Lock-in event not found.');
  memLockIns.delete(id);
  await invalidateInstitutionalCache(existing.ipoSlug);
  return { deleted: true, ipoSlug: existing.ipoSlug };
}

export async function createShareholdingSnapshot(
  input: {
    ipoSlug: string;
    companyName?: string;
    periodLabel: string;
    periodDate: string;
    promoterPct?: number | null;
    fiiPct?: number | null;
    diiPct?: number | null;
    publicPct?: number | null;
    otherPct?: number | null;
    sourceName: string;
    sourceUrl?: string | null;
    sourceType: InstitutionalSourceType;
    verificationStatus: InstitutionalVerificationStatus;
    notes?: string | null;
  },
  actorId: string
) {
  const slug = input.ipoSlug.trim().toLowerCase();
  const ipo = await getIpoBySlug(slug);
  const companyName = input.companyName?.trim() || ipo?.companyName || slug;

  const dedupeKey = makeShareholdingDedupeKey(slug, input.periodLabel, input.periodDate);
  const now = new Date().toISOString();
  const doc: InstitutionalShareholdingDoc = {
    _id: `shd-${crypto.randomUUID().slice(0, 10)}`,
    ipoSlug: slug,
    companyName,
    periodLabel: input.periodLabel.trim(),
    periodDate: input.periodDate,
    promoterPct: input.promoterPct ?? null,
    fiiPct: input.fiiPct ?? null,
    diiPct: input.diiPct ?? null,
    publicPct: input.publicPct ?? null,
    otherPct: input.otherPct ?? null,
    sourceName: input.sourceName.trim(),
    sourceUrl: input.sourceUrl ?? null,
    sourceType: input.sourceType,
    verificationStatus: input.verificationStatus,
    notes: input.notes ?? null,
    dedupeKey,
    createdBy: actorId,
    createdAt: now,
    updatedAt: now,
  };

  if (isDbConnected()) {
    const existing = await InstitutionalShareholdingModel.findOne({ dedupeKey }).lean();
    if (existing) {
      throw HttpErrors.conflict('Shareholding snapshot already exists for this IPO and period.');
    }
    await InstitutionalShareholdingModel.create(doc);
  } else {
    for (const row of memShareholding.values()) {
      if (row.dedupeKey === dedupeKey) {
        throw HttpErrors.conflict('Shareholding snapshot already exists for this IPO and period.');
      }
    }
    memShareholding.set(doc._id, doc);
  }

  await invalidateInstitutionalCache(slug);
  return toShareholdingDto(doc);
}

export async function deleteShareholdingSnapshot(id: string) {
  if (isDbConnected()) {
    const deleted = await InstitutionalShareholdingModel.findByIdAndDelete(id).lean();
    if (!deleted) throw HttpErrors.notFound('Shareholding snapshot not found.');
    await invalidateInstitutionalCache(deleted.ipoSlug);
    return { deleted: true, ipoSlug: deleted.ipoSlug };
  }
  const existing = memShareholding.get(id);
  if (!existing) throw HttpErrors.notFound('Shareholding snapshot not found.');
  memShareholding.delete(id);
  await invalidateInstitutionalCache(existing.ipoSlug);
  return { deleted: true, ipoSlug: existing.ipoSlug };
}

/**
 * Generates draft SEBI-ICDR lock-in calendar date milestones from a real IPO's allotment/listing date.
 * Strictly leaves share counts blank (null) so zero numbers are ever fabricated.
 */
export async function generateDraftLockInScheduleFromIpo(slug: string, actorId: string) {
  const ipo = await getIpoBySlug(slug);
  if (!ipo) throw HttpErrors.notFound(`IPO "${slug}" not found.`);
  const baseDate = ipo.allotmentDate ?? ipo.listingDate ?? ipo.closeDate;
  if (!baseDate) {
    throw HttpErrors.badRequest('IPO does not have an allotment, listing, or close date disclosed yet.');
  }

  const presets: Array<{ category: LockInHolderCategory; label: string; days: number }> = [
    { category: 'ANCHOR_30D', label: 'Anchor Investors (50% — 30d)', days: 30 },
    { category: 'ANCHOR_90D', label: 'Anchor Investors (50% — 90d)', days: 90 },
    { category: 'PRE_IPO_NON_PROMOTER_6M', label: 'Pre-IPO Non-Promoters (6m)', days: 180 },
    { category: 'PROMOTER_18M', label: 'Promoter Holding (18m)', days: 548 },
    { category: 'PROMOTER_3Y', label: 'Promoter Minimum Contribution (3y)', days: 1095 },
  ];

  const created: unknown[] = [];
  let skipped = 0;
  for (const p of presets) {
    try {
      const ev = await createLockInEvent(
        {
          ipoSlug: ipo.slug,
          companyName: ipo.companyName,
          holderCategory: p.category,
          holderLabel: p.label,
          lockInDays: p.days,
          baseDate,
          sharesUnlocking: null,
          totalOutstandingShares: null,
          pctOfOutstandingShares: null,
          issuePriceRef: ipo.priceBand?.high ?? null,
          sourceName: `SEBI-ICDR Schedule (${ipo.source?.sourceName ?? 'IPO record'})`,
          sourceUrl: ipo.source?.sourceUrl ?? null,
          sourceType: 'sebi-filing',
          verificationStatus: 'PENDING_REVIEW',
          notes: `Calculated from base date ${baseDate}. Enter verified share counts from exchange lock-in filing. Days remaining: ${daysFromTodayIst(computeLockInExpiryDate(baseDate, p.days))}.`,
        },
        actorId
      );
      created.push(ev);
    } catch {
      skipped += 1;
    }
  }

  return { ipoSlug: ipo.slug, baseDate, createdCount: created.length, skippedDuplicates: skipped, created };
}
