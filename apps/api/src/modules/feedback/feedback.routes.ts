import { Router } from 'express';
import {
  createFeedbackSchema,
  feedbackCategorySchema,
  feedbackStatusSchema,
  updateFeedbackAdminSchema,
} from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import {
  createFeedbackTicket,
  getFeedbackTicketById,
  listAllFeedbackTickets,
  updateFeedbackTicket,
} from './feedback.service.js';

export const feedbackRouter = Router();
export const adminFeedbackRouter = Router();

function resolveOptionalUserId(headerVal: unknown): string | null {
  const v = String(headerVal ?? '').trim();
  return v || null;
}

feedbackRouter.post('/', (req, res, next) => {
  const parsed = createFeedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid feedback payload.', parsed.error.flatten()));
    return;
  }
  const userId = resolveOptionalUserId(req.headers['x-user-id']);
  const ticket = createFeedbackTicket({
    userId,
    category: parsed.data.category,
    description: parsed.data.description,
    relatedPath: parsed.data.relatedPath ?? null,
    relatedIpoSlug: parsed.data.relatedIpoSlug ?? null,
  });
  sendSuccess(res, ticket, 201, { requestId: req.requestId });
});

feedbackRouter.get('/:id', (req, res, next) => {
  const ticket = getFeedbackTicketById(String(req.params.id));
  if (!ticket) {
    next(HttpErrors.notFound('Feedback ticket not found.'));
    return;
  }
  const requester = resolveOptionalUserId(req.headers['x-user-id']);
  // Strict user isolation: ticket owner only
  if (!ticket.userId || !requester || ticket.userId !== requester) {
    next(HttpErrors.forbidden('You do not have permission to view this feedback ticket.'));
    return;
  }
  sendSuccess(res, ticket, 200, { requestId: req.requestId });
});

adminFeedbackRouter.use(requireAdmin);

adminFeedbackRouter.get('/', requirePermission('users.read'), (req, res) => {
  const st = req.query.status ? feedbackStatusSchema.safeParse(req.query.status) : null;
  const cat = req.query.category ? feedbackCategorySchema.safeParse(req.query.category) : null;
  const items = listAllFeedbackTickets(
    st?.success ? st.data : undefined,
    cat?.success ? cat.data : undefined
  );
  sendSuccess(res, items, 200, { requestId: req.requestId });
});

adminFeedbackRouter.patch('/:id', requirePermission('users.read'), (req, res, next) => {
  const parsed = updateFeedbackAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid feedback update payload.', parsed.error.flatten()));
    return;
  }
  const updated = updateFeedbackTicket(String(req.params.id), parsed.data);
  if (!updated) {
    next(HttpErrors.notFound('Feedback ticket not found.'));
    return;
  }
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'feedback.status.update',
    resourceType: 'FeedbackTicket',
    resourceId: updated.id,
    newValue: { status: updated.status },
  });
  sendSuccess(res, updated, 200, { requestId: req.requestId });
});
