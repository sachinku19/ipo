import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export interface RedisConnectionStatus {
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'disconnected' | 'not_configured';
}

export const IPO_LIST_CACHE_KEY = 'ipovista:ipos:all';
const REVOKED_JTI_PREFIX = 'ipovista:revoked-jti:';
const memoryRevokedJtis = new Set<string>();

let client: Redis | null = null;
let lastErrorMsg = '';
let lastErrorLoggedAt = 0;

function logRedisWarning(msg: string) {
  const now = Date.now();
  if (msg !== lastErrorMsg || now - lastErrorLoggedAt > 30_000) {
    lastErrorMsg = msg;
    lastErrorLoggedAt = now;
    console.warn(`[redis] ${msg}`);
  }
}

function getClient(): Redis | null {
  if (!env.REDIS_URL) return null;
  if (client) return client;

  const trimmed = env.REDIS_URL.trim().replace(/^['"]|['"]$/g, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
    if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
      throw new Error(`Unsupported protocol "${parsed.protocol}"`);
    }
  } catch {
    logRedisWarning(
      'REDIS_URL is invalid (expected rediss://user:pass@host:port, not a redis-cli command); running with in-memory fallback.'
    );
    return null;
  }

  try {
    // Upstash Redis endpoints (*.upstash.io) strictly require TLS even if REDIS_URL uses redis://
    const useTls = parsed.protocol === 'rediss:' || parsed.hostname.endsWith('.upstash.io');
    console.info(
      `[redis] Initializing ${parsed.hostname}:${parsed.port || '6379'} (protocol=${parsed.protocol}, tls=${useTls}, user=${parsed.username || 'none'}, passSet=${parsed.password.length > 0})`
    );
    client = new Redis(trimmed, {
      lazyConnect: true,
      enableReadyCheck: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 8000,
      family: 0,
      ...(useTls ? { tls: { servername: parsed.hostname } } : {}),
      retryStrategy: (times: number) => (times > 5 ? null : Math.min(times * 500, 3000)),
    });

    client.on('ready', () => {
      lastErrorMsg = '';
      console.info(`[redis] Ready (${parsed.hostname}:${parsed.port || '6379'}).`);
    });

    client.on('error', (err: Error) => {
      // Never print REDIS_URL or credentials in error logs
      logRedisWarning(`connection error (${parsed.hostname}): ${err.message}`);
    });

    return client;
  } catch (err) {
    logRedisWarning(`client init failed (fallback active): ${err instanceof Error ? err.message : 'invalid config'}`);
    client = null;
    return null;
  }
}

export function getRedisStatus(): RedisConnectionStatus {
  if (!env.REDIS_URL) {
    return { configured: false, connected: false, status: 'not_configured' };
  }
  const connected = Boolean(client && client.status === 'ready');
  return {
    configured: true,
    connected,
    status: connected ? 'connected' : 'disconnected',
  };
}

export async function connectRedis(): Promise<void> {
  if (!env.REDIS_URL) {
    console.info('[redis] REDIS_URL not set; running with in-memory fallback.');
    return;
  }
  const redis = getClient();
  if (!redis) {
    return;
  }
  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const pong = await redis.ping();
    if (pong === 'PONG') {
      console.info('[redis] Connected successfully.');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'error';
    const hint =
      msg === 'Connection is closed.'
        ? ' Server closed socket during handshake (usually mismatched password, or TLS mismatch).'
        : '';
    logRedisWarning(`startup connection skipped (fallback active): ${msg}${hint}`);
  }
}

export async function disconnectRedis(): Promise<void> {
  if (!client) return;
  const active = client;
  client = null;
  try {
    await active.quit();
  } catch {
    active.disconnect();
  }
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  if (!client || client.status !== 'ready') return null;
  try {
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logRedisWarning(`GET failed for ${key}: ${err instanceof Error ? err.message : 'error'}`);
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  if (!client || client.status !== 'ready') return;
  try {
    await client.set(key, JSON.stringify(value), 'EX', Math.max(1, Math.floor(ttlSeconds)));
  } catch (err) {
    logRedisWarning(`SET failed for ${key}: ${err instanceof Error ? err.message : 'error'}`);
  }
}

export async function cacheDelete(...keys: string[]): Promise<void> {
  if (!client || client.status !== 'ready' || keys.length === 0) return;
  try {
    await client.del(...keys);
  } catch (err) {
    logRedisWarning(`DEL failed: ${err instanceof Error ? err.message : 'error'}`);
  }
}

const invalidationListeners = new Set<() => void>();

export function onIpoCacheInvalidate(cb: () => void): void {
  invalidationListeners.add(cb);
}

export async function invalidateIpoCache(): Promise<void> {
  for (const cb of invalidationListeners) {
    try {
      cb();
    } catch {
      // Never block cache invalidation on listener error
    }
  }
  await cacheDelete(IPO_LIST_CACHE_KEY);
}

export async function revokeTokenJti(jti: string, ttlSeconds = env.JWT_REFRESH_EXPIRES_IN_SECONDS): Promise<void> {
  memoryRevokedJtis.add(jti);
  if (!client || client.status !== 'ready') return;
  try {
    await client.set(`${REVOKED_JTI_PREFIX}${jti}`, '1', 'EX', Math.max(60, Math.floor(ttlSeconds)));
  } catch (err) {
    logRedisWarning(`token revocation sync failed: ${err instanceof Error ? err.message : 'error'}`);
  }
}

export async function isTokenRevoked(jti: string): Promise<boolean> {
  if (memoryRevokedJtis.has(jti)) return true;
  if (!client || client.status !== 'ready') return false;
  try {
    const val = await client.get(`${REVOKED_JTI_PREFIX}${jti}`);
    return val === '1';
  } catch (err) {
    logRedisWarning(`token revocation check failed: ${err instanceof Error ? err.message : 'error'}`);
    return false;
  }
}
