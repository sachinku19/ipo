import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { recordAuditEvent } from '../src/modules/audit/audit.service.js';

describe('IPOVISTA Stage 7 Admin RBAC, Audit, Revisions & Verification API', () => {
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

  it('rejects unauthenticated and unknown admins (ignores client role header)', async () => {
    const noAuth = await fetch(`${baseUrl}/admin/overview`);
    assert.equal(noAuth.status, 401);

    const spoofed = await fetch(`${baseUrl}/admin/overview`, {
      headers: { 'x-admin-id': 'hacker', 'x-admin-role': 'SUPER_ADMIN' },
    });
    assert.equal(spoofed.status, 403);
  });

  it('enforces granular least-privilege RBAC (READ_ONLY cannot publish, EDITOR cannot publish)', async () => {
    const roRead = await fetch(`${baseUrl}/admin/overview`, {
      headers: { 'x-admin-id': 'admin-readonly' },
    });
    assert.equal(roRead.status, 200);

    const roCreate = await fetch(`${baseUrl}/admin/ipos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-readonly' },
      body: JSON.stringify({ slug: 'blocked-ipo', companyName: 'Blocked', category: 'MAINBOARD', exchange: 'NSE' }),
    });
    assert.equal(roCreate.status, 403);

    // Editor CAN create draft
    const created = await fetch(`${baseUrl}/admin/ipos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-editor' },
      body: JSON.stringify({ slug: 'test-ops-ipo', companyName: 'Test Ops Ltd', category: 'MAINBOARD', exchange: 'NSE_BSE' }),
    });
    assert.equal(created.status, 201);
    const id = ((await created.json()) as any).data.id;

    // Editor CANNOT publish (403)
    const edPub = await fetch(`${baseUrl}/admin/ipos/${id}/publish`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-editor' },
    });
    assert.equal(edPub.status, 403);

    // Optimistic concurrency conflict check (409)
    const stale = await fetch(`${baseUrl}/admin/ipos/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-editor' },
      body: JSON.stringify({ companyName: 'Stale Edit', expectedVersion: 99 }),
    });
    assert.equal(stale.status, 409);

    // Super admin CAN publish
    const pub = await fetch(`${baseUrl}/admin/ipos/${id}/publish`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(pub.status, 200);

    const revs = await fetch(`${baseUrl}/admin/ipos/${id}/revisions`, {
      headers: { 'x-admin-id': 'admin-readonly' },
    }).then((r) => r.json() as Promise<any>);
    assert.ok(revs.data.length >= 1);
  });

  it('approves data review with DATA_VERIFIER role and records audit trail', async () => {
    const approve = await fetch(`${baseUrl}/admin/data-reviews/rev-anjali-eps/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-verifier' },
      body: JSON.stringify({ note: 'Checked against PDF summary' }),
    });
    assert.equal(approve.status, 200);
    const body = (await approve.json()) as any;
    assert.equal(body.data.status, 'APPROVED');
    assert.equal(body.data.reviewedBy, 'admin-verifier');

    const logs = await fetch(`${baseUrl}/admin/audit-logs`, {
      headers: { 'x-admin-id': 'admin-readonly' },
    }).then((r) => r.json() as Promise<any>);
    assert.ok(logs.data.some((l: any) => l.action === 'DATA_REVIEW_APPROVED'));
  });

  it('redacts sensitive secrets from audit logs automatically', () => {
    const evt = recordAuditEvent({
      actorId: 'admin-super',
      actorRole: 'SUPER_ADMIN',
      action: 'SETTINGS_TEST',
      resourceType: 'SYSTEM',
      resourceId: 'cfg-1',
      newValue: { mode: 'safe', apiKey: 'secret-123', password: 'pw', accessToken: 'tok' },
    });
    assert.equal(evt.newValue?.mode, 'safe');
    assert.equal(evt.newValue?.apiKey, '[REDACTED]');
    assert.equal(evt.newValue?.password, '[REDACTED]');
    assert.equal(evt.newValue?.accessToken, '[REDACTED]');
  });

  it('suspends and reactivates user with audit trail and rejects unauthorized admin', async () => {
    const denied = await fetch(`${baseUrl}/admin/users/local-dev-user/suspend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-editor' },
      body: JSON.stringify({ reason: 'Unauthorized attempt' }),
    });
    assert.equal(denied.status, 403);

    const susp = await fetch(`${baseUrl}/admin/users/local-dev-user/suspend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({ reason: 'Routine review' }),
    });
    assert.equal(susp.status, 200);

    const react = await fetch(`${baseUrl}/admin/users/local-dev-user/reactivate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({ reason: 'Cleared' }),
    });
    assert.equal(react.status, 200);
  });
});
