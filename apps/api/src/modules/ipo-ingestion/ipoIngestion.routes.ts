import express, { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError, HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import {
  deleteIngestionDraft,
  extractStructuredIpoFromPdf,
  getIngestionDraftById,
  listIngestionDrafts,
  publishExtractedIpo,
} from './pdfIpoExtractor.js';

const extractBodySchema = z.object({
  filename: z.string().trim().min(1).max(160),
  contentBase64: z.string().min(20),
});

export const ipoIngestionRouter = Router();

// Strictly admin-only — regular investors can never upload research PDFs or publish IPOs.
ipoIngestionRouter.use(requireAdmin);

ipoIngestionRouter.post(
  '/extract',
  requirePermission('ipo.create'),
  express.json({ limit: '20mb' }),
  validateBody(extractBodySchema),
  asyncHandler(async (req, res) => {
    const { filename, contentBase64 } = req.body as z.infer<typeof extractBodySchema>;
    const buffer = Buffer.from(contentBase64, 'base64');
    if (buffer.length === 0) throw HttpErrors.badRequest('Uploaded PDF is empty.');
    if (buffer.length > env.MAX_PDF_UPLOAD_BYTES) {
      throw HttpErrors.badRequest(`PDF exceeds max allowed size (${Math.round(env.MAX_PDF_UPLOAD_BYTES / 1024 / 1024)} MB).`);
    }
    if (!buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw HttpErrors.badRequest('Uploaded file does not match a valid PDF header (%PDF-).');
    }

    let draft;
    try {
      draft = await extractStructuredIpoFromPdf({
        filename,
        contentBase64,
        actorId: req.admin!.id,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF extraction failed.';
      console.error('[pdf-ingest] extract failed:', msg);
      throw new AppError(502, 'PDF_EXTRACTION_FAILED', msg);
    }

    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'PDF_IPO_EXTRACTED',
      resourceType: 'PDF_INGESTION',
      resourceId: draft._id,
      newValue: {
        filename: draft.filename,
        pageCount: draft.pageCount,
        extractedFieldsCount: draft.extractedFieldsCount,
        totalTrackableFields: draft.totalTrackableFields,
        modelUsed: draft.modelUsed,
      },
      requestId: req.requestId ?? null,
    });

    sendSuccess(res, draft, 201, { requestId: req.requestId });
  })
);

ipoIngestionRouter.get(
  '/drafts',
  requirePermission('ipo.read'),
  asyncHandler(async (req, res) => {
    const drafts = await listIngestionDrafts();
    sendSuccess(res, drafts, 200, { requestId: req.requestId });
  })
);

ipoIngestionRouter.get(
  '/drafts/:id',
  requirePermission('ipo.read'),
  asyncHandler(async (req, res) => {
    const draft = await getIngestionDraftById(String(req.params.id));
    if (!draft) throw HttpErrors.notFound('Ingestion draft not found.');
    sendSuccess(res, draft, 200, { requestId: req.requestId });
  })
);

ipoIngestionRouter.post(
  '/drafts/:id/publish',
  requirePermission('ipo.publish'),
  express.json({ limit: '2mb' }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    let result;
    try {
      result = await publishExtractedIpo({
        draftId: id,
        rawPayload: req.body?.payload ?? req.body,
        actorId: req.admin!.id,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Publishing IPO failed.';
      console.error('[pdf-ingest] publish failed:', msg);
      throw new AppError(502, 'PDF_PUBLISH_FAILED', msg);
    }

    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'PDF_IPO_PUBLISHED',
      resourceType: 'IPO',
      resourceId: result.slug,
      newValue: {
        draftId: id,
        companyName: result.ipo.companyName,
        status: result.ipo.status,
        extractedFieldsCount: result.draft.extractedFieldsCount,
      },
      requestId: req.requestId ?? null,
    });

    sendSuccess(res, result, 200, { requestId: req.requestId });
  })
);

ipoIngestionRouter.delete(
  '/drafts/:id',
  requirePermission('ipo.archive'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const ok = await deleteIngestionDraft(id);
    if (!ok) throw HttpErrors.notFound('Ingestion draft not found.');
    recordAuditEvent({
      actorId: req.admin!.id,
      actorRole: req.admin!.role,
      action: 'PDF_INGESTION_DELETED',
      resourceType: 'PDF_INGESTION',
      resourceId: id,
      requestId: req.requestId ?? null,
    });
    sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
  })
);
