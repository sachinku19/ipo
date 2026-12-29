import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { smartCacheHeaders } from '../../middleware/cacheHeaders.js';
import { handleMarketOverview } from './market.controller.js';

export const marketRouter = Router();

marketRouter.get('/overview', smartCacheHeaders(30, 60), asyncHandler(handleMarketOverview));
