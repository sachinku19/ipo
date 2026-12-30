import mongoose, { Schema } from 'mongoose';

export const ANCHOR_CATEGORIES = [
  'MUTUAL_FUND',
  'FII',
  'DII',
  'INSURANCE',
  'PENSION_FUND',
  'SOVEREIGN_WEALTH',
  'AIF',
  'OTHER',
] as const;
export type AnchorInvestorCategory = (typeof ANCHOR_CATEGORIES)[number];

export const LOCKIN_HOLDER_CATEGORIES = [
  'ANCHOR_30D',
  'ANCHOR_90D',
  'PROMOTER_18M',
  'PROMOTER_3Y',
  'PRE_IPO_NON_PROMOTER_6M',
  'OTHER_CUSTOM',
] as const;
export type LockInHolderCategory = (typeof LOCKIN_HOLDER_CATEGORIES)[number];

export const VERIFICATION_STATUSES = ['VERIFIED', 'PENDING_REVIEW', 'UNVERIFIED'] as const;
export type InstitutionalVerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const SOURCE_TYPES = [
  'exchange-official',
  'sebi-filing',
  'company-annual-report',
  'rhp-drhp',
  'shareholding-disclosure',
  'manual-verified',
] as const;
export type InstitutionalSourceType = (typeof SOURCE_TYPES)[number];

export interface AnchorAllocationDoc {
  _id: string;
  ipoSlug: string;
  companyName: string;
  investorName: string;
  investorLogoUrl: string | null;
  category: AnchorInvestorCategory;
  sharesAllocated: number | null;
  allocationPrice: number | null;
  investmentAmountCr: number | null;
  pctOfTotalIssue: number | null;
  pctOfAnchorBook: number | null;
  allocationDate: string; // YYYY-MM-DD
  sourceName: string;
  sourceUrl: string | null;
  sourceType: InstitutionalSourceType;
  verificationStatus: InstitutionalVerificationStatus;
  notes: string | null;
  dedupeKey: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LockInEventDoc {
  _id: string;
  ipoSlug: string;
  companyName: string;
  holderCategory: LockInHolderCategory;
  holderLabel: string;
  lockInDays: number;
  baseDate: string; // allocation or listing date (YYYY-MM-DD)
  expiryDate: string; // YYYY-MM-DD
  sharesUnlocking: number | null;
  totalOutstandingShares: number | null;
  pctOfOutstandingShares: number | null;
  issuePriceRef: number | null;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: InstitutionalSourceType;
  verificationStatus: InstitutionalVerificationStatus;
  notes: string | null;
  dedupeKey: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionalShareholdingDoc {
  _id: string;
  ipoSlug: string;
  companyName: string;
  periodLabel: string; // e.g., Pre-IPO, Post-IPO, Q1 FY27
  periodDate: string; // YYYY-MM-DD
  promoterPct: number | null;
  fiiPct: number | null;
  diiPct: number | null;
  publicPct: number | null;
  otherPct: number | null;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: InstitutionalSourceType;
  verificationStatus: InstitutionalVerificationStatus;
  notes: string | null;
  dedupeKey: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

const AnchorAllocationSchema = new Schema<AnchorAllocationDoc>(
  {
    _id: { type: String, required: true },
    ipoSlug: { type: String, required: true, lowercase: true, trim: true, index: true },
    companyName: { type: String, required: true, trim: true },
    investorName: { type: String, required: true, trim: true },
    investorLogoUrl: { type: String, default: null },
    category: { type: String, enum: ANCHOR_CATEGORIES, required: true, index: true },
    sharesAllocated: { type: Number, default: null },
    allocationPrice: { type: Number, default: null },
    investmentAmountCr: { type: Number, default: null },
    pctOfTotalIssue: { type: Number, default: null },
    pctOfAnchorBook: { type: Number, default: null },
    allocationDate: { type: String, required: true, index: true },
    sourceName: { type: String, required: true, trim: true },
    sourceUrl: { type: String, default: null },
    sourceType: { type: String, enum: SOURCE_TYPES, default: 'sebi-filing' },
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'PENDING_REVIEW', index: true },
    notes: { type: String, default: null },
    dedupeKey: { type: String, required: true, unique: true },
    createdBy: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'anchor_allocations' }
);

AnchorAllocationSchema.index({ ipoSlug: 1, category: 1, investmentAmountCr: -1 });
AnchorAllocationSchema.index({ verificationStatus: 1, allocationDate: -1 });

const LockInEventSchema = new Schema<LockInEventDoc>(
  {
    _id: { type: String, required: true },
    ipoSlug: { type: String, required: true, lowercase: true, trim: true, index: true },
    companyName: { type: String, required: true, trim: true },
    holderCategory: { type: String, enum: LOCKIN_HOLDER_CATEGORIES, required: true, index: true },
    holderLabel: { type: String, required: true, trim: true },
    lockInDays: { type: Number, required: true, min: 1 },
    baseDate: { type: String, required: true },
    expiryDate: { type: String, required: true, index: true },
    sharesUnlocking: { type: Number, default: null },
    totalOutstandingShares: { type: Number, default: null },
    pctOfOutstandingShares: { type: Number, default: null },
    issuePriceRef: { type: Number, default: null },
    sourceName: { type: String, required: true, trim: true },
    sourceUrl: { type: String, default: null },
    sourceType: { type: String, enum: SOURCE_TYPES, default: 'sebi-filing' },
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'PENDING_REVIEW', index: true },
    notes: { type: String, default: null },
    dedupeKey: { type: String, required: true, unique: true },
    createdBy: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'lockin_events' }
);

LockInEventSchema.index({ expiryDate: 1, holderCategory: 1 });
LockInEventSchema.index({ ipoSlug: 1, expiryDate: 1 });

const InstitutionalShareholdingSchema = new Schema<InstitutionalShareholdingDoc>(
  {
    _id: { type: String, required: true },
    ipoSlug: { type: String, required: true, lowercase: true, trim: true, index: true },
    companyName: { type: String, required: true, trim: true },
    periodLabel: { type: String, required: true, trim: true },
    periodDate: { type: String, required: true, index: true },
    promoterPct: { type: Number, default: null },
    fiiPct: { type: Number, default: null },
    diiPct: { type: Number, default: null },
    publicPct: { type: Number, default: null },
    otherPct: { type: Number, default: null },
    sourceName: { type: String, required: true, trim: true },
    sourceUrl: { type: String, default: null },
    sourceType: { type: String, enum: SOURCE_TYPES, default: 'shareholding-disclosure' },
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'PENDING_REVIEW', index: true },
    notes: { type: String, default: null },
    dedupeKey: { type: String, required: true, unique: true },
    createdBy: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'institutional_shareholding' }
);

InstitutionalShareholdingSchema.index({ ipoSlug: 1, periodDate: 1 });

export const AnchorAllocationModel =
  (mongoose.models.AnchorAllocation as mongoose.Model<AnchorAllocationDoc>) ||
  mongoose.model<AnchorAllocationDoc>('AnchorAllocation', AnchorAllocationSchema);

export const LockInEventModel =
  (mongoose.models.LockInEvent as mongoose.Model<LockInEventDoc>) ||
  mongoose.model<LockInEventDoc>('LockInEvent', LockInEventSchema);

export const InstitutionalShareholdingModel =
  (mongoose.models.InstitutionalShareholding as mongoose.Model<InstitutionalShareholdingDoc>) ||
  mongoose.model<InstitutionalShareholdingDoc>('InstitutionalShareholding', InstitutionalShareholdingSchema);
