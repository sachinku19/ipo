import mongoose, { Schema } from 'mongoose';

/**
 * Append-only historical GMP observations collection.
 * Preserves every timestamped observation and conflicting source independently.
 */
const GmpObservationHistorySchema = new Schema(
  {
    ipoId: { type: String, required: true, index: true },
    ipoSlug: { type: String, required: true, index: true },
    companyName: { type: String, required: true },
    category: { type: String, enum: ['MAINBOARD', 'SME'], required: true },
    value: { type: Number, default: null },
    currency: { type: String, enum: ['INR'], default: 'INR' },
    sourceName: { type: String, required: true },
    sourceUrl: { type: String, default: null },
    sourceType: {
      type: String,
      enum: ['unofficial-tracker', 'authorized-api', 'user-submitted', 'none'],
      required: true,
    },
    observedAt: { type: String, required: true },
    fetchedAt: { type: String, required: true },
    verificationStatus: {
      type: String,
      enum: ['VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED'],
      default: 'UNVERIFIED',
    },
    confidenceStatus: {
      type: String,
      enum: ['HIGH', 'MEDIUM', 'LOW', 'UNVERIFIED'],
      default: 'UNVERIFIED',
    },
    reportingNotes: { type: String, default: null },
  },
  { timestamps: true }
);

GmpObservationHistorySchema.index({ ipoId: 1, observedAt: -1 });
GmpObservationHistorySchema.index({ sourceName: 1, observedAt: -1 });
GmpObservationHistorySchema.index({ verificationStatus: 1 });

export const GmpObservationModel =
  mongoose.models.GmpObservation ||
  mongoose.model('GmpObservation', GmpObservationHistorySchema);
