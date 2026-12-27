import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { normalizeUpstoxIpo } from '../src/integrations/upstoxProvider.js';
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

describe('Upstox IPO Provider Adapter', () => {
  it('normalizes Upstox summary + detail payloads accurately without inventing missing fields', () => {
    const rec = normalizeUpstoxIpo(
      {
        id: 'example-tech-ipo',
        company_name: 'Example Tech Limited',
        symbol: 'EXMPTECH',
        exchange: 'NSE, BSE',
        status: 'open',
        issue_type: 'regular',
        minimum_price: 200,
        maximum_price: 210,
        lot_size: 70,
        issue_size: 5_000_000_000, // ₹500 Cr in INR
        open_date: '2026-12-20T10:00:00Z',
        close_date: '2026-12-22T17:00:00Z',
        listing_date: '2026-12-28',
        prospectus_url: 'https://www.sebi.gov.in/example-rhp.pdf',
        subscription: {
          total: 4.52,
          qib: 1.1,
          nii: 3.4,
          retail: 6.8,
          employee: null,
          updated_at: '2026-12-21T15:30:00Z',
        },
      },
      '2026-12-21T15:35:00Z'
    );

    assert.ok(rec);
    assert.equal(rec.slug, 'example-tech-ipo');
    assert.equal(rec.category, 'MAINBOARD');
    assert.equal(rec.exchange, 'NSE_BSE');
    assert.equal(rec.status, 'OPEN');
    assert.equal(rec.issueSize, 500);
    assert.equal(rec.freshIssue, null); // never fabricated
    assert.equal(rec.offerForSale, null); // never fabricated
    assert.equal(rec.isDevelopmentFixture, false);
    assert.equal(rec.subscriptionSummary?.total, 4.52);
    assert.equal(rec.source.provider, 'upstox');
  });

  it('normalizes SME issues and returns null on invalid missing-name rows', () => {
    const sme = normalizeUpstoxIpo({ company_name: 'Small Biz SME', issue_type: 'sme', exchange: 'bse', status: 'upcoming' });
    assert.ok(sme);
    assert.equal(sme.category, 'SME');
    assert.equal(sme.exchange, 'BSE');
    assert.equal(sme.priceBand, null);
    assert.equal(normalizeUpstoxIpo({}), null);
  });

  it('exposes safe status and blocks unconfigured sync with 503', async () => {
    const st = await fetch(`${baseUrl}/api/v1/integrations/upstox/status`).then((r) => r.json());
    assert.equal(st.success, true);
    assert.equal(st.data.provider, 'upstox');
    assert.equal('token' in st.data, false);

    const noAuth = await fetch(`${baseUrl}/api/v1/integrations/upstox/sync`, { method: 'POST' });
    assert.equal(noAuth.status, 401);

    const syncRes = await fetch(`${baseUrl}/api/v1/integrations/upstox/sync`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(syncRes.status, 503);
  });
});
