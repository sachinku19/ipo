import mongoose, { Schema } from 'mongoose';
import type {
  ApplicationEventRecord,
  ApplicationRecord,
  PortfolioEntryRecord,
  WatchlistItemRecord,
} from '@ipovista/shared-types';

const WatchlistSchema = new Schema<WatchlistItemRecord & { _id: string }>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    ipoSlug: { type: String, required: true },
    companyName: { type: String, required: true },
    notes: { type: String, default: null },
    targetPriceNote: { type: String, default: null },
    tag: { type: String, default: null },
    addedAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false }
);
WatchlistSchema.index({ userId: 1, ipoSlug: 1 }, { unique: true });
WatchlistSchema.index({ userId: 1, addedAt: -1 });

const ApplicationSchema = new Schema<ApplicationRecord & { _id: string }>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    ipoSlug: { type: String, required: true },
    companyName: { type: String, required: true },
    applicationDate: { type: String, required: true },
    category: { type: String, required: true },
    lots: { type: Number, required: true },
    lotSize: { type: Number, required: true },
    appliedQuantity: { type: Number, required: true },
    appliedPrice: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    upiMandateStatus: { type: String, required: true },
    applicationRef: { type: String, default: null },
    registrarName: { type: String, default: null },
    notes: { type: String, default: null },
    status: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false }
);
ApplicationSchema.index({ userId: 1, createdAt: -1 });

const ApplicationEventSchema = new Schema<ApplicationEventRecord & { _id: string }>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true },
    applicationId: { type: String, required: true, index: true },
    previousStatus: { type: String, default: null },
    newStatus: { type: String, required: true },
    source: { type: String, required: true },
    actor: { type: String, required: true },
    note: { type: String, default: null },
    timestamp: { type: String, required: true },
  },
  { versionKey: false }
);
ApplicationEventSchema.index({ applicationId: 1, timestamp: 1 });

const PortfolioSchema = new Schema<PortfolioEntryRecord & { _id: string }>(
  {
    _id: { type: String, required: true },
    id: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    ipoSlug: { type: String, required: true },
    companyName: { type: String, required: true },
    appliedQuantity: { type: Number, required: true },
    allottedQuantity: { type: Number, required: true },
    issuePrice: { type: Number, required: true },
    investmentValue: { type: Number, required: true },
    listingPrice: { type: Number, default: null },
    currentPrice: { type: Number, default: null },
    currentPriceSource: { type: String, required: true },
    currentPriceAt: { type: String, default: null },
    exitPrice: { type: Number, default: null },
    exitDate: { type: String, default: null },
    charges: { type: Number, required: true, default: 0 },
    unrealizedPnl: { type: Number, default: null },
    realizedPnl: { type: Number, default: null },
    notes: { type: String, default: null },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false }
);
PortfolioSchema.index({ userId: 1, createdAt: -1 });

export const WatchlistModel =
  (mongoose.models.WatchlistItem as mongoose.Model<WatchlistItemRecord & { _id: string }> | undefined) ??
  mongoose.model<WatchlistItemRecord & { _id: string }>('WatchlistItem', WatchlistSchema);

export const ApplicationModel =
  (mongoose.models.IpoApplication as mongoose.Model<ApplicationRecord & { _id: string }> | undefined) ??
  mongoose.model<ApplicationRecord & { _id: string }>('IpoApplication', ApplicationSchema);

export const ApplicationEventModel =
  (mongoose.models.IpoApplicationEvent as mongoose.Model<ApplicationEventRecord & { _id: string }> | undefined) ??
  mongoose.model<ApplicationEventRecord & { _id: string }>('IpoApplicationEvent', ApplicationEventSchema);

export const PortfolioModel =
  (mongoose.models.PortfolioEntry as mongoose.Model<PortfolioEntryRecord & { _id: string }> | undefined) ??
  mongoose.model<PortfolioEntryRecord & { _id: string }>('PortfolioEntry', PortfolioSchema);
