import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import {
  computeAnchorSummary,
  computeLockInExpiryDate,
  computeRiskIndicators,
  enrichLockInEvent,
} from '../src/modules/institutional/institutional.analytics.js';
import type { AnchorAllocationDoc, LockInEventDoc } from '../src/modules/institutional/institutional.model.js';

describe('Institutional Investor Intelligence — Analytics Engine', () => {
  it('supports variable lock-in durations accurately', () => {
    assert.equal(computeLockInExpiryDate('2026-12-31', 30), '2027-01-30');
    assert.equal(computeLockInExpiryDate('2026-12-31', 90), '2027-03-31');
    assert.equal(computeLockInExpiryDate('2026-12-31', 180), '2027-06-29');
    assert.equal(computeLockInExpiryDate('2026-12-31', 548), '2028-07-01');
    assert.equal(computeLockInExpiryDate('2026-12-31', 1095), '2029-12-30');
  });

  it('computes anchor book totals, Top-3 share, and HHI concentration', () => {
    const sample: AnchorAllocationDoc[] = [
      {
        _id: 'a1',
        ipoSlug: 'test-ipo',
        companyName: 'Test Co',
        investorName: 'Alpha MF',
        investorLogoUrl: null,
        category: 'MUTUAL_FUND',
        sharesAllocated: 500000,
        allocationPrice: 100,
        investmentAmountCr: 50,
        pctOfTotalIssue: 10,
        pctOfAnchorBook: 50,
        allocationDate: '2026-12-20',
        sourceName: 'NSE Filing',
        sourceUrl: null,
        sourceType: 'exchange-official',
        verificationStatus: 'VERIFIED',
        notes: null,
        dedupeKey: 'k1',
        createdBy: 'admin',
        createdAt: '2026-12-20T00:00:00Z',
        updatedAt: '2026-12-20T00:00:00Z',
      },
      {
        _id: 'a2',
        ipoSlug: 'test-ipo',
        companyName: 'Test Co',
        investorName: 'Beta FII',
        investorLogoUrl: null,
        category: 'FII',
        sharesAllocated: 300000,
        allocationPrice: 100,
        investmentAmountCr: 30,
        pctOfTotalIssue: 6,
        pctOfAnchorBook: 30,
        allocationDate: '2026-12-20',
        sourceName: 'NSE Filing',
        sourceUrl: null,
        sourceType: 'exchange-official',
        verificationStatus: 'VERIFIED',
        notes: null,
        dedupeKey: 'k2',
        createdBy: 'admin',
        createdAt: '2026-12-20T00:00:00Z',
        updatedAt: '2026-12-20T00:00:00Z',
      },
      {
        _id: 'a3',
        ipoSlug: 'test-ipo',
        companyName: 'Test Co',
        investorName: 'Gamma Insurance',
        investorLogoUrl: null,
        category: 'INSURANCE',
        sharesAllocated: 200000,
        allocationPrice: 100,
        investmentAmountCr: 20,
        pctOfTotalIssue: 4,
        pctOfAnchorBook: 20,
        allocationDate: '2026-12-20',
        sourceName: 'NSE Filing',
        sourceUrl: null,
        sourceType: 'exchange-official',
        verificationStatus: 'VERIFIED',
        notes: null,
        dedupeKey: 'k3',
        createdBy: 'admin',
        createdAt: '2026-12-20T00:00:00Z',
        updatedAt: '2026-12-20T00:00:00Z',
      },
    ];

    const summary = computeAnchorSummary(sample);
    assert.equal(summary.investorCount, 3);
    assert.equal(summary.totalSharesAllocated, 1_000_000);
    assert.equal(summary.totalInvestmentCr, 100);
    assert.equal(summary.top3ConcentrationPct, 100);
    assert.equal(summary.herfindahlIndex, 0.38); // 0.5² + 0.3² + 0.2²
    assert.equal(summary.categoryBreakdown[0].category, 'MUTUAL_FUND');
  });

  it('distinguishes eligibility to sell from confirmed sales and marks missing data unavailable', () => {
    const emptyRisks = computeRiskIndicators({
      anchorSummary: computeAnchorSummary([]),
      lockIns: [],
      shareholding: [],
    });
    assert.equal(emptyRisks.length, 4);
    assert.ok(emptyRisks.every((r) => r.level === 'UNAVAILABLE'));

    const ev: LockInEventDoc = {
      _id: 'l1',
      ipoSlug: 'test-ipo',
      companyName: 'Test Co',
      holderCategory: 'ANCHOR_30D',
      holderLabel: 'Anchor 50%',
      lockInDays: 30,
      baseDate: '2026-12-30',
      expiryDate: '2027-01-29',
      sharesUnlocking: 10_000_000,
      totalOutstandingShares: 100_000_000,
      pctOfOutstandingShares: null,
      issuePriceRef: 300,
      sourceName: 'SEBI Filing',
      sourceUrl: null,
      sourceType: 'sebi-filing',
      verificationStatus: 'VERIFIED',
      notes: null,
      dedupeKey: 'lk1',
      createdBy: 'admin',
      createdAt: '2026-12-30T00:00:00Z',
      updatedAt: '2026-12-30T00:00:00Z',
    };

    const enriched = enrichLockInEvent(ev, { livePrice: 350, now: new Date('2026-12-30T06:00:00Z') });
    assert.equal(enriched.pctOfOutstandingShares, 10);
    assert.equal(enriched.estimatedOverhangCr, 350); // 1Cr shares * 350 / 1Cr = 350 Cr
    assert.equal(enriched.classification, 'ELIGIBLE_TO_SELL_NOT_CONFIRMED_SALE');
    assert.equal(enriched.referencePriceSource, 'LIVE_MARKET');

    const risks = computeRiskIndicators({
      anchorSummary: computeAnchorSummary([]),
      lockIns: [enriched],
      shareholding: [],
      issueSizeCr: 500,
    });
    assert.equal(risks.find((r) => r.id === 'HIGH_UNLOCK_CONCENTRATION')?.level, 'HIGH');
    assert.equal(risks.find((r) => r.id === 'SIGNIFICANT_OVERHANG')?.level, 'HIGH');
  });
});

describe('Institutional Investor Intelligence — HTTP API', () => {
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

  it('serves overview publicly, protects admin writes, prevents duplicates, and supports pagination', async () => {
    // Public overview
    const ovRes = await fetch(`${baseUrl}/institutional/overview`);
    assert.equal(ovRes.status, 200);
    const ovJson = (await ovRes.json()) as any;
    assert.equal(ovJson.success, true);
    assert.ok(Array.isArray(ovJson.data.riskIndicators));

    // Unauthenticated write rejected (401)
    const unauth = await fetch(`${baseUrl}/institutional/anchors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ipoSlug: 'oswal-cables-ipo',
        investorName: 'Test Fund',
        category: 'MUTUAL_FUND',
        allocationDate: '2026-12-27',
        sourceName: 'NSE Filing',
      }),
    });
    assert.equal(unauth.status, 401);

    // Admin create anchor (201)
    const anchorPayload = {
      ipoSlug: 'inst-test-ipo',
      companyName: 'Inst Test Ltd',
      investorName: 'Apex Mutual Fund',
      category: 'MUTUAL_FUND',
      sharesAllocated: 250000,
      allocationPrice: 200,
      allocationDate: '2026-12-27',
      sourceName: 'NSE Anchor Sheet',
      verificationStatus: 'VERIFIED',
    };
    const cr = await fetch(`${baseUrl}/institutional/anchors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify(anchorPayload),
    });
    assert.equal(cr.status, 201);
    const crJson = (await cr.json()) as any;
    const anchorId = crJson.data.id;
    assert.equal(crJson.data.investmentAmountCr, 5);

    // Duplicate rejected (409)
    const dup = await fetch(`${baseUrl}/institutional/anchors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify(anchorPayload),
    });
    assert.equal(dup.status, 409);

    // Filter + paginate anchors
    const ls = await fetch(`${baseUrl}/institutional/anchors?ipoSlug=inst-test-ipo&page=1&limit=10`);
    assert.equal(ls.status, 200);
    const lsJson = (await ls.json()) as any;
    assert.equal(lsJson.data.items.length, 1);
    assert.equal(lsJson.data.pagination.total, 1);

    // Admin create lock-in event with custom 45-day lock-in
    const lck = await fetch(`${baseUrl}/institutional/lockins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({
        ipoSlug: 'inst-test-ipo',
        companyName: 'Inst Test Ltd',
        holderCategory: 'OTHER_CUSTOM',
        holderLabel: 'Strategic Tranche',
        lockInDays: 45,
        baseDate: '2026-12-30',
        sharesUnlocking: 500000,
        totalOutstandingShares: 10000000,
        issuePriceRef: 200,
        sourceName: 'SEBI Lock-in Notice',
        verificationStatus: 'VERIFIED',
      }),
    });
    assert.equal(lck.status, 201);
    const lckJson = (await lck.json()) as any;
    assert.equal(lckJson.data.expiryDate, '2027-02-13');
    assert.equal(lckJson.data.pctOfOutstandingShares, 5);
    assert.equal(lckJson.data.estimatedOverhangCr, 10);

    // Dossier merges anchors + lock-ins + risk flags
    const dos = await fetch(`${baseUrl}/institutional/ipo/inst-test-ipo`);
    assert.equal(dos.status, 200);
    const dosJson = (await dos.json()) as any;
    assert.equal(dosJson.data.anchors.length, 1);
    assert.equal(dosJson.data.lockIns.length, 1);

    // Cleanup
    const delA = await fetch(`${baseUrl}/institutional/anchors/${anchorId}`, {
      method: 'DELETE',
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(delA.status, 200);

    const delL = await fetch(`${baseUrl}/institutional/lockins/${lckJson.data.id}`, {
      method: 'DELETE',
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(delL.status, 200);
  });
});
