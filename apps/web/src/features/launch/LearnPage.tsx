import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { ArticleCategory } from '@ipovista/shared-types';
import { fetchArticles } from '../../services/growthService';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge, Card, EmptyState, PageHeader, SearchInput, Skeleton } from '../../components/ui';
import { buildBreadcrumbJsonLd } from '../../lib/seo';
import styles from './LaunchPages.module.css';

const CATEGORY_LABELS: Record<ArticleCategory, string> = {
  IPO_FUNDAMENTALS: 'Fundamentals',
  APPLICATION_PROCESS: 'Application',
  ISSUE_STRUCTURE: 'Fresh vs OFS',
  VALUATION: 'Valuation',
  GMP_EXPLAINED: 'GMP Explained',
  SUBSCRIPTION: 'Subscription',
  ALLOTMENT: 'Allotment',
  DOCUMENTS: 'RHP & DRHP',
  RISKS: 'Risks',
  FINANCIAL_ANALYSIS: 'Financials',
};

export function LearnPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ArticleCategory | undefined>(undefined);

  const articlesQuery = useQuery({
    queryKey: ['learn-articles', category ?? 'ALL', search],
    queryFn: () => fetchArticles({ category, search: search.trim() || undefined }),
  });

  const articles = articlesQuery.data?.data ?? [];

  return (
    <div className={styles.page}>
      <SeoHead
        title="Learn IPO Investing & Research"
        description="Structured, reviewed guides explaining Indian IPO fundamentals, Fresh Issue vs OFS, subscription categories, GMP limitations, RHP/DRHP filings, and allotment."
        canonicalPath="/learn"
        jsonLd={[buildBreadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Learn', path: '/learn' }])]}
      />

      <PageHeader
        title="IPOVISTA Learn Centre"
        description="Original, reviewed guides built to help you read IPO disclosures with clarity."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search guides (e.g. OFS, GMP, allotment, RHP)..."
        />
        <div className={styles.pillRow}>
          <button
            type="button"
            className={`${styles.pill} ${!category ? styles.pillActive : ''}`}
            onClick={() => setCategory(undefined)}
          >
            All Topics
          </button>
          {(Object.keys(CATEGORY_LABELS) as ArticleCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`${styles.pill} ${category === cat ? styles.pillActive : ''}`}
              onClick={() => setCategory(cat)}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {articlesQuery.isLoading ? (
        <Skeleton height={180} />
      ) : articles.length === 0 ? (
        <EmptyState
          title="No matching guides found"
          description="Try clearing the topic filter or searching for another IPO term."
        />
      ) : (
        <div className={styles.grid2}>
          {articles.map((art) => (
            <Card key={art.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: '0.55rem' }}>
                <Badge tone="neutral">{CATEGORY_LABELS[art.category]}</Badge>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                  Updated {art.updatedAt.slice(0, 10)}
                </span>
              </div>
              <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.4rem', color: 'var(--color-text)' }}>
                <Link to={`/learn/${art.slug}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                  {art.title}
                </Link>
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', lineHeight: 1.55, margin: '0 0 0.8rem' }}>
                {art.summary}
              </p>
              <Link to={`/learn/${art.slug}`} style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--color-accent)' }}>
                Read guide →
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
