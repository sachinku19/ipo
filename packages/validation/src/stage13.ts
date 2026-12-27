import { z } from 'zod';

export const workspaceRoleSchema = z.enum([
  'ORG_OWNER',
  'WORKSPACE_ADMIN',
  'RESEARCH_ANALYST',
  'RESEARCH_REVIEWER',
  'VIEWER',
]);

export const enterpriseApiScopeSchema = z.enum([
  'ipo:read',
  'market:read',
  'research:read',
  'documents:read',
]);

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(120),
});

export const createWorkspaceSchema = z.object({
  organizationId: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).nullable().optional(),
  retentionDays: z.number().int().min(30).max(3650).default(365),
});

export const addWorkspaceMemberSchema = z.object({
  userId: z.string().trim().min(2).max(120),
  role: workspaceRoleSchema,
});

export const addWorkspaceCommentSchema = z.object({
  ipoSlug: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().min(2).max(2000),
});

export const createEnterpriseApiKeySchema = z.object({
  organizationId: z.string().trim().min(2).max(80),
  label: z.string().trim().min(2).max(80),
  scopes: z.array(enterpriseApiScopeSchema).min(1),
  monthlyQuota: z.number().int().min(100).max(1_000_000).default(10_000),
});
