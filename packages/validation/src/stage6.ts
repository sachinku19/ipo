import { z } from 'zod';

export const watchlistCreateSchema = z.object({
  ipoSlug: z.string().trim().min(1).max(120),
  companyName: z.string().trim().min(1).max(160).optional(),
  notes: z.string().trim().max(400).optional().nullable(),
  targetPriceNote: z.coerce.number().positive().optional().nullable(),
  tag: z.string().trim().max(40).optional().nullable(),
});

export const watchlistUpdateSchema = z.object({
  notes: z.string().trim().max(400).optional().nullable(),
  targetPriceNote: z.coerce.number().positive().optional().nullable(),
  tag: z.string().trim().max(40).optional().nullable(),
});

export const applicationStatusEnum = z.enum([
  'DRAFT',
  'SUBMITTED',
  'MANDATE_PENDING',
  'MANDATE_APPROVED',
  'MANDATE_FAILED',
  'APPLICATION_CONFIRMED',
  'ALLOTMENT_PENDING',
  'ALLOTTED',
  'PARTIALLY_ALLOTTED',
  'NOT_ALLOTTED',
  'REFUND_PENDING',
  'REFUNDED',
  'LISTED',
  'CANCELLED',
]);

export const applicationCreateSchema = z.object({
  ipoSlug: z.string().trim().min(1).max(120),
  companyName: z.string().trim().min(1).max(160),
  applicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.enum(['RETAIL', 'SHNI', 'BHNI', 'EMPLOYEE', 'SHAREHOLDER']),
  lots: z.coerce.number().int().min(1).max(1000),
  lotSize: z.coerce.number().int().min(1).max(50000),
  appliedPrice: z.coerce.number().positive(),
  upiMandateStatus: z.enum(['PENDING', 'APPROVED', 'FAILED', 'NOT_APPLICABLE']).default('PENDING'),
  applicationRef: z.string().trim().max(60).optional().nullable(),
  registrarName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  initialStatus: z.enum(['DRAFT', 'SUBMITTED']).default('DRAFT'),
});

export const applicationUpdateSchema = z.object({
  upiMandateStatus: z.enum(['PENDING', 'APPROVED', 'FAILED', 'NOT_APPLICABLE']).optional(),
  applicationRef: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const applicationStatusUpdateSchema = z.object({
  newStatus: applicationStatusEnum,
  note: z.string().trim().max(300).optional().nullable(),
});

export const manualAllotmentSchema = z.object({
  ipoSlug: z.string().trim().min(1).max(120),
  companyName: z.string().trim().min(1).max(160),
  outcome: z.enum(['ALLOTTED', 'PARTIALLY_ALLOTTED', 'NOT_ALLOTTED', 'PENDING']),
  allottedQuantity: z.coerce.number().int().min(0).optional().nullable(),
  refundStatus: z.enum(['PENDING', 'REFUNDED', 'NOT_APPLICABLE']).default('NOT_APPLICABLE'),
  dematCreditStatus: z.enum(['PENDING', 'CREDITED', 'NOT_APPLICABLE']).default('NOT_APPLICABLE'),
  referenceNote: z.string().trim().max(300).optional().nullable(),
});

export const portfolioCreateSchema = z.object({
  ipoSlug: z.string().trim().min(1).max(120),
  companyName: z.string().trim().min(1).max(160),
  appliedQuantity: z.coerce.number().int().min(0),
  allottedQuantity: z.coerce.number().int().min(0),
  issuePrice: z.coerce.number().positive(),
  listingPrice: z.coerce.number().positive().optional().nullable(),
  currentPrice: z.coerce.number().positive().optional().nullable(),
  exitPrice: z.coerce.number().positive().optional().nullable(),
  exitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  charges: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const portfolioUpdateSchema = portfolioCreateSchema.partial();

export const notificationPrefsUpdateSchema = z.object({
  globalMute: z.boolean().optional(),
  ipoOpeningAlerts: z.boolean().optional(),
  ipoClosingReminders: z.boolean().optional(),
  allotmentReminders: z.boolean().optional(),
  listingReminders: z.boolean().optional(),
  subscriptionUpdates: z.boolean().optional(),
  gmpUpdates: z.boolean().optional(),
  watchlistNotifications: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
});

export const deviceRegisterSchema = z.object({
  platform: z.enum(['WEB', 'ANDROID']),
  deviceToken: z.string().trim().min(8).max(512),
});
