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

describe('JWT-scoped Investor Persistence (Watchlist, Applications, Portfolio)', () => {
  it('ignores forged x-user-id when Bearer JWT is present and rejects tampered tokens with 401', async () => {
    const regA = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Investor A',
        email: `inv-a-${Date.now()}@example.com`,
        password: 'StrongPassword123',
      }),
    }).then((r) => r.json());
    const tokenA = regA.data.accessToken;

    const regB = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Investor B',
        email: `inv-b-${Date.now()}@example.com`,
        password: 'StrongPassword123',
      }),
    }).then((r) => r.json());
    const tokenB = regB.data.accessToken;

    // Tampered token rejected
    const bad = await fetch(`${baseUrl}/api/v1/watchlist`, {
      headers: { Authorization: 'Bearer fake.invalid.token' },
    });
    assert.equal(bad.status, 401);

    // User A creates watchlist item even with forged x-user-id pointing to B
    const created = await fetch(`${baseUrl}/api/v1/watchlist`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
        'x-user-id': regB.data.user.id,
      },
      body: JSON.stringify({ ipoSlug: 'jwt-scoped-test-ipo', companyName: 'JWT Test Co' }),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.data.userId, regA.data.user.id);

    // User B cannot see User A's watchlist
    const listB = await fetch(`${baseUrl}/api/v1/watchlist`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    }).then((r) => r.json());
    assert.equal(listB.data.length, 0);

    // User A sees own item
    const listA = await fetch(`${baseUrl}/api/v1/watchlist`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    }).then((r) => r.json());
    assert.equal(listA.data.length, 1);
  });
});
