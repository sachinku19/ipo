import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchArticleBySlug } from '../../services/growthService';
import { trackEvent } from '../../services/analyticsClient';
import { SeoHead } from '../../components/seo/SeoHead';
import { ShareButton } from '../../components/seo/ShareButton';
import { Badge, Card, ErrorState, Skeleton } from '../../components/ui';
import { buildArticleJsonLd, buildBreadcrumbJsonLd } from '../../lib/seo';
import styles from './LaunchPages.module.css';

export function ArticlePage() {
  const { slug = '' } = useParams();
  const query = useQuery({
    queryKey: ['learn-article', slug],
    queryFn: () => fetchArticleBySlug(slug),
    enabled: Boolean(slug),
    retry: 0,
  });

  const article = query.data?.data;

  useEffect(() => {
    if (article) {
      void trackEvent('article_viewed', {
        dedupeKey: `art-${article.slug}`,
        metadata: { category: article.category },
      });
    }
  }, [article]);

  if (query.isLoading) return <Skeleton height={260} />;
  if (query.isError || !article) {
    return (
      <ErrorState
        title="Guide not found"
        message="This educational guide may have been moved or is not yet published."
      />
    );
  }

  return (
    <div className={styles.page}>
      <SeoHead
        title={article.title}
        description={article.summary}
        canonicalPath={`/learn/${article.slug}`}
        ogType="article"
        jsonLd={[
          buildArticleJsonLd({
            title: article.title,
            description: article.summary,
            path: `/learn/${article.slug}`,
            authorName: article.authorName,
            publishedAt: article.publishedAt,
            updatedAt: article.updatedAt,
          }),
          buildBreadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'Learn', path: '/learn' },
            { name: article.title, path: `/learn/${article.slug}` },
          ]),
        ]}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Link to={ROUTE_PATHS.learn} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-accent)', fontSize: '0.88rem', fontWeight: 500 }}>
          <ArrowLeft size={15} />
          <span>Back to Learn Centre</span>
        </Link>
        <ShareButton title={article.title} text={article.summary} path={`/learn/${article.slug}`} />
      </div>

      <header style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge tone="positive">Published Guide</Badge>
          <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
            {article.authorName} · Updated {article.updatedAt.slice(0, 10)}
          </span>
        </div>
        <h1 className={styles.heroTitle} style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', margin: 0 }}>
          {article.title}
        </h1>
        <p className={styles.sectionSub}>{article.summary}</p>
      </header>

      <article className={styles.articleBody}>
        {article.bodySections.map((sec) => (
          <section key={sec.heading}>
            <h2>{sec.heading}</h2>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </section>
        ))}

        {article.relatedConcepts.length > 0 && (
          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: 8 }}>
              RELATED CONCEPTS
            </div>
            <div className={styles.pillRow}>
              {article.relatedConcepts.map((c) => (
                <Badge key={c} tone="neutral">{c}</Badge>
              ))}
            </div>
          </div>
        )}
      </article>

      {article.sources.length > 0 && (
        <Card compact>
          <h2 style={{ fontSize: '0.96rem', margin: '0 0 0.65rem' }}>Sources &amp; References</h2>
          <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.86rem' }}>
            {article.sources.map((src) => (
              <li key={src.label}>
                {src.url ? (
                  src.url.startsWith('/') ? (
                    <Link to={src.url} style={{ color: 'var(--color-accent)' }}>{src.label}</Link>
                  ) : (
                    <a href={src.url} target="_blank" rel="noreferrer" style={{ color: 'var(--color-accent)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {src.label} <ExternalLink size={12} />
                    </a>
                  )
                ) : (
                  <span>{src.label}</span>
                )}{' '}
                <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.78rem' }}>({src.type})</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
