import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

describe('IPOVISTA Stage 8 Security Hardening & Concurrent Smoke Load', () => {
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

  it('sets Helmet security headers and exposes /ready probe', async () => {
    const res = await fetch(`${baseUrl}/ready`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('x-request-id'));
  });

  it('strips NoSQL injection ($ne) and prototype-pollution (__proto__) keys cleanly', async () => {
    const res = await fetch(`${baseUrl}/ipo?%24ne=1&search=anjali`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.data.length, 1);

    const postRes = await fetch(`${baseUrl}/listing-scenarios/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issuePrice: 539,
        lotSize: 27,
        lots: 1,
        __proto__: { polluted: true },
        $where: '1==1',
      }),
    });
    assert.equal(postRes.status, 200);
    assert.equal(({} as any).polluted, undefined);
  });

  it('handles 50 concurrent dashboard/IPO reads with 0 errors and logs real latency percentiles', async () => {
    const urls = [
      `${baseUrl}/health`,
      `${baseUrl}/ipo?limit=10`,
      `${baseUrl}/ipo/anjali-labtech-ipo`,
    ];

    const latencies: number[] = [];
    let failures = 0;

    await Promise.all(
      Array.from({ length: 50 }, async (_, idx) => {
        const target = urls[idx % urls.length];
        const t0 = performance.now();
        const res = await fetch(target);
        latencies.push(performance.now() - t0);
        if (res.status !== 200) failures += 1;
      })
    );

    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)].toFixed(2);
    const p95 = latencies[Math.floor(latencies.length * 0.95)].toFixed(2);
    const max = latencies[latencies.length - 1].toFixed(2);

    console.info(`[load-smoke] 50 concurrent reqs | failures=${failures} | p50=${p50}ms | p95=${p95}ms | max=${max}ms`);
    assert.equal(failures, 0);
  });
});
