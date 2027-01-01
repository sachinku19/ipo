import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Compass,
  Activity,
  BarChart3,
  Calculator,
  Sparkles,
  CalendarDays,
  CheckCircle2,
  Scale,
  Radio,
  Bookmark,
  Briefcase,
  Settings,
  BookOpen,
  Building2,
  Newspaper,
  ShieldCheck,
} from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  group: 'Discover' | 'Research' | 'Investor Desk';
  stage: 'Stage 1' | 'Stage 2' | 'Stage 4' | 'Stage 5' | 'Planned';
  end?: boolean;
  mobilePrimary?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: ROUTE_PATHS.overview, icon: LayoutDashboard, group: 'Discover', stage: 'Stage 2', end: true, mobilePrimary: true },
  { label: 'IPO Explorer', to: ROUTE_PATHS.ipoExplorer, icon: Compass, group: 'Discover', stage: 'Stage 2', mobilePrimary: true },
  { label: 'GMP Tracker', to: ROUTE_PATHS.gmp, icon: Activity, group: 'Discover', stage: 'Stage 4' },
  { label: 'Subscription', to: ROUTE_PATHS.subscription, icon: BarChart3, group: 'Discover', stage: 'Stage 4', mobilePrimary: true },
  { label: 'Listing Calc', to: ROUTE_PATHS.listingCalculator, icon: Calculator, group: 'Research', stage: 'Stage 4' },
  { label: 'Market Pulse', to: ROUTE_PATHS.marketPulse, icon: Radio, group: 'Discover', stage: 'Planned' },
  { label: 'Stock Intelligence', to: ROUTE_PATHS.stocks, icon: Activity, group: 'Research', stage: 'Stage 5' },
  { label: 'Multi-Chart', to: `${ROUTE_PATHS.marketPulse}?tab=multi`, icon: Activity, group: 'Research', stage: 'Stage 5' },
  { label: 'News Intel', to: ROUTE_PATHS.newsIntelligence, icon: Newspaper, group: 'Discover', stage: 'Stage 5' },
  { label: 'Sherlock AI', to: ROUTE_PATHS.aiResearch, icon: Sparkles, group: 'Research', stage: 'Stage 5' },
  { label: 'Intelligence', to: ROUTE_PATHS.intelligence, icon: Activity, group: 'Research', stage: 'Stage 5' },
  { label: 'Institutional', to: ROUTE_PATHS.institutional, icon: Building2, group: 'Research', stage: 'Stage 5' },
  { label: 'Data Reliability', to: ROUTE_PATHS.dataReliability, icon: ShieldCheck, group: 'Research', stage: 'Stage 5' },
  { label: 'IPO Calendar', to: ROUTE_PATHS.ipoCalendar, icon: CalendarDays, group: 'Research', stage: 'Planned' },
  { label: 'Compare IPOs', to: ROUTE_PATHS.compareAdvanced, icon: Scale, group: 'Research', stage: 'Stage 5' },
  { label: 'Learn Centre', to: ROUTE_PATHS.learn, icon: BookOpen, group: 'Research', stage: 'Stage 5' },
  { label: 'Methodology', to: ROUTE_PATHS.methodology, icon: ShieldCheck, group: 'Research', stage: 'Stage 5' },
  { label: 'My IPO', to: ROUTE_PATHS.myIpo, icon: Briefcase, group: 'Investor Desk', stage: 'Stage 5', end: true },
  { label: 'Allotment Centre', to: ROUTE_PATHS.allotmentCentre, icon: CheckCircle2, group: 'Investor Desk', stage: 'Stage 5', mobilePrimary: true },
  { label: 'Watchlist', to: ROUTE_PATHS.watchlist, icon: Bookmark, group: 'Investor Desk', stage: 'Stage 5' },
  { label: 'My Applications', to: ROUTE_PATHS.myApplications, icon: Briefcase, group: 'Investor Desk', stage: 'Stage 5' },
  { label: 'Portfolio', to: ROUTE_PATHS.myPortfolio, icon: BarChart3, group: 'Investor Desk', stage: 'Stage 5' },
  { label: 'Settings', to: ROUTE_PATHS.settings, icon: Settings, group: 'Investor Desk', stage: 'Stage 5' },
];
