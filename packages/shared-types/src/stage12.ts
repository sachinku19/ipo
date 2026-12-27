export type PlanTier = 'FREE' | 'PRO' | 'PREMIUM';

export type BillingCycle = 'MONTHLY' | 'ANNUAL';

export type SubscriptionStatus =
  | 'ACTIVE'
  | 'TRIALING'
  | 'PAST_DUE'
  | 'GRACE_PERIOD'
  | 'CANCELLED'
  | 'EXPIRED';

export type FeatureEntitlementKey =
  | 'BASIC_IPO_ACCESS'
  | 'GMP_HISTORY'
  | 'ADVANCED_SUBSCRIPTION'
  | 'IPO_COMPARISON'
  | 'AI_RESEARCH'
  | 'DOCUMENT_ANALYSIS'
  | 'RESEARCH_REPORTS'
  | 'PERSONALIZED_INSIGHTS'
  | 'HISTORICAL_ANALYTICS'
  | 'ADVANCED_NOTIFICATIONS';

export interface SubscriptionPlan {
  id: string;
  tier: PlanTier;
  name: string;
  tagline: string;
  currency: 'INR';
  monthlyPriceInr: number | null; // null = free or unconfigured
  annualPriceInr: number | null;
  pricingStatus: 'FREE' | 'CONFIGURABLE_DRAFT';
  entitlements: FeatureEntitlementKey[];
  limits: {
    watchlistLimit: number | null; // null = unlimited
    aiRequestsPerDay: number;
    aiRequestsPerMonth: number;
    compareMaxIpos: number;
    reportsPerMonth: number;
  };
  highlights: string[];
}

export interface UserSubscription {
  userId: string;
  tier: PlanTier;
  status: SubscriptionStatus;
  billingCycle: BillingCycle | null;
  currentPeriodStart: string;
  currentPeriodEnd: string | null;
  gracePeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  provider: string | null;
  assignedBy: 'SYSTEM_DEFAULT' | 'ADMIN' | 'PAYMENT_WEBHOOK';
  updatedAt: string;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  tier: PlanTier;
  billingCycle: BillingCycle;
  amountInr: number;
  currency: 'INR';
  provider: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
  createdAt: string;
}

export interface PaymentWebhookEvent {
  id: string;
  provider: string;
  eventId: string;
  eventType: string;
  signatureVerified: boolean;
  processed: boolean;
  receivedAt: string;
  summary: string;
}

export interface UsageRecord {
  id: string;
  userId: string;
  tier: PlanTier;
  requestType: 'AI_CHAT' | 'DOCUMENT_ANALYSIS' | 'RESEARCH_REPORT';
  provider: string;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
  cached: boolean;
  success: boolean;
  createdAt: string;
}

export interface UsageSummary {
  userId: string;
  tier: PlanTier;
  dailyAiUsed: number;
  dailyAiLimit: number;
  monthlyAiUsed: number;
  monthlyAiLimit: number;
  reportsThisMonth: number;
  reportsLimit: number;
  totalTrackedInputTokens: number | null;
  totalTrackedOutputTokens: number | null;
  costNote: string;
}

export type SupportTicketCategory =
  | 'ACCOUNT'
  | 'SUBSCRIPTION'
  | 'PAYMENTS'
  | 'IPO_DATA_ACCURACY'
  | 'GMP_SOURCE_ISSUE'
  | 'AI_RESEARCH'
  | 'TECHNICAL_ISSUE'
  | 'GENERAL_FEEDBACK';

export type SupportTicketPriority = 'LOW' | 'NORMAL' | 'HIGH';

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_USER' | 'RESOLVED' | 'CLOSED';

export interface SupportMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorRole: 'USER' | 'ADMIN';
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  description: string;
  relatedIpoSlug: string | null;
  assignedAdminId: string | null;
  resolutionNote: string | null;
  messages: SupportMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ReferralSummary {
  userId: string;
  referralCode: string;
  signupsAttributed: number;
  rewardPolicy: string;
  createdAt: string;
}
