import crypto from 'node:crypto';
import type {
  FeatureEntitlementKey,
  PaymentTransaction,
  PaymentWebhookEvent,
  PlanTier,
  SubscriptionPlan,
  SubscriptionStatus,
  UsageRecord,
  UsageSummary,
  UserSubscription,
} from '@ipovista/shared-types';

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan-free',
    tier: 'FREE',
    name: 'IPO Explorer',
    tagline: 'Discover IPOs, read core disclosures, and learn fundamentals.',
    currency: 'INR',
    monthlyPriceInr: 0,
    annualPriceInr: 0,
    pricingStatus: 'FREE',
    entitlements: ['BASIC_IPO_ACCESS'],
    limits: {
      watchlistLimit: 10,
      aiRequestsPerDay: 5,
      aiRequestsPerMonth: 30,
      compareMaxIpos: 2,
      reportsPerMonth: 2,
    },
    highlights: [
      'IPO Explorer & detail pages with source provenance',
      'Essential safety, GMP unofficial notices & methodology access',
      'Educational Learn Centre & basic subscription views',
      'Up to 10 watchlist IPOs & basic AI usage limit',
    ],
  },
  {
    id: 'plan-pro',
    tier: 'PRO',
    name: 'IPO Intelligence',
    tagline: 'Deeper financial ratios, document analysis, and comparison tools.',
    currency: 'INR',
    monthlyPriceInr: 299,
    annualPriceInr: 2990,
    pricingStatus: 'CONFIGURABLE_DRAFT',
    entitlements: [
      'BASIC_IPO_ACCESS',
      'GMP_HISTORY',
      'ADVANCED_SUBSCRIPTION',
      'IPO_COMPARISON',
      'AI_RESEARCH',
      'DOCUMENT_ANALYSIS',
      'RESEARCH_REPORTS',
      'PERSONALIZED_INSIGHTS',
    ],
    limits: {
      watchlistLimit: 50,
      aiRequestsPerDay: 40,
      aiRequestsPerMonth: 500,
      compareMaxIpos: 5,
      reportsPerMonth: 25,
    },
    highlights: [
      'Full available GMP history (when legally enabled)',
      'Advanced subscription analytics & peer comparisons',
      'AI-powered RHP/DRHP document citations & risk summaries',
      'Structured 13-section research reports & personalized insights',
    ],
  },
  {
    id: 'plan-premium',
    tier: 'PREMIUM',
    name: 'Research Professional',
    tagline: 'Expanded research capacity, historical analytics, and priority support.',
    currency: 'INR',
    monthlyPriceInr: 799,
    annualPriceInr: 7990,
    pricingStatus: 'CONFIGURABLE_DRAFT',
    entitlements: [
      'BASIC_IPO_ACCESS',
      'GMP_HISTORY',
      'ADVANCED_SUBSCRIPTION',
      'IPO_COMPARISON',
      'AI_RESEARCH',
      'DOCUMENT_ANALYSIS',
      'RESEARCH_REPORTS',
      'PERSONALIZED_INSIGHTS',
      'HISTORICAL_ANALYTICS',
      'ADVANCED_NOTIFICATIONS',
    ],
    limits: {
      watchlistLimit: null,
      aiRequestsPerDay: 150,
      aiRequestsPerMonth: 2000,
      compareMaxIpos: 5,
      reportsPerMonth: 100,
    },
    highlights: [
      'Expanded AI research & report generation quotas',
      'Historical backtesting & advanced sector analytics',
      'Unlimited watchlist & advanced notification rules',
      'Priority support queue',
    ],
  },
];

const subscriptionsStore = new Map<string, UserSubscription>();
const transactionsStore: PaymentTransaction[] = [];
const webhookEventsStore: PaymentWebhookEvent[] = [];
const processedWebhookIds = new Set<string>();
const usageRecordsStore: UsageRecord[] = [];

export function getPlanByTier(tier: PlanTier): SubscriptionPlan {
  return SUBSCRIPTION_PLANS.find((p) => p.tier === tier) ?? SUBSCRIPTION_PLANS[0];
}

export function getUserSubscription(userId: string): UserSubscription {
  const existing = subscriptionsStore.get(userId);
  if (existing) return existing;
  const fresh: UserSubscription = {
    userId,
    tier: 'FREE',
    status: 'ACTIVE',
    billingCycle: null,
    currentPeriodStart: new Date().toISOString(),
    currentPeriodEnd: null,
    gracePeriodEnd: null,
    cancelAtPeriodEnd: false,
    provider: null,
    assignedBy: 'SYSTEM_DEFAULT',
    updatedAt: new Date().toISOString(),
  };
  subscriptionsStore.set(userId, fresh);
  return fresh;
}

export function getEffectiveTier(userId: string): PlanTier {
  const sub = getUserSubscription(userId);
  if (sub.status === 'ACTIVE' || sub.status === 'TRIALING' || sub.status === 'GRACE_PERIOD') {
    return sub.tier;
  }
  return 'FREE';
}

export function hasEntitlement(userId: string, feature: FeatureEntitlementKey): boolean {
  // Safety/core disclosure access is never paywalled
  if (feature === 'BASIC_IPO_ACCESS') return true;
  const tier = getEffectiveTier(userId);
  return getPlanByTier(tier).entitlements.includes(feature);
}

export function assignSubscription(
  userId: string,
  tier: PlanTier,
  status: SubscriptionStatus,
  assignedBy: UserSubscription['assignedBy'],
  provider: string | null = null
): UserSubscription {
  const now = new Date().toISOString();
  const next: UserSubscription = {
    ...getUserSubscription(userId),
    tier,
    status,
    assignedBy,
    provider,
    cancelAtPeriodEnd: status === 'CANCELLED',
    updatedAt: now,
  };
  subscriptionsStore.set(userId, next);
  return next;
}

export function cancelUserSubscription(userId: string): UserSubscription {
  const sub = getUserSubscription(userId);
  const updated: UserSubscription = {
    ...sub,
    status: 'CANCELLED',
    cancelAtPeriodEnd: true,
    updatedAt: new Date().toISOString(),
  };
  subscriptionsStore.set(userId, updated);
  return updated;
}

export function listUserTransactions(userId: string): PaymentTransaction[] {
  return transactionsStore.filter((t) => t.userId === userId);
}

export function listAllWebhookEvents(): PaymentWebhookEvent[] {
  return webhookEventsStore;
}

export function verifyWebhookSignature(rawPayload: string, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function processWebhookEvent(input: {
  provider: string;
  eventId: string;
  eventType: string;
  summary: string;
  signatureVerified: boolean;
}): { duplicate: boolean; event: PaymentWebhookEvent } {
  const key = `${input.provider}:${input.eventId}`;
  if (processedWebhookIds.has(key)) {
    const existing = webhookEventsStore.find((e) => e.provider === input.provider && e.eventId === input.eventId)!;
    return { duplicate: true, event: existing };
  }
  processedWebhookIds.add(key);
  const event: PaymentWebhookEvent = {
    id: `wh-${crypto.randomUUID().slice(0, 8)}`,
    provider: input.provider,
    eventId: input.eventId,
    eventType: input.eventType,
    signatureVerified: input.signatureVerified,
    processed: input.signatureVerified,
    receivedAt: new Date().toISOString(),
    summary: input.summary,
  };
  webhookEventsStore.unshift(event);
  return { duplicate: false, event };
}

export function recordUsageEvent(input: {
  userId: string;
  requestType: UsageRecord['requestType'];
  provider: string;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  estimatedCostUsd?: number | null;
  cached?: boolean;
  success: boolean;
}): UsageRecord {
  const rec: UsageRecord = {
    id: `use-${crypto.randomUUID().slice(0, 8)}`,
    userId: input.userId,
    tier: getEffectiveTier(input.userId),
    requestType: input.requestType,
    provider: input.provider,
    model: input.model ?? null,
    inputTokens: input.inputTokens ?? null,
    outputTokens: input.outputTokens ?? null,
    estimatedCostUsd: input.estimatedCostUsd ?? null,
    cached: Boolean(input.cached),
    success: input.success,
    createdAt: new Date().toISOString(),
  };
  usageRecordsStore.unshift(rec);
  return rec;
}

export function getUserUsageSummary(userId: string): UsageSummary {
  const tier = getEffectiveTier(userId);
  const plan = getPlanByTier(tier);
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayPrefix.slice(0, 7);

  const userRecs = usageRecordsStore.filter((r) => r.userId === userId);
  const dailyAiUsed = userRecs.filter(
    (r) => r.createdAt.startsWith(todayPrefix) && r.requestType !== 'RESEARCH_REPORT'
  ).length;
  const monthlyAiUsed = userRecs.filter(
    (r) => r.createdAt.startsWith(monthPrefix) && r.requestType !== 'RESEARCH_REPORT'
  ).length;
  const reportsThisMonth = userRecs.filter(
    (r) => r.createdAt.startsWith(monthPrefix) && r.requestType === 'RESEARCH_REPORT'
  ).length;

  const hasTokens = userRecs.some((r) => r.inputTokens !== null || r.outputTokens !== null);
  const inputSum = hasTokens ? userRecs.reduce((acc, r) => acc + (r.inputTokens ?? 0), 0) : null;
  const outputSum = hasTokens ? userRecs.reduce((acc, r) => acc + (r.outputTokens ?? 0), 0) : null;

  return {
    userId,
    tier,
    dailyAiUsed,
    dailyAiLimit: plan.limits.aiRequestsPerDay,
    monthlyAiUsed,
    monthlyAiLimit: plan.limits.aiRequestsPerMonth,
    reportsThisMonth,
    reportsLimit: plan.limits.reportsPerMonth,
    totalTrackedInputTokens: inputSum,
    totalTrackedOutputTokens: outputSum,
    costNote: hasTokens
      ? 'Token counts reflect provider-reported usage only.'
      : 'Token usage and cost are unavailable because no live LLM provider is configured.',
  };
}

export function listAllUsageRecords(): UsageRecord[] {
  return usageRecordsStore;
}

export function listAllSubscriptions(): UserSubscription[] {
  return Array.from(subscriptionsStore.values());
}
