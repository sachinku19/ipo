import { z } from 'zod';

export const compareIposRequestSchema = z.object({
  slugs: z
    .array(
      z
        .string()
        .trim()
        .min(2)
        .max(120)
        .regex(/^[a-z0-9-]+$/, 'Invalid IPO slug')
    )
    .min(2, 'Select at least 2 IPOs to compare')
    .max(5, 'You can compare up to 5 IPOs at a time'),
  metrics: z.array(z.string().trim().max(60)).optional(),
});

export const generateReportRequestSchema = z.object({
  ipoSlugs: z
    .array(
      z
        .string()
        .trim()
        .min(2)
        .max(120)
        .regex(/^[a-z0-9-]+$/, 'Invalid IPO slug')
    )
    .min(1, 'Select at least 1 IPO')
    .max(5, 'Reports support up to 5 IPOs'),
  title: z.string().trim().min(3).max(140).optional(),
});

export const sectorFilterQuerySchema = z.object({
  category: z.enum(['MAINBOARD', 'SME']).optional(),
  status: z
    .enum(['ANNOUNCED', 'UPCOMING', 'OPEN', 'CLOSED', 'ALLOTTED', 'LISTED', 'WITHDRAWN'])
    .optional(),
  sector: z.string().trim().max(80).optional(),
  includeFixtures: z.coerce.boolean().optional(),
});

export const personalizedActionSchema = z.object({
  status: z.enum(['READ', 'SAVED', 'DISMISSED']),
});
