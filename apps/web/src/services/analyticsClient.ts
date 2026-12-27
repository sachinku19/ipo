import type { ProductEventName } from '@ipovista/shared-types';
import { sanitizeClientMetadata } from '../lib/seo';
import { API_CONFIG } from '../lib/apiClient';

export { sanitizeClientMetadata };

const CONSENT_KEY = 'ipovista_analytics_consent';
const SESSION_KEY = 'ipovista_session_id';

export function getAnalyticsConsent(): 'granted' | 'denied' | 'unset' {
  if (typeof window === 'undefined') return 'unset';
  const raw = window.localStorage.getItem(CONSENT_KEY);
  if (raw === 'granted' || raw === 'denied') return raw;
  return 'unset';
}

export function setAnalyticsConsent(value: 'granted' | 'denied'): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CONSENT_KEY, value);
}

function getSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session';
  let id = window.sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = `sess-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

export async function trackEvent(
  eventName: ProductEventName,
  options?: {
    ipoSlug?: string;
    pagePath?: string;
    dedupeKey?: string;
    metadata?: Record<string, string | number | boolean>;
  }
): Promise<void> {
  // Respect explicit opt-out; first-party minimal events send only when not denied
  if (getAnalyticsConsent() === 'denied') return;

  try {
    const referrer = typeof document !== 'undefined' && document.referrer
      ? (() => {
          try {
            return new URL(document.referrer).hostname;
          } catch {
            return 'direct';
          }
        })()
      : 'direct';

    await fetch(`${API_CONFIG.baseUrl}/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        eventName,
        sessionId: getSessionId(),
        pagePath: options?.pagePath ?? (typeof window !== 'undefined' ? window.location.pathname : null),
        ipoSlug: options?.ipoSlug ?? null,
        referrerSource: referrer,
        dedupeKey: options?.dedupeKey,
        metadata: sanitizeClientMetadata(options?.metadata),
      }),
    });
  } catch {
    // Analytics must never break user flows
  }
}
