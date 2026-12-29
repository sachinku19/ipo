import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { computeGmpConsensus, type RawGmpObservationInput } from '../src/modules/gmp/gmp.consensus.js';

const NOW = Date.parse('2026-12-28T12:00:00.000Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

function makeObs(
  overrides: Partial<RawGmpObservationInput> & { id: string; value: number; sourceName: string }
): RawGmpObservationInput {
  return {
    ipoId: 'ipo-1',
    ipoSlug: 'sample-ipo',
    companyName: 'Sample IPO Limited',
    category: 'MAINBOARD',
    sourceUrl: 'https://example.com/report',
    sourceType: 'unofficial-tracker',
    observedAt: hoursAgo(2),
    fetchedAt: hoursAgo(1),
    verificationStatus: 'UNVERIFIED',
    reportingNotes: null,
    ...overrides,
  };
}

describe('GMP Multi-Source Consensus & Outlier Rejection Engine', () => {
  it('deduplicates per source, flags stale entries, and rejects IQR outliers transparently', () => {
    const observations: RawGmpObservationInput[] = [
      // Same source posted twice — older 50 MUST be marked SUPERSEDED
      makeObs({ id: '1', sourceName: 'Tracker A', value: 20, observedAt: hoursAgo(1) }),
      makeObs({ id: '2', sourceName: 'tracker a', value: 50, observedAt: hoursAgo(10) }),
      // Three more fresh consistent sources
      makeObs({ id: '3', sourceName: 'Tracker B', value: 19, observedAt: hoursAgo(2) }),
      makeObs({ id: '4', sourceName: 'Tracker C', value: 21, observedAt: hoursAgo(3) }),
      makeObs({ id: '5', sourceName: 'Tracker D', value: 22, observedAt: hoursAgo(4) }),
      // Extreme outlier — MUST be kept in sources[] with isOutlier=true & excluded from weight
      makeObs({ id: '6', sourceName: 'Noisy Site E', value: 95, observedAt: hoursAgo(1) }),
      // Stale entry (> 72h old) — MUST be marked STALE
      makeObs({ id: '7', sourceName: 'Old Blog F', value: 12, observedAt: hoursAgo(90) }),
    ];

    const result = computeGmpConsensus(observations, {
      nowMs: NOW,
      upperPriceBand: 100,
      lotSize: 150,
    });

    assert.ok(result);
    assert.equal(result.totalObservations, 7);
    assert.equal(result.uniqueSourcesCount, 6);
    assert.equal(result.includedSourcesCount, 4);
    assert.equal(result.outlierCount, 1);
    assert.equal(result.staleCount, 1);
    assert.equal(result.algorithm.outlierMethod, 'IQR_TUKEY_1.5');
    // Consensus stays right around ₹20.5 instead of getting distorted by ₹95 or superseded ₹50
    assert.ok(result.weightedAverage !== null && result.weightedAverage >= 19.5 && result.weightedAverage <= 21.5);
    assert.equal(result.median, 20.5);
    assert.equal(result.consensusPctOfBand, result.weightedAverage);
    assert.equal(result.impliedListingPrice, 100 + result.weightedAverage!);
    assert.equal(result.confidence, 'HIGH');

    const outlier = result.sources.find((s) => s.id === '6');
    assert.equal(outlier?.isOutlier, true);
    assert.equal(outlier?.weightPct, 0);
    assert.equal(outlier?.excludeReason, 'OUTLIER');

    const superseded = result.sources.find((s) => s.id === '2');
    assert.equal(superseded?.isSuperseded, true);
    assert.equal(superseded?.excludeReason, 'SUPERSEDED');

    const stale = result.sources.find((s) => s.id === '7');
    assert.equal(stale?.isStale, true);
    assert.equal(stale?.excludeReason, 'STALE');

    // Normalized weights of included entries sum to ~100%
    const sumWeights = result.sources.reduce((acc, s) => acc + s.weightPct, 0);
    assert.ok(Math.abs(sumWeights - 100) < 0.2);
  });

  it('weights fresher observations higher via 24h exponential decay', () => {
    const observations: RawGmpObservationInput[] = [
      makeObs({ id: 'fresh', sourceName: 'Site A', value: 30, observedAt: hoursAgo(0) }),
      makeObs({ id: 'older', sourceName: 'Site B', value: 10, observedAt: hoursAgo(48) }),
    ];

    const result = computeGmpConsensus(observations, { nowMs: NOW });
    assert.ok(result);
    // 48h old = 2 half-lives = 0.25 weight vs 1.0 weight → weighted avg = (30*1 + 10*0.25)/1.25 = 26
    assert.equal(result.weightedAverage, 26);
    assert.equal(result.simpleAverage, 20);
  });

  it('respects GMP_MODULE_ENABLED=false compliance gate and protects POST /observations', async () => {
    const prev = env.GMP_MODULE_ENABLED;
    const prevCode = env.GMP_ACCESS_CODE;
    env.GMP_MODULE_ENABLED = false;
    env.GMP_ACCESS_CODE = '';
    const app = createApp();
    const server: Server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    try {
      const listRes = await fetch(`${baseUrl}/gmp/consensus`);
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as any;
      assert.equal(listJson.data.enabled, false);
      assert.deepEqual(listJson.data.items, []);
      assert.equal(listJson.meta.dataStatus, 'RESTRICTED');

      const postUnauth = await fetch(`${baseUrl}/gmp/observations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(postUnauth.status, 401);
    } finally {
      env.GMP_MODULE_ENABLED = prev;
      env.GMP_ACCESS_CODE = prevCode;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('enforces server-side GMP_ACCESS_CODE with signed tokens and rejects invalid/missing tokens', async () => {
    const prevEnabled = env.GMP_MODULE_ENABLED;
    const prevCode = env.GMP_ACCESS_CODE;
    env.GMP_MODULE_ENABLED = true;
    env.GMP_ACCESS_CODE = 'test-secret-code-123';

    const app = createApp();
    const server: Server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    try {
      // Locked status before unlock
      const statusBefore = await fetch(`${baseUrl}/gmp/access-status`);
      const statusBeforeJson = (await statusBefore.json()) as any;
      assert.equal(statusBeforeJson.data.protected, true);
      assert.equal(statusBeforeJson.data.unlocked, false);

      // Data route blocked with 401 GMP_LOCKED
      const blocked = await fetch(`${baseUrl}/gmp/consensus`);
      assert.equal(blocked.status, 401);
      assert.equal(blocked.headers.get('x-robots-tag'), 'noindex, nofollow');

      // Wrong passcode rejected
      const wrong = await fetch(`${baseUrl}/gmp/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'wrong-code' }),
      });
      assert.equal(wrong.status, 401);

      // Tampered token rejected
      const tampered = await fetch(`${baseUrl}/gmp/consensus`, {
        headers: { 'x-gmp-token': 'fake.signature' },
      });
      assert.equal(tampered.status, 401);

      // Correct passcode returns signed token
      const unlockRes = await fetch(`${baseUrl}/gmp/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'test-secret-code-123' }),
      });
      assert.equal(unlockRes.status, 200);
      const unlockJson = (await unlockRes.json()) as any;
      assert.equal(unlockJson.data.unlocked, true);
      assert.ok(typeof unlockJson.data.token === 'string' && unlockJson.data.token.includes('.'));

      // Unlocked access succeeds with valid token
      const okRes = await fetch(`${baseUrl}/gmp/consensus`, {
        headers: { 'x-gmp-token': unlockJson.data.token },
      });
      assert.equal(okRes.status, 200);
    } finally {
      env.GMP_MODULE_ENABLED = prevEnabled;
      env.GMP_ACCESS_CODE = prevCode;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
