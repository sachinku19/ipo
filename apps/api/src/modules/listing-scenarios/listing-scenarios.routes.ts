import { Router } from 'express';
import { listingScenarioRequestSchema } from '@ipovista/validation';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { validateBody } from '../../middleware/validate.js';
import { calculateListingScenarios } from './listing-scenarios.service.js';

export const listingScenariosRouter = Router();

listingScenariosRouter.post(
  '/calculate',
  validateBody(listingScenarioRequestSchema),
  asyncHandler(async (req, res) => {
    const { issuePrice, lotSize, lots, scenarios } = req.body;
    const result = await calculateListingScenarios(issuePrice, lotSize, lots, scenarios);
    sendSuccess(res, result, 200, { requestId: req.requestId, dataStatus: 'AVAILABLE' });
  })
);
