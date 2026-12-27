import { z } from 'zod';

export const gmpQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.enum(['MAINBOARD', 'SME']).optional(),
  sortBy: z.enum(['companyName', 'gmpValue', 'gmpPct', 'observedAt']).default('observedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const subscriptionQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.enum(['MAINBOARD', 'SME']).optional(),
  status: z.enum(['ANNOUNCED', 'UPCOMING', 'OPEN', 'CLOSED', 'ALLOTTED', 'LISTED', 'WITHDRAWN']).optional(),
  sortBy: z.enum(['companyName', 'total', 'qib', 'nii', 'retail', 'recordedAt']).default('total'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const listingScenarioRequestSchema = z.object({
  issuePrice: z.coerce.number().positive('Issue price must be greater than zero'),
  lotSize: z.coerce.number().int().positive('Lot size must be a positive integer'),
  lots: z.coerce.number().int().min(1).max(1000).default(1),
  scenarios: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        assumedReturnPct: z.coerce.number().min(-95).max(500),
      })
    )
    .min(1)
    .max(6)
    .default([
      { name: 'Bearish', assumedReturnPct: -10 },
      { name: 'Neutral', assumedReturnPct: 0 },
      { name: 'Bullish', assumedReturnPct: 25 },
    ]),
});
