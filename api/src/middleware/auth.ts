import crypto from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { db } from "../db/database.js";
import { ROLE_RANK, type Role } from "../types/models.js";
import { AppError } from "./errors.js";

export interface AccessTokenPayload {
  sub: string;
  username: string;
  role: Role;
  sid: string;
}

export interface AuthContext {
  userId: string;
  username: string;
  role: Role;
  sessionId: string;
  clanId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "15m",
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"],
  });
  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.sub !== "string" ||
    typeof (decoded as Record<string, unknown>).username !== "string" ||
    typeof (decoded as Record<string, unknown>).role !== "string" ||
    typeof (decoded as Record<string, unknown>).sid !== "string"
  ) {
    throw new AppError(401, "UNAUTHORIZED", "Token de acces invalid.");
  }
  const role = (decoded as Record<string, unknown>).role as Role;
  if (!(role in ROLE_RANK)) {
    throw new AppError(401, "UNAUTHORIZED", "Rol invalid în token.");
  }
  return {
    sub: decoded.sub,
    username: (decoded as Record<string, unknown>).username as string,
    role,
    sid: (decoded as Record<string, unknown>).sid as string,
  };
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function extractIpPrefix(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  const rawIp =
    (typeof forwarded === "string" ? forwarded.split(",")[0]?.trim() : undefined) ??
    req.socket.remoteAddress ??
    "0.0.0.0";
  if (rawIp.includes(":")) {
    const parts = rawIp.split(":");
    return `${parts.slice(0, 4).join(":")}::`;
  }
  const octets = rawIp.split(".");
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.${octets[2]}.x`;
  }
  return rawIp;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function hydrateAuthFromToken(token: string): AuthContext {
  let payload: AccessTokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AppError(401, "UNAUTHORIZED", "Token de acces invalid sau expirat.");
  }

  const sessionRow = db
    .prepare(
      `SELECT id, user_id, revoked_at, expires_at
       FROM sessions
       WHERE id = ? AND user_id = ?`
    )
    .get(payload.sid, payload.sub) as
    | { id: string; user_id: string; revoked_at: string | null; expires_at: string }
    | undefined;

  if (!sessionRow || sessionRow.revoked_at !== null || Date.parse(sessionRow.expires_at) <= Date.now()) {
    throw new AppError(401, "UNAUTHORIZED", "Sesiunea a expirat sau a fost revocată.");
  }

  const userRow = db
    .prepare(
      `SELECT id, username, role, clan_id, banned_until
       FROM users
       WHERE id = ?`
    )
    .get(payload.sub) as
    | {
        id: string;
        username: string;
        role: Role;
        clan_id: string | null;
        banned_until: string | null;
      }
    | undefined;

  if (!userRow) {
    throw new AppError(401, "UNAUTHORIZED", "Contul nu mai există.");
  }

  if (userRow.banned_until && Date.parse(userRow.banned_until) > Date.now()) {
    throw new AppError(
      403,
      "FORBIDDEN",
      `Contul tău este suspendat până la ${userRow.banned_until}.`
    );
  }

  return {
    userId: userRow.id,
    username: userRow.username,
    role: userRow.role,
    sessionId: sessionRow.id,
    clanId: userRow.clan_id,
  };
}

export const optionalAuth: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    req.auth = hydrateAuthFromToken(token);
  } catch {
    // Public* endpoints fall back to unauthenticated view if token is stale/invalid.
    req.auth = undefined;
  }
  next();
};

export const requireAuth: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError(401, "UNAUTHORIZED", "Autentificarea este necesară."));
    return;
  }
  try {
    req.auth = hydrateAuthFromToken(token);
    next();
  } catch (err) {
    next(err);
  }
};

export function requireRole(minRole: Role): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      next(new AppError(401, "UNAUTHORIZED", "Autentificarea este necesară."));
      return;
    }
    try {
      const auth = hydrateAuthFromToken(token);
      req.auth = auth;
      if (ROLE_RANK[auth.role] < ROLE_RANK[minRole]) {
        next(new AppError(403, "FORBIDDEN", "Nu ai permisiunile necesare pentru această acțiune."));
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireBridgeAuth: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const secretHeader = req.headers["x-bridge-secret"];
  if (typeof secretHeader !== "string" || secretHeader.length === 0) {
    next(new AppError(401, "UNAUTHORIZED", "Lipsește header-ul X-Bridge-Secret."));
    return;
  }

  const provided = Buffer.from(secretHeader, "utf8");
  const expected = Buffer.from(env.BRIDGE_SECRET, "utf8");

  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    next(new AppError(401, "UNAUTHORIZED", "Secret Bridge invalid."));
    return;
  }

  next();
};

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const buckets = new Map<string, number[]>();

  // Periodic sweep to keep memory bounded
  const sweepInterval = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }, Math.max(options.windowMs, 30_000));
  sweepInterval.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const userPart = req.auth?.userId ?? "anon";
    const key = `${options.keyPrefix}:${ip}:${userPart}`;

    const now = Date.now();
    const cutoff = now - options.windowMs;
    const existing = buckets.get(key) ?? [];
    const recent = existing.filter((t) => t > cutoff);

    if (recent.length >= options.max) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      next(
        new AppError(
          429,
          "RATE_LIMITED",
          `Prea multe cereri. Încearcă din nou în ${retryAfterSec} secunde.`
        )
      );
      return;
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
}
