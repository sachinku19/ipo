import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { issueTokenPair } from '../src/modules/auth/auth.crypto.js';

describe('Structured One-Time AI IPO Analysis', () => {
  let server: Server;
  let baseUrl: string;
  let savedDevFixtures: boolean;
  let savedAiProvider: typeof env.AI_PROVIDER;
  let testSlug = 'anjali-labtech-ipo';

  before(async () => {
    savedDevFixtures = env.DEV_FIXTURES_ENABLED;
    savedAiProvider = env.AI_PROVIDER;
    env.DEV_FIXTURES_ENABLED = true;
    // Keep unit tests deterministic and offline
    env.AI_PROVIDER = 'none';

    const app = createApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    // Use whatever IPO exists first, fallback to fixture slug
    const listRes = await fetch(`${baseUrl}/ipo`);
    const listJson = (await listRes.json()) as any;
    const first = listJson?.data?.[0]?.slug;
    if (typeof first === 'string' && first.length > 0) testSlug = first;
  });

  after(async () => {
    env.DEV_FIXTURES_ENABLED = savedDevFixtures;
    env.AI_PROVIDER = savedAiProvider;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('requires sign-in to generate, caches once generated, and restricts force regenerate to admins', async () => {
    // 1. Public GET works before generation
    const initialRes = await fetch(`${baseUrl}/ipo/${testSlug}/ai-analysis`);
    assert.equal(initialRes.status, 200);
    const initialJson = (await initialRes.json()) as any;
    assert.equal(initialJson.data.analysis, null);
    assert.equal(initialJson.data.cached, false);

    // 2. Unauthenticated POST is blocked
    const unauthRes = await fetch(`${baseUrl}/ipo/${testSlug}/ai-analysis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(unauthRes.status, 401);

    // 3. Regular signed-in user generates once (cached: false)
    const userToken = issueTokenPair({ id: 'user-1', email: 'investor@example.com', name: 'Investor', role: 'USER' }).accessToken;
    const genRes = await fetch(`${baseUrl}/ipo/${testSlug}/ai-analysis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(genRes.status, 201);
    const genJson = (await genRes.json()) as any;
    assert.equal(genJson.data.cached, false);
    assert.ok(genJson.data.analysis);
    assert.equal(genJson.data.analysis.slug, testSlug);
    assert.equal(genJson.data.analysis.fivePointCheck.length, 5);
    assert.ok(genJson.data.analysis.disclaimer.length > 10);
    const firstGeneratedAt = genJson.data.analysis.generatedAt;

    // 4. Subsequent GET returns stored analysis immediately
    const cachedGetRes = await fetch(`${baseUrl}/ipo/${testSlug}/ai-analysis`);
    assert.equal(cachedGetRes.status, 200);
    const cachedGetJson = (await cachedGetRes.json()) as any;
    assert.equal(cachedGetJson.data.cached, true);
    assert.equal(cachedGetJson.data.analysis.generatedAt, firstGeneratedAt);

    // 5. Subsequent POST without force returns cached record (no redundant generation)
    const cachedPostRes = await fetch(`${baseUrl}/ipo/${testSlug}/ai-analysis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(cachedPostRes.status, 200);
    const cachedPostJson = (await cachedPostRes.json()) as any;
    assert.equal(cachedPostJson.data.cached, true);
    assert.equal(cachedPostJson.data.analysis.generatedAt, firstGeneratedAt);

    // 6. Regular user cannot force-regenerate
    const forbidRes = await fetch(`${baseUrl}/ipo/${testSlug}/ai-analysis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ force: true }),
    });
    assert.equal(forbidRes.status, 403);

    // 7. Admin CAN force-regenerate
    const adminToken = issueTokenPair({ id: 'admin-1', email: 'admin@example.com', name: 'Admin', role: 'ADMIN' }).accessToken;
    const regenRes = await fetch(`${baseUrl}/ipo/${testSlug}/ai-analysis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ force: true }),
    });
    assert.equal(regenRes.status, 201);
    const regenJson = (await regenRes.json()) as any;
    assert.equal(regenJson.data.cached, false);
  });
});
