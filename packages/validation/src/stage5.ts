import { z } from 'zod';

export const researchDocTypeSchema = z.enum([
  'RHP',
  'DRHP',
  'PROSPECTUS',
  'ANNUAL_REPORT',
  'FINANCIAL_STATEMENTS',
  'RESEARCH_PDF',
]);

export const documentUploadSchema = z.object({
  filename: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().refine((m) => m === 'application/pdf', {
    message: 'Only application/pdf documents are accepted.',
  }),
  contentBase64: z.string().min(1, 'File content is required'),
  ipoSlug: z.string().trim().max(120).optional().nullable(),
  companyName: z.string().trim().max(160).optional().nullable(),
  documentType: researchDocTypeSchema.default('RESEARCH_PDF'),
  documentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  sourceUrl: z.string().url().optional().nullable(),
});

export const aiChatRequestSchema = z.object({
  question: z.string().trim().min(3, 'Enter a question of at least 3 characters').max(1000),
  ipoSlug: z.string().trim().max(120).optional().nullable(),
  conversationId: z.string().trim().max(120).optional().nullable(),
  documentIds: z.array(z.string().trim().min(1)).max(10).optional(),
});

export const createReportSchema = z.object({
  ipoSlug: z.string().trim().min(1).max(120),
  title: z.string().trim().max(160).optional(),
});

export const compareIposSchema = z.object({
  slugs: z.array(z.string().trim().min(1)).min(1).max(4),
});
