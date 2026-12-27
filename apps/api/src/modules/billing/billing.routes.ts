import { Router, type NextFunction, type Request, type Response } from 'express';
import type { FeatureEntitlementKey } from '@ipovista/shared-types';
import { adminAssignPlanSchema, checkoutRequestSchema } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { requireAdmin, requirePermission } from '../rbac/authorization.middleware.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import {
  SUBSCRIPTION_PLANS,
  assignSubscription,
  cancelUserSubscription,
  getUserSubscription,
  getUserUsageSummary,
  hasEntitlement,
  listAllSubscriptions,
  listAllUsageRecords,
  listAllWebhookEvents,
  listUserTransactions,
  processWebhookEvent,
  verifyWebhookSignature,
} from './billing.service.js';

export const plansRouter = Router();
export const billingRouter = Router();
export const usageRouter = Router();
export const adminBillingRouter = Router();

function resolveUserId(headerVal: unknown): string {
  return String(headerVal ?? '').trim() || 'local-dev-user';
}

export function requireEntitlement(feature: FeatureEntitlementKey) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const userId = resolveUserId(req.headers['x-user-id']);
    if (!hasEntitlement(userId, feature)) {
      next(HttpErrors.forbidden(`Feature "${feature}" requires an upgraded subscription tier.`));
      return;
    }
    next();
  };
}

// Public configurable plans
plansRouter.get('/', (req, res) => {
  sendSuccess(res, SUBSCRIPTION_PLANS, 200, {
    requestId: req.requestId,
    notice: 'Draft configurable pricing shown for evaluation. Final pricing requires market, tax, and legal review.',
  });
});

// User billing endpoints
billingRouter.get('/subscription', (req, res) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  sendSuccess(res, getUserSubscription(userId), 200, { requestId: req.requestId });
});

billingRouter.get('/history', (req, res) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  sendSuccess(res, listUserTransactions(userId), 200, { requestId: req.requestId });
});

billingRouter.post('/checkout', (req, res, next) => {
  const parsed = checkoutRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid checkout request.', parsed.error.flatten()));
    return;
  }
  const gatewayConfigured = Boolean(process.env.PAYMENT_GATEWAY_KEY && process.env.PAYMENT_WEBHOOK_SECRET);
  if (!gatewayConfigured) {
    next(
      HttpErrors.unavailable(
        'No live payment gateway is configured in this environment. Checkout is disabled to prevent simulated payments.'
      )
    );
    return;
  }
  next(HttpErrors.unavailable('Payment gateway checkout adapter must be verified in sandbox before enabling live charges.'));
});

billingRouter.post('/cancel', (req, res) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  sendSuccess(res, cancelUserSubscription(userId), 200, { requestId: req.requestId });
});

// Server-side verified & idempotent payment webhook handler
billingRouter.post('/webhooks/:provider', (req, res, next) => {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? '';
  if (!secret) {
    next(HttpErrors.unavailable('Payment webhook secret is not configured.'));
    return;
  }
  const rawBody = JSON.stringify(req.body ?? {});
  const sig = typeof req.headers['x-webhook-signature'] === 'string' ? req.headers['x-webhook-signature'] : undefined;
  const verified = verifyWebhookSignature(rawBody, sig, secret);
  if (!verified) {
    next(HttpErrors.unauthorized('Invalid webhook signature.'));
    return;
  }
  const eventId = String(req.body?.eventId ?? '').trim();
  const eventType = String(req.body?.eventType ?? 'unknown').trim();
  if (!eventId) {
    next(HttpErrors.badRequest('Webhook eventId is required for idempotency.'));
    return;
  }
  const { duplicate, event } = processWebhookEvent({
    provider: String(req.params.provider),
    eventId,
    eventType,
    summary: `Verified webhook ${eventType}`,
    signatureVerified: true,
  });
  sendSuccess(res, { duplicate, event }, duplicate ? 200 : 202, { requestId: req.requestId });
});

// User usage & limits
usageRouter.get('/', (req, res) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  sendSuccess(res, getUserUsageSummary(userId), 200, { requestId: req.requestId });
});

usageRouter.get('/limits', (req, res) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  const summary = getUserUsageSummary(userId);
  sendSuccess(
    res,
    {
      tier: summary.tier,
      dailyAiLimit: summary.dailyAiLimit,
      monthlyAiLimit: summary.monthlyAiLimit,
      reportsLimit: summary.reportsLimit,
    },
    200,
    { requestId: req.requestId }
  );
});

// Admin billing & AI cost operations
adminBillingRouter.use(requireAdmin);

adminBillingRouter.get('/overview', requirePermission('settings.manage'), (req, res) => {
  sendSuccess(
    res,
    {
      subscriptions: listAllSubscriptions(),
      webhookEvents: listAllWebhookEvents(),
      usageRecordsCount: listAllUsageRecords().length,
      gatewayConfigured: Boolean(process.env.PAYMENT_GATEWAY_KEY && process.env.PAYMENT_WEBHOOK_SECRET),
    },
    200,
    { requestId: req.requestId }
  );
});

adminBillingRouter.post('/assign-plan', requirePermission('settings.manage'), (req, res, next) => {
  const parsed = adminAssignPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid plan assignment payload.', parsed.error.flatten()));
    return;
  }
  const prev = getUserSubscription(parsed.data.userId);
  const updated = assignSubscription(parsed.data.userId, parsed.data.tier, parsed.data.status, 'ADMIN');
  recordAuditEvent({
    actorId: req.admin!.id,
    actorRole: req.admin!.role,
    action: 'billing.plan.assign',
    resourceType: 'UserSubscription',
    resourceId: parsed.data.userId,
    previousValue: { tier: prev.tier, status: prev.status },
    newValue: { tier: updated.tier, status: updated.status },
    reason: parsed.data.reason ?? null,
  });
  sendSuccess(res, updated, 200, { requestId: req.requestId });
});

// Entitlement test helper endpoint (used to verify server-side enforcement)
billingRouter.get('/entitlement-check/:feature', (req, res, next) => {
  const feature = String(req.params.feature) as FeatureEntitlementKey;
  const userId = resolveUserId(req.headers['x-user-id']);
  if (!hasEntitlement(userId, feature)) {
    next(HttpErrors.forbidden(`Feature "${feature}" requires an upgraded subscription tier.`));
    return;
  }
  sendSuccess(res, { feature, allowed: true }, 200, { requestId: req.requestId });
});
