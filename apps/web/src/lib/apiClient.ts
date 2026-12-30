import type { ApiSuccessResponse } from '@ipovista/shared-types';

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';
const DEFAULT_TIMEOUT_MS = 18_000;
const COLD_START_THRESHOLD_MS = 3_500;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [600, 1400];

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Tracks slow active requests to surface a calm Render Free cold-start indicator
let activeSlowCount = 0;
const slowListeners = new Set<(slow: boolean) => void>();

function notifySlowListeners() {
  const isSlow = activeSlowCount > 0;
  for (const listener of slowListeners) {
    listener(isSlow);
  }
}

export function subscribeSlowBackend(listener: (slow: boolean) => void): () => void {
  slowListeners.add(listener);
  listener(activeSlowCount > 0);
  return () => {
    slowListeners.delete(listener);
  };
}

function combineSignals(callerSignal: AbortSignal | undefined, timeoutMs: number): {
  signal: AbortSignal;
  timedOut: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let didTimeout = false;

  const timer = window.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    timedOut: () => didTimeout,
    cleanup: () => {
      window.clearTimeout(timer);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    },
  };
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function getAccessToken(): string | null {
  try {
    return window.localStorage.getItem('ipovista_access_token');
  } catch {
    return null;
  }
}

let inFlightClientRefresh: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (inFlightClientRefresh) return inFlightClientRefresh;
  inFlightClientRefresh = (async () => {
    let rt: string | null = null;
    try {
      rt = window.localStorage.getItem('ipovista_refresh_token');
    } catch {
      return null;
    }
    if (!rt) return null;

    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json.data?.accessToken && json.data?.refreshToken) {
      try {
        window.localStorage.setItem('ipovista_access_token', json.data.accessToken);
        window.localStorage.setItem('ipovista_refresh_token', json.data.refreshToken);
        if (json.data.user) {
          window.localStorage.setItem('ipovista_user_cache', JSON.stringify(json.data.user));
        }
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent('ipovista:token-refreshed', { detail: json.data }));
      return json.data.accessToken as string;
    }
    return null;
  })().catch(() => null);

  try {
    return await inFlightClientRefresh;
  } finally {
    inFlightClientRefresh = null;
  }
}

export async function apiGet<T>(path: string, callerSignal?: AbortSignal): Promise<ApiSuccessResponse<T>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiClientError(0, 'OFFLINE', 'You appear to be offline. Check your connection and retry.');
  }

  let token = getAccessToken();
  let didRefresh = false;
  let markedSlow = false;
  const slowTimer = window.setTimeout(() => {
    markedSlow = true;
    activeSlowCount += 1;
    notifySlowListeners();
  }, COLD_START_THRESHOLD_MS);

  try {
    let lastError: unknown;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
      const { signal, timedOut, cleanup } = combineSignals(callerSignal, DEFAULT_TIMEOUT_MS);
      try {
        const response = await fetch(`${API_BASE_URL}${path}`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal,
        });

        const payload = await response.json().catch(() => null);
        if (response.status === 401 && token && !didRefresh) {
          didRefresh = true;
          cleanup();
          const refreshed = await tryRefreshAccessToken();
          if (refreshed) {
            token = refreshed;
            attempt -= 1;
            continue;
          }
        }
        if (!response.ok || !payload?.success) {
          const err = new ApiClientError(
            response.status,
            payload?.error?.code ?? 'REQUEST_ERROR',
            payload?.error?.message ?? `Request failed with HTTP ${response.status}`
          );
          if (RETRYABLE_STATUSES.has(response.status) && attempt < RETRY_DELAYS_MS.length) {
            lastError = err;
            cleanup();
            await sleepWithAbort(RETRY_DELAYS_MS[attempt], callerSignal);
            continue;
          }
          throw err;
        }
        return payload as ApiSuccessResponse<T>;
      } catch (err) {
        if (callerSignal?.aborted) {
          throw err;
        }
        if (timedOut()) {
          lastError = new ApiClientError(
            504,
            'TIMEOUT',
            'Server is taking longer than expected (it may be waking up). Please retry.'
          );
          break;
        }
        if (err instanceof ApiClientError) {
          throw err;
        }
        // Transient network error — retry with exponential backoff
        lastError = new ApiClientError(
          0,
          'NETWORK_ERROR',
          'Unable to reach the server. Check your connection and try again.'
        );
        if (attempt < RETRY_DELAYS_MS.length) {
          cleanup();
          await sleepWithAbort(RETRY_DELAYS_MS[attempt], callerSignal);
          continue;
        }
      } finally {
        cleanup();
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new ApiClientError(0, 'NETWORK_ERROR', 'Unable to reach the server.');
  } finally {
    window.clearTimeout(slowTimer);
    if (markedSlow) {
      activeSlowCount = Math.max(0, activeSlowCount - 1);
      notifySlowListeners();
    }
  }
}

export async function apiMutate<T>(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown
): Promise<ApiSuccessResponse<T>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiClientError(0, 'OFFLINE', 'You appear to be offline. Check your connection and retry.');
  }

  let token = getAccessToken();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { signal, timedOut, cleanup } = combineSignals(undefined, DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal,
      });

      const payload = await response.json().catch(() => null);
      if (response.status === 401 && token && attempt === 0) {
        cleanup();
        const refreshed = await tryRefreshAccessToken();
        if (refreshed) {
          token = refreshed;
          continue;
        }
      }

      if (!response.ok || !payload?.success) {
        throw new ApiClientError(
          response.status,
          payload?.error?.code ?? 'REQUEST_ERROR',
          payload?.error?.message ?? `Request failed (${response.status})`
        );
      }
      return payload as ApiSuccessResponse<T>;
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      if (timedOut()) {
        throw new ApiClientError(504, 'TIMEOUT', 'Server took too long to respond. Please retry.');
      }
      throw new ApiClientError(0, 'NETWORK_ERROR', 'Unable to reach the server. Check your connection and retry.');
    } finally {
      cleanup();
    }
  }
  throw new ApiClientError(401, 'UNAUTHORIZED', 'Session expired. Please sign in again.');
}

export const API_CONFIG = {
  baseUrl: API_BASE_URL,
  socketUrl: (import.meta.env?.VITE_SOCKET_URL as string | undefined) || undefined,
} as const;
