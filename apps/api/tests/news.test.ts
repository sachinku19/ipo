import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import type { IpoRecord } from '@ipovista/shared-types';
import { createApp } from '../src/app.js';
import {
  canonicalizeNewsUrl,
  classifyNewsRuleBased,
  computeNewsFingerprint,
  matchArticleToIpo,
  parseRssOrAtomFeed,
} from '../src/modules/news/news.parser.js';

describe('Feature 22: News Parser, Deduplication & Impact Engine', () => {
  it('parses RSS 2.0 and Atom feeds and strips tracking query params', () => {
    const rss = `
      <rss version="2.0"><channel>
        <item>
          <title>Oswal Cables IPO subscribed 4.5x on Day 2 - Economic Times</title>
          <link>https://economictimes.indiatimes.com/news/oswal?utm_source=google&amp;ref=rss#top</link>
          <pubDate>Tue, 30 Dec 2026 08:00:00 GMT</pubDate>
          <description><![CDATA[Strong retail and NII demand pushes Oswal Cables IPO past 4.5 times.]]></description>
        </item>
      </channel></rss>
    `;
    const items = parseRssOrAtomFeed(rss);
    assert.equal(items.length, 1);
    assert.equal(items[0].headline, 'Oswal Cables IPO subscribed 4.5x on Day 2');
    assert.equal(items[0].publisher, 'Economic Times');
    assert.equal(items[0].canonicalUrl, 'https://economictimes.indiatimes.com/news/oswal');
    assert.ok(items[0].excerpt.length <= 400);

    const fp1 = computeNewsFingerprint(items[0].headline, items[0].canonicalUrl);
    const fp2 = computeNewsFingerprint(
      'Oswal Cables IPO subscribed 4.5x on Day 2 - Mint',
      canonicalizeNewsUrl('https://economictimes.indiatimes.com/news/oswal?utm_campaign=abc')
    );
    assert.equal(fp1, fp2);

    const atom = `
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <title>SEBI issues inquiry notice to ABC Ltd</title>
          <link href="https://example.com/sebi-notice" />
          <updated>2026-12-30T09:00:00Z</updated>
          <summary>Regulatory investigation announced.</summary>
        </entry>
      </feed>
    `;
    const atomItems = parseRssOrAtomFeed(atom, 'SEBI');
    assert.equal(atomItems.length, 1);
    assert.equal(atomItems[0].canonicalUrl, 'https://example.com/sebi-notice');
  });

  it('matches news articles to IPO records cleanly', () => {
    const ipos = [
      {
        id: '1',
        slug: 'oswal-cables-ipo',
        companyName: 'Oswal Cables Limited',
        symbol: 'OSWALCABLE',
      } as IpoRecord,
      {
        id: '2',
        slug: 'sagar-defence-ipo',
        companyName: 'Sagar Defence Engineering Limited',
        symbol: 'SAGARDEF',
      } as IpoRecord,
    ];
    const m1 = matchArticleToIpo('Oswal Cables sets price band at ₹100-106', '', ipos);
    assert.equal(m1?.slug, 'oswal-cables-ipo');
    const m2 = matchArticleToIpo('SAGARDEF bags ₹400 Cr Navy order', '', ipos);
    assert.equal(m2?.slug, 'sagar-defence-ipo');
    const none = matchArticleToIpo('Sensex closes flat ahead of RBI policy', '', ipos);
    assert.equal(none, null);
  });

  it('applies transparent rule-based sentiment & financial impact classifications', () => {
    const reg = classifyNewsRuleBased('SEBI probe launched against XYZ Ltd for fraud', '');
    assert.equal(reg.sentiment, 'NEGATIVE');
    assert.equal(reg.financialImpact, 'HIGH');
    assert.equal(reg.riskTag, 'REGULATORY_RISK');
    assert.ok(reg.importance >= 8);

    const aud = classifyNewsRuleBased('Statutory auditor resigns ahead of IPO listing', '');
    assert.equal(aud.sentiment, 'NEGATIVE');
    assert.equal(aud.riskTag, 'GOVERNANCE_RISK');

    const grw = classifyNewsRuleBased('Company revenue jumps 140% in FY26, order book doubles', '');
    assert.equal(grw.sentiment, 'POSITIVE');
    assert.equal(grw.financialImpact, 'HIGH');
    assert.equal(grw.category, 'FINANCIAL_RESULTS');

    const exp = classifyNewsRuleBased('Firm wins ₹300 Cr expansion contract for new plant', '');
    assert.equal(exp.sentiment, 'POSITIVE');
    assert.equal(exp.category, 'BUSINESS_EXPANSION');
  });
});

describe('Feature 22: News HTTP API & Auth Guards', () => {
  let server: http.Server;
  let baseUrl = '';

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('serves public overview & paginated articles and guards admin/AI endpoints', async () => {
    const ov = await fetch(`${baseUrl}/news/overview`);
    assert.equal(ov.status, 200);
    const ovJson = (await ov.json()) as any;
    assert.equal(ovJson.success, true);
    assert.ok(Array.isArray(ovJson.data.sentimentChart));

    const art = await fetch(`${baseUrl}/news/articles?page=1&limit=10`);
    assert.equal(art.status, 200);

    const ipoNews = await fetch(`${baseUrl}/news/ipo/oswal-cables-ipo`);
    assert.equal(ipoNews.status, 200);

    // Unauth admin ingest blocked (401)
    const unauthIngest = await fetch(`${baseUrl}/news/admin/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(unauthIngest.status, 401);

    // Unauth AI analyze blocked (401)
    const unauthAi = await fetch(`${baseUrl}/news/articles/nws-dummy/analyze`, { method: 'POST' });
    assert.equal(unauthAi.status, 401);

    // Admin can list default free RSS sources & runs
    const srcs = await fetch(`${baseUrl}/news/admin/sources`, {
      headers: { 'x-admin-id': 'admin-super' },
    });
    assert.equal(srcs.status, 200);
    const srcJson = (await srcs.json()) as any;
    assert.ok(srcJson.data.length >= 3);
  });
});
