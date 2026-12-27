import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createApp } from '../src/app.js';

let server: Server;
let baseUrl = '';
const TEST_WEBHOOK_SECRET = 'stage12-test-webhook-secret';

before(async () => {
  process.env.PAYMENT_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  delete process.env.PAYMENT_WEBHOOK_SECRET;
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
});

describe('IPOVISTA Stage 12 Billing, Entitlements, Usage, Support & Referrals', () => {
  it('exposes 3 configurable plans and blocks unconfigured checkout honestly (no fake payments)', async () => {
    const plans = await fetch(`${baseUrl}/api/v1/plans`).then((r) => r.json());
    assert.equal(plans.success, true);
    assert.equal(plans.data.length, 3);

    const checkout = await fetch(`${baseUrl}/api/v1/billing/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'bill-user-1' },
      body: JSON.stringify({ tier: 'PRO', billingCycle: 'MONTHLY' }),
    });
    assert.equal(checkout.status, 503);
  });

  it('enforces backend feature entitlements across FREE -> PRO admin assignment -> CANCELLED', async () => {
    const freeBasic = await fetch(`${baseUrl}/api/v1/billing/entitlement-check/BASIC_IPO_ACCESS`, {
      headers: { 'x-user-id': 'ent-user-1' },
    });
    assert.equal(freeBasic.status, 200);

    const freePremium = await fetch(`${baseUrl}/api/v1/billing/entitlement-check/HISTORICAL_ANALYTICS`, {
      headers: { 'x-user-id': 'ent-user-1' },
    });
    assert.equal(freePremium.status, 403);

    // Non-admin / editor cannot assign plan
    const denied = await fetch(`${baseUrl}/api/v1/admin/billing/assign-plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-id': 'admin-editor' },
      body: JSON.stringify({ userId: 'ent-user-1', tier: 'PREMIUM' }),
    });
    assert.equal(denied.status, 403);

    // Super admin assigns PREMIUM -> entitlement passes
    const assigned = await fetch(`${baseUrl}/api/v1/admin/billing/assign-plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-id': 'admin-super' },
      body: JSON.stringify({ userId: 'ent-user-1', tier: 'PREMIUM', status: 'ACTIVE' }),
    });
    assert.equal(assigned.status, 200);

    const nowAllowed = await fetch(`${baseUrl}/api/v1/billing/entitlement-check/HISTORICAL_ANALYTICS`, {
      headers: { 'x-user-id': 'ent-user-1' },
    });
    assert.equal(nowAllowed.status, 200);

    // Cancel -> falls back to FREE immediately
    await fetch(`${baseUrl}/api/v1/billing/cancel`, {
      method: 'POST',
      headers: { 'x-user-id': 'ent-user-1' },
    });
    const afterCancel = await fetch(`${baseUrl}/api/v1/billing/entitlement-check/HISTORICAL_ANALYTICS`, {
      headers: { 'x-user-id': 'ent-user-1' },
    });
    assert.equal(afterCancel.status, 403);
  });

  it('validates webhook HMAC signatures and enforces idempotency', async () => {
    const body = { eventId: 'evt-1001', eventType: 'subscription.charged' };
    const raw = JSON.stringify(body);

    const badSig = await fetch(`${baseUrl}/api/v1/billing/webhooks/test-gw`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-webhook-signature': 'bad' },
      body: raw,
    });
    assert.equal(badSig.status, 401);

    const validSig = crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(raw).digest('hex');
    const first = await fetch(`${baseUrl}/api/v1/billing/webhooks/test-gw`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-webhook-signature': validSig },
      body: raw,
    }).then((r) => r.json());
    assert.equal(first.data.duplicate, false);

    const second = await fetch(`${baseUrl}/api/v1/billing/webhooks/test-gw`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-webhook-signature': validSig },
      body: raw,
    }).then((r) => r.json());
    assert.equal(second.data.duplicate, true);
  });

  it('reports honest AI usage limits without inventing tokens or costs', async () => {
    const usage = await fetch(`${baseUrl}/api/v1/usage`, {
      headers: { 'x-user-id': 'usage-user-1' },
    }).then((r) => r.json());
    assert.equal(usage.success, true);
    assert.equal(usage.data.totalTrackedInputTokens, null);
    assert.equal(usage.data.dailyAiLimit, 5);
  });

  it('isolates support tickets per user and validates attribution-only referral codes', async () => {
    const created = await fetch(`${baseUrl}/api/v1/support/tickets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'sup-a' },
      body: JSON.stringify({
        category: 'IPO_DATA_ACCURACY',
        priority: 'NORMAL',
        subject: 'Check reported FY26 revenue',
        description: 'Please verify the revenue unit label on the financials tab.',
      }),
    }).then((r) => r.json());
    assert.equal(created.success, true);

    const otherRead = await fetch(`${baseUrl}/api/v1/support/tickets/${created.data.id}`, {
      headers: { 'x-user-id': 'sup-b' },
    });
    assert.equal(otherRead.status, 403);

    const msg = await fetch(`${baseUrl}/api/v1/support/tickets/${created.data.id}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-id': 'sup-a' },
      body: JSON.stringify({ body: 'Attaching RHP section reference.' }),
    });
    assert.equal(msg.status, 201);

    const ref = await fetch(`${baseUrl}/api/v1/referrals`, {
      headers: { 'x-user-id': 'ref-user-1' },
    }).then((r) => r.json());
    assert.match(ref.data.referralCode, /^IPO-/);

    const valOk = await fetch(`${baseUrl}/api/v1/referrals/validate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: ref.data.referralCode }),
    }).then((r) => r.json());
    assert.equal(valOk.data.valid, true);
  });
});
