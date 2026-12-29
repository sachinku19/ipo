import zlib from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';

const MIN_BYTES = 1024;
const COMPRESSIBLE_RE = /json|text|javascript|xml|svg/i;

/**
 * Zero-dependency gzip compression middleware using Node's built-in zlib.
 * Cuts JSON response payloads by ~70–80% on Render Free / mobile connections
 * without introducing native or third-party package overhead.
 */
export function gzipCompression(req: Request, res: Response, next: NextFunction): void {
  const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
  if (!acceptEncoding.includes('gzip')) {
    next();
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return originalJson(body);
    }
    const serialized = JSON.stringify(body);
    const rawBuf = Buffer.from(serialized, 'utf8');
    if (rawBuf.length < MIN_BYTES) {
      return originalJson(body);
    }
    const contentType = String(res.getHeader('Content-Type') ?? 'application/json');
    if (!COMPRESSIBLE_RE.test(contentType)) {
      return originalJson(body);
    }

    zlib.gzip(rawBuf, { level: zlib.constants.Z_BEST_SPEED }, (err, compressed) => {
      if (err || res.headersSent || compressed.length >= rawBuf.length) {
        if (!res.headersSent) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(rawBuf);
        }
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      res.end(compressed);
    });
    return res;
  }) as Response['json'];

  next();
}
