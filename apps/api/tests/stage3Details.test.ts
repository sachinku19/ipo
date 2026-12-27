import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

describe('IPOVISTA Stage 3 Deep Financial Intelligence API', () => {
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

  it('computes Anjali Labtech Fresh Issue vs OFS split accurately', async () => {
    const res = await fetch(`${baseUrl}/ipo/anjali-labtech-ipo/issue-structure`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.data.totalIssueSize, 1100);
    assert.equal(body.data.freshIssue, 925);
    assert.equal(body.data.offerForSale, 175);
    assert.equal(body.data.freshIssuePct, 84.09);
    assert.equal(body.data.ofsPct, 15.91);
    assert.equal(body.data.minimumRetailInvestment, 539 * 27);
  });

  it('computes Anjali Labtech valuation P/E at lower band, upper band, and custom price', async () => {
    const res = await fetch(`${baseUrl}/ipo/anjali-labtech-ipo/valuation?price=600`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.data.eps, 13.4);
    assert.equal(body.data.lowerBand.peRatio, 38.21);
    assert.equal(body.data.upperBand.peRatio, 40.22);
    assert.ok(body.data.caveats.some((c: string) => c.includes('44.78')));
  });

  it('rejects non-positive hypothetical price with 400', async () => {
    const res = await fetch(`${baseUrl}/ipo/anjali-labtech-ipo/valuation?price=-10`);
    assert.equal(res.status, 400);
  });

  it('returns structured financial statements & derived ratios without fabricated periods', async () => {
    const res = await fetch(`${baseUrl}/ipo/anjali-labtech-ipo/financials`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.data.statements.length, 1);
    assert.equal(body.data.statements[0].eps, 13.4);
    assert.equal(body.data.statements[0].revenueFromOperations, null);
    assert.equal(body.data.analytics.freshIssuePct, 84.09);
    assert.equal(body.data.analytics.ofsPct, 15.91);
    assert.equal(body.data.analytics.peAtUpperBand, 40.22);
  });

  it('returns honest empty arrays/nulls for unprovided peers, objectives, risks, and fake-free documents', async () => {
    const [profile, peers, shareholding, objectives, risks, docs] = await Promise.all([
      fetch(`${baseUrl}/ipo/anjali-labtech-ipo/profile`).then((r) => r.json() as Promise<any>),
      fetch(`${baseUrl}/ipo/anjali-labtech-ipo/peers`).then((r) => r.json() as Promise<any>),
      fetch(`${baseUrl}/ipo/anjali-labtech-ipo/shareholding`).then((r) => r.json() as Promise<any>),
      fetch(`${baseUrl}/ipo/anjali-labtech-ipo/objectives`).then((r) => r.json() as Promise<any>),
      fetch(`${baseUrl}/ipo/anjali-labtech-ipo/risks`).then((r) => r.json() as Promise<any>),
      fetch(`${baseUrl}/ipo/anjali-labtech-ipo/documents`).then((r) => r.json() as Promise<any>),
    ]);

    assert.equal(profile.data.companyId, 'dev-fixture-anjali-labtech');
    assert.deepEqual(peers.data, []);
    assert.equal(shareholding.data.preIpoPromoterPct, null);
    assert.deepEqual(objectives.data, []);
    assert.deepEqual(risks.data, []);
    assert.equal(docs.data.length, 1);
    assert.equal(docs.data[0].url, null); // No invented URL
  });

  it('returns 404 on unknown slug across Stage 3 sub-routes', async () => {
    const res = await fetch(`${baseUrl}/ipo/non-existent-slug/valuation`);
    assert.equal(res.status, 404);
  });
});
