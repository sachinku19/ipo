import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { cacheDelete, cacheGetJson, cacheSetJson, getRedisStatus } from '../../database/redis.js';
import { HttpErrors } from '../../utils/apiError.js';
import { getUpstoxAuthHealth } from '../../integrations/upstoxMarket.service.js';
import { getAiProviderStatus } from '../ai-providers/provider.factory.js';
import { REGISTRAR_DIRECTORY } from '../allotment/allotment.routes.js';
import { getAlphaveLiveGmp } from '../gmp/alphave.extractor.js';
import {
  AnchorAllocationModel,
  LockInEventModel,
} from '../institutional/institutional.model.js';
import { getIpoBySlug, loadAllIpoRecords } from '../ipo/ipo.service.js';
import { loadIpoResearch } from '../ipo-details/ipo-details.service.js';
import {
  formatTelemetrySnapshot,
  getFailureHistory,
  type ProviderTelemetrySnapshot,
} from './providerTelemetry.js';
import {
  computeIpoCompleteness,
  DEFAULT_TOLERANCES,
  derivePublicTrustStatus,
  detectConflictsForIpo,
  type IpoCompletenessResult,
} from './reliability.engine.js';
import {
  DataConflictModel,
  DataVerificationHistoryModel,
  type ConflictResolutionStatus,
  type ConflictSeverity,
  type DataConflictDoc,
  type DataVerificationHistoryDoc,
  type ProvenanceClass,
} from './reliability.model.js';

const CACHE_TTL_SEC = 180;
const OVERVIEW_KEY = 'ipovista:reliability:overview';
const SOURCES_KEY = 'ipovista:reliability:sources';
const TRUST_PREFIX = 'ipovista:reliability:trust:';

// In-memory fallback stores for offline dev / automated tests only
const memConflicts = new Map<string, DataConflictDoc>();
const memHistory: DataVerificationHistoryDoc[] = [];

function isDbConnected(): boolean {
  return getDatabaseStatus().connected;
}

export async function invalidateReliabilityCache(ipoSlug?: string): Promise<void> {
  const keys = [OVERVIEW_KEY, SOURCES_KEY];
  if (ipoSlug) keys.push(`${TRUST_PREFIX}${ipoSlug.toLowerCase()}`);
  await cacheDelete(...keys);
}

function toConflictDto(doc: DataConflictDoc) {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

function toHistoryDto(doc: DataVerificationHistoryDoc) {
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

export async function getSourceHealthList(): Promise<ProviderTelemetrySnapshot[]> {
  const cached = await cacheGetJson<ProviderTelemetrySnapshot[]>(SOURCES_KEY);
  if (cached) return cached;

  const db = getDatabaseStatus();
  const redis = getRedisStatus();
  const ai = getAiProviderStatus();

  const sources: ProviderTelemetrySnapshot[] = [
    formatTelemetrySnapshot({
      id: 'mongodb-atlas',
      name: 'MongoDB Atlas',
      category: 'Primary Database',
      configured: db.configured,
      connectedOverride: db.connected,
      note: db.connected ? 'Primary persistent IPO, research & audit storage online.' : 'Not connected.',
    }),
    formatTelemetrySnapshot({
      id: 'upstash-redis',
      name: 'Upstash Redis Cache',
      category: 'Cache & Revocations',
      configured: redis.configured,
      connectedOverride: redis.connected,
      note: redis.connected ? 'Shared cache active.' : 'Graceful in-memory fallback active.',
    }),
    formatTelemetrySnapshot({
      id: 'yahoo-nse-bse',
      name: 'NSE / BSE Quote Feed (Delayed)',
      category: 'Market Prices',
      configured: true,
      note: 'Passive telemetry from live chart lookups (no artificial pings).',
    }),
    formatTelemetrySnapshot({
      id: 'alphave-gmp',
      name: 'Alphave Public GMP Feed',
      category: 'Unofficial GMP',
      configured: env.GMP_MODULE_ENABLED,
      staleAfterHours: 12,
      note: env.GMP_MODULE_ENABLED ? '5m cached public SSR HTML extractor.' : 'Disabled by GMP_MODULE_ENABLED=false.',
    }),
    formatTelemetrySnapshot({
      id: 'ai-llm',
      name: 'AI Research Provider',
      category: 'AI Synthesis',
      configured: ai.configured,
      connectedOverride: ai.configured ? true : undefined,
      note: ai.notice,
    }),
    formatTelemetrySnapshot({
      id: 'sebi-pdf-ingest',
      name: 'SEBI / DRHP PDF Studio',
      category: 'Official Filings',
      configured: true,
      connectedOverride: true,
      note: 'Admin-verified PDF extraction pipeline for RHP/DRHP documents.',
    }),
    formatTelemetrySnapshot({
      id: 'registrar-apis',
      name: 'Registrar Allotment APIs',
      category: 'Allotment',
      configured: false,
      note: `${REGISTRAR_DIRECTORY.length} official registrar portals linked; public JSON APIs not exposed.`,
    }),
    (() => {
      const uh = getUpstoxAuthHealth();
      return formatTelemetrySnapshot({
        id: 'upstox-broker',
        name: 'Upstox Live API',
        category: 'Authorized Market Feed',
        configured: uh.configured,
        note: !uh.configured
          ? 'Optional — add UPSTOX_ACCESS_TOKEN in Render env.'
          : uh.state === 'EXPIRED'
            ? 'Token expired/rejected — auto-fallback to Yahoo active.'
            : uh.state === 'RATE_LIMITED'
              ? 'Rate limited — brief cooldown, fallback active.'
              : `Active (${uh.instruments.nseCount} NSE / ${uh.instruments.bseCount} BSE mapped).`,
      });
    })(),
  ];

  await cacheSetJson(SOURCES_KEY, sources, 60);
  return sources;
}

async function loadAllConflicts(): Promise<DataConflictDoc[]> {
  if (isDbConnected()) {
    return DataConflictModel.find().sort({ detectedAt: -1 }).lean<DataConflictDoc[]>();
  }
  return Array.from(memConflicts.values()).sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
}

async function loadInstitutionalPresence(): Promise<{ anchorSlugs: Set<string>; lockInSlugs: Set<string> }> {
  if (!isDbConnected()) return { anchorSlugs: new Set(), lockInSlugs: new Set() };
  try {
    const [anc, lck] = await Promise.all([
      AnchorAllocationModel.distinct('ipoSlug'),
      LockInEventModel.distinct('ipoSlug'),
    ]);
    return {
      anchorSlugs: new Set(anc.map((s) => String(s).toLowerCase())),
      lockInSlugs: new Set(lck.map((s) => String(s).toLowerCase())),
    };
  } catch {
    return { anchorSlugs: new Set(), lockInSlugs: new Set() };
  }
}

async function computeAllCompleteness(): Promise<IpoCompletenessResult[]> {
  const [{ records }, { anchorSlugs, lockInSlugs }] = await Promise.all([
    loadAllIpoRecords(),
    loadInstitutionalPresence(),
  ]);

  const limited = records.slice(0, 100);
  return Promise.all(
    limited.map(async (ipo) => {
      const research = await loadIpoResearch(ipo.slug);
      return computeIpoCompleteness({
        ipo,
        research,
        hasAnchorData: anchorSlugs.has(ipo.slug.toLowerCase()),
        hasLockInData: lockInSlugs.has(ipo.slug.toLowerCase()),
      });
    })
  );
}

export async function getReliabilityOverview() {
  const cached = await cacheGetJson<Record<string, unknown>>(OVERVIEW_KEY);
  if (cached) return cached;

  const [sources, completeness, conflicts, recentHistory] = await Promise.all([
    getSourceHealthList(),
    computeAllCompleteness(),
    loadAllConflicts(),
    isDbConnected()
      ? DataVerificationHistoryModel.find().sort({ verifiedAt: -1 }).limit(10).lean<DataVerificationHistoryDoc[]>()
      : Promise.resolve(memHistory.slice(0, 10)),
  ]);

  const openConflicts = conflicts.filter((c) => c.status === 'OPEN');
  const staleCount = openConflicts.filter((c) => c.ruleCode === 'STALE_GMP_OBSERVATION').length;
  const avgCompleteness =
    completeness.length > 0
      ? Math.round((completeness.reduce((s, c) => s + c.overallPct, 0) / completeness.length) * 10) / 10
      : 0;

  const operationalCount = sources.filter((s) => s.status === 'OPERATIONAL').length;
  const configuredCount = sources.filter((s) => s.configured).length;
  const availabilityPct = configuredCount > 0 ? Math.round((operationalCount / configuredCount) * 100) : 0;

  // Overall composite health (weighted: 40% source availability, 40% completeness, 20% conflict-free ratio)
  const conflictPenalty = Math.min(20, openConflicts.filter((c) => c.severity === 'HIGH' || c.severity === 'CRITICAL').length * 4);
  const overallHealthScore = Math.max(
    0,
    Math.min(100, Math.round(availabilityPct * 0.4 + avgCompleteness * 0.4 + (20 - conflictPenalty)))
  );

  // Histogram buckets for completeness chart
  const distribution = [
    { bucket: '0–25%', count: completeness.filter((c) => c.overallPct < 25).length },
    { bucket: '25–50%', count: completeness.filter((c) => c.overallPct >= 25 && c.overallPct < 50).length },
    { bucket: '50–75%', count: completeness.filter((c) => c.overallPct >= 50 && c.overallPct < 75).length },
    { bucket: '75–100%', count: completeness.filter((c) => c.overallPct >= 75).length },
  ];

  const payload = {
    overallHealthScore,
    availabilityPct,
    operationalCount,
    configuredCount,
    totalProviders: sources.length,
    avgCompletenessPct: avgCompleteness,
    trackedIpos: completeness.length,
    unresolvedConflicts: openConflicts.length,
    criticalConflicts: openConflicts.filter((c) => c.severity === 'CRITICAL' || c.severity === 'HIGH').length,
    staleRecords: staleCount,
    pendingVerifications: completeness.filter((c) => c.unverifiedFields.length > 0).length,
    distribution,
    failureHistory: getFailureHistory(12),
    sources,
    recentActivity: recentHistory.map((h) => ({
      id: h._id,
      ipoSlug: h.ipoSlug,
      companyName: h.companyName,
      fieldName: h.fieldName,
      action: h.action,
      provenanceClass: h.provenanceClass,
      verifiedAt: h.verifiedAt,
    })),
    disclaimer: 'Completeness measures field presence only — not factual accuracy. Sources are monitored passively.',
    updatedAt: new Date().toISOString(),
  };

  await cacheSetJson(OVERVIEW_KEY, payload, CACHE_TTL_SEC);
  return payload;
}

export async function listCompletenessScores(params: {
  search?: string;
  minScore?: number;
  maxScore?: number;
  category?: string;
  sortBy?: 'scoreDesc' | 'scoreAsc' | 'nameAsc';
  page: number;
  limit: number;
}) {
  const all = await computeAllCompleteness();
  const q = params.search?.trim().toLowerCase() ?? '';
  const filtered = all.filter((item) => {
    if (q && !item.companyName.toLowerCase().includes(q) && !item.slug.includes(q)) return false;
    if (params.category && item.category !== params.category) return false;
    if (params.minScore !== undefined && item.overallPct < params.minScore) return false;
    if (params.maxScore !== undefined && item.overallPct > params.maxScore) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (params.sortBy === 'scoreAsc') return a.overallPct - b.overallPct;
    if (params.sortBy === 'nameAsc') return a.companyName.localeCompare(b.companyName);
    return b.overallPct - a.overallPct;
  });

  const total = sorted.length;
  const start = (params.page - 1) * params.limit;
  return {
    items: sorted.slice(start, start + params.limit),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getPublicTrustForIpo(slug: string) {
  const normalized = slug.trim().toLowerCase();
  const key = `${TRUST_PREFIX}${normalized}`;
  const cached = await cacheGetJson<Record<string, unknown>>(key);
  if (cached) return cached;

  const ipo = await getIpoBySlug(normalized);
  if (!ipo) throw HttpErrors.notFound(`IPO "${slug}" not found.`);

  const [research, { anchorSlugs, lockInSlugs }, conflicts] = await Promise.all([
    loadIpoResearch(normalized),
    loadInstitutionalPresence(),
    isDbConnected()
      ? DataConflictModel.find({ ipoSlug: normalized, status: 'OPEN' }).lean<DataConflictDoc[]>()
      : Promise.resolve(Array.from(memConflicts.values()).filter((c) => c.ipoSlug === normalized && c.status === 'OPEN')),
  ]);

  const comp = computeIpoCompleteness({
    ipo,
    research,
    hasAnchorData: anchorSlugs.has(normalized),
    hasLockInData: lockInSlugs.has(normalized),
  });

  const status = derivePublicTrustStatus({
    ipo,
    unresolvedConflictCount: conflicts.length,
    completenessPct: comp.overallPct,
  });

  const sources: Array<{
    name: string;
    url: string | null;
    classification: ProvenanceClass;
    verificationStatus: string;
    retrievedAt: string | null;
  }> = [
    {
      name: ipo.source?.sourceName ?? 'IPO Record',
      url: ipo.source?.sourceUrl ?? null,
      classification: ipo.source?.classification === 'OFFICIAL' ? 'OFFICIAL' : ipo.source?.classification === 'UNOFFICIAL_OBSERVATION' ? 'UNOFFICIAL' : 'SECONDARY',
      verificationStatus: ipo.source?.verificationStatus ?? 'UNVERIFIED',
      retrievedAt: ipo.source?.retrievedAt ?? ipo.lastUpdated,
    },
  ];
  if (ipo.subscriptionSummary?.sourceName) {
    sources.push({
      name: ipo.subscriptionSummary.sourceName,
      url: null,
      classification: ipo.subscriptionSummary.verificationStatus === 'VERIFIED' ? 'OFFICIAL' : 'SECONDARY',
      verificationStatus: ipo.subscriptionSummary.verificationStatus,
      retrievedAt: ipo.subscriptionSummary.recordedAt ?? null,
    });
  }

  const payload = {
    slug: ipo.slug,
    companyName: ipo.companyName,
    trustStatus: status,
    completenessPct: comp.overallPct,
    unresolvedConflicts: conflicts.length,
    missingFieldCount: comp.missingFields.length,
    lastUpdated: ipo.lastUpdated,
    sources,
    disclaimer: comp.disclaimer,
  };

  await cacheSetJson(key, payload, CACHE_TTL_SEC);
  return payload;
}

export async function runValidationAndConflictScan(options: { includeExternalGmp?: boolean } = {}) {
  const { records } = await loadAllIpoRecords();
  const externalBySlug = new Map<
    string,
    {
      sourceName: string;
      sourceUrl: string | null;
      issueSizeCr: number | null;
      priceHigh: number | null;
      subscriptionTotal: number | null;
      gmpAsOf: string | null;
    }
  >();

  // Reuse already-cached Alphave snapshot without forcing artificial external requests
  if (options.includeExternalGmp && env.GMP_MODULE_ENABLED) {
    try {
      const live = await getAlphaveLiveGmp({ force: false });
      for (const item of live.items) {
        if (item.matchedIpoSlug) {
          externalBySlug.set(item.matchedIpoSlug.toLowerCase(), {
            sourceName: item.sourceName,
            sourceUrl: item.sourceUrl,
            issueSizeCr: item.issueSizeCr,
            priceHigh: item.priceHigh,
            subscriptionTotal: item.subscriptionTotal,
            gmpAsOf: item.gmpAsOf,
          });
        }
      }
    } catch {
      // Never fail entire reliability scan if external feed is unreachable
    }
  }

  const now = new Date().toISOString();
  let newConflicts = 0;
  let skippedDuplicates = 0;
  let scannedIpos = 0;

  for (const ipo of records.slice(0, 100)) {
    scannedIpos += 1;
    const research = await loadIpoResearch(ipo.slug);
    const detected = detectConflictsForIpo({
      ipo,
      research,
      externalSnapshot: externalBySlug.get(ipo.slug.toLowerCase()) ?? null,
      tol: DEFAULT_TOLERANCES,
    });

    for (const draft of detected) {
      const doc: DataConflictDoc = {
        _id: `cnf-${crypto.randomUUID().slice(0, 10)}`,
        ...draft,
        status: 'OPEN',
        verificationNotes: null,
        previousResolution: null,
        detectedAt: now,
        resolvedBy: null,
        resolvedAt: null,
        updatedAt: now,
      };
      if (isDbConnected()) {
        const exists = await DataConflictModel.findOne({ dedupeKey: draft.dedupeKey }).lean();
        if (exists) {
          skippedDuplicates += 1;
          continue;
        }
        await DataConflictModel.create(doc);
        newConflicts += 1;
      } else {
        let dup = false;
        for (const c of memConflicts.values()) {
          if (c.dedupeKey === draft.dedupeKey) {
            dup = true;
            break;
          }
        }
        if (dup) {
          skippedDuplicates += 1;
        } else {
          memConflicts.set(doc._id, doc);
          newConflicts += 1;
        }
      }
    }
  }

  await invalidateReliabilityCache();
  return { scannedIpos, newConflicts, skippedDuplicates, scannedAt: now };
}

export async function listConflicts(params: {
  severity?: ConflictSeverity;
  status?: ConflictResolutionStatus;
  ipoSlug?: string;
  search?: string;
  page: number;
  limit: number;
}) {
  const all = await loadAllConflicts();
  const q = params.search?.trim().toLowerCase() ?? '';
  const filtered = all.filter((c) => {
    if (params.severity && c.severity !== params.severity) return false;
    if (params.status && c.status !== params.status) return false;
    if (params.ipoSlug && c.ipoSlug !== params.ipoSlug.toLowerCase()) return false;
    if (q && !c.companyName.toLowerCase().includes(q) && !c.fieldName.toLowerCase().includes(q) && !c.ruleCode.toLowerCase().includes(q)) return false;
    return true;
  });

  const total = filtered.length;
  const start = (params.page - 1) * params.limit;
  return {
    items: filtered.slice(start, start + params.limit).map(toConflictDto),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function resolveConflictRecord(
  id: string,
  input: {
    decision: 'APPROVED_A' | 'APPROVED_B' | 'REJECTED' | 'RESOLVED_MANUAL';
    notes?: string | null;
  },
  actor: { id: string; role: string }
) {
  const now = new Date().toISOString();
  const record = isDbConnected()
    ? await DataConflictModel.findById(id).lean<DataConflictDoc>()
    : memConflicts.get(id) ?? null;
  if (!record) throw HttpErrors.notFound('Conflict record not found.');

  const prevSnapshot = {
    status: record.status,
    resolvedBy: record.resolvedBy,
    resolvedAt: record.resolvedAt,
    verificationNotes: record.verificationNotes,
  };

  const updated: DataConflictDoc = {
    ...record,
    previousResolution: prevSnapshot,
    status: input.decision,
    verificationNotes: input.notes?.trim() || null,
    resolvedBy: actor.id,
    resolvedAt: now,
    updatedAt: now,
  };

  if (isDbConnected()) {
    await DataConflictModel.findByIdAndUpdate(id, { $set: updated });
  } else {
    memConflicts.set(id, updated);
  }

  const histDoc: DataVerificationHistoryDoc = {
    _id: `ver-${crypto.randomUUID().slice(0, 10)}`,
    ipoSlug: record.ipoSlug,
    companyName: record.companyName,
    fieldName: record.fieldName,
    action: input.decision,
    selectedValue:
      input.decision === 'APPROVED_A'
        ? record.sourceAValue
        : input.decision === 'APPROVED_B'
          ? record.sourceBValue
          : null,
    sourceName: input.decision === 'APPROVED_B' ? record.sourceBName : record.sourceAName,
    sourceUrl: input.decision === 'APPROVED_B' ? record.sourceBUrl : record.sourceAUrl,
    provenanceClass: input.decision === 'REJECTED' ? 'UNVERIFIED' : 'MANUAL_VERIFIED',
    confidenceLevel: input.decision === 'REJECTED' ? 'LOW' : 'HIGH',
    verificationNotes: input.notes?.trim() || null,
    actorId: actor.id,
    actorRole: actor.role,
    verifiedAt: now,
  };
  if (isDbConnected()) {
    await DataVerificationHistoryModel.create(histDoc);
  } else {
    memHistory.unshift(histDoc);
  }

  await invalidateReliabilityCache(record.ipoSlug);
  return { conflict: toConflictDto(updated), previous: prevSnapshot, history: toHistoryDto(histDoc) };
}

export async function rollbackConflictRecord(id: string, actor: { id: string; role: string }) {
  const now = new Date().toISOString();
  const record = isDbConnected()
    ? await DataConflictModel.findById(id).lean<DataConflictDoc>()
    : memConflicts.get(id) ?? null;
  if (!record) throw HttpErrors.notFound('Conflict record not found.');

  const targetStatus: ConflictResolutionStatus = record.previousResolution?.status ?? 'OPEN';
  const updated: DataConflictDoc = {
    ...record,
    status: targetStatus,
    resolvedBy: record.previousResolution?.resolvedBy ?? null,
    resolvedAt: record.previousResolution?.resolvedAt ?? null,
    verificationNotes: record.previousResolution?.verificationNotes ?? null,
    previousResolution: null,
    updatedAt: now,
  };

  if (isDbConnected()) {
    await DataConflictModel.findByIdAndUpdate(id, { $set: updated });
  } else {
    memConflicts.set(id, updated);
  }

  const histDoc: DataVerificationHistoryDoc = {
    _id: `ver-${crypto.randomUUID().slice(0, 10)}`,
    ipoSlug: record.ipoSlug,
    companyName: record.companyName,
    fieldName: record.fieldName,
    action: 'ROLLBACK',
    selectedValue: null,
    sourceName: record.sourceAName,
    sourceUrl: record.sourceAUrl,
    provenanceClass: 'CONFLICTING',
    confidenceLevel: 'LOW',
    verificationNotes: `Rolled back to ${targetStatus}.`,
    actorId: actor.id,
    actorRole: actor.role,
    verifiedAt: now,
  };
  if (isDbConnected()) {
    await DataVerificationHistoryModel.create(histDoc);
  } else {
    memHistory.unshift(histDoc);
  }

  await invalidateReliabilityCache(record.ipoSlug);
  return toConflictDto(updated);
}

export async function listVerificationHistory(page: number, limit: number) {
  if (isDbConnected()) {
    const [total, docs] = await Promise.all([
      DataVerificationHistoryModel.countDocuments(),
      DataVerificationHistoryModel.find()
        .sort({ verifiedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean<DataVerificationHistoryDoc[]>(),
    ]);
    return {
      items: docs.map(toHistoryDto),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }
  const total = memHistory.length;
  const start = (page - 1) * limit;
  return {
    items: memHistory.slice(start, start + limit).map(toHistoryDto),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}
