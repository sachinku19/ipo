import { useEffect } from 'react';
import { buildCanonicalUrl, type SeoMetadataInput } from '../../lib/seo';

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function SeoHead({
  title,
  description,
  canonicalPath,
  noindex = false,
  ogType = 'website',
  jsonLd = [],
}: SeoMetadataInput) {
  useEffect(() => {
    const fullTitle = title.includes('IPOVISTA') ? title : `${title} | IPOVISTA`;
    document.title = fullTitle;

    const canonical = buildCanonicalUrl(canonicalPath);
    upsertLink('canonical', canonical);
    upsertMeta('meta[name="description"]', { name: 'description', content: description });
    upsertMeta('meta[name="robots"]', {
      name: 'robots',
      content: noindex ? 'noindex, nofollow' : 'index, follow',
    });
    upsertMeta('meta[property="og:title"]', { property: 'og:title', content: fullTitle });
    upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
    upsertMeta('meta[property="og:type"]', { property: 'og:type', content: ogType });
    upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical });
    upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary' });
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: fullTitle });
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description });

    const existingScripts = document.head.querySelectorAll('script[data-ipovista-jsonld="true"]');
    existingScripts.forEach((n) => n.remove());

    for (const block of jsonLd) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-ipovista-jsonld', 'true');
      script.textContent = JSON.stringify(block);
      document.head.appendChild(script);
    }

    return () => {
      document.head.querySelectorAll('script[data-ipovista-jsonld="true"]').forEach((n) => n.remove());
    };
  }, [title, description, canonicalPath, noindex, ogType, jsonLd]);

  return null;
}
