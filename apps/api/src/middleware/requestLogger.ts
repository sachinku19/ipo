import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const requestId = (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);

  const startedAt = performance.now();
  const originalEnd = res.end.bind(res);
  res.end = ((...args: Parameters<typeof originalEnd>) => {
    if (!res.headersSent) {
      const dur = Math.round(performance.now() - startedAt);
      res.setHeader('Server-Timing', `total;dur=${dur}`);
    }
    return originalEnd(...args);
  }) as typeof res.end;

  res.on('finish', () => {
    const durationMs = Math.round(performance.now() - startedAt);
    const isSlow = durationMs >= 800;
    const logPayload = {
      level: isSlow ? 'warn' : 'info',
      ...(isSlow ? { slow: true } : {}),
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
      timestamp: new Date().toISOString(),
    };
    if (isSlow) {
      console.warn(JSON.stringify(logPayload));
    } else {
      console.info(JSON.stringify(logPayload));
    }
  });

  next();
}
