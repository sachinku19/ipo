import mongoose, { Schema } from 'mongoose';

export const CONFLICT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type ConflictSeverity = (typeof CONFLICT_SEVERITIES)[number];

export const CONFLICT_STATUSES = [
  'OPEN',
  'APPROVED_A',
  'APPROVED_B',
  'REJECTED',
  'RESOLVED_MANUAL',
] as const;
export type ConflictResolutionStatus = (typeof CONFLICT_STATUSES)[number];

export const TRUST_BADGE_STATUSES = [
  'VERIFIED',
  'PARTIALLY_VERIFIED',
  'UNVERIFIED',
  'STALE',
  'CONFLICTING',
] as const;
export type PublicTrustStatus = (typeof TRUST_BADGE_STATUSES)[number];

export const PROVENANCE_CLASSES = [
  'OFFICIAL',
  'SECONDARY',
  'UNOFFICIAL',
  'MANUAL_VERIFIED',
  'UNVERIFIED',
  'CONFLICTING',
  'STALE',
] as const;
export type ProvenanceClass = (typeof PROVENANCE_CLASSES)[number];

export interface DataConflictDoc {
  _id: string;
  ipoSlug: string;
  companyName: string;
  fieldName: string;
  ruleCode: string;
  sourceAName: string;
  sourceAValue: string;
  sourceAUrl: string | null;
  sourceBName: string;
  sourceBValue: string;
  sourceBUrl: string | null;
  difference: string;
  differencePct: number | null;
  severity: ConflictSeverity;
  status: ConflictResolutionStatus;
  verificationNotes: string | null;
  previousResolution: {
    status: ConflictResolutionStatus;
    resolvedBy: string | null;
    resolvedAt: string | null;
    verificationNotes: string | null;
  } | null;
  detectedAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  dedupeKey: string;
  updatedAt: string;
}

export interface DataVerificationHistoryDoc {
  _id: string;
  ipoSlug: string;
  companyName: string;
  fieldName: string;
  action: 'APPROVED_A' | 'APPROVED_B' | 'REJECTED' | 'RESOLVED_MANUAL' | 'ROLLBACK';
  selectedValue: string | null;
  sourceName: string;
  sourceUrl: string | null;
  provenanceClass: ProvenanceClass;
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  verificationNotes: string | null;
  actorId: string;
  actorRole: string;
  verifiedAt: string;
}

const DataConflictSchema = new Schema<DataConflictDoc>(
  {
    _id: { type: String, required: true },
    ipoSlug: { type: String, required: true, lowercase: true, trim: true, index: true },
    companyName: { type: String, required: true, trim: true },
    fieldName: { type: String, required: true, trim: true, index: true },
    ruleCode: { type: String, required: true, trim: true, index: true },
    sourceAName: { type: String, required: true, trim: true },
    sourceAValue: { type: String, required: true },
    sourceAUrl: { type: String, default: null },
    sourceBName: { type: String, required: true, trim: true },
    sourceBValue: { type: String, required: true },
    sourceBUrl: { type: String, default: null },
    difference: { type: String, required: true },
    differencePct: { type: Number, default: null },
    severity: { type: String, enum: CONFLICT_SEVERITIES, required: true, index: true },
    status: { type: String, enum: CONFLICT_STATUSES, default: 'OPEN', index: true },
    verificationNotes: { type: String, default: null },
    previousResolution: { type: Schema.Types.Mixed, default: null },
    detectedAt: { type: String, required: true, index: true },
    resolvedBy: { type: String, default: null },
    resolvedAt: { type: String, default: null },
    dedupeKey: { type: String, required: true, unique: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'data_conflicts' }
);

DataConflictSchema.index({ status: 1, severity: 1, detectedAt: -1 });
DataConflictSchema.index({ ipoSlug: 1, status: 1 });

const DataVerificationHistorySchema = new Schema<DataVerificationHistoryDoc>(
  {
    _id: { type: String, required: true },
    ipoSlug: { type: String, required: true, lowercase: true, trim: true, index: true },
    companyName: { type: String, required: true, trim: true },
    fieldName: { type: String, required: true, trim: true },
    action: {
      type: String,
      enum: ['APPROVED_A', 'APPROVED_B', 'REJECTED', 'RESOLVED_MANUAL', 'ROLLBACK'],
      required: true,
    },
    selectedValue: { type: String, default: null },
    sourceName: { type: String, required: true },
    sourceUrl: { type: String, default: null },
    provenanceClass: { type: String, enum: PROVENANCE_CLASSES, required: true },
    confidenceLevel: { type: String, enum: ['HIGH', 'MEDIUM', 'LOW'], default: 'MEDIUM' },
    verificationNotes: { type: String, default: null },
    actorId: { type: String, required: true },
    actorRole: { type: String, required: true },
    verifiedAt: { type: String, required: true, index: true },
  },
  { versionKey: false, collection: 'data_verifications' }
);

DataVerificationHistorySchema.index({ ipoSlug: 1, verifiedAt: -1 });

export const DataConflictModel =
  (mongoose.models.DataConflict as mongoose.Model<DataConflictDoc>) ||
  mongoose.model<DataConflictDoc>('DataConflict', DataConflictSchema);

export const DataVerificationHistoryModel =
  (mongoose.models.DataVerificationHistory as mongoose.Model<DataVerificationHistoryDoc>) ||
  mongoose.model<DataVerificationHistoryDoc>('DataVerificationHistory', DataVerificationHistorySchema);
