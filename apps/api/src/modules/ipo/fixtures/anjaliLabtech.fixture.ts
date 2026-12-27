import type { IpoRecord } from '@ipovista/shared-types';

/**
 * Isolated Development Research Fixture — Anjali Labtech IPO.
 *
 * Provenance rules:
 * - Strictly derived from user-provided research PDF values.
 * - Marked as reported (`UNVERIFIED`), NOT independently verified live data.
 * - Does NOT include unofficial GMP or estimated listing price.
 * - Disabled in production (`NODE_ENV === 'production'`).
 * - Excluded from official dashboard KPI counts.
 */
const RECORDED_DATE = '2026-12-27';
const RECORDED_ISO = '2026-12-27T00:00:00.000Z';

export const ANJALI_LABTECH_FIXTURE: IpoRecord = {
  id: 'dev-fixture-anjali-labtech',
  name: 'Anjali Labtech IPO',
  slug: 'anjali-labtech-ipo',
  companyName: 'Anjali Labtech',
  symbol: null,
  category: 'MAINBOARD',
  exchange: 'NSE_BSE',
  logoUrl: null,
  industry: null,
  priceBand: {
    low: 512,
    high: 539,
    currency: 'INR',
  },
  lotSize: 27,
  issueSize: 1100,
  freshIssue: 925,
  offerForSale: 175,
  issueUnit: 'INR_CRORE',
  announcementDate: null,
  openDate: '2026-12-18',
  closeDate: '2026-12-22',
  allotmentDate: '2026-12-23',
  dematRefundDate: '2026-12-24',
  listingDate: '2026-12-28',
  status: 'CLOSED',
  sourceStatus: 'UNVERIFIED_OBSERVATION',
  subscriptionSummary: {
    total: 108.72,
    qib: null,
    nii: null,
    retail: null,
    employee: null,
    shareholder: null,
    recordedAt: RECORDED_ISO,
    sourceName: 'User-provided Anjali Labtech IPO research PDF',
    verificationStatus: 'UNVERIFIED',
  },
  listingGainPct: null,
  source: {
    provider: 'dev-research-fixture',
    sourceName: 'User-provided Anjali Labtech IPO research PDF',
    sourceType: 'research-document',
    classification: 'ESTIMATED',
    verificationStatus: 'UNVERIFIED',
    url: null,
    sourceUrl: null,
    retrievedAt: RECORDED_ISO,
    fetchedAt: RECORDED_ISO,
    reportingPeriod: 'December 2026',
    recordedAt: RECORDED_DATE,
    environment: 'development',
  },
  isDevelopmentFixture: true,
  lastUpdated: RECORDED_ISO,
};

export function loadDevelopmentFixtures(enabled: boolean): IpoRecord[] {
  if (!enabled) return [];
  return [{ ...ANJALI_LABTECH_FIXTURE }];
}
