import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { IpoRecord } from '@ipovista/shared-types';
import { createApp } from '../src/app.js';
import { ANJALI_LABTECH_FIXTURE } from '../src/modules/ipo/fixtures/anjaliLabtech.fixture.js';
import {
  applyIpoFilters,
  computeTabCounts,
  deduplicateIpos,
  selectFeaturedIpo,
  sortIpos,
} from '../src/modules/ipo/ipo.query.js';

describe('IPO query service (pure logic)', () => {
  const sampleOfficial: IpoRecord = {
    ...ANJALI_LABTECH_FIXTURE,
    id: 'official-1',
    slug: 'official-open-ipo',
    companyName: 'Official Energy Ltd',
    symbol: 'OFFICIALEN',
    category: 'MAINBOARD',
    status: 'OPEN',
    issueSize: 2500,
    priceBand: { low: 200, high: 220, currency: 'INR' },
    openDate: '2026-12-26',
    closeDate: '2026-12-30',
    listingDate: '2027-01-04',
    isDevelopmentFixture: false,
    sourceStatus: 'VERIFIED_OFFICIAL',
    source: {
      ...ANJALI_LABTECH_FIXTURE.source,
      classification: 'OFFICIAL',
      verificationStatus: 'VERIFIED',
      sourceName: 'NSE',
      sourceType: 'exchange-official',
    },
  };

  it('prefers verified official records over development fixtures in featured ranking', () => {
    const featured = selectFeaturedIpo([ANJALI_LABTECH_FIXTURE, sampleOfficial]);
    assert.equal(featured?.slug, 'official-open-ipo');
  });

  it('deduplicates conflicting records preferring official data', () => {
    const dupOfficial: IpoRecord = {
      ...ANJALI_LABTECH_FIXTURE,
      isDevelopmentFixture: false,
      sourceStatus: 'VERIFIED_OFFICIAL',
    };
    const result = deduplicateIpos([ANJALI_LABTECH_FIXTURE, dupOfficial]);
    assert.equal(result.length, 1);
    assert.equal(result[0].isDevelopmentFixture, false);
  });

  it('computes tab counts accurately', () => {
    const counts = computeTabCounts([ANJALI_LABTECH_FIXTURE, sampleOfficial]);
    assert.equal(counts.all, 2);
    assert.equal(counts.open, 1);
    assert.equal(counts.closed, 1);
    assert.equal(counts.upcoming, 0);
    assert.equal(counts.listed, 0);
  });

  it('filters by category, search, price, and issue size', () => {
    const matches = applyIpoFilters([ANJALI_LABTECH_FIXTURE, sampleOfficial], {
      search: 'anjali',
      category: 'MAINBOARD',
      minPrice: 500,
      maxPrice: 600,
      minIssueSize: 1000,
      maxIssueSize: 1200,
      sortBy: 'openDate',
      sortOrder: 'desc',
      page: 1,
      limit: 20,
    });
    assert.equal(matches.length, 1);
    assert.equal(matches[0].slug, 'anjali-labtech-ipo');
  });

  it('sorts deterministically by issue size and company name', () => {
    const bySizeDesc = sortIpos([ANJALI_LABTECH_FIXTURE, sampleOfficial], 'issueSize', 'desc');
    assert.equal(bySizeDesc[0].slug, 'official-open-ipo');

    const byNameAsc = sortIpos([sampleOfficial, ANJALI_LABTECH_FIXTURE], 'companyName', 'asc');
    assert.equal(byNameAsc[0].slug, 'anjali-labtech-ipo');
  });
});

describe('IPOVISTA Stage 2 HTTP API', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = createApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('GET /health returns ok with devFixturesEnabled', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'ok');
    assert.equal(body.data.devFixturesEnabled, true);
  });

  it('GET /market/overview excludes dev fixture from official counts', async () => {
    const res = await fetch(`${baseUrl}/market/overview`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.data.counts.closed, 0);
    assert.equal(body.data.counts.open, 0);
    assert.equal(body.data.developmentFixtureCount, 1);
    assert.equal(body.data.availability.historicalPerformanceData, 'UNAVAILABLE');
    assert.deepEqual(body.data.listingPerformance, []);
  });

  it('GET /ipo returns Anjali Labtech fixture with provenance and pagination meta', async () => {
    const res = await fetch(`${baseUrl}/ipo?page=1&limit=10&sortBy=openDate&sortOrder=desc`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.meta.pagination.total, 1);
    assert.equal(body.meta.tabCounts.closed, 1);
    assert.equal(body.meta.includesDevelopmentFixtures, true);

    const ipo = body.data[0];
    assert.equal(ipo.slug, 'anjali-labtech-ipo');
    assert.equal(ipo.priceBand.low, 512);
    assert.equal(ipo.priceBand.high, 539);
    assert.equal(ipo.lotSize, 27);
    assert.equal(ipo.issueSize, 1100);
    assert.equal(ipo.freshIssue, 925);
    assert.equal(ipo.offerForSale, 175);
    assert.equal(ipo.openDate, '2026-12-18');
    assert.equal(ipo.closeDate, '2026-12-22');
    assert.equal(ipo.allotmentDate, '2026-12-23');
    assert.equal(ipo.dematRefundDate, '2026-12-24');
    assert.equal(ipo.listingDate, '2026-12-28');
    assert.equal(ipo.subscriptionSummary.total, 108.72);
    assert.equal(ipo.source.sourceType, 'research-document');
    assert.equal(ipo.source.verificationStatus, 'UNVERIFIED');
    assert.equal(ipo.isDevelopmentFixture, true);
  });

  it('GET /ipo filters by search and returns empty array on no match', async () => {
    const hit = await fetch(`${baseUrl}/ipo?search=anjali`).then((r) => r.json() as Promise<any>);
    assert.equal(hit.data.length, 1);

    const miss = await fetch(`${baseUrl}/ipo?search=nonexistentxyz`).then((r) => r.json() as Promise<any>);
    assert.equal(miss.data.length, 0);
  });

  it('GET /ipo rejects invalid query parameters with 400', async () => {
    const res = await fetch(`${baseUrl}/ipo?minPrice=900&maxPrice=100`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'BAD_REQUEST');
  });

  it('static sub-routes (/filters, /open, /upcoming, /recent, /listed) do not collide with /:slug', async () => {
    for (const path of ['/ipo/filters', '/ipo/open', '/ipo/upcoming', '/ipo/recent', '/ipo/listed']) {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.status, 200, `Expected 200 for ${path}`);
    }
  });

  it('GET /ipo/:slug returns detail and 404 for unknown slug', async () => {
    const ok = await fetch(`${baseUrl}/ipo/anjali-labtech-ipo`);
    assert.equal(ok.status, 200);

    const missing = await fetch(`${baseUrl}/ipo/unknown-company-ipo`);
    assert.equal(missing.status, 404);
  });

  it('GET /ipo/:id/gmp stays RESTRICTED with null value and /subscription returns reported total', async () => {
    const gmp = await fetch(`${baseUrl}/ipo/anjali-labtech-ipo/gmp`).then((r) => r.json() as Promise<any>);
    assert.equal(gmp.data.value, null);
    assert.equal(gmp.data.availabilityStatus, 'RESTRICTED');

    const sub = await fetch(`${baseUrl}/ipo/anjali-labtech-ipo/subscription`).then((r) => r.json() as Promise<any>);
    assert.equal(sub.data.length, 1);
    assert.equal(sub.data[0].total, 108.72);
    assert.equal(sub.data[0].source.verificationStatus, 'UNVERIFIED');
  });
});
