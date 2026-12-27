import { Link } from 'react-router-dom';
import { ROUTE_PATHS } from '@ipovista/config';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button, Card } from '../../components/ui';

export function NotFoundPage() {
  return (
    <div style={{ maxWidth: 560, margin: '3rem auto', textAlign: 'center' }}>
      <SeoHead title="Page Not Found" description="The requested IPOVISTA page could not be found." canonicalPath="/404" noindex />
      <Card>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-accent)', letterSpacing: '0.06em', marginBottom: 8 }}>
          404 — NOT FOUND
        </div>
        <h1 style={{ fontSize: '1.5rem', margin: '0 0 0.5rem' }}>We couldn&apos;t find that page</h1>
        <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)', margin: '0 0 1.25rem', lineHeight: 1.55 }}>
          The link may be outdated or the IPO record may not exist in this environment.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link to={ROUTE_PATHS.root}><Button variant="primary">Go Home</Button></Link>
          <Link to={ROUTE_PATHS.ipoExplorer}><Button variant="secondary">Browse IPOs</Button></Link>
        </div>
      </Card>
    </div>
  );
}
