import express, { Router } from 'express';
import { documentUploadSchema } from '@ipovista/validation';
import { env } from '../../config/env.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import {
  createUploadedDocument,
  deleteDocumentEntry,
  getAllDocumentsForOwner,
  getDocumentEntry,
  processDocumentAsync,
  resolveOwnerId,
  scanBufferHook,
} from './document.repository.js';

export const documentRouter = Router();

// Allow larger JSON body strictly for PDF uploads (keeps rest of API capped at 1mb).
// Admin-only: regular investors cannot upload or delete platform research PDFs.
documentRouter.post(
  '/upload',
  requireAdmin,
  requirePermission('documents.review'),
  express.json({ limit: '20mb' }),
  validateBody(documentUploadSchema),
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const { filename, mimeType, contentBase64, ipoSlug, companyName, documentType, documentDate, sourceUrl } = req.body;

    let buffer: Buffer;
    try {
      buffer = Buffer.from(contentBase64, 'base64');
    } catch {
      throw HttpErrors.badRequest('Invalid base64 file encoding.');
    }

    if (buffer.length === 0) throw HttpErrors.badRequest('Uploaded file is empty.');
    if (buffer.length > env.MAX_PDF_UPLOAD_BYTES) {
      throw HttpErrors.badRequest(`PDF exceeds maximum allowed size (${Math.round(env.MAX_PDF_UPLOAD_BYTES / 1024 / 1024)} MB).`);
    }
    if (!buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw HttpErrors.badRequest('File content does not match a valid PDF header (%PDF-).');
    }

    const scan = await scanBufferHook(buffer);
    if (!scan.clean) throw HttpErrors.badRequest(scan.reason ?? 'File failed security scan.');

    const doc = await createUploadedDocument({
      ownerId,
      filename,
      mimeType,
      buffer,
      ipoSlug: ipoSlug ?? null,
      companyName: companyName ?? null,
      documentType,
      documentDate: documentDate ?? null,
      sourceUrl: sourceUrl ?? null,
    });

    // Process asynchronously so upload endpoint never blocks on large PDFs
    void processDocumentAsync(doc.id, contentBase64);

    sendSuccess(res, doc, 202, {
      requestId: req.requestId,
      dataStatus: 'AVAILABLE',
      notice: 'Document accepted and queued for background extraction.',
    });
  })
);

documentRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const ipoSlug = req.query.ipoSlug ? String(req.query.ipoSlug) : undefined;
    const docs = getAllDocumentsForOwner(ownerId, ipoSlug);
    sendSuccess(res, docs, 200, {
      requestId: req.requestId,
      dataStatus: docs.length > 0 ? 'AVAILABLE' : 'UNAVAILABLE',
    });
  })
);

documentRouter.get(
  '/:documentId',
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const entry = getDocumentEntry(ownerId, String(req.params.documentId));
    if (!entry) throw HttpErrors.notFound('Document not found or access denied.');
    sendSuccess(res, entry.record, 200, { requestId: req.requestId, dataStatus: 'AVAILABLE' });
  })
);

documentRouter.get(
  '/:documentId/status',
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const entry = getDocumentEntry(ownerId, String(req.params.documentId));
    if (!entry) throw HttpErrors.notFound('Document not found or access denied.');
    sendSuccess(
      res,
      {
        id: entry.record.id,
        processingStatus: entry.record.processingStatus,
        pageCount: entry.record.pageCount,
        chunkCount: entry.record.chunkCount,
        injectionFlags: entry.record.injectionFlags,
        processingErrors: entry.record.processingErrors,
      },
      200,
      { requestId: req.requestId }
    );
  })
);

documentRouter.get(
  '/:documentId/pages/:page',
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const entry = getDocumentEntry(ownerId, String(req.params.documentId));
    if (!entry) throw HttpErrors.notFound('Document not found or access denied.');
    const pageNum = Number(req.params.page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      throw HttpErrors.badRequest('Page number must be a positive integer.');
    }
    const page = entry.pages.find((p) => p.pageNumber === pageNum);
    if (!page) throw HttpErrors.notFound(`Page ${pageNum} not found in this document.`);
    sendSuccess(res, page, 200, { requestId: req.requestId, dataStatus: 'AVAILABLE' });
  })
);

documentRouter.delete(
  '/:documentId',
  requireAdmin,
  requirePermission('documents.review'),
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const ok = await deleteDocumentEntry(ownerId, String(req.params.documentId));
    if (!ok) throw HttpErrors.notFound('Document not found or access denied.');
    sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
  })
);
