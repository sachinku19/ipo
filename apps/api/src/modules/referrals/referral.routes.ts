import crypto from 'node:crypto';
import { Router } from 'express';
import type { ReferralSummary } from '@ipovista/shared-types';
import { validateReferralSchema } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';

const referralsByUser = new Map<string, ReferralSummary>();
const codeToUser = new Map<string, string>();

function getOrCreateReferral(userId: string): ReferralSummary {
  const existing = referralsByUser.get(userId);
  if (existing) return existing;
  const hash = crypto.createHash('sha256').update(userId).digest('hex').slice(0, 6).toUpperCase();
  const code = `IPO-${hash}`;
  const rec: ReferralSummary = {
    userId,
    referralCode: code,
    signupsAttributed: 0,
    rewardPolicy: 'Attribution tracking only. No cash rewards or financial incentives are active pending compliance review.',
    createdAt: new Date().toISOString(),
  };
  referralsByUser.set(userId, rec);
  codeToUser.set(code, userId);
  return rec;
}

export const referralRouter = Router();

referralRouter.get('/', (req, res) => {
  const userId = String(req.headers['x-user-id'] ?? '').trim() || 'local-dev-user';
  sendSuccess(res, getOrCreateReferral(userId), 200, { requestId: req.requestId });
});

referralRouter.post('/validate', (req, res, next) => {
  const parsed = validateReferralSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid referral code.', parsed.error.flatten()));
    return;
  }
  const normalized = parsed.data.code.toUpperCase();
  const owner = codeToUser.get(normalized);
  sendSuccess(res, { code: normalized, valid: Boolean(owner) }, 200, { requestId: req.requestId });
});
