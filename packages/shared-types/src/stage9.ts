export type ArticleStatus = 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED';

export type ArticleCategory =
  | 'IPO_FUNDAMENTALS'
  | 'APPLICATION_PROCESS'
  | 'ISSUE_STRUCTURE'
  | 'VALUATION'
  | 'GMP_EXPLAINED'
  | 'SUBSCRIPTION'
  | 'ALLOTMENT'
  | 'DOCUMENTS'
  | 'RISKS'
  | 'FINANCIAL_ANALYSIS';

export interface ContentSourceRef {
  label: string;
  url: string | null;
  type: 'REGULATOR' | 'EXCHANGE' | 'FILING' | 'INTERNAL_METHODOLOGY' | 'EDUCATIONAL';
}

export interface EducationalArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: ArticleCategory;
  bodySections: Array<{ heading: string; paragraphs: string[] }>;
  relatedConcepts: string[];
  relatedIpoSlugs: string[];
  sources: ContentSourceRef[];
  authorName: string;
  status: ArticleStatus;
  version: number;
  publishedAt: string | null;
  updatedAt: string;
  createdAt: string;
  reviewNotes: string | null;
}

export interface ArticleRevision {
  id: string;
  articleId: string;
  version: number;
  status: ArticleStatus;
  title: string;
  summary: string;
  actorId: string;
  note: string | null;
  createdAt: string;
}

export interface MethodologySection {
  id: string;
  title: string;
  classification: 'OFFICIAL' | 'THIRD_PARTY' | 'USER_ENTERED' | 'AI_INTERPRETATION' | 'HYPOTHETICAL';
  summary: string;
  details: string[];
}

export interface MethodologyDocument {
  title: string;
  subtitle: string;
  lastReviewedAt: string;
  sections: MethodologySection[];
  correctionContactPath: string;
  disclaimers: string[];
}

export interface UserOnboardingState {
  userId: string;
  completed: boolean;
  skipped: boolean;
  currentStep: number;
  researchInterests: string[];
  preferredCategories: Array<'MAINBOARD' | 'SME'>;
  notificationPreferences: {
    ipoOpen: boolean;
    ipoClose: boolean;
    allotment: boolean;
    listing: boolean;
    researchReports: boolean;
  };
  updatedAt: string;
}

export type FeedbackCategory =
  | 'GENERAL'
  | 'BUG_REPORT'
  | 'INCORRECT_IPO_DATA'
  | 'INCORRECT_GMP_DATA'
  | 'AI_RESEARCH_FEEDBACK'
  | 'FEATURE_REQUEST'
  | 'ACCOUNT_SUPPORT';

export type FeedbackStatus =
  | 'OPEN'
  | 'IN_REVIEW'
  | 'NEEDS_INFORMATION'
  | 'RESOLVED'
  | 'REJECTED';

export interface FeedbackTicket {
  id: string;
  userId: string | null;
  category: FeedbackCategory;
  description: string;
  relatedPath: string | null;
  relatedIpoSlug: string | null;
  status: FeedbackStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProductEventName =
  | 'homepage_viewed'
  | 'ipo_explorer_opened'
  | 'ipo_detail_viewed'
  | 'financial_section_viewed'
  | 'ai_research_started'
  | 'research_report_generated'
  | 'ipo_added_to_watchlist'
  | 'application_recorded'
  | 'notification_opened'
  | 'onboarding_completed'
  | 'onboarding_skipped'
  | 'article_viewed'
  | 'methodology_viewed'
  | 'feedback_submitted'
  | 'user_returned';

export interface ProductEventRecord {
  id: string;
  eventName: ProductEventName;
  userId: string | null;
  sessionId: string | null;
  pagePath: string | null;
  ipoSlug: string | null;
  referrerSource: string | null;
  metadata: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface GrowthOverviewResponse {
  dateRange: { from: string; to: string };
  acquisition: {
    totalEvents: number;
    homepageViews: number;
    uniqueSessions: number;
    referralSources: Array<{ source: string; count: number }>;
    organicSearchConnected: boolean;
  };
  activation: {
    onboardingCompleted: number;
    onboardingSkipped: number;
    watchlistAdds: number;
    aiResearchStarts: number;
    registrationsTracked: number;
  };
  engagement: {
    ipoExplorerOpens: number;
    ipoDetailViews: number;
    financialSectionViews: number;
    articleViews: number;
    applicationsRecorded: number;
    notificationsOpened: number;
  };
  retention: {
    returningUserEvents: number;
    feedbackSubmissions: number;
    cohortNote: string;
  };
  content: {
    publishedArticles: number;
    draftArticles: number;
    inReviewArticles: number;
  };
  feedback: {
    open: number;
    inReview: number;
    resolved: number;
    total: number;
  };
  dataSource: string;
  generatedAt: string;
  note: string;
}
