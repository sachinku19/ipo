import type { IpoRecord } from '@ipovista/shared-types';
import type { IpoResearchDoc } from '../ipo-ingestion/ipoResearch.model.js';
import type { ConflictSeverity, PublicTrustStatus } from './reliability.model.js';

export interface ToleranceConfig {
  issueSizeAbsCr: number; // default ₹0.5 Cr
  issueSizePct: number; // default 1.0%
  shareholdingPctPoints: number; // default 0.5 pp
  subscriptionDiffPct: number; // default 5%
  priceDiffPct: number; // default 1%
  gmpStaleHours: number; // default 48h
  ipoStaleDays: number; // default 30d
}

export const DEFAULT_TOLERANCES: ToleranceConfig = {
  issueSizeAbsCr: 0.5,
  issueSizePct: 1.0,
  shareholdingPctPoints: 0.5,
  subscriptionDiffPct: 5.0,
  priceDiffPct: 1.0,
  gmpStaleHours: 48,
  ipoStaleDays: 30,
};

export interface CategoryCompleteness {
  key: string;
  label: string;
  filled: number;
  total: number;
  pct: number;
  missingFields: string[];
}

export interface IpoCompletenessResult {
  slug: string;
  companyName: string;
  status: string;
  category: string;
  overallPct: number;
  categories: CategoryCompleteness[];
  missingFields: string[];
  unverifiedFields: string[];
  lastUpdated: string;
  disclaimer: string;
}

export interface DetectedConflictDraft {
  ipoSlug: string;
  companyName: string;
  fieldName: string;
  ruleCode: string;
  sourceAName: string;
  sourceAValue: string;
  sourceAUrl: string | null;
  sourceBName: string;
  sourceBValue: string;
  sourceBUrl: string | null;
  difference: string;
  differencePct: number | null;
  severity: ConflictSeverity;
  dedupeKey: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function makeConflictDedupeKey(ipoSlug: string, ruleCode: string, fieldName: string): string {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
  return `cnf:${norm(ipoSlug)}:${norm(ruleCode)}:${norm(fieldName)}`;
}

/**
 * Reusable numeric & arithmetic validators with configurable rounding tolerances.
 */
export function validateIssueArithmetic(
  ipo: Pick<IpoRecord, 'issueSize' | 'freshIssue' | 'offerForSale'>,
  tol = DEFAULT_TOLERANCES
): { ok: boolean; diffCr: number | null; diffPct: number | null } {
  if (ipo.issueSize === null || ipo.freshIssue === null || ipo.offerForSale === null) {
    return { ok: true, diffCr: null, diffPct: null };
  }
  const sum = ipo.freshIssue + ipo.offerForSale;
  const diffCr = round2(Math.abs(ipo.issueSize - sum));
  const diffPct = ipo.issueSize > 0 ? round2((diffCr / ipo.issueSize) * 100) : null;
  const withinTol = diffCr <= tol.issueSizeAbsCr || (diffPct !== null && diffPct <= tol.issueSizePct);
  return { ok: withinTol, diffCr, diffPct };
}

export function validateShareholdingTotal(
  parts: Array<number | null | undefined>,
  tol = DEFAULT_TOLERANCES
): { ok: boolean; total: number | null; diffPp: number | null } {
  const clean = parts.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (clean.length < 2) return { ok: true, total: null, diffPp: null };
  const total = round2(clean.reduce((s, v) => s + v, 0));
  const diffPp = round2(Math.abs(100 - total));
  return { ok: diffPp <= tol.shareholdingPctPoints, total, diffPp };
}

export function validatePriceDiscrepancy(
  priceA: number | null | undefined,
  priceB: number | null | undefined,
  tol = DEFAULT_TOLERANCES
): { ok: boolean; diff: number | null; diffPct: number | null } {
  if (!priceA || !priceB || priceA <= 0 || priceB <= 0) {
    return { ok: true, diff: null, diffPct: null };
  }
  const diff = round2(Math.abs(priceA - priceB));
  const diffPct = round2((diff / Math.max(priceA, priceB)) * 100);
  return { ok: diffPct <= tol.priceDiffPct, diff, diffPct };
}

export function validateTimestampFreshness(
  isoTimestamp: string | null | undefined,
  maxAgeHours: number,
  now: Date = new Date()
): { state: 'FRESH' | 'STALE' | 'MISSING'; ageHours: number | null } {
  if (!isoTimestamp) return { state: 'MISSING', ageHours: null };
  const ts = new Date(isoTimestamp).getTime();
  if (Number.isNaN(ts)) return { state: 'MISSING', ageHours: null };
  const ageHours = round1(Math.max(0, (now.getTime() - ts) / 3_600_000));
  return { state: ageHours <= maxAgeHours ? 'FRESH' : 'STALE', ageHours };
}

/**
 * Evaluates IPO-level completeness across all 10 required categories.
 * Clearly distinguishes field presence from factual accuracy.
 */
export function computeIpoCompleteness(params: {
  ipo: IpoRecord;
  research?: IpoResearchDoc | null;
  hasAnchorData?: boolean;
  hasLockInData?: boolean;
}): IpoCompletenessResult {
  const { ipo, research = null, hasAnchorData = false, hasLockInData = false } = params;

  const evalCat = (
    key: string,
    label: string,
    checks: Array<{ field: string; ok: boolean }>
  ): CategoryCompleteness => {
    const filled = checks.filter((c) => c.ok).length;
    const total = checks.length;
    const missingFields = checks.filter((c) => !c.ok).map((c) => c.field);
    return {
      key,
      label,
      filled,
      total,
      pct: total > 0 ? round1((filled / total) * 100) : 0,
      missingFields,
    };
  };

  const finStatements = research?.financialStatements ?? [];
  const categories: CategoryCompleteness[] = [
    evalCat('company', 'Company Info', [
      { field: 'companyName', ok: Boolean(ipo.companyName) },
      { field: 'symbol', ok: Boolean(ipo.symbol) },
      { field: 'industry', ok: Boolean(ipo.industry) },
      { field: 'logoUrl', ok: Boolean(ipo.logoUrl) },
      { field: 'businessOverview', ok: Boolean(research?.companyProfile?.description || research?.companyProfile?.simpleExplanation) },
    ]),
    evalCat('issue', 'Issue Structure', [
      { field: 'priceBand', ok: ipo.priceBand?.high !== null && ipo.priceBand?.high !== undefined },
      { field: 'lotSize', ok: ipo.lotSize !== null },
      { field: 'issueSize', ok: ipo.issueSize !== null },
      { field: 'freshIssue', ok: ipo.freshIssue !== null },
      { field: 'offerForSale', ok: ipo.offerForSale !== null },
    ]),
    evalCat('financials', 'Financials', [
      { field: 'statements>=2', ok: finStatements.length >= 2 },
      { field: 'revenue', ok: finStatements.some((s) => s.revenueFromOperations !== null) },
      { field: 'ebitda', ok: finStatements.some((s) => s.ebitda !== null) },
      { field: 'pat', ok: finStatements.some((s) => s.profitAfterTax !== null) },
      { field: 'eps', ok: finStatements.some((s) => s.eps !== null) },
    ]),
    evalCat('valuation', 'Valuation', [
      { field: 'epsForPe', ok: finStatements.some((s) => s.eps !== null && s.eps > 0) },
      { field: 'upperPrice', ok: Boolean(ipo.priceBand?.high) },
      { field: 'peers', ok: (research?.peers?.length ?? 0) > 0 },
    ]),
    evalCat('subscription', 'Subscription', [
      { field: 'totalSub', ok: ipo.subscriptionSummary?.total !== null && ipo.subscriptionSummary?.total !== undefined },
      { field: 'subSource', ok: Boolean(ipo.subscriptionSummary?.sourceName) },
    ]),
    evalCat('allotment', 'Allotment', [
      { field: 'allotmentDate', ok: Boolean(ipo.allotmentDate) },
      { field: 'registrar', ok: Boolean(research?.registrar) },
    ]),
    evalCat('listing', 'Listing', [
      { field: 'listingDate', ok: Boolean(ipo.listingDate) },
      { field: 'openCloseDates', ok: Boolean(ipo.openDate && ipo.closeDate) },
    ]),
    evalCat('shareholding', 'Shareholding', [
      { field: 'breakdown', ok: (research?.shareholding?.breakdown?.length ?? 0) > 0 },
    ]),
    evalCat('institutional', 'Institutional', [
      { field: 'anchorData', ok: hasAnchorData },
      { field: 'lockInData', ok: hasLockInData },
    ]),
    evalCat('documents', 'Docs & Sources', [
      { field: 'sourceName', ok: Boolean(ipo.source?.sourceName) },
      { field: 'sourceUrlOrDoc', ok: Boolean(ipo.source?.sourceUrl || (research?.documents?.length ?? 0) > 0) },
    ]),
  ];

  const totalFilled = categories.reduce((s, c) => s + c.filled, 0);
  const totalChecks = categories.reduce((s, c) => s + c.total, 0);
  const overallPct = totalChecks > 0 ? round1((totalFilled / totalChecks) * 100) : 0;

  const unverifiedFields: string[] = [];
  if (ipo.source?.verificationStatus !== 'VERIFIED') unverifiedFields.push('coreIpoMetadata');
  if (ipo.subscriptionSummary && ipo.subscriptionSummary.verificationStatus !== 'VERIFIED') {
    unverifiedFields.push('subscriptionSummary');
  }
  if (research?.shareholding?.source && research.shareholding.source.verificationStatus !== 'VERIFIED') {
    unverifiedFields.push('shareholding');
  }

  return {
    slug: ipo.slug,
    companyName: ipo.companyName,
    status: ipo.status,
    category: ipo.category,
    overallPct,
    categories,
    missingFields: categories.flatMap((c) => c.missingFields),
    unverifiedFields,
    lastUpdated: ipo.lastUpdated,
    disclaimer: 'Completeness measures data presence only — a 100% score does not automatically guarantee factual accuracy.',
  };
}

/**
 * Cross-source rule-based conflict detector (never overwrites verified records).
 */
export function detectConflictsForIpo(params: {
  ipo: IpoRecord;
  research?: IpoResearchDoc | null;
  externalSnapshot?: {
    sourceName: string;
    sourceUrl: string | null;
    issueSizeCr: number | null;
    priceHigh: number | null;
    subscriptionTotal: number | null;
    gmpAsOf: string | null;
  } | null;
  tol?: ToleranceConfig;
  now?: Date;
}): DetectedConflictDraft[] {
  const { ipo, research = null, externalSnapshot = null, tol = DEFAULT_TOLERANCES, now = new Date() } = params;
  const conflicts: DetectedConflictDraft[] = [];

  // 1. Fresh Issue + OFS != Total Issue Size
  const arith = validateIssueArithmetic(ipo, tol);
  if (!arith.ok && arith.diffCr !== null) {
    const sum = round2((ipo.freshIssue ?? 0) + (ipo.offerForSale ?? 0));
    conflicts.push({
      ipoSlug: ipo.slug,
      companyName: ipo.companyName,
      fieldName: 'issueSize',
      ruleCode: 'ISSUE_ARITHMETIC_MISMATCH',
      sourceAName: ipo.source?.sourceName ?? 'IPO Record',
      sourceAValue: `Total ₹${ipo.issueSize} Cr`,
      sourceAUrl: ipo.source?.sourceUrl ?? null,
      sourceBName: 'Fresh + OFS Sum',
      sourceBValue: `₹${sum} Cr (Fresh ₹${ipo.freshIssue} + OFS ₹${ipo.offerForSale})`,
      sourceBUrl: null,
      difference: `₹${arith.diffCr} Cr (${arith.diffPct ?? 0}%)`,
      differencePct: arith.diffPct,
      severity: (arith.diffPct ?? 0) >= 5 ? 'HIGH' : 'MEDIUM',
      dedupeKey: makeConflictDedupeKey(ipo.slug, 'ISSUE_ARITHMETIC_MISMATCH', 'issueSize'),
    });
  }

  // 2. Price Band Inverted (low > high)
  if (ipo.priceBand?.low !== null && ipo.priceBand?.low !== undefined && ipo.priceBand?.high !== null && ipo.priceBand?.high !== undefined) {
    if (ipo.priceBand.low > ipo.priceBand.high) {
      conflicts.push({
        ipoSlug: ipo.slug,
        companyName: ipo.companyName,
        fieldName: 'priceBand',
        ruleCode: 'PRICE_BAND_INVERTED',
        sourceAName: ipo.source?.sourceName ?? 'IPO Record',
        sourceAValue: `Low ₹${ipo.priceBand.low}`,
        sourceAUrl: ipo.source?.sourceUrl ?? null,
        sourceBName: 'Validation Rule',
        sourceBValue: `High ₹${ipo.priceBand.high}`,
        sourceBUrl: null,
        difference: `Low exceeds High by ₹${round2(ipo.priceBand.low - ipo.priceBand.high)}`,
        differencePct: null,
        severity: 'CRITICAL',
        dedupeKey: makeConflictDedupeKey(ipo.slug, 'PRICE_BAND_INVERTED', 'priceBand'),
      });
    }
  }

  // 3. Shareholding Total != 100%
  const shRows = research?.shareholding?.breakdown ?? [];
  if (shRows.length >= 2) {
    const preCheck = validateShareholdingTotal(shRows.map((r) => r.preIpoPct), tol);
    if (!preCheck.ok && preCheck.diffPp !== null) {
      conflicts.push({
        ipoSlug: ipo.slug,
        companyName: ipo.companyName,
        fieldName: 'shareholdingPreIpo',
        ruleCode: 'SHAREHOLDING_TOTAL_MISMATCH',
        sourceAName: research?.shareholding?.source?.sourceName ?? 'Shareholding Disclosure',
        sourceAValue: `Sum ${preCheck.total}%`,
        sourceAUrl: research?.shareholding?.source?.sourceUrl ?? null,
        sourceBName: 'Expected Total',
        sourceBValue: '100.00%',
        sourceBUrl: null,
        difference: `${preCheck.diffPp} pp`,
        differencePct: preCheck.diffPp,
        severity: preCheck.diffPp >= 3 ? 'HIGH' : 'MEDIUM',
        dedupeKey: makeConflictDedupeKey(ipo.slug, 'SHAREHOLDING_TOTAL_MISMATCH', 'shareholdingPreIpo'),
      });
    }
    const postCheck = validateShareholdingTotal(shRows.map((r) => r.postIpoPct), tol);
    if (!postCheck.ok && postCheck.diffPp !== null) {
      conflicts.push({
        ipoSlug: ipo.slug,
        companyName: ipo.companyName,
        fieldName: 'shareholdingPostIpo',
        ruleCode: 'SHAREHOLDING_TOTAL_MISMATCH',
        sourceAName: research?.shareholding?.source?.sourceName ?? 'Shareholding Disclosure',
        sourceAValue: `Sum ${postCheck.total}%`,
        sourceAUrl: research?.shareholding?.source?.sourceUrl ?? null,
        sourceBName: 'Expected Total',
        sourceBValue: '100.00%',
        sourceBUrl: null,
        difference: `${postCheck.diffPp} pp`,
        differencePct: postCheck.diffPp,
        severity: postCheck.diffPp >= 3 ? 'HIGH' : 'MEDIUM',
        dedupeKey: makeConflictDedupeKey(ipo.slug, 'SHAREHOLDING_TOTAL_MISMATCH', 'shareholdingPostIpo'),
      });
    }
  }

  // 4. Cross-source comparison against Alphave public snapshot
  if (externalSnapshot) {
    // Price band high mismatch
    const pDiff = validatePriceDiscrepancy(ipo.priceBand?.high, externalSnapshot.priceHigh, tol);
    if (!pDiff.ok && pDiff.diff !== null) {
      conflicts.push({
        ipoSlug: ipo.slug,
        companyName: ipo.companyName,
        fieldName: 'priceBandHigh',
        ruleCode: 'CROSS_SOURCE_PRICE_MISMATCH',
        sourceAName: ipo.source?.sourceName ?? 'IPOVISTA DB',
        sourceAValue: `₹${ipo.priceBand?.high}`,
        sourceAUrl: ipo.source?.sourceUrl ?? null,
        sourceBName: externalSnapshot.sourceName,
        sourceBValue: `₹${externalSnapshot.priceHigh}`,
        sourceBUrl: externalSnapshot.sourceUrl,
        difference: `₹${pDiff.diff} (${pDiff.diffPct}%)`,
        differencePct: pDiff.diffPct,
        severity: (pDiff.diffPct ?? 0) >= 5 ? 'CRITICAL' : 'HIGH',
        dedupeKey: makeConflictDedupeKey(ipo.slug, 'CROSS_SOURCE_PRICE_MISMATCH', 'priceBandHigh'),
      });
    }

    // Issue size mismatch
    if (ipo.issueSize && externalSnapshot.issueSizeCr) {
      const diff = round2(Math.abs(ipo.issueSize - externalSnapshot.issueSizeCr));
      const diffPct = round2((diff / Math.max(ipo.issueSize, externalSnapshot.issueSizeCr)) * 100);
      if (diff > tol.issueSizeAbsCr && diffPct > tol.issueSizePct) {
        conflicts.push({
          ipoSlug: ipo.slug,
          companyName: ipo.companyName,
          fieldName: 'issueSize',
          ruleCode: 'CROSS_SOURCE_ISSUE_SIZE_MISMATCH',
          sourceAName: ipo.source?.sourceName ?? 'IPOVISTA DB',
          sourceAValue: `₹${ipo.issueSize} Cr`,
          sourceAUrl: ipo.source?.sourceUrl ?? null,
          sourceBName: externalSnapshot.sourceName,
          sourceBValue: `₹${externalSnapshot.issueSizeCr} Cr`,
          sourceBUrl: externalSnapshot.sourceUrl,
          difference: `₹${diff} Cr (${diffPct}%)`,
          differencePct: diffPct,
          severity: diffPct >= 10 ? 'HIGH' : 'MEDIUM',
          dedupeKey: makeConflictDedupeKey(ipo.slug, 'CROSS_SOURCE_ISSUE_SIZE_MISMATCH', 'issueSize'),
        });
      }
    }

    // Subscription mismatch
    const subA = ipo.subscriptionSummary?.total;
    const subB = externalSnapshot.subscriptionTotal;
    if (subA && subB && subA > 0 && subB > 0) {
      const diff = round2(Math.abs(subA - subB));
      const diffPct = round2((diff / Math.max(subA, subB)) * 100);
      if (diff >= 0.25 && diffPct > tol.subscriptionDiffPct) {
        conflicts.push({
          ipoSlug: ipo.slug,
          companyName: ipo.companyName,
          fieldName: 'subscriptionTotal',
          ruleCode: 'CROSS_SOURCE_SUBSCRIPTION_MISMATCH',
          sourceAName: ipo.subscriptionSummary?.sourceName ?? 'IPOVISTA DB',
          sourceAValue: `${subA}×`,
          sourceAUrl: null,
          sourceBName: externalSnapshot.sourceName,
          sourceBValue: `${subB}×`,
          sourceBUrl: externalSnapshot.sourceUrl,
          difference: `${diff}× (${diffPct}%)`,
          differencePct: diffPct,
          severity: diffPct >= 20 ? 'HIGH' : 'LOW',
          dedupeKey: makeConflictDedupeKey(ipo.slug, 'CROSS_SOURCE_SUBSCRIPTION_MISMATCH', 'subscriptionTotal'),
        });
      }
    }

    // Stale GMP check for OPEN IPOs
    if (ipo.status === 'OPEN' && externalSnapshot.gmpAsOf) {
      const fresh = validateTimestampFreshness(externalSnapshot.gmpAsOf, tol.gmpStaleHours, now);
      if (fresh.state === 'STALE') {
        conflicts.push({
          ipoSlug: ipo.slug,
          companyName: ipo.companyName,
          fieldName: 'gmpAsOf',
          ruleCode: 'STALE_GMP_OBSERVATION',
          sourceAName: externalSnapshot.sourceName,
          sourceAValue: `Last observed ${fresh.ageHours}h ago`,
          sourceAUrl: externalSnapshot.sourceUrl,
          sourceBName: 'Freshness Threshold',
          sourceBValue: `≤ ${tol.gmpStaleHours}h for OPEN IPOs`,
          sourceBUrl: null,
          difference: `${round1((fresh.ageHours ?? 0) - tol.gmpStaleHours)}h overdue`,
          differencePct: null,
          severity: 'LOW',
          dedupeKey: makeConflictDedupeKey(ipo.slug, 'STALE_GMP_OBSERVATION', 'gmpAsOf'),
        });
      }
    }
  }

  return conflicts;
}

export function derivePublicTrustStatus(params: {
  ipo: IpoRecord;
  unresolvedConflictCount: number;
  completenessPct: number;
  now?: Date;
}): PublicTrustStatus {
  const { ipo, unresolvedConflictCount, completenessPct, now = new Date() } = params;
  if (unresolvedConflictCount > 0) return 'CONFLICTING';

  const freshness = validateTimestampFreshness(
    ipo.lastUpdated,
    DEFAULT_TOLERANCES.ipoStaleDays * 24,
    now
  );
  if (freshness.state === 'STALE' && ipo.status === 'OPEN') return 'STALE';

  if (ipo.source?.verificationStatus === 'VERIFIED' && completenessPct >= 65) return 'VERIFIED';
  if (ipo.source?.verificationStatus === 'VERIFIED' || completenessPct >= 40) return 'PARTIALLY_VERIFIED';
  return 'UNVERIFIED';
}
