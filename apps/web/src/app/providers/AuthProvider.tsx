import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getCachedUser());
  const [accessToken, setAccessToken] = useState<string | null>(() => getStoredAccessToken());
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredAccessToken()));

  const persistSession = (data: { user: AuthUser; accessToken: string; refreshToken: string }) => {
    setUser(data.user);
    setAccessToken(data.accessToken);
    saveCachedUser(data.user);
    try {
      window.localStorage.setItem(ACCESS_KEY, data.accessToken);
      window.localStorage.setItem(REFRESH_KEY, data.refreshToken);
    } catch {
      // ignore storage errors
    }
  };

  const clearSession = () => {
    setUser(null);
    setAccessToken(null);
    try {
      window.localStorage.removeItem(ACCESS_KEY);
      window.localStorage.removeItem(REFRESH_KEY);
      window.localStorage.removeItem(USER_CACHE_KEY);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const token = getStoredAccessToken();
    if (!token) {
      setLoading(false);
      return;
    }
    fetch(`${API_CONFIG.baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success && json.data) {
          const verified = json.data as AuthUser;
          setUser(verified);
          saveCachedUser(verified);
        } else {
          // Try refresh once
          const rt = window.localStorage.getItem(REFRESH_KEY);
          if (!rt) {
            clearSession();
            return;
          }
          const rf = await fetch(`${API_CONFIG.baseUrl}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: rt }),
          });
          const rj = await rf.json().catch(() => null);
          if (rf.ok && rj?.success && rj.data) persistSession(rj.data);
          else clearSession();
        }
      })
      .catch(() => {
        // Keep token intact on transient network failure
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch(`${API_CONFIG.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new ApiClientError(res.status, json?.error?.code ?? 'LOGIN_FAILED', json?.error?.message ?? 'Unable to sign in.');
    }
    persistSession(json.data);
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const res = await fetch(`${API_CONFIG.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new ApiClientError(res.status, json?.error?.code ?? 'REGISTER_FAILED', json?.error?.message ?? 'Unable to create account.');
    }
    persistSession(json.data);
  }, []);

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
  }, []);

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
