import crypto from 'node:crypto';
import { env } from '../../config/env.js';

const EPHEMERAL_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_REFRESH_SECRET = crypto.randomBytes(32).toString('hex');

if (env.NODE_ENV === 'production' && (!env.JWT_ACCESS_SECRET || !env.JWT_REFRESH_SECRET)) {
  console.warn(
    '[auth] JWT_ACCESS_SECRET / JWT_REFRESH_SECRET not set; using ephemeral per-process secrets. ' +
      'Set strong 32+ char secrets in Render Environment Variables so sessions survive restarts.'
  );
}

const ACCESS_SECRET = env.JWT_ACCESS_SECRET || EPHEMERAL_ACCESS_SECRET;
const REFRESH_SECRET = env.JWT_REFRESH_SECRET || EPHEMERAL_REFRESH_SECRET;

export interface JwtClaims {
  sub: string;
  email: string;
  name: string;
  role: 'USER' | 'ADMIN';
  typ: 'access' | 'refresh';
  jti: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const padded = input.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(claims: JwtClaims, secret: string): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify(claims));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return `${header}.${payload}.${sig}`;
}

function verifyToken(token: string, secret: string, expectedType: 'access' | 'refresh'): JwtClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const claims = JSON.parse(base64UrlDecode(payload)) as JwtClaims;
    if (claims.typ !== expectedType) return null;
    if (typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function issueTokenPair(user: { id: string; email: string; name: string; role: 'USER' | 'ADMIN' }) {
  const now = Math.floor(Date.now() / 1000);
  const accessClaims: JwtClaims = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    typ: 'access',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + env.JWT_ACCESS_EXPIRES_IN_SECONDS,
  };
  const refreshClaims: JwtClaims = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    typ: 'refresh',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + env.JWT_REFRESH_EXPIRES_IN_SECONDS,
  };
  return {
    accessToken: signToken(accessClaims, ACCESS_SECRET),
    refreshToken: signToken(refreshClaims, REFRESH_SECRET),
    expiresIn: env.JWT_ACCESS_EXPIRES_IN_SECONDS,
    refreshJti: refreshClaims.jti,
  };
}

export function verifyAccessToken(token: string): JwtClaims | null {
  return verifyToken(token, ACCESS_SECRET, 'access');
}

export function verifyRefreshToken(token: string): JwtClaims | null {
  return verifyToken(token, REFRESH_SECRET, 'refresh');
}
