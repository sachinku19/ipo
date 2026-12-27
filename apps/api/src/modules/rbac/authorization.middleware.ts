import type { NextFunction, Request, Response } from 'express';
import type { AdminPermission, AdminRole } from '@ipovista/shared-types';
import { HttpErrors } from '../../utils/apiError.js';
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
 * Server-side admin directory (NEVER trusts role headers sent by clients).
 * Production replaces this lookup with verified JWT + database role lookup.
 */
const SERVER_ADMIN_DIRECTORY: Record<string, AdminPrincipal> = {
  'admin-super': { id: 'admin-super', email: 'superadmin@ipovista.local', role: 'SUPER_ADMIN' },
  'admin-editor': { id: 'admin-editor', email: 'editor@ipovista.local', role: 'IPO_EDITOR' },
  'admin-verifier': { id: 'admin-verifier', email: 'verifier@ipovista.local', role: 'DATA_VERIFIER' },
  'admin-readonly': { id: 'admin-readonly', email: 'observer@ipovista.local', role: 'READ_ONLY_ADMIN' },
};

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  const adminId = String(req.headers['x-admin-id'] ?? '').trim();
  if (!adminId) {
    next(HttpErrors.unauthorized('Admin authentication required.'));
    return;
  }
  const principal = SERVER_ADMIN_DIRECTORY[adminId];
  if (!principal) {
    next(HttpErrors.forbidden('Unknown or unauthorized administrator identity.'));
    return;
  }
  req.admin = principal;
  next();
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
