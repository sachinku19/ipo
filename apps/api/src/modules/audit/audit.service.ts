import crypto from 'node:crypto';
import type { AdminAuditEvent, AdminRole } from '@ipovista/shared-types';
import { getDatabaseStatus } from '../../database/connection.js';
import { AuditLogModel } from './audit.model.js';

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

// Strictly append-only in-memory cache + MongoDB Atlas persistence.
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
  if (auditLog.length > 500) auditLog.pop();

  if (getDatabaseStatus().connected) {
    void AuditLogModel.create({ _id: event.id, ...event }).catch((err) => {
      console.warn('[audit] failed to persist audit event:', err instanceof Error ? err.message : 'error');
    });
  }

  return event;
}

export function listAuditEvents(filter?: { resourceType?: string; actorId?: string }): AdminAuditEvent[] {
  return auditLog.filter((e) => {
    if (filter?.resourceType && e.resourceType !== filter.resourceType) return false;
    if (filter?.actorId && e.actorId !== filter.actorId) return false;
    return true;
  });
}

export async function listAuditEventsAsync(filter?: {
  resourceType?: string;
  actorId?: string;
  limit?: number;
}): Promise<AdminAuditEvent[]> {
  if (getDatabaseStatus().connected) {
    const query: Record<string, unknown> = {};
    if (filter?.resourceType) query.resourceType = filter.resourceType;
    if (filter?.actorId) query.actorId = filter.actorId;
    const docs = await AuditLogModel.find(query)
      .sort({ timestamp: -1 })
      .limit(Math.min(filter?.limit ?? 200, 500))
      .lean<any[]>();
    return docs.map((d) => ({
      id: String(d._id),
      actorId: d.actorId,
      actorRole: d.actorRole,
      action: d.action,
      resourceType: d.resourceType,
      resourceId: d.resourceId,
      timestamp: d.timestamp,
      previousValue: d.previousValue ?? null,
      newValue: d.newValue ?? null,
      reason: d.reason ?? null,
      requestId: d.requestId ?? null,
    }));
  }
  return listAuditEvents(filter);
}

export function countAuditEvents(): number {
  return auditLog.length;
}

export async function countAuditEventsAsync(): Promise<number> {
  if (getDatabaseStatus().connected) {
    return AuditLogModel.countDocuments();
  }
  return auditLog.length;
}
