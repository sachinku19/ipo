import type { NextFunction, Request, Response } from 'express';
import type { AdminPermission, AdminRole } from '@ipovista/shared-types';
import { env } from '../../config/env.js';
import { getDatabaseStatus } from '../../database/connection.js';
import { HttpErrors } from '../../utils/apiError.js';
import { verifyAccessToken } from '../auth/auth.crypto.js';
import { UserModel } from '../auth/user.model.js';
import { hasPermission } from './permissions.js';

export interface AdminPrincipal {
  id: string;
  email: string;
  role: AdminRole;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AdminPrincipal;
    }
  }
}

/**
 * Development/test-only admin directory.
 * Strictly DISABLED when NODE_ENV === 'production'.
 */
const DEV_ADMIN_DIRECTORY: Record<string, AdminPrincipal> = {
  'admin-super': { id: 'admin-super', email: 'superadmin@ipovista.local', role: 'SUPER_ADMIN' },
  'admin-editor': { id: 'admin-editor', email: 'editor@ipovista.local', role: 'IPO_EDITOR' },
  'admin-verifier': { id: 'admin-verifier', email: 'verifier@ipovista.local', role: 'DATA_VERIFIER' },
  'admin-readonly': { id: 'admin-readonly', email: 'observer@ipovista.local', role: 'READ_ONLY_ADMIN' },
};

export function isConfiguredAdminEmail(email: string): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const allowList = env.ADMIN_EMAILS.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowList.includes(normalized);
}

export async function requireAdmin(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = String(req.headers.authorization ?? '');
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);

    if (bearerMatch) {
      const claims = verifyAccessToken(bearerMatch[1]);
      if (!claims) {
        next(HttpErrors.unauthorized('Invalid or expired admin session token.'));
        return;
      }

      if (getDatabaseStatus().connected) {
        const user = await UserModel.findById(claims.sub).lean();
        if (!user || user.suspended) {
          next(HttpErrors.unauthorized('Account unavailable or suspended.'));
          return;
        }
        const isAdmin = user.role === 'ADMIN' || isConfiguredAdminEmail(user.email);
        if (!isAdmin) {
          next(HttpErrors.forbidden('Administrator privileges required.'));
          return;
        }
        req.admin = {
          id: String(user._id),
          email: user.email,
          role: 'SUPER_ADMIN',
        };
        next();
        return;
      }

      const isAdmin = claims.role === 'ADMIN' || isConfiguredAdminEmail(claims.email);
      if (!isAdmin) {
        next(HttpErrors.forbidden('Administrator privileges required.'));
        return;
      }
      req.admin = {
        id: claims.sub,
        email: claims.email,
        role: 'SUPER_ADMIN',
      };
      next();
      return;
    }

    // In production, Bearer JWT is strictly mandatory.
    if (env.NODE_ENV === 'production') {
      next(HttpErrors.unauthorized('Admin login required. Sign in with an administrator account.'));
      return;
    }

    // Non-production fallback for local dev & automated tests only.
    const adminId = String(req.headers['x-admin-id'] ?? '').trim();
    if (!adminId) {
      next(HttpErrors.unauthorized('Admin authentication required.'));
      return;
    }
    const principal = DEV_ADMIN_DIRECTORY[adminId];
    if (!principal) {
      next(HttpErrors.forbidden('Unknown or unauthorized administrator identity.'));
      return;
    }
    req.admin = principal;
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(permission: AdminPermission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.admin) {
      next(HttpErrors.unauthorized('Admin authentication required.'));
      return;
    }
    if (!hasPermission(req.admin.role, permission)) {
      next(HttpErrors.forbidden(`Missing required permission: ${permission}`));
      return;
    }
    next();
  };
}
