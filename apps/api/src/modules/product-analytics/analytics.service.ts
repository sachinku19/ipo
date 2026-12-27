import crypto from 'node:crypto';
import type {
  GrowthOverviewResponse,
  ProductEventName,
  ProductEventRecord,
} from '@ipovista/shared-types';
import { getContentCounts } from '../content/content.service.js';
import { getFeedbackCounts } from '../feedback/feedback.service.js';

const FORBIDDEN_METADATA_KEY_RE =
  /password|token|secret|authorization|cookie|pan\b|upi|otp|bank|email|phone|conversation|documentcontent|prompt/i;

const eventsStore: ProductEventRecord[] = [];
const dedupeKeys = new Set<string>();
const MAX_EVENTS = 10_000;

export function sanitizeEventMetadata(
  raw?: Record<string, string | number | boolean>
): { clean: Record<string, string | number | boolean>; strippedKeys: string[] } {
  const clean: Record<string, string | number | boolean> = {};
  const strippedKeys: string[] = [];
  if (!raw) return { clean, strippedKeys };

  for (const [k, v] of Object.entries(raw)) {
    if (FORBIDDEN_METADATA_KEY_RE.test(k)) {
      strippedKeys.push(k);
      continue;
    }
    clean[k] = v;
  }
  return { clean, strippedKeys };
}

export function recordProductEvent(input: {
  eventName: ProductEventName;
  userId: string | null;
  sessionId?: string | null;
  dedupeKey?: string;
  pagePath?: string | null;
  ipoSlug?: string | null;
  referrerSource?: string | null;
  metadata?: Record<string, string | number | boolean>;
}): { event?: ProductEventRecord; deduplicated: boolean; strippedKeys: string[] } {
  if (input.dedupeKey && dedupeKeys.has(input.dedupeKey)) {
    return { deduplicated: true, strippedKeys: [] };
  }
  if (input.dedupeKey) {
    dedupeKeys.add(input.dedupeKey);
  }

  const { clean, strippedKeys } = sanitizeEventMetadata(input.metadata);
  const event: ProductEventRecord = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    eventName: input.eventName,
    userId: input.userId,
    sessionId: input.sessionId ?? null,
    pagePath: input.pagePath ?? null,
    ipoSlug: input.ipoSlug ?? null,
    referrerSource: input.referrerSource ?? null,
    metadata: clean,
    createdAt: new Date().toISOString(),
  };

  eventsStore.unshift(event);
  if (eventsStore.length > MAX_EVENTS) {
    eventsStore.pop();
  }
  return { event, deduplicated: false, strippedKeys };
}

function filterByRange(fromIso?: string, toIso?: string): ProductEventRecord[] {
  const fromMs = fromIso ? Date.parse(fromIso) : 0;
  const toMs = toIso ? Date.parse(toIso) : Date.now() + 1000;
  return eventsStore.filter((e) => {
    const t = Date.parse(e.createdAt);
    return t >= fromMs && t <= toMs;
  });
}

function countEvent(list: ProductEventRecord[], name: ProductEventName): number {
  return list.filter((e) => e.eventName === name).length;
}

export function buildGrowthOverview(fromIso?: string, toIso?: string): GrowthOverviewResponse {
  const scoped = filterByRange(fromIso, toIso);
  const now = new Date().toISOString();
  const earliest = scoped.length ? scoped[scoped.length - 1].createdAt : now;

  const uniqueSessions = new Set(scoped.map((e) => e.sessionId).filter(Boolean)).size;
  const refMap = new Map<string, number>();
  for (const e of scoped) {
    if (e.referrerSource) {
      refMap.set(e.referrerSource, (refMap.get(e.referrerSource) ?? 0) + 1);
    }
  }
  const referralSources = Array.from(refMap.entries())
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    dateRange: {
      from: fromIso ?? earliest,
      to: toIso ?? now,
    },
    acquisition: {
      totalEvents: scoped.length,
      homepageViews: countEvent(scoped, 'homepage_viewed'),
      uniqueSessions,
      referralSources,
      organicSearchConnected: false,
    },
    activation: {
      onboardingCompleted: countEvent(scoped, 'onboarding_completed'),
      onboardingSkipped: countEvent(scoped, 'onboarding_skipped'),
      watchlistAdds: countEvent(scoped, 'ipo_added_to_watchlist'),
      aiResearchStarts: countEvent(scoped, 'ai_research_started'),
      registrationsTracked: 0,
    },
    engagement: {
      ipoExplorerOpens: countEvent(scoped, 'ipo_explorer_opened'),
      ipoDetailViews: countEvent(scoped, 'ipo_detail_viewed'),
      financialSectionViews: countEvent(scoped, 'financial_section_viewed'),
      articleViews: countEvent(scoped, 'article_viewed'),
      applicationsRecorded: countEvent(scoped, 'application_recorded'),
      notificationsOpened: countEvent(scoped, 'notification_opened'),
    },
    retention: {
      returningUserEvents: countEvent(scoped, 'user_returned'),
      feedbackSubmissions: countEvent(scoped, 'feedback_submitted'),
      cohortNote:
        'Cohort retention curves require persistent MongoDB event storage and authenticated user IDs across sessions.',
    },
    content: getContentCounts(),
    feedback: getFeedbackCounts(),
    dataSource: 'first-party-event-collector (in-memory dev store)',
    generatedAt: now,
    note: 'All counts reflect strictly observed first-party events collected since server start. Zero metrics are fabricated. Organic search and third-party analytics providers are not yet connected.',
  };
}
