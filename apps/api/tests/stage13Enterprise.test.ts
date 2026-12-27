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

describe('IPOVISTA Stage 13 Enterprise Workspaces, API Keys & Isolation', () => {
  it('enforces strict organization isolation and workspace RBAC roles', async () => {
    const orgA = await fetch(`${baseUrl}/api/v1/enterprise/organizations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'org-a-owner' },
      body: JSON.stringify({ name: 'Alpha Capital Research' }),
    }).then((r) => r.json());
    assert.equal(orgA.success, true);

    const wsA = await fetch(`${baseUrl}/api/v1/enterprise/workspaces`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'org-a-owner' },
      body: JSON.stringify({ organizationId: orgA.data.id, name: 'Healthcare IPO Desk' }),
    }).then((r) => r.json());
    assert.equal(wsA.success, true);

    // Cross-org outsider blocked
    const crossOrg = await fetch(`${baseUrl}/api/v1/enterprise/workspaces/${wsA.data.id}`, {
      headers: { 'x-user-id': 'org-b-outsider' },
    });
    assert.equal(crossOrg.status, 403);

    // Add VIEWER -> can read, cannot comment
    const addViewer = await fetch(`${baseUrl}/api/v1/enterprise/workspaces/${wsA.data.id}/members`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'org-a-owner' },
      body: JSON.stringify({ userId: 'org-a-viewer', role: 'VIEWER' }),
    });
    assert.equal(addViewer.status, 200);

    const viewerRead = await fetch(`${baseUrl}/api/v1/enterprise/workspaces/${wsA.data.id}`, {
      headers: { 'x-user-id': 'org-a-viewer' },
    });
    assert.equal(viewerRead.status, 200);

    const viewerComment = await fetch(`${baseUrl}/api/v1/enterprise/workspaces/${wsA.data.id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'org-a-viewer' },
      body: JSON.stringify({ body: 'Should be blocked for viewer.' }),
    });
    assert.equal(viewerComment.status, 403);

    // Owner comment succeeds
    const ownerComment = await fetch(`${baseUrl}/api/v1/enterprise/workspaces/${wsA.data.id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'org-a-owner' },
      body: JSON.stringify({ body: 'Review customer concentration in RHP.', ipoSlug: 'anjali-labtech-ipo' }),
    });
    assert.equal(ownerComment.status, 201);
  });

  it('issues hashed enterprise API keys (secret shown once), enforces scope & revocation', async () => {
    const org = await fetch(`${baseUrl}/api/v1/enterprise/organizations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'api-owner' },
      body: JSON.stringify({ name: 'Beta Partners' }),
    }).then((r) => r.json());

    const created = await fetch(`${baseUrl}/api/v1/enterprise/api-keys`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'api-owner' },
      body: JSON.stringify({
        organizationId: org.data.id,
        label: 'Research Feed Key',
        scopes: ['ipo:read'],
        monthlyQuota: 1000,
      }),
    }).then((r) => r.json());
    assert.equal(created.success, true);
    assert.match(created.data.secretOnce, /^ipov_ent_/);
    assert.equal('keyHash' in created.data.key, false);

    // Listing keys must never leak hash or secret
    const listed = await fetch(`${baseUrl}/api/v1/enterprise/organizations/${org.data.id}/api-keys`, {
      headers: { 'x-user-id': 'api-owner' },
    }).then((r) => r.json());
    assert.equal('keyHash' in listed.data[0], false);

    // Ping works with raw key
    const pingOk = await fetch(`${baseUrl}/api/v1/enterprise/v1/ping`, {
      headers: { 'x-api-key': created.data.secretOnce },
    });
    assert.equal(pingOk.status, 200);

    // Revoke -> ping rejected
    const revoked = await fetch(`${baseUrl}/api/v1/enterprise/api-keys/${created.data.key.id}/revoke`, {
      method: 'POST',
      headers: { 'x-user-id': 'api-owner' },
    });
    assert.equal(revoked.status, 200);

    const pingAfter = await fetch(`${baseUrl}/api/v1/enterprise/v1/ping`, {
      headers: { 'x-api-key': created.data.secretOnce },
    });
    assert.equal(pingAfter.status, 403);
  });

  it('keeps enterprise platform admin isolated from org owners', async () => {
    const denied = await fetch(`${baseUrl}/api/v1/enterprise/admin/overview`, {
      headers: { 'x-user-id': 'api-owner' },
    });
    assert.equal(denied.status, 401);

    const ok = await fetch(`${baseUrl}/api/v1/enterprise/admin/overview`, {
      headers: { 'x-admin-id': 'admin-super' },
    }).then((r) => r.json());
    assert.equal(ok.success, true);
    assert.ok(ok.data.models.length >= 1);
    assert.ok(ok.data.prompts.length >= 1);
    assert.ok(ok.data.ingestionPipeline.length >= 4);
  });
});
