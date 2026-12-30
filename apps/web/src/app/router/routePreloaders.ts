import { ROUTE_PATHS } from '@ipovista/config';

const preloaders: Record<string, () => Promise<unknown>> = {
  [ROUTE_PATHS.overview]: () => import('../../features/dashboard/pages/DashboardPage'),
  [ROUTE_PATHS.ipoExplorer]: () => import('../../features/ipo-explorer/pages/IpoExplorerPage'),
  [ROUTE_PATHS.gmp]: () => import('../../features/gmp/GmpDashboardPage'),
  [ROUTE_PATHS.subscription]: () => import('../../features/subscription/SubscriptionDashboardPage'),
  [ROUTE_PATHS.marketPulse]: () => import('../../features/market/MarketPulsePage'),
  [ROUTE_PATHS.listingCalculator]: () => import('../../features/listing-calculator/ListingCalculatorPage'),
  [ROUTE_PATHS.aiResearch]: () => import('../../features/ai-research/AiDashboardPage'),
  [ROUTE_PATHS.intelligence]: () => import('../../features/intelligence/IntelligencePages'),
  [ROUTE_PATHS.institutional]: () => import('../../features/institutional/InstitutionalIntelligencePage'),
  [ROUTE_PATHS.dataReliability]: () => import('../../features/reliability/DataReliabilityPage'),
  [ROUTE_PATHS.newsIntelligence]: () => import('../../features/news/NewsIntelligencePage'),
  [ROUTE_PATHS.ipoCalendar]: () => import('../../features/market/IpoCalendarPage'),
  [ROUTE_PATHS.compareAdvanced]: () => import('../../features/intelligence/IntelligencePages'),
  [ROUTE_PATHS.learn]: () => import('../../features/launch/LearnPage'),
  [ROUTE_PATHS.methodology]: () => import('../../features/launch/MethodologyPage'),
  [ROUTE_PATHS.myIpo]: () => import('../../features/investor/InvestorDashboardPage'),
  [ROUTE_PATHS.allotmentCentre]: () => import('../../features/investor/AllotmentCentrePage'),
  [ROUTE_PATHS.watchlist]: () => import('../../features/investor/WatchlistPage'),
  [ROUTE_PATHS.myApplications]: () => import('../../features/investor/ApplicationsPage'),
  [ROUTE_PATHS.myPortfolio]: () => import('../../features/investor/PortfolioPage'),
  [ROUTE_PATHS.settings]: () => import('../../features/investor/PreferencesPage'),
  [ROUTE_PATHS.admin]: () => import('../../features/admin/AdminPages'),
  '/admin/pdf-ingest': () => import('../../features/admin/AdminPdfIngestPage'),
};

const prefetched = new Set<string>();

export function prefetchRouteChunk(path: string): void {
  if (prefetched.has(path)) return;
  const loader = preloaders[path];
  if (!loader) return;
  prefetched.add(path);
  void loader().catch(() => {
    prefetched.delete(path);
  });
}
