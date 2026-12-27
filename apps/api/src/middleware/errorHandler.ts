import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorResponse } from '@ipovista/shared-types';
import { AppError } from '../utils/apiError.js';

export function notFoundHandler(req: Request, res: Response): void {
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} does not exist.`,
    },
    meta: {
      timestamp: new Date().toISOString(),
      requestId: req.requestId,
    },
  };
  res.status(404).json(payload);
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: req.requestId,
      },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  console.error('[api:unhandled-error]', err);
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    },
    meta: {
      timestamp: new Date().toISOString(),
      requestId: req.requestId,
    },
  };
  res.status(500).json(payload);
}
