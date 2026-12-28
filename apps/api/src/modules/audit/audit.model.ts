import mongoose, { Schema } from 'mongoose';
import type { AdminAuditEvent } from '@ipovista/shared-types';

const auditLogSchema = new Schema<AdminAuditEvent & { _id: string }>(
  {
    _id: { type: String, required: true },
    actorId: { type: String, required: true, index: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    resourceType: { type: String, required: true, index: true },
    resourceId: { type: String, required: true, index: true },
    timestamp: { type: String, required: true, index: true },
    previousValue: { type: Schema.Types.Mixed, default: null },
    newValue: { type: Schema.Types.Mixed, default: null },
    reason: { type: String, default: null },
    requestId: { type: String, default: null },
  },
  { collection: 'audit_logs', versionKey: false }
);

export const AuditLogModel =
  (mongoose.models.AuditLog as mongoose.Model<AdminAuditEvent & { _id: string }> | undefined) ??
  mongoose.model<AdminAuditEvent & { _id: string }>('AuditLog', auditLogSchema);
