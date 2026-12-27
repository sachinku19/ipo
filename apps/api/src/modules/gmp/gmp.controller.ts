import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getGmpObservation } from './gmp.service.js';

export async function handleGetGmp(req: Request, res: Response): Promise<void> {
  const ipoId = String(req.params.id);
  const result = await getGmpObservation(ipoId);
  sendSuccess(res, result.observation, 200, {
    requestId: req.requestId,
    dataStatus: result.observation.availabilityStatus,
    notice: result.notice,
  });
}
