import crypto from 'node:crypto';
import { Router } from 'express';
import type { SupportTicket } from '@ipovista/shared-types';
import {
  addSupportMessageSchema,
  adminUpdateSupportTicketSchema,
  createSupportTicketSchema,
} from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { recordAuditEvent } from '../audit/audit.service.js';

const ticketsStore: SupportTicket[] = [];

export const supportRouter = Router();
export const adminSupportRouter = Router();

function resolveUserId(headerVal: unknown): string {
  return String(headerVal ?? '').trim() || 'local-dev-user';
}

supportRouter.post('/tickets', (req, res, next) => {
  const parsed = createSupportTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid support ticket payload.', parsed.error.flatten()));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  const ts = new Date().toISOString();
  const ticket: SupportTicket = {
    id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    category: parsed.data.category,
    priority: parsed.data.priority,
    status: 'OPEN',
    subject: parsed.data.subject,
    description: parsed.data.description,
    relatedIpoSlug: parsed.data.relatedIpoSlug ?? null,
    assignedAdminId: null,
    resolutionNote: null,
    messages: [],
    createdAt: ts,
    updatedAt: ts,
  };
  ticketsStore.unshift(ticket);
  sendSuccess(res, ticket, 201, { requestId: req.requestId });
});

supportRouter.get('/tickets', (req, res) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  sendSuccess(
    res,
    ticketsStore.filter((t) => t.userId === userId),
    200,
    { requestId: req.requestId }
  );
});

supportRouter.get('/tickets/:id', (req, res, next) => {
  const ticket = ticketsStore.find((t) => t.id === req.params.id);
  if (!ticket) {
    next(HttpErrors.notFound('Support ticket not found.'));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  if (ticket.userId !== userId) {
    next(HttpErrors.forbidden('You do not have access to this support ticket.'));
    return;
  }
  sendSuccess(res, ticket, 200, { requestId: req.requestId });
});

supportRouter.post('/tickets/:id/messages', (req, res, next) => {
  const ticket = ticketsStore.find((t) => t.id === req.params.id);
  if (!ticket) {
    next(HttpErrors.notFound('Support ticket not found.'));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  if (ticket.userId !== userId) {
    next(HttpErrors.forbidden('You do not have access to this support ticket.'));
    return;
  }
  const parsed = addSupportMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid message body.', parsed.error.flatten()));
    return;
  }
  const msg = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    ticketId: ticket.id,
    authorId: userId,
    authorRole: 'USER' as const,
    body: parsed.data.body,
    createdAt: new Date().toISOString(),
  };
  ticket.messages.push(msg);
  ticket.updatedAt = msg.createdAt;
  sendSuccess(res, msg, 201, { requestId: req.requestId });
});

adminSupportRouter.use(requireAdmin, requirePermission('users.read'));

adminSupportRouter.get('/tickets', (req, res) => {
  sendSuccess(res, ticketsStore, 200, { requestId: req.requestId });
});

adminSupportRouter.patch('/tickets/:id', (req, res, next) => {
  const ticket = ticketsStore.find((t) => t.id === req.params.id);
  if (!ticket) {
    next(HttpErrors.notFound('Support ticket not found.'));
    return;
  }
  const parsed = adminUpdateSupportTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid admin ticket update.', parsed.error.flatten()));
    return;
  }
  ticket.status = parsed.data.status;
  if (parsed.data.assignedAdminId !== undefined) ticket.assignedAdminId = parsed.data.assignedAdminId;
  if (parsed.data.resolutionNote !== undefined) ticket.resolutionNote = parsed.data.resolutionNote;
  ticket.updatedAt = new Date().toISOString();
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'support.ticket.update',
    resourceType: 'SupportTicket',
    resourceId: ticket.id,
    newValue: { status: ticket.status, assignedAdminId: ticket.assignedAdminId },
  });
  sendSuccess(res, ticket, 200, { requestId: req.requestId });
});
