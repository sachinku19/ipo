import { Router } from 'express';
import { env } from '../../config/env.js';
import { loadAllIpoRecords } from '../ipo/ipo.service.js';
import { listArticles } from '../content/content.service.js';

export const seoRouter = Router();

function getPublicBaseUrl(): string {
  const raw = env.CORS_ORIGIN.split(',')[0]?.trim();
  if (raw && raw !== '*' && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  return 'http://localhost:5173';
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

seoRouter.get('/robots.txt', (_req, res) => {
  const baseUrl = getPublicBaseUrl();
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Allow: /ipos',
    'Allow: /ipos/',
    'Allow: /learn',
    'Allow: /learn/',
    'Allow: /methodology',
    'Allow: /feedback',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /my-dashboard',
    'Disallow: /my-ipo',
    'Disallow: /my-ipo/',
    'Disallow: /ai-research/chat',
    'Disallow: /notifications',
    'Disallow: /settings',
    'Disallow: /settings/',
    'Disallow: /onboarding',
    'Disallow: /api/',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ];
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.status(200).send(lines.join('\n') + '\n');
});

seoRouter.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const baseUrl = getPublicBaseUrl();
    const { records } = await loadAllIpoRecords();
    const publicIpos = records.filter((r) => !r.isDevelopmentFixture);
    const articles = listArticles({ includeUnpublished: false });

    const staticUrls: Array<{ path: string; changefreq: string; priority: string }> = [
      { path: '/', changefreq: 'daily', priority: '1.0' },
      { path: '/dashboard', changefreq: 'daily', priority: '0.9' },
      { path: '/ipos', changefreq: 'daily', priority: '0.9' },
      { path: '/subscription', changefreq: 'daily', priority: '0.7' },
      { path: '/listing-calculator', changefreq: 'monthly', priority: '0.6' },
      { path: '/learn', changefreq: 'weekly', priority: '0.8' },
      { path: '/methodology', changefreq: 'monthly', priority: '0.7' },
      { path: '/feedback', changefreq: 'monthly', priority: '0.4' },
    ];

    const entries: string[] = [];
    for (const u of staticUrls) {
      entries.push(
        `  <url>\n    <loc>${escapeXml(baseUrl + u.path)}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      );
    }
    for (const ipo of publicIpos) {
      const lastmod = ipo.lastUpdated ? `\n    <lastmod>${escapeXml(ipo.lastUpdated.slice(0, 10))}</lastmod>` : '';
      entries.push(
        `  <url>\n    <loc>${escapeXml(`${baseUrl}/ipos/${ipo.slug}`)}</loc>${lastmod}\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>`
      );
    }
    for (const art of articles) {
      const lastmod = art.updatedAt ? `\n    <lastmod>${escapeXml(art.updatedAt.slice(0, 10))}</lastmod>` : '';
      entries.push(
        `  <url>\n    <loc>${escapeXml(`${baseUrl}/learn/${art.slug}`)}</loc>${lastmod}\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`
      );
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.status(200).send(xml);
  } catch (err) {
    next(err);
  }
});
