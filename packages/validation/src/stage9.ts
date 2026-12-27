import { z } from 'zod';

export const articleCategorySchema = z.enum([
  'IPO_FUNDAMENTALS',
  'APPLICATION_PROCESS',
  'ISSUE_STRUCTURE',
  'VALUATION',
  'GMP_EXPLAINED',
  'SUBSCRIPTION',
  'ALLOTMENT',
  'DOCUMENTS',
  'RISKS',
  'FINANCIAL_ANALYSIS',
]);

export const articleStatusSchema = z.enum(['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED']);

export const createArticleSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers, and hyphens only'),
  title: z.string().trim().min(5).max(160),
  summary: z.string().trim().min(10).max(400),
  category: articleCategorySchema,
  bodySections: z
    .array(
      z.object({
        heading: z.string().trim().min(2).max(120),
        paragraphs: z.array(z.string().trim().min(5).max(2000)).min(1),
      })
    )
    .min(1),
  relatedConcepts: z.array(z.string().trim().max(60)).max(12).default([]),
  relatedIpoSlugs: z.array(z.string().trim().max(120)).max(10).default([]),
  sources: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(160),
        url: z.string().url().nullable().optional(),
        type: z.enum(['REGULATOR', 'EXCHANGE', 'FILING', 'INTERNAL_METHODOLOGY', 'EDUCATIONAL']),
      })
    )
    .default([]),
  authorName: z.string().trim().min(2).max(80).default('IPOVISTA Editorial Desk'),
});

export const updateArticleSchema = createArticleSchema.partial().omit({ slug: true }).extend({
  reviewNotes: z.string().trim().max(500).nullable().optional(),
});

export const reviewArticleSchema = z.object({
  action: z.enum(['SUBMIT_FOR_REVIEW', 'REQUEST_CHANGES', 'ARCHIVE']),
  note: z.string().trim().max(500).optional(),
});

export const onboardingUpdateSchema = z.object({
  completed: z.boolean().optional(),
  skipped: z.boolean().optional(),
  currentStep: z.number().int().min(1).max(6).optional(),
  researchInterests: z.array(z.string().trim().min(2).max(60)).max(12).optional(),
  preferredCategories: z.array(z.enum(['MAINBOARD', 'SME'])).max(2).optional(),
  notificationPreferences: z
    .object({
      ipoOpen: z.boolean(),
      ipoClose: z.boolean(),
      allotment: z.boolean(),
      listing: z.boolean(),
      researchReports: z.boolean(),
    })
    .partial()
    .optional(),
});

export const feedbackCategorySchema = z.enum([
  'GENERAL',
  'BUG_REPORT',
  'INCORRECT_IPO_DATA',
  'INCORRECT_GMP_DATA',
  'AI_RESEARCH_FEEDBACK',
  'FEATURE_REQUEST',
  'ACCOUNT_SUPPORT',
]);

export const feedbackStatusSchema = z.enum([
  'OPEN',
  'IN_REVIEW',
  'NEEDS_INFORMATION',
  'RESOLVED',
  'REJECTED',
]);

export const createFeedbackSchema = z.object({
  category: feedbackCategorySchema,
  description: z.string().trim().min(10).max(2000),
  relatedPath: z.string().trim().max(200).nullable().optional(),
  relatedIpoSlug: z.string().trim().max(120).nullable().optional(),
});

export const updateFeedbackAdminSchema = z.object({
  status: feedbackStatusSchema,
  adminNote: z.string().trim().max(500).nullable().optional(),
});

export const productEventNameSchema = z.enum([
  'homepage_viewed',
  'ipo_explorer_opened',
  'ipo_detail_viewed',
  'financial_section_viewed',
  'ai_research_started',
  'research_report_generated',
  'ipo_added_to_watchlist',
  'application_recorded',
  'notification_opened',
  'onboarding_completed',
  'onboarding_skipped',
  'article_viewed',
  'methodology_viewed',
  'feedback_submitted',
  'user_returned',
]);

export const trackProductEventSchema = z.object({
  eventName: productEventNameSchema,
  sessionId: z.string().trim().min(4).max(80).nullable().optional(),
  dedupeKey: z.string().trim().min(4).max(120).optional(),
  pagePath: z.string().trim().max(200).nullable().optional(),
  ipoSlug: z.string().trim().max(120).nullable().optional(),
  referrerSource: z.string().trim().max(120).nullable().optional(),
  metadata: z
    .record(z.string(), z.union([z.string().max(120), z.number().finite(), z.boolean()]))
    .optional(),
});
