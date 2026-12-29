import type { NextFunction, Request, Response } from 'express';

/**
 * Sets conservative, accurate Cache-Control headers on GET responses.
 * Private/auth/admin routes and mutations always receive no-store so
 * user-specific or sensitive financial data is never cached in shared proxies.
 */
export function smartCacheHeaders(maxAgeSeconds: number, staleWhileRevalidateSeconds = maxAgeSeconds * 2) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'GET' || req.headers.authorization) {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader(
        'Cache-Control',
        `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${staleWhileRevalidateSeconds}`
      );
    }
    next();
  };
}
