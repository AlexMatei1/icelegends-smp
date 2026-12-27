import type { DatabaseSync } from 'node:sqlite';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getUserById, ROLE_LEVEL, type UserDto, type UserRole } from './db.js';

export interface AuthenticatedRequest extends Request {
  authUser?: UserDto;
}

interface TokenPayload {
  sub: string;
  role: UserRole;
}

export interface AuthService {
  signToken(user: Pick<UserDto, 'id' | 'role'>): string;
  verifyToken(token: string): TokenPayload | null;
  requireAuth: RequestHandler;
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

export function createAuth(db: DatabaseSync, secret: string): AuthService {
  const signToken = (user: Pick<UserDto, 'id' | 'role'>): string =>
    jwt.sign({ sub: String(user.id), role: user.role }, secret, {
      algorithm: 'HS256',
      expiresIn: '7d',
    });

  const verifyToken = (token: string): TokenPayload | null => {
    try {
      const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (typeof decoded !== 'object' || decoded === null) return null;
      const { sub, role } = decoded as { sub?: unknown; role?: unknown };
      if (typeof sub !== 'string' || typeof role !== 'string') return null;
      if (!(role in ROLE_LEVEL)) return null;
      return { sub, role: role as UserRole };
    } catch {
      return null;
    }
  };

  const requireAuth: RequestHandler = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Autentificare necesară. Te rugăm să te conectezi.' });
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesiune invalidă sau expirată. Te rugăm să te reconectezi.' });
      return;
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(401).json({ error: 'Sesiune invalidă. Te rugăm să te reconectezi.' });
      return;
    }

    const user = getUserById(db, userId);
    if (!user) {
      res.status(401).json({ error: 'Contul nu mai există.' });
      return;
    }

    req.authUser = user;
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
    requireAuth,
    requireRole,
  };
}
