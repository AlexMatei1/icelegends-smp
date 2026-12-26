import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db, runInTransaction } from "../db/database.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { AppError, asyncHandler, parseOrThrow } from "../middleware/errors.js";
import {
  addLedgerEntry,
  createNotification,
  getUserSummaryById,
  mapServerEvent,
  MAX_SAFE_CURRENCY,
  syncServerEventStatuses,
  writeAuditLog,
} from "../services/economy.js";
import { withLock } from "../services/locks.js";
import { getRconStatus } from "../services/rcon.js";
import { wsHub } from "../services/wsHub.js";
import {
  ROLE_RANK,
  type AdminOverview,
  type Announcement,
  type AuditEntry,
  type LedgerEntry,
  type LedgerKind,
  type ModerationTicket,
  type Role,
  type ServerEvent,
  type TicketCategory,
  type TicketStatus,
} from "../types/models.js";

const router = Router();
const bootTimeMs = Date.now();

const createTicketSchema = z
  .object({
    category: z.enum(["bug", "report", "appeal", "economy", "other"]),
    subject: z.string().trim().min(4).max(80),
    description: z.string().trim().min(10).max(1000),
    targetUsername: z.string().trim().min(3).max(16).optional(),
  })
  .strict();

const launchEventSchema = z
  .object({
    type: z.enum(["blizzard_surge", "double_xp", "frost_boss", "market_frenzy", "blood_moon"]),
    title: z.string().trim().min(3).max(60),
    description: z.string().trim().max(200),
    multiplier: z.number().min(1.1).max(5),
    durationMinutes: z.number().int().min(5).max(720),
  })
  .strict();

const ticketsQuerySchema = z
  .object({
    status: z.enum(["open", "in_progress", "resolved", "dismissed", ""]).optional(),
  })
  .strict();

const updateTicketSchema = z
  .object({
    status: z.enum(["open", "in_progress", "resolved", "dismissed"]),
    resolutionNote: z.string().trim().max(400).optional(),
  })
  .strict();

const playerActionSchema = z
  .object({
    action: z.enum([
      "warn",
      "mute",
      "unmute",
      "ban",
      "unban",
      "grant_glaci",
      "grant_shards",
      "set_role",
    ]),
    reason: z.string().trim().min(3).max(200),
    durationMinutes: z.number().int().min(1).max(525_600).optional(),
    amount: z.number().int().min(1).max(100_000_000).optional(),
    role: z.enum(["player", "helper", "moderator", "admin", "owner"]).optional(),
  })
  .strict();

const createAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    body: z.string().trim().min(5).max(1000),
    severity: z.enum(["info", "warning", "event"]),
    pinned: z.boolean().optional().default(false),
  })
  .strict();

const auditQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).optional().default(100),
  })
  .strict();

function mapTicketRow(r: {
  id: string;
  reporter_id: string;
  reporter_username: string;
  target_username: string | null;
  category: TicketCategory;
  subject: string;
  description: string;
  status: TicketStatus;
  resolution_note: string | null;
  assigned_to_username: string | null;
  created_at: string;
  updated_at: string;
}): ModerationTicket {
  return {
    id: r.id,
    reporterId: r.reporter_id,
    reporterUsername: r.reporter_username,
    targetUsername: r.target_username,
    category: r.category,
    subject: r.subject,
    description: r.description,
    status: r.status,
    resolutionNote: r.resolution_note,
    assignedToUsername: r.assigned_to_username,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// --- USER TICKET CREATION ---

router.post(
  "/api/tickets",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(createTicketSchema, req.body);
    const auth = req.auth!;
    const nowIso = new Date().toISOString();
    const ticketId = `tkt_${crypto.randomUUID().slice(0, 12)}`;

    db.prepare(
      `INSERT INTO moderation_tickets (
        id, reporter_id, target_username, category, subject, description,
        status, resolution_note, assigned_to_username, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'open', NULL, NULL, ?, ?)`
    ).run(
      ticketId,
      auth.userId,
      body.targetUsername ?? null,
      body.category,
      body.subject,
      body.description,
      nowIso,
      nowIso
    );

    const ticket: ModerationTicket = {
      id: ticketId,
      reporterId: auth.userId,
      reporterUsername: auth.username,
      targetUsername: body.targetUsername ?? null,
      category: body.category,
      subject: body.subject,
      description: body.description,
      status: "open",
      resolutionNote: null,
      assignedToUsername: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    res.status(201).json({ ticket });
  })
);

// --- ADMIN OVERVIEW ---

router.get(
  "/api/admin/overview",
  requireRole("helper"),
  asyncHandler(async (req, res) => {
    syncServerEventStatuses();
    const userId = req.auth!.userId;

    const totalUsers = (db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get() as { cnt: number }).cnt;
    const linkedMcUsers = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE mc_uuid IS NOT NULL`).get() as {
        cnt: number;
      }
    ).cnt;
    const activeAuctions = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM auctions WHERE status = 'active'`).get() as {
        cnt: number;
      }
    ).cnt;
    const openTickets = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM moderation_tickets WHERE status IN ('open', 'in_progress')`)
        .get() as { cnt: number }
    ).cnt;
    const activeWars = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM wars WHERE status = 'active'`).get() as { cnt: number }
    ).cnt;

    const totalPurse = (
      db.prepare(`SELECT COALESCE(SUM(glaci), 0) AS total FROM users`).get() as { total: number }
    ).total;
    const totalBank = (
      db.prepare(`SELECT COALESCE(SUM(balance), 0) AS total FROM bank_accounts`).get() as {
        total: number;
      }
    ).total;
    const volume24h = (
      db.prepare(`SELECT COALESCE(SUM(volume_24h * buy_price), 0) AS total FROM exchange_items`).get() as {
        total: number;
      }
    ).total;

    const liveEventRows = db
      .prepare(
        `SELECT e.id, e.type, e.title, e.description, e.multiplier, e.status,
                e.starts_at, e.ends_at, e.launched_by,
                (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count,
                EXISTS(SELECT 1 FROM event_rsvps r WHERE r.event_id = e.id AND r.user_id = ?) AS rsvped_by_me
         FROM server_events e
         WHERE e.status = 'live'
         ORDER BY e.ends_at ASC`
      )
      .all(userId) as Parameters<typeof mapServerEvent>[0][];

    const overview: AdminOverview = {
      onlineWebUsers: wsHub.getOnlineWebUserCount(),
      totalUsers,
      linkedMcUsers,
      activeAuctions,
      openTickets,
      activeWars,
      liveEvents: liveEventRows.map(mapServerEvent),
      economyCirculation: {
        totalPurse,
        totalBank,
        volume24h,
      },
      rconStatus: getRconStatus(),
      serverUptimeSec: Math.floor((Date.now() - bootTimeMs) / 1000),
      updatedAt: new Date().toISOString(),
    };

    res.status(200).json(overview);
  })
);

// --- LAUNCH EVENT ---

router.post(
  "/api/admin/events/launch",
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(launchEventSchema, req.body);
    const auth = req.auth!;
    const now = Date.now();
    const startsAt = new Date(now).toISOString();
    const endsAt = new Date(now + body.durationMinutes * 60_000).toISOString();
    const eventId = `evt_${crypto.randomUUID().slice(0, 12)}`;

    const event: ServerEvent = runInTransaction(() => {
      db.prepare(
        `INSERT INTO server_events (
          id, type, title, description, multiplier, status, starts_at, ends_at, launched_by, created_at
        ) VALUES (?, ?, ?, ?, ?, 'live', ?, ?, ?, ?)`
      ).run(
        eventId,
        body.type,
        body.title,
        body.description,
        body.multiplier,
        startsAt,
        endsAt,
        auth.username,
        startsAt
      );

      writeAuditLog({
        actorId: auth.userId,
        actorUsername: auth.username,
        actorRole: auth.role,
        action: "launch_event",
        target: eventId,
        payload: { type: body.type, title: body.title, multiplier: body.multiplier, durationMinutes: body.durationMinutes },
      });

      return {
        id: eventId,
        type: body.type,
        title: body.title,
        description: body.description,
        multiplier: Math.round(body.multiplier * 100) / 100,
        status: "live",
        startsAt,
        endsAt,
        rsvpCount: 0,
        rsvpedByMe: false,
        launchedBy: auth.username,
      };
    });

    wsHub.broadcastEventLaunched(event);

    res.status(201).json({ event });
  })
);

// --- ADMIN TICKETS ---

router.get(
  "/api/admin/tickets",
  requireRole("helper"),
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(ticketsQuerySchema, req.query);

    const rows = (
      query.status && query.status.length > 0
        ? db
            .prepare(
              `SELECT t.*, u.username AS reporter_username
               FROM moderation_tickets t
               JOIN users u ON u.id = t.reporter_id
               WHERE t.status = ?
               ORDER BY t.created_at DESC`
            )
            .all(query.status)
        : db
            .prepare(
              `SELECT t.*, u.username AS reporter_username
               FROM moderation_tickets t
               JOIN users u ON u.id = t.reporter_id
               ORDER BY t.created_at DESC`
            )
            .all()
    ) as Parameters<typeof mapTicketRow>[0][];

    res.status(200).json({ tickets: rows.map(mapTicketRow) });
  })
);

router.patch(
  "/api/admin/tickets/:id",
  requireRole("helper"),
  asyncHandler(async (req, res) => {
    const ticketId = String(req.params.id ?? "").trim();
    const body = parseOrThrow(updateTicketSchema, req.body);
    const auth = req.auth!;
    const nowIso = new Date().toISOString();

    const ticket = runInTransaction(() => {
      const existing = db
        .prepare(`SELECT id, reporter_id, subject FROM moderation_tickets WHERE id = ?`)
        .get(ticketId) as { id: string; reporter_id: string; subject: string } | undefined;

      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Tichetul nu a fost găsit.");
      }

      db.prepare(
        `UPDATE moderation_tickets
         SET status = ?, resolution_note = COALESCE(?, resolution_note),
             assigned_to_username = ?, updated_at = ?
         WHERE id = ?`
      ).run(body.status, body.resolutionNote ?? null, auth.username, nowIso, ticketId);

      writeAuditLog({
        actorId: auth.userId,
        actorUsername: auth.username,
        actorRole: auth.role,
        action: "update_ticket",
        target: ticketId,
        payload: { status: body.status, resolutionNote: body.resolutionNote ?? null },
      });

      createNotification(
        existing.reporter_id,
        "ticket_updated",
        `Tichet actualizat: ${existing.subject}`,
        `Status nou: ${body.status}${body.resolutionNote ? ` — ${body.resolutionNote}` : ""}`
      );

      const row = db
        .prepare(
          `SELECT t.*, u.username AS reporter_username
           FROM moderation_tickets t
           JOIN users u ON u.id = t.reporter_id
           WHERE t.id = ?`
        )
        .get(ticketId) as Parameters<typeof mapTicketRow>[0];

      return mapTicketRow(row);
    });

    res.status(200).json({ ticket });
  })
);

// --- PLAYER INSPECTION & MODERATION ACTIONS ---

router.get(
  "/api/admin/players/:username",
  requireRole("helper"),
  asyncHandler(async (req, res) => {
    const username = String(req.params.username ?? "").trim();
    const target = db
      .prepare(`SELECT id FROM users WHERE username = ?`)
      .get(username) as { id: string } | undefined;

    if (!target) {
      throw new AppError(404, "NOT_FOUND", "Jucătorul nu a fost găsit.");
    }

    const user = getUserSummaryById(target.id)!;

    const ledgerRows = db
      .prepare(
        `SELECT id, kind, delta_glaci, delta_shards, balance_after, ref_id, note, created_at
         FROM ledger_entries
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(target.id) as {
      id: string;
      kind: LedgerKind;
      delta_glaci: number;
      delta_shards: number;
      balance_after: number;
      ref_id: string | null;
      note: string;
      created_at: string;
    }[];

    const ledger: LedgerEntry[] = ledgerRows.map((r) => ({
      id: r.id,
      kind: r.kind,
      deltaGlaci: r.delta_glaci,
      deltaShards: r.delta_shards,
      balanceAfter: r.balance_after,
      refId: r.ref_id,
      note: r.note,
      createdAt: r.created_at,
    }));

    const ticketRows = db
      .prepare(
        `SELECT t.*, u.username AS reporter_username
         FROM moderation_tickets t
         JOIN users u ON u.id = t.reporter_id
         WHERE t.reporter_id = ? OR LOWER(t.target_username) = LOWER(?)
         ORDER BY t.created_at DESC
         LIMIT 30`
      )
      .all(target.id, user.username) as Parameters<typeof mapTicketRow>[0][];

    res.status(200).json({
      user,
      ledger,
      tickets: ticketRows.map(mapTicketRow),
    });
  })
);

router.post(
  "/api/admin/players/:username/action",
  requireRole("moderator"),
  asyncHandler(async (req, res) => {
    const username = String(req.params.username ?? "").trim();
    const body = parseOrThrow(playerActionSchema, req.body);
    const auth = req.auth!;

    // Fine-grained RBAC checks
    if ((body.action === "grant_glaci" || body.action === "grant_shards") && ROLE_RANK[auth.role] < ROLE_RANK.admin) {
      throw new AppError(403, "FORBIDDEN", "Doar administratorii pot acorda Glaci sau Shards.");
    }
    if (body.action === "set_role" && auth.role !== "owner") {
      throw new AppError(403, "FORBIDDEN", "Doar ownerul poate modifica rolurile utilizatorilor.");
    }

    const targetRow = db
      .prepare(`SELECT id, username, role FROM users WHERE username = ?`)
      .get(username) as { id: string; username: string; role: Role } | undefined;

    if (!targetRow) {
      throw new AppError(404, "NOT_FOUND", "Jucătorul țintă nu a fost găsit.");
    }
    if (targetRow.id === auth.userId) {
      throw new AppError(403, "FORBIDDEN", "Nu poți aplica acțiuni de moderare asupra propriului cont.");
    }
    if (ROLE_RANK[targetRow.role] >= ROLE_RANK[auth.role]) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Nu poți aplica acțiuni asupra unui utilizator cu rol egal sau superior."
      );
    }

    const updatedUser = await withLock(`account:${targetRow.id}`, () =>
      runInTransaction(() => {
        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const user = db
          .prepare(`SELECT id, glaci, shards FROM users WHERE id = ?`)
          .get(targetRow.id) as { id: string; glaci: number; shards: number };

        switch (body.action) {
          case "warn": {
            createNotification(
              targetRow.id,
              "moderation_warn",
              "Avertisment Staff",
              `Ai primit un avertisment de la ${auth.username}: ${body.reason}`
            );
            break;
          }
          case "mute": {
            const mins = body.durationMinutes ?? 60;
            const until = new Date(now + mins * 60_000).toISOString();
            db.prepare(`UPDATE users SET muted_until = ? WHERE id = ?`).run(until, targetRow.id);
            createNotification(
              targetRow.id,
              "moderation_mute",
              "Ai primit Mute",
              `Nu poți scrie în chat timp de ${mins} minute. Motiv: ${body.reason}`
            );
            break;
          }
          case "unmute": {
            db.prepare(`UPDATE users SET muted_until = NULL WHERE id = ?`).run(targetRow.id);
            break;
          }
          case "ban": {
            const mins = body.durationMinutes ?? 1440;
            const until = new Date(now + mins * 60_000).toISOString();
            db.prepare(`UPDATE users SET banned_until = ? WHERE id = ?`).run(until, targetRow.id);
            db.prepare(`UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?`).run(
              nowIso,
              targetRow.id
            );
            break;
          }
          case "unban": {
            db.prepare(`UPDATE users SET banned_until = NULL WHERE id = ?`).run(targetRow.id);
            break;
          }
          case "grant_glaci": {
            if (!body.amount) {
              throw new AppError(400, "VALIDATION_ERROR", "Câmpul amount este obligatoriu pentru grant_glaci.");
            }
            const nextGlaci = Math.min(MAX_SAFE_CURRENCY, user.glaci + body.amount);
            db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(nextGlaci, targetRow.id);
            addLedgerEntry({
              userId: targetRow.id,
              kind: "admin",
              deltaGlaci: body.amount,
              balanceAfter: nextGlaci,
              note: `Acordat de ${auth.username}: ${body.reason}`,
              createdAt: nowIso,
            });
            createNotification(
              targetRow.id,
              "admin_grant",
              `+${body.amount} Glaci primiți`,
              `${auth.username} ți-a acordat ${body.amount} Glaci (${body.reason}).`
            );
            break;
          }
          case "grant_shards": {
            if (!body.amount) {
              throw new AppError(400, "VALIDATION_ERROR", "Câmpul amount este obligatoriu pentru grant_shards.");
            }
            const nextShards = Math.min(MAX_SAFE_CURRENCY, user.shards + body.amount);
            db.prepare(`UPDATE users SET shards = ? WHERE id = ?`).run(nextShards, targetRow.id);
            addLedgerEntry({
              userId: targetRow.id,
              kind: "admin",
              deltaShards: body.amount,
              balanceAfter: user.glaci,
              note: `Shards acordate de ${auth.username}: ${body.reason}`,
              createdAt: nowIso,
            });
            createNotification(
              targetRow.id,
              "admin_grant",
              `+${body.amount} Shards primite`,
              `${auth.username} ți-a acordat ${body.amount} Shards (${body.reason}).`
            );
            break;
          }
          case "set_role": {
            if (!body.role) {
              throw new AppError(400, "VALIDATION_ERROR", "Câmpul role este obligatoriu pentru set_role.");
            }
            if (body.role === "owner") {
              throw new AppError(403, "FORBIDDEN", "Nu poți atribui rolul de owner prin API.");
            }
            db.prepare(`UPDATE users SET role = ? WHERE id = ?`).run(body.role, targetRow.id);
            break;
          }
        }

        writeAuditLog({
          actorId: auth.userId,
          actorUsername: auth.username,
          actorRole: auth.role,
          action: `player_${body.action}`,
          target: targetRow.username,
          payload: {
            reason: body.reason,
            durationMinutes: body.durationMinutes ?? null,
            amount: body.amount ?? null,
            role: body.role ?? null,
          },
        });

        return getUserSummaryById(targetRow.id)!;
      })
    );

    res.status(200).json({ ok: true, user: updatedUser });
  })
);

// --- ANNOUNCEMENTS ---

router.post(
  "/api/admin/announcements",
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(createAnnouncementSchema, req.body);
    const auth = req.auth!;
    const nowIso = new Date().toISOString();
    const id = `ann_${crypto.randomUUID().slice(0, 12)}`;

    const announcement: Announcement = runInTransaction(() => {
      db.prepare(
        `INSERT INTO announcements (id, title, body, severity, pinned, author_username, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, body.title, body.body, body.severity, body.pinned ? 1 : 0, auth.username, nowIso);

      writeAuditLog({
        actorId: auth.userId,
        actorUsername: auth.username,
        actorRole: auth.role,
        action: "create_announcement",
        target: id,
        payload: { title: body.title, severity: body.severity, pinned: body.pinned },
      });

      return {
        id,
        title: body.title,
        body: body.body,
        severity: body.severity,
        pinned: body.pinned,
        authorUsername: auth.username,
        createdAt: nowIso,
      };
    });

    res.status(201).json({ announcement });
  })
);

// --- AUDIT LOG ---

router.get(
  "/api/admin/audit",
  requireRole("moderator"),
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(auditQuerySchema, req.query);
    const rows = db
      .prepare(
        `SELECT id, actor_username, actor_role, action, target, payload_json, created_at
         FROM audit_logs
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(query.limit) as {
      id: string;
      actor_username: string;
      actor_role: Role;
      action: string;
      target: string;
      payload_json: string;
      created_at: string;
    }[];

    const entries: AuditEntry[] = rows.map((r) => ({
      id: r.id,
      actorUsername: r.actor_username,
      actorRole: r.actor_role,
      action: r.action,
      target: r.target,
      payload: JSON.parse(r.payload_json) as Record<string, unknown>,
      createdAt: r.created_at,
    }));

    res.status(200).json({ entries });
  })
);

export default router;
