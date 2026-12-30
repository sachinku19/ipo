import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import type { IpoRecord } from '@ipovista/shared-types';
import { createApp } from '../src/app.js';
import {
  formatTelemetrySnapshot,
  recordProviderCall,
  resetTelemetryForTests,
} from '../src/modules/reliability/providerTelemetry.js';
import {
  computeIpoCompleteness,
  derivePublicTrustStatus,
  detectConflictsForIpo,
  validateIssueArithmetic,
  validatePriceDiscrepancy,
  validateShareholdingTotal,
  validateTimestampFreshness,
} from '../src/modules/reliability/reliability.engine.js';

function makeIpo(overrides: Partial<IpoRecord> = {}): IpoRecord {
  const now = new Date().toISOString();
  return {
    id: 'test-1',
    name: 'Test IPO',
    slug: 'test-ipo-rel',
    companyName: 'Test Reliability Ltd',
    symbol: 'TESTREL',
    category: 'MAINBOARD',
    exchange: 'NSE_BSE',
    priceBand: { low: 100, high: 106, currency: 'INR' },
    lotSize: 100,
    issueSize: 500,
    freshIssue: 300,
    offerForSale: 200,
    issueUnit: 'INR_CRORE',
    announcementDate: '2026-12-20',
    openDate: '2026-12-28',
    closeDate: '2026-12-30',
    allotmentDate: '2026-12-31',
    dematRefundDate: null,
    listingDate: '2027-01-04',
    status: 'OPEN',
    industry: 'Engineering',
    logoUrl: 'https://example.com/logo.png',
    subscriptionSummary: {
      total: 4.5,
      qib: 2,
      nii: 5,
      retail: 6,
      sourceName: 'NSE',
      verificationStatus: 'VERIFIED',
      recordedAt: now,
    },
    source: {
      provider: 'official',
      sourceName: 'SEBI RHP',
      sourceType: 'sebi-filing',
      classification: 'OFFICIAL',
      verificationStatus: 'VERIFIED',
      url: 'https://www.sebi.gov.in',
      sourceUrl: 'https://www.sebi.gov.in',
      retrievedAt: now,
      fetchedAt: now,
      reportingPeriod: 'FY26',
    },
    sourceStatus: 'VERIFIED_OFFICIAL',
    isDevelopmentFixture: false,
    lastUpdated: now,
    ...overrides,
  };
}

describe('Data Reliability — Validation & Completeness Engine', () => {
  it('validates issue arithmetic with rounding tolerance', () => {
    assert.equal(validateIssueArithmetic({ issueSize: 500, freshIssue: 300, offerForSale: 200 }).ok, true);
    // Small rounding difference within 0.5 Cr tolerance
    assert.equal(validateIssueArithmetic({ issueSize: 500, freshIssue: 300.2, offerForSale: 200 }).ok, true);
    // Real mismatch flagged
    const bad = validateIssueArithmetic({ issueSize: 500, freshIssue: 300, offerForSale: 120 });
    assert.equal(bad.ok, false);
    assert.equal(bad.diffCr, 80);
  });

  it('validates shareholding totals and price discrepancies', () => {
    assert.equal(validateShareholdingTotal([60, 15, 10, 15]).ok, true);
    assert.equal(validateShareholdingTotal([60.2, 15, 10, 15]).ok, true); // rounding OK
    assert.equal(validateShareholdingTotal([60, 15, 10, 5]).ok, false);

    assert.equal(validatePriceDiscrepancy(100, 100.5).ok, true); // 0.5% tolerance OK
    assert.equal(validatePriceDiscrepancy(100, 115).ok, false);
  });

  it('evaluates timestamp freshness and passive provider telemetry states', () => {
    const freshIso = new Date(Date.now() - 2 * 3_600_000).toISOString();
    const staleIso = new Date(Date.now() - 72 * 3_600_000).toISOString();
    assert.equal(validateTimestampFreshness(freshIso, 48).state, 'FRESH');
    assert.equal(validateTimestampFreshness(staleIso, 48).state, 'STALE');
    assert.equal(validateTimestampFreshness(null, 48).state, 'MISSING');

    resetTelemetryForTests();
    recordProviderCall({ id: 'p-test', name: 'Test Feed', category: 'Test', ok: true, durationMs: 120 });
    const okSnap = formatTelemetrySnapshot({ id: 'p-test', name: 'Test Feed', category: 'Test', configured: true, note: '' });
    assert.equal(okSnap.status, 'OPERATIONAL');
    assert.equal(okSnap.successPct, 100);

    for (let i = 0; i < 3; i += 1) {
      recordProviderCall({ id: 'p-test', name: 'Test Feed', category: 'Test', ok: false, durationMs: 300 });
    }
    const downSnap = formatTelemetrySnapshot({ id: 'p-test', name: 'Test Feed', category: 'Test', configured: true, note: '' });
    assert.equal(downSnap.status, 'UNAVAILABLE');
    assert.equal(downSnap.consecutiveFailures, 3);
  });

  it('computes 10-category IPO completeness with honesty disclaimer', () => {
    const comp = computeIpoCompleteness({ ipo: makeIpo(), hasAnchorData: true, hasLockInData: true });
    assert.equal(comp.categories.length, 10);
    assert.ok(comp.overallPct > 50 && comp.overallPct < 100);
    assert.ok(comp.disclaimer.toLowerCase().includes('not automatically guarantee'));

    const trust = derivePublicTrustStatus({ ipo: makeIpo(), unresolvedConflictCount: 1, completenessPct: 90 });
    assert.equal(trust, 'CONFLICTING');
  });

  it('detects cross-source conflicts and stale GMP accurately', () => {
    const ipo = makeIpo({ freshIssue: 300, offerForSale: 100, issueSize: 500 });
    const conflicts = detectConflictsForIpo({
      ipo,
      externalSnapshot: {
        sourceName: 'Alphave',
        sourceUrl: 'https://www.alphave.in/ipo',
        issueSizeCr: 500,
        priceHigh: 120,
        subscriptionTotal: 10,
        gmpAsOf: new Date(Date.now() - 80 * 3_600_000).toISOString(),
      },
    });
    const codes = conflicts.map((c) => c.ruleCode);
    assert.ok(codes.includes('ISSUE_ARITHMETIC_MISMATCH'));
    assert.ok(codes.includes('CROSS_SOURCE_PRICE_MISMATCH'));
    assert.ok(codes.includes('CROSS_SOURCE_SUBSCRIPTION_MISMATCH'));
    assert.ok(codes.includes('STALE_GMP_OBSERVATION'));
  });
});

describe('Data Reliability — HTTP API & Authorization', () => {
  let server: http.Server;
  let baseUrl = '';

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('exposes public overview/sources/completeness and blocks unauth admin actions', async () => {
    const ov = await fetch(`${baseUrl}/reliability/overview`);
    assert.equal(ov.status, 200);
    const ovJson = (await ov.json()) as any;
    assert.equal(ovJson.success, true);
    assert.ok(typeof ovJson.data.overallHealthScore === 'number');

    const comp = await fetch(`${baseUrl}/reliability/completeness?page=1&limit=5`);
    assert.equal(comp.status, 200);

    const unauthScan = await fetch(`${baseUrl}/reliability/admin/run-scan`, { method: 'POST' });
    assert.equal(unauthScan.status, 401);

    const unauthConf = await fetch(`${baseUrl}/reliability/admin/conflicts`);
    assert.equal(unauthConf.status, 401);

    // Admin can run scan & read conflicts cleanly (idempotent duplicate protection)
    const scan1 = await fetch(`${baseUrl}/reliability/admin/run-scan`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(scan1.status, 200);

    const scan2 = await fetch(`${baseUrl}/reliability/admin/run-scan`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(scan2.status, 200);
    const scan2Json = (await scan2.json()) as any;
    assert.equal(scan2Json.data.newConflicts, 0);

    const confRes = await fetch(`${baseUrl}/reliability/admin/conflicts`, {
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(confRes.status, 200);
  });
});
