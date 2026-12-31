import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  getInternalUserById,
  ROLE_LEVEL,
  toPublicUser,
  type UserDto,
  type UserRole,
} from './db.js';

export interface AuthenticatedRequest extends Request {
  authUser?: UserDto;
  authTokenJti?: string;
  authTokenExp?: number;
}

export interface TokenPayload {
  sub: string;
  role: UserRole;
  jti: string;
  tv: number;
  exp?: number;
}

export interface RateLimitOptions {
  enabled?: boolean;
  windowMs?: number;
  maxRequests?: number;
}

export interface AuthService {
  signToken(user: { id: number; role: UserRole; tokenVersion: number }): string;
  verifyToken(token: string): TokenPayload | null;
  revokeToken(jti: string, expUnixSec?: number): void;
  revokeAllUserTokens(userId: number): void;
  requireAuth: RequestHandler;
  optionalAuth: RequestHandler;
  requireRole(minRole: UserRole): RequestHandler;
}

export function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) {
    if (process.env.NODE_ENV === 'production' && secret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters in production.');
    }
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is required in production.');
  }
  console.warn('[auth] JWT_SECRET not set; using development fallback secret.');
  return 'icelegends-dev-only-secret-change-in-production';
}

export function createRateLimiter(options: RateLimitOptions = {}): RequestHandler {
  const enabled = options.enabled ?? true;
  const windowMs = options.windowMs ?? 60_000;
  const maxRequests = options.maxRequests ?? 20;
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!enabled) {
      next();
      return;
    }

    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${ip}:${req.baseUrl}${req.path}`;
    const existing = buckets.get(key) ?? [];
    const cutoff = now - windowMs;
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Prea multe cereri. Te rugăm să încerci din nou peste câteva momente.',
        retryAfterSec,
      });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);

    if (buckets.size > 5000) {
      for (const [bucketKey, timestamps] of buckets.entries()) {
        if (timestamps.length === 0 || (timestamps[timestamps.length - 1] ?? 0) <= cutoff) {
          buckets.delete(bucketKey);
        }
      }
    }

    next();
  };
}

export function createAuth(db: DatabaseSync, secret: string): AuthService {
  const signToken = (user: { id: number; role: UserRole; tokenVersion: number }): string =>
    jwt.sign(
      {
        sub: String(user.id),
        role: user.role,
        jti: randomUUID(),
        tv: user.tokenVersion,
      },
      secret,
      {
        algorithm: 'HS256',
        expiresIn: '7d',
      },
    );

  const verifyToken = (token: string): TokenPayload | null => {
    try {
      const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (typeof decoded !== 'object' || decoded === null) return null;
      const { sub, role, jti, tv, exp } = decoded as {
        sub?: unknown;
        role?: unknown;
        jti?: unknown;
        tv?: unknown;
        exp?: unknown;
      };
      if (
        typeof sub !== 'string' ||
        typeof role !== 'string' ||
        typeof jti !== 'string' ||
        typeof tv !== 'number'
      ) {
        return null;
      }
      if (!(role in ROLE_LEVEL)) return null;
      return {
        sub,
        role: role as UserRole,
        jti,
        tv,
        exp: typeof exp === 'number' ? exp : undefined,
      };
    } catch {
      return null;
    }
  };

  const revokeToken = (jti: string, expUnixSec?: number): void => {
    const nowIso = new Date().toISOString();
    const expiresAt = expUnixSec
      ? new Date(expUnixSec * 1000).toISOString()
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('DELETE FROM revoked_tokens WHERE expires_at <= ?').run(nowIso);
    db.prepare('INSERT OR REPLACE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)').run(
      jti,
      expiresAt,
    );
  };

  const revokeAllUserTokens = (userId: number): void => {
    db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(userId);
  };

  const resolveRequestAuth = (
    req: AuthenticatedRequest,
  ): { ok: true } | { ok: false; error: string } => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return { ok: false, error: 'Autentificare necesară. Te rugăm să te conectezi.' };
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyToken(token);
    if (!payload) {
      return { ok: false, error: 'Sesiune invalidă sau expirată. Te rugăm să te reconectezi.' };
    }

    const revoked = db
      .prepare('SELECT jti FROM revoked_tokens WHERE jti = ?')
      .get(payload.jti) as { jti: string } | undefined;
    if (revoked) {
      return { ok: false, error: 'Sesiunea a fost revocată. Te rugăm să te reconectezi.' };
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      return { ok: false, error: 'Sesiune invalidă. Te rugăm să te reconectezi.' };
    }

    const record = getInternalUserById(db, userId);
    if (!record) {
      return { ok: false, error: 'Contul nu mai există.' };
    }

    if (record.tokenVersion !== payload.tv) {
      return { ok: false, error: 'Sesiunea a fost invalidată. Te rugăm să te reconectezi.' };
    }

    req.authUser = toPublicUser(record);
    req.authTokenJti = payload.jti;
    req.authTokenExp = payload.exp;
    return { ok: true };
  };

  const requireAuth: RequestHandler = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    const result = resolveRequestAuth(req);
    if (!result.ok) {
      res.status(401).json({ error: result.error });
      return;
    }
    next();
  };

  const optionalAuth: RequestHandler = (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction,
  ): void => {
    if (req.headers.authorization?.startsWith('Bearer ')) {
      resolveRequestAuth(req);
    }
    next();
  };

  const requireRole = (minRole: UserRole): RequestHandler => {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      if (!req.authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }
      if (ROLE_LEVEL[req.authUser.role] < ROLE_LEVEL[minRole]) {
        res.status(403).json({ error: 'Nu ai permisiunile necesare pentru această acțiune.' });
        return;
      }
      next();
    };
  };

  return {
    signToken,
    verifyToken,
    revokeToken,
    revokeAllUserTokens,
    requireAuth,
    optionalAuth,
    requireRole,
  };
}
