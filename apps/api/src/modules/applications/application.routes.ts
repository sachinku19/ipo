import crypto from 'node:crypto';
import { Router } from 'express';
import type { ApplicationEventRecord, ApplicationRecord } from '@ipovista/shared-types';
import {
  applicationCreateSchema,
  applicationStatusUpdateSchema,
  applicationUpdateSchema,
} from '@ipovista/validation';
import { getDatabaseStatus } from '../../database/connection.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveRequestUserId } from '../auth/resolveUser.js';
import { ApplicationEventModel, ApplicationModel } from '../investor/investor.models.js';
import { isValidTransition } from './application.transitions.js';

const appsStore = new Map<string, ApplicationRecord>();
const eventsStore = new Map<string, ApplicationEventRecord[]>();

function stripApp(doc: any): ApplicationRecord {
  return {
    id: doc.id ?? String(doc._id),
    userId: doc.userId,
    ipoSlug: doc.ipoSlug,
    companyName: doc.companyName,
    applicationDate: doc.applicationDate,
    category: doc.category,
    lots: doc.lots,
    lotSize: doc.lotSize,
    appliedQuantity: doc.appliedQuantity,
    appliedPrice: doc.appliedPrice,
    totalAmount: doc.totalAmount,
    upiMandateStatus: doc.upiMandateStatus,
    applicationRef: doc.applicationRef ?? null,
    registrarName: doc.registrarName ?? null,
    notes: doc.notes ?? null,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function stripEvent(doc: any): ApplicationEventRecord {
  return {
    id: doc.id ?? String(doc._id),
    applicationId: doc.applicationId,
    previousStatus: doc.previousStatus ?? null,
    newStatus: doc.newStatus,
    source: doc.source,
    actor: doc.actor,
    note: doc.note ?? null,
    timestamp: doc.timestamp,
  };
}

async function appendEvent(event: Omit<ApplicationEventRecord, 'id' | 'timestamp'>): Promise<ApplicationEventRecord> {
  const rec: ApplicationEventRecord = {
    ...event,
    id: `evt-${crypto.randomUUID().slice(0, 10)}`,
    timestamp: new Date().toISOString(),
  };
  if (getDatabaseStatus().connected) {
    await ApplicationEventModel.create({ _id: rec.id, ...rec });
    return rec;
  }
  const list = eventsStore.get(event.applicationId) ?? [];
  list.push(rec);
  eventsStore.set(event.applicationId, list);
  return rec;
}

export const applicationRouter = Router();

applicationRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    if (getDatabaseStatus().connected) {
      const docs = await ApplicationModel.find({ userId }).sort({ createdAt: -1 }).lean();
      sendSuccess(res, docs.map(stripApp), 200, { requestId: req.requestId });
      return;
    }
    const items = Array.from(appsStore.values())
      .filter((a) => a.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    sendSuccess(res, items, 200, { requestId: req.requestId });
  })
);

applicationRouter.post(
  '/',
  validateBody(applicationCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const body = req.body;
    const appliedQuantity = body.lots * body.lotSize;
    const totalAmount = Math.round(body.appliedPrice * appliedQuantity * 100) / 100;
    const now = new Date().toISOString();

    const record: ApplicationRecord = {
      id: `app-${crypto.randomUUID().slice(0, 10)}`,
      userId,
      ipoSlug: body.ipoSlug,
      companyName: body.companyName,
      applicationDate: body.applicationDate,
      category: body.category,
      lots: body.lots,
      lotSize: body.lotSize,
      appliedQuantity,
      appliedPrice: body.appliedPrice,
      totalAmount,
      upiMandateStatus: body.upiMandateStatus,
      applicationRef: body.applicationRef ?? null,
      registrarName: body.registrarName ?? null,
      notes: body.notes ?? null,
      status: body.initialStatus, // Never auto-marks confirmed
      createdAt: now,
      updatedAt: now,
    };

    if (getDatabaseStatus().connected) {
      await ApplicationModel.create({ _id: record.id, ...record });
    } else {
      appsStore.set(record.id, record);
    }

    await appendEvent({
      applicationId: record.id,
      previousStatus: null,
      newStatus: record.status,
      source: 'USER',
      actor: userId,
      note: 'Application record created manually.',
    });

    sendSuccess(res, record, 201, { requestId: req.requestId });
  })
);

applicationRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);
    if (getDatabaseStatus().connected) {
      const doc = await ApplicationModel.findOne({ _id: id, userId }).lean();
      if (!doc) throw HttpErrors.notFound('Application not found or access denied.');
      sendSuccess(res, stripApp(doc), 200, { requestId: req.requestId });
      return;
    }
    const record = appsStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Application not found or access denied.');
    }
    sendSuccess(res, record, 200, { requestId: req.requestId });
  })
);

applicationRouter.patch(
  '/:id',
  validateBody(applicationUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);
    const now = new Date().toISOString();

    if (getDatabaseStatus().connected) {
      const update: Partial<ApplicationRecord> = { updatedAt: now };
      if (req.body.upiMandateStatus !== undefined) update.upiMandateStatus = req.body.upiMandateStatus;
      if (req.body.applicationRef !== undefined) update.applicationRef = req.body.applicationRef;
      if (req.body.notes !== undefined) update.notes = req.body.notes;
      const doc = await ApplicationModel.findOneAndUpdate(
        { _id: id, userId },
        { $set: update },
        { new: true }
      ).lean();
      if (!doc) throw HttpErrors.notFound('Application not found or access denied.');
      sendSuccess(res, stripApp(doc), 200, { requestId: req.requestId });
      return;
    }

    const record = appsStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Application not found or access denied.');
    }
    if (req.body.upiMandateStatus !== undefined) record.upiMandateStatus = req.body.upiMandateStatus;
    if (req.body.applicationRef !== undefined) record.applicationRef = req.body.applicationRef;
    if (req.body.notes !== undefined) record.notes = req.body.notes;
    record.updatedAt = now;
    sendSuccess(res, record, 200, { requestId: req.requestId });
  })
);

applicationRouter.post(
  '/:id/status',
  validateBody(applicationStatusUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);
    const { newStatus, note } = req.body;
    const now = new Date().toISOString();

    if (getDatabaseStatus().connected) {
      const existing = await ApplicationModel.findOne({ _id: id, userId }).lean();
      if (!existing) throw HttpErrors.notFound('Application not found or access denied.');
      if (!isValidTransition(existing.status, newStatus)) {
        throw HttpErrors.badRequest(`Invalid status transition from ${existing.status} to ${newStatus}.`);
      }
      const prev = existing.status;
      const doc = await ApplicationModel.findOneAndUpdate(
        { _id: id, userId },
        { $set: { status: newStatus, updatedAt: now } },
        { new: true }
      ).lean();
      const event = await appendEvent({
        applicationId: id,
        previousStatus: prev,
        newStatus,
        source: 'USER',
        actor: userId,
        note: note ?? null,
      });
      sendSuccess(res, { application: stripApp(doc), event }, 200, { requestId: req.requestId });
      return;
    }

    const record = appsStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Application not found or access denied.');
    }
    if (!isValidTransition(record.status, newStatus)) {
      throw HttpErrors.badRequest(`Invalid status transition from ${record.status} to ${newStatus}.`);
    }
    const prev = record.status;
    record.status = newStatus;
    record.updatedAt = now;
    const event = await appendEvent({
      applicationId: record.id,
      previousStatus: prev,
      newStatus,
      source: 'USER',
      actor: userId,
      note: note ?? null,
    });
    sendSuccess(res, { application: record, event }, 200, { requestId: req.requestId });
  })
);

applicationRouter.get(
  '/:id/events',
  asyncHandler(async (req, res) => {
    const userId = resolveRequestUserId(req);
    const id = String(req.params.id);
    if (getDatabaseStatus().connected) {
      const existing = await ApplicationModel.findOne({ _id: id, userId }).lean();
      if (!existing) throw HttpErrors.notFound('Application not found or access denied.');
      const evts = await ApplicationEventModel.find({ applicationId: id }).sort({ timestamp: 1 }).lean();
      sendSuccess(res, evts.map(stripEvent), 200, { requestId: req.requestId });
      return;
    }
    const record = appsStore.get(id);
    if (!record || record.userId !== userId) {
      throw HttpErrors.notFound('Application not found or access denied.');
    }
    sendSuccess(res, eventsStore.get(record.id) ?? [], 200, { requestId: req.requestId });
  })
);

export function summarizeUserApplications(userId: string) {
  const list = Array.from(appsStore.values()).filter((a) => a.userId === userId);
  return {
    activeCount: list.filter((a) => !['CANCELLED', 'LISTED', 'REFUNDED'].includes(a.status)).length,
    allottedCount: list.filter((a) => a.status === 'ALLOTTED' || a.status === 'PARTIALLY_ALLOTTED').length,
    notAllottedCount: list.filter((a) => a.status === 'NOT_ALLOTTED').length,
    totalAmount: Math.round(list.reduce((sum, a) => sum + a.totalAmount, 0) * 100) / 100,
  };
}
