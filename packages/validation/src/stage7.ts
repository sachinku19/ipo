import { z } from 'zod';

export const adminIpoCreateSchema = z.object({
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/),
  companyName: z.string().trim().min(2).max(160),
  category: z.enum(['MAINBOARD', 'SME']),
  exchange: z.enum(['NSE', 'BSE', 'NSE_BSE']),
  priceLow: z.coerce.number().positive().nullable().optional(),
  priceHigh: z.coerce.number().positive().nullable().optional(),
  lotSize: z.coerce.number().int().positive().nullable().optional(),
  issueSizeCr: z.coerce.number().positive().nullable().optional(),
  freshIssueCr: z.coerce.number().min(0).nullable().optional(),
  ofsCr: z.coerce.number().min(0).nullable().optional(),
  openDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  closeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  listingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const adminIpoUpdateSchema = adminIpoCreateSchema.partial().extend({
  expectedVersion: z.coerce.number().int().positive().optional(),
  note: z.string().trim().max(300).optional(),
});

export const dataReviewDecisionSchema = z.object({
  note: z.string().trim().max(400).optional().nullable(),
});

export const userStatusActionSchema = z.object({
  reason: z.string().trim().min(3).max(300),
});
