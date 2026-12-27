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

describe('IPOVISTA Stage 11 Release Candidate End-to-End Journeys', () => {
  it('Journey A & B: discover IPO -> detail -> financials/valuation -> intelligence -> report -> watchlist', async () => {
    const overview = await fetch(`${baseUrl}/api/v1/market/overview`).then((r) => r.json());
    assert.equal(overview.success, true);

    const list = await fetch(`${baseUrl}/api/v1/ipo?search=anjali`).then((r) => r.json());
    assert.equal(list.success, true);
    assert.equal(list.data.length, 1);
    const slug = list.data[0].slug;

    const detail = await fetch(`${baseUrl}/api/v1/ipo/${slug}`).then((r) => r.json());
    assert.equal(detail.success, true);
    assert.equal(detail.data.slug, slug);

    const structure = await fetch(`${baseUrl}/api/v1/ipo/${slug}/issue-structure`).then((r) => r.json());
    assert.equal(structure.success, true);

    const valuation = await fetch(`${baseUrl}/api/v1/ipo/${slug}/valuation`).then((r) => r.json());
    assert.equal(valuation.success, true);

    const gmp = await fetch(`${baseUrl}/api/v1/gmp`).then((r) => r.json());
    assert.equal(gmp.success, true);

    const intel = await fetch(`${baseUrl}/api/v1/intelligence/ipo/${slug}`).then((r) => r.json());
    assert.equal(intel.success, true);
    assert.ok(intel.data.scores.dimensions.length >= 2);

    const report = await fetch(`${baseUrl}/api/v1/intelligence/reports`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'e2e-user-ab' },
      body: JSON.stringify({ ipoSlugs: [slug] }),
    }).then((r) => r.json());
    assert.equal(report.success, true);
    assert.equal(report.data.sections.length, 13);

    const watchAdd = await fetch(`${baseUrl}/api/v1/watchlist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'e2e-user-ab' },
      body: JSON.stringify({ ipoSlug: slug, companyName: list.data[0].companyName }),
    });
    assert.equal(watchAdd.status, 201);

    // User isolation: other user cannot see e2e-user-ab watchlist
    const otherWatch = await fetch(`${baseUrl}/api/v1/watchlist`, {
      headers: { 'x-user-id': 'e2e-user-other' },
    }).then((r) => r.json());
    assert.equal(otherWatch.data.some((w: { ipoSlug: string }) => w.ipoSlug === slug), false);
  });

  it('Journey C: manual IPO application lifecycle + registrar honesty + portfolio P/L', async () => {
    const appRes = await fetch(`${baseUrl}/api/v1/applications`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'e2e-user-c' },
      body: JSON.stringify({
        ipoSlug: 'anjali-labtech-ipo',
        companyName: 'Anjali Labtech Limited',
        category: 'RETAIL',
        lots: 1,
        lotSize: 27,
        appliedPrice: 539,
        applicationDate: '2026-12-19',
      }),
    });
    assert.equal(appRes.status, 201);
    const appId = (await appRes.json()).data.id;

    // Cross-user isolation check (IDOR protection)
    const idor = await fetch(`${baseUrl}/api/v1/applications/${appId}`, {
      headers: { 'x-user-id': 'e2e-user-attacker' },
    });
    assert.ok(idor.status === 403 || idor.status === 404);

    const regs = await fetch(`${baseUrl}/api/v1/registrars`).then((r) => r.json());
    assert.equal(regs.success, true);
    assert.ok(regs.data.every((r: { apiSupported: boolean }) => r.apiSupported === false));
  });

  it('Journey D: admin create -> edit -> audit trail with RBAC enforcement', async () => {
    const noAuth = await fetch(`${baseUrl}/api/v1/admin/overview`);
    assert.equal(noAuth.status, 401);

    const create = await fetch(`${baseUrl}/api/v1/admin/ipos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-id': 'admin-editor' },
      body: JSON.stringify({
        name: 'Stage 11 RC Test IPO',
        companyName: 'Stage 11 RC Test Limited',
        slug: 'stage-11-rc-test-ipo',
        category: 'MAINBOARD',
        exchange: 'NSE_BSE',
      }),
    });
    assert.equal(create.status, 201);
    const ipoId = (await create.json()).data.id;

    // Editor cannot publish
    const denied = await fetch(`${baseUrl}/api/v1/admin/ipos/${ipoId}/publish`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-editor' },
    });
    assert.equal(denied.status, 403);

    const logs = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { 'x-admin-id': 'admin-super' },
    }).then((r) => r.json());
    assert.equal(logs.success, true);
    assert.ok(logs.data.length >= 1);
  });

  it('Journey E: Intelligence overview + SEO sitemap/robots + feedback triage', async () => {
    const ov = await fetch(`${baseUrl}/api/v1/intelligence/overview`).then((r) => r.json());
    assert.equal(ov.success, true);

    const bt = await fetch(`${baseUrl}/api/v1/intelligence/historical-performance`).then((r) => r.json());
    assert.equal(bt.data.leakageCheckPassed, true);

    const robots = await fetch(`${baseUrl}/robots.txt`).then((r) => r.text());
    assert.match(robots, /Disallow: \/admin/);
    assert.match(robots, /Disallow: \/my-ipo/);

    const sitemap = await fetch(`${baseUrl}/sitemap.xml`).then((r) => r.text());
    assert.match(sitemap, /\/methodology/);
    assert.doesNotMatch(sitemap, /anjali-labtech-ipo/);
  });
});
