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

describe('IPOVISTA Real Authentication (scrypt + HS256 JWT)', () => {
  it('registers safely, rejects privilege escalation & duplicates, verifies /me, rotates refresh, and logs out', async () => {
    const email = `auth-${Date.now()}@example.com`;
    const reg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Test Investor', email, password: 'StrongPassword123', role: 'ADMIN' }),
    });
    assert.equal(reg.status, 201);
    const regJson = await reg.json();
    assert.equal(regJson.data.user.role, 'USER'); // Never trusts client role
    assert.equal('passwordHash' in regJson.data.user, false);

    // Duplicate email rejected
    const dup = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Dup', email, password: 'StrongPassword123' }),
    });
    assert.equal(dup.status, 409);

    // Wrong password rejected
    const badLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    // Valid login succeeds
    const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'StrongPassword123' }),
    }).then((r) => r.json());
    assert.equal(login.success, true);

    // /me works with valid access token, rejects tampered token
    const meOk = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${login.data.accessToken}` },
    });
    assert.equal(meOk.status, 200);
    const meBad = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer tampered.token.here' },
    });
    assert.equal(meBad.status, 401);

    // Refresh rotation: old refresh token cannot be reused
    const rf = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: login.data.refreshToken }),
    });
    assert.equal(rf.status, 200);
    const rfJson = await rf.json();

    const reuse = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: login.data.refreshToken }),
    });
    assert.equal(reuse.status, 401);

    // Logout revokes new refresh token
    await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: rfJson.data.refreshToken }),
    });
    const afterLogout = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: rfJson.data.refreshToken }),
    });
    assert.equal(afterLogout.status, 401);
  });
});
