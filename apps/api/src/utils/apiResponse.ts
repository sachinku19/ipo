import type { Response } from 'express';
import type {
  ApiSuccessResponse,
  AvailabilityStatus,
  IpoTabCounts,
  PaginationMeta,
} from '@ipovista/shared-types';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  extraMeta?: {
    requestId?: string;
    pagination?: PaginationMeta;
    tabCounts?: IpoTabCounts;
    includesDevelopmentFixtures?: boolean;
    dataStatus?: AvailabilityStatus;
    notice?: string;
  }
): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...extraMeta,
    },
  };
  return res.status(statusCode).json(payload);
}
