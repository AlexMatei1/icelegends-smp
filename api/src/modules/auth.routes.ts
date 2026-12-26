import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { db, runInTransaction } from "../db/database.js";
import { provisionNewUserAssets } from "../db/seed.js";
import {
  createRateLimiter,
  extractIpPrefix,
  generateRefreshToken,
  hashToken,
  optionalAuth,
  requireAuth,
  signAccessToken,
} from "../middleware/auth.js";
import { AppError, asyncHandler, parseOrThrow } from "../middleware/errors.js";
import {
  addLedgerEntry,
  createNotification,
  getUserSummaryById,
  mapUserSummary,
  type UserDbRow,
} from "../services/economy.js";
import { withLock, withLocks } from "../services/locks.js";
import type {
  AuthResponse,
  CodexProfile,
  LedgerEntry,
  LedgerKind,
  NotificationItem,
  Role,
  SessionItem,
} from "../types/models.js";

const router = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  keyPrefix: "auth",
});

const registerSchema = z
  .object({
    username: z
      .string()
      .regex(/^[A-Za-z0-9_]{3,16}$/, "Numele de utilizator trebuie să aibă 3-16 caractere (litere, cifre, _)."),
    email: z.string().trim().email("Adresă de email invalidă.").max(120),
    password: z.string().min(8, "Parola trebuie să aibă cel puțin 8 caractere.").max(72),
  })
  .strict();

const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(120),
    password: z.string().min(1).max(72),
  })
  .strict();

const refreshSchema = z
  .object({
    refreshToken: z.string().min(32).max(128),
  })
  .strict();

const logoutSchema = z
  .object({
    refreshToken: z.string().min(1).max(128).optional(),
  })
  .strict();

const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(24).optional(),
    bio: z.string().trim().max(200).optional(),
    title: z.string().trim().max(32).optional(),
    avatarUrl: z
      .union([
        z
          .string()
          .trim()
          .url()
          .max(300)
          .refine((u) => u.startsWith("https://"), "Avatar URL trebuie să folosească HTTPS."),
        z.null(),
      ])
      .optional(),
  })
  .strict();

const notificationsQuerySchema = z
  .object({
    unreadOnly: z.enum(["true", "false"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  })
  .strict();

const ledgerQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
    before: z.string().datetime().optional(),
  })
  .strict();

const repBodySchema = z
  .object({
    note: z.string().trim().max(80).optional().default(""),
  })
  .strict();

function createSessionForUser(params: {
  userId: string;
  username: string;
  role: Role;
  userAgent: string;
  ipPrefix: string;
  nowIso: string;
}): { sessionId: string; accessToken: string; refreshToken: string } {
  const sessionId = `ses_${crypto.randomUUID().slice(0, 12)}`;
  const refreshToken = generateRefreshToken();
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.parse(params.nowIso) + 30 * 24 * 3600 * 1000).toISOString();

  db.prepare(
    `INSERT INTO sessions (
      id, user_id, token_hash, user_agent, ip_prefix, created_at, last_used_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    sessionId,
    params.userId,
    tokenHash,
    params.userAgent.slice(0, 180),
    params.ipPrefix,
    params.nowIso,
    params.nowIso,
    expiresAt
  );

  const accessToken = signAccessToken({
    sub: params.userId,
    username: params.username,
    role: params.role,
    sid: sessionId,
  });

  return { sessionId, accessToken, refreshToken };
}

router.post(
  "/api/auth/register",
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(registerSchema, req.body);
    const nowIso = new Date().toISOString();
    const passwordHash = await bcrypt.hash(body.password, 12);
    const userAgent = String(req.headers["user-agent"] ?? "unknown");
    const ipPrefix = extractIpPrefix(req);

    const response: AuthResponse = runInTransaction(() => {
      const existing = db
        .prepare(`SELECT id, username, email FROM users WHERE username = ? OR email = ?`)
        .get(body.username, body.email) as { id: string; username: string; email: string } | undefined;

      if (existing) {
        throw new AppError(
          409,
          "CONFLICT",
          "Numele de utilizator sau adresa de email este deja folosită."
        );
      }

      const userId = `usr_${crypto.randomUUID().slice(0, 12)}`;
      db.prepare(
        `INSERT INTO users (
          id, username, email, password_hash, display_name, role, glaci, shards, created_at
        ) VALUES (?, ?, ?, ?, ?, 'player', 2500, 25, ?)`
      ).run(userId, body.username, body.email, passwordHash, body.username, nowIso);

      provisionNewUserAssets(userId, nowIso);

      addLedgerEntry({
        userId,
        kind: "admin",
        deltaGlaci: 2500,
        deltaShards: 25,
        balanceAfter: 2500,
        note: "Pachet de bun venit IceLegends v4",
        createdAt: nowIso,
      });

      const session = createSessionForUser({
        userId,
        username: body.username,
        role: "player",
        userAgent,
        ipPrefix,
        nowIso,
      });

      const user = getUserSummaryById(userId)!;
      return {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        user,
      };
    });

    res.status(201).json(response);
  })
);

router.post(
  "/api/auth/login",
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(loginSchema, req.body);

    const userRow = db
      .prepare(
        `SELECT id, username, role, password_hash, banned_until
         FROM users
         WHERE username = ? OR email = ?`
      )
      .get(body.identifier, body.identifier) as
      | {
          id: string;
          username: string;
          role: Role;
          password_hash: string;
          banned_until: string | null;
        }
      | undefined;

    if (!userRow) {
      throw new AppError(401, "UNAUTHORIZED", "Date de autentificare invalide.");
    }

    const validPassword = await bcrypt.compare(body.password, userRow.password_hash);
    if (!validPassword) {
      throw new AppError(401, "UNAUTHORIZED", "Date de autentificare invalide.");
    }

    if (userRow.banned_until && Date.parse(userRow.banned_until) > Date.now()) {
      throw new AppError(
        403,
        "FORBIDDEN",
        `Contul tău este suspendat până la ${userRow.banned_until}.`
      );
    }

    const nowIso = new Date().toISOString();
    const userAgent = String(req.headers["user-agent"] ?? "unknown");
    const ipPrefix = extractIpPrefix(req);

    const response: AuthResponse = runInTransaction(() => {
      const session = createSessionForUser({
        userId: userRow.id,
        username: userRow.username,
        role: userRow.role,
        userAgent,
        ipPrefix,
        nowIso,
      });
      const user = getUserSummaryById(userRow.id)!;
      return {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        user,
      };
    });

    res.status(200).json(response);
  })
);

router.post(
  "/api/auth/refresh",
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(refreshSchema, req.body);
    const tokenHash = hashToken(body.refreshToken);
    const nowIso = new Date().toISOString();
    const userAgent = String(req.headers["user-agent"] ?? "unknown");
    const ipPrefix = extractIpPrefix(req);

    const existingSession = db
      .prepare(
        `SELECT id, user_id, revoked_at, expires_at, replaced_by_session_id
         FROM sessions
         WHERE token_hash = ?`
      )
      .get(tokenHash) as
      | {
          id: string;
          user_id: string;
          revoked_at: string | null;
          expires_at: string;
          replaced_by_session_id: string | null;
        }
      | undefined;

    if (!existingSession) {
      throw new AppError(401, "UNAUTHORIZED", "Refresh token invalid.");
    }

    // Reuse detection: if an already-rotated/revoked refresh token is presented, revoke all user sessions
    if (existingSession.revoked_at !== null || existingSession.replaced_by_session_id !== null) {
      runInTransaction(() => {
        db.prepare(
          `UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?`
        ).run(nowIso, existingSession.user_id);
      });
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Reutilizare de token detectată. Toate sesiunile au fost revocate din motive de securitate."
      );
    }

    if (Date.parse(existingSession.expires_at) <= Date.now()) {
      throw new AppError(401, "UNAUTHORIZED", "Refresh token expirat.");
    }

    const response: AuthResponse = await withLock(`account:${existingSession.user_id}`, () =>
      runInTransaction(() => {
        const userRow = db
          .prepare(`SELECT id, username, role, banned_until FROM users WHERE id = ?`)
          .get(existingSession.user_id) as
          | { id: string; username: string; role: Role; banned_until: string | null }
          | undefined;

        if (!userRow) {
          throw new AppError(401, "UNAUTHORIZED", "Contul nu mai există.");
        }
        if (userRow.banned_until && Date.parse(userRow.banned_until) > Date.now()) {
          throw new AppError(403, "FORBIDDEN", "Contul este suspendat.");
        }

        const nextSession = createSessionForUser({
          userId: userRow.id,
          username: userRow.username,
          role: userRow.role,
          userAgent,
          ipPrefix,
          nowIso,
        });

        db.prepare(
          `UPDATE sessions
           SET revoked_at = ?, replaced_by_session_id = ?, last_used_at = ?
           WHERE id = ?`
        ).run(nowIso, nextSession.sessionId, nowIso, existingSession.id);

        const user = getUserSummaryById(userRow.id)!;
        return {
          accessToken: nextSession.accessToken,
          refreshToken: nextSession.refreshToken,
          user,
        };
      })
    );

    res.status(200).json(response);
  })
);

router.post(
  "/api/auth/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(logoutSchema, req.body ?? {});
    const nowIso = new Date().toISOString();
    const auth = req.auth!;

    runInTransaction(() => {
      db.prepare(`UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ?`).run(
        nowIso,
        auth.sessionId,
        auth.userId
      );
      if (body.refreshToken) {
        const hash = hashToken(body.refreshToken);
        db.prepare(`UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND user_id = ?`).run(
          nowIso,
          hash,
          auth.userId
        );
      }
    });

    res.status(200).json({ ok: true });
  })
);

router.get(
  "/api/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = getUserSummaryById(req.auth!.userId);
    if (!user) {
      throw new AppError(404, "NOT_FOUND", "Utilizatorul nu a fost găsit.");
    }
    res.status(200).json({ user });
  })
);

router.patch(
  "/api/me/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(updateProfileSchema, req.body);
    const userId = req.auth!.userId;

    const updated = runInTransaction(() => {
      const current = db
        .prepare(`SELECT display_name, bio, title, avatar_url FROM users WHERE id = ?`)
        .get(userId) as
        | { display_name: string; bio: string; title: string; avatar_url: string | null }
        | undefined;
      if (!current) {
        throw new AppError(404, "NOT_FOUND", "Utilizatorul nu a fost găsit.");
      }

      db.prepare(
        `UPDATE users
         SET display_name = ?, bio = ?, title = ?, avatar_url = ?
         WHERE id = ?`
      ).run(
        body.displayName ?? current.display_name,
        body.bio ?? current.bio,
        body.title ?? current.title,
        body.avatarUrl !== undefined ? body.avatarUrl : current.avatar_url,
        userId
      );

      return getUserSummaryById(userId)!;
    });

    res.status(200).json({ user: updated });
  })
);

router.get(
  "/api/me/sessions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const rows = db
      .prepare(
        `SELECT id, user_agent, ip_prefix, created_at, last_used_at
         FROM sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
         ORDER BY last_used_at DESC`
      )
      .all(auth.userId, new Date().toISOString()) as {
      id: string;
      user_agent: string;
      ip_prefix: string;
      created_at: string;
      last_used_at: string;
    }[];

    const sessions: SessionItem[] = rows.map((r) => ({
      id: r.id,
      userAgent: r.user_agent,
      ipPrefix: r.ip_prefix,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
      current: r.id === auth.sessionId,
    }));

    res.status(200).json({ sessions });
  })
);

router.get(
  "/api/me/notifications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(notificationsQuerySchema, req.query);
    const userId = req.auth!.userId;
    const unreadOnly = query.unreadOnly === "true";

    const rows = db
      .prepare(
        unreadOnly
          ? `SELECT id, type, title, body, read, created_at
             FROM notifications
             WHERE user_id = ? AND read = 0
             ORDER BY created_at DESC
             LIMIT ?`
          : `SELECT id, type, title, body, read, created_at
             FROM notifications
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT ?`
      )
      .all(userId, query.limit) as {
      id: string;
      type: string;
      title: string;
      body: string;
      read: number;
      created_at: string;
    }[];

    const unreadRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND read = 0`)
      .get(userId) as { cnt: number };

    const notifications: NotificationItem[] = rows.map((r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      body: r.body,
      read: r.read === 1,
      createdAt: r.created_at,
    }));

    res.status(200).json({
      notifications,
      unreadCount: unreadRow.cnt,
    });
  })
);

router.get(
  "/api/me/ledger",
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(ledgerQuerySchema, req.query);
    const userId = req.auth!.userId;
    const fetchLimit = query.limit + 1;

    const rows = (
      query.before
        ? db
            .prepare(
              `SELECT id, kind, delta_glaci, delta_shards, balance_after, ref_id, note, created_at
               FROM ledger_entries
               WHERE user_id = ? AND created_at < ?
               ORDER BY created_at DESC
               LIMIT ?`
            )
            .all(userId, query.before, fetchLimit)
        : db
            .prepare(
              `SELECT id, kind, delta_glaci, delta_shards, balance_after, ref_id, note, created_at
               FROM ledger_entries
               WHERE user_id = ?
               ORDER BY created_at DESC
               LIMIT ?`
            )
            .all(userId, fetchLimit)
    ) as {
      id: string;
      kind: LedgerKind;
      delta_glaci: number;
      delta_shards: number;
      balance_after: number;
      ref_id: string | null;
      note: string;
      created_at: string;
    }[];

    const hasMore = rows.length > query.limit;
    const sliced = hasMore ? rows.slice(0, query.limit) : rows;

    const entries: LedgerEntry[] = sliced.map((r) => ({
      id: r.id,
      kind: r.kind,
      deltaGlaci: r.delta_glaci,
      deltaShards: r.delta_shards,
      balanceAfter: r.balance_after,
      refId: r.ref_id,
      note: r.note,
      createdAt: r.created_at,
    }));

    const nextCursor = hasMore && entries.length > 0 ? entries[entries.length - 1]!.createdAt : null;

    res.status(200).json({ entries, nextCursor });
  })
);

router.get(
  "/api/codex/:username",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const username = String(req.params.username ?? "").trim();
    const row = db
      .prepare(
        `SELECT u.*, c.tag AS clan_tag
         FROM users u
         LEFT JOIN clans c ON c.id = u.clan_id
         WHERE u.username = ?`
      )
      .get(username) as UserDbRow | undefined;

    if (!row) {
      throw new AppError(404, "NOT_FOUND", "Jucătorul nu a fost găsit în Codex.");
    }

    const fullUser = mapUserSummary(row);
    const {
      glaci: _g,
      shards: _s,
      mutedUntil: _m,
      bannedUntil: _b,
      ...publicUser
    } = fullUser;

    const huntsWon = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM hunt_runs WHERE user_id = ? AND outcome = 'victory'`)
        .get(row.id) as { cnt: number }
    ).cnt;

    const auctionsWon = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM auctions WHERE highest_bidder_id = ? AND status = 'sold'`
        )
        .get(row.id) as { cnt: number }
    ).cnt;

    const extractorsLevelSum = (
      db
        .prepare(`SELECT COALESCE(SUM(level), 0) AS total FROM extractors WHERE user_id = ?`)
        .get(row.id) as { total: number }
    ).total;

    const bankRow = db
      .prepare(`SELECT tier FROM bank_accounts WHERE user_id = ?`)
      .get(row.id) as { tier: number } | undefined;

    const tradeVolume = (
      db
        .prepare(
          `SELECT COALESCE(SUM(ABS(delta_glaci)), 0) AS vol
           FROM ledger_entries
           WHERE user_id = ? AND kind IN ('exchange_buy', 'exchange_sell', 'stock_trade')`
        )
        .get(row.id) as { vol: number }
    ).vol;

    const rankRow = db
      .prepare(
        `SELECT COUNT(*) + 1 AS rnk
         FROM users
         WHERE level > ? OR (level = ? AND xp > ?)`
      )
      .get(row.level, row.level, row.xp) as { rnk: number };

    let canGiveRep = false;
    if (req.auth && req.auth.userId !== row.id) {
      const cutoff = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const recent = db
        .prepare(
          `SELECT id FROM reputation_logs
           WHERE giver_id = ? AND target_id = ? AND created_at > ?
           LIMIT 1`
        )
        .get(req.auth.userId, row.id, cutoff);
      canGiveRep = !recent;
    }

    const profile: CodexProfile = {
      user: publicUser,
      stats: {
        huntsWon,
        auctionsWon,
        extractorsLevelSum,
        bankTier: bankRow?.tier ?? 1,
        tradeVolume,
        rank: rankRow.rnk,
      },
      canGiveRep,
    };

    res.status(200).json(profile);
  })
);

router.post(
  "/api/codex/:username/rep",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(repBodySchema, req.body ?? {});
    const targetUsername = String(req.params.username ?? "").trim();
    const giverId = req.auth!.userId;

    const target = db
      .prepare(`SELECT id, username FROM users WHERE username = ?`)
      .get(targetUsername) as { id: string; username: string } | undefined;

    if (!target) {
      throw new AppError(404, "NOT_FOUND", "Jucătorul nu a fost găsit.");
    }
    if (target.id === giverId) {
      throw new AppError(409, "CONFLICT", "Nu îți poți acorda singur reputație.");
    }

    const result = await withLocks([`account:${giverId}`, `account:${target.id}`], () =>
      runInTransaction(() => {
        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const cutoff = new Date(now - 24 * 3600 * 1000).toISOString();

        const recent = db
          .prepare(
            `SELECT created_at FROM reputation_logs
             WHERE giver_id = ? AND target_id = ? AND created_at > ?
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(giverId, target.id, cutoff) as { created_at: string } | undefined;

        if (recent) {
          throw new AppError(
            423,
            "COOLDOWN_ACTIVE",
            "Ai acordat deja reputație acestui jucător în ultimele 24 de ore."
          );
        }

        db.prepare(
          `INSERT INTO reputation_logs (id, giver_id, target_id, note, created_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(`rep_${crypto.randomUUID().slice(0, 12)}`, giverId, target.id, body.note, nowIso);

        db.prepare(`UPDATE users SET reputation = reputation + 1 WHERE id = ?`).run(target.id);

        const updated = db
          .prepare(`SELECT reputation FROM users WHERE id = ?`)
          .get(target.id) as { reputation: number };

        createNotification(
          target.id,
          "reputation",
          "Reputație primită (+1)",
          `${req.auth!.username} ți-a acordat +1 reputație${body.note ? `: "${body.note}"` : "."}`
        );

        return {
          targetUsername: target.username,
          reputation: updated.reputation,
          cooldownEndsAt: new Date(now + 24 * 3600 * 1000).toISOString(),
        };
      })
    );

    res.status(200).json(result);
  })
);

export default router;
