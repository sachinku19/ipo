import crypto from 'node:crypto';
import { Router } from 'express';
import type { PortfolioEntryRecord } from '@ipovista/shared-types';
import { portfolioCreateSchema, portfolioUpdateSchema } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveOwnerId } from '../documents/document.repository.js';
import { computePortfolioMetrics, summarizePortfolio } from './portfolio.calculations.js';

const portfolioStore = new Map<string, PortfolioEntryRecord>();

export const portfolioRouter = Router();

portfolioRouter.get('/performance', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const entries = Array.from(portfolioStore.values()).filter((p) => p.userId === userId);
  sendSuccess(res, summarizePortfolio(entries), 200, { requestId: req.requestId });
});

portfolioRouter.get('/', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const entries = Array.from(portfolioStore.values())
    .filter((p) => p.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  sendSuccess(res, entries, 200, { requestId: req.requestId });
});

portfolioRouter.post('/', validateBody(portfolioCreateSchema), (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const body = req.body;
  const currentPrice = body.currentPrice ?? null;
  const exitPrice = body.exitPrice ?? null;
  const calc = computePortfolioMetrics({
    allottedQuantity: body.allottedQuantity,
    issuePrice: body.issuePrice,
    currentPrice,
    exitPrice,
    charges: body.charges ?? 0,
  });

  const now = new Date().toISOString();
  const record: PortfolioEntryRecord = {
    id: `pf-${crypto.randomUUID().slice(0, 10)}`,
    userId,
    ipoSlug: body.ipoSlug,
    companyName: body.companyName,
    appliedQuantity: body.appliedQuantity,
    allottedQuantity: body.allottedQuantity,
    issuePrice: body.issuePrice,
    investmentValue: calc.investmentValue,
    listingPrice: body.listingPrice ?? null,
    currentPrice,
    currentPriceSource: currentPrice !== null ? 'USER_MANUAL' : 'UNAVAILABLE',
    currentPriceAt: currentPrice !== null ? now : null,
    exitPrice,
    exitDate: body.exitDate ?? null,
    charges: body.charges ?? 0,
    unrealizedPnl: calc.unrealizedPnl,
    realizedPnl: calc.realizedPnl,
    notes: body.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };

  portfolioStore.set(record.id, record);
  sendSuccess(res, record, 201, { requestId: req.requestId });
});

portfolioRouter.patch('/:id', validateBody(portfolioUpdateSchema), (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const record = portfolioStore.get(String(req.params.id));
  if (!record || record.userId !== userId) {
    throw HttpErrors.notFound('Portfolio entry not found or access denied.');
  }
  if (req.body.allottedQuantity !== undefined) record.allottedQuantity = req.body.allottedQuantity;
  if (req.body.issuePrice !== undefined) record.issuePrice = req.body.issuePrice;
  if (req.body.listingPrice !== undefined) record.listingPrice = req.body.listingPrice;
  if (req.body.currentPrice !== undefined) {
    record.currentPrice = req.body.currentPrice;
    record.currentPriceSource = req.body.currentPrice !== null ? 'USER_MANUAL' : 'UNAVAILABLE';
    record.currentPriceAt = req.body.currentPrice !== null ? new Date().toISOString() : null;
  }
  if (req.body.exitPrice !== undefined) record.exitPrice = req.body.exitPrice;
  if (req.body.exitDate !== undefined) record.exitDate = req.body.exitDate;
  if (req.body.charges !== undefined) record.charges = req.body.charges;
  if (req.body.notes !== undefined) record.notes = req.body.notes;

  const calc = computePortfolioMetrics({
    allottedQuantity: record.allottedQuantity,
    issuePrice: record.issuePrice,
    currentPrice: record.currentPrice,
    exitPrice: record.exitPrice,
    charges: record.charges,
  });
  record.investmentValue = calc.investmentValue;
  record.unrealizedPnl = calc.unrealizedPnl;
  record.realizedPnl = calc.realizedPnl;
  record.updatedAt = new Date().toISOString();

  sendSuccess(res, record, 200, { requestId: req.requestId });
});

portfolioRouter.delete('/:id', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const id = String(req.params.id);
  const record = portfolioStore.get(id);
  if (!record || record.userId !== userId) {
    throw HttpErrors.notFound('Portfolio entry not found or access denied.');
  }
  portfolioStore.delete(id);
  sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
});
