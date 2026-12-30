import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { API_CONFIG, ApiClientError } from '../../lib/apiClient';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const ACCESS_KEY = 'ipovista_access_token';
const REFRESH_KEY = 'ipovista_refresh_token';
const USER_CACHE_KEY = 'ipovista_user_cache';

const AuthContext = createContext<AuthContextValue | null>(null);

// Shared promise deduplicates concurrent refresh calls (prevents StrictMode/multi-request rotation races)
let inFlightRefresh: Promise<{ user: AuthUser; accessToken: string; refreshToken: string } | null> | null = null;

export function getStoredAccessToken(): string | null {
  try {
    return window.localStorage.getItem(ACCESS_KEY);
  } catch {
    return null;
  }
}

function getCachedUser(): AuthUser | null {
  try {
    if (!window.localStorage.getItem(ACCESS_KEY)) return null;
    const raw = window.localStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed?.id || !parsed?.email || !parsed?.name || !parsed?.role) return null;
    return parsed as AuthUser;
  } catch {
    return null;
  }
}

function saveCachedUser(user: AuthUser) {
  try {
    window.localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

function readJwtExpMs(token: string | null): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replaceAll('-', '+').replaceAll('_', '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as { exp?: number };
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

async function performTokenRefresh(): Promise<{ user: AuthUser; accessToken: string; refreshToken: string } | null> {
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    let rt: string | null = null;
    try {
      rt = window.localStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
    if (!rt) return null;

    const rf = await fetch(`${API_CONFIG.baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    const rj = await rf.json().catch(() => null);
    if (rf.ok && rj?.success && rj.data) {
      return rj.data as { user: AuthUser; accessToken: string; refreshToken: string };
    }
    if (rf.status === 401 || rf.status === 403) {
      return null;
    }
    // On transient 5xx, signal caller not to wipe session by throwing
    throw new Error(`Refresh temporarily unavailable (${rf.status})`);
  })();

  try {
    return await inFlightRefresh;
  } finally {
    inFlightRefresh = null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getCachedUser());
  const [accessToken, setAccessToken] = useState<string | null>(() => getStoredAccessToken());
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredAccessToken()));
  const timerRef = useRef<number | null>(null);

  const persistSession = useCallback((data: { user: AuthUser; accessToken: string; refreshToken: string }) => {
    setUser(data.user);
    setAccessToken(data.accessToken);
    saveCachedUser(data.user);
    try {
      window.localStorage.setItem(ACCESS_KEY, data.accessToken);
      window.localStorage.setItem(REFRESH_KEY, data.refreshToken);
    } catch {
      // ignore storage errors
    }
  }, []);

  const clearSession = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    try {
      window.localStorage.removeItem(ACCESS_KEY);
      window.localStorage.removeItem(REFRESH_KEY);
      window.localStorage.removeItem(USER_CACHE_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Verify session on boot (deduplicated silent refresh if access token expired)
  useEffect(() => {
    let active = true;
    const token = getStoredAccessToken();
    if (!token) {
      setLoading(false);
      return;
    }

    const expMs = readJwtExpMs(token);
    const shouldRefreshFirst = expMs !== null && expMs - Date.now() < 60_000;

    const verify = async () => {
      try {
        if (shouldRefreshFirst) {
          const refreshed = await performTokenRefresh();
          if (!active) return;
          if (refreshed) persistSession(refreshed);
          else clearSession();
          return;
        }

        const res = await fetch(`${API_CONFIG.baseUrl}/auth/me`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
        const json = await res.json().catch(() => null);
        if (!active) return;

        if (res.ok && json?.success && json.data) {
          const verified = json.data as AuthUser;
          setUser(verified);
          saveCachedUser(verified);
          return;
        }

        if (res.status === 401 || res.status === 403) {
          const refreshed = await performTokenRefresh();
          if (!active) return;
          if (refreshed) persistSession(refreshed);
          else clearSession();
        }
      } catch {
        // Keep session intact on transient network or server wake-up errors
      } finally {
        if (active) setLoading(false);
      }
    };

    void verify();
    return () => {
      active = false;
    };
  }, [clearSession, persistSession]);

  // Proactive silent refresh 5 minutes before access token expires (keeps user signed in seamlessly)
  useEffect(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!accessToken) return;

    const expMs = readJwtExpMs(accessToken);
    if (!expMs) return;

    const delayMs = Math.max(30_000, expMs - Date.now() - 5 * 60_000);
    timerRef.current = window.setTimeout(async () => {
      try {
        const refreshed = await performTokenRefresh();
        if (refreshed) persistSession(refreshed);
      } catch {
        // Will retry on next navigation or mount
      }
    }, delayMs);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [accessToken, persistSession]);

  // Sync login / logout / token rotation across open browser tabs & silent API refreshes
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACCESS_KEY) {
        setAccessToken(e.newValue);
        if (!e.newValue) setUser(null);
        else setUser(getCachedUser());
      } else if (e.key === USER_CACHE_KEY && e.newValue) {
        setUser(getCachedUser());
      }
    };
    const onRefreshed = (e: Event) => {
      const detail = (e as CustomEvent<{ user?: AuthUser; accessToken?: string }>).detail;
      if (detail?.accessToken) setAccessToken(detail.accessToken);
      if (detail?.user) setUser(detail.user);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('ipovista:token-refreshed', onRefreshed);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('ipovista:token-refreshed', onRefreshed);
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await fetch(`${API_CONFIG.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new ApiClientError(
          res.status,
          json?.error?.code ?? 'LOGIN_FAILED',
          json?.error?.message ?? 'Unable to sign in.'
        );
      }
      persistSession(json.data);
    },
    [persistSession]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await fetch(`${API_CONFIG.baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new ApiClientError(
          res.status,
          json?.error?.code ?? 'REGISTER_FAILED',
          json?.error?.message ?? 'Unable to create account.'
        );
      }
      persistSession(json.data);
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    const rt = window.localStorage.getItem(REFRESH_KEY);
    clearSession();
    if (rt) {
      await fetch(`${API_CONFIG.baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      }).catch(() => undefined);
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, accessToken, loading, login, register, logout }),
    [user, accessToken, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
