import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getMarketOverview } from './market.service.js';

export async function handleMarketOverview(req: Request, res: Response): Promise<void> {
  const overview = await getMarketOverview();
  sendSuccess(res, overview, 200, {
    requestId: req.requestId,
    dataStatus: overview.availability.ipoData,
  });
}
