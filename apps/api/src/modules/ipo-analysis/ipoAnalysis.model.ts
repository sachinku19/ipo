import mongoose, { Schema } from 'mongoose';
import type { IpoDeepAnalysisRecord } from '@ipovista/shared-types';

export interface IpoAiAnalysisDoc extends IpoDeepAnalysisRecord {
  _id: string;
  updatedAt?: Date;
}

const ipoAiAnalysisSchema = new Schema<IpoAiAnalysisDoc>(
  {
    _id: { type: String, required: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    companyName: { type: String, required: true },
    headline: { type: String, required: true },
    thesisSummary: { type: String, required: true },
    verdict: {
      type: String,
      enum: ['ATTRACTIVE', 'BALANCED', 'CAUTIOUS', 'EXPENSIVE', 'INSUFFICIENT_DATA'],
      required: true,
    },
    financialSnapshot: { type: Schema.Types.Mixed, default: [] },
    growthTakeaway: { type: String, default: null },
    valuationHighlights: { type: Schema.Types.Mixed, default: null },
    keyConcerns: { type: Schema.Types.Mixed, default: [] },
    fivePointCheck: { type: Schema.Types.Mixed, default: [] },
    assessmentMatrix: { type: Schema.Types.Mixed, default: [] },
    peerContext: { type: Schema.Types.Mixed, default: null },
    sentimentNote: { type: String, default: null },
    keyTakeaway: { type: String, required: true },
    dataCompleteness: { type: String, enum: ['HIGH', 'MODERATE', 'LIMITED'], required: true },
    missingDataNotes: { type: [String], default: [] },
    disclaimer: { type: String, required: true },
    provider: { type: String, required: true },
    model: { type: String, required: true },
    generatedAt: { type: String, required: true },
    dataFingerprint: { type: String, required: true },
  },
  { collection: 'ipo_ai_analyses', timestamps: true, versionKey: false }
);

export const IpoAiAnalysisModel =
  (mongoose.models.IpoAiAnalysis as mongoose.Model<IpoAiAnalysisDoc> | undefined) ??
  mongoose.model<IpoAiAnalysisDoc>('IpoAiAnalysis', ipoAiAnalysisSchema);
