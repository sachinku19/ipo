import type {
  AvailabilityStatus,
  IpoFilterOptions,
  IpoRecord,
  IpoTabCounts,
  PaginationMeta,
} from '@ipovista/shared-types';
import type { IpoListQuery } from '@ipovista/validation';
import { COMPLIANCE_COPY } from '@ipovista/config';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { cacheGetJson, cacheSetJson, IPO_LIST_CACHE_KEY, onIpoCacheInvalidate } from '../../database/redis.js';
import { loadDevelopmentFixtures } from './fixtures/anjaliLabtech.fixture.js';
import { IpoModel } from './ipo.model.js';
import { deriveIpoStatusFromDates } from './ipo.status.js';
import {
  applyIpoFilters,
  computeFilterOptions,
  computeTabCounts,
  deduplicateIpos,
  sortIpos,
} from './ipo.query.js';

function mapMongoDoc(doc: any): IpoRecord {
  const sourceName = doc.source?.sourceName ?? doc.source?.provider ?? 'unknown';
  const fetchedAt = doc.source?.fetchedAt ?? doc.source?.retrievedAt ?? doc.lastUpdated;
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    companyName: doc.companyName,
    symbol: doc.symbol ?? null,
    category: doc.category,
    exchange: doc.exchange,
    logoUrl: doc.logoUrl ?? null,
    industry: doc.industry ?? null,
    priceBand: doc.priceBand ?? null,
    lotSize: doc.lotSize ?? null,
    issueSize: doc.issueSize ?? null,
    freshIssue: doc.freshIssue ?? null,
    offerForSale: doc.offerForSale ?? null,
    issueUnit: doc.issueUnit ?? 'INR_CRORE',
    announcementDate: doc.announcementDate ?? null,
    openDate: doc.openDate ?? null,
    closeDate: doc.closeDate ?? null,
    allotmentDate: doc.allotmentDate ?? null,
    dematRefundDate: doc.dematRefundDate ?? null,
    listingDate: doc.listingDate ?? null,
    status: deriveIpoStatusFromDates(
      {
        openDate: doc.openDate ?? null,
        closeDate: doc.closeDate ?? null,
        allotmentDate: doc.allotmentDate ?? null,
        listingDate: doc.listingDate ?? null,
      },
      doc.status
    ),
    sourceStatus: doc.sourceStatus ?? 'PROVIDER_REPORTED',
    subscriptionSummary: doc.subscriptionSummary ?? null,
    listingGainPct: doc.listingGainPct ?? null,
    source: {
      provider: doc.source?.provider ?? 'mongodb',
      sourceName,
      sourceType: doc.source?.sourceType ?? 'exchange-official',
      classification: doc.source?.classification ?? 'OFFICIAL',
      verificationStatus: doc.source?.verificationStatus ?? 'PENDING_REVIEW',
      url: doc.source?.url ?? null,
      sourceUrl: doc.source?.sourceUrl ?? doc.source?.url ?? null,
      retrievedAt: doc.source?.retrievedAt ?? fetchedAt,
      fetchedAt,
      reportingPeriod: doc.source?.reportingPeriod ?? null,
    },
    isDevelopmentFixture: Boolean(doc.isDevelopmentFixture),
    lastUpdated: doc.lastUpdated,
  };
}

// Short-TTL L1 in-process cache + in-flight deduplication so bursts and
// Redis-unavailable environments never trigger redundant MongoDB scans.
const L1_IPO_TTL_MS = 30_000;
let l1Cache: { records: IpoRecord[]; expiresAt: number } | null = null;
let l1InFlight: Promise<IpoRecord[]> | null = null;

onIpoCacheInvalidate(() => {
  l1Cache = null;
  l1InFlight = null;
});

export async function loadAllIpoRecords(): Promise<{
  records: IpoRecord[];
  includesDevelopmentFixtures: boolean;
  dbConnected: boolean;
}> {
  const db = getDatabaseStatus();
  let dbRecords: IpoRecord[] = [];
  if (db.connected) {
    if (l1Cache && l1Cache.expiresAt > Date.now()) {
      dbRecords = l1Cache.records;
    } else if (l1InFlight) {
      dbRecords = await l1InFlight;
    } else {
      l1InFlight = (async () => {
        const cached = await cacheGetJson<IpoRecord[]>(IPO_LIST_CACHE_KEY);
        if (cached) {
          l1Cache = { records: cached, expiresAt: Date.now() + L1_IPO_TTL_MS };
          return cached;
        }
        const docs = await IpoModel.find().lean<any[]>();
        const mapped = docs.map(mapMongoDoc);
        l1Cache = { records: mapped, expiresAt: Date.now() + L1_IPO_TTL_MS };
        void cacheSetJson(IPO_LIST_CACHE_KEY, mapped, 60);
        return mapped;
      })();
      try {
        dbRecords = await l1InFlight;
      } finally {
        l1InFlight = null;
      }
    }
  }

  const devFixtures = loadDevelopmentFixtures(env.DEV_FIXTURES_ENABLED);
  const merged = deduplicateIpos([...dbRecords, ...devFixtures]);
  const includesDevelopmentFixtures = merged.some((r) => r.isDevelopmentFixture);

  return {
    records: merged,
    includesDevelopmentFixtures,
    dbConnected: db.connected,
  };
}

export async function listIpos(query: IpoListQuery): Promise<{
  items: IpoRecord[];
  pagination: PaginationMeta;
  tabCounts: IpoTabCounts;
  includesDevelopmentFixtures: boolean;
  dataStatus: AvailabilityStatus;
  notice?: string;
}> {
  const { records, includesDevelopmentFixtures, dbConnected } = await loadAllIpoRecords();

  const tabCounts = computeTabCounts(records);
  const filtered = applyIpoFilters(records, query);
  const sorted = sortIpos(filtered, query.sortBy, query.sortOrder);

  const total = sorted.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  const start = (query.page - 1) * query.limit;
  const items = sorted.slice(start, start + query.limit);

  const dataStatus: AvailabilityStatus =
    records.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE';

  let notice: string | undefined;
  if (!dbConnected && includesDevelopmentFixtures) {
    notice = COMPLIANCE_COPY.fixtureNotice;
  } else if (records.length === 0) {
    notice = COMPLIANCE_COPY.stageTwoNotice;
  }

  return {
    items,
    pagination: { page: query.page, limit: query.limit, total, totalPages },
    tabCounts,
    includesDevelopmentFixtures,
    dataStatus,
    notice,
  };
}

export async function getIpoFilterMetadata(): Promise<IpoFilterOptions> {
  const { records, includesDevelopmentFixtures } = await loadAllIpoRecords();
  return computeFilterOptions(records, includesDevelopmentFixtures);
}

export async function getIpoBySlug(slug: string): Promise<IpoRecord | null> {
  const normalized = slug.trim().toLowerCase();
  if (l1Cache && l1Cache.expiresAt > Date.now()) {
    const hit = l1Cache.records.find((r) => r.slug === normalized);
    if (hit) return hit;
  }
  const db = getDatabaseStatus();
  if (db.connected) {
    const doc = await IpoModel.findOne({ slug: normalized }).lean<any>();
    if (doc) return mapMongoDoc(doc);
  }
  const { records } = await loadAllIpoRecords();
  return records.find((r) => r.slug === normalized) ?? null;
}

export async function getIpoByIdOrSlug(idOrSlug: string): Promise<IpoRecord | null> {
  const { records } = await loadAllIpoRecords();
  return records.find((r) => r.id === idOrSlug || r.slug === idOrSlug) ?? null;
}
