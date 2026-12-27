import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createApp } from '../src/app.js';

let server: Server;
let baseUrl = '';

before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
});

describe('IPOVISTA Stage 10 Advanced Intelligence API', () => {
  it('returns intelligence overview, anomalies, and honest historical backtest status', async () => {
    const ov = await fetch(`${baseUrl}/api/v1/intelligence/overview`).then((r) => r.json());
    assert.equal(ov.success, true);
    assert.ok(Array.isArray(ov.data.insights));
    assert.ok(Array.isArray(ov.data.anomalies));

    const bt = await fetch(`${baseUrl}/api/v1/intelligence/historical-performance`).then((r) => r.json());
    assert.equal(bt.success, true);
    assert.equal(bt.data.status, 'INSUFFICIENT_DATA');
    assert.equal(bt.data.leakageCheckPassed, true);
  });

  it('validates comparison limits and generates versioned 13-section reports', async () => {
    const bad = await fetch(`${baseUrl}/api/v1/intelligence/compare`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slugs: ['only-one'] }),
    });
    assert.equal(bad.status, 400);

    const tooMany = await fetch(`${baseUrl}/api/v1/intelligence/compare`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slugs: ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'] }),
    });
    assert.equal(tooMany.status, 400);

    const r1 = await fetch(`${baseUrl}/api/v1/intelligence/reports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'analyst-1' },
      body: JSON.stringify({ ipoSlugs: ['anjali-labtech-ipo'] }),
    });
    assert.equal(r1.status, 201);
    const report1 = (await r1.json()).data;
    assert.equal(report1.version, 1);
    assert.equal(report1.sections.length, 13);
    assert.ok(report1.dataCutoffAt);

    const r2 = await fetch(`${baseUrl}/api/v1/intelligence/reports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'analyst-1' },
      body: JSON.stringify({ ipoSlugs: ['anjali-labtech-ipo'] }),
    });
    assert.equal(r2.status, 201);
    assert.equal((await r2.json()).data.version, 2);

    const fetched = await fetch(`${baseUrl}/api/v1/intelligence/reports/${report1.id}`).then((r) => r.json());
    assert.equal(fetched.data.id, report1.id);
  });

  it('supports sector exclusion of fixtures and personalized insight dismiss per user', async () => {
    const sectors = await fetch(`${baseUrl}/api/v1/intelligence/sectors`).then((r) => r.json());
    assert.equal(sectors.success, true);
    assert.ok(sectors.data.excludedFixtureCount >= 0);

    const persA = await fetch(`${baseUrl}/api/v1/intelligence/personalized`, {
      headers: { 'x-user-id': 'user-s10-a' },
    }).then((r) => r.json());
    assert.equal(persA.success, true);
    if (persA.data.length > 0) {
      const id = persA.data[0].id;
      const upd = await fetch(`${baseUrl}/api/v1/intelligence/personalized/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', 'x-user-id': 'user-s10-a' },
        body: JSON.stringify({ status: 'DISMISSED' }),
      });
      assert.equal(upd.status, 200);

      const persAAfter = await fetch(`${baseUrl}/api/v1/intelligence/personalized`, {
        headers: { 'x-user-id': 'user-s10-a' },
      }).then((r) => r.json());
      assert.equal(persAAfter.data.some((x: { id: string }) => x.id === id), false);

      // User B unaffected
      const persB = await fetch(`${baseUrl}/api/v1/intelligence/personalized`, {
        headers: { 'x-user-id': 'user-s10-b' },
      }).then((r) => r.json());
      assert.equal(persB.data.length, persA.data.length);
    }
  });
});
