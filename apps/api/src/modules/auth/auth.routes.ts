import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getDatabaseStatus } from '../../database/connection.js';
import { isTokenRevoked, revokeTokenJti } from '../../database/redis.js';
import { HttpErrors } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { isConfiguredAdminEmail } from '../rbac/authorization.middleware.js';
import {
  hashPassword,
  issueTokenPair,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from './auth.crypto.js';
import { UserModel } from './user.model.js';

interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: 'USER' | 'ADMIN';
  suspended: boolean;
  createdAt: string;
}

const memoryUsersByEmail = new Map<string, StoredUser>();
const memoryUsersById = new Map<string, StoredUser>();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

async function applyConfiguredAdminRole(user: StoredUser): Promise<StoredUser> {
  if (user.role === 'ADMIN' || !isConfiguredAdminEmail(user.email)) {
    return user;
  }
  const promoted: StoredUser = { ...user, role: 'ADMIN' };
  if (getDatabaseStatus().connected) {
    await UserModel.updateOne({ _id: user.id }, { $set: { role: 'ADMIN' } });
  } else {
    memoryUsersByEmail.set(promoted.email, promoted);
    memoryUsersById.set(promoted.id, promoted);
  }
  return promoted;
}

function toSafeUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
  };
}

async function findUserByEmail(email: string): Promise<StoredUser | null> {
  if (getDatabaseStatus().connected) {
    const doc = await UserModel.findOne({ email }).lean();
    if (!doc) return null;
    return {
      id: String(doc._id),
      email: doc.email,
      name: doc.name,
      passwordHash: doc.passwordHash,
      role: doc.role,
      suspended: Boolean(doc.suspended),
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    };
  }
  return memoryUsersByEmail.get(email) ?? null;
}

async function findUserById(id: string): Promise<StoredUser | null> {
  if (getDatabaseStatus().connected) {
    const doc = await UserModel.findById(id).lean();
    if (!doc) return null;
    return {
      id: String(doc._id),
      email: doc.email,
      name: doc.name,
      passwordHash: doc.passwordHash,
      role: doc.role,
      suspended: Boolean(doc.suspended),
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    };
  }
  return memoryUsersById.get(id) ?? null;
}

async function createUser(input: { name: string; email: string; password: string }): Promise<StoredUser> {
  const id = `usr-${crypto.randomUUID().slice(0, 12)}`;
  const passwordHash = hashPassword(input.password);
  const createdAt = new Date().toISOString();

  if (getDatabaseStatus().connected) {
    const doc = await UserModel.create({
      _id: id,
      email: input.email,
      name: input.name,
      passwordHash,
      role: 'USER',
      suspended: false,
    });
    return {
      id: String(doc._id),
      email: doc.email,
      name: doc.name,
      passwordHash: doc.passwordHash,
      role: doc.role,
      suspended: Boolean(doc.suspended),
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : createdAt,
    };
  }

  const user: StoredUser = {
    id,
    email: input.email,
    name: input.name,
    passwordHash,
    role: 'USER',
    suspended: false,
    createdAt,
  };
  memoryUsersByEmail.set(user.email, user);
  memoryUsersById.set(user.id, user);
  return user;
}

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Please try again later.' },
    meta: { timestamp: new Date().toISOString() },
  },
});

export const authRouter = Router();

authRouter.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      next(HttpErrors.badRequest(parsed.error.issues[0]?.message ?? 'Invalid registration data.', parsed.error.flatten()));
      return;
    }
    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      next(HttpErrors.conflict('An account with this email already exists.'));
      return;
    }
    // Never accept role from client — only server-configured ADMIN_EMAILS may become ADMIN
    const created = await createUser(parsed.data);
    const user = await applyConfiguredAdminRole(created);
    const tokens = issueTokenPair(user);
    sendSuccess(
      res,
      {
        user: toSafeUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      },
      201,
      { requestId: req.requestId }
    );
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      next(HttpErrors.badRequest(parsed.error.issues[0]?.message ?? 'Invalid login credentials.'));
      return;
    }
    const user = await findUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      next(HttpErrors.unauthorized('Invalid email or password.'));
      return;
    }
    if (user.suspended) {
      next(HttpErrors.forbidden('This account has been suspended. Contact support.'));
      return;
    }
    const effectiveUser = await applyConfiguredAdminRole(user);
    const tokens = issueTokenPair(effectiveUser);
    sendSuccess(
      res,
      {
        user: toSafeUser(effectiveUser),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      },
      200,
      { requestId: req.requestId }
    );
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) {
      next(HttpErrors.badRequest('Refresh token is required.'));
      return;
    }
    const claims = verifyRefreshToken(parsed.data.refreshToken);
    if (!claims || (await isTokenRevoked(claims.jti))) {
      next(HttpErrors.unauthorized('Invalid or expired refresh token.'));
      return;
    }
    const user = await findUserById(claims.sub);
    if (!user || user.suspended) {
      next(HttpErrors.unauthorized('Account unavailable.'));
      return;
    }
    await revokeTokenJti(claims.jti);
    const effectiveUser = await applyConfiguredAdminRole(user);
    const tokens = issueTokenPair(effectiveUser);
    sendSuccess(
      res,
      {
        user: toSafeUser(effectiveUser),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      },
      200,
      { requestId: req.requestId }
    );
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res) => {
  const token = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '';
  if (token) {
    const claims = verifyRefreshToken(token);
    if (claims) await revokeTokenJti(claims.jti);
  }
  sendSuccess(res, { loggedOut: true }, 200, { requestId: req.requestId });
});

authRouter.get('/me', async (req, res, next) => {
  try {
    const header = String(req.headers.authorization ?? '');
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      next(HttpErrors.unauthorized('Authorization Bearer token required.'));
      return;
    }
    const claims = verifyAccessToken(match[1]);
    if (!claims) {
      next(HttpErrors.unauthorized('Invalid or expired access token.'));
      return;
    }
    const user = await findUserById(claims.sub);
    if (!user || user.suspended) {
      next(HttpErrors.unauthorized('Account unavailable.'));
      return;
    }
    const effectiveUser = await applyConfiguredAdminRole(user);
    sendSuccess(res, toSafeUser(effectiveUser), 200, { requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
