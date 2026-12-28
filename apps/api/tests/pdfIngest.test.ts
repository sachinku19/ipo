import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import {
  computeCompleteness,
  extractedIpoPayloadSchema,
  slugifyCompany,
} from '../src/modules/ipo-ingestion/pdfIpoExtractor.js';

describe('Admin-only PDF → Structured IPO Ingestion Engine', () => {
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

  it('blocks non-admin requests to /documents/upload and /admin/pdf-ingest/*', async () => {
    const up = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'test.pdf',
        mimeType: 'application/pdf',
        contentBase64: Buffer.from('%PDF-1.4\n%%EOF').toString('base64'),
      }),
    });
    assert.equal(up.status, 401);

    const ext = await fetch(`${baseUrl}/admin/pdf-ingest/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'test.pdf',
        contentBase64: Buffer.from('%PDF-1.4\n%%EOF').toString('base64'),
      }),
    });
    assert.equal(ext.status, 401);

    const drafts = await fetch(`${baseUrl}/admin/pdf-ingest/drafts`);
    assert.equal(drafts.status, 401);
  });

  it('allows admin to list ingestion drafts and validates structured extraction schema', async () => {
    const drafts = await fetch(`${baseUrl}/admin/pdf-ingest/drafts`, {
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(drafts.status, 200);
    const json = (await drafts.json()) as any;
    assert.ok(Array.isArray(json.data));

    const parsed = extractedIpoPayloadSchema.parse({
      companyName: 'Anjali Labtech Limited',
      slug: '',
      priceBandLow: 512,
      priceBandHigh: 539,
      lotSize: 27,
      issueSizeCr: 1100,
      freshIssueCr: 925,
      offerForSaleCr: 175,
    });
    assert.equal(slugifyCompany(parsed.companyName), 'anjali-labtech-ipo');
    assert.equal(parsed.registrar, null);
    assert.deepEqual(parsed.financials, []);

    const stats = computeCompleteness(parsed);
    assert.equal(stats.extractedFieldsCount, 5);
    assert.ok(stats.missingFields.includes('Financial Statements'));
    assert.ok(stats.missingFields.includes('Risk Factors'));
  });
});
