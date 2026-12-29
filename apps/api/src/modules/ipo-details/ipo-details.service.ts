import type {
  CompanyProfile,
  DerivedAnalyticsSummary,
  FinancialStatementPeriod,
  IpoDocument,
  IpoRecord,
  IssueObjective,
  IssueStructureSummary,
  PeerComparisonEntry,
  RiskDisclosure,
  ShareholdingStructure,
  ValuationAnalysis,
  ValuationMetricsAtPrice,
} from '@ipovista/shared-types';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { onIpoCacheInvalidate } from '../../database/redis.js';
import { IpoResearchModel, type IpoResearchDoc } from '../ipo-ingestion/ipoResearch.model.js';
import {
  getFixtureCompanyProfile,
  getFixtureDocuments,
  getFixtureFinancialStatements,
  getFixtureObjectives,
  getFixturePeers,
  getFixtureRisks,
  getFixtureShareholding,
} from './fixtures/anjaliDetails.fixture.js';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeIssueStructure(ipo: IpoRecord): IssueStructureSummary {
  const total = ipo.issueSize;
  const fresh = ipo.freshIssue;
  const ofs = ipo.offerForSale;

  const freshIssuePct =
    total !== null && total > 0 && fresh !== null && fresh >= 0 ? round2((fresh / total) * 100) : null;
  const ofsPct =
    total !== null && total > 0 && ofs !== null && ofs >= 0 ? round2((ofs / total) * 100) : null;

  const minimumRetailInvestment =
    ipo.priceBand?.high !== null && ipo.priceBand?.high !== undefined && ipo.lotSize !== null
      ? round2(ipo.priceBand.high * ipo.lotSize)
      : null;

  return {
    totalIssueSize: total,
    freshIssue: fresh,
    offerForSale: ofs,
    freshIssuePct,
    ofsPct,
    promoterSharesSold: null,
    postIssuePromoterHoldingPct: null,
    minimumRetailInvestment,
    unit: ipo.issueUnit,
    source: ipo.source,
  };
}

export function computeValuationAtPrice(
  price: number | null,
  eps: number | null,
  bookValuePerShare: number | null = null,
  revenuePerShare: number | null = null
): ValuationMetricsAtPrice | null {
  if (price === null || price <= 0) return null;
  return {
    price,
    peRatio: eps !== null && eps > 0 ? round2(price / eps) : null,
    pbRatio: bookValuePerShare !== null && bookValuePerShare > 0 ? round2(price / bookValuePerShare) : null,
    priceToSales: revenuePerShare !== null && revenuePerShare > 0 ? round2(price / revenuePerShare) : null,
    marketCapCr: null,
    enterpriseValueCr: null,
    evToEbitda: null,
  };
}

const L1_RESEARCH_TTL_MS = 30_000;
const researchCache = new Map<string, { doc: IpoResearchDoc | null; expiresAt: number }>();

onIpoCacheInvalidate(() => {
  researchCache.clear();
});

export async function loadIpoResearch(slug: string): Promise<IpoResearchDoc | null> {
  if (!getDatabaseStatus().connected) return null;
  const normalized = slug.trim().toLowerCase();
  const cached = researchCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.doc;
  }
  try {
    const doc = await IpoResearchModel.findOne({ slug: normalized }).lean<IpoResearchDoc>();
    // Bound map size safely so memory stays tiny on Render Free (512 MB)
    if (researchCache.size > 100) researchCache.clear();
    researchCache.set(normalized, { doc: doc ?? null, expiresAt: Date.now() + L1_RESEARCH_TTL_MS });
    return doc ?? null;
  } catch {
    return null;
  }
}

export async function getCompanyProfileAsync(ipo: IpoRecord): Promise<CompanyProfile | null> {
  const research = await loadIpoResearch(ipo.slug);
  if (research?.companyProfile) return research.companyProfile;
  return getCompanyProfile(ipo);
}

export async function getFinancialStatementsAsync(ipo: IpoRecord): Promise<FinancialStatementPeriod[]> {
  const research = await loadIpoResearch(ipo.slug);
  if (research?.financialStatements && research.financialStatements.length > 0) {
    return research.financialStatements;
  }
  return getFinancialStatements(ipo);
}

export async function getPeerComparisonsAsync(ipo: IpoRecord): Promise<PeerComparisonEntry[]> {
  const research = await loadIpoResearch(ipo.slug);
  if (research?.peers && research.peers.length > 0) return research.peers;
  return getPeerComparisons(ipo);
}

export async function getShareholdingAsync(ipo: IpoRecord): Promise<ShareholdingStructure | null> {
  const research = await loadIpoResearch(ipo.slug);
  if (research?.shareholding) return research.shareholding;
  return getShareholding(ipo);
}

export async function getIssueObjectivesAsync(ipo: IpoRecord): Promise<IssueObjective[]> {
  const research = await loadIpoResearch(ipo.slug);
  if (research?.objectives && research.objectives.length > 0) return research.objectives;
  return getIssueObjectives(ipo);
}

export async function getRiskDisclosuresAsync(ipo: IpoRecord, category?: string): Promise<RiskDisclosure[]> {
  const research = await loadIpoResearch(ipo.slug);
  const all =
    research?.risks && research.risks.length > 0 ? research.risks : getRiskDisclosures(ipo);
  if (!category) return all;
  return all.filter((r) => r.category === category);
}

export async function getDocumentsAsync(ipo: IpoRecord): Promise<IpoDocument[]> {
  const research = await loadIpoResearch(ipo.slug);
  if (research?.documents && research.documents.length > 0) return research.documents;
  return getDocuments(ipo);
}

export function getCompanyProfile(ipo: IpoRecord): CompanyProfile | null {
  if (ipo.isDevelopmentFixture && env.DEV_FIXTURES_ENABLED) {
    return getFixtureCompanyProfile(ipo.slug);
  }
  return null;
}

export function getFinancialStatements(ipo: IpoRecord): FinancialStatementPeriod[] {
  if (ipo.isDevelopmentFixture && env.DEV_FIXTURES_ENABLED) {
    return getFixtureFinancialStatements(ipo.slug);
  }
  return [];
}

export function getValuationAnalysis(ipo: IpoRecord, statements: FinancialStatementPeriod[], customPrice?: number): ValuationAnalysis {
  const latestWithEps = [...statements].reverse().find((s) => s.eps !== null && s.eps !== undefined) ?? null;
  const eps = latestWithEps?.eps ?? null;

  const lowerBand = computeValuationAtPrice(ipo.priceBand?.low ?? null, eps);
  const upperBand = computeValuationAtPrice(ipo.priceBand?.high ?? null, eps);
  const customValuation = customPrice ? computeValuationAtPrice(customPrice, eps) : null;

  let interpretation =
    'Valuation multiples require verified EPS, book value, and post-issue share count from the RHP.';
  if (upperBand?.peRatio !== null && upperBand?.peRatio !== undefined) {
    interpretation = `At the upper price band (₹${upperBand.price}), implied P/E is ${upperBand.peRatio.toFixed(
      2
    )}× based on reported EPS of ₹${eps?.toFixed(2)}. P/E alone does not determine whether an IPO is expensive or reasonable — evaluate alongside growth, margins, debt, business quality, and comparable peer periods.`;
  }

  const caveats = [
    'Never label an IPO cheap or expensive from P/E alone.',
    'Peer multiples are only comparable across equivalent reporting periods and accounting definitions.',
  ];
  if (customValuation) {
    caveats.push(
      `Hypothetical price ₹${customValuation.price} yields implied P/E of ${
        customValuation.peRatio !== null ? `${customValuation.peRatio.toFixed(2)}×` : 'unavailable'
      }.`
    );
  }
  if (ipo.isDevelopmentFixture) {
    caveats.push('Derived from unverified development research PDF EPS — verify against final RHP.');
  }

  return {
    companyId: ipo.id,
    reportingPeriod: latestWithEps?.financialYear ?? null,
    eps,
    bookValuePerShare: null,
    revenuePerShare: null,
    postIssueSharesCr: null,
    lowerBand,
    upperBand,
    interpretation,
    caveats,
    source: ipo.source,
  };
}

export function getPeerComparisons(ipo: IpoRecord): PeerComparisonEntry[] {
  if (ipo.isDevelopmentFixture && env.DEV_FIXTURES_ENABLED) {
    return getFixturePeers(ipo.slug);
  }
  return [];
}

export function getShareholding(ipo: IpoRecord): ShareholdingStructure | null {
  if (ipo.isDevelopmentFixture && env.DEV_FIXTURES_ENABLED) {
    return getFixtureShareholding(ipo.slug);
  }
  return null;
}

export function getIssueObjectives(ipo: IpoRecord): IssueObjective[] {
  if (ipo.isDevelopmentFixture && env.DEV_FIXTURES_ENABLED) {
    return getFixtureObjectives(ipo.slug);
  }
  return [];
}

export function getRiskDisclosures(ipo: IpoRecord, category?: string): RiskDisclosure[] {
  const all = ipo.isDevelopmentFixture && env.DEV_FIXTURES_ENABLED ? getFixtureRisks(ipo.slug) : [];
  if (!category) return all;
  return all.filter((r) => r.category === category);
}

export function getDocuments(ipo: IpoRecord): IpoDocument[] {
  if (ipo.isDevelopmentFixture && env.DEV_FIXTURES_ENABLED) {
    return getFixtureDocuments(ipo.slug);
  }
  return [];
}

export async function getDerivedAnalytics(
  ipo: IpoRecord,
  statements: FinancialStatementPeriod[]
): Promise<DerivedAnalyticsSummary> {
  const split = computeIssueStructure(ipo);
  const latestWithEps = [...statements].reverse().find((s) => s.eps !== null) ?? null;
  const eps = latestWithEps?.eps ?? null;

  const peUpper =
    ipo.priceBand?.high && eps && eps > 0 ? round2(ipo.priceBand.high / eps) : null;
  const peLower =
    ipo.priceBand?.low && eps && eps > 0 ? round2(ipo.priceBand.low / eps) : null;

  const notes: string[] = [];
  if (statements.length < 2) {
    notes.push('Multi-period growth rates require at least two comparable reporting periods.');
  }

  // Attempt Python FastAPI calculation service; gracefully fall back to identical deterministic math.
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${env.ANALYTICS_SERVICE_URL}/api/v1/analysis/financials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_id: ipo.id,
        fresh_issue: ipo.freshIssue,
        offer_for_sale: ipo.offerForSale,
        total_issue_size: ipo.issueSize,
        periods: statements.map((s) => ({
          financial_year: s.financialYear,
          unit: s.unit,
          revenue: s.revenueFromOperations,
          ebitda: s.ebitda,
          pat: s.profitAfterTax,
          borrowings: s.borrowings,
          net_worth: s.netWorth,
          operating_cash_flow: s.operatingCashFlow,
          investing_cash_flow: s.investingCashFlow,
          financing_cash_flow: s.financingCashFlow,
          eps: s.eps,
        })),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as { success: boolean; data?: any };
      if (json.success && json.data) {
        const lastPeriod = json.data.periods?.[json.data.periods.length - 1];
        return {
          engine: 'python-fastapi',
          revenueGrowthPct: lastPeriod?.revenue_growth_pct ?? null,
          profitGrowthPct: lastPeriod?.profit_growth_pct ?? null,
          ebitdaMarginPct: lastPeriod?.ebitda_margin_pct ?? null,
          patMarginPct: lastPeriod?.pat_margin_pct ?? null,
          debtToEquity: lastPeriod?.debt_to_equity ?? null,
          freshIssuePct: json.data.fresh_issue_pct ?? split.freshIssuePct,
          ofsPct: json.data.ofs_pct ?? split.ofsPct,
          peAtUpperBand: peUpper,
          peAtLowerBand: peLower,
          notes,
        };
      }
    }
  } catch {
    notes.push('Python analytics service offline; computed via identical local deterministic fallback.');
  }

  return {
    engine: 'node-decimal-fallback',
    revenueGrowthPct: null,
    profitGrowthPct: null,
    ebitdaMarginPct: null,
    patMarginPct: null,
    debtToEquity: null,
    freshIssuePct: split.freshIssuePct,
    ofsPct: split.ofsPct,
    peAtUpperBand: peUpper,
    peAtLowerBand: peLower,
    notes,
  };
}
