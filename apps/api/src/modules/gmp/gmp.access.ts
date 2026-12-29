import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/apiError.js';

const TOKEN_TTL_SECONDS = 12 * 3600; // 12h session unlock
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60_000; // 15-minute cooldown after 5 wrong attempts

// Ephemeral fallback if GMP_ACCESS_CODE is rotated or server boots without explicit signing key
const FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

interface AttemptRecord {
  failures: number;
  lockedUntil: number;
}

const attemptStore = new Map<string, AttemptRecord>();

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function getSigningKey(): string {
  // Derive deterministic HMAC key from JWT_ACCESS_SECRET + code hash so tokens survive Render restarts
  // and automatically revoke whenever GMP_ACCESS_CODE changes.
  const base = env.JWT_ACCESS_SECRET || env.MONGODB_URI || FALLBACK_KEY;
  return crypto
    .createHmac('sha256', base)
    .update(`gmp-access-v1:${env.GMP_ACCESS_CODE}`)
    .digest('hex');
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replaceAll('-', '+').replaceAll('_', '/');
  return Buffer.from(padded + '='.repeat((4 - (padded.length % 4)) % 4), 'base64').toString('utf8');
}

function getClientKey(req: Request): string {
  return req.ip || String(req.headers['x-forwarded-for'] ?? 'unknown').split(',')[0].trim() || 'unknown';
}

export function isGmpProtectionEnabled(): boolean {
  return Boolean(env.GMP_ACCESS_CODE && env.GMP_ACCESS_CODE.trim().length > 0);
}

export function verifyGmpCode(submittedCode: string, req: Request): { ok: true; token: string; expiresIn: number } | { ok: false; status: number; message: string } {
  if (!isGmpProtectionEnabled()) {
    return { ok: true, token: issueGmpUnlockToken(), expiresIn: TOKEN_TTL_SECONDS };
  }

  const key = getClientKey(req);
  const nowMs = Date.now();
  const record = attemptStore.get(key);

  if (record && record.lockedUntil > nowMs) {
    const minsLeft = Math.max(1, Math.ceil((record.lockedUntil - nowMs) / 60_000));
    return {
      ok: false,
      status: 429,
      message: `Too many wrong attempts. Locked for ${minsLeft} min${minsLeft === 1 ? '' : 's'}.`,
    };
  }

  const expectedHash = sha256(env.GMP_ACCESS_CODE.trim());
  const submittedHash = sha256(submittedCode.trim());
  const matched =
    expectedHash.length === submittedHash.length &&
    crypto.timingSafeEqual(expectedHash, submittedHash);

  if (!matched) {
    const failures = (record?.lockedUntil && record.lockedUntil <= nowMs ? 0 : record?.failures ?? 0) + 1;
    if (failures >= MAX_FAILED_ATTEMPTS) {
      attemptStore.set(key, { failures, lockedUntil: nowMs + LOCKOUT_MS });
      return {
        ok: false,
        status: 429,
        message: 'Too many wrong attempts. Access temporarily locked for 15 minutes.',
      };
    }
    attemptStore.set(key, { failures, lockedUntil: 0 });
    const remaining = MAX_FAILED_ATTEMPTS - failures;
    return {
      ok: false,
      status: 401,
      message: `Invalid access code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    };
  }

  attemptStore.delete(key);
  return {
    ok: true,
    token: issueGmpUnlockToken(),
    expiresIn: TOKEN_TTL_SECONDS,
  };
}

export function issueGmpUnlockToken(): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      purpose: 'gmp-access',
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    })
  );
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payload)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return `${payload}.${sig}`;
}

export function verifyGmpUnlockToken(token: string | undefined): boolean {
  if (!isGmpProtectionEnabled()) return true;
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payload)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(base64UrlDecode(payload)) as { purpose?: string; exp?: number };
    if (parsed.purpose !== 'gmp-access') return false;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export function getTokenFromRequest(req: Request): string | undefined {
  const raw = req.headers['x-gmp-token'];
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  return undefined;
}

export function requireGmpAccess(req: Request, res: Response, next: NextFunction): void {
  // Always prevent proxy/browser caching and search engine indexing for protected GMP data
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (!isGmpProtectionEnabled()) {
    next();
    return;
  }
  const token = getTokenFromRequest(req);
  if (!verifyGmpUnlockToken(token)) {
    next(new AppError(401, 'GMP_LOCKED', 'GMP section is locked. Enter the access code to view.'));
    return;
  }
  next();
}
