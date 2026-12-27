import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { HttpErrors } from '../utils/apiError.js';

export const validateQuery =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      next(HttpErrors.badRequest('Invalid query parameters.', parsed.error.flatten()));
      return;
    }
    req.query = parsed.data;
    next();
  };

export const validateParams =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      next(HttpErrors.badRequest('Invalid route parameters.', parsed.error.flatten()));
      return;
    }
    req.params = parsed.data;
    next();
  };

export const validateBody =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(HttpErrors.badRequest('Invalid request body.', parsed.error.flatten()));
      return;
    }
    req.body = parsed.data;
    next();
  };
