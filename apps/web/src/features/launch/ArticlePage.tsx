import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Calendar, Clock, ExternalLink, UserRound } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchArticleBySlug } from '../../services/growthService';
import { trackEvent } from '../../services/analyticsClient';
import { SeoHead } from '../../components/seo/SeoHead';
import { ShareButton } from '../../components/seo/ShareButton';
import { Badge, ErrorState, Skeleton } from '../../components/ui';
import { buildArticleJsonLd, buildBreadcrumbJsonLd } from '../../lib/seo';
import { LearnHeroArtwork } from './LearnArtwork';
import styles from './LearnPages.module.css';

function toAnchorId(heading: string, idx: number): string {
  const slug = heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug || `section-${idx + 1}`;
}

export function ArticlePage() {
  const { slug = '' } = useParams();
  const [readProgress, setReadProgress] = useState(0);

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

  // Smooth reading progress indicator at top of viewport
  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const total = el.scrollHeight - el.clientHeight;
      if (total <= 0) {
        setReadProgress(0);
        return;
      }
      setReadProgress(Math.min(100, Math.max(0, (window.scrollY / total) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const readMinutes = useMemo(() => {
    if (!article) return 0;
    const text = [
      article.summary,
      ...article.bodySections.flatMap((s) => [s.heading, ...s.paragraphs]),
    ].join(' ');
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(2, Math.round(words / 180));
  }, [article]);

  if (query.isLoading) return <Skeleton height={320} />;
  if (query.isError || !article) {
    return (
      <ErrorState
        title="Guide not found"
        message="This educational guide may have been moved or is not yet published."
      />
    );
  }

  return (
    <div className={styles.learnPage}>
      <div className={styles.progressTrack} aria-hidden="true">
        <div className={styles.progressFill} style={{ width: `${readProgress}%` }} />
      </div>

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

      {/* Top Back + Share Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Link
          to={ROUTE_PATHS.learn}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: 'var(--color-positive)',
            fontSize: '0.88rem',
            fontWeight: 650,
            textDecoration: 'none',
          }}
        >
          <ArrowLeft size={15} />
          <span>Back to Learn Centre</span>
        </Link>
        <ShareButton title={article.title} text={article.summary} path={`/learn/${article.slug}`} />
      </div>

      {/* Illustrated Reading Hero Header */}
      <header className={styles.articleHero}>
        <div className={styles.articleHeroLeft}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Badge tone="positive">
              <BookOpen size={11} style={{ marginRight: 4 }} />
              {article.category.replaceAll('_', ' ')}
            </Badge>
            <Badge tone="neutral">{readMinutes} min read</Badge>
          </div>
          <h1 className={styles.articleHeroTitle}>{article.title}</h1>
          <p className={styles.articleHeroSummary}>{article.summary}</p>
          <div className={styles.articleMetaBar}>
            <span className={styles.articleMetaChip}>
              <UserRound size={13} aria-hidden="true" />
              <span>{article.authorName}</span>
            </span>
            <span className={styles.articleMetaChip}>
              <Calendar size={13} aria-hidden="true" />
              <span>Updated {article.updatedAt.slice(0, 10)}</span>
            </span>
            <span className={styles.articleMetaChip}>
              <Clock size={13} aria-hidden="true" />
              <span>{article.bodySections.length} sections</span>
            </span>
          </div>
        </div>

        <div className={styles.articleHeroArt}>
          <LearnHeroArtwork className={styles.heroArtSvg} />
        </div>
      </header>

      {/* 2-Column Editorial Reading Layout */}
      <div className={styles.readingLayout}>
        <article className={styles.readingCard}>
          {article.bodySections.map((sec, idx) => (
            <section key={sec.heading} id={toAnchorId(sec.heading, idx)} className={styles.articleSection}>
              <h2 className={styles.articleSecHead}>
                <span className={styles.secIndex}>{idx + 1}</span>
                <span>{sec.heading}</span>
              </h2>
              {sec.paragraphs.map((p, pIdx) => (
                <p key={pIdx} className={styles.articleParagraph}>
                  {p}
                </p>
              ))}
            </section>
          ))}

          {article.relatedConcepts.length > 0 && (
            <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 18 }}>
              <div className={styles.sideTitle} style={{ marginBottom: 10 }}>
                Related Concepts
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {article.relatedConcepts.map((c) => (
                  <Badge key={c} tone="accent">{c}</Badge>
                ))}
              </div>
            </div>
          )}
        </article>

        {/* Sticky Reading Sidebar */}
        <aside className={styles.readingSidebar} aria-label="Guide outline and sources">
          {article.bodySections.length > 0 && (
            <div className={styles.sideCard}>
              <h2 className={styles.sideTitle}>On This Page</h2>
              <nav className={styles.tocList}>
                {article.bodySections.map((sec, idx) => (
                  <a
                    key={sec.heading}
                    href={`#${toAnchorId(sec.heading, idx)}`}
                    className={styles.tocLink}
                  >
                    <span style={{ color: 'var(--color-positive)', fontWeight: 700 }}>{idx + 1}.</span>
                    <span>{sec.heading}</span>
                  </a>
                ))}
              </nav>
            </div>
          )}

          {article.sources.length > 0 && (
            <div className={styles.sideCard}>
              <h2 className={styles.sideTitle}>Sources &amp; References</h2>
              <ul style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
                {article.sources.map((src) => (
                  <li key={src.label} style={{ lineHeight: 1.4 }}>
                    {src.url ? (
                      src.url.startsWith('/') ? (
                        <Link to={src.url} style={{ color: 'var(--color-positive)', fontWeight: 600 }}>
                          {src.label}
                        </Link>
                      ) : (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: 'var(--color-positive)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          {src.label} <ExternalLink size={11} />
                        </a>
                      )
                    ) : (
                      <span>{src.label}</span>
                    )}{' '}
                    <span style={{ color: 'var(--color-text-muted)', fontSize: 11 }}>({src.type})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
