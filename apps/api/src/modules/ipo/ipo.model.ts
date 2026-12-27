import mongoose, { Schema } from 'mongoose';

const DataSourceSchema = new Schema(
  {
    provider: { type: String, required: true },
    sourceName: { type: String, required: true },
    sourceType: {
      type: String,
      enum: [
        'exchange-official',
        'sebi-filing',
        'registrar',
        'authorized-api',
        'research-document',
        'unofficial-tracker',
        'none',
      ],
      default: 'exchange-official',
    },
    classification: {
      type: String,
      enum: ['OFFICIAL', 'ESTIMATED', 'UNOFFICIAL_OBSERVATION'],
      required: true,
    },
    verificationStatus: {
      type: String,
      enum: ['VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED'],
      required: true,
    },
    url: { type: String, default: null },
    sourceUrl: { type: String, default: null },
    retrievedAt: { type: String, required: true },
    fetchedAt: { type: String, required: true },
    reportingPeriod: { type: String, default: null },
  },
  { _id: false }
);

const IpoSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    companyName: { type: String, required: true, trim: true, index: true },
    symbol: { type: String, default: null, index: true },
    category: { type: String, enum: ['MAINBOARD', 'SME'], required: true, index: true },
    exchange: { type: String, enum: ['NSE', 'BSE', 'NSE_BSE'], required: true, index: true },
    logoUrl: { type: String, default: null },
    priceBand: {
      low: { type: Number, default: null },
      high: { type: Number, default: null },
      currency: { type: String, enum: ['INR'], default: 'INR' },
    },
    lotSize: { type: Number, default: null },
    issueSize: { type: Number, default: null, index: true },
    freshIssue: { type: Number, default: null },
    offerForSale: { type: Number, default: null },
    issueUnit: { type: String, enum: ['INR_CRORE', 'INR_LAKH', 'INR'], default: 'INR_CRORE' },
    announcementDate: { type: String, default: null },
    openDate: { type: String, default: null, index: true },
    closeDate: { type: String, default: null, index: true },
    allotmentDate: { type: String, default: null },
    dematRefundDate: { type: String, default: null },
    listingDate: { type: String, default: null, index: true },
    status: {
      type: String,
      enum: ['ANNOUNCED', 'UPCOMING', 'OPEN', 'CLOSED', 'ALLOTTED', 'LISTED', 'WITHDRAWN'],
      required: true,
      index: true,
    },
    sourceStatus: {
      type: String,
      enum: [
        'VERIFIED_OFFICIAL',
        'PROVIDER_REPORTED',
        'HISTORICAL',
        'UNVERIFIED_OBSERVATION',
        'UNAVAILABLE',
      ],
      default: 'PROVIDER_REPORTED',
    },
    subscriptionSummary: {
      total: { type: Number, default: null },
      qib: { type: Number, default: null },
      nii: { type: Number, default: null },
      retail: { type: Number, default: null },
      employee: { type: Number, default: null },
      shareholder: { type: Number, default: null },
      recordedAt: { type: String, default: null },
      sourceName: { type: String, default: '' },
      verificationStatus: { type: String, enum: ['VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED'], default: 'UNVERIFIED' },
    },
    listingGainPct: { type: Number, default: null },
    source: { type: DataSourceSchema, required: true },
    isDevelopmentFixture: { type: Boolean, default: false, index: true },
    lastUpdated: { type: String, required: true },
  },
  { timestamps: true }
);

IpoSchema.index({ status: 1, category: 1, openDate: -1 });
IpoSchema.index({ status: 1, exchange: 1, issueSize: -1 });

export const IpoModel = mongoose.models.Ipo || mongoose.model('Ipo', IpoSchema);
