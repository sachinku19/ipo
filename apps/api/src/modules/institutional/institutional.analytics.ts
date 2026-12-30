import type {
  AnchorAllocationDoc,
  AnchorInvestorCategory,
  InstitutionalShareholdingDoc,
  LockInEventDoc,
  LockInHolderCategory,
} from './institutional.model.js';

export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'UNAVAILABLE';

export interface AnchorCategoryBreakdown {
  category: AnchorInvestorCategory;
  investorCount: number;
  investmentAmountCr: number;
  sharesAllocated: number;
  shareOfBookPct: number | null;
}

export interface AnchorSummary {
  investorCount: number;
  totalSharesAllocated: number | null;
  totalInvestmentCr: number | null;
  top3ConcentrationPct: number | null;
  herfindahlIndex: number | null; // 0–1 (higher = more concentrated)
  categoryBreakdown: AnchorCategoryBreakdown[];
}

export interface EnrichedLockInEvent extends Omit<LockInEventDoc, '_id'> {
  id: string;
  daysUntilExpiry: number;
  isExpired: boolean;
  referencePrice: number | null;
  referencePriceSource: 'LIVE_MARKET' | 'ISSUE_PRICE' | 'UNAVAILABLE';
  estimatedOverhangCr: number | null;
  classification: 'ELIGIBLE_TO_SELL_NOT_CONFIRMED_SALE';
}

export interface RiskIndicator {
  id:
    | 'HIGH_UNLOCK_CONCENTRATION'
    | 'SIGNIFICANT_OVERHANG'
    | 'HIGH_INSTITUTIONAL_CONCENTRATION'
    | 'PROMOTER_DILUTION_CHANGE';
  title: string;
  level: RiskLevel;
  metricLabel: string;
  metricValue: number | null;
  thresholdLabel: string;
  explanation: string;
  disclosureNote: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Computes ISO expiry date (YYYY-MM-DD) by adding exact calendar days.
 * Supports arbitrary lock-in durations instead of assuming one fixed period.
 */
export function computeLockInExpiryDate(baseDate: string, lockInDays: number): string {
  const match = baseDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new Error('baseDate must be YYYY-MM-DD');
  }
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  dt.setUTCDate(dt.getUTCDate() + Math.max(1, Math.round(lockInDays)));
  return dt.toISOString().slice(0, 10);
}

/**
 * Standard Indian SEBI-ICDR lock-in duration presets (editable per IPO).
 */
export function getDefaultLockInDays(category: LockInHolderCategory): number {
  switch (category) {
    case 'ANCHOR_30D':
      return 30;
    case 'ANCHOR_90D':
      return 90;
    case 'PRE_IPO_NON_PROMOTER_6M':
      return 180;
    case 'PROMOTER_18M':
      return 548;
    case 'PROMOTER_3Y':
      return 1095;
    case 'OTHER_CUSTOM':
    default:
      return 90;
  }
}

export function daysFromTodayIst(isoDate: string, now: Date = new Date()): number {
  const istToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [ty, tm, td] = istToday.split('-').map(Number);
  const [ey, em, ed] = isoDate.split('-').map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const eUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eUtc - tUtc) / 86_400_000);
}

export function makeAnchorDedupeKey(ipoSlug: string, investorName: string, allocationDate: string): string {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `anc:${norm(ipoSlug)}:${norm(investorName)}:${allocationDate}`;
}

export function makeLockInDedupeKey(ipoSlug: string, holderCategory: string, holderLabel: string, expiryDate: string): string {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `lck:${norm(ipoSlug)}:${norm(holderCategory)}:${norm(holderLabel)}:${expiryDate}`;
}

export function makeShareholdingDedupeKey(ipoSlug: string, periodLabel: string, periodDate: string): string {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `shd:${norm(ipoSlug)}:${norm(periodLabel)}:${periodDate}`;
}

/**
 * Computes anchor book totals, category breakdown, Top-3 share, and HHI concentration.
 * Returns null metrics honestly when amounts are missing (never fabricates zero).
 */
export function computeAnchorSummary(anchors: AnchorAllocationDoc[]): AnchorSummary {
  if (anchors.length === 0) {
    return {
      investorCount: 0,
      totalSharesAllocated: null,
      totalInvestmentCr: null,
      top3ConcentrationPct: null,
      herfindahlIndex: null,
      categoryBreakdown: [],
    };
  }

  let hasAnyShares = false;
  let totalShares = 0;
  let hasAnyAmount = false;
  let totalAmount = 0;

  const byCat = new Map<AnchorInvestorCategory, { count: number; amount: number; shares: number }>();
  const amountsForConc: number[] = [];

  for (const a of anchors) {
    const shares = typeof a.sharesAllocated === 'number' && Number.isFinite(a.sharesAllocated) ? a.sharesAllocated : null;
    const amt = typeof a.investmentAmountCr === 'number' && Number.isFinite(a.investmentAmountCr) ? a.investmentAmountCr : null;
    if (shares !== null) {
      hasAnyShares = true;
      totalShares += shares;
    }
    if (amt !== null) {
      hasAnyAmount = true;
      totalAmount += amt;
      amountsForConc.push(amt);
    }
    const cur = byCat.get(a.category) ?? { count: 0, amount: 0, shares: 0 };
    cur.count += 1;
    cur.amount += amt ?? 0;
    cur.shares += shares ?? 0;
    byCat.set(a.category, cur);
  }

  let top3ConcentrationPct: number | null = null;
  let herfindahlIndex: number | null = null;
  if (hasAnyAmount && totalAmount > 0 && amountsForConc.length > 0) {
    const sorted = [...amountsForConc].sort((x, y) => y - x);
    const top3Sum = sorted.slice(0, 3).reduce((s, v) => s + v, 0);
    top3ConcentrationPct = round2((top3Sum / totalAmount) * 100);
    const hhi = sorted.reduce((s, v) => s + (v / totalAmount) ** 2, 0);
    herfindahlIndex = Math.round(hhi * 1000) / 1000;
  }

  const categoryBreakdown: AnchorCategoryBreakdown[] = Array.from(byCat.entries())
    .map(([category, v]) => ({
      category,
      investorCount: v.count,
      investmentAmountCr: round2(v.amount),
      sharesAllocated: Math.round(v.shares),
      shareOfBookPct: hasAnyAmount && totalAmount > 0 ? round2((v.amount / totalAmount) * 100) : null,
    }))
    .sort((a, b) => b.investmentAmountCr - a.investmentAmountCr);

  return {
    investorCount: anchors.length,
    totalSharesAllocated: hasAnyShares ? Math.round(totalShares) : null,
    totalInvestmentCr: hasAnyAmount ? round2(totalAmount) : null,
    top3ConcentrationPct,
    herfindahlIndex,
    categoryBreakdown,
  };
}

/**
 * Estimates potential rupee selling overhang clearly distinguished from actual selling.
 */
export function enrichLockInEvent(
  doc: LockInEventDoc,
  options: { livePrice?: number | null; now?: Date } = {}
): EnrichedLockInEvent {
  const { livePrice = null, now = new Date() } = options;
  const daysUntilExpiry = daysFromTodayIst(doc.expiryDate, now);

  let referencePrice: number | null = null;
  let referencePriceSource: EnrichedLockInEvent['referencePriceSource'] = 'UNAVAILABLE';

  if (typeof livePrice === 'number' && Number.isFinite(livePrice) && livePrice > 0) {
    referencePrice = livePrice;
    referencePriceSource = 'LIVE_MARKET';
  } else if (typeof doc.issuePriceRef === 'number' && Number.isFinite(doc.issuePriceRef) && doc.issuePriceRef > 0) {
    referencePrice = doc.issuePriceRef;
    referencePriceSource = 'ISSUE_PRICE';
  }

  const pct =
    doc.pctOfOutstandingShares !== null && Number.isFinite(doc.pctOfOutstandingShares)
      ? round2(doc.pctOfOutstandingShares)
      : doc.sharesUnlocking !== null &&
          doc.totalOutstandingShares !== null &&
          doc.totalOutstandingShares > 0
        ? round2((doc.sharesUnlocking / doc.totalOutstandingShares) * 100)
        : null;

  const estimatedOverhangCr =
    doc.sharesUnlocking !== null && referencePrice !== null && doc.sharesUnlocking > 0
      ? round2((doc.sharesUnlocking * referencePrice) / 10_000_000)
      : null;

  const { _id, ...rest } = doc;
  return {
    id: _id,
    ...rest,
    pctOfOutstandingShares: pct,
    daysUntilExpiry,
    isExpired: daysUntilExpiry < 0,
    referencePrice,
    referencePriceSource,
    estimatedOverhangCr,
    classification: 'ELIGIBLE_TO_SELL_NOT_CONFIRMED_SALE',
  };
}

/**
 * Transparent rule-based risk indicators.
 * Strictly distinguishes eligibility to sell from confirmed selling activity.
 */
export function computeRiskIndicators(params: {
  anchorSummary: AnchorSummary;
  lockIns: EnrichedLockInEvent[];
  shareholding: InstitutionalShareholdingDoc[];
  issueSizeCr?: number | null;
}): RiskIndicator[] {
  const { anchorSummary, lockIns, shareholding, issueSizeCr = null } = params;
  const note = 'Unlock expiry indicates legal eligibility to sell only — not confirmed selling activity.';

  // 1. High Share Unlock Concentration
  const upcomingWithPct = lockIns.filter((l) => l.daysUntilExpiry >= -7 && l.pctOfOutstandingShares !== null);
  const maxSingleUnlockPct =
    upcomingWithPct.length > 0 ? Math.max(...upcomingWithPct.map((l) => l.pctOfOutstandingShares ?? 0)) : null;
  const next30dUnlockPct = lockIns
    .filter((l) => l.daysUntilExpiry >= 0 && l.daysUntilExpiry <= 30 && l.pctOfOutstandingShares !== null)
    .reduce((s, l) => s + (l.pctOfOutstandingShares ?? 0), 0);
  const has30dPct = lockIns.some(
    (l) => l.daysUntilExpiry >= 0 && l.daysUntilExpiry <= 30 && l.pctOfOutstandingShares !== null
  );

  let unlockLevel: RiskLevel = 'UNAVAILABLE';
  let unlockVal: number | null = null;
  let unlockExp = 'Share unlock percentages unavailable. Verify share counts from exchange lock-in filings.';
  if (maxSingleUnlockPct !== null || has30dPct) {
    unlockVal = round2(Math.max(maxSingleUnlockPct ?? 0, next30dUnlockPct));
    unlockLevel = unlockVal >= 8 ? 'HIGH' : unlockVal >= 4 ? 'MODERATE' : 'LOW';
    unlockExp = `Peak single/30d window unlock represents ${unlockVal.toFixed(2)}% of total outstanding equity.`;
  }

  // 2. Significant Potential Selling Overhang
  const upcomingOverhangs = lockIns.filter((l) => l.daysUntilExpiry >= 0 && l.estimatedOverhangCr !== null);
  const totalUpcomingOverhang =
    upcomingOverhangs.length > 0
      ? round2(upcomingOverhangs.reduce((s, l) => s + (l.estimatedOverhangCr ?? 0), 0))
      : null;
  const overhangVsIssuePct =
    totalUpcomingOverhang !== null && issueSizeCr && issueSizeCr > 0
      ? round2((totalUpcomingOverhang / issueSizeCr) * 100)
      : null;

  let overhangLevel: RiskLevel = 'UNAVAILABLE';
  let overhangExp = 'Potential overhang cannot be calculated without verified share counts and reference price.';
  if (totalUpcomingOverhang !== null) {
    if (totalUpcomingOverhang >= 250 || (overhangVsIssuePct !== null && overhangVsIssuePct >= 30)) {
      overhangLevel = 'HIGH';
    } else if (totalUpcomingOverhang >= 75 || (overhangVsIssuePct !== null && overhangVsIssuePct >= 12)) {
      overhangLevel = 'MODERATE';
    } else {
      overhangLevel = 'LOW';
    }
    overhangExp = `₹${totalUpcomingOverhang.toLocaleString('en-IN')} Cr of upcoming locked-in shares${
      overhangVsIssuePct !== null ? ` (${overhangVsIssuePct}% of issue size)` : ''
    } become eligible to trade.`;
  }

  // 3. High Institutional Ownership Concentration
  let concLevel: RiskLevel = 'UNAVAILABLE';
  let concExp = 'Anchor allocation amounts unavailable to measure institutional concentration.';
  if (anchorSummary.top3ConcentrationPct !== null) {
    const t3 = anchorSummary.top3ConcentrationPct;
    const hhi = anchorSummary.herfindahlIndex ?? 0;
    concLevel = t3 >= 45 || hhi >= 0.18 ? 'HIGH' : t3 >= 28 || hhi >= 0.1 ? 'MODERATE' : 'LOW';
    concExp = `Top 3 anchors represent ${t3.toFixed(1)}% of tracked anchor allocation (HHI ${hhi.toFixed(3)}).`;
  }

  // 4. Major Changes in Promoter Ownership (Pre-IPO vs Latest)
  const ordered = [...shareholding]
    .filter((s) => s.promoterPct !== null)
    .sort((a, b) => a.periodDate.localeCompare(b.periodDate));
  let promLevel: RiskLevel = 'UNAVAILABLE';
  let promVal: number | null = null;
  let promExp = 'Requires at least two verified promoter shareholding disclosures to compute change.';
  if (ordered.length >= 2) {
    const first = ordered[0].promoterPct ?? 0;
    const latest = ordered[ordered.length - 1].promoterPct ?? 0;
    promVal = round2(latest - first);
    const drop = first - latest;
    promLevel = drop >= 15 ? 'HIGH' : drop >= 7 ? 'MODERATE' : 'LOW';
    promExp = `Promoter holding moved from ${first.toFixed(2)}% (${ordered[0].periodLabel}) to ${latest.toFixed(2)}% (${ordered[ordered.length - 1].periodLabel}).`;
  }

  return [
    {
      id: 'HIGH_UNLOCK_CONCENTRATION',
      title: 'Unlock Concentration',
      level: unlockLevel,
      metricLabel: unlockVal !== null ? `${unlockVal.toFixed(2)}%` : 'Data unavailable',
      metricValue: unlockVal,
      thresholdLabel: 'Moderate ≥ 4% · High ≥ 8% equity',
      explanation: unlockExp,
      disclosureNote: note,
    },
    {
      id: 'SIGNIFICANT_OVERHANG',
      title: 'Potential Selling Overhang',
      level: overhangLevel,
      metricLabel: totalUpcomingOverhang !== null ? `₹${totalUpcomingOverhang.toLocaleString('en-IN')} Cr` : 'Data unavailable',
      metricValue: totalUpcomingOverhang,
      thresholdLabel: 'Moderate ≥ ₹75 Cr · High ≥ ₹250 Cr',
      explanation: overhangExp,
      disclosureNote: note,
    },
    {
      id: 'HIGH_INSTITUTIONAL_CONCENTRATION',
      title: 'Anchor Concentration',
      level: concLevel,
      metricLabel: anchorSummary.top3ConcentrationPct !== null ? `Top 3: ${anchorSummary.top3ConcentrationPct.toFixed(1)}%` : 'Data unavailable',
      metricValue: anchorSummary.top3ConcentrationPct,
      thresholdLabel: 'Moderate ≥ 28% · High ≥ 45% (or HHI ≥ 0.18)',
      explanation: concExp,
      disclosureNote: 'Concentration reflects allocation share across reported institutional investors.',
    },
    {
      id: 'PROMOTER_DILUTION_CHANGE',
      title: 'Promoter Ownership Change',
      level: promLevel,
      metricLabel: promVal !== null ? `${promVal >= 0 ? '+' : ''}${promVal.toFixed(2)} pp` : 'Data unavailable',
      metricValue: promVal,
      thresholdLabel: 'Moderate drop ≥ 7 pp · High drop ≥ 15 pp',
      explanation: promExp,
      disclosureNote: 'Reflects dilution from fresh issue/OFS or disclosed stake changes across filings.',
    },
  ];
}
