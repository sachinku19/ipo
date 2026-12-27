import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

describe('Admin JWT authentication & production lockdown', () => {
  let server: Server;
  let baseUrl: string;
  const originalNodeEnv = env.NODE_ENV;
  const originalAdminEmails = env.ADMIN_EMAILS;

  before(async () => {
    const app = createApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;
  });

  after(async () => {
    (env as { NODE_ENV: string }).NODE_ENV = originalNodeEnv;
    (env as { ADMIN_EMAILS: string }).ADMIN_EMAILS = originalAdminEmails;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('blocks x-admin-id spoofing when NODE_ENV is production', async () => {
    (env as { NODE_ENV: string }).NODE_ENV = 'production';
    const res = await fetch(`${baseUrl}/admin/overview`, {
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(res.status, 401);
  });

  it('rejects regular USER JWT on admin endpoints (403)', async () => {
    (env as { NODE_ENV: string }).NODE_ENV = 'production';
    (env as { ADMIN_EMAILS: string }).ADMIN_EMAILS = 'owner@ipovista.test';

    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Regular User', email: 'regular-user@ipovista.test', password: 'Password123!' }),
    });
    assert.equal(reg.status, 201);
    const regJson = (await reg.json()) as any;
    assert.equal(regJson.data.user.role, 'USER');

    const denied = await fetch(`${baseUrl}/admin/overview`, {
      headers: { Authorization: `Bearer ${regJson.data.accessToken}` },
    });
    assert.equal(denied.status, 403);
  });

  it('promotes ADMIN_EMAILS user and allows JWT access to admin overview in production', async () => {
    (env as { NODE_ENV: string }).NODE_ENV = 'production';
    (env as { ADMIN_EMAILS: string }).ADMIN_EMAILS = 'owner@ipovista.test';

    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Owner Admin', email: 'owner@ipovista.test', password: 'OwnerPassword123!' }),
    });
    assert.equal(reg.status, 201);
    const regJson = (await reg.json()) as any;
    assert.equal(regJson.data.user.role, 'ADMIN');

    const ok = await fetch(`${baseUrl}/admin/overview`, {
      headers: { Authorization: `Bearer ${regJson.data.accessToken}` },
    });
    assert.equal(ok.status, 200);
  });
});
