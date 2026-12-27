import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchMethodology } from '../../services/growthService';
import { trackEvent } from '../../services/analyticsClient';
import { SeoHead } from '../../components/seo/SeoHead';
import { ShareButton } from '../../components/seo/ShareButton';
import { Badge, Button, Card, PageHeader, Skeleton } from '../../components/ui';
import { buildBreadcrumbJsonLd } from '../../lib/seo';
import styles from './LaunchPages.module.css';

const CLASS_TONE: Record<string, 'positive' | 'highlight' | 'neutral'> = {
  OFFICIAL: 'positive',
  THIRD_PARTY: 'highlight',
  USER_ENTERED: 'neutral',
  AI_INTERPRETATION: 'neutral',
  HYPOTHETICAL: 'neutral',
};

export function MethodologyPage() {
  const query = useQuery({
    queryKey: ['methodology'],
    queryFn: fetchMethodology,
  });

  useEffect(() => {
    void trackEvent('methodology_viewed', { dedupeKey: 'methodology-session' });
  }, []);

  const doc = query.data?.data;

  return (
    <div className={styles.page}>
      <SeoHead
        title="Data Methodology & Trust Centre"
        description="Learn how IPOVISTA classifies official filings, unofficial GMP observations, user-entered records, AI document citations, and hypothetical listing calculations."
        canonicalPath="/methodology"
        jsonLd={[buildBreadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Methodology', path: '/methodology' }])]}
      />

      <PageHeader
        title={doc?.title ?? 'Data Methodology & Trust Centre'}
        description={doc?.subtitle ?? 'Transparent sourcing, verification hierarchy, and correction workflow.'}
        actions={<ShareButton title="IPOVISTA Data Methodology & Trust" path="/methodology" />}
      />

      {query.isLoading || !doc ? (
        <Skeleton height={240} />
      ) : (
        <>
          <div className={styles.grid2}>
            {doc.sections.map((sec) => (
              <Card key={sec.id} compact>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: '0.5rem' }}>
                  <h2 style={{ fontSize: '1.02rem', margin: 0 }}>{sec.title}</h2>
                  <Badge tone={CLASS_TONE[sec.classification] ?? 'neutral'}>{sec.classification}</Badge>
                </div>
                <p style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)', lineHeight: 1.55, margin: '0 0 0.65rem' }}>
                  {sec.summary}
                </p>
                <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.84rem', lineHeight: 1.5 }}>
                  {sec.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>

          <div className={styles.disclaimerBar}>
            <strong>Disclaimers &amp; Limitations:</strong>
            <ul style={{ margin: '0.45rem 0 0', paddingLeft: '1.1rem' }}>
              {doc.disclaimers.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>

          <Card compact>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: '1rem', margin: '0 0 0.25rem' }}>Spot an inaccuracy or missing source?</h2>
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
                  Submit a correction report directly to our data verification desk.
                </p>
              </div>
              <Link to={doc.correctionContactPath}>
                <Button variant="primary">Report Correction</Button>
              </Link>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
