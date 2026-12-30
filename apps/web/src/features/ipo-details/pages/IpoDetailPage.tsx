import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, Share2, ShieldAlert, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchIpoBySlug } from '../../../services/ipoService';
import { trackEvent } from '../../../services/analyticsClient';
import { SeoHead } from '../../../components/seo/SeoHead';
import { buildBreadcrumbJsonLd } from '../../../lib/seo';
import {
  fetchCompanyProfile,
  fetchDocuments,
  fetchFinancialStatements,
  fetchIssueStructure,
  fetchObjectives,
  fetchPeers,
  fetchRisks,
  fetchShareholding,
  fetchValuation,
} from '../../../services/ipoDetailService';
import { formatExchange } from '../../../lib/format';
import { useLocalWatchlist } from '../../../hooks/useLocalWatchlist';
import {
  Button,
  Card,
  ErrorState,
  PageHeader,
  Skeleton,
  Tabs,
} from '../../../components/ui';
import {
  DataFreshnessIndicator,
  IpoCategoryBadge,
  IpoCompanyLogo,
  IpoStatusBadge,
  IpoWatchlistButton,
} from '../../../components/ipo';
import {
  CompanyOverview,
  DocumentList,
  FinancialTrendChart,
  IpoSummary,
  IssueStructureChart,
  PeerComparisonTable,
  ProfitabilityAnalysis,
  RiskDisclosureList,
  ShareholdingChart,
  UseOfProceedsChart,
  ValuationPanel,
} from '../components/ResearchBlocks';
import {
  AiAnalysisTeaserCard,
  AiDeepAnalysisSection,
} from '../components/AiDeepAnalysisSection';
import { LiveStockChartCard } from '../../../components/market/LiveStockChartCard';
import { DataTrustIndicator } from '../../reliability/DataTrustIndicator';
import { IpoNewsTimeline } from '../../news/IpoNewsTimeline';
import styles from './IpoDetailPage.module.css';

const TABS = [
  { id: 'overview', label: 'Overview & Structure' },
  { id: 'ai-analysis', label: 'AI Analysis' },
  { id: 'financials', label: 'Financials' },
  { id: 'valuation', label: 'Valuation & Peers' },
  { id: 'shareholding', label: 'Shareholding & Proceeds' },
  { id: 'risks', label: 'Risks' },
  { id: 'news', label: 'News' },
  { id: 'documents', label: 'Documents' },
];

export function IpoDetailPage() {
  const { slug = '' } = useParams();
  const [activeTab, setActiveTab] = useState('overview');
  const [copied, setCopied] = useState(false);
  const watchlist = useLocalWatchlist();

  const ipoQuery = useQuery({
    queryKey: ['ipo-detail', slug],
    queryFn: ({ signal }) => fetchIpoBySlug(slug, signal),
    enabled: Boolean(slug),
    retry: 0,
  });

  const ipo = ipoQuery.data?.data;

  useEffect(() => {
    if (ipo) {
      void trackEvent('ipo_detail_viewed', {
        ipoSlug: ipo.slug,
        dedupeKey: `ipo-view-${ipo.slug}`,
      });
    }
  }, [ipo]);

  // On-demand section queries — never fetch every dataset until user opens the tab
  const profileQuery = useQuery({
    queryKey: ['ipo-profile', slug],
    queryFn: ({ signal }) => fetchCompanyProfile(slug, signal),
    enabled: Boolean(ipo) && activeTab === 'overview',
  });

  const structureQuery = useQuery({
    queryKey: ['ipo-structure', slug],
    queryFn: ({ signal }) => fetchIssueStructure(slug, signal),
    enabled: Boolean(ipo) && activeTab === 'overview',
  });

  const financialsQuery = useQuery({
    queryKey: ['ipo-financials', slug],
    queryFn: ({ signal }) => fetchFinancialStatements(slug, signal),
    enabled: Boolean(ipo) && (activeTab === 'overview' || activeTab === 'financials'),
  });

  const valuationQuery = useQuery({
    queryKey: ['ipo-valuation', slug],
    queryFn: ({ signal }) => fetchValuation(slug, undefined, signal),
    enabled: Boolean(ipo) && activeTab === 'valuation',
  });

  const peersQuery = useQuery({
    queryKey: ['ipo-peers', slug],
    queryFn: ({ signal }) => fetchPeers(slug, signal),
    enabled: Boolean(ipo) && activeTab === 'valuation',
  });

  const shareholdingQuery = useQuery({
    queryKey: ['ipo-shareholding', slug],
    queryFn: ({ signal }) => fetchShareholding(slug, signal),
    enabled: Boolean(ipo) && activeTab === 'shareholding',
  });

  const objectivesQuery = useQuery({
    queryKey: ['ipo-objectives', slug],
    queryFn: ({ signal }) => fetchObjectives(slug, signal),
    enabled: Boolean(ipo) && activeTab === 'shareholding',
  });

  const risksQuery = useQuery({
    queryKey: ['ipo-risks', slug],
    queryFn: ({ signal }) => fetchRisks(slug, undefined, signal),
    enabled: Boolean(ipo) && activeTab === 'risks',
  });

  const documentsQuery = useQuery({
    queryKey: ['ipo-documents', slug],
    queryFn: ({ signal }) => fetchDocuments(slug, signal),
    enabled: Boolean(ipo) && activeTab === 'documents',
  });

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  if (ipoQuery.isLoading) {
    return (
      <div className={styles.stack}>
        <Skeleton height={48} width="45%" />
        <div className={styles.grid4}>
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} height={96} />)}
        </div>
        <Skeleton height={240} />
      </div>
    );
  }

  if (ipoQuery.error || !ipo) {
    return (
      <div className={styles.stack}>
        <Link to={ROUTE_PATHS.ipoExplorer} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)' }}>
          <ArrowLeft size={14} /> Back to IPO Explorer
        </Link>
        <ErrorState
          title="IPO record unavailable"
          message={(ipoQuery.error as Error | null)?.message ?? `No record found for "${slug}".`}
          onRetry={() => void ipoQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <motion.div
      className={styles.stack}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <SeoHead
        title={`${ipo.companyName} IPO — Research & Financials`}
        description={`Explore ${ipo.companyName} (${ipo.category}, ${formatExchange(ipo.exchange)}) IPO timeline, issue structure, financials, valuation, and risk disclosures on IPOVISTA.`}
        canonicalPath={`/ipos/${ipo.slug}`}
        noindex={ipo.isDevelopmentFixture}
        jsonLd={[
          buildBreadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'IPO Explorer', path: '/ipos' },
            { name: ipo.companyName, path: `/ipos/${ipo.slug}` },
          ]),
        ]}
      />
      <PageHeader
        title={ipo.companyName}
        description={`${ipo.name} • ${formatExchange(ipo.exchange)}${ipo.industry ? ` • ${ipo.industry}` : ''}${ipo.symbol ? ` • ${ipo.symbol}` : ''}`}
        leading={<IpoCompanyLogo companyName={ipo.companyName} logoUrl={ipo.logoUrl} size={46} />}
        breadcrumb={[
          { label: 'Dashboard', to: ROUTE_PATHS.overview },
          { label: 'IPO Explorer', to: ROUTE_PATHS.ipoExplorer },
          { label: ipo.companyName },
        ]}
        actions={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <IpoStatusBadge status={ipo.status} />
            <IpoCategoryBadge category={ipo.category} />
            <IpoWatchlistButton saved={watchlist.isSaved(ipo.slug)} onToggle={() => watchlist.toggle(ipo.slug, ipo.companyName)} />
            {(ipo.status === 'LISTED' || ipo.status === 'ALLOTTED') && (
              <Link to={`${ROUTE_PATHS.myPortfolio}?ipo=${encodeURIComponent(ipo.slug)}`}>
                <Button variant="secondary" size="sm" leftIcon={<Briefcase size={13} />}>
                  Portfolio
                </Button>
              </Link>
            )}
            <Button
              variant="secondary"
              size="sm"
              leftIcon={copied ? <Check size={13} /> : <Share2 size={13} />}
              onClick={() => void handleShare()}
            >
              {copied ? 'Copied' : 'Share'}
            </Button>
          </div>
        }
      />

      {ipo.isDevelopmentFixture && (
        <Card variant="subtle" compact>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 'var(--text-caption)' }}>
            <ShieldAlert size={16} color="var(--color-highlight)" style={{ flexShrink: 0 }} />
            <span>Sample preview data — verify against official filings.</span>
          </div>
        </Card>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <DataFreshnessIndicator
          level={ipo.sourceStatus}
          sourceName={ipo.source.sourceName}
          updatedAt={ipo.lastUpdated}
          reportingPeriod={ipo.source.reportingPeriod}
        />
        <DataTrustIndicator slug={ipo.slug} />
      </div>

      <Tabs items={TABS} activeId={activeTab} onChange={setActiveTab} />

      {activeTab === 'overview' && (
        <div className={styles.stack}>
          {ipo.status === 'LISTED' && (
            <LiveStockChartCard
              symbol={ipo.symbol}
              companyName={ipo.companyName}
              exchangeHint={ipo.exchange}
              issuePrice={ipo.priceBand?.high ?? null}
              hideWhenUnavailable
            />
          )}
          <IpoSummary ipo={ipo} structure={structureQuery.data?.data} />
          {financialsQuery.data?.data?.statements &&
            financialsQuery.data.data.statements.some(
              (s) => s.revenueFromOperations !== null || s.ebitda !== null || s.profitAfterTax !== null
            ) && (
              <FinancialTrendChart statements={financialsQuery.data.data.statements} />
            )}
          <AiAnalysisTeaserCard
            slug={ipo.slug}
            companyName={ipo.companyName}
            onOpenTab={() => setActiveTab('ai-analysis')}
          />
          {structureQuery.data?.data && <IssueStructureChart structure={structureQuery.data.data} />}
          {profileQuery.isLoading ? (
            <Skeleton height={160} />
          ) : (
            <CompanyOverview profile={profileQuery.data?.data ?? null} />
          )}
        </div>
      )}

      {activeTab === 'ai-analysis' && (
        <AiDeepAnalysisSection slug={ipo.slug} companyName={ipo.companyName} />
      )}

      {activeTab === 'financials' && (
        <div className={styles.stack}>
          {financialsQuery.isLoading || !financialsQuery.data?.data ? (
            <Skeleton height={240} />
          ) : (
            <>
              <ProfitabilityAnalysis
                statements={financialsQuery.data.data.statements}
                analytics={financialsQuery.data.data.analytics}
              />
              <FinancialTrendChart statements={financialsQuery.data.data.statements} />
            </>
          )}
        </div>
      )}

      {activeTab === 'valuation' && (
        <div className={styles.stack}>
          {valuationQuery.isLoading ? (
            <Skeleton height={220} />
          ) : (
            <ValuationPanel valuation={valuationQuery.data?.data ?? null} />
          )}
          {peersQuery.isLoading ? (
            <Skeleton height={160} />
          ) : (
            <PeerComparisonTable peers={peersQuery.data?.data ?? []} />
          )}
        </div>
      )}

      {activeTab === 'shareholding' && (
        <div className={styles.stack}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Link to={`${ROUTE_PATHS.institutional}?ipo=${encodeURIComponent(ipo.slug)}`}>
              <Button variant="secondary" size="sm">
                Open Institutional Intelligence →
              </Button>
            </Link>
          </div>
          {shareholdingQuery.isLoading ? (
            <Skeleton height={160} />
          ) : (
            <ShareholdingChart shareholding={shareholdingQuery.data?.data ?? null} />
          )}
          {objectivesQuery.isLoading ? (
            <Skeleton height={160} />
          ) : (
            <UseOfProceedsChart objectives={objectivesQuery.data?.data ?? []} />
          )}
        </div>
      )}

      {activeTab === 'risks' && (
        risksQuery.isLoading ? (
          <Skeleton height={180} />
        ) : (
          <RiskDisclosureList risks={risksQuery.data?.data ?? []} />
        )
      )}

      {activeTab === 'news' && (
        <IpoNewsTimeline slug={ipo.slug} companyName={ipo.companyName} />
      )}

      {activeTab === 'documents' && (
        documentsQuery.isLoading ? (
          <Skeleton height={180} />
        ) : (
          <DocumentList documents={documentsQuery.data?.data ?? []} />
        )
      )}
    </motion.div>
  );
}
