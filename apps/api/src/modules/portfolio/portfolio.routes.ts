import crypto from 'node:crypto';
import { Router } from 'express';
import type { PortfolioEntryRecord } from '@ipovista/shared-types';
import { portfolioCreateSchema, portfolioUpdateSchema } from '@ipovista/validation';
import { getDatabaseStatus } from '../../database/connection.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveRequestUserId } from '../auth/resolveUser.js';
import { PortfolioModel } from '../investor/investor.models.js';
import { loadAllIpoRecords } from '../ipo/ipo.service.js';
import { getLiveStockQuote } from '../market/marketQuote.service.js';
import { computePortfolioMetrics, summarizePortfolio } from './portfolio.calculations.js';

const portfolioStore = new Map<string, PortfolioEntryRecord>();

function stripEntry(doc: any): PortfolioEntryRecord {
  return {
    id: doc.id ?? String(doc._id),
    userId: doc.userId,
    ipoSlug: doc.ipoSlug,
    companyName: doc.companyName,
    appliedQuantity: doc.appliedQuantity,
    allottedQuantity: doc.allottedQuantity,
    issuePrice: doc.issuePrice,
    investmentValue: doc.investmentValue,
    listingPrice: doc.listingPrice ?? null,
    currentPrice: doc.currentPrice ?? null,
    currentPriceSource: doc.currentPriceSource,
    currentPriceAt: doc.currentPriceAt ?? null,
    exitPrice: doc.exitPrice ?? null,
    exitDate: doc.exitDate ?? null,
    charges: doc.charges ?? 0,
    unrealizedPnl: doc.unrealizedPnl ?? null,
    realizedPnl: doc.realizedPnl ?? null,
    notes: doc.notes ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Enriches open holdings with delayed NSE/BSE quotes when no manual override is set,
 * reusing the 30s cached getLiveStockQuote() helper. Never fabricates prices.
 */
async function enrichWithLivePrices(entries: PortfolioEntryRecord[]): Promise<PortfolioEntryRecord[]> {
  if (entries.length === 0) return entries;
  const { records } = await loadAllIpoRecords();
  const bySlug = new Map(records.map((r) => [r.slug.toLowerCase(), r]));

  return Promise.all(
    entries.map(async (entry) => {
      if (entry.exitPrice !== null || entry.currentPriceSource === 'USER_MANUAL') {
        return entry;
      }
      const matched = bySlug.get(entry.ipoSlug.toLowerCase());
      const lookupSymbol = matched?.symbol ?? entry.companyName;
      const quote = await getLiveStockQuote({
        symbol: lookupSymbol,
        range: '1d',
        exchangeHint: matched?.exchange,
        fallbackName: entry.companyName,
      });
      if (!quote) return entry;

      const calc = computePortfolioMetrics({
        allottedQuantity: entry.allottedQuantity,
        issuePrice: entry.issuePrice,
        currentPrice: quote.price,
        exitPrice: entry.exitPrice,
        charges: entry.charges,
      });
      return {
        ...entry,
        currentPrice: quote.price,
        currentPriceSource: 'VERIFIED_MARKET' as const,
        currentPriceAt: quote.marketTime ?? quote.fetchedAt,
        investmentValue: calc.investmentValue,
        unrealizedPnl: calc.unrealizedPnl,
        realizedPnl: calc.realizedPnl,
      };
    })
  );
}

export const portfolioRouter = Router();

portfolioRouter.get(
  '/performance',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const raw = getDatabaseStatus().connected
      ? (await PortfolioModel.find({ userId }).lean()).map(stripEntry)
      : Array.from(portfolioStore.values()).filter((p) => p.userId === userId);
    const entries = await enrichWithLivePrices(raw);
    sendSuccess(res, summarizePortfolio(entries), 200, { requestId: req.requestId });
  })
);

portfolioRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const raw = getDatabaseStatus().connected
      ? (await PortfolioModel.find({ userId }).sort({ createdAt: -1 }).lean()).map(stripEntry)
      : Array.from(portfolioStore.values())
          .filter((p) => p.userId === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const entries = await enrichWithLivePrices(raw);
    sendSuccess(res, entries, 200, { requestId: req.requestId });
  })
);

portfolioRouter.post(
  '/',
  validateBody(portfolioCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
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

    if (getDatabaseStatus().connected) {
      await PortfolioModel.create({ _id: record.id, ...record });
    } else {
      portfolioStore.set(record.id, record);
    }

    const [enriched] = await enrichWithLivePrices([record]);
    sendSuccess(res, enriched ?? record, 201, { requestId: req.requestId });
  })
);

portfolioRouter.patch(
  '/:id',
  validateBody(portfolioUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);
    const now = new Date().toISOString();

    if (getDatabaseStatus().connected) {
      const existing = await PortfolioModel.findOne({ _id: id, userId }).lean();
      if (!existing) throw HttpErrors.notFound('Portfolio entry not found or access denied.');
      const next = stripEntry(existing);
      if (req.body.companyName !== undefined) next.companyName = req.body.companyName;
      if (req.body.appliedQuantity !== undefined) next.appliedQuantity = req.body.appliedQuantity;
      if (req.body.allottedQuantity !== undefined) next.allottedQuantity = req.body.allottedQuantity;
      if (req.body.issuePrice !== undefined) next.issuePrice = req.body.issuePrice;
      if (req.body.listingPrice !== undefined) next.listingPrice = req.body.listingPrice;
      if (req.body.currentPrice !== undefined) {
        next.currentPrice = req.body.currentPrice;
        next.currentPriceSource = req.body.currentPrice !== null ? 'USER_MANUAL' : 'UNAVAILABLE';
        next.currentPriceAt = req.body.currentPrice !== null ? now : null;
      }
      if (req.body.exitPrice !== undefined) next.exitPrice = req.body.exitPrice;
      if (req.body.exitDate !== undefined) next.exitDate = req.body.exitDate;
      if (req.body.charges !== undefined) next.charges = req.body.charges;
      if (req.body.notes !== undefined) next.notes = req.body.notes;

      const calc = computePortfolioMetrics({
        allottedQuantity: next.allottedQuantity,
        issuePrice: next.issuePrice,
        currentPrice: next.currentPrice,
        exitPrice: next.exitPrice,
        charges: next.charges,
      });
      next.investmentValue = calc.investmentValue;
      next.unrealizedPnl = calc.unrealizedPnl;
      next.realizedPnl = calc.realizedPnl;
      next.updatedAt = now;

      await PortfolioModel.findOneAndUpdate({ _id: id, userId }, { $set: next }, { new: true });
      const [enriched] = await enrichWithLivePrices([next]);
      sendSuccess(res, enriched ?? next, 200, { requestId: req.requestId });
      return;
    }

    const record = portfolioStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Portfolio entry not found or access denied.');
    }
    if (req.body.companyName !== undefined) record.companyName = req.body.companyName;
    if (req.body.appliedQuantity !== undefined) record.appliedQuantity = req.body.appliedQuantity;
    if (req.body.allottedQuantity !== undefined) record.allottedQuantity = req.body.allottedQuantity;
    if (req.body.issuePrice !== undefined) record.issuePrice = req.body.issuePrice;
    if (req.body.listingPrice !== undefined) record.listingPrice = req.body.listingPrice;
    if (req.body.currentPrice !== undefined) {
      record.currentPrice = req.body.currentPrice;
      record.currentPriceSource = req.body.currentPrice !== null ? 'USER_MANUAL' : 'UNAVAILABLE';
      record.currentPriceAt = req.body.currentPrice !== null ? now : null;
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
    record.updatedAt = now;

    const [enriched] = await enrichWithLivePrices([record]);
    sendSuccess(res, enriched ?? record, 200, { requestId: req.requestId });
  })
);

portfolioRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);
    if (getDatabaseStatus().connected) {
      const deleted = await PortfolioModel.findOneAndDelete({ _id: id, userId }).lean();
      if (!deleted) throw HttpErrors.notFound('Portfolio entry not found or access denied.');
      sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
      return;
    }
    const record = portfolioStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Portfolio entry not found or access denied.');
    }
    portfolioStore.delete(id);
    sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
  })
);
