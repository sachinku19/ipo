import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { isValidTransition } from '../src/modules/applications/application.transitions.js';
import { computePortfolioMetrics } from '../src/modules/portfolio/portfolio.calculations.js';
import { dispatchNotification, updateUserPreferences } from '../src/modules/notifications/notification.service.js';

describe('Stage 6 pure logic (state machine, portfolio math, notification prefs)', () => {
  it('enforces valid application lifecycle transitions', () => {
    assert.equal(isValidTransition('DRAFT', 'SUBMITTED'), true);
    assert.equal(isValidTransition('DRAFT', 'LISTED'), false);
    assert.equal(isValidTransition('CANCELLED', 'ALLOTTED'), false);
    assert.equal(isValidTransition('ALLOTMENT_PENDING', 'ALLOTTED'), true);
  });

  it('computes investment, unrealized P/L, and realized P/L accurately', () => {
    const open = computePortfolioMetrics({
      allottedQuantity: 27,
      issuePrice: 539,
      currentPrice: 600,
      exitPrice: null,
      charges: 0,
    });
    assert.equal(open.investmentValue, 14553);
    assert.equal(open.unrealizedPnl, 1647);
    assert.equal(open.realizedPnl, null);

    const exited = computePortfolioMetrics({
      allottedQuantity: 27,
      issuePrice: 539,
      currentPrice: 600,
      exitPrice: 650,
      charges: 50,
    });
    assert.equal(exited.realizedPnl, 2947);
    assert.equal(exited.unrealizedPnl, null);

    const noPrice = computePortfolioMetrics({
      allottedQuantity: 27,
      issuePrice: 539,
      currentPrice: null,
      exitPrice: null,
      charges: 0,
    });
    assert.equal(noPrice.unrealizedPnl, null);
  });

  it('enforces global mute and duplicate prevention in notifications', () => {
    const first = dispatchNotification({
      userId: 'pref-user',
      category: 'ALLOTMENT_REMINDER',
      title: 'Allotment today',
      message: 'Check official registrar.',
      source: 'system',
      dedupeKey: 'allot-1',
    });
    assert.ok(first);

    const dup = dispatchNotification({
      userId: 'pref-user',
      category: 'ALLOTMENT_REMINDER',
      title: 'Allotment today',
      message: 'Duplicate.',
      source: 'system',
      dedupeKey: 'allot-1',
    });
    assert.equal(dup, null);

    updateUserPreferences('pref-user', { globalMute: true });
    const muted = dispatchNotification({
      userId: 'pref-user',
      category: 'LISTING_REMINDER',
      title: 'Muted',
      message: 'Should be suppressed.',
      source: 'system',
    });
    assert.equal(muted, null);
  });
});

describe('IPOVISTA Stage 6 HTTP API (isolation & workflows)', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = createApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('prevents duplicate watchlist items and rejects cross-user deletion (IDOR)', async () => {
    const added = await fetch(`${baseUrl}/watchlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({ ipoSlug: 'anjali-labtech-ipo', companyName: 'Anjali Labtech' }),
    });
    assert.equal(added.status, 201);
    const id = ((await added.json()) as any).data.id;

    const dup = await fetch(`${baseUrl}/watchlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({ ipoSlug: 'anjali-labtech-ipo' }),
    });
    assert.equal(dup.status, 400);

    const bobDel = await fetch(`${baseUrl}/watchlist/${id}`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'bob' },
    });
    assert.equal(bobDel.status, 404);
  });

  it('creates application, validates state transitions, and records immutable events', async () => {
    const create = await fetch(`${baseUrl}/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({
        ipoSlug: 'anjali-labtech-ipo',
        companyName: 'Anjali Labtech',
        applicationDate: '2026-12-20',
        category: 'RETAIL',
        lots: 1,
        lotSize: 27,
        appliedPrice: 539,
      }),
    });
    const appBody = (await create.json()) as any;
    assert.equal(create.status, 201);
    assert.equal(appBody.data.totalAmount, 14553);
    assert.equal(appBody.data.status, 'DRAFT');
    const appId = appBody.data.id;

    // Invalid transition DRAFT -> LISTED must fail with 400
    const invalid = await fetch(`${baseUrl}/applications/${appId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({ newStatus: 'LISTED' }),
    });
    assert.equal(invalid.status, 400);

    // Valid transition DRAFT -> SUBMITTED
    const valid = await fetch(`${baseUrl}/applications/${appId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({ newStatus: 'SUBMITTED', note: 'Submitted via broker' }),
    });
    assert.equal(valid.status, 200);

    // Event log has 2 immutable entries
    const events = await fetch(`${baseUrl}/applications/${appId}/events`, {
      headers: { 'x-user-id': 'alice' },
    }).then((r) => r.json() as Promise<any>);
    assert.equal(events.data.length, 2);

    // Bob cannot read Alice's application
    const bobRead = await fetch(`${baseUrl}/applications/${appId}`, {
      headers: { 'x-user-id': 'bob' },
    });
    assert.equal(bobRead.status, 404);
  });

  it('keeps manual allotment clearly labeled USER_ENTERED and registrars honest', async () => {
    const regs = await fetch(`${baseUrl}/registrars`).then((r) => r.json() as Promise<any>);
    assert.ok(regs.data.length >= 3);
    assert.ok(regs.data.every((r: any) => r.apiSupported === false));

    const manual = await fetch(`${baseUrl}/allotment/manual-result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({
        ipoSlug: 'anjali-labtech-ipo',
        companyName: 'Anjali Labtech',
        outcome: 'ALLOTTED',
        allottedQuantity: 27,
      }),
    }).then((r) => r.json() as Promise<any>);
    assert.equal(manual.data.dataOrigin, 'USER_ENTERED');
  });

  it('registers push devices with SHA-256 hash (no raw token exposed)', async () => {
    const rawToken = 'super-secret-android-fcm-token-12345';
    const res = await fetch(`${baseUrl}/notifications/devices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'alice' },
      body: JSON.stringify({ platform: 'ANDROID', deviceToken: rawToken }),
    });
    const body = (await res.json()) as any;
    assert.equal(res.status, 201);
    assert.equal(body.data.provider, 'FCM_PENDING');
    assert.ok(!JSON.stringify(body).includes(rawToken));
  });
});
