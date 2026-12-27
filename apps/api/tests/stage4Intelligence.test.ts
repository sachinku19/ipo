import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

describe('IPOVISTA Stage 4 GMP, Subscription & Listing Scenarios API', () => {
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

  it('GET /gmp returns RESTRICTED with empty items when compliance gate is disabled', async () => {
    const res = await fetch(`${baseUrl}/gmp`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.data.enabled, false);
    assert.deepEqual(body.data.items, []);
    assert.equal(body.meta.dataStatus, 'RESTRICTED');
  });

  it('GET /gmp/:slug and /:id/history respect compliance gate', async () => {
    const detail = await fetch(`${baseUrl}/gmp/anjali-labtech-ipo`).then((r) => r.json() as Promise<any>);
    assert.equal(detail.data.enabled, false);
    assert.equal(detail.data.latest, null);
    assert.deepEqual(detail.data.history, []);

    const hist = await fetch(`${baseUrl}/gmp/anjali-labtech-ipo/history`).then((r) => r.json() as Promise<any>);
    assert.equal(hist.meta.dataStatus, 'RESTRICTED');
    assert.deepEqual(hist.data, []);
  });

  it('GET /subscription returns reported Anjali Labtech snapshot cleanly', async () => {
    const res = await fetch(`${baseUrl}/subscription?search=anjali`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].total, 108.72);
    assert.equal(body.data[0].verificationStatus, 'UNVERIFIED');
    assert.equal(body.data[0].isDevelopmentFixture, true);

    const hist = await fetch(`${baseUrl}/subscription/anjali-labtech-ipo/history`).then((r) => r.json() as Promise<any>);
    assert.equal(hist.data.length, 1);
    assert.equal(hist.data[0].total, 108.72);
  });

  it('POST /listing-scenarios/calculate computes bearish, neutral, and bullish accurately', async () => {
    const res = await fetch(`${baseUrl}/listing-scenarios/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issuePrice: 539,
        lotSize: 27,
        lots: 1,
        scenarios: [
          { name: 'Bearish', assumedReturnPct: -10 },
          { name: 'Neutral', assumedReturnPct: 0 },
          { name: 'Bullish', assumedReturnPct: 25 },
        ],
      }),
    });
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(body.data.investmentAmount, 14553);
    assert.equal(body.data.scenarios[0].profitOrLoss, -1455.3);
    assert.equal(body.data.scenarios[1].profitOrLoss, 0);
    assert.equal(body.data.scenarios[2].returnPct, 25);
  });

  it('POST /listing-scenarios/calculate rejects zero lot size with 400', async () => {
    const res = await fetch(`${baseUrl}/listing-scenarios/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issuePrice: 539, lotSize: 0, lots: 1 }),
    });
    assert.equal(res.status, 400);
  });
});
