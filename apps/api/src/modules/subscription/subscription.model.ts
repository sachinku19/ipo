import mongoose, { Schema } from 'mongoose';

/**
 * Append-only historical subscription snapshots collection.
 * Earlier snapshots are never overwritten.
 */
const SubscriptionSnapshotSchema = new Schema(
  {
    ipoId: { type: String, required: true, index: true },
    ipoSlug: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ['QIB', 'NII', 'RETAIL', 'EMPLOYEE', 'SHAREHOLDER', 'TOTAL'],
      required: true,
    },
    subscriptionMultiple: { type: Number, default: null },
    sharesBid: { type: Number, default: null },
    sharesOffered: { type: Number, default: null },
    recordedAt: { type: String, required: true },
    sourceName: { type: String, required: true },
    verificationStatus: {
      type: String,
      enum: ['VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED'],
      default: 'UNVERIFIED',
    },
  },
  { timestamps: true }
);

SubscriptionSnapshotSchema.index({ ipoId: 1, recordedAt: -1 });
SubscriptionSnapshotSchema.index({ ipoSlug: 1, category: 1, recordedAt: -1 });

export const SubscriptionSnapshotModel =
  mongoose.models.SubscriptionSnapshot ||
  mongoose.model('SubscriptionSnapshot', SubscriptionSnapshotSchema);
