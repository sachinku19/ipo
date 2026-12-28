import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  CompanyProfile,
  DataSource,
  FinancialStatementPeriod,
  IpoDocument,
  IpoRecord,
  IssueObjective,
  PeerComparisonEntry,
  RiskCategory,
  RiskDisclosure,
  ShareholdingStructure,
} from '@ipovista/shared-types';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { invalidateIpoCache } from '../../database/redis.js';
import { getAiProvider } from '../ai-providers/provider.factory.js';
import { IpoModel } from '../ipo/ipo.model.js';
import { deriveIpoStatusFromDates } from '../ipo/ipo.status.js';
import { IngestionDraftModel, IpoResearchModel, type IngestionDraftDoc } from './ipoResearch.model.js';

const nullableNum = z.preprocess(
  (v) => (v === '' || v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v)) ? null : Number(v)),
  z.number().finite().nullable().catch(null)
);
const nullableStr = z.preprocess(
  (v) => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null),
  z.string().nullable().catch(null)
);
const strArray = z.preprocess(
  (v) => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : []),
  z.array(z.string()).catch([])
);

const riskCategorySchema = z
  .enum([
    'BUSINESS',
    'FINANCIAL',
    'INDUSTRY',
    'CUSTOMER_CONCENTRATION',
    'SUPPLIER_CONCENTRATION',
    'LEGAL_REGULATORY',
    'PROMOTER',
    'OPERATIONAL',
    'MARKET',
  ])
  .catch('BUSINESS');

const objectiveCategorySchema = z
  .enum(['CAPEX', 'DEBT_REPAYMENT', 'WORKING_CAPITAL', 'GENERAL_CORPORATE', 'ACQUISITION', 'OTHER'])
  .catch('OTHER');

export const extractedIpoPayloadSchema = z.object({
  companyName: z.string().trim().min(1).catch('Untitled IPO'),
  slug: z.string().trim().min(1).catch('untitled-ipo'),
  symbol: nullableStr,
  category: z.enum(['MAINBOARD', 'SME']).catch('MAINBOARD'),
  exchange: z.enum(['NSE', 'BSE', 'NSE_BSE']).catch('NSE_BSE'),
  industry: nullableStr,
  status: z
    .enum(['ANNOUNCED', 'UPCOMING', 'OPEN', 'CLOSED', 'ALLOTTED', 'LISTED', 'WITHDRAWN'])
    .catch('UPCOMING'),
  priceBandLow: nullableNum,
  priceBandHigh: nullableNum,
  lotSize: nullableNum,
  issueSizeCr: nullableNum,
  freshIssueCr: nullableNum,
  offerForSaleCr: nullableNum,
  openDate: nullableStr,
  closeDate: nullableStr,
  allotmentDate: nullableStr,
  dematRefundDate: nullableStr,
  listingDate: nullableStr,
  listingGainPct: nullableNum,
  registrar: nullableStr,
  leadManagers: strArray,
  subscription: z
    .object({
      total: nullableNum,
      qib: nullableNum,
      nii: nullableNum,
      retail: nullableNum,
      employee: nullableNum,
    })
    .catch({ total: null, qib: null, nii: null, retail: null, employee: null }),
  profile: z
    .object({
      description: nullableStr,
      businessModel: nullableStr,
      simpleExplanation: nullableStr,
      productsAndServices: strArray,
      revenueSources: strArray,
      geographicalPresence: nullableStr,
      majorCustomers: strArray,
      competitiveAdvantages: strArray,
    })
    .catch({
      description: null,
      businessModel: null,
      simpleExplanation: null,
      productsAndServices: [],
      revenueSources: [],
      geographicalPresence: null,
      majorCustomers: [],
      competitiveAdvantages: [],
    }),
  financials: z
    .array(
      z.object({
        financialYear: z.string().trim().min(1).catch('FY'),
        isEstimate: z.boolean().catch(false),
        revenueCr: nullableNum,
        ebitdaCr: nullableNum,
        ebitdaMarginPct: nullableNum,
        patCr: nullableNum,
        patMarginPct: nullableNum,
        eps: nullableNum,
        netWorthCr: nullableNum,
        borrowingsCr: nullableNum,
        operatingCashFlowCr: nullableNum,
      })
    )
    .catch([]),
  shareholding: z
    .object({
      preIpoPromoterPct: nullableNum,
      postIpoPromoterPct: nullableNum,
      publicPct: nullableNum,
      promoters: strArray,
      notes: strArray,
    })
    .catch({ preIpoPromoterPct: null, postIpoPromoterPct: null, publicPct: null, promoters: [], notes: [] }),
  objectives: z
    .array(
      z.object({
        category: objectiveCategorySchema,
        title: z.string().trim().min(1).catch('Use of proceeds'),
        description: nullableStr,
        amountCr: nullableNum,
        percentageOfFreshIssue: nullableNum,
      })
    )
    .catch([]),
  peers: z
    .array(
      z.object({
        companyName: z.string().trim().min(1).catch('Peer'),
        ticker: nullableStr,
        reportingPeriod: nullableStr,
        revenueCr: nullableNum,
        ebitdaMarginPct: nullableNum,
        patMarginPct: nullableNum,
        eps: nullableNum,
        peRatio: nullableNum,
        debtToEquity: nullableNum,
      })
    )
    .catch([]),
  risks: z
    .array(
      z.object({
        category: riskCategorySchema,
        title: z.string().trim().min(1).catch('Risk Factor'),
        simpleExplanation: z.string().trim().catch(''),
        pageReference: nullableStr,
      })
    )
    .catch([]),
});

export type ExtractedIpoPayload = z.infer<typeof extractedIpoPayloadSchema>;

// In-memory fallback when MongoDB is disconnected (dev/test)
const memoryDrafts = new Map<string, IngestionDraftDoc>();

export function slugifyCompany(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/\blimited\b|\bltd\b|\bpvt\b|\bprivate\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base) return `ipo-${Date.now()}`;
  return base.endsWith('-ipo') ? base : `${base}-ipo`;
}

function normalizeIsoDate(raw: string | null): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

export function computeCompleteness(p: ExtractedIpoPayload): {
  extractedFieldsCount: number;
  totalTrackableFields: number;
  missingFields: string[];
} {
  const checks: Array<[string, boolean]> = [
    ['Company Name', Boolean(p.companyName && p.companyName !== 'Untitled IPO')],
    ['Price Band', p.priceBandLow !== null || p.priceBandHigh !== null],
    ['Lot Size', p.lotSize !== null],
    ['Issue Size', p.issueSizeCr !== null],
    ['Fresh Issue / OFS', p.freshIssueCr !== null || p.offerForSaleCr !== null],
    ['Open & Close Dates', Boolean(p.openDate || p.closeDate)],
    ['Allotment Date', Boolean(p.allotmentDate)],
    ['Listing Date', Boolean(p.listingDate)],
    ['Registrar', Boolean(p.registrar)],
    ['Lead Managers', p.leadManagers.length > 0],
    ['Subscription Breakdown', p.subscription.total !== null || p.subscription.retail !== null],
    ['Business Profile', Boolean(p.profile.description || p.profile.businessModel)],
    ['Financial Statements', p.financials.length > 0],
    ['Promoter Shareholding', p.shareholding.preIpoPromoterPct !== null || p.shareholding.postIpoPromoterPct !== null],
    ['Objects of Issue', p.objectives.length > 0],
    ['Peer Comparisons', p.peers.length > 0],
    ['Risk Factors', p.risks.length > 0],
  ];

  const missingFields = checks.filter(([, ok]) => !ok).map(([label]) => label);
  return {
    extractedFieldsCount: checks.length - missingFields.length,
    totalTrackableFields: checks.length,
    missingFields,
  };
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

const EXTRACTION_SYSTEM_PROMPT = `You are a senior Indian IPO financial data extraction engine for IPOVISTA.
Extract ONLY facts explicitly written in the provided PDF text into a single valid JSON object.

STRICT ANTI-HALLUCINATION RULES:
- Return ONLY raw JSON matching the exact schema below. No markdown fences, no commentary.
- NEVER invent, guess, or estimate missing values. Use null for any missing scalar and [] for any missing list.
- Convert monetary values clearly labeled in INR Crores to numbers in Crores (e.g. "₹1,100 Cr" -> 1100, "₹514.97 Cr" -> 514.97). Do not convert lot prices or per-share prices/EPS.
- Dates MUST be ISO YYYY-MM-DD (e.g., "18 Dec 2026" -> "2026-12-18").
- Status must be one of: ANNOUNCED, UPCOMING, OPEN, CLOSED, ALLOTTED, LISTED, WITHDRAWN.
- Category must be MAINBOARD or SME. Exchange must be NSE, BSE, or NSE_BSE.
- Risk category must be one of: BUSINESS, FINANCIAL, INDUSTRY, CUSTOMER_CONCENTRATION, SUPPLIER_CONCENTRATION, LEGAL_REGULATORY, PROMOTER, OPERATIONAL, MARKET.
- Objective category must be one of: CAPEX, DEBT_REPAYMENT, WORKING_CAPITAL, GENERAL_CORPORATE, ACQUISITION, OTHER.

REQUIRED JSON SHAPE:
{
  "companyName": "string",
  "slug": "lowercase-hyphen-ipo",
  "symbol": "string|null",
  "category": "MAINBOARD|SME",
  "exchange": "NSE|BSE|NSE_BSE",
  "industry": "string|null",
  "status": "UPCOMING",
  "priceBandLow": number|null,
  "priceBandHigh": number|null,
  "lotSize": number|null,
  "issueSizeCr": number|null,
  "freshIssueCr": number|null,
  "offerForSaleCr": number|null,
  "openDate": "YYYY-MM-DD|null",
  "closeDate": "YYYY-MM-DD|null",
  "allotmentDate": "YYYY-MM-DD|null",
  "dematRefundDate": "YYYY-MM-DD|null",
  "listingDate": "YYYY-MM-DD|null",
  "listingGainPct": number|null,
  "registrar": "string|null",
  "leadManagers": ["string"],
  "subscription": { "total": number|null, "qib": number|null, "nii": number|null, "retail": number|null, "employee": number|null },
  "profile": {
    "description": "string|null",
    "businessModel": "string|null",
    "simpleExplanation": "string|null",
    "productsAndServices": ["string"],
    "revenueSources": ["string"],
    "geographicalPresence": "string|null",
    "majorCustomers": ["string"],
    "competitiveAdvantages": ["string"]
  },
  "financials": [{
    "financialYear": "FY25",
    "isEstimate": false,
    "revenueCr": number|null,
    "ebitdaCr": number|null,
    "ebitdaMarginPct": number|null,
    "patCr": number|null,
    "patMarginPct": number|null,
    "eps": number|null,
    "netWorthCr": number|null,
    "borrowingsCr": number|null,
    "operatingCashFlowCr": number|null
  }],
  "shareholding": {
    "preIpoPromoterPct": number|null,
    "postIpoPromoterPct": number|null,
    "publicPct": number|null,
    "promoters": ["string"],
    "notes": ["string"]
  },
  "objectives": [{
    "category": "CAPEX",
    "title": "string",
    "description": "string|null",
    "amountCr": number|null,
    "percentageOfFreshIssue": number|null
  }],
  "peers": [{
    "companyName": "string",
    "ticker": "string|null",
    "reportingPeriod": "string|null",
    "revenueCr": number|null,
    "ebitdaMarginPct": number|null,
    "patMarginPct": number|null,
    "eps": number|null,
    "peRatio": number|null,
    "debtToEquity": number|null
  }],
  "risks": [{
    "category": "BUSINESS",
    "title": "string",
    "simpleExplanation": "string",
    "pageReference": "string|null"
  }]
}`;

export async function extractTextViaPython(
  documentId: string,
  contentBase64: string
): Promise<{ pageCount: number; fullText: string; errors: string[] }> {
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    try {
      const res = await fetch(`${env.ANALYTICS_SERVICE_URL.replace(/\/+$/, '')}/api/v1/ai/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: documentId, content_base64: contentBase64 }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Python PDF extraction service returned HTTP ${res.status}`);
      }
      const json = (await res.json()) as any;
      const pages: Array<{ page_number?: number; pageNumber?: number; text?: string }> = json?.data?.pages ?? [];
      const fullText = pages
        .map((p) => `--- PAGE ${p.page_number ?? p.pageNumber ?? '?'} ---\n${String(p.text ?? '').trim()}`)
        .join('\n\n');
      return {
        pageCount: Number(json?.data?.page_count ?? pages.length),
        fullText,
        errors: Array.isArray(json?.data?.errors) ? json.data.errors.map(String) : [],
      };
    } catch (err) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : 'PDF service unreachable';
  throw new Error(`Unable to extract PDF text via Python service (${msg}). If Render free tier was sleeping, retry in 10 seconds.`);
}

export async function extractStructuredIpoFromPdf(params: {
  filename: string;
  contentBase64: string;
  actorId: string;
}): Promise<IngestionDraftDoc> {
  const provider = getAiProvider();
  if (!provider.isConfigured()) {
    throw new Error('AI provider is not configured on the server. Set AI_PROVIDER and API key in environment.');
  }

  const draftId = `ing-${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  const extracted = await extractTextViaPython(draftId, params.contentBase64);
  if (!extracted.fullText.trim()) {
    throw new Error(
      extracted.errors[0] ||
        'No selectable text was found in this PDF. Upload a text-based PDF (RHP/DRHP or research paper).'
    );
  }

  // Safely cap text length to fit model context while keeping full research papers readable
  const clippedText = extracted.fullText.slice(0, 48_000);

  const aiResp = await provider.generate({
    systemPrompt: EXTRACTION_SYSTEM_PROMPT,
    userPrompt: `Extract all structured Indian IPO data from "${params.filename}" (${extracted.pageCount} pages):\n\n${clippedText}`,
    maxTokens: 8192,
    timeoutMs: 45_000,
    jsonMode: true,
  });

  const jsonString = stripJsonFences(aiResp.text);
  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(jsonString);
  } catch (err) {
    console.warn('[pdf-ingest] JSON parse failed:', err instanceof Error ? err.message : 'parse error');
    throw new Error('AI returned incomplete JSON for this PDF (likely hit output limit). Please try again or upload a concise research summary PDF.');
  }

  const validated = extractedIpoPayloadSchema.parse(rawParsed);
  validated.slug = slugifyCompany(validated.slug !== 'untitled-ipo' ? validated.slug : validated.companyName);
  validated.openDate = normalizeIsoDate(validated.openDate);
  validated.closeDate = normalizeIsoDate(validated.closeDate);
  validated.allotmentDate = normalizeIsoDate(validated.allotmentDate);
  validated.dematRefundDate = normalizeIsoDate(validated.dematRefundDate);
  validated.listingDate = normalizeIsoDate(validated.listingDate);
  validated.status = deriveIpoStatusFromDates(
    {
      openDate: validated.openDate,
      closeDate: validated.closeDate,
      allotmentDate: validated.allotmentDate,
      listingDate: validated.listingDate,
    },
    validated.status
  );

  const stats = computeCompleteness(validated);

  const draft: IngestionDraftDoc = {
    _id: draftId,
    filename: params.filename,
    status: 'EXTRACTED',
    pageCount: extracted.pageCount,
    extractedFieldsCount: stats.extractedFieldsCount,
    totalTrackableFields: stats.totalTrackableFields,
    missingFields: stats.missingFields,
    modelUsed: aiResp.model,
    providerUsed: aiResp.provider,
    publishedSlug: null,
    payload: validated as unknown as Record<string, unknown>,
    errorMessage: null,
    createdBy: params.actorId,
    createdAt: now,
    updatedAt: now,
  };

  if (getDatabaseStatus().connected) {
    await IngestionDraftModel.create(draft);
  } else {
    memoryDrafts.set(draftId, draft);
  }

  return draft;
}

export async function listIngestionDrafts(): Promise<IngestionDraftDoc[]> {
  if (getDatabaseStatus().connected) {
    return IngestionDraftModel.find().sort({ createdAt: -1 }).limit(50).lean<IngestionDraftDoc[]>();
  }
  return Array.from(memoryDrafts.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getIngestionDraftById(id: string): Promise<IngestionDraftDoc | null> {
  if (getDatabaseStatus().connected) {
    return IngestionDraftModel.findById(id).lean<IngestionDraftDoc>();
  }
  return memoryDrafts.get(id) ?? null;
}

export async function deleteIngestionDraft(id: string): Promise<boolean> {
  if (getDatabaseStatus().connected) {
    const res = await IngestionDraftModel.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }
  return memoryDrafts.delete(id);
}

export async function publishExtractedIpo(params: {
  draftId: string;
  rawPayload: unknown;
  actorId: string;
}): Promise<{ slug: string; ipo: IpoRecord; draft: IngestionDraftDoc }> {
  const existing = await getIngestionDraftById(params.draftId);
  if (!existing) {
    throw new Error('Ingestion draft not found.');
  }

  const p = extractedIpoPayloadSchema.parse(params.rawPayload);
  const slug = slugifyCompany(p.slug !== 'untitled-ipo' ? p.slug : p.companyName);
  const now = new Date().toISOString();
  const source: DataSource = {
    provider: 'admin-pdf-ingestion',
    sourceName: `Admin Research PDF (${existing.filename})`,
    sourceType: 'research-document',
    classification: 'OFFICIAL',
    verificationStatus: 'VERIFIED',
    url: null,
    sourceUrl: null,
    retrievedAt: now,
    fetchedAt: now,
    reportingPeriod: p.financials[p.financials.length - 1]?.financialYear ?? null,
  };

  const hasSub =
    p.subscription.total !== null ||
    p.subscription.qib !== null ||
    p.subscription.nii !== null ||
    p.subscription.retail !== null;

  const openDate = normalizeIsoDate(p.openDate);
  const closeDate = normalizeIsoDate(p.closeDate);
  const allotmentDate = normalizeIsoDate(p.allotmentDate);
  const dematRefundDate = normalizeIsoDate(p.dematRefundDate);
  const listingDate = normalizeIsoDate(p.listingDate);
  const computedStatus = deriveIpoStatusFromDates(
    { openDate, closeDate, allotmentDate, listingDate },
    p.status
  );
  p.openDate = openDate;
  p.closeDate = closeDate;
  p.allotmentDate = allotmentDate;
  p.dematRefundDate = dematRefundDate;
  p.listingDate = listingDate;
  p.status = computedStatus;

  const ipoRecord: IpoRecord = {
    id: `pdf-${slug}`,
    name: p.companyName.toLowerCase().endsWith('ipo') ? p.companyName : `${p.companyName} IPO`,
    slug,
    companyName: p.companyName,
    symbol: p.symbol,
    category: p.category,
    exchange: p.exchange,
    logoUrl: null,
    industry: p.industry,
    priceBand:
      p.priceBandLow !== null || p.priceBandHigh !== null
        ? { low: p.priceBandLow, high: p.priceBandHigh, currency: 'INR' }
        : null,
    lotSize: p.lotSize,
    issueSize: p.issueSizeCr,
    freshIssue: p.freshIssueCr,
    offerForSale: p.offerForSaleCr,
    issueUnit: 'INR_CRORE',
    announcementDate: null,
    openDate,
    closeDate,
    allotmentDate,
    dematRefundDate,
    listingDate,
    status: computedStatus,
    sourceStatus: 'VERIFIED_OFFICIAL',
    subscriptionSummary: hasSub
      ? {
          total: p.subscription.total,
          qib: p.subscription.qib,
          nii: p.subscription.nii,
          retail: p.subscription.retail,
          employee: p.subscription.employee,
          shareholder: null,
          recordedAt: now,
          sourceName: source.sourceName,
          verificationStatus: 'VERIFIED',
        }
      : null,
    listingGainPct: p.listingGainPct,
    source,
    isDevelopmentFixture: false,
    lastUpdated: now,
  };

  const companyProfile: CompanyProfile = {
    companyId: ipoRecord.id,
    ipoSlug: slug,
    description: p.profile.description,
    industry: p.industry,
    businessModel: p.profile.businessModel,
    simpleExplanation: p.profile.simpleExplanation,
    productsAndServices: p.profile.productsAndServices,
    revenueSources: p.profile.revenueSources,
    geographicalPresence: p.profile.geographicalPresence,
    majorCustomers: p.profile.majorCustomers,
    competitiveAdvantages: p.profile.competitiveAdvantages,
    source,
    lastUpdated: now,
  };

  const financialStatements: FinancialStatementPeriod[] = p.financials.map((f) => ({
    companyId: ipoRecord.id,
    financialYear: f.financialYear,
    isEstimate: f.isEstimate,
    currency: 'INR',
    unit: 'INR_CRORE',
    revenueFromOperations: f.revenueCr,
    otherIncome: null,
    totalIncome: f.revenueCr,
    ebitda: f.ebitdaCr,
    ebitdaMarginPct: f.ebitdaMarginPct,
    profitBeforeTax: null,
    profitAfterTax: f.patCr,
    patMarginPct: f.patMarginPct,
    eps: f.eps,
    totalAssets: null,
    totalLiabilities: null,
    netWorth: f.netWorthCr,
    borrowings: f.borrowingsCr,
    cashAndEquivalents: null,
    operatingCashFlow: f.operatingCashFlowCr,
    investingCashFlow: null,
    financingCashFlow: null,
    source,
  }));

  const shareholding: ShareholdingStructure | null =
    p.shareholding.preIpoPromoterPct !== null ||
    p.shareholding.postIpoPromoterPct !== null ||
    p.shareholding.promoters.length > 0
      ? {
          companyId: ipoRecord.id,
          reportingPeriod: p.financials[p.financials.length - 1]?.financialYear ?? null,
          preIpoPromoterPct: p.shareholding.preIpoPromoterPct,
          postIpoPromoterPct: p.shareholding.postIpoPromoterPct,
          publicPct: p.shareholding.publicPct,
          sharesOfferedThroughOfs: null,
          breakdown: [
            {
              label: p.shareholding.promoters.length > 0 ? `Promoters (${p.shareholding.promoters.join(', ')})` : 'Promoters',
              category: 'PROMOTER',
              preIpoPct: p.shareholding.preIpoPromoterPct,
              postIpoPct: p.shareholding.postIpoPromoterPct,
            },
            ...(p.shareholding.publicPct !== null
              ? [{ label: 'Public / Others', category: 'PUBLIC' as const, preIpoPct: null, postIpoPct: p.shareholding.publicPct }]
              : []),
          ],
          notes: p.shareholding.notes,
          source,
        }
      : null;

  const objectives: IssueObjective[] = p.objectives.map((o, idx) => ({
    id: `${slug}-obj-${idx + 1}`,
    category: o.category,
    title: o.title,
    description: o.description,
    amountCr: o.amountCr,
    percentageOfFreshIssue: o.percentageOfFreshIssue,
    source,
  }));

  const peers: PeerComparisonEntry[] = p.peers.map((peer) => ({
    companyName: peer.companyName,
    ticker: peer.ticker,
    businessSegment: p.industry,
    reportingPeriod: peer.reportingPeriod,
    revenue: peer.revenueCr,
    revenueGrowthPct: null,
    ebitdaMarginPct: peer.ebitdaMarginPct,
    pat: null,
    patMarginPct: peer.patMarginPct,
    eps: peer.eps,
    peRatio: peer.peRatio,
    debtToEquity: peer.debtToEquity,
    isIssuer: peer.companyName.toLowerCase().includes(p.companyName.toLowerCase().slice(0, 6)),
    source,
  }));

  const risks: RiskDisclosure[] = p.risks.map((r, idx) => ({
    id: `${slug}-risk-${idx + 1}`,
    category: r.category as RiskCategory,
    title: r.title,
    simpleExplanation: r.simpleExplanation,
    supportingDisclosure: null,
    sourceDocument: existing.filename,
    pageReference: r.pageReference,
    isAiInterpretation: true,
    verificationStatus: 'VERIFIED',
  }));

  const documents: IpoDocument[] = [
    {
      id: `${slug}-doc-src`,
      title: existing.filename,
      type: 'RESEARCH_PDF',
      url: null,
      publishedDate: now.slice(0, 10),
      source: source.sourceName,
      verificationStatus: 'VERIFIED',
      notes: `Extracted via ${existing.providerUsed} (${existing.modelUsed}) from ${existing.pageCount} page(s).`,
    },
  ];

  const stats = computeCompleteness(p);
  const updatedDraft: IngestionDraftDoc = {
    ...existing,
    status: 'PUBLISHED',
    publishedSlug: slug,
    extractedFieldsCount: stats.extractedFieldsCount,
    totalTrackableFields: stats.totalTrackableFields,
    missingFields: stats.missingFields,
    payload: { ...p, slug } as unknown as Record<string, unknown>,
    updatedAt: now,
  };

  if (getDatabaseStatus().connected) {
    // Never write string `_id` into IpoModel (uses default ObjectId) or inside $set on updates (immutable)
    const { id: _ignoredIpoId, ...ipoWrite } = ipoRecord;
    await IpoModel.findOneAndUpdate(
      { slug },
      { $set: ipoWrite },
      { upsert: true, new: true }
    );
    await IpoResearchModel.findOneAndUpdate(
      { slug },
      {
        $setOnInsert: { _id: `res-${slug}` },
        $set: {
          slug,
          companyName: p.companyName,
          companyProfile,
          financialStatements,
          shareholding,
          peers,
          objectives,
          risks,
          documents,
          leadManagers: p.leadManagers,
          registrar: p.registrar,
          extractionMeta: {
            sourceFilename: existing.filename,
            pageCount: existing.pageCount,
            modelUsed: existing.modelUsed,
            extractedFieldsCount: stats.extractedFieldsCount,
            totalTrackableFields: stats.totalTrackableFields,
            missingFields: stats.missingFields,
            ingestedBy: params.actorId,
            ingestedAt: now,
          },
        },
      },
      { upsert: true, new: true }
    );
    const { _id: _ignoredDraftId, ...draftWrite } = updatedDraft;
    await IngestionDraftModel.findByIdAndUpdate(existing._id, { $set: draftWrite });
    await invalidateIpoCache();
  } else {
    memoryDrafts.set(existing._id, updatedDraft);
  }

  return { slug, ipo: ipoRecord, draft: updatedDraft };
}
