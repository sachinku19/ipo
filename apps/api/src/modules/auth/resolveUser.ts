import type { Request } from 'express';
import { HttpErrors } from '../../utils/apiError.js';
import { resolveOwnerId } from '../documents/document.repository.js';
import { verifyAccessToken } from './auth.crypto.js';

/**
 * Resolves the active investor user ID from a verified JWT Bearer token first.
 * Rejects tampered/expired Bearer tokens with 401.
 * Falls back to x-user-id header only when no Authorization header is provided
 * (preserving local dev & automated test suite compatibility).
 */
export function resolveRequestUserId(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.trim().length > 0) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      throw HttpErrors.unauthorized('Invalid Authorization header format. Use Bearer <token>.');
    }
    const claims = verifyAccessToken(match[1]);
    if (!claims) {
      throw HttpErrors.unauthorized('Invalid or expired access token.');
    }
    return claims.sub;
  }
  return resolveOwnerId(req.headers['x-user-id']);
}
