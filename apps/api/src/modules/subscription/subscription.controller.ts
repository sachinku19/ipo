import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getSubscriptionSnapshots } from './subscription.service.js';

export async function handleGetSubscription(req: Request, res: Response): Promise<void> {
  const ipoId = String(req.params.id);
  const result = await getSubscriptionSnapshots(ipoId);
  sendSuccess(res, result.snapshots, 200, {
    requestId: req.requestId,
    dataStatus: result.dataStatus,
    notice: result.notice,
  });
}
