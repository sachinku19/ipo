import type {
  AiProviderStatus,
  AiRiskFinding,
  ApiSuccessResponse,
  DocumentPageContent,
  ResearchConversation,
  ResearchDocumentRecord,
  ResearchDocumentType,
  ResearchMessage,
  ResearchReportRecord,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError, apiGet } from '../lib/apiClient';

async function apiMutate<T>(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<ApiSuccessResponse<T>> {
  let token: string | null = null;
  try {
    token = window.localStorage.getItem('ipovista_access_token');
  } catch {
    token = null;
  }
  const res = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? 'REQUEST_ERROR',
      json?.error?.message ?? `Request failed with HTTP ${res.status}`
    );
  }
  return json as ApiSuccessResponse<T>;
}

export function fetchAiStatus() {
  return apiGet<AiProviderStatus>('/ai-research/status');
}

export function fetchDocuments(ipoSlug?: string) {
  const qs = ipoSlug ? `?ipoSlug=${encodeURIComponent(ipoSlug)}` : '';
  return apiGet<ResearchDocumentRecord[]>(`/documents${qs}`);
}

export function fetchDocumentPage(documentId: string, page: number) {
  return apiGet<DocumentPageContent>(`/documents/${encodeURIComponent(documentId)}/pages/${page}`);
}

export function uploadResearchPdf(payload: {
  filename: string;
  mimeType: string;
  contentBase64: string;
  ipoSlug?: string | null;
  companyName?: string | null;
  documentType: ResearchDocumentType;
}) {
  return apiMutate<ResearchDocumentRecord>('POST', '/documents/upload', payload);
}

export function deleteResearchDocument(documentId: string) {
  return apiMutate<{ deleted: boolean }>('DELETE', `/documents/${encodeURIComponent(documentId)}`);
}

export function sendAiChat(payload: {
  question: string;
  ipoSlug?: string | null;
  conversationId?: string | null;
}) {
  return apiMutate<{ conversation: ResearchConversation; reply: ResearchMessage }>(
    'POST',
    '/ai-research/chat',
    payload
  );
}

export function fetchConversations() {
  return apiGet<ResearchConversation[]>('/ai-research/conversations');
}

export function deleteConversation(id: string) {
  return apiMutate<{ deleted: boolean }>('DELETE', `/ai-research/conversations/${encodeURIComponent(id)}`);
}

export function fetchIpoRisks(ipoSlug: string) {
  return apiMutate<AiRiskFinding[]>('POST', `/ai-research/${encodeURIComponent(ipoSlug)}/risks`, {});
}

export function fetchReports() {
  return apiGet<ResearchReportRecord[]>('/research-reports');
}

export function generateReport(ipoSlug: string, title?: string) {
  return apiMutate<ResearchReportRecord>('POST', '/research-reports', { ipoSlug, title });
}

export function deleteReport(id: string) {
  return apiMutate<{ deleted: boolean }>('DELETE', `/research-reports/${encodeURIComponent(id)}`);
}
