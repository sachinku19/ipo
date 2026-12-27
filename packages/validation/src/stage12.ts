import { z } from 'zod';

export const planTierSchema = z.enum(['FREE', 'PRO', 'PREMIUM']);
export const billingCycleSchema = z.enum(['MONTHLY', 'ANNUAL']);

export const checkoutRequestSchema = z.object({
  tier: z.enum(['PRO', 'PREMIUM']),
  billingCycle: billingCycleSchema,
});

export const adminAssignPlanSchema = z.object({
  userId: z.string().trim().min(2).max(120),
  tier: planTierSchema,
  status: z.enum(['ACTIVE', 'TRIALING', 'PAST_DUE', 'GRACE_PERIOD', 'CANCELLED', 'EXPIRED']).default('ACTIVE'),
  reason: z.string().trim().min(3).max(240).optional(),
});

export const createSupportTicketSchema = z.object({
  category: z.enum([
    'ACCOUNT',
    'SUBSCRIPTION',
    'PAYMENTS',
    'IPO_DATA_ACCURACY',
    'GMP_SOURCE_ISSUE',
    'AI_RESEARCH',
    'TECHNICAL_ISSUE',
    'GENERAL_FEEDBACK',
  ]),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']).default('NORMAL'),
  subject: z.string().trim().min(4).max(140),
  description: z.string().trim().min(10).max(2500),
  relatedIpoSlug: z.string().trim().max(120).nullable().optional(),
});

export const addSupportMessageSchema = z.object({
  body: z.string().trim().min(2).max(2000),
});

export const adminUpdateSupportTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED']),
  assignedAdminId: z.string().trim().max(80).nullable().optional(),
  resolutionNote: z.string().trim().max(500).nullable().optional(),
});

export const validateReferralSchema = z.object({
  code: z.string().trim().min(4).max(32),
});
