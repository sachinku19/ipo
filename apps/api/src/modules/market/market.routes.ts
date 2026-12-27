import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { handleMarketOverview } from './market.controller.js';

export const marketRouter = Router();

marketRouter.get('/overview', asyncHandler(handleMarketOverview));
