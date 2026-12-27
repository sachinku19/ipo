import crypto from 'node:crypto';
import type { AdminAuditEvent, AdminRole } from '@ipovista/shared-types';

const REDACTED_KEYS = /(password|token|secret|apikey|api_key|otp|pin|authorization)/i;

function redactObject(input: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!input) return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.test(key)) {
      out[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = redactObject(value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out;
}

// Strictly append-only immutable audit log store (no update/delete methods exposed).
const auditLog: AdminAuditEvent[] = [];

export function recordAuditEvent(params: {
  actorId: string;
  actorRole: AdminRole;
  action: string;
  resourceType: string;
  resourceId: string;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
  requestId?: string | null;
}): AdminAuditEvent {
  const event: AdminAuditEvent = Object.freeze({
    id: `aud-${crypto.randomUUID().slice(0, 12)}`,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    timestamp: new Date().toISOString(),
    previousValue: redactObject(params.previousValue ?? null),
    newValue: redactObject(params.newValue ?? null),
    reason: params.reason ?? null,
    requestId: params.requestId ?? null,
  });
  auditLog.unshift(event);
  return event;
}

export function listAuditEvents(filter?: { resourceType?: string; actorId?: string }): AdminAuditEvent[] {
  return auditLog.filter((e) => {
    if (filter?.resourceType && e.resourceType !== filter.resourceType) return false;
    if (filter?.actorId && e.actorId !== filter.actorId) return false;
    return true;
  });
}

export function countAuditEvents(): number {
  return auditLog.length;
}
