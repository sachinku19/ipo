export interface SeoMetadataInput {
  title: string;
  description: string;
  canonicalPath: string;
  noindex?: boolean;
  ogType?: 'website' | 'article';
  jsonLd?: Array<Record<string, unknown>>;
}

export function buildCanonicalUrl(path: string, origin?: string): string {
  const base = (origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://ipovista.in')).replace(
    /\/+$/,
    ''
  );
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath.split('?')[0]}`;
}

export function buildOrganizationJsonLd(origin?: string): Record<string, unknown> {
  const url = buildCanonicalUrl('/', origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'IPOVISTA',
    url,
    description:
      'Indian IPO intelligence and financial research platform covering IPO disclosures, financials, subscription trends, and document-backed research.',
  };
}

export function buildWebSiteJsonLd(origin?: string): Record<string, unknown> {
  const url = buildCanonicalUrl('/', origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'IPOVISTA',
    url,
    description: 'See Beyond the IPO.',
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
  origin?: string
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path, origin),
    })),
  };
}

export function buildFaqJsonLd(faqs: Array<{ question: string; answer: string }>): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
}

export function buildArticleJsonLd(input: {
  title: string;
  description: string;
  path: string;
  authorName: string;
  publishedAt: string | null;
  updatedAt: string;
  origin?: string;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: input.title,
    description: input.description,
    mainEntityOfPage: buildCanonicalUrl(input.path, input.origin),
    author: {
      '@type': 'Organization',
      name: input.authorName,
    },
    publisher: {
      '@type': 'Organization',
      name: 'IPOVISTA',
    },
    ...(input.publishedAt ? { datePublished: input.publishedAt } : {}),
    dateModified: input.updatedAt,
  };
}

const FORBIDDEN_ANALYTICS_KEY_RE =
  /password|token|secret|pan|upi|otp|bank|email|phone|conversation|prompt/i;

export function sanitizeClientMetadata(
  raw?: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  if (!raw) return clean;
  for (const [k, v] of Object.entries(raw)) {
    if (!FORBIDDEN_ANALYTICS_KEY_RE.test(k)) clean[k] = v;
  }
  return clean;
}
