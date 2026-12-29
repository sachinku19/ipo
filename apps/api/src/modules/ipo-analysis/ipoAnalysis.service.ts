import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  CompanyProfile,
  FinancialStatementPeriod,
  IpoAnalysisAssessmentRow,
  IpoAnalysisCheckItem,
  IpoAnalysisFinancialPoint,
  IpoDeepAnalysisRecord,
  IpoRecord,
  IssueObjective,
  PeerComparisonEntry,
  RiskDisclosure,
  ShareholdingStructure,
} from '@ipovista/shared-types';
import { getDatabaseStatus } from '../../database/connection.js';
import { getAiProvider } from '../ai-providers/provider.factory.js';
import { getIpoBySlug } from '../ipo/ipo.service.js';
import {
  computeIssueStructure,
  getCompanyProfileAsync,
  getFinancialStatementsAsync,
  getIssueObjectivesAsync,
  getPeerComparisonsAsync,
  getRiskDisclosures,
  getRiskDisclosuresAsync,
  getShareholdingAsync,
  getValuationAnalysis,
  loadIpoResearch,
} from '../ipo-details/ipo-details.service.js';
import { IpoAiAnalysisModel } from './ipoAnalysis.model.js';

const nullableNum = z.preprocess(
  (v) =>
    v === '' || v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))
      ? null
      : Number(v),
  z.number().finite().nullable().catch(null)
);
const nullableStr = z.preprocess(
  (v) => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null),
  z.string().nullable().catch(null)
);

const aiAnalysisOutputSchema = z.object({
  headline: z.string().trim().min(3).max(160).catch('Fundamental IPO snapshot'),
  thesisSummary: z.string().trim().min(10).max(900).catch('Analysis generated from stored disclosures.'),
  verdict: z
    .enum(['ATTRACTIVE', 'BALANCED', 'CAUTIOUS', 'EXPENSIVE', 'INSUFFICIENT_DATA'])
    .catch('INSUFFICIENT_DATA'),
  growthTakeaway: nullableStr,
  valuationHighlights: z
    .object({
      postIssueMarketCapCr: nullableNum,
      peRatio: nullableNum,
      priceToSales: nullableNum,
      pbRatio: nullableNum,
      summary: z.string().trim().min(5).max(500).catch('Valuation depends on verified earnings and issue price.'),
    })
    .nullable()
    .catch(null),
  keyConcerns: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(120),
        detail: z.string().trim().min(5).max(400),
        severity: z.enum(['HIGH', 'MEDIUM', 'LOW']).catch('MEDIUM'),
        metricLabel: nullableStr,
      })
    )
    .max(6)
    .catch([]),
  fivePointCheck: z
    .array(
      z.object({
        key: z.enum(['revenue_growth', 'pat_growth', 'cash_flow', 'order_book', 'valuation']),
        label: z.string().trim().min(2).max(60),
        question: z.string().trim().min(4).max(140),
        rating: z.enum(['STRONG', 'GOOD', 'MIXED', 'WEAK', 'UNAVAILABLE']).catch('UNAVAILABLE'),
        note: z.string().trim().min(2).max(260),
      })
    )
    .catch([]),
  assessmentMatrix: z
    .array(
      z.object({
        factor: z.string().trim().min(2).max(80),
        rating: z
          .enum(['EXCELLENT', 'STRONG', 'MODERATE', 'CONCERNING', 'VERY_EXPENSIVE', 'UNAVAILABLE'])
          .catch('UNAVAILABLE'),
        note: z.string().trim().min(2).max(220),
      })
    )
    .max(10)
    .catch([]),
  peerContext: z
    .object({
      peers: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(100),
            peRatio: nullableNum,
            note: z.string().trim().min(2).max(200),
          })
        )
        .max(6)
        .catch([]),
      summary: z.string().trim().min(4).max(400),
    })
    .nullable()
    .catch(null),
  sentimentNote: nullableStr,
  keyTakeaway: z
    .string()
    .trim()
    .min(5)
    .max(320)
    .catch('Evaluate growth quality alongside cash conversion, order visibility, and price before investing.'),
  dataCompleteness: z.enum(['HIGH', 'MODERATE', 'LIMITED']).catch('LIMITED'),
  missingDataNotes: z.array(z.string().trim().max(180)).max(8).catch([]),
});

const memoryFallbackStore = new Map<string, IpoDeepAnalysisRecord>();
const l1AnalysisCache = new Map<string, { record: IpoDeepAnalysisRecord | null; expiresAt: number }>();
const L1_ANALYSIS_TTL_MS = 30_000;
const inFlightGenerations = new Map<string, Promise<IpoDeepAnalysisRecord>>();

const DEFAULT_DISCLAIMER =
  'Informational analysis grounded in stored IPO disclosures — not investment advice or a listing-return guarantee.';

const CANONICAL_FIVE_CHECKS: Array<{ key: IpoAnalysisCheckItem['key']; label: string; question: string }> = [
  { key: 'revenue_growth', label: 'Revenue Growth', question: 'Is the business consistently expanding?' },
  { key: 'pat_growth', label: 'PAT Growth', question: 'Is top-line growth turning into net profit?' },
  { key: 'cash_flow', label: 'Operating Cash Flow', question: 'Is reported profit converting into real cash?' },
  { key: 'order_book', label: 'Order Book & Visibility', question: 'Is future revenue sustainable?' },
  { key: 'valuation', label: 'Valuation', question: 'Is the price band reasonable vs growth and peers?' },
];

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function computeFingerprint(input: {
  ipo: IpoRecord;
  profile: CompanyProfile | null;
  statements: FinancialStatementPeriod[];
  risks: RiskDisclosure[];
  peers: PeerComparisonEntry[];
  objectives: IssueObjective[];
  shareholding: ShareholdingStructure | null;
}): string {
  const payload = JSON.stringify({
    slug: input.ipo.slug,
    status: input.ipo.status,
    priceBand: input.ipo.priceBand,
    issueSize: input.ipo.issueSize,
    freshIssue: input.ipo.freshIssue,
    offerForSale: input.ipo.offerForSale,
    subscription: input.ipo.subscriptionSummary?.total ?? null,
    listingGainPct: input.ipo.listingGainPct,
    hasProfile: Boolean(input.profile),
    financialsCount: input.statements.length,
    latestFy: input.statements[input.statements.length - 1]?.financialYear ?? null,
    latestRev: input.statements[input.statements.length - 1]?.revenueFromOperations ?? null,
    latestPat: input.statements[input.statements.length - 1]?.profitAfterTax ?? null,
    risksCount: input.risks.length,
    peersCount: input.peers.length,
    objectivesCount: input.objectives.length,
    prePromoter: input.shareholding?.preIpoPromoterPct ?? null,
  });
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

function buildFinancialSnapshot(statements: FinancialStatementPeriod[]): IpoAnalysisFinancialPoint[] {
  return statements.map((s) => ({
    period: s.financialYear,
    revenueCr: s.revenueFromOperations ?? null,
    patCr: s.profitAfterTax ?? null,
    ebitdaMarginPct: s.ebitdaMarginPct ?? null,
    patMarginPct: s.patMarginPct ?? null,
    eps: s.eps ?? null,
    operatingCashFlowCr: s.operatingCashFlow ?? null,
    isEstimate: s.isEstimate,
  }));
}

function normalizeFivePointCheck(items: IpoAnalysisCheckItem[]): IpoAnalysisCheckItem[] {
  const byKey = new Map(items.map((item) => [item.key, item]));
  return CANONICAL_FIVE_CHECKS.map((meta) => {
    const existing = byKey.get(meta.key);
    if (existing) {
      return {
        key: meta.key,
        label: meta.label,
        question: meta.question,
        rating: existing.rating,
        note: existing.note,
      };
    }
    return {
      key: meta.key,
      label: meta.label,
      question: meta.question,
      rating: 'UNAVAILABLE',
      note: 'Not disclosed in stored records yet.',
    };
  });
}

function sanitizeAnalysisRecord(doc: Record<string, unknown>): IpoDeepAnalysisRecord {
  const { _id: _ignoreId, updatedAt: _ignoreUpdated, ...rest } = doc as Record<string, unknown>;
  return rest as unknown as IpoDeepAnalysisRecord;
}

export async function getStoredIpoAnalysis(slug: string): Promise<IpoDeepAnalysisRecord | null> {
  const normalized = slug.trim().toLowerCase();
  const l1 = l1AnalysisCache.get(normalized);
  if (l1 && l1.expiresAt > Date.now()) {
    return l1.record;
  }
  if (getDatabaseStatus().connected) {
    try {
      const doc = await IpoAiAnalysisModel.findOne({ slug: normalized }).lean();
      if (doc) {
        const sanitized = sanitizeAnalysisRecord(doc as unknown as Record<string, unknown>);
        if (l1AnalysisCache.size > 100) l1AnalysisCache.clear();
        l1AnalysisCache.set(normalized, { record: sanitized, expiresAt: Date.now() + L1_ANALYSIS_TTL_MS });
        return sanitized;
      }
      if (l1AnalysisCache.size > 100) l1AnalysisCache.clear();
      l1AnalysisCache.set(normalized, { record: null, expiresAt: Date.now() + L1_ANALYSIS_TTL_MS });
      return null;
    } catch {
      // Fall through to memory store check
    }
  }
  return memoryFallbackStore.get(normalized) ?? null;
}

export async function hasIpoResearchData(slug: string, existingIpo?: IpoRecord | null): Promise<boolean> {
  const ipo = existingIpo ?? (await getIpoBySlug(slug));
  if (!ipo) return false;
  const research = await loadIpoResearch(ipo.slug);
  if (
    research &&
    (research.companyProfile ||
      (research.financialStatements?.length ?? 0) > 0 ||
      (research.risks?.length ?? 0) > 0)
  ) {
    return true;
  }
  return getRiskDisclosures(ipo).length > 0;
}

const ANALYSIS_SYSTEM_PROMPT = `You are a senior Indian equity research analyst writing structured, neutral, institutional-grade IPO deep-dive briefs for IPOVISTA.

Think like a sharp fundamental analyst: look beyond headline revenue growth to check valuation, cash-flow conversion, customer/government concentration, OFS vs fresh issue mix, order-book visibility, and institutional demand (QIB/NII/Retail).

STRICT ANTI-HALLUCINATION & OUTPUT RULES:
- Return ONLY a single valid JSON object matching the exact schema below. No markdown fences, no prose outside JSON.
- Ground EVERY number and claim STRICTLY in the JSON data bundle provided.
- NEVER fabricate revenue, PAT, order book, receivable days, peer P/E, market cap, or unofficial GMP quotes.
- If a metric (like operating cash flow, order book, or peer P/E) is missing from the provided data, mark its rating "UNAVAILABLE" and concisely note that it is not disclosed in stored filings.
- Do NOT quote or speculate on grey market premium (GMP). Keep sentimentNote focused strictly on subscription demand (QIB/NII/Retail) and issue structure.
- Be concise, crisp, and plain-English — investors should scan the full report in 30 seconds.
- Avoid hype words, financial advice, or listing-return guarantees.

REQUIRED JSON SHAPE:
{
  "headline": "Short punchy 4-9 word takeaway (e.g., 'Strong growth, steep valuation' or 'Solid cash flows, balanced pricing')",
  "thesisSummary": "2-3 crisp sentences explaining growth vs valuation, issue structure, and key watchouts.",
  "verdict": "ATTRACTIVE | BALANCED | CAUTIOUS | EXPENSIVE | INSUFFICIENT_DATA",
  "growthTakeaway": "1 short sentence summarizing revenue/profit trajectory, or null if financials missing",
  "valuationHighlights": {
    "postIssueMarketCapCr": number | null,
    "peRatio": number | null,
    "priceToSales": number | null,
    "pbRatio": number | null,
    "summary": "1-2 sentences contextualizing valuation at the upper band without calling cheap/expensive from P/E alone"
  },
  "keyConcerns": [
    {
      "title": "Short title (e.g., 'High Offer-for-Sale mix', 'Customer concentration', 'Limited cash flow data')",
      "detail": "1-2 concise sentences citing exact stored numbers when available.",
      "severity": "HIGH | MEDIUM | LOW",
      "metricLabel": "Optional short pill like '96.8% Govt Rev' or '65% OFS' or null"
    }
  ],
  "fivePointCheck": [
    { "key": "revenue_growth", "label": "Revenue Growth", "question": "Is the business consistently expanding?", "rating": "STRONG | GOOD | MIXED | WEAK | UNAVAILABLE", "note": "1 concise line" },
    { "key": "pat_growth", "label": "PAT Growth", "question": "Is top-line growth turning into net profit?", "rating": "STRONG | GOOD | MIXED | WEAK | UNAVAILABLE", "note": "1 concise line" },
    { "key": "cash_flow", "label": "Operating Cash Flow", "question": "Is reported profit converting into real cash?", "rating": "STRONG | GOOD | MIXED | WEAK | UNAVAILABLE", "note": "1 concise line" },
    { "key": "order_book", "label": "Order Book & Visibility", "question": "Is future revenue sustainable?", "rating": "STRONG | GOOD | MIXED | WEAK | UNAVAILABLE", "note": "1 concise line" },
    { "key": "valuation", "label": "Valuation", "question": "Is the price band reasonable vs growth and peers?", "rating": "STRONG | GOOD | MIXED | WEAK | UNAVAILABLE", "note": "1 concise line" }
  ],
  "assessmentMatrix": [
    { "factor": "Revenue growth", "rating": "EXCELLENT | STRONG | MODERATE | CONCERNING | VERY_EXPENSIVE | UNAVAILABLE", "note": "Brief 3-8 word note" },
    { "factor": "Profit growth", "rating": "...", "note": "..." },
    { "factor": "Cash-flow quality", "rating": "...", "note": "..." },
    { "factor": "Valuation", "rating": "...", "note": "..." },
    { "factor": "Issue structure", "rating": "...", "note": "..." },
    { "factor": "Risk profile", "rating": "...", "note": "..." }
  ],
  "peerContext": {
    "peers": [{ "name": "Peer name", "peRatio": number | null, "note": "Short comparison note" }],
    "summary": "1 sentence comparing issuer to stored peers"
  },
  "sentimentNote": "1-2 sentences on QIB/NII/Retail subscription demand (if stored). Note clearly that unofficial GMP is excluded.",
  "keyTakeaway": "1 memorable, quotable sentence capturing the core investor takeaway.",
  "dataCompleteness": "HIGH | MODERATE | LIMITED",
  "missingDataNotes": ["Short note on key missing filings (max 5)"]
}`;

function buildDeterministicFallbackAnalysis(params: {
  ipo: IpoRecord;
  profile: CompanyProfile | null;
  statements: FinancialStatementPeriod[];
  risks: RiskDisclosure[];
  peers: PeerComparisonEntry[];
  objectives: IssueObjective[];
  shareholding: ShareholdingStructure | null;
  dataFingerprint: string;
}): IpoDeepAnalysisRecord {
  const { ipo, profile, statements, risks, peers, objectives, shareholding, dataFingerprint } = params;
  const structure = computeIssueStructure(ipo);
  const valuation = getValuationAnalysis(ipo, statements);
  const snapshot = buildFinancialSnapshot(statements);
  const latest = snapshot[snapshot.length - 1] ?? null;
  const first = snapshot.length >= 2 ? snapshot[0] : null;

  const revGrowthMultiple =
    first?.revenueCr && latest?.revenueCr && first.revenueCr > 0
      ? round2(latest.revenueCr / first.revenueCr)
      : null;

  const missingDataNotes: string[] = [];
  if (statements.length === 0) missingDataNotes.push('Multi-year financial statements not yet uploaded.');
  if (!snapshot.some((s) => s.operatingCashFlowCr !== null)) missingDataNotes.push('Operating cash flow not disclosed.');
  if (valuation.upperBand?.peRatio === null || valuation.upperBand?.peRatio === undefined) {
    missingDataNotes.push('Reported EPS unavailable for P/E calculation.');
  }
  if (peers.length === 0) missingDataNotes.push('Peer comparison multiples not yet loaded.');

  const keyConcerns: IpoDeepAnalysisRecord['keyConcerns'] = [];
  if (structure.ofsPct !== null && structure.ofsPct >= 40) {
    keyConcerns.push({
      title: 'High Offer-for-Sale component',
      detail: `${structure.ofsPct.toFixed(1)}% of the issue is OFS, meaning those proceeds go to selling shareholders rather than company growth.`,
      severity: structure.ofsPct >= 65 ? 'HIGH' : 'MEDIUM',
      metricLabel: `${structure.ofsPct.toFixed(0)}% OFS`,
    });
  }
  for (const risk of risks.slice(0, Math.max(0, 4 - keyConcerns.length))) {
    keyConcerns.push({
      title: risk.title,
      detail: risk.simpleExplanation,
      severity:
        risk.category === 'CUSTOMER_CONCENTRATION' || risk.category === 'FINANCIAL' ? 'HIGH' : 'MEDIUM',
      metricLabel: risk.category.replace(/_/g, ' '),
    });
  }
  if (keyConcerns.length === 0) {
    keyConcerns.push({
      title: 'Research disclosures pending',
      detail: 'Upload the DRHP/RHP or research PDF via Admin PDF Studio to unlock deep risk and cash-flow analysis.',
      severity: 'LOW',
      metricLabel: 'Limited data',
    });
  }

  const fivePointCheck = normalizeFivePointCheck([
    {
      key: 'revenue_growth',
      label: 'Revenue Growth',
      question: 'Is the business consistently expanding?',
      rating: revGrowthMultiple !== null ? (revGrowthMultiple >= 1.8 ? 'STRONG' : revGrowthMultiple >= 1.2 ? 'GOOD' : 'MIXED') : 'UNAVAILABLE',
      note:
        revGrowthMultiple !== null
          ? `Revenue moved ${revGrowthMultiple}x from ${first!.period} to ${latest!.period}.`
          : 'Requires at least two financial periods.',
    },
    {
      key: 'pat_growth',
      label: 'PAT Growth',
      question: 'Is top-line growth turning into net profit?',
      rating: latest?.patCr !== null && latest?.patCr !== undefined ? (latest.patCr > 0 ? 'GOOD' : 'WEAK') : 'UNAVAILABLE',
      note:
        latest?.patCr !== null && latest?.patCr !== undefined
          ? `Latest reported PAT (${latest.period}): ₹${latest.patCr} Cr.`
          : 'Profit after tax not yet loaded.',
    },
    {
      key: 'cash_flow',
      label: 'Operating Cash Flow',
      question: 'Is reported profit converting into real cash?',
      rating:
        latest?.operatingCashFlowCr !== null && latest?.operatingCashFlowCr !== undefined
          ? latest.operatingCashFlowCr > 0
            ? 'GOOD'
            : 'WEAK'
          : 'UNAVAILABLE',
      note:
        latest?.operatingCashFlowCr !== null && latest?.operatingCashFlowCr !== undefined
          ? `Latest operating cash flow: ₹${latest.operatingCashFlowCr} Cr.`
          : 'Operating cash flow not disclosed in stored records.',
    },
    {
      key: 'order_book',
      label: 'Order Book & Visibility',
      question: 'Is future revenue sustainable?',
      rating: 'UNAVAILABLE',
      note: 'Order-book trend requires RHP/PDF disclosure.',
    },
    {
      key: 'valuation',
      label: 'Valuation',
      question: 'Is the price band reasonable vs growth and peers?',
      rating:
        valuation.upperBand?.peRatio !== null && valuation.upperBand?.peRatio !== undefined
          ? valuation.upperBand.peRatio > 70
            ? 'WEAK'
            : valuation.upperBand.peRatio > 35
              ? 'MIXED'
              : 'GOOD'
          : 'UNAVAILABLE',
      note:
        valuation.upperBand?.peRatio !== null && valuation.upperBand?.peRatio !== undefined
          ? `Implied P/E at upper band ₹${ipo.priceBand?.high ?? '—'}: ${valuation.upperBand.peRatio}x.`
          : 'Verified EPS needed to compute P/E.',
    },
  ]);

  const assessmentMatrix: IpoAnalysisAssessmentRow[] = [
    {
      factor: 'Revenue growth',
      rating: revGrowthMultiple !== null ? (revGrowthMultiple >= 2 ? 'EXCELLENT' : 'STRONG') : 'UNAVAILABLE',
      note: revGrowthMultiple !== null ? `${revGrowthMultiple}x over disclosed periods` : 'Pending statements',
    },
    {
      factor: 'Profitability',
      rating: latest?.patCr ? (latest.patCr > 0 ? 'STRONG' : 'CONCERNING') : 'UNAVAILABLE',
      note: latest?.patCr !== null && latest?.patCr !== undefined ? `₹${latest.patCr} Cr in ${latest.period}` : 'Pending statements',
    },
    {
      factor: 'Valuation',
      rating:
        valuation.upperBand?.peRatio !== null && valuation.upperBand?.peRatio !== undefined
          ? valuation.upperBand.peRatio > 80
            ? 'VERY_EXPENSIVE'
            : valuation.upperBand.peRatio > 40
              ? 'MODERATE'
              : 'STRONG'
          : 'UNAVAILABLE',
      note: valuation.upperBand?.peRatio ? `~${valuation.upperBand.peRatio}x P/E at upper band` : 'EPS unavailable',
    },
    {
      factor: 'Issue structure',
      rating: structure.freshIssuePct !== null ? (structure.freshIssuePct >= 70 ? 'STRONG' : structure.freshIssuePct >= 40 ? 'MODERATE' : 'CONCERNING') : 'UNAVAILABLE',
      note:
        structure.freshIssuePct !== null
          ? `${structure.freshIssuePct.toFixed(0)}% Fresh / ${(structure.ofsPct ?? 0).toFixed(0)}% OFS`
          : 'Split unavailable',
    },
    {
      factor: 'Risk disclosures',
      rating: risks.length > 0 ? 'MODERATE' : 'UNAVAILABLE',
      note: risks.length > 0 ? `${risks.length} disclosed risks reviewed` : 'Pending PDF extraction',
    },
  ];

  const subTotal = ipo.subscriptionSummary?.total ?? null;
  const completeness: IpoDeepAnalysisRecord['dataCompleteness'] =
    statements.length >= 2 && profile && risks.length > 0
      ? 'HIGH'
      : statements.length > 0 || profile || objectives.length > 0 || shareholding
        ? 'MODERATE'
        : 'LIMITED';

  return {
    slug: ipo.slug,
    companyName: ipo.companyName,
    headline:
      valuation.upperBand?.peRatio && valuation.upperBand.peRatio > 80
        ? 'Strong growth with steep valuation'
        : statements.length > 0
          ? 'Structured disclosure snapshot'
          : 'Initial IPO snapshot — pending research PDF',
    thesisSummary: profile?.simpleExplanation
      ? profile.simpleExplanation.slice(0, 380)
      : `${ipo.companyName} (${ipo.category}, ${ipo.exchange.replace('_', ' & ')}) ${
          ipo.issueSize ? `is raising ₹${ipo.issueSize} Cr` : 'has an IPO record loaded'
        }${ipo.priceBand?.high ? ` at an upper price band of ₹${ipo.priceBand.high}` : ''}. Upload full RHP/research PDFs for deeper cash-flow, peer, and order-book analysis.`,
    verdict:
      valuation.upperBand?.peRatio && valuation.upperBand.peRatio > 100
        ? 'EXPENSIVE'
        : completeness === 'LIMITED'
          ? 'INSUFFICIENT_DATA'
          : 'BALANCED',
    financialSnapshot: snapshot,
    growthTakeaway:
      revGrowthMultiple !== null
        ? `Revenue scaled ${revGrowthMultiple}x from ${first!.period} to ${latest!.period}.`
        : null,
    valuationHighlights: {
      upperPrice: ipo.priceBand?.high ?? null,
      postIssueMarketCapCr: null,
      peRatio: valuation.upperBand?.peRatio ?? null,
      priceToSales: null,
      pbRatio: null,
      summary: valuation.interpretation,
    },
    keyConcerns,
    fivePointCheck,
    assessmentMatrix,
    peerContext:
      peers.length > 0
        ? {
            peers: peers.slice(0, 5).map((p) => ({
              name: p.companyName,
              peRatio: p.peRatio,
              note: p.businessSegment ?? (p.reportingPeriod ? `Reported ${p.reportingPeriod}` : 'Listed peer'),
            })),
            summary: `${peers.length} peer comparison records loaded from stored disclosures.`,
          }
        : null,
    sentimentNote:
      subTotal !== null
        ? `Recorded total subscription stands at ${subTotal}x (QIB: ${ipo.subscriptionSummary?.qib ?? '—'}x, NII: ${ipo.subscriptionSummary?.nii ?? '—'}x, Retail: ${ipo.subscriptionSummary?.retail ?? '—'}x). Unofficial GMP is excluded.`
        : 'Subscription demand data is not yet finalized. Unofficial GMP is excluded.',
    keyTakeaway:
      'Always evaluate revenue and profit growth alongside cash conversion, customer concentration, order visibility, and the IPO valuation.',
    dataCompleteness: completeness,
    missingDataNotes,
    disclaimer: DEFAULT_DISCLAIMER,
    provider: 'deterministic-fallback',
    model: 'rules-v1',
    generatedAt: new Date().toISOString(),
    dataFingerprint,
  };
}

async function persistAnalysis(record: IpoDeepAnalysisRecord): Promise<void> {
  memoryFallbackStore.set(record.slug, record);
  l1AnalysisCache.set(record.slug, { record, expiresAt: Date.now() + L1_ANALYSIS_TTL_MS });
  if (!getDatabaseStatus().connected) return;
  try {
    await IpoAiAnalysisModel.findOneAndUpdate(
      { slug: record.slug },
      {
        $set: {
          slug: record.slug,
          companyName: record.companyName,
          headline: record.headline,
          thesisSummary: record.thesisSummary,
          verdict: record.verdict,
          financialSnapshot: record.financialSnapshot,
          growthTakeaway: record.growthTakeaway,
          valuationHighlights: record.valuationHighlights,
          keyConcerns: record.keyConcerns,
          fivePointCheck: record.fivePointCheck,
          assessmentMatrix: record.assessmentMatrix,
          peerContext: record.peerContext,
          sentimentNote: record.sentimentNote,
          keyTakeaway: record.keyTakeaway,
          dataCompleteness: record.dataCompleteness,
          missingDataNotes: record.missingDataNotes,
          disclaimer: record.disclaimer,
          provider: record.provider,
          model: record.model,
          generatedAt: record.generatedAt,
          dataFingerprint: record.dataFingerprint,
        },
        $setOnInsert: { _id: `anl-${record.slug}` },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.warn('[ipo-analysis] Failed to persist analysis to MongoDB:', err instanceof Error ? err.message : err);
  }
}

export async function generateAndStoreIpoAnalysis(
  slug: string,
  options: { force?: boolean } = {}
): Promise<{ analysis: IpoDeepAnalysisRecord; cached: boolean }> {
  const normalized = slug.trim().toLowerCase();

  if (!options.force) {
    const existing = await getStoredIpoAnalysis(normalized);
    if (existing) return { analysis: existing, cached: true };
  }

  const pending = inFlightGenerations.get(normalized);
  if (pending && !options.force) {
    const analysis = await pending;
    return { analysis, cached: true };
  }

  const task = (async (): Promise<IpoDeepAnalysisRecord> => {
    const ipo = await getIpoBySlug(normalized);
    if (!ipo) {
      throw new Error(`IPO "${normalized}" not found.`);
    }

    const [profile, statements, peers, shareholding, objectives, risks] = await Promise.all([
      getCompanyProfileAsync(ipo),
      getFinancialStatementsAsync(ipo),
      getPeerComparisonsAsync(ipo),
      getShareholdingAsync(ipo),
      getIssueObjectivesAsync(ipo),
      getRiskDisclosuresAsync(ipo),
    ]);

    const structure = computeIssueStructure(ipo);
    const valuation = getValuationAnalysis(ipo, statements);
    const financialSnapshot = buildFinancialSnapshot(statements);
    const dataFingerprint = computeFingerprint({
      ipo,
      profile,
      statements,
      risks,
      peers,
      objectives,
      shareholding,
    });

    const ai = getAiProvider();
    if (!ai.isConfigured()) {
      const fallback = buildDeterministicFallbackAnalysis({
        ipo,
        profile,
        statements,
        risks,
        peers,
        objectives,
        shareholding,
        dataFingerprint,
      });
      await persistAnalysis(fallback);
      return fallback;
    }

    const dataBundle = {
      company: {
        name: ipo.companyName,
        ipoName: ipo.name,
        category: ipo.category,
        exchange: ipo.exchange,
        industry: ipo.industry,
        status: ipo.status,
        listingGainPct: ipo.listingGainPct,
      },
      issue: {
        priceBand: ipo.priceBand,
        lotSize: ipo.lotSize,
        issueSizeCr: ipo.issueSize,
        freshIssueCr: ipo.freshIssue,
        offerForSaleCr: ipo.offerForSale,
        freshIssuePct: structure.freshIssuePct,
        ofsPct: structure.ofsPct,
        minimumRetailInvestment: structure.minimumRetailInvestment,
        openDate: ipo.openDate,
        closeDate: ipo.closeDate,
        allotmentDate: ipo.allotmentDate,
        listingDate: ipo.listingDate,
      },
      subscription: ipo.subscriptionSummary,
      computedValuation: {
        reportingPeriod: valuation.reportingPeriod,
        eps: valuation.eps,
        peAtUpperBand: valuation.upperBand?.peRatio ?? null,
        peAtLowerBand: valuation.lowerBand?.peRatio ?? null,
      },
      profile: profile
        ? {
            description: profile.description,
            businessModel: profile.businessModel,
            simpleExplanation: profile.simpleExplanation,
            productsAndServices: profile.productsAndServices?.slice(0, 8) ?? [],
            revenueSources: profile.revenueSources?.slice(0, 6) ?? [],
            majorCustomers: profile.majorCustomers?.slice(0, 6) ?? [],
            competitiveAdvantages: profile.competitiveAdvantages?.slice(0, 6) ?? [],
          }
        : null,
      financialStatements: financialSnapshot,
      shareholding: shareholding
        ? {
            preIpoPromoterPct: shareholding.preIpoPromoterPct,
            postIpoPromoterPct: shareholding.postIpoPromoterPct,
            publicPct: shareholding.publicPct,
            notes: shareholding.notes?.slice(0, 4) ?? [],
          }
        : null,
      objectives: objectives.slice(0, 8).map((o) => ({
        category: o.category,
        title: o.title,
        amountCr: o.amountCr,
        pctOfFresh: o.percentageOfFreshIssue,
      })),
      peers: peers.slice(0, 6).map((p) => ({
        name: p.companyName,
        segment: p.businessSegment,
        peRatio: p.peRatio,
        revenue: p.revenue,
        patMarginPct: p.patMarginPct,
        debtToEquity: p.debtToEquity,
      })),
      disclosedRisks: risks.slice(0, 10).map((r) => ({
        category: r.category,
        title: r.title,
        explanation: r.simpleExplanation,
        supporting: r.supportingDisclosure ? r.supportingDisclosure.slice(0, 260) : null,
      })),
    };

    const userPrompt = `Analyze this Indian IPO strictly from the stored database disclosures below and return the structured JSON report.\n\nSTORED_IPO_DATA:\n${JSON.stringify(
      dataBundle,
      null,
      2
    )}`;

    const aiResponse = await ai.generate({
      systemPrompt: ANALYSIS_SYSTEM_PROMPT,
      userPrompt,
      maxTokens: 4096,
      timeoutMs: 45_000,
      jsonMode: true,
    });

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonObject(aiResponse.text));
    } catch {
      throw new Error('AI returned malformed JSON for IPO analysis.');
    }

    const validated = aiAnalysisOutputSchema.parse(parsedJson);

    const record: IpoDeepAnalysisRecord = {
      slug: ipo.slug,
      companyName: ipo.companyName,
      headline: validated.headline,
      thesisSummary: validated.thesisSummary,
      verdict: validated.verdict,
      // Always use authoritative MongoDB financial rows so numbers are never distorted.
      financialSnapshot,
      growthTakeaway: validated.growthTakeaway,
      valuationHighlights: {
        upperPrice: ipo.priceBand?.high ?? null,
        postIssueMarketCapCr: validated.valuationHighlights?.postIssueMarketCapCr ?? null,
        peRatio: valuation.upperBand?.peRatio ?? validated.valuationHighlights?.peRatio ?? null,
        priceToSales: validated.valuationHighlights?.priceToSales ?? null,
        pbRatio: validated.valuationHighlights?.pbRatio ?? null,
        summary:
          validated.valuationHighlights?.summary ??
          valuation.interpretation,
      },
      keyConcerns: validated.keyConcerns,
      fivePointCheck: normalizeFivePointCheck(validated.fivePointCheck),
      assessmentMatrix: validated.assessmentMatrix,
      peerContext:
        validated.peerContext && validated.peerContext.peers.length > 0
          ? validated.peerContext
          : peers.length > 0
            ? {
                peers: peers.slice(0, 5).map((p) => ({
                  name: p.companyName,
                  peRatio: p.peRatio,
                  note: p.businessSegment ?? 'Listed peer',
                })),
                summary: `Compared against ${peers.length} stored peer records.`,
              }
            : null,
      sentimentNote: validated.sentimentNote,
      keyTakeaway: validated.keyTakeaway,
      dataCompleteness: validated.dataCompleteness,
      missingDataNotes: validated.missingDataNotes,
      disclaimer: DEFAULT_DISCLAIMER,
      provider: aiResponse.provider,
      model: aiResponse.model,
      generatedAt: new Date().toISOString(),
      dataFingerprint,
    };

    await persistAnalysis(record);
    return record;
  })();

  inFlightGenerations.set(normalized, task);
  try {
    const analysis = await task;
    return { analysis, cached: false };
  } finally {
    inFlightGenerations.delete(normalized);
  }
}
