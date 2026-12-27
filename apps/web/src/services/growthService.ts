import type {
  ApiSuccessResponse,
  ArticleCategory,
  ArticleRevision,
  ArticleStatus,
  EducationalArticle,
  FeedbackCategory,
  FeedbackStatus,
  FeedbackTicket,
  GrowthOverviewResponse,
  MethodologyDocument,
  UserOnboardingState,
} from '@ipovista/shared-types';
import { API_CONFIG, ApiClientError } from '../lib/apiClient';
import { getAdminAuthHeaders } from './adminService';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiClientError(
      response.status,
      payload?.error?.code ?? 'REQUEST_ERROR',
      payload?.error?.message ?? `Request failed with HTTP ${response.status}`
    );
  }
  return payload as T;
}

function adminHeaders() {
  return getAdminAuthHeaders();
}

export function fetchArticles(params?: { category?: ArticleCategory; search?: string }) {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.search) qs.set('search', params.search);
  const tail = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<ApiSuccessResponse<EducationalArticle[]>>(`/content/articles${tail}`);
}

export function fetchArticleBySlug(slug: string) {
  return apiFetch<ApiSuccessResponse<EducationalArticle>>(`/content/articles/${encodeURIComponent(slug)}`);
}

export function fetchMethodology() {
  return apiFetch<ApiSuccessResponse<MethodologyDocument>>('/methodology');
}

export function fetchOnboarding() {
  return apiFetch<ApiSuccessResponse<UserOnboardingState>>('/users/onboarding');
}

export function updateOnboarding(payload: Partial<Omit<UserOnboardingState, 'userId' | 'updatedAt'>>) {
  return apiFetch<ApiSuccessResponse<UserOnboardingState>>('/users/onboarding', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function submitFeedback(payload: {
  category: FeedbackCategory;
  description: string;
  relatedPath?: string | null;
  relatedIpoSlug?: string | null;
}) {
  return apiFetch<ApiSuccessResponse<FeedbackTicket>>('/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Admin growth, content, and feedback endpoints
export function fetchAdminGrowthOverview() {
  return apiFetch<ApiSuccessResponse<GrowthOverviewResponse>>('/admin/growth/overview', {
    headers: adminHeaders(),
  });
}

export function fetchAdminArticles(status?: ArticleStatus) {
  const qs = status ? `?status=${status}` : '';
  return apiFetch<ApiSuccessResponse<EducationalArticle[]>>(`/admin/content/articles${qs}`, {
    headers: adminHeaders(),
  });
}

export function createAdminArticle(payload: {
  slug: string;
  title: string;
  summary: string;
  category: ArticleCategory;
  bodySections: Array<{ heading: string; paragraphs: string[] }>;
  authorName?: string;
}) {
  return apiFetch<ApiSuccessResponse<EducationalArticle>>('/admin/content/articles', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
}

export function reviewAdminArticle(id: string, action: 'SUBMIT_FOR_REVIEW' | 'REQUEST_CHANGES' | 'ARCHIVE', note?: string) {
  return apiFetch<ApiSuccessResponse<EducationalArticle>>(`/admin/content/articles/${id}/review`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ action, note }),
  });
}

export function publishAdminArticle(id: string) {
  return apiFetch<ApiSuccessResponse<EducationalArticle>>(`/admin/content/articles/${id}/publish`, {
    method: 'POST',
    headers: adminHeaders(),
  });
}

export function fetchAdminArticleRevisions(id: string) {
  return apiFetch<ApiSuccessResponse<ArticleRevision[]>>(`/admin/content/articles/${id}/revisions`, {
    headers: adminHeaders(),
  });
}

export function fetchAdminFeedback(status?: FeedbackStatus) {
  const qs = status ? `?status=${status}` : '';
  return apiFetch<ApiSuccessResponse<FeedbackTicket[]>>(`/admin/feedback${qs}`, {
    headers: adminHeaders(),
  });
}

export function updateAdminFeedback(id: string, payload: { status: FeedbackStatus; adminNote?: string | null }) {
  return apiFetch<ApiSuccessResponse<FeedbackTicket>>(`/admin/feedback/${id}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
}
