import { Router } from 'express';
import type { UserOnboardingState } from '@ipovista/shared-types';
import { onboardingUpdateSchema } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';

const onboardingStore = new Map<string, UserOnboardingState>();

function resolveUserId(headerVal: unknown): string {
  const id = String(headerVal ?? '').trim();
  return id || 'local-dev-user';
}

function getOrCreate(userId: string): UserOnboardingState {
  const existing = onboardingStore.get(userId);
  if (existing) return existing;
  const fresh: UserOnboardingState = {
    userId,
    completed: false,
    skipped: false,
    currentStep: 1,
    researchInterests: [],
    preferredCategories: ['MAINBOARD'],
    notificationPreferences: {
      ipoOpen: true,
      ipoClose: true,
      allotment: true,
      listing: true,
      researchReports: false,
    },
    updatedAt: new Date().toISOString(),
  };
  onboardingStore.set(userId, fresh);
  return fresh;
}

export const onboardingRouter = Router();

onboardingRouter.get('/onboarding', (req, res) => {
  const userId = resolveUserId(req.headers['x-user-id']);
  sendSuccess(res, getOrCreate(userId), 200, { requestId: req.requestId });
});

onboardingRouter.patch('/onboarding', (req, res, next) => {
  const parsed = onboardingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    next(HttpErrors.badRequest('Invalid onboarding update payload.', parsed.error.flatten()));
    return;
  }
  const userId = resolveUserId(req.headers['x-user-id']);
  const current = getOrCreate(userId);
  const updated: UserOnboardingState = {
    ...current,
    ...(parsed.data.completed !== undefined ? { completed: parsed.data.completed } : {}),
    ...(parsed.data.skipped !== undefined ? { skipped: parsed.data.skipped } : {}),
    ...(parsed.data.currentStep !== undefined ? { currentStep: parsed.data.currentStep } : {}),
    ...(parsed.data.researchInterests !== undefined ? { researchInterests: parsed.data.researchInterests } : {}),
    ...(parsed.data.preferredCategories !== undefined ? { preferredCategories: parsed.data.preferredCategories } : {}),
    notificationPreferences: {
      ...current.notificationPreferences,
      ...(parsed.data.notificationPreferences ?? {}),
    },
    updatedAt: new Date().toISOString(),
  };
  onboardingStore.set(userId, updated);
  sendSuccess(res, updated, 200, { requestId: req.requestId });
});
