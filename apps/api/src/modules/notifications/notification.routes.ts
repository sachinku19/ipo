import { Router } from 'express';
import { deviceRegisterSchema, notificationPrefsUpdateSchema } from '@ipovista/validation';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { resolveOwnerId } from '../documents/document.repository.js';
import {
  getUserNotifications,
  getUserPreferences,
  markAllRead,
  markRead,
  registerDevice,
  updateUserPreferences,
} from './notification.service.js';

export const notificationRouter = Router();

notificationRouter.get('/preferences', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  sendSuccess(res, getUserPreferences(userId), 200, { requestId: req.requestId });
});

notificationRouter.patch('/preferences', validateBody(notificationPrefsUpdateSchema), (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  sendSuccess(res, updateUserPreferences(userId, req.body), 200, { requestId: req.requestId });
});

notificationRouter.post('/read-all', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const updated = markAllRead(userId);
  sendSuccess(res, { updated }, 200, { requestId: req.requestId });
});

notificationRouter.post('/devices', validateBody(deviceRegisterSchema), (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  const rec = registerDevice(userId, req.body.platform, req.body.deviceToken);
  sendSuccess(res, rec, 201, {
    requestId: req.requestId,
    notice: 'Device registered securely (token hashed). External push delivery activates once FCM/WebPush credentials are configured.',
  });
});

notificationRouter.patch('/:id/read', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  if (!markRead(userId, String(req.params.id))) {
    throw HttpErrors.notFound('Notification not found or access denied.');
  }
  sendSuccess(res, { read: true }, 200, { requestId: req.requestId });
});

notificationRouter.get('/', (req, res) => {
  const userId = resolveOwnerId(req.headers['x-user-id']);
  sendSuccess(res, getUserNotifications(userId), 200, { requestId: req.requestId });
});
