import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  sanitizeClientMetadata,
} from '../src/lib/seo.js';

describe('Stage 9 SEO helpers & privacy sanitizer', () => {
  it('builds clean canonical URLs without query parameters', () => {
    assert.equal(buildCanonicalUrl('/ipos/test-ipo?tab=risks', 'https://ipovista.in/'), 'https://ipovista.in/ipos/test-ipo');
    assert.equal(buildCanonicalUrl('learn', 'https://ipovista.in'), 'https://ipovista.in/learn');
  });

  it('builds valid Schema.org JSON-LD without fabricated ratings or regulatory claims', () => {
    const org = buildOrganizationJsonLd('https://ipovista.in');
    assert.equal(org['@type'], 'Organization');
    assert.equal(org.name, 'IPOVISTA');
    assert.equal('aggregateRating' in org, false);

    const crumbs = buildBreadcrumbJsonLd(
      [{ name: 'Home', path: '/' }, { name: 'Learn', path: '/learn' }],
      'https://ipovista.in'
    );
    assert.equal(crumbs['@type'], 'BreadcrumbList');
    assert.equal((crumbs.itemListElement as unknown[]).length, 2);

    const faq = buildFaqJsonLd([{ question: 'Q?', answer: 'A.' }]);
    assert.equal(faq['@type'], 'FAQPage');

    const article = buildArticleJsonLd({
      title: 'Guide',
      description: 'Summary',
      path: '/learn/guide',
      authorName: 'IPOVISTA Editorial Desk',
      publishedAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
      origin: 'https://ipovista.in',
    });
    assert.equal(article['@type'], 'Article');
    assert.equal(article.mainEntityOfPage, 'https://ipovista.in/learn/guide');
  });

  it('strips sensitive keys from client analytics metadata', () => {
    const clean = sanitizeClientMetadata({
      category: 'MAINBOARD',
      password: 'secret',
      panNumber: 'ABCDE1234F',
      token: 'xyz',
      upiPin: '1234',
      safeFlag: true,
    });
    assert.deepEqual(clean, { category: 'MAINBOARD', safeFlag: true });
  });
});
