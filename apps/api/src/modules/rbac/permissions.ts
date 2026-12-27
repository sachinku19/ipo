import type { AdminPermission, AdminRole } from '@ipovista/shared-types';

export const ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  SUPER_ADMIN: [
    'ipo.read', 'ipo.create', 'ipo.update', 'ipo.publish', 'ipo.archive',
    'market_data.read', 'market_data.verify', 'market_data.reject',
    'documents.review', 'research.review',
    'users.read', 'users.suspend',
    'notifications.manage', 'integrations.manage',
    'audit.read', 'system.read', 'settings.manage',
  ],
  PLATFORM_ADMIN: [
    'ipo.read', 'ipo.create', 'ipo.update', 'ipo.publish', 'ipo.archive',
    'market_data.read', 'market_data.verify', 'market_data.reject',
    'documents.review', 'research.review',
    'users.read', 'users.suspend',
    'notifications.manage', 'audit.read', 'system.read',
  ],
  IPO_EDITOR: ['ipo.read', 'ipo.create', 'ipo.update', 'market_data.read'],
  DATA_VERIFIER: ['ipo.read', 'market_data.read', 'market_data.verify', 'market_data.reject', 'documents.review'],
  RESEARCH_REVIEWER: ['ipo.read', 'documents.review', 'research.review', 'market_data.read'],
  SUPPORT_ADMIN: ['users.read', 'notifications.manage', 'audit.read'],
  READ_ONLY_ADMIN: ['ipo.read', 'market_data.read', 'audit.read', 'system.read'],
};

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
