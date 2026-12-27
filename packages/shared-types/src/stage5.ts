export type DocumentProcessingStatus =
  | 'UPLOADED'
  | 'PROCESSING'
  | 'INDEXED'
  | 'PARTIALLY_PROCESSED'
  | 'NEEDS_REVIEW'
  | 'FAILED';

export type ResearchDocumentType =
  | 'RHP'
  | 'DRHP'
  | 'PROSPECTUS'
  | 'ANNUAL_REPORT'
  | 'FINANCIAL_STATEMENTS'
  | 'RESEARCH_PDF';

export interface ResearchDocumentRecord {
  id: string;
  ownerId: string;
  ipoSlug: string | null;
  companyName: string | null;
  documentType: ResearchDocumentType;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  processingStatus: DocumentProcessingStatus;
  extractionMethod: 'pypdf' | 'node-fallback' | 'pending';
  verificationStatus: 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';
  sourceUrl: string | null;
  documentDate: string | null;
  uploadedAt: string;
  processedAt: string | null;
  processingErrors: string[];
  chunkCount: number;
  injectionFlags: number;
}

export interface DocumentPageContent {
  documentId: string;
  pageNumber: number;
  totalPages: number;
  section: string;
  text: string;
  hasInjectionWarning: boolean;
}

export interface ResearchCitation {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number;
  section: string;
  chunkId: string;
  excerpt: string;
  sourceType: ResearchDocumentType;
  verificationStatus: 'VERIFIED' | 'PENDING_REVIEW' | 'UNVERIFIED';
  isValid: boolean;
}

export interface ResearchMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  citations: ResearchCitation[];
  evidenceStatus: 'GROUNDED_EVIDENCE' | 'LLM_SYNTHESIS' | 'NO_EVIDENCE' | 'PROVIDER_UNAVAILABLE';
  providerUsed: string | null;
  followUps: string[];
  safetyNotice?: string | null;
}

export interface ResearchConversation {
  id: string;
  ownerId: string;
  ipoSlug: string | null;
  title: string;
  messages: ResearchMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface AiRiskFinding {
  id: string;
  category:
    | 'BUSINESS'
    | 'FINANCIAL'
    | 'INDUSTRY'
    | 'REGULATORY'
    | 'LEGAL'
    | 'CUSTOMER_CONCENTRATION'
    | 'SUPPLIER_CONCENTRATION'
    | 'PROMOTER'
    | 'DEBT_LIQUIDITY'
    | 'OPERATIONAL'
    | 'GEOGRAPHIC'
    | 'TECHNOLOGY_CYBER';
  title: string;
  explanation: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  severityReason: string;
  isAnalyticalClassification: true;
  citation: ResearchCitation | null;
}

export interface ResearchReportSection {
  key: string;
  title: string;
  content: string;
  status: 'AVAILABLE' | 'PARTIAL' | 'UNAVAILABLE';
  isInterpretation: boolean;
  citations: ResearchCitation[];
}

export interface ResearchReportRecord {
  id: string;
  ownerId: string;
  ipoSlug: string;
  companyName: string;
  title: string;
  generatedAt: string;
  dataFreshness: string;
  providerUsed: string | null;
  disclaimer: string;
  sections: ResearchReportSection[];
  missingInformation: string[];
  sources: string[];
}

export interface AiProviderStatus {
  configured: boolean;
  provider: string;
  model: string | null;
  mode: 'LLM_ENABLED' | 'EVIDENCE_RETRIEVAL_ONLY';
  notice: string;
}
