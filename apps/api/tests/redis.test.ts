import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import {
  cacheGetJson,
  cacheSetJson,
  getRedisStatus,
  isTokenRevoked,
  revokeTokenJti,
} from '../src/database/redis.js';

describe('Redis cache & token revocation helper (graceful fallback)', () => {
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

  it('reports redis status in /ready endpoint without failing when disconnected', async () => {
    const res = await fetch(`${baseUrl}/ready`);
    assert.equal(res.status, 200);
    const json = (await res.json()) as any;
    assert.ok(['connected', 'disconnected', 'not_configured'].includes(json.data.redis));
  });

  it('safely no-ops cache calls when Redis is not connected', async () => {
    const status = getRedisStatus();
    if (!status.connected) {
      await cacheSetJson('test:noop', { hello: 'world' }, 30);
      const val = await cacheGetJson('test:noop');
      assert.equal(val, null);
    } else {
      assert.equal(status.status, 'connected');
    }
  });

  it('revokes and detects refresh token JTIs via Redis or memory fallback', async () => {
    const testJti = `jti-test-${Date.now()}`;
    assert.equal(await isTokenRevoked(testJti), false);
    await revokeTokenJti(testJti, 60);
    assert.equal(await isTokenRevoked(testJti), true);
  });
});
