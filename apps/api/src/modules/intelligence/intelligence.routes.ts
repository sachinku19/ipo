import { Router } from 'express';
import {
  compareIposRequestSchema,
  generateReportRequestSchema,
  personalizedActionSchema,
  sectorFilterQuerySchema,
} from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  compareIposAdvanced,
  generateStructuredReport,
  getHistoricalPerformanceBacktest,
  getIntelligenceOverview,
  getIpoIntelligence,
  getPersonalizedInsights,
  getReportById,
  getSectorAnalytics,
  listReports,
  setPersonalizedInsightStatus,
} from './intelligence.service.js';

export const intelligenceRouter = Router();

function resolveUserId(headerVal: unknown): string {
  const id = String(headerVal ?? '').trim();
  return id || 'local-dev-user';
}

intelligenceRouter.get('/overview', async (req, res, next) => {
  try {
    sendSuccess(res, await getIntelligenceOverview(), 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/insights', async (req, res, next) => {
  try {
    const ov = await getIntelligenceOverview();
    sendSuccess(res, ov.insights, 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/anomalies', async (req, res, next) => {
  try {
    const ov = await getIntelligenceOverview();
    sendSuccess(res, ov.anomalies, 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/ipo/:ipoId', async (req, res, next) => {
  try {
    const data = await getIpoIntelligence(String(req.params.ipoId));
    if (!data) {
      next(HttpErrors.notFound('IPO record not found for intelligence analysis.'));
      return;
    }
    sendSuccess(res, data, 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/sectors', async (req, res, next) => {
  try {
    const parsed = sectorFilterQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      next(HttpErrors.badRequest('Invalid sector filter query.', parsed.error.flatten()));
      return;
    }
    sendSuccess(res, await getSectorAnalytics(parsed.data), 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/historical-performance', async (req, res, next) => {
  try {
    sendSuccess(res, await getHistoricalPerformanceBacktest(), 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/personalized', async (req, res, next) => {
  try {
    const userId = resolveUserId(req.headers['x-user-id']);
    sendSuccess(res, await getPersonalizedInsights(userId), 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.patch('/personalized/:insightId', (req, res, next) => {
  const parsed = personalizedActionSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid status update.', parsed.error.flatten()));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  setPersonalizedInsightStatus(userId, String(req.params.insightId), parsed.data.status);
  sendSuccess(res, { id: req.params.insightId, status: parsed.data.status }, 200, { requestId: req.requestId });
});

intelligenceRouter.post('/compare', async (req, res, next) => {
  try {
    const parsed = compareIposRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(HttpErrors.badRequest('Invalid comparison request.', parsed.error.flatten()));
      return;
    }
    sendSuccess(res, await compareIposAdvanced(parsed.data.slugs), 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/reports', (req, res) => {
  sendSuccess(res, listReports(), 200, { requestId: req.requestId });
});

intelligenceRouter.post('/reports', async (req, res, next) => {
  try {
    const parsed = generateReportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(HttpErrors.badRequest('Invalid report request.', parsed.error.flatten()));
      return;
    }
    const userId = resolveUserId(req.headers['x-user-id']);
    const report = await generateStructuredReport(parsed.data.ipoSlugs, userId, parsed.data.title);
    if (!report) {
      next(HttpErrors.notFound('No matching IPO records found for report generation.'));
      return;
    }
    sendSuccess(res, report, 201, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.get('/reports/:reportId', (req, res, next) => {
  const report = getReportById(String(req.params.reportId));
  if (!report) {
    next(HttpErrors.notFound('Research report not found.'));
    return;
  }
  sendSuccess(res, report, 200, { requestId: req.requestId });
});
