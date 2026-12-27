import crypto from 'node:crypto';
import type {
  AdvancedComparisonResult,
  AnomalyObservation,
  CompareIpoMetricRow,
  HistoricalBacktestResult,
  IntelligenceInsight,
  IntelligenceOverviewResponse,
  IpoRecord,
  PersonalizedInsight,
  ResearchScoreBreakdownResult,
  SectorAnalyticsResult,
  StructuredResearchReport,
} from '@ipovista/shared-types';
import { env } from '../../config/env.js';
import { loadAllIpoRecords } from '../ipo/ipo.service.js';
import {
  computeIssueStructure,
  getFinancialStatements,
  getPeerComparisons,
  getRiskDisclosures,
  getShareholding,
  getValuationAnalysis,
} from '../ipo-details/ipo-details.service.js';

const CALC_VERSION = 'stage10-node-v1.0';
const reportsStore: StructuredResearchReport[] = [];
const personalizedState = new Map<string, Map<string, PersonalizedInsight['status']>>();

async function callPythonAnalytics<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${env.ANALYTICS_SERVICE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: T };
    return json.success ? (json.data ?? null) : null;
  } catch {
    return null;
  }
}

function buildIpoPayload(ipo: IpoRecord) {
  const structure = computeIssueStructure(ipo);
  const financials = getFinancialStatements(ipo);
  const valuation = getValuationAnalysis(ipo, financials);
  const peers = getPeerComparisons(ipo);
  const risks = getRiskDisclosures(ipo);
  const shareholding = getShareholding(ipo);
  const ageHours = Math.max(0, (Date.now() - Date.parse(ipo.lastUpdated)) / 3_600_000);

  return {
    ipo,
    structure,
    financials,
    valuation,
    peers,
    risks,
    shareholding,
    pythonInput: {
      slug: ipo.slug,
      companyName: ipo.companyName,
      isDevelopmentFixture: ipo.isDevelopmentFixture,
      verificationStatus: ipo.source.verificationStatus,
      freshIssuePct: structure.freshIssuePct,
      subscriptionTotal: ipo.subscriptionSummary?.total ?? null,
      subscriptionTotals: ipo.subscriptionSummary?.total !== null && ipo.subscriptionSummary?.total !== undefined
        ? [ipo.subscriptionSummary.total]
        : [],
      financials: financials.map((f) => ({
        financialYear: f.financialYear,
        revenueFromOperations: f.revenueFromOperations,
        operatingCashFlow: f.operatingCashFlow,
        ebitdaMarginPct: f.ebitdaMarginPct,
        patMarginPct: f.patMarginPct,
      })),
      issuerPe: valuation.upperBand?.peRatio ?? null,
      peerPes: peers.filter((p) => !p.isIssuer && typeof p.peRatio === 'number').map((p) => p.peRatio),
      riskDisclosureCount: risks.length,
      dataAgeHours: Number.isFinite(ageHours) ? ageHours : null,
      lastUpdated: ipo.lastUpdated,
    },
  };
}

function localFallbackAnomalies(input: ReturnType<typeof buildIpoPayload>['pythonInput']): AnomalyObservation[] {
  const out: AnomalyObservation[] = [];
  const now = new Date().toISOString();
  if (input.freshIssuePct !== null && input.freshIssuePct <= 25) {
    out.push({
      id: `anom-${input.slug}-ofs-heavy`,
      anomalyType: 'FRESH_OFS_CONCENTRATION',
      ipoSlug: input.slug,
      companyName: input.companyName,
      detectedAt: now,
      observedValue: Math.round((100 - input.freshIssuePct) * 100) / 100,
      baselineValue: 50,
      deviation: Math.round((50 - input.freshIssuePct) * 100) / 100,
      unit: 'PERCENT',
      method: 'Issue structure threshold (Fresh Issue <= 25% of total offer)',
      severity: 'INFO',
      explanation: `OFS represents ${(100 - input.freshIssuePct).toFixed(2)}% of total issue proceeds.`,
      evidenceRefs: [`freshIssuePct=${input.freshIssuePct}%`],
      calculationVersion: CALC_VERSION,
      isDevelopmentFixture: input.isDevelopmentFixture,
    });
  }
  if (input.dataAgeHours !== null && input.dataAgeHours >= 72) {
    out.push({
      id: `anom-${input.slug}-stale`,
      anomalyType: 'DATA_STALENESS',
      ipoSlug: input.slug,
      companyName: input.companyName,
      detectedAt: now,
      observedValue: Math.round(input.dataAgeHours * 10) / 10,
      baselineValue: 72,
      deviation: Math.round((input.dataAgeHours - 72) * 10) / 10,
      unit: 'HOURS',
      method: 'Freshness SLA threshold (data age >= 72 hours)',
      severity: 'INFO',
      explanation: `Source record was last updated ${input.dataAgeHours.toFixed(1)} hours ago.`,
      evidenceRefs: [`lastUpdated=${input.lastUpdated}`],
      calculationVersion: CALC_VERSION,
      isDevelopmentFixture: input.isDevelopmentFixture,
    });
  }
  return out;
}

function localFallbackScores(input: ReturnType<typeof buildIpoPayload>['pythonInput']): ResearchScoreBreakdownResult {
  const now = new Date().toISOString();
  return {
    ipoSlug: input.slug,
    companyName: input.companyName,
    calculationVersion: CALC_VERSION,
    generatedAt: now,
    disclaimer: 'Python analytics offline; fallback exposes only directly verifiable fields and marks missing analytics as INSUFFICIENT_DATA.',
    dimensions: [
      {
        dimension: 'IPO_STRUCTURE',
        label: 'IPO Structure',
        status: input.freshIssuePct !== null ? 'AVAILABLE' : 'INSUFFICIENT_DATA',
        score: input.freshIssuePct !== null ? Math.round(input.freshIssuePct) : null,
        methodology: 'Disclosed Fresh Issue % of total offer.',
        inputsUsed: [{ metric: 'Fresh Issue (%)', value: input.freshIssuePct }],
        missingInputs: input.freshIssuePct === null ? ['freshIssuePct'] : [],
        weightNote: 'Standalone indicator.',
        explanation: input.freshIssuePct !== null ? `${input.freshIssuePct.toFixed(2)}% enters the company.` : 'Insufficient data.',
        limitations: 'Fallback mode; start Python analytics service for full 7-dimension breakdown.',
      },
      {
        dimension: 'DATA_RELIABILITY',
        label: 'Data Reliability',
        status: 'AVAILABLE',
        score: input.verificationStatus === 'VERIFIED' && !input.isDevelopmentFixture ? 90 : input.isDevelopmentFixture ? 25 : 55,
        methodology: '90 verified official, 55 unverified provider, 25 dev fixture.',
        inputsUsed: [{ metric: 'Verification Status', value: input.verificationStatus }],
        missingInputs: [],
        weightNote: 'Provenance maturity.',
        explanation: input.isDevelopmentFixture ? 'Development research fixture.' : `Status: ${input.verificationStatus}.`,
        limitations: 'Verify against official filings.',
      },
    ],
  };
}

function buildInsightsFromIpo(bundle: ReturnType<typeof buildIpoPayload>): IntelligenceInsight[] {
  const insights: IntelligenceInsight[] = [];
  const { ipo, structure, valuation } = bundle;
  if (structure.freshIssuePct !== null) {
    insights.push({
      id: `ins-${ipo.slug}-structure`,
      ipoSlug: ipo.slug,
      companyName: ipo.companyName,
      category: 'STRUCTURE',
      title: `${ipo.companyName}: ${structure.freshIssuePct.toFixed(1)}% Fresh Issue split`,
      whatChanged: `Issue comprises ₹${ipo.freshIssue ?? '—'} Cr Fresh Issue and ₹${ipo.offerForSale ?? '—'} Cr OFS.`,
      whyItMatters: 'Only Fresh Issue proceeds enter the company balance sheet for expansion, working capital, or debt reduction.',
      supportingEvidence: [`Total issue size: ₹${ipo.issueSize ?? '—'} Cr`, `Source: ${ipo.source.sourceName}`],
      sourceName: ipo.source.sourceName,
      observedAt: ipo.lastUpdated,
      reliability: ipo.isDevelopmentFixture ? 'LOW' : ipo.source.verificationStatus === 'VERIFIED' ? 'HIGH' : 'MODERATE',
      limitations: ipo.isDevelopmentFixture ? ['Development fixture — not independently verified.'] : [],
      isDevelopmentFixture: ipo.isDevelopmentFixture,
    });
  }
  if (valuation.upperBand?.peRatio !== null && valuation.upperBand?.peRatio !== undefined) {
    insights.push({
      id: `ins-${ipo.slug}-val`,
      ipoSlug: ipo.slug,
      companyName: ipo.companyName,
      category: 'VALUATION',
      title: `${ipo.companyName}: Upper-band P/E of ${valuation.upperBand.peRatio.toFixed(2)}×`,
      whatChanged: `At the upper price band of ₹${ipo.priceBand?.high ?? '—'}, implied P/E is ${valuation.upperBand.peRatio.toFixed(2)}×.`,
      whyItMatters: 'Valuation should be read alongside growth, margin stability, debt, and comparable peers—never in isolation.',
      supportingEvidence: [`EPS input: ${valuation.eps ?? '—'}`, `Reporting period: ${valuation.reportingPeriod ?? '—'}`],
      sourceName: valuation.source.sourceName,
      observedAt: ipo.lastUpdated,
      reliability: ipo.isDevelopmentFixture ? 'LOW' : 'MODERATE',
      limitations: ['Peer-adjusted valuation context requires verified comparable companies.'],
      isDevelopmentFixture: ipo.isDevelopmentFixture,
    });
  }
  if (ipo.subscriptionSummary?.total !== null && ipo.subscriptionSummary?.total !== undefined) {
    insights.push({
      id: `ins-${ipo.slug}-demand`,
      ipoSlug: ipo.slug,
      companyName: ipo.companyName,
      category: 'DEMAND',
      title: `${ipo.companyName}: ${ipo.subscriptionSummary.total.toFixed(2)}× total subscription reported`,
      whatChanged: `QIB: ${ipo.subscriptionSummary.qib ?? '—'}×, NII: ${ipo.subscriptionSummary.nii ?? '—'}×, Retail: ${ipo.subscriptionSummary.retail ?? '—'}×.`,
      whyItMatters: 'Shows bidding demand intensity during the issue window; does not guarantee listing gains.',
      supportingEvidence: [`Recorded at: ${ipo.subscriptionSummary.recordedAt ?? '—'}`],
      sourceName: ipo.subscriptionSummary.sourceName,
      observedAt: ipo.subscriptionSummary.recordedAt ?? ipo.lastUpdated,
      reliability: ipo.isDevelopmentFixture ? 'LOW' : 'MODERATE',
      limitations: ['Single snapshot cannot establish intraday momentum.'],
      isDevelopmentFixture: ipo.isDevelopmentFixture,
    });
  }
  return insights;
}

export async function getIntelligenceOverview(): Promise<IntelligenceOverviewResponse> {
  const { records } = await loadAllIpoRecords();
  let pythonOnline = false;
  const anomalies: AnomalyObservation[] = [];
  const insights: IntelligenceInsight[] = [];

  for (const ipo of records) {
    const bundle = buildIpoPayload(ipo);
    insights.push(...buildInsightsFromIpo(bundle));
    const py = await callPythonAnalytics<{ anomalies: AnomalyObservation[] }>('/analytics/anomalies/detect', bundle.pythonInput);
    if (py) {
      pythonOnline = true;
      anomalies.push(...py.anomalies);
    } else {
      anomalies.push(...localFallbackAnomalies(bundle.pythonInput));
    }
  }

  const officialCount = records.filter((r) => !r.isDevelopmentFixture).length;
  const devCount = records.length - officialCount;
  const sectorsCovered = new Set(records.filter((r) => !r.isDevelopmentFixture).map((r) => r.industry ?? 'Unclassified')).size;
  const listedCount = records.filter((r) => !r.isDevelopmentFixture && r.listingGainPct !== null).length;

  return {
    status: officialCount > 0 ? 'READY' : 'LIMITED_DATA',
    summary: {
      totalRecordsAnalyzed: records.length,
      officialCount,
      developmentFixtureCount: devCount,
      anomaliesDetected: anomalies.length,
      insightsGenerated: insights.length,
      sectorsCovered,
      historicalSampleSize: listedCount,
    },
    insights,
    anomalies,
    analyticsServiceStatus: pythonOnline ? 'ONLINE' : 'FALLBACK_LOCAL',
    generatedAt: new Date().toISOString(),
    limitations: [
      'Official exchange feeds are not yet connected; only available records are analyzed.',
      'Anomalies describe statistical deviations neutrally—never fraud or investment recommendations.',
    ],
  };
}

export async function getIpoIntelligence(slug: string) {
  const { records } = await loadAllIpoRecords();
  const ipo = records.find((r) => r.slug === slug);
  if (!ipo) return null;
  const bundle = buildIpoPayload(ipo);
  const py = await callPythonAnalytics<{
    anomalies: { anomalies: AnomalyObservation[] };
    scores: ResearchScoreBreakdownResult;
  }>('/analytics/intelligence/generate', bundle.pythonInput);

  return {
    ipo: { slug: ipo.slug, companyName: ipo.companyName, category: ipo.category, status: ipo.status, isDevelopmentFixture: ipo.isDevelopmentFixture },
    insights: buildInsightsFromIpo(bundle),
    anomalies: py ? py.anomalies.anomalies : localFallbackAnomalies(bundle.pythonInput),
    scores: py ? py.scores : localFallbackScores(bundle.pythonInput),
    analyticsServiceStatus: py ? 'ONLINE' : 'FALLBACK_LOCAL',
  };
}

export async function compareIposAdvanced(slugs: string[]): Promise<AdvancedComparisonResult> {
  const { records } = await loadAllIpoRecords();
  const selected = slugs
    .map((s) => records.find((r) => r.slug === s))
    .filter((r): r is IpoRecord => Boolean(r));

  const bundles = selected.map(buildIpoPayload);
  const defs: Array<{ metric: string; group: CompareIpoMetricRow['group']; unit: string; higherIsBetter?: boolean; get: (b: ReturnType<typeof buildIpoPayload>) => number | string | null }> = [
    { metric: 'Issue Size', group: 'STRUCTURE', unit: 'INR Cr', get: (b) => b.ipo.issueSize },
    { metric: 'Fresh Issue', group: 'STRUCTURE', unit: 'INR Cr', get: (b) => b.ipo.freshIssue },
    { metric: 'Offer for Sale (OFS)', group: 'STRUCTURE', unit: 'INR Cr', get: (b) => b.ipo.offerForSale },
    { metric: 'Fresh Issue Share', group: 'STRUCTURE', unit: '%', higherIsBetter: true, get: (b) => b.structure.freshIssuePct },
    { metric: 'Price Band High', group: 'STRUCTURE', unit: 'INR', get: (b) => b.ipo.priceBand?.high ?? null },
    { metric: 'Lot Size', group: 'STRUCTURE', unit: 'Shares', get: (b) => b.ipo.lotSize },
    { metric: 'Latest EBITDA Margin', group: 'FUNDAMENTALS', unit: '%', higherIsBetter: true, get: (b) => b.financials.at(-1)?.ebitdaMarginPct ?? null },
    { metric: 'Latest PAT Margin', group: 'FUNDAMENTALS', unit: '%', higherIsBetter: true, get: (b) => b.financials.at(-1)?.patMarginPct ?? null },
    { metric: 'Operating Cash Flow', group: 'FUNDAMENTALS', unit: 'INR Cr', higherIsBetter: true, get: (b) => b.financials.at(-1)?.operatingCashFlow ?? null },
    { metric: 'EPS', group: 'VALUATION', unit: 'INR', higherIsBetter: true, get: (b) => b.valuation.eps },
    { metric: 'P/E (Upper Band)', group: 'VALUATION', unit: '×', higherIsBetter: false, get: (b) => b.valuation.upperBand?.peRatio ?? null },
    { metric: 'Total Subscription', group: 'MARKET', unit: '×', higherIsBetter: true, get: (b) => b.ipo.subscriptionSummary?.total ?? null },
    { metric: 'Listing Gain', group: 'MARKET', unit: '%', higherIsBetter: true, get: (b) => b.ipo.listingGainPct },
  ];

  const rows: CompareIpoMetricRow[] = defs.map((d) => {
    const values: Record<string, number | string | null> = {};
    const numEntries: Array<[string, number]> = [];
    for (const b of bundles) {
      const val = d.get(b);
      values[b.ipo.slug] = val;
      if (typeof val === 'number' && Number.isFinite(val)) numEntries.push([b.ipo.slug, val]);
    }
    let strongestSlug: string | null = null;
    let weakestSlug: string | null = null;
    if (d.higherIsBetter !== undefined && numEntries.length >= 2) {
      const sorted = [...numEntries].sort((a, b) => (d.higherIsBetter ? b[1] - a[1] : a[1] - b[1]));
      strongestSlug = sorted[0][0];
      weakestSlug = sorted[sorted.length - 1][0];
    }
    return { metric: d.metric, group: d.group, unit: d.unit, values, strongestSlug, weakestSlug, note: null };
  });

  const comparabilityNotes: string[] = [];
  const industries = new Set(bundles.map((b) => b.ipo.industry ?? 'Unclassified'));
  const cats = new Set(bundles.map((b) => b.ipo.category));
  if (industries.size > 1) {
    comparabilityNotes.push('Selected IPOs operate in different industries—margins and P/E multiples may not be directly comparable.');
  }
  if (cats.size > 1) {
    comparabilityNotes.push('Mixing Mainboard and SME IPOs introduces liquidity, lot-size, and disclosure-scale differences.');
  }
  if (bundles.some((b) => b.ipo.isDevelopmentFixture)) {
    comparabilityNotes.push('One or more records are development research fixtures and are not independently verified.');
  }

  const missingDataSummary = bundles.map((b) => ({
    slug: b.ipo.slug,
    missingMetrics: rows.filter((r) => r.values[b.ipo.slug] === null).map((r) => r.metric),
  }));

  return {
    ipos: bundles.map((b) => ({
      slug: b.ipo.slug,
      companyName: b.ipo.companyName,
      category: b.ipo.category,
      industry: b.ipo.industry,
      status: b.ipo.status,
      isDevelopmentFixture: b.ipo.isDevelopmentFixture,
    })),
    rows,
    comparabilityNotes,
    missingDataSummary,
    disclaimer: 'Comparison highlights individual metrics only—never labels an IPO as the best investment.',
    generatedAt: new Date().toISOString(),
  };
}

export async function getSectorAnalytics(opts: {
  category?: string;
  status?: string;
  sector?: string;
  includeFixtures?: boolean;
}): Promise<SectorAnalyticsResult> {
  const { records } = await loadAllIpoRecords();
  const filtered = records.filter((r) => {
    if (opts.category && r.category !== opts.category) return false;
    if (opts.status && r.status !== opts.status) return false;
    if (opts.sector && (r.industry ?? '').toLowerCase() !== opts.sector.toLowerCase()) return false;
    return true;
  });

  const payload = filtered.map((r) => {
    const val = getValuationAnalysis(r, getFinancialStatements(r));
    return {
      slug: r.slug,
      industry: r.industry,
      category: r.category,
      issueSize: r.issueSize,
      peRatio: val.upperBand?.peRatio ?? null,
      subscriptionTotal: r.subscriptionSummary?.total ?? null,
      listingGainPct: r.listingGainPct,
      isDevelopmentFixture: r.isDevelopmentFixture,
    };
  });

  const py = await callPythonAnalytics<SectorAnalyticsResult>('/analytics/sectors/analyze', {
    records: payload,
    includeFixtures: Boolean(opts.includeFixtures),
  });
  if (py) return py;

  const excludedFixtureCount = opts.includeFixtures ? 0 : payload.filter((p) => p.isDevelopmentFixture).length;
  const eligible = opts.includeFixtures ? payload : payload.filter((p) => !p.isDevelopmentFixture);
  return {
    periodNote: 'Fallback local aggregation across currently eligible records.',
    totalEligibleRecords: eligible.length,
    excludedFixtureCount,
    sectors: [],
    generatedAt: new Date().toISOString(),
    limitations: ['Python analytics service offline; start services/analytics for full sector aggregation.'],
  };
}

export async function getHistoricalPerformanceBacktest(): Promise<HistoricalBacktestResult> {
  const { records } = await loadAllIpoRecords();
  const obs = records
    .filter((r) => !r.isDevelopmentFixture && r.listingDate && r.priceBand?.high && r.listingGainPct !== null)
    .map((r) => ({
      slug: r.slug,
      companyName: r.companyName,
      category: r.category,
      sector: r.industry,
      listingDate: r.listingDate!,
      issuePrice: r.priceBand!.high!,
      listingPrice: Math.round(r.priceBand!.high! * (1 + r.listingGainPct! / 100) * 100) / 100,
    }));

  const py = await callPythonAnalytics<HistoricalBacktestResult>('/analytics/backtesting/run', { observations: obs });
  if (py) return py;

  return {
    status: 'INSUFFICIENT_DATA',
    sampleSize: obs.length,
    dateRange: { from: null, to: null },
    splitPolicy: 'Chronological 60% train / 20% validation / 20% test.',
    metrics: {
      meanListingReturnPct: null,
      medianListingReturnPct: null,
      positiveListingRatePct: null,
      meanGmpErrorPct: null,
    },
    splits: { trainCount: 0, validationCount: 0, testCount: 0 },
    missingDataCoverage: {},
    leakageCheckPassed: true,
    benchmarkNote: 'No verified historical listing dataset is connected yet.',
    limitations: ['IPOVISTA never manufactures synthetic historical returns.'],
    calculationVersion: CALC_VERSION,
  };
}

export async function getPersonalizedInsights(userId: string): Promise<PersonalizedInsight[]> {
  const { records } = await loadAllIpoRecords();
  const userStates = personalizedState.get(userId) ?? new Map();
  const list: PersonalizedInsight[] = [];

  for (const ipo of records) {
    const id = `pi-${userId}-${ipo.slug}`;
    const st = userStates.get(id) ?? 'UNREAD';
    if (st === 'DISMISSED') continue;
    list.push({
      id,
      userId,
      ipoSlug: ipo.slug,
      companyName: ipo.companyName,
      whySeeingThis: ipo.isDevelopmentFixture
        ? 'Development fixture available for workspace research testing.'
        : `Matches active ${ipo.category} IPO tracking preferences.`,
      whatChanged: `Status: ${ipo.status} · Close date: ${ipo.closeDate ?? 'Unavailable'} · Subscription: ${ipo.subscriptionSummary?.total ?? '—'}×.`,
      evidence: [`Source: ${ipo.source.sourceName}`, `Last updated: ${ipo.lastUpdated.slice(0, 10)}`],
      reliability: ipo.isDevelopmentFixture ? 'LOW' : ipo.source.verificationStatus === 'VERIFIED' ? 'HIGH' : 'MODERATE',
      status: st,
      createdAt: ipo.lastUpdated,
    });
  }
  return list;
}

export function setPersonalizedInsightStatus(userId: string, insightId: string, status: PersonalizedInsight['status']): void {
  let map = personalizedState.get(userId);
  if (!map) {
    map = new Map();
    personalizedState.set(userId, map);
  }
  map.set(insightId, status);
}

export async function generateStructuredReport(
  ipoSlugs: string[],
  createdBy: string | null,
  customTitle?: string
): Promise<StructuredResearchReport | null> {
  const { records } = await loadAllIpoRecords();
  const selected = ipoSlugs
    .map((s) => records.find((r) => r.slug === s))
    .filter((r): r is IpoRecord => Boolean(r));
  if (selected.length === 0) return null;

  const primary = selected[0];
  const bundle = buildIpoPayload(primary);
  const now = new Date().toISOString();
  const missingWarnings: string[] = [];
  if (bundle.financials.length === 0) missingWarnings.push('Multi-period financial statements unavailable.');
  if (bundle.peers.length === 0) missingWarnings.push('Peer comparison records unavailable.');
  if (!primary.priceBand?.high) missingWarnings.push('Official price band unavailable.');
  if (primary.isDevelopmentFixture) missingWarnings.push('Report includes development research fixture data.');

  const sections: StructuredResearchReport['sections'] = [
    { number: 1, title: 'Executive Summary', content: `Structured evidence report for ${selected.map((s) => s.companyName).join(', ')} prepared from currently stored IPOVISTA records. No investment advice or return guarantee is provided.`, available: true, sources: [primary.source.sourceName] },
    { number: 2, title: 'Company Overview', content: `${primary.companyName} (${primary.category}, ${primary.exchange}). Industry: ${primary.industry ?? 'Unavailable'}.`, available: true, sources: [primary.source.sourceName] },
    { number: 3, title: 'Business Model', content: 'Review uploaded RHP/DRHP documents for verified product and revenue-stream disclosures.', available: false, sources: [] },
    { number: 4, title: 'Industry and Competition', content: `Sector classification: ${primary.industry ?? 'Unclassified'}. Peer count indexed: ${bundle.peers.length}.`, available: Boolean(primary.industry), sources: [primary.source.sourceName] },
    { number: 5, title: 'Financial Analysis', content: bundle.financials.length ? `Available periods: ${bundle.financials.map((f) => f.financialYear).join(', ')}. Latest EBITDA margin: ${bundle.financials.at(-1)?.ebitdaMarginPct ?? '—'}%.` : 'Financial statements unavailable in current dataset.', available: bundle.financials.length > 0, sources: bundle.financials.length ? [primary.source.sourceName] : [] },
    { number: 6, title: 'Valuation Analysis', content: `Upper price band P/E: ${bundle.valuation.upperBand?.peRatio ?? '—'}× (EPS: ${bundle.valuation.eps ?? '—'}).`, available: bundle.valuation.upperBand?.peRatio !== null, sources: [bundle.valuation.source.sourceName] },
    { number: 7, title: 'IPO Structure', content: `Issue size: ₹${primary.issueSize ?? '—'} Cr · Fresh Issue: ₹${primary.freshIssue ?? '—'} Cr (${bundle.structure.freshIssuePct ?? '—'}%) · OFS: ₹${primary.offerForSale ?? '—'} Cr (${bundle.structure.ofsPct ?? '—'}%).`, available: primary.issueSize !== null, sources: [primary.source.sourceName] },
    { number: 8, title: 'GMP and Subscription Observations', content: `Reported total subscription: ${primary.subscriptionSummary?.total ?? '—'}×. Unofficial GMP module is ${env.GMP_MODULE_ENABLED ? 'enabled' : 'disabled'}.`, available: primary.subscriptionSummary !== null, sources: primary.subscriptionSummary ? [primary.subscriptionSummary.sourceName] : [] },
    { number: 9, title: 'Risk Analysis', content: bundle.risks.length ? `${bundle.risks.length} structured risk disclosures indexed with source references.` : 'Structured risk disclosures unavailable.', available: bundle.risks.length > 0, sources: bundle.risks.length ? [bundle.risks[0].sourceDocument] : [] },
    { number: 10, title: 'Peer Comparison', content: bundle.peers.length ? `${bundle.peers.length} peer entries available for comparison.` : 'No comparable peer entries indexed.', available: bundle.peers.length > 0, sources: [] },
    { number: 11, title: 'Historical Context', content: 'Verified multi-year historical exchange listing dataset is not yet connected.', available: false, sources: [] },
    { number: 12, title: 'Important Limitations', content: missingWarnings.join(' ') || 'Standard data-freshness and filing-verification caveats apply.', available: true, sources: ['IPOVISTA Methodology Centre'] },
    { number: 13, title: 'Source References', content: `Primary record: ${primary.source.sourceName} (retrieved ${primary.source.retrievedAt.slice(0, 10)}).`, available: true, sources: [primary.source.sourceName] },
  ];

  const priorVersions = reportsStore.filter((r) => r.ipoSlugs.join(',') === ipoSlugs.join(',')).length;
  const report: StructuredResearchReport = {
    id: `rpt-${crypto.randomUUID().slice(0, 8)}`,
    version: priorVersions + 1,
    title: customTitle ?? `${primary.companyName} — Research Report v${priorVersions + 1}`,
    ipoSlugs: selected.map((s) => s.slug),
    generatedAt: now,
    dataCutoffAt: primary.lastUpdated,
    calculationVersion: CALC_VERSION,
    sections,
    sourcesUsed: Array.from(new Set(selected.map((s) => s.source.sourceName))),
    missingDataWarnings: missingWarnings,
    aiDisclosure: 'Structured template assembled deterministically from verified/labeled platform records. Not investment advice.',
    createdBy,
  };
  reportsStore.unshift(report);
  return report;
}

export function listReports(): StructuredResearchReport[] {
  return reportsStore;
}

export function getReportById(id: string): StructuredResearchReport | null {
  return reportsStore.find((r) => r.id === id) ?? null;
}
