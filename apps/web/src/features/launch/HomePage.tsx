import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  FileSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchMarketOverview } from '../../services/ipoService';
import { trackEvent } from '../../services/analyticsClient';
import { SeoHead } from '../../components/seo/SeoHead';
import { ShareButton } from '../../components/seo/ShareButton';
import { Badge, Button, Card } from '../../components/ui';
import { buildFaqJsonLd, buildOrganizationJsonLd, buildWebSiteJsonLd } from '../../lib/seo';
import styles from './LaunchPages.module.css';

const HOME_FAQS = [
  {
    question: 'Is IPOVISTA a stock broker or SEBI-registered investment advisor?',
    answer:
      'No. IPOVISTA is an informational IPO research and tracking platform. It does not execute trades, accept IPO applications, or provide personalized investment advice.',
  },
  {
    question: 'How does IPOVISTA handle Grey Market Premium (GMP)?',
    answer:
      'GMP is unofficial and unregulated. It is strictly separated from official exchange/filing disclosures and remains disabled unless legally reviewed and explicitly enabled with source provenance.',
  },
  {
    question: 'Does IPOVISTA fabricate missing market data or AI answers?',
    answer:
      'No. Unavailable figures are displayed as unavailable (—), not zero. When no live AI provider is configured, IPOVISTA reports AI research as unavailable instead of generating simulated responses.',
  },
  {
    question: 'What personal financial details do I need to share?',
    answer:
      'None. IPOVISTA does not collect PAN numbers, UPI PINs, OTPs, DP/Client IDs, or banking passwords.',
  },
];

export function HomePage() {
  const overviewQuery = useQuery({
    queryKey: ['market-overview'],
    queryFn: ({ signal }) => fetchMarketOverview(signal),
    staleTime: 60_000,
  });

  useEffect(() => {
    void trackEvent('homepage_viewed', { dedupeKey: 'home-view-session' });
  }, []);

  const counts = overviewQuery.data?.data.counts;
  const recent = overviewQuery.data?.data.recentActivity ?? [];
  const statusLabel =
    overviewQuery.data?.data.status === 'READY'
      ? 'Official feed active'
      : 'No live exchange feed connected';

  return (
    <div className={styles.page}>
      <SeoHead
        title="IPOVISTA — See Beyond the IPO."
        description="Understand Indian IPOs through structured disclosures, deterministic financial analysis, subscription tracking, document-backed AI research, and clear source provenance."
        canonicalPath="/"
        jsonLd={[buildOrganizationJsonLd(), buildWebSiteJsonLd(), buildFaqJsonLd(HOME_FAQS)]}
      />

      <section className={styles.hero}>
        <div>
          <div className={styles.eyebrow}>
            <ShieldCheck size={14} />
            <span>Indian IPO Intelligence &amp; Research</span>
          </div>
          <h1 className={styles.heroTitle}>See Beyond the IPO.</h1>
          <p className={styles.heroSubtitle}>
            IPOVISTA helps investors research Indian IPOs through structured company disclosures,
            fresh issue versus OFS breakdowns, financial analysis, subscription trends, and
            document-backed research—with official data strictly separated from unofficial
            observations.
          </p>
          <div className={styles.ctaRow}>
            <Link to={ROUTE_PATHS.ipoExplorer}>
              <Button variant="primary">
                <span>Explore IPOs</span>
                <ArrowRight size={15} />
              </Button>
            </Link>
            <Link to={ROUTE_PATHS.onboarding}>
              <Button variant="secondary">Personalize Feed</Button>
            </Link>
            <ShareButton title="IPOVISTA — See Beyond the IPO." path="/" />
          </div>
        </div>

        <div className={styles.heroPanel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Live Platform Snapshot</span>
            <Badge tone={overviewQuery.data?.data.status === 'READY' ? 'positive' : 'neutral'}>
              {statusLabel}
            </Badge>
          </div>
          <div className={styles.metricGrid}>
            <div className={styles.metricCell}>
              <div className={styles.metricLabel}>Open IPOs (Official)</div>
              <div className={styles.metricValue}>{counts ? counts.open : '—'}</div>
            </div>
            <div className={styles.metricCell}>
              <div className={styles.metricLabel}>Upcoming (Official)</div>
              <div className={styles.metricValue}>{counts ? counts.upcoming : '—'}</div>
            </div>
            <div className={styles.metricCell}>
              <div className={styles.metricLabel}>Closed (Official)</div>
              <div className={styles.metricValue}>{counts ? counts.closed : '—'}</div>
            </div>
            <div className={styles.metricCell}>
              <div className={styles.metricLabel}>Listed (Official)</div>
              <div className={styles.metricValue}>{counts ? counts.listed : '—'}</div>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--color-text-secondary)', lineHeight: 1.45 }}>
            Counts reflect only verified official records—never fabricated placeholders or development fixtures.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionHeading}>What You Can Research on IPOVISTA</h2>
        <p className={styles.sectionSub}>
          Built for clarity before you apply—without misleading urgency, fake live ticks, or opaque calculations.
        </p>
        <div className={styles.grid3}>
          <article className={styles.featureCard}>
            <BarChart3 size={18} color="var(--color-accent)" />
            <h3 className={styles.featureTitle}>Financial Intelligence</h3>
            <p className={styles.featureBody}>
              Multi-year revenue, EBITDA, PAT, margins, cash flows, and P/E ratios calculated
              deterministically in Python with zero-denominator safeguards.
            </p>
          </article>
          <article className={styles.featureCard}>
            <FileSearch size={18} color="var(--color-accent)" />
            <h3 className={styles.featureTitle}>Issue Structure &amp; Risks</h3>
            <p className={styles.featureBody}>
              Clear Fresh Issue vs OFS breakdowns, Objects of the Issue, promoter shareholding, and
              source-referenced risk disclosures from RHP/DRHP filings.
            </p>
          </article>
          <article className={styles.featureCard}>
            <Sparkles size={18} color="var(--color-accent)" />
            <h3 className={styles.featureTitle}>Evidence-Backed AI Research</h3>
            <p className={styles.featureBody}>
              Upload prospectuses to inspect page-level citations and risk classifications. AI never
              invents missing financial numbers or simulates unavailable providers.
            </p>
          </article>
          <article className={styles.featureCard}>
            <Briefcase size={18} color="var(--color-accent)" />
            <h3 className={styles.featureTitle}>Investor Workspace</h3>
            <p className={styles.featureBody}>
              Track watchlists, manual IPO applications, registrar allotment links, and personal
              listing P/L—without sharing PAN, OTP, or banking passwords.
            </p>
          </article>
          <article className={styles.featureCard}>
            <BookOpen size={18} color="var(--color-accent)" />
            <h3 className={styles.featureTitle}>Learn IPO Fundamentals</h3>
            <p className={styles.featureBody}>
              Editorial, jargon-free guides covering price bands, lot sizes, QIB/NII/Retail
              subscription categories, GMP limitations, and allotment workflows.
            </p>
          </article>
          <article className={styles.featureCard}>
            <ShieldCheck size={18} color="var(--color-accent)" />
            <h3 className={styles.featureTitle}>Source Provenance &amp; Trust</h3>
            <p className={styles.featureBody}>
              Every metric distinguishes official filings, third-party observations, user-entered
              notes, AI interpretations, and hypothetical scenario arithmetic.
            </p>
          </article>
        </div>
      </section>

      {recent.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>Recent Records in Workspace</h2>
          <div className={styles.grid2}>
            {recent.slice(0, 4).map((ipo) => (
              <Card key={ipo.slug} compact>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong>{ipo.companyName}</strong>
                  <Badge tone={ipo.isDevelopmentFixture ? 'highlight' : 'neutral'}>
                    {ipo.isDevelopmentFixture ? 'Dev Fixture' : ipo.status}
                  </Badge>
                </div>
                <p style={{ margin: '0.45rem 0 0.7rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                  {ipo.category} · {ipo.exchange} · Close: {ipo.closeDate ?? '—'}
                </p>
                <Link to={`/ipos/${ipo.slug}`} style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--color-accent)' }}>
                  Open research page →
                </Link>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section className={styles.section}>
        <h2 className={styles.sectionHeading}>Frequently Asked Questions</h2>
        <div className={styles.grid2}>
          {HOME_FAQS.map((item) => (
            <div key={item.question} className={styles.faqItem}>
              <h3 className={styles.faqQ}>{item.question}</h3>
              <p className={styles.faqA}>{item.answer}</p>
            </div>
          ))}
        </div>
      </section>

      <div className={styles.disclaimerBar}>
        <strong>Important Notice:</strong> IPOVISTA is an informational research platform—not a
        broker, stock exchange, registrar, or SEBI-registered investment advisor. Grey Market Premium
        (GMP) observations, when enabled subject to applicable legal requirements, are unofficial and
        never indicative of guaranteed listing gains.{' '}
        <Link to={ROUTE_PATHS.methodology} style={{ color: 'var(--color-accent)', fontWeight: 600 }}>
          Read our Data Methodology &amp; Trust Centre
        </Link>
        .
      </div>

      <footer className={styles.footerLinks}>
        <Link to={ROUTE_PATHS.ipoExplorer}>IPO Explorer</Link>
        <Link to={ROUTE_PATHS.learn}>Learn Centre</Link>
        <Link to={ROUTE_PATHS.methodology}>Methodology &amp; Trust</Link>
        <Link to={ROUTE_PATHS.listingCalculator}>Listing Calculator</Link>
        <Link to={ROUTE_PATHS.feedback}>Report Data / Feedback</Link>
        <Link to={ROUTE_PATHS.onboarding}>Onboarding</Link>
      </footer>
    </div>
  );
}
