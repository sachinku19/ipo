import crypto from 'node:crypto';
import { Router } from 'express';
import type { WatchlistItemRecord } from '@ipovista/shared-types';
import { watchlistCreateSchema, watchlistUpdateSchema } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveOwnerId } from '../documents/document.repository.js';
import { getIpoBySlug } from '../ipo/ipo.service.js';
import { dispatchNotification } from '../notifications/notification.service.js';

const watchlistStore = new Map<string, WatchlistItemRecord>();

export const watchlistRouter = Router();

watchlistRouter.get('/', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const items = Array.from(watchlistStore.values())
    .filter((w) => w.userId === userId)
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  sendSuccess(res, items, 200, { requestId: req.requestId });
});

watchlistRouter.post('/', validateBody(watchlistCreateSchema), async (req, res, next) => {
  try {
    const userId = resolveOwnerId(req.headers['x-user-id']);
    const { ipoSlug, companyName, notes, targetPriceNote, tag } = req.body;

    // Duplicate prevention per (userId, ipoSlug)
    for (const existing of watchlistStore.values()) {
      if (existing.userId === userId && existing.ipoSlug === ipoSlug) {
        throw HttpErrors.badRequest('This IPO is already in your watchlist.');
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
    watchlistStore.set(record.id, record);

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
  } catch (err) {
    next(err);
  }
});

watchlistRouter.patch('/:id', validateBody(watchlistUpdateSchema), (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const record = watchlistStore.get(String(req.params.id));
  if (!record || record.userId !== userId) {
    throw HttpErrors.notFound('Watchlist item not found or access denied.');
  }
  if (req.body.notes !== undefined) record.notes = req.body.notes;
  if (req.body.targetPriceNote !== undefined) record.targetPriceNote = req.body.targetPriceNote;
  if (req.body.tag !== undefined) record.tag = req.body.tag;
  record.updatedAt = new Date().toISOString();
  sendSuccess(res, record, 200, { requestId: req.requestId });
});

watchlistRouter.delete('/:id', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const id = String(req.params.id);
  const record = watchlistStore.get(id);
  if (!record || record.userId !== userId) {
    throw HttpErrors.notFound('Watchlist item not found or access denied.');
  }
  watchlistStore.delete(id);
  sendSuccess(res, { deleted: true }, 200, { requestId: req.requestId });
});

export function countUserWatchlist(userId: string): number {
  let count = 0;
  for (const w of watchlistStore.values()) {
    if (w.userId === userId) count += 1;
  }
  return count;
}
