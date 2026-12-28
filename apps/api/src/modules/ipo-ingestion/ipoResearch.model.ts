import mongoose, { Schema } from 'mongoose';
import type {
  CompanyProfile,
  FinancialStatementPeriod,
  IpoDocument,
  IssueObjective,
  PeerComparisonEntry,
  RiskDisclosure,
  ShareholdingStructure,
} from '@ipovista/shared-types';

export interface IpoResearchDoc {
  _id: string;
  slug: string;
  companyName: string;
  companyProfile: CompanyProfile | null;
  financialStatements: FinancialStatementPeriod[];
  shareholding: ShareholdingStructure | null;
  peers: PeerComparisonEntry[];
  objectives: IssueObjective[];
  risks: RiskDisclosure[];
  documents: IpoDocument[];
  leadManagers: string[];
  registrar: string | null;
  extractionMeta: {
    sourceFilename: string;
    pageCount: number;
    modelUsed: string;
    extractedFieldsCount: number;
    totalTrackableFields: number;
    missingFields: string[];
    ingestedBy: string;
    ingestedAt: string;
  };
  updatedAt: Date;
}

const ipoResearchSchema = new Schema<IpoResearchDoc>(
  {
    _id: { type: String, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    companyName: { type: String, required: true },
    companyProfile: { type: Schema.Types.Mixed, default: null },
    financialStatements: { type: Schema.Types.Mixed, default: [] },
    shareholding: { type: Schema.Types.Mixed, default: null },
    peers: { type: Schema.Types.Mixed, default: [] },
    objectives: { type: Schema.Types.Mixed, default: [] },
    risks: { type: Schema.Types.Mixed, default: [] },
    documents: { type: Schema.Types.Mixed, default: [] },
    leadManagers: { type: [String], default: [] },
    registrar: { type: String, default: null },
    extractionMeta: { type: Schema.Types.Mixed, required: true },
  },
  { collection: 'ipo_research', timestamps: true, versionKey: false }
);

export const IpoResearchModel =
  (mongoose.models.IpoResearch as mongoose.Model<IpoResearchDoc> | undefined) ??
  mongoose.model<IpoResearchDoc>('IpoResearch', ipoResearchSchema);

export interface IngestionDraftDoc {
  _id: string;
  filename: string;
  status: 'EXTRACTED' | 'PUBLISHED' | 'FAILED';
  pageCount: number;
  extractedFieldsCount: number;
  totalTrackableFields: number;
  missingFields: string[];
  modelUsed: string;
  providerUsed: string;
  publishedSlug: string | null;
  payload: Record<string, unknown>;
  errorMessage: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

const ingestionDraftSchema = new Schema<IngestionDraftDoc>(
  {
    _id: { type: String, required: true },
    filename: { type: String, required: true },
    status: { type: String, enum: ['EXTRACTED', 'PUBLISHED', 'FAILED'], required: true, index: true },
    pageCount: { type: Number, default: 0 },
    extractedFieldsCount: { type: Number, default: 0 },
    totalTrackableFields: { type: Number, default: 0 },
    missingFields: { type: [String], default: [] },
    modelUsed: { type: String, default: 'unknown' },
    providerUsed: { type: String, default: 'unknown' },
    publishedSlug: { type: String, default: null },
    payload: { type: Schema.Types.Mixed, required: true },
    errorMessage: { type: String, default: null },
    createdBy: { type: String, required: true },
    createdAt: { type: String, required: true, index: true },
    updatedAt: { type: String, required: true },
  },
  { collection: 'ipo_ingestion_drafts', versionKey: false }
);

export const IngestionDraftModel =
  (mongoose.models.IngestionDraft as mongoose.Model<IngestionDraftDoc> | undefined) ??
  mongoose.model<IngestionDraftDoc>('IngestionDraft', ingestionDraftSchema);
