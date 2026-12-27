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

describe('IPOVISTA Stage 9 Launch, SEO, Content, Onboarding, Feedback & Analytics', () => {
  it('serves robots.txt protecting private routes and valid sitemap.xml excluding dev fixtures', async () => {
    const robots = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robots.status, 200);
    const robotsTxt = await robots.text();
    assert.match(robotsTxt, /Disallow: \/admin/);
    assert.match(robotsTxt, /Disallow: \/my-ipo/);
    assert.match(robotsTxt, /Disallow: \/ai-research\/chat/);
    assert.match(robotsTxt, /Sitemap: .*\/sitemap\.xml/);

    const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemap.status, 200);
    const xml = await sitemap.text();
    assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    assert.match(xml, /\/learn\/fresh-issue-vs-offer-for-sale/);
    assert.match(xml, /\/methodology/);
    assert.doesNotMatch(xml, /anjali-labtech-ipo/); // dev fixture excluded
    assert.doesNotMatch(xml, /\/admin/);
  });

  it('supports educational content Draft -> Review -> Publish workflow with revisions and RBAC', async () => {
    const pubList = await fetch(`${baseUrl}/api/v1/content/articles`).then((r) => r.json());
    assert.equal(pubList.success, true);
    assert.ok(pubList.data.length >= 6);

    const meth = await fetch(`${baseUrl}/api/v1/methodology`).then((r) => r.json());
    assert.equal(meth.success, true);
    assert.ok(meth.data.sections.length >= 5);

    const draftRes = await fetch(`${baseUrl}/api/v1/admin/content/articles`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-id': 'admin-editor' },
      body: JSON.stringify({
        slug: 'test-stage9-guide',
        title: 'Understanding EBITDA Margins in IPOs',
        summary: 'A concise guide explaining EBITDA margins with caveats for IPO investors.',
        category: 'FINANCIAL_ANALYSIS',
        bodySections: [{ heading: 'Overview', paragraphs: ['EBITDA margin divides EBITDA by operating revenue.'] }],
      }),
    });
    assert.equal(draftRes.status, 201);
    const draft = (await draftRes.json()).data;
    assert.equal(draft.status, 'DRAFT');

    // Draft must NOT appear publicly
    const hidden = await fetch(`${baseUrl}/api/v1/content/articles/test-stage9-guide`);
    assert.equal(hidden.status, 404);

    // Editor cannot publish
    const forbiddenPub = await fetch(`${baseUrl}/api/v1/admin/content/articles/${draft.id}/publish`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-editor' },
    });
    assert.equal(forbiddenPub.status, 403);

    // Submit for review -> Super Admin publishes
    const reviewRes = await fetch(`${baseUrl}/api/v1/admin/content/articles/${draft.id}/review`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-id': 'admin-editor' },
      body: JSON.stringify({ action: 'SUBMIT_FOR_REVIEW', note: 'Ready for editorial check.' }),
    });
    assert.equal(reviewRes.status, 200);
    assert.equal((await reviewRes.json()).data.status, 'REVIEW');

    const publishRes = await fetch(`${baseUrl}/api/v1/admin/content/articles/${draft.id}/publish`, {
      method: 'POST',
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(publishRes.status, 200);
    assert.equal((await publishRes.json()).data.status, 'PUBLISHED');

    const nowPublic = await fetch(`${baseUrl}/api/v1/content/articles/test-stage9-guide`);
    assert.equal(nowPublic.status, 200);

    const revs = await fetch(`${baseUrl}/api/v1/admin/content/articles/${draft.id}/revisions`, {
      headers: { 'x-admin-id': 'admin-super' },
    }).then((r) => r.json());
    assert.equal(revs.data.length, 3);
  });

  it('persists skippable onboarding preferences without sensitive fields', async () => {
    const initial = await fetch(`${baseUrl}/api/v1/users/onboarding`, {
      headers: { 'x-user-id': 'user-s9' },
    }).then((r) => r.json());
    assert.equal(initial.data.completed, false);

    const updated = await fetch(`${baseUrl}/api/v1/users/onboarding`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'x-user-id': 'user-s9' },
      body: JSON.stringify({
        completed: true,
        researchInterests: ['Valuation & P/E context', 'Risk disclosures'],
        preferredCategories: ['MAINBOARD'],
        currentStep: 6,
      }),
    }).then((r) => r.json());
    assert.equal(updated.data.completed, true);
    assert.deepEqual(updated.data.researchInterests, ['Valuation & P/E context', 'Risk disclosures']);
  });

  it('isolates feedback tickets per user and supports admin review lifecycle', async () => {
    const createdRes = await fetch(`${baseUrl}/api/v1/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'user-a' },
      body: JSON.stringify({
        category: 'INCORRECT_IPO_DATA',
        description: 'Reporting period label looks mismatched on the summary card.',
        relatedIpoSlug: 'anjali-labtech-ipo',
      }),
    });
    assert.equal(createdRes.status, 201);
    const ticket = (await createdRes.json()).data;

    // Owner can read
    const ownerRead = await fetch(`${baseUrl}/api/v1/feedback/${ticket.id}`, {
      headers: { 'x-user-id': 'user-a' },
    });
    assert.equal(ownerRead.status, 200);

    // Other user blocked
    const otherRead = await fetch(`${baseUrl}/api/v1/feedback/${ticket.id}`, {
      headers: { 'x-user-id': 'user-b' },
    });
    assert.equal(otherRead.status, 403);

    // Admin triages ticket
    const adminUpdate = await fetch(`${baseUrl}/api/v1/admin/feedback/${ticket.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({ status: 'RESOLVED', adminNote: 'Verified and updated.' }),
    });
    assert.equal(adminUpdate.status, 200);
    assert.equal((await adminUpdate.json()).data.status, 'RESOLVED');
  });

  it('collects privacy-safe analytics, rejects invalid events, deduplicates, and computes real growth metrics', async () => {
    const bad = await fetch(`${baseUrl}/api/v1/analytics/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ eventName: 'made_up_event' }),
    });
    assert.equal(bad.status, 400);

    const first = await fetch(`${baseUrl}/api/v1/analytics/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventName: 'homepage_viewed',
        sessionId: 'sess-alpha',
        dedupeKey: 'dup-home-1',
        referrerSource: 'google.com',
        metadata: { theme: 'ivory', password: 'never-store-this', token: 'abc' },
      }),
    }).then((r) => r.json());
    assert.equal(first.data.accepted, true);
    assert.equal(first.data.deduplicated, false);
    assert.deepEqual(first.data.strippedMetadataKeys.sort(), ['password', 'token']);

    const second = await fetch(`${baseUrl}/api/v1/analytics/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventName: 'homepage_viewed',
        sessionId: 'sess-alpha',
        dedupeKey: 'dup-home-1',
      }),
    }).then((r) => r.json());
    assert.equal(second.data.deduplicated, true);

    const growth = await fetch(`${baseUrl}/api/v1/admin/growth/overview`, {
      headers: { 'x-admin-id': 'admin-super' },
    }).then((r) => r.json());
    assert.equal(growth.success, true);
    assert.equal(growth.data.acquisition.homepageViews, 1);
    assert.equal(growth.data.acquisition.uniqueSessions, 1);
    assert.equal(growth.data.acquisition.organicSearchConnected, false);
    assert.ok(growth.data.content.publishedArticles >= 6);
  });
});
