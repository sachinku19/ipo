import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ROUTE_PATHS } from '@ipovista/config';
import { AppShell } from '../../components/layout/AppShell';
import { SeoHead } from '../../components/seo/SeoHead';

function LegacyIpoRedirect() {
  const { slug } = useParams();
  return <Navigate to={slug ? `/ipos/${slug}` : ROUTE_PATHS.ipoExplorer} replace />;
}

function PrivateRoute({ title, path, children }: { title: string; path: string; children: React.ReactNode }) {
  return (
    <>
      <SeoHead title={title} description="Private IPOVISTA workspace." canonicalPath={path} noindex />
      {children}
    </>
  );
}

const DashboardPage = lazy(() =>
  import('../../features/dashboard/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const IpoExplorerPage = lazy(() =>
  import('../../features/ipo-explorer/pages/IpoExplorerPage').then((m) => ({ default: m.IpoExplorerPage }))
);
const IpoDetailPage = lazy(() =>
  import('../../features/ipo-details/pages/IpoDetailPage').then((m) => ({ default: m.IpoDetailPage }))
);
const GmpDashboardPage = lazy(() =>
  import('../../features/gmp/GmpDashboardPage').then((m) => ({ default: m.GmpDashboardPage }))
);
const GmpDetailPage = lazy(() =>
  import('../../features/gmp/GmpDetailPage').then((m) => ({ default: m.GmpDetailPage }))
);
const SubscriptionDashboardPage = lazy(() =>
  import('../../features/subscription/SubscriptionDashboardPage').then((m) => ({ default: m.SubscriptionDashboardPage }))
);
const ListingCalculatorPage = lazy(() =>
  import('../../features/listing-calculator/ListingCalculatorPage').then((m) => ({ default: m.ListingCalculatorPage }))
);
const AiDashboardPage = lazy(() =>
  import('../../features/ai-research/AiDashboardPage').then((m) => ({ default: m.AiDashboardPage }))
);
const AiChatWorkspacePage = lazy(() =>
  import('../../features/ai-research/AiChatWorkspacePage').then((m) => ({ default: m.AiChatWorkspacePage }))
);
const AiDocumentsPage = lazy(() =>
  import('../../features/ai-research/AiDocumentsPage').then((m) => ({ default: m.AiDocumentsPage }))
);
const AiReportsPage = lazy(() =>
  import('../../features/ai-research/AiReportsPage').then((m) => ({ default: m.AiReportsPage }))
);
const InvestorDashboardPage = lazy(() =>
  import('../../features/investor/InvestorDashboardPage').then((m) => ({ default: m.InvestorDashboardPage }))
);
const WatchlistPage = lazy(() =>
  import('../../features/investor/WatchlistPage').then((m) => ({ default: m.WatchlistPage }))
);
const ApplicationsPage = lazy(() =>
  import('../../features/investor/ApplicationsPage').then((m) => ({ default: m.ApplicationsPage }))
);
const AllotmentCentrePage = lazy(() =>
  import('../../features/investor/AllotmentCentrePage').then((m) => ({ default: m.AllotmentCentrePage }))
);
const PortfolioPage = lazy(() =>
  import('../../features/investor/PortfolioPage').then((m) => ({ default: m.PortfolioPage }))
);
const NotificationsPage = lazy(() =>
  import('../../features/investor/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const PreferencesPage = lazy(() =>
  import('../../features/investor/PreferencesPage').then((m) => ({ default: m.PreferencesPage }))
);
const AdminLayout = lazy(() =>
  import('../../features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminOverviewPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminIposPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminIposPage }))
);
const AdminDataQualityPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminDataQualityPage }))
);
const AdminIntegrationsPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminIntegrationsPage }))
);
const AdminUsersPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminJobsPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminJobsPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminSystemHealthPage = lazy(() =>
  import('../../features/admin/AdminPages').then((m) => ({ default: m.AdminSystemHealthPage }))
);
const AdminGrowthPage = lazy(() =>
  import('../../features/admin/AdminGrowthPages').then((m) => ({ default: m.AdminGrowthPage }))
);
const AdminContentPage = lazy(() =>
  import('../../features/admin/AdminGrowthPages').then((m) => ({ default: m.AdminContentPage }))
);
const AdminFeedbackPage = lazy(() =>
  import('../../features/admin/AdminGrowthPages').then((m) => ({ default: m.AdminFeedbackPage }))
);
const HomePage = lazy(() =>
  import('../../features/launch/HomePage').then((m) => ({ default: m.HomePage }))
);
const LearnPage = lazy(() =>
  import('../../features/launch/LearnPage').then((m) => ({ default: m.LearnPage }))
);
const ArticlePage = lazy(() =>
  import('../../features/launch/ArticlePage').then((m) => ({ default: m.ArticlePage }))
);
const MethodologyPage = lazy(() =>
  import('../../features/launch/MethodologyPage').then((m) => ({ default: m.MethodologyPage }))
);
const FeedbackPage = lazy(() =>
  import('../../features/launch/FeedbackPage').then((m) => ({ default: m.FeedbackPage }))
);
const OnboardingPage = lazy(() =>
  import('../../features/launch/OnboardingPage').then((m) => ({ default: m.OnboardingPage }))
);
const IntelligenceDashboardPage = lazy(() =>
  import('../../features/intelligence/IntelligencePages').then((m) => ({ default: m.IntelligenceDashboardPage }))
);
const InstitutionalIntelligencePage = lazy(() =>
  import('../../features/institutional/InstitutionalIntelligencePage').then((m) => ({
    default: m.InstitutionalIntelligencePage,
  }))
);
const DataReliabilityPage = lazy(() =>
  import('../../features/reliability/DataReliabilityPage').then((m) => ({
    default: m.DataReliabilityPage,
  }))
);
const NewsIntelligencePage = lazy(() =>
  import('../../features/news/NewsIntelligencePage').then((m) => ({
    default: m.NewsIntelligencePage,
  }))
);
const AdvancedComparePage = lazy(() =>
  import('../../features/intelligence/IntelligencePages').then((m) => ({ default: m.AdvancedComparePage }))
);
const HistoricalPerformancePage = lazy(() =>
  import('../../features/intelligence/IntelligencePages').then((m) => ({ default: m.HistoricalPerformancePage }))
);
const SectorIntelligencePage = lazy(() =>
  import('../../features/intelligence/IntelligencePages').then((m) => ({ default: m.SectorIntelligencePage }))
);
const PersonalizedIntelligencePage = lazy(() =>
  import('../../features/intelligence/IntelligencePages').then((m) => ({ default: m.PersonalizedIntelligencePage }))
);
const IntelligenceReportsPage = lazy(() =>
  import('../../features/intelligence/IntelligencePages').then((m) => ({ default: m.IntelligenceReportsPage }))
);
const AnomaliesPage = lazy(() =>
  import('../../features/intelligence/IntelligencePages').then((m) => ({ default: m.AnomaliesPage }))
);
const NotFoundPage = lazy(() =>
  import('../../features/shared/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const PricingPage = lazy(() =>
  import('../../features/business/BusinessPages').then((m) => ({ default: m.PricingPage }))
);
const BillingAccountPage = lazy(() =>
  import('../../features/business/BusinessPages').then((m) => ({ default: m.BillingAccountPage }))
);
const SupportPage = lazy(() =>
  import('../../features/business/BusinessPages').then((m) => ({ default: m.SupportPage }))
);
const LegalDocPage = lazy(() =>
  import('../../features/business/BusinessPages').then((m) => ({ default: m.LegalDocPage }))
);
const AdminBillingPage = lazy(() =>
  import('../../features/business/BusinessPages').then((m) => ({ default: m.AdminBillingPage }))
);
const AdminSupportPage = lazy(() =>
  import('../../features/business/BusinessPages').then((m) => ({ default: m.AdminSupportPage }))
);
const AdminPdfIngestPage = lazy(() =>
  import('../../features/admin/AdminPdfIngestPage').then((m) => ({ default: m.AdminPdfIngestPage }))
);
const MarketPulsePage = lazy(() =>
  import('../../features/market/MarketPulsePage').then((m) => ({ default: m.MarketPulsePage }))
);
const StockIntelligencePage = lazy(() =>
  import('../../features/stock-intelligence/StockIntelligencePage').then((m) => ({ default: m.StockIntelligencePage }))
);
const IpoCalendarPage = lazy(() =>
  import('../../features/market/IpoCalendarPage').then((m) => ({ default: m.IpoCalendarPage }))
);
const EnterpriseWorkspacesPage = lazy(() =>
  import('../../features/enterprise/EnterprisePages').then((m) => ({ default: m.EnterpriseWorkspacesPage }))
);
const EnterpriseAdminPage = lazy(() =>
  import('../../features/enterprise/EnterprisePages').then((m) => ({ default: m.EnterpriseAdminPage }))
);
const LoginPage = lazy(() =>
  import('../../features/auth/AuthPages').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('../../features/auth/AuthPages').then((m) => ({ default: m.RegisterPage }))
);
const ModuleStagePage = lazy(() =>
  import('../../features/shared/ModuleStagePage').then((m) => ({ default: m.ModuleStagePage }))
);

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="ipovista-top-progress" aria-label="Loading page" />}>
        <Routes>
          {/* Separate Admin Control Centre layout */}
          <Route path="/admin" element={<AdminLayout><AdminOverviewPage /></AdminLayout>} />
          <Route path="/admin/pdf-ingest" element={<AdminLayout><AdminPdfIngestPage /></AdminLayout>} />
          <Route path="/admin/institutional" element={<AdminLayout><InstitutionalIntelligencePage /></AdminLayout>} />
          <Route path="/admin/data-reliability" element={<AdminLayout><DataReliabilityPage /></AdminLayout>} />
          <Route path="/admin/news" element={<AdminLayout><NewsIntelligencePage /></AdminLayout>} />
          <Route path="/admin/ipos" element={<AdminLayout><AdminIposPage /></AdminLayout>} />
          <Route path="/admin/ipos/:id" element={<AdminLayout><AdminIposPage /></AdminLayout>} />
          <Route path="/admin/data-quality" element={<AdminLayout><AdminDataQualityPage /></AdminLayout>} />
          <Route path="/admin/data-sources" element={<AdminLayout><AdminIntegrationsPage /></AdminLayout>} />
          <Route path="/admin/integrations" element={<AdminLayout><AdminIntegrationsPage /></AdminLayout>} />
          <Route path="/admin/users" element={<AdminLayout><AdminUsersPage /></AdminLayout>} />
          <Route path="/admin/jobs" element={<AdminLayout><AdminJobsPage /></AdminLayout>} />
          <Route path="/admin/audit-logs" element={<AdminLayout><AdminAuditLogsPage /></AdminLayout>} />
          <Route path="/admin/system-health" element={<AdminLayout><AdminSystemHealthPage /></AdminLayout>} />
          <Route path="/admin/growth" element={<AdminLayout><AdminGrowthPage /></AdminLayout>} />
          <Route path="/admin/content" element={<AdminLayout><AdminContentPage /></AdminLayout>} />
          <Route path="/admin/feedback" element={<AdminLayout><AdminFeedbackPage /></AdminLayout>} />
          <Route path="/admin/billing" element={<AdminLayout><AdminBillingPage /></AdminLayout>} />
          <Route path="/admin/support" element={<AdminLayout><AdminSupportPage /></AdminLayout>} />
          <Route path="/enterprise/admin" element={<AdminLayout><EnterpriseAdminPage /></AdminLayout>} />
          <Route path="/admin/*" element={<AdminLayout><AdminOverviewPage /></AdminLayout>} />

          {/* Main Investor Application */}
          <Route
            path="/*"
            element={
              <AppShell>
                <Suspense fallback={<div className="ipovista-top-progress" aria-label="Loading page" />}>
                  <Routes>
            <Route path={ROUTE_PATHS.root} element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path={ROUTE_PATHS.overview} element={<DashboardPage />} />
            <Route path={ROUTE_PATHS.learn} element={<LearnPage />} />
            <Route path={ROUTE_PATHS.learnArticle} element={<ArticlePage />} />
            <Route path={ROUTE_PATHS.methodology} element={<MethodologyPage />} />
            <Route path={ROUTE_PATHS.feedback} element={<FeedbackPage />} />
            <Route path="/contact" element={<FeedbackPage />} />
            <Route path={ROUTE_PATHS.pricing} element={<PricingPage />} />
            <Route path={ROUTE_PATHS.accountBilling} element={<BillingAccountPage />} />
            <Route path={ROUTE_PATHS.accountSubscription} element={<BillingAccountPage />} />
            <Route path={ROUTE_PATHS.support} element={<SupportPage />} />
            <Route path={ROUTE_PATHS.supportTickets} element={<SupportPage />} />
            <Route path={ROUTE_PATHS.enterpriseWorkspaces} element={<PrivateRoute title="Enterprise Workspaces" path="/enterprise/workspaces"><EnterpriseWorkspacesPage /></PrivateRoute>} />
            <Route
              path={ROUTE_PATHS.trust}
              element={
                <LegalDocPage
                  title="Trust & Transparency"
                  path="/trust"
                  summary="What IPOVISTA does, what it does not do, and how we protect user trust."
                  points={[
                    'IPOVISTA is an informational IPO research platform—not a broker, exchange, registrar, or SEBI-registered advisor.',
                    'Official filings and exchange disclosures are strictly separated from unofficial observations such as GMP.',
                    'Missing market values are shown as unavailable (—), never replaced with zero or fabricated estimates.',
                    'We never collect PAN numbers, UPI PINs, OTPs, DP/Client IDs, or banking passwords.',
                  ]}
                />
              }
            />
            <Route
              path={ROUTE_PATHS.disclaimer}
              element={
                <LegalDocPage
                  title="Disclaimers"
                  path="/disclaimer"
                  summary="Important risk, GMP, AI research, and non-advisory disclosures."
                  points={[
                    'IPO investments carry market risk. Past listing performance does not guarantee future results.',
                    'Grey Market Premium (GMP) is unofficial, unregulated, and never an exchange-confirmed price.',
                    'AI-generated summaries explain available source documents and may contain extraction limitations—verify against official RHP/DRHP filings.',
                    'A disclaimer alone does not substitute for qualified regulatory compliance review.',
                  ]}
                />
              }
            />
            <Route
              path={ROUTE_PATHS.privacyPolicy}
              element={
                <LegalDocPage
                  title="Privacy Policy (Draft)"
                  path="/privacy-policy"
                  summary="How IPOVISTA minimizes personal data collection and protects user records."
                  points={[
                    'We collect only account/preference data required to operate watchlists, manual trackers, and support tickets.',
                    'First-party product analytics exclude passwords, tokens, PAN, UPI, and private document contents and honor opt-out consent.',
                    'Full DPDP Act compliance review, retention schedules, and data deletion workflows require legal sign-off before public launch.',
                  ]}
                />
              }
            />
            <Route
              path={ROUTE_PATHS.terms}
              element={
                <LegalDocPage
                  title="Terms of Service (Draft)"
                  path="/terms"
                  summary="Draft terms governing access to IPOVISTA research tools and subscriptions."
                  points={[
                    'Research tools are provided strictly for personal informational use without warranties of completeness or uninterrupted availability.',
                    'Paid subscription pricing, refunds, GST invoicing, and cancellation rules must be finalized by legal/tax counsel before charging users.',
                  ]}
                />
              }
            />
            <Route
              path={ROUTE_PATHS.dataSources}
              element={
                <LegalDocPage
                  title="Data Sources & Attribution"
                  path="/data-sources"
                  summary="Current status of connected and unconfigured data sources on IPOVISTA."
                  points={[
                    'Official exchange/SEBI IPO feeds: Not yet connected in this environment.',
                    'GMP observations: Disabled by default (GMP_MODULE_ENABLED=false) pending legal review.',
                    'Registrar portals: Linked directly for official verification; automated lookup marked apiSupported: false.',
                    'Development fixtures: Strictly disabled in production and excluded from official counts and sitemaps.',
                  ]}
                />
              }
            />
            <Route path={ROUTE_PATHS.onboarding} element={<OnboardingPage />} />
            <Route path={ROUTE_PATHS.intelligence} element={<IntelligenceDashboardPage />} />
            <Route path={ROUTE_PATHS.institutional} element={<InstitutionalIntelligencePage />} />
            <Route path={ROUTE_PATHS.dataReliability} element={<DataReliabilityPage />} />
            <Route path={ROUTE_PATHS.newsIntelligence} element={<NewsIntelligencePage />} />
            <Route path="/intelligence/anomalies" element={<AnomaliesPage />} />
            <Route path={ROUTE_PATHS.compareAdvanced} element={<AdvancedComparePage />} />
            <Route path={ROUTE_PATHS.compareIpos} element={<Navigate to={ROUTE_PATHS.compareAdvanced} replace />} />
            <Route path={ROUTE_PATHS.intelligenceHistorical} element={<HistoricalPerformancePage />} />
            <Route path={ROUTE_PATHS.intelligenceSectors} element={<SectorIntelligencePage />} />
            <Route path={ROUTE_PATHS.intelligencePersonalized} element={<PrivateRoute title="Personalized Insights" path="/intelligence/personalized"><PersonalizedIntelligencePage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.intelligenceReports} element={<IntelligenceReportsPage />} />
            <Route path={ROUTE_PATHS.ipoExplorer} element={<IpoExplorerPage />} />
            <Route path={ROUTE_PATHS.ipoExplorerLegacy} element={<Navigate to={ROUTE_PATHS.ipoExplorer} replace />} />
            <Route path={ROUTE_PATHS.ipoDetails} element={<IpoDetailPage />} />
            <Route path={ROUTE_PATHS.ipoDetailsLegacy} element={<LegacyIpoRedirect />} />

            <Route path={ROUTE_PATHS.gmp} element={<GmpDashboardPage />} />
            <Route path={ROUTE_PATHS.gmpDetail} element={<GmpDetailPage />} />
            <Route path={ROUTE_PATHS.gmpTracker} element={<Navigate to={ROUTE_PATHS.gmp} replace />} />
            <Route path={ROUTE_PATHS.subscription} element={<SubscriptionDashboardPage />} />
            <Route path={ROUTE_PATHS.marketPulse} element={<MarketPulsePage />} />
            <Route path={ROUTE_PATHS.stocks} element={<StockIntelligencePage />} />
            <Route path={ROUTE_PATHS.listingCalculator} element={<ListingCalculatorPage />} />
            <Route path={ROUTE_PATHS.aiResearch} element={<AiDashboardPage />} />
            <Route path={ROUTE_PATHS.aiResearchChat} element={<PrivateRoute title="AI Research Workspace" path="/ai-research/chat"><AiChatWorkspacePage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.aiResearchReports} element={<PrivateRoute title="AI Research Reports" path="/ai-research/reports"><AiReportsPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.aiResearchDocuments} element={<PrivateRoute title="IPO Document Explorer" path="/ai-research/documents"><AiDocumentsPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.aiResearchIpo} element={<PrivateRoute title="IPO AI Research" path="/ai-research"><AiChatWorkspacePage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.ipoCalendar} element={<IpoCalendarPage />} />
            <Route path={ROUTE_PATHS.myDashboard} element={<Navigate to={ROUTE_PATHS.myIpo} replace />} />
            <Route path={ROUTE_PATHS.myIpo} element={<PrivateRoute title="My IPO" path="/my-ipo"><InvestorDashboardPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.allotmentCentre} element={<AllotmentCentrePage />} />
            <Route path={ROUTE_PATHS.watchlist} element={<PrivateRoute title="Watchlist" path="/my-ipo/watchlist"><WatchlistPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.myApplications} element={<PrivateRoute title="My Applications" path="/my-ipo/applications"><ApplicationsPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.myApplicationDetail} element={<PrivateRoute title="Application Detail" path="/my-ipo/applications"><ApplicationsPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.myPortfolio} element={<PrivateRoute title="My Portfolio" path="/my-ipo/portfolio"><PortfolioPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.notifications} element={<PrivateRoute title="Notifications" path="/notifications"><NotificationsPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.settingsPreferences} element={<PrivateRoute title="Preferences" path="/settings/preferences"><PreferencesPage /></PrivateRoute>} />
            <Route path={ROUTE_PATHS.settings} element={<PrivateRoute title="Settings" path="/settings"><PreferencesPage /></PrivateRoute>} />
            <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </AppShell>
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
