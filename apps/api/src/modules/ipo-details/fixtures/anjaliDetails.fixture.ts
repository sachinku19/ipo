import type {
  CompanyProfile,
  FinancialStatementPeriod,
  IpoDocument,
  IssueObjective,
  PeerComparisonEntry,
  RiskDisclosure,
  ShareholdingStructure,
} from '@ipovista/shared-types';
import { ANJALI_LABTECH_FIXTURE } from '../../ipo/fixtures/anjaliLabtech.fixture.js';

/**
 * Isolated Stage 3 research fixture for Anjali Labtech IPO.
 * Contains ONLY values supplied by the user from their research PDF:
 *   Issue size ₹1,100 Cr | Fresh ₹925 Cr | OFS ₹175 Cr
 *   Price band ₹512–₹539 | Lot 27 | Reported EPS ₹13.40
 * All unprovided statements, peers, shareholding, objectives, risk clauses,
 * and document URLs remain explicitly empty or null — never fabricated.
 */
export const ANJALI_REPORTED_EPS = 13.4;

export function getFixtureCompanyProfile(slug: string): CompanyProfile | null {
  if (slug !== ANJALI_LABTECH_FIXTURE.slug) return null;
  return {
    companyId: ANJALI_LABTECH_FIXTURE.id,
    ipoSlug: slug,
    description: null,
    industry: null,
    businessModel: null,
    simpleExplanation:
      'Detailed business description, revenue segments, and customer disclosures require the verified RHP/DRHP filing. Only headline issue and EPS metrics from the user-provided PDF are loaded in this development fixture.',
    productsAndServices: [],
    revenueSources: [],
    geographicalPresence: null,
    majorCustomers: [],
    competitiveAdvantages: [],
    source: ANJALI_LABTECH_FIXTURE.source,
    lastUpdated: ANJALI_LABTECH_FIXTURE.lastUpdated,
  };
}

export function getFixtureFinancialStatements(slug: string): FinancialStatementPeriod[] {
  if (slug !== ANJALI_LABTECH_FIXTURE.slug) return [];
  return [
    {
      companyId: ANJALI_LABTECH_FIXTURE.id,
      financialYear: 'Reported Period (PDF)',
      isEstimate: false,
      currency: 'INR',
      unit: 'INR_CRORE',
      revenueFromOperations: null,
      otherIncome: null,
      totalIncome: null,
      ebitda: null,
      ebitdaMarginPct: null,
      profitBeforeTax: null,
      profitAfterTax: null,
      patMarginPct: null,
      eps: ANJALI_REPORTED_EPS,
      totalAssets: null,
      totalLiabilities: null,
      netWorth: null,
      borrowings: null,
      cashAndEquivalents: null,
      operatingCashFlow: null,
      investingCashFlow: null,
      financingCashFlow: null,
      source: {
        ...ANJALI_LABTECH_FIXTURE.source,
        extractionMethod: 'DOCUMENT_EXTRACTION',
        pageReference: null,
      },
    },
  ];
}

export function getFixturePeers(_slug: string): PeerComparisonEntry[] {
  return [];
}

export function getFixtureShareholding(slug: string): ShareholdingStructure | null {
  if (slug !== ANJALI_LABTECH_FIXTURE.slug) return null;
  return {
    companyId: ANJALI_LABTECH_FIXTURE.id,
    reportingPeriod: null,
    preIpoPromoterPct: null,
    postIpoPromoterPct: null,
    publicPct: null,
    sharesOfferedThroughOfs: null,
    breakdown: [],
    notes: [
      'Pre-IPO and post-IPO promoter shareholding percentages are not included in the current fixture. Complete disclosures will be imported from the RHP Shareholding Pattern section.',
    ],
    source: ANJALI_LABTECH_FIXTURE.source,
  };
}

export function getFixtureObjectives(_slug: string): IssueObjective[] {
  return [];
}

export function getFixtureRisks(_slug: string): RiskDisclosure[] {
  return [];
}

export function getFixtureDocuments(slug: string): IpoDocument[] {
  if (slug !== ANJALI_LABTECH_FIXTURE.slug) return [];
  return [
    {
      id: 'doc-anjali-research-pdf',
      title: 'User-provided Anjali Labtech IPO Research PDF (local fixture reference)',
      type: 'RESEARCH_PDF',
      url: null, // No external URL invented
      publishedDate: '2026-12-27',
      source: 'User-provided research PDF',
      verificationStatus: 'UNVERIFIED',
      notes: 'Headline issue structure, dates, final subscription, and reported EPS used strictly as a development test fixture.',
    },
  ];
}
