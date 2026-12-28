import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

function makeMinimalPdfBase64(): string {
  const raw =
    '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF';
  return Buffer.from(raw, 'latin1').toString('base64');
}

describe('IPOVISTA Stage 5 AI Research, Documents & Reports API', () => {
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

  it('reports honest AI provider status (matches actual environment)', async () => {
    const res = await fetch(`${baseUrl}/ai-research/status`);
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(typeof body.data.configured, 'boolean');
    assert.equal(
      body.data.mode,
      body.data.configured ? 'LLM_ENABLED' : 'EVIDENCE_RETRIEVAL_ONLY'
    );
  });

  it('rejects non-PDF MIME types and invalid %PDF- headers', async () => {
    const badMime = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({
        filename: 'notes.txt',
        mimeType: 'text/plain',
        contentBase64: Buffer.from('hello').toString('base64'),
      }),
    });
    assert.equal(badMime.status, 400);

    const badMagic = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({
        filename: 'fake.pdf',
        mimeType: 'application/pdf',
        contentBase64: Buffer.from('NOT_A_REAL_PDF').toString('base64'),
      }),
    });
    assert.equal(badMagic.status, 400);
  });

  it('enforces per-user privacy on uploaded documents', async () => {
    const upload = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({
        filename: 'alice-rhp.pdf',
        mimeType: 'application/pdf',
        contentBase64: makeMinimalPdfBase64(),
        ipoSlug: 'anjali-labtech-ipo',
        documentType: 'RHP',
      }),
    });
    const upBody = (await upload.json()) as any;
    assert.equal(upload.status, 202);
    const docId = upBody.data.id;

    // Bob MUST NOT access Alice's document
    const bobGet = await fetch(`${baseUrl}/documents/${docId}`, {
      headers: { 'x-user-id': 'bob' },
    });
    assert.equal(bobGet.status, 404);

    // Alice can read & delete her document
    const aliceGet = await fetch(`${baseUrl}/documents/${docId}`, {
      headers: { 'x-user-id': 'alice' },
    });
    assert.equal(aliceGet.status, 200);

    const del = await fetch(`${baseUrl}/documents/${docId}`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'alice', 'x-admin-id': 'admin-super' },
    });
    assert.equal(del.status, 200);
  });

  it('answers grounded Anjali Labtech questions using deterministic facts and refuses missing evidence', async () => {
    const hit = await fetch(`${baseUrl}/ai-research/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({
        ipoSlug: 'anjali-labtech-ipo',
        question: 'Explain the fresh issue vs OFS split and valuation.',
      }),
    }).then((r) => r.json() as Promise<any>);

    assert.ok(['GROUNDED_EVIDENCE', 'LLM_SYNTHESIS'].includes(hit.data.reply.evidenceStatus));
    if (hit.data.reply.evidenceStatus === 'GROUNDED_EVIDENCE') {
      assert.ok(hit.data.reply.content.includes('84.09%'));
      assert.ok(hit.data.reply.content.includes('40.22'));
    } else {
      assert.ok(hit.data.reply.content.length > 40);
    }

    const miss = await fetch(`${baseUrl}/ai-research/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({
        ipoSlug: null,
        question: 'What was the Q3 FY20 revenue of SpaceX India?',
      }),
    }).then((r) => r.json() as Promise<any>);

    assert.equal(miss.data.reply.evidenceStatus, 'NO_EVIDENCE');
  });

  it('generates, lists, isolates per-user, and deletes structured research reports', async () => {
    const created = await fetch(`${baseUrl}/research-reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({ ipoSlug: 'anjali-labtech-ipo' }),
    });
    const body = (await created.json()) as any;
    assert.equal(created.status, 201);
    const id = body.data.id;
    assert.ok(body.data.sections.length >= 6);
    assert.ok(body.data.missingInformation.length >= 1);

    // Bob cannot view Alice's saved report
    const bobView = await fetch(`${baseUrl}/research-reports/${id}`, {
      headers: { 'x-user-id': 'bob' },
    });
    assert.equal(bobView.status, 404);

    // Alice can delete it
    const del = await fetch(`${baseUrl}/research-reports/${id}`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'alice' },
    });
    assert.equal(del.status, 200);
  });
});
