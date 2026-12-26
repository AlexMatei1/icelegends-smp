import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { getDb } from '../db/database';

export type Role = 'player' | 'helper' | 'moderator' | 'admin' | 'owner';
export const ROLE_ORDER: Role[] = ['player', 'helper', 'moderator', 'admin', 'owner'];

export function hasMinRole(userRole: string | undefined, required: Role): boolean {
  const idx = ROLE_ORDER.indexOf((userRole as Role) || 'player');
  const reqIdx = ROLE_ORDER.indexOf(required);
  return idx >= reqIdx && idx !== -1;
}

export interface AuthUser {
  id: number;
  uuid: string;
  username: string;
  role: Role;
  sessionId?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export const MC_USER_RE = /^[a-zA-Z0-9_]{3,16}$/;

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token =
    (authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) ||
    (req.cookies?.icl_access as string | undefined);

  if (!token) {
    res.status(401).json({ error: 'Autentificare necesară.' });
    return;
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret) as unknown as {
      sub: number;
      uuid: string;
      username: string;
      role: Role;
      sid?: string;
    };
    const row = getDb()
      .prepare('SELECT id, uuid, username, role FROM accounts WHERE id = ?')
      .get(payload.sub) as { id: number; uuid: string; username: string; role: Role } | undefined;

    if (!row) {
      res.status(401).json({ error: 'Contul nu mai există.' });
      return;
    }

    req.user = {
      id: row.id,
      uuid: row.uuid,
      username: row.username,
      role: row.role,
      sessionId: payload.sid,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Sesiune expirată sau token invalid.' });
  }
}

export function requireRole(minRole: Role) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !hasMinRole(req.user.role, minRole)) {
      res.status(403).json({ error: `Acces interzis. Necesită rol minim: ${minRole}.` });
      return;
    }
    next();
  };
}

export function createRateLimiter(windowMs: number, maxHits: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets) {
      if (now > v.resetAt) buckets.delete(k);
    }
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (env.nodeEnv === 'test') {
      next();
      return;
    }
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip || 'unknown';
    const now = Date.now();
    let rec = buckets.get(ip);
    if (!rec || now > rec.resetAt) {
      rec = { count: 0, resetAt: now + windowMs };
      buckets.set(ip, rec);
    }
    rec.count += 1;
    if (rec.count > maxHits) {
      res.status(429).json({ error: 'Prea multe cereri. Încearcă din nou în câteva momente.' });
      return;
    }
    next();
  };
}
