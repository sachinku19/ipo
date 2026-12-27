import { z } from 'zod';

export const dataClassificationSchema = z.enum(['OFFICIAL', 'ESTIMATED', 'UNOFFICIAL_OBSERVATION']);
export const verificationStatusSchema = z.enum(['VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED']);
export const availabilityStatusSchema = z.enum(['AVAILABLE', 'UNAVAILABLE', 'RESTRICTED']);

export const ipoCategorySchema = z.enum(['MAINBOARD', 'SME']);
export const ipoExchangeSchema = z.enum(['NSE', 'BSE', 'NSE_BSE']);
export const ipoStatusSchema = z.enum([
  'ANNOUNCED',
  'UPCOMING',
  'OPEN',
  'CLOSED',
  'ALLOTTED',
  'LISTED',
  'WITHDRAWN',
]);

export const ipoSortBySchema = z.enum([
  'openDate',
  'closeDate',
  'listingDate',
  'issueSize',
  'companyName',
]);

export const ipoSortOrderSchema = z.enum(['asc', 'desc']);

const isoDateOptional = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use ISO date format YYYY-MM-DD')
  .optional();

export const ipoListQuerySchema = z
  .object({
    category: ipoCategorySchema.optional(),
    status: ipoStatusSchema.optional(),
    exchange: ipoExchangeSchema.optional(),
    search: z.string().trim().max(100).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    minIssueSize: z.coerce.number().min(0).optional(),
    maxIssueSize: z.coerce.number().min(0).optional(),
    listingDateFrom: isoDateOptional,
    listingDateTo: isoDateOptional,
    sortBy: ipoSortBySchema.default('openDate'),
    sortOrder: ipoSortOrderSchema.default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(
    (q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice,
    { message: 'minPrice must be less than or equal to maxPrice', path: ['minPrice'] }
  )
  .refine(
    (q) =>
      q.minIssueSize === undefined ||
      q.maxIssueSize === undefined ||
      q.minIssueSize <= q.maxIssueSize,
    { message: 'minIssueSize must be less than or equal to maxIssueSize', path: ['minIssueSize'] }
  )
  .refine(
    (q) => !q.listingDateFrom || !q.listingDateTo || q.listingDateFrom <= q.listingDateTo,
    { message: 'listingDateFrom must be on or before listingDateTo', path: ['listingDateFrom'] }
  );

export const ipoSlugParamSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug may contain lowercase letters, numbers, and hyphens only'),
});

export const ipoIdParamSchema = z.object({
  id: z.string().trim().min(1).max(120),
});

export const valuationQuerySchema = z.object({
  price: z.coerce.number().positive('Hypothetical price must be positive').optional(),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  category: z.string().trim().max(40).optional(),
});

export const dataSourceSchema = z.object({
  provider: z.string().trim().min(1).max(80),
  sourceName: z.string().trim().min(1).max(160),
  sourceType: z.enum([
    'exchange-official',
    'sebi-filing',
    'registrar',
    'authorized-api',
    'research-document',
    'unofficial-tracker',
    'none',
  ]),
  classification: dataClassificationSchema,
  verificationStatus: verificationStatusSchema,
  url: z.string().url().nullable(),
  sourceUrl: z.string().url().nullable(),
  retrievedAt: z.string().datetime(),
  fetchedAt: z.string().datetime(),
  reportingPeriod: z.string().trim().max(40).nullable(),
});

export const financialMetricsSchema = z.object({
  ipoId: z.string().min(1),
  revenue: z.number().nullable(),
  ebitda: z.number().nullable(),
  profitAfterTax: z.number().nullable(),
  eps: z.number().nullable(),
  peRatio: z.number().nullable(),
  debt: z.number().nullable(),
  financialYear: z.string().regex(/^FY\d{2,4}$/, 'Use format FY2025 or FY25'),
  currency: z.literal('INR').default('INR'),
  unit: z.enum(['INR_CRORE', 'INR_LAKH', 'INR']).default('INR_CRORE'),
  source: dataSourceSchema,
});

export type IpoListQuery = z.infer<typeof ipoListQuerySchema>;

export * from './stage4.js';
export * from './stage5.js';
export * from './stage6.js';
export * from './stage7.js';
export * from './stage9.js';
export * from './stage10.js';
export * from './stage12.js';
export * from './stage13.js';
