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

export async function apiGet<T>(path: string, callerSignal?: AbortSignal): Promise<ApiSuccessResponse<T>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiClientError(0, 'OFFLINE', 'You appear to be offline. Check your connection and retry.');
  }

  const token = getAccessToken();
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

export const API_CONFIG = {
  baseUrl: API_BASE_URL,
  socketUrl: (import.meta.env?.VITE_SOCKET_URL as string | undefined) || undefined,
} as const;
