import type { ApiSuccessResponse } from '@ipovista/shared-types';

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<ApiSuccessResponse<T>> {
  let token: string | null = null;
  try {
    token = window.localStorage.getItem('ipovista_access_token');
  } catch {
    token = null;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiClientError(
      response.status,
      payload?.error?.code ?? 'REQUEST_ERROR',
      payload?.error?.message ?? `Request failed with HTTP ${response.status}`
    );
  }
  return payload as ApiSuccessResponse<T>;
}

export const API_CONFIG = {
  baseUrl: API_BASE_URL,
  socketUrl: (import.meta.env?.VITE_SOCKET_URL as string | undefined) || undefined,
} as const;
