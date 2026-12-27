import { Router } from 'express';
import { createReportSchema } from '@ipovista/validation';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveOwnerId } from '../documents/document.repository.js';
import {
  deleteReport,
  generateAndSaveReport,
  getReport,
  listReports,
} from '../ai-research/ai-research.service.js';

export const reportRouter = Router();

reportRouter.post(
  '/',
  validateBody(createReportSchema),
  asyncHandler(async (req, res) => {
    const ownerId = resolveOwnerId(req.headers['x-user-id']);
    const report = await generateAndSaveReport(ownerId, req.body.ipoSlug, req.body.title);
    if (!report) throw HttpErrors.notFound(`IPO "${req.body.ipoSlug}" not found.`);
    sendSuccess(res, report, 201, { requestId: req.requestId });
  })
);

reportRouter.get('/', (req, res) => {
  const ownerId = resolveOwnerId(req.headers['x-user-id']);
  sendSuccess(res, listReports(ownerId), 200, { requestId: req.requestId });
});

reportRouter.get('/:id', (req, res) => {
  const ownerId = resolveOwnerId(req.headers['x-user-id']);
  const report = getReport(ownerId, String(req.params.id));
  if (!report) throw HttpErrors.notFound('Research report not found or access denied.');
  sendSuccess(res, report, 200, { requestId: req.requestId });
});

reportRouter.delete('/:id', (req, res) => {
  const ownerId = resolveOwnerId(req.headers['x-user-id']);
  if (!deleteReport(ownerId, String(req.params.id))) {
    throw HttpErrors.notFound('Research report not found or access denied.');
  }
  sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
});
