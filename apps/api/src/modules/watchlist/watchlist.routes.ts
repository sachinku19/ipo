import crypto from 'node:crypto';
import { Router } from 'express';
import type { WatchlistItemRecord } from '@ipovista/shared-types';
import { watchlistCreateSchema, watchlistUpdateSchema } from '@ipovista/validation';
import { getDatabaseStatus } from '../../database/connection.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveRequestUserId } from '../auth/resolveUser.js';
import { WatchlistModel } from '../investor/investor.models.js';
import { getIpoBySlug } from '../ipo/ipo.service.js';
import { dispatchNotification } from '../notifications/notification.service.js';

const watchlistStore = new Map<string, WatchlistItemRecord>();

function stripDoc(doc: any): WatchlistItemRecord {
  return {
    id: doc.id ?? String(doc._id),
    userId: doc.userId,
    ipoSlug: doc.ipoSlug,
    companyName: doc.companyName,
    notes: doc.notes ?? null,
    targetPriceNote: doc.targetPriceNote ?? null,
    tag: doc.tag ?? null,
    addedAt: doc.addedAt,
    updatedAt: doc.updatedAt,
  };
}

export const watchlistRouter = Router();

watchlistRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    if (getDatabaseStatus().connected) {
      const docs = await WatchlistModel.find({ userId }).sort({ addedAt: -1 }).lean();
      sendSuccess(res, docs.map(stripDoc), 200, { requestId: req.requestId });
      return;
    }
    const items = Array.from(watchlistStore.values())
      .filter((w) => w.userId === userId)
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    sendSuccess(res, items, 200, { requestId: req.requestId });
  })
);

watchlistRouter.post(
  '/',
  validateBody(watchlistCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const { ipoSlug, companyName, notes, targetPriceNote, tag } = req.body;

    if (getDatabaseStatus().connected) {
      const existing = await WatchlistModel.findOne({ userId, ipoSlug }).lean();
      if (existing) {
        throw HttpErrors.badRequest('This IPO is already in your watchlist.');
      }
    } else {
      for (const existing of watchlistStore.values()) {
        if (existing.userId === userId && existing.ipoSlug === ipoSlug) {
          throw HttpErrors.badRequest('This IPO is already in your watchlist.');
        }
      }
    }

    const matched = await getIpoBySlug(ipoSlug);
    const now = new Date().toISOString();
    const record: WatchlistItemRecord = {
      id: `wl-${crypto.randomUUID().slice(0, 10)}`,
      userId,
      ipoSlug,
      companyName: companyName ?? matched?.companyName ?? ipoSlug,
      notes: notes ?? null,
      targetPriceNote: targetPriceNote ?? null,
      tag: tag ?? null,
      addedAt: now,
      updatedAt: now,
    };

    if (getDatabaseStatus().connected) {
      try {
        await WatchlistModel.create({ _id: record.id, ...record });
      } catch (err: any) {
        if (err?.code === 11000) {
          throw HttpErrors.badRequest('This IPO is already in your watchlist.');
        }
        throw err;
      }
    } else {
      watchlistStore.set(record.id, record);
    }

    dispatchNotification({
      userId,
      category: 'WATCHLIST_UPDATE',
      title: `${record.companyName} added to watchlist`,
      message: 'You will receive alerts based on your notification preferences.',
      ipoSlug: record.ipoSlug,
      priority: 'LOW',
      source: 'user-action',
      dedupeKey: `wl-add-${userId}-${record.ipoSlug}`,
    });

    sendSuccess(res, record, 201, { requestId: req.requestId });
  })
);

watchlistRouter.patch(
  '/:id',
  validateBody(watchlistUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);
    const now = new Date().toISOString();

    if (getDatabaseStatus().connected) {
      const update: Partial<WatchlistItemRecord> = { updatedAt: now };
      if (req.body.notes !== undefined) update.notes = req.body.notes;
      if (req.body.targetPriceNote !== undefined) update.targetPriceNote = req.body.targetPriceNote;
      if (req.body.tag !== undefined) update.tag = req.body.tag;
      const doc = await WatchlistModel.findOneAndUpdate(
        { _id: id, userId },
        { $set: update },
        { new: true }
      ).lean();
      if (!doc) throw HttpErrors.notFound('Watchlist item not found or access denied.');
      sendSuccess(res, stripDoc(doc), 200, { requestId: req.requestId });
      return;
    }

    const record = watchlistStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Watchlist item not found or access denied.');
    }
    if (req.body.notes !== undefined) record.notes = req.body.notes;
    if (req.body.targetPriceNote !== undefined) record.targetPriceNote = req.body.targetPriceNote;
    if (req.body.tag !== undefined) record.tag = req.body.tag;
    record.updatedAt = now;
    sendSuccess(res, record, 200, { requestId: req.requestId });
  })
);

watchlistRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);

    if (getDatabaseStatus().connected) {
      const deleted = await WatchlistModel.findOneAndDelete({ _id: id, userId }).lean();
      if (!deleted) throw HttpErrors.notFound('Watchlist item not found or access denied.');
      sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
      return;
    }

    const record = watchlistStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Watchlist item not found or access denied.');
    }
    watchlistStore.delete(id);
    sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
  })
);

export function countUserWatchlist(userId: string): number {
  let count = 0;
  for (const w of watchlistStore.values()) {
    if (w.userId === userId) count += 1;
  }
  return count;
}
