import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Clock } from 'lucide-react';
import type { ArticleCategory, EducationalArticle } from '@ipovista/shared-types';
import { fetchArticles } from '../../services/growthService';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge, EmptyState, SearchInput, Skeleton } from '../../components/ui';
import { buildBreadcrumbJsonLd } from '../../lib/seo';
import { LearnHeroArtwork } from './LearnArtwork';
import styles from './LearnPages.module.css';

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

function estimateReadMinutes(article: EducationalArticle): number {
  const text = [
    article.summary,
    ...article.bodySections.flatMap((s) => [s.heading, ...s.paragraphs]),
  ].join(' ');
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.round(words / 180));
}

export function LearnPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ArticleCategory | undefined>(undefined);

  const articlesQuery = useQuery({
    queryKey: ['learn-articles', category ?? 'ALL', search],
    queryFn: () => fetchArticles({ category, search: search.trim() || undefined }),
  });

  const articles = articlesQuery.data?.data ?? [];

  return (
    <div className={styles.learnPage}>
      <SeoHead
        title="Learn IPO Investing & Research"
        description="Structured, reviewed guides explaining Indian IPO fundamentals, Fresh Issue vs OFS, subscription categories, GMP limitations, RHP/DRHP filings, and allotment."
        canonicalPath="/learn"
        jsonLd={[buildBreadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Learn', path: '/learn' }])]}
      />

      {/* Illustrated Hero Banner */}
      <section className={styles.heroBanner} aria-label="IPOVISTA Learn Centre">
        <div className={styles.heroLeft}>
          <span className={styles.eyebrowPill}>
            <BookOpen size={13} aria-hidden="true" />
            <span>IPO Research Academy{articles.length > 0 ? ` · ${articles.length} Guides` : ''}</span>
          </span>
          <h1 className={styles.heroTitle}>IPOVISTA Learn Centre</h1>
          <p className={styles.heroSub}>
            Clear, practical guides to Indian IPO fundamentals, valuation ratios, RHP filings, allotment odds, and risk checks.
          </p>
          <div className={styles.heroSearchWrap}>
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guides (e.g. OFS, GMP, allotment, RHP)…"
              aria-label="Search learning guides"
            />
          </div>
        </div>

        <div className={styles.heroArtWrap}>
          <LearnHeroArtwork className={styles.heroArtSvg} />
        </div>
      </section>

      {/* Topic Pills */}
      <div className={styles.topicsRow} role="tablist" aria-label="Filter guides by topic">
        <button
          type="button"
          role="tab"
          aria-selected={!category}
          className={`${styles.topicPill} ${!category ? styles.topicPillActive : ''}`}
          onClick={() => setCategory(undefined)}
        >
          All Topics
        </button>
        {(Object.keys(CATEGORY_LABELS) as ArticleCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            className={`${styles.topicPill} ${category === cat ? styles.topicPillActive : ''}`}
            onClick={() => setCategory(cat)}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Editorial Guides Grid */}
      {articlesQuery.isLoading ? (
        <div className={styles.guidesGrid}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} height={190} />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <EmptyState
          title="No matching guides found"
          description="Try clearing the topic filter or searching for another IPO term."
        />
      ) : (
        <div className={styles.guidesGrid}>
          {articles.map((art) => {
            const readMins = estimateReadMinutes(art);
            return (
              <Link key={art.id} to={`/learn/${art.slug}`} className={styles.guideCard}>
                <div className={styles.guideTop}>
                  <Badge tone="accent">{CATEGORY_LABELS[art.category]}</Badge>
                  <span className={styles.guideMeta}>
                    <Clock size={12} aria-hidden="true" />
                    <span>{readMins} min read</span>
                  </span>
                </div>

                <h2 className={styles.guideTitle}>{art.title}</h2>
                <p className={styles.guideSummary}>{art.summary}</p>

                <div className={styles.guideFooter}>
                  <span className={styles.guideDate}>Updated {art.updatedAt.slice(0, 10)}</span>
                  <span className={styles.guideCta}>
                    Read guide <ArrowRight size={13} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
