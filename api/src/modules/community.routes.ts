import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db, runInTransaction } from "../db/database.js";
import { createRateLimiter, optionalAuth, requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler, parseOrThrow } from "../middleware/errors.js";
import { addLedgerEntry, createNotification } from "../services/economy.js";
import { withLock, withLocks } from "../services/locks.js";
import { wsHub } from "../services/wsHub.js";
import {
  ROLE_RANK,
  type Announcement,
  type Bounty,
  type ChatChannel,
  type ChatMessage,
  type Clan,
  type LeaderboardEntry,
  type Role,
  type War,
  type WarStatus,
} from "../types/models.js";

const router = Router();

const CLAN_CREATE_COST = 5_000;

const chatRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  keyPrefix: "chat",
});

const emptyBodySchema = z.object({}).strict();

const clansQuerySchema = z
  .object({
    q: z.string().trim().max(48).optional(),
  })
  .strict();

const createClanSchema = z
  .object({
    name: z.string().trim().min(3).max(24),
    tag: z
      .string()
      .trim()
      .regex(/^[A-Z0-9]{2,5}$/, "Tag-ul clanului trebuie să aibă 2-5 caractere (A-Z, 0-9)."),
    description: z.string().trim().max(160).optional().default(""),
  })
  .strict();

const warsQuerySchema = z
  .object({
    status: z.enum(["pending", "active", "completed", "declined", ""]).optional(),
  })
  .strict();

const declareWarSchema = z
  .object({
    defenderClanId: z.string().min(1).max(64),
    wagerGlaci: z.number().int().min(1_000).max(500_000),
  })
  .strict();

const bountiesQuerySchema = z
  .object({
    status: z.enum(["open", "claimed", "expired"]).optional().default("open"),
  })
  .strict();

const createBountySchema = z
  .object({
    targetUsername: z.string().trim().min(3).max(16),
    rewardGlaci: z.number().int().min(500).max(10_000_000),
    reason: z.string().trim().min(1).max(120),
  })
  .strict();

const chatQuerySchema = z
  .object({
    channel: z.enum(["global", "trade", "clan", "staff"]).optional().default("global"),
    limit: z.coerce.number().int().min(1).max(100).optional().default(60),
  })
  .strict();

const postChatSchema = z
  .object({
    channel: z.enum(["global", "trade", "clan", "staff"]),
    content: z.string().trim().min(1).max(280),
  })
  .strict();

const announcementsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  })
  .strict();

const leaderboardQuerySchema = z
  .object({
    metric: z.enum(["glaci", "level", "reputation", "hunts"]).optional().default("glaci"),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  })
  .strict();

function getClanById(clanId: string): Clan | null {
  const row = db
    .prepare(
      `SELECT c.id, c.name, c.tag, c.description, c.leader_id, u.username AS leader_username,
              (SELECT COUNT(*) FROM users m WHERE m.clan_id = c.id) AS member_count,
              c.max_members, c.level, c.treasury_glaci, c.war_wins, c.war_losses, c.rating, c.created_at
       FROM clans c
       JOIN users u ON u.id = c.leader_id
       WHERE c.id = ?`
    )
    .get(clanId) as
    | {
        id: string;
        name: string;
        tag: string;
        description: string;
        leader_id: string;
        leader_username: string;
        member_count: number;
        max_members: number;
        level: number;
        treasury_glaci: number;
        war_wins: number;
        war_losses: number;
        rating: number;
        created_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    tag: row.tag,
    description: row.description,
    leaderId: row.leader_id,
    leaderUsername: row.leader_username,
    memberCount: row.member_count,
    maxMembers: row.max_members,
    level: row.level,
    treasuryGlaci: row.treasury_glaci,
    warWins: row.war_wins,
    warLosses: row.war_losses,
    rating: row.rating,
    createdAt: row.created_at,
  };
}

function getWarById(warId: string): War | null {
  const row = db
    .prepare(
      `SELECT w.id, w.attacker_clan_id, a.tag AS attacker_tag, a.name AS attacker_name,
              w.defender_clan_id, d.tag AS defender_tag, d.name AS defender_name,
              w.wager_glaci, w.status, w.attacker_score, w.defender_score,
              w.winner_clan_id, w.starts_at, w.ends_at, w.created_at
       FROM wars w
       JOIN clans a ON a.id = w.attacker_clan_id
       JOIN clans d ON d.id = w.defender_clan_id
       WHERE w.id = ?`
    )
    .get(warId) as
    | {
        id: string;
        attacker_clan_id: string;
        attacker_tag: string;
        attacker_name: string;
        defender_clan_id: string;
        defender_tag: string;
        defender_name: string;
        wager_glaci: number;
        status: WarStatus;
        attacker_score: number;
        defender_score: number;
        winner_clan_id: string | null;
        starts_at: string | null;
        ends_at: string | null;
        created_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    attackerClanId: row.attacker_clan_id,
    attackerTag: row.attacker_tag,
    attackerName: row.attacker_name,
    defenderClanId: row.defender_clan_id,
    defenderTag: row.defender_tag,
    defenderName: row.defender_name,
    wagerGlaci: row.wager_glaci,
    status: row.status,
    attackerScore: row.attacker_score,
    defenderScore: row.defender_score,
    winnerClanId: row.winner_clan_id,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
  };
}

// --- CLANS ---

router.get(
  "/api/clans",
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(clansQuerySchema, req.query);

    const rows = (
      query.q && query.q.length > 0
        ? db
            .prepare(
              `SELECT c.id, c.name, c.tag, c.description, c.leader_id, u.username AS leader_username,
                      (SELECT COUNT(*) FROM users m WHERE m.clan_id = c.id) AS member_count,
                      c.max_members, c.level, c.treasury_glaci, c.war_wins, c.war_losses, c.rating, c.created_at
               FROM clans c
               JOIN users u ON u.id = c.leader_id
               WHERE LOWER(c.name) LIKE ? OR LOWER(c.tag) LIKE ?
               ORDER BY c.rating DESC, c.created_at ASC`
            )
            .all(`%${query.q.toLowerCase()}%`, `%${query.q.toLowerCase()}%`)
        : db
            .prepare(
              `SELECT c.id, c.name, c.tag, c.description, c.leader_id, u.username AS leader_username,
                      (SELECT COUNT(*) FROM users m WHERE m.clan_id = c.id) AS member_count,
                      c.max_members, c.level, c.treasury_glaci, c.war_wins, c.war_losses, c.rating, c.created_at
               FROM clans c
               JOIN users u ON u.id = c.leader_id
               ORDER BY c.rating DESC, c.created_at ASC`
            )
            .all()
    ) as {
      id: string;
      name: string;
      tag: string;
      description: string;
      leader_id: string;
      leader_username: string;
      member_count: number;
      max_members: number;
      level: number;
      treasury_glaci: number;
      war_wins: number;
      war_losses: number;
      rating: number;
      created_at: string;
    }[];

    const clans: Clan[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      tag: r.tag,
      description: r.description,
      leaderId: r.leader_id,
      leaderUsername: r.leader_username,
      memberCount: r.member_count,
      maxMembers: r.max_members,
      level: r.level,
      treasuryGlaci: r.treasury_glaci,
      warWins: r.war_wins,
      warLosses: r.war_losses,
      rating: r.rating,
      createdAt: r.created_at,
    }));

    res.status(200).json({ clans });
  })
);

router.post(
  "/api/clans",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(createClanSchema, req.body);
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const user = db
          .prepare(`SELECT glaci, clan_id FROM users WHERE id = ?`)
          .get(userId) as { glaci: number; clan_id: string | null };

        if (user.clan_id) {
          throw new AppError(409, "CONFLICT", "Ești deja membru într-un clan. Părăsește-l mai întâi.");
        }
        if (user.glaci < CLAN_CREATE_COST) {
          throw new AppError(
            409,
            "INSUFFICIENT_FUNDS",
            `Ai nevoie de ${CLAN_CREATE_COST} Glaci pentru a fonda un clan.`
          );
        }

        const dup = db
          .prepare(`SELECT id FROM clans WHERE name = ? OR tag = ?`)
          .get(body.name, body.tag);
        if (dup) {
          throw new AppError(409, "CONFLICT", "Există deja un clan cu acest nume sau tag.");
        }

        const nowIso = new Date().toISOString();
        const clanId = `cln_${crypto.randomUUID().slice(0, 12)}`;
        const newPurse = user.glaci - CLAN_CREATE_COST;

        db.prepare(
          `INSERT INTO clans (id, name, tag, description, leader_id, treasury_glaci, created_at)
           VALUES (?, ?, ?, ?, ?, 2000, ?)`
        ).run(clanId, body.name, body.tag, body.description, userId, nowIso);

        db.prepare(`UPDATE users SET glaci = ?, clan_id = ? WHERE id = ?`).run(
          newPurse,
          clanId,
          userId
        );

        addLedgerEntry({
          userId,
          kind: "war",
          deltaGlaci: -CLAN_CREATE_COST,
          balanceAfter: newPurse,
          refId: clanId,
          note: `Fondare clan [${body.tag}] ${body.name}`,
          createdAt: nowIso,
        });

        return { clan: getClanById(clanId)!, purseGlaci: newPurse };
      })
    );

    res.status(201).json(result);
  })
);

router.post(
  "/api/clans/:id/join",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const clanId = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const clan = await withLocks([`account:${userId}`, `clan:${clanId}`], () =>
      runInTransaction(() => {
        const user = db.prepare(`SELECT clan_id FROM users WHERE id = ?`).get(userId) as {
          clan_id: string | null;
        };
        if (user.clan_id) {
          throw new AppError(409, "CONFLICT", "Ești deja într-un clan.");
        }

        const target = getClanById(clanId);
        if (!target) {
          throw new AppError(404, "NOT_FOUND", "Clanul nu a fost găsit.");
        }
        if (target.memberCount >= target.maxMembers) {
          throw new AppError(409, "CONFLICT", "Clanul a atins numărul maxim de membri.");
        }

        db.prepare(`UPDATE users SET clan_id = ? WHERE id = ?`).run(clanId, userId);
        return getClanById(clanId)!;
      })
    );

    res.status(200).json({ clan });
  })
);

router.post(
  "/api/clans/leave",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const userId = req.auth!.userId;

    const peek = db.prepare(`SELECT clan_id FROM users WHERE id = ?`).get(userId) as {
      clan_id: string | null;
    };
    if (!peek.clan_id) {
      throw new AppError(409, "CONFLICT", "Nu faci parte din niciun clan.");
    }

    const clanId = peek.clan_id;
    await withLocks([`account:${userId}`, `clan:${clanId}`], () =>
      runInTransaction(() => {
        const clan = db
          .prepare(`SELECT id, leader_id FROM clans WHERE id = ?`)
          .get(clanId) as { id: string; leader_id: string } | undefined;

        db.prepare(`UPDATE users SET clan_id = NULL WHERE id = ?`).run(userId);

        if (clan && clan.leader_id === userId) {
          const otherMember = db
            .prepare(`SELECT id FROM users WHERE clan_id = ? ORDER BY created_at ASC LIMIT 1`)
            .get(clanId) as { id: string } | undefined;

          if (otherMember) {
            db.prepare(`UPDATE clans SET leader_id = ? WHERE id = ?`).run(otherMember.id, clanId);
          } else {
            const activeWar = db
              .prepare(
                `SELECT id FROM wars WHERE (challenger_clan_id = ? OR defender_clan_id = ?) AND status IN ('pending', 'active') LIMIT 1`
              )
              .get(clanId, clanId);
            if (activeWar) {
              throw new AppError(409, "CONFLICT", "Nu poți dizolva clanul cât timp există un război activ sau în așteptare.");
            }
            db.prepare(`DELETE FROM clans WHERE id = ?`).run(clanId);
          }
        }
      })
    );

    res.status(200).json({ ok: true });
  })
);

// --- CLAN WARS ---

router.get(
  "/api/wars",
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(warsQuerySchema, req.query);

    const rows = (
      query.status && query.status.length > 0
        ? db
            .prepare(
              `SELECT w.id, w.attacker_clan_id, a.tag AS attacker_tag, a.name AS attacker_name,
                      w.defender_clan_id, d.tag AS defender_tag, d.name AS defender_name,
                      w.wager_glaci, w.status, w.attacker_score, w.defender_score,
                      w.winner_clan_id, w.starts_at, w.ends_at, w.created_at
               FROM wars w
               JOIN clans a ON a.id = w.attacker_clan_id
               JOIN clans d ON d.id = w.defender_clan_id
               WHERE w.status = ?
               ORDER BY w.created_at DESC`
            )
            .all(query.status)
        : db
            .prepare(
              `SELECT w.id, w.attacker_clan_id, a.tag AS attacker_tag, a.name AS attacker_name,
                      w.defender_clan_id, d.tag AS defender_tag, d.name AS defender_name,
                      w.wager_glaci, w.status, w.attacker_score, w.defender_score,
                      w.winner_clan_id, w.starts_at, w.ends_at, w.created_at
               FROM wars w
               JOIN clans a ON a.id = w.attacker_clan_id
               JOIN clans d ON d.id = w.defender_clan_id
               ORDER BY w.created_at DESC`
            )
            .all()
    ) as {
      id: string;
      attacker_clan_id: string;
      attacker_tag: string;
      attacker_name: string;
      defender_clan_id: string;
      defender_tag: string;
      defender_name: string;
      wager_glaci: number;
      status: WarStatus;
      attacker_score: number;
      defender_score: number;
      winner_clan_id: string | null;
      starts_at: string | null;
      ends_at: string | null;
      created_at: string;
    }[];

    const wars: War[] = rows.map((r) => ({
      id: r.id,
      attackerClanId: r.attacker_clan_id,
      attackerTag: r.attacker_tag,
      attackerName: r.attacker_name,
      defenderClanId: r.defender_clan_id,
      defenderTag: r.defender_tag,
      defenderName: r.defender_name,
      wagerGlaci: r.wager_glaci,
      status: r.status,
      attackerScore: r.attacker_score,
      defenderScore: r.defender_score,
      winnerClanId: r.winner_clan_id,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      createdAt: r.created_at,
    }));

    res.status(200).json({ wars });
  })
);

router.post(
  "/api/wars/declare",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(declareWarSchema, req.body);
    const userId = req.auth!.userId;

    const user = db.prepare(`SELECT clan_id FROM users WHERE id = ?`).get(userId) as {
      clan_id: string | null;
    };
    if (!user.clan_id) {
      throw new AppError(403, "FORBIDDEN", "Trebuie să fii liderul unui clan pentru a declara război.");
    }
    const attackerClanId = user.clan_id;
    if (attackerClanId === body.defenderClanId) {
      throw new AppError(409, "CONFLICT", "Nu poți declara război propriului clan.");
    }

    const war = await withLocks([`clan:${attackerClanId}`, `clan:${body.defenderClanId}`], () =>
      runInTransaction(() => {
        const attacker = db
          .prepare(`SELECT id, leader_id, treasury_glaci, name FROM clans WHERE id = ?`)
          .get(attackerClanId) as
          | { id: string; leader_id: string; treasury_glaci: number; name: string }
          | undefined;

        if (!attacker || attacker.leader_id !== userId) {
          throw new AppError(403, "FORBIDDEN", "Doar liderul clanului poate declara război.");
        }

        const defender = db
          .prepare(`SELECT id, leader_id, name FROM clans WHERE id = ?`)
          .get(body.defenderClanId) as
          | { id: string; leader_id: string; name: string }
          | undefined;

        if (!defender) {
          throw new AppError(404, "NOT_FOUND", "Clanul țintă nu a fost găsit.");
        }

        if (attacker.treasury_glaci < body.wagerGlaci) {
          throw new AppError(
            409,
            "INSUFFICIENT_FUNDS",
            "Trezoreria clanului nu are suficienți Glaci pentru miza războiului."
          );
        }

        const nowIso = new Date().toISOString();
        const warId = `war_${crypto.randomUUID().slice(0, 12)}`;

        db.prepare(`UPDATE clans SET treasury_glaci = treasury_glaci - ? WHERE id = ?`).run(
          body.wagerGlaci,
          attackerClanId
        );

        db.prepare(
          `INSERT INTO wars (id, attacker_clan_id, defender_clan_id, wager_glaci, status, created_at)
           VALUES (?, ?, ?, ?, 'pending', ?)`
        ).run(warId, attackerClanId, body.defenderClanId, body.wagerGlaci, nowIso);

        createNotification(
          defender.leader_id,
          "war_declared",
          "Declarație de Război!",
          `Clanul ${attacker.name} a provocat ${defender.name} pentru o miză de ${body.wagerGlaci} Glaci.`
        );

        return getWarById(warId)!;
      })
    );

    res.status(201).json({ war });
  })
);

router.post(
  "/api/wars/:id/accept",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const warId = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const peek = db
      .prepare(`SELECT id, attacker_clan_id, defender_clan_id FROM wars WHERE id = ?`)
      .get(warId) as
      | { id: string; attacker_clan_id: string; defender_clan_id: string }
      | undefined;

    if (!peek) {
      throw new AppError(404, "NOT_FOUND", "Războiul nu a fost găsit.");
    }

    const war = await withLocks(
      [`clan:${peek.attacker_clan_id}`, `clan:${peek.defender_clan_id}`],
      () =>
        runInTransaction(() => {
          const w = db
            .prepare(
              `SELECT id, attacker_clan_id, defender_clan_id, wager_glaci, status FROM wars WHERE id = ?`
            )
            .get(warId) as
            | {
                id: string;
                attacker_clan_id: string;
                defender_clan_id: string;
                wager_glaci: number;
                status: WarStatus;
              }
            | undefined;

          if (!w || w.status !== "pending") {
            throw new AppError(409, "CONFLICT", "Această provocare nu mai poate fi acceptată.");
          }

          const defender = db
            .prepare(`SELECT id, leader_id, treasury_glaci FROM clans WHERE id = ?`)
            .get(w.defender_clan_id) as
            | { id: string; leader_id: string; treasury_glaci: number }
            | undefined;

          if (!defender || defender.leader_id !== userId) {
            throw new AppError(403, "FORBIDDEN", "Doar liderul clanului provocat poate accepta războiul.");
          }
          if (defender.treasury_glaci < w.wager_glaci) {
            throw new AppError(
              409,
              "INSUFFICIENT_FUNDS",
              "Trezoreria clanului nu are suficienți Glaci pentru a egala miza."
            );
          }

          const now = Date.now();
          const startsAt = new Date(now).toISOString();
          const endsAt = new Date(now + 24 * 3600 * 1000).toISOString();

          db.prepare(`UPDATE clans SET treasury_glaci = treasury_glaci - ? WHERE id = ?`).run(
            w.wager_glaci,
            w.defender_clan_id
          );
          db.prepare(
            `UPDATE wars SET status = 'active', starts_at = ?, ends_at = ? WHERE id = ?`
          ).run(startsAt, endsAt, warId);

          return getWarById(warId)!;
        })
    );

    res.status(200).json({ war });
  })
);

// --- BOUNTIES (Recompense) ---

router.get(
  "/api/bounties",
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(bountiesQuerySchema, req.query);
    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE bounties SET status = 'expired' WHERE status = 'open' AND expires_at <= ?`).run(
      nowIso
    );

    const rows = db
      .prepare(
        `SELECT b.id, b.creator_id, u.username AS creator_username, b.target_username,
                b.reward_glaci, b.reason, b.status, b.claimed_by_username, b.expires_at, b.created_at
         FROM bounties b
         JOIN users u ON u.id = b.creator_id
         WHERE b.status = ?
         ORDER BY b.reward_glaci DESC, b.created_at DESC`
      )
      .all(query.status) as {
      id: string;
      creator_id: string;
      creator_username: string;
      target_username: string;
      reward_glaci: number;
      reason: string;
      status: "open" | "claimed" | "expired";
      claimed_by_username: string | null;
      expires_at: string;
      created_at: string;
    }[];

    const bounties: Bounty[] = rows.map((r) => ({
      id: r.id,
      creatorId: r.creator_id,
      creatorUsername: r.creator_username,
      targetUsername: r.target_username,
      rewardGlaci: r.reward_glaci,
      reason: r.reason,
      status: r.status,
      claimedByUsername: r.claimed_by_username,
      expiresAt: r.expires_at,
      createdAt: r.created_at,
    }));

    res.status(200).json({ bounties });
  })
);

router.post(
  "/api/bounties",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(createBountySchema, req.body);
    const creatorId = req.auth!.userId;
    const creatorUsername = req.auth!.username;

    if (body.targetUsername.toLowerCase() === creatorUsername.toLowerCase()) {
      throw new AppError(409, "CONFLICT", "Nu poți pune o recompensă pe propriul cap.");
    }

    const result = await withLock(`account:${creatorId}`, () =>
      runInTransaction(() => {
        const target = db
          .prepare(`SELECT id, username FROM users WHERE username = ?`)
          .get(body.targetUsername) as { id: string; username: string } | undefined;

        if (!target) {
          throw new AppError(404, "NOT_FOUND", "Jucătorul țintă nu a fost găsit.");
        }

        const creator = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(creatorId) as {
          glaci: number;
        };
        if (creator.glaci < body.rewardGlaci) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru recompensă.");
        }

        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const expiresAt = new Date(now + 72 * 3600 * 1000).toISOString();
        const bountyId = `bnt_${crypto.randomUUID().slice(0, 12)}`;
        const newPurse = creator.glaci - body.rewardGlaci;

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, creatorId);
        db.prepare(
          `INSERT INTO bounties (
            id, creator_id, target_username, reward_glaci, reason, status, expires_at, created_at
          ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`
        ).run(bountyId, creatorId, target.username, body.rewardGlaci, body.reason, expiresAt, nowIso);

        addLedgerEntry({
          userId: creatorId,
          kind: "bounty",
          deltaGlaci: -body.rewardGlaci,
          balanceAfter: newPurse,
          refId: bountyId,
          note: `Recompensă plasată pe ${target.username}`,
          createdAt: nowIso,
        });

        createNotification(
          target.id,
          "bounty_placed",
          "Recompensă pe capul tău!",
          `${creatorUsername} a plasat o recompensă de ${body.rewardGlaci} Glaci: "${body.reason}".`
        );

        const bounty: Bounty = {
          id: bountyId,
          creatorId,
          creatorUsername,
          targetUsername: target.username,
          rewardGlaci: body.rewardGlaci,
          reason: body.reason,
          status: "open",
          claimedByUsername: null,
          expiresAt,
          createdAt: nowIso,
        };

        return { bounty, purseGlaci: newPurse };
      })
    );

    res.status(201).json(result);
  })
);

// --- CHAT ---

router.get(
  "/api/chat",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(chatQuerySchema, req.query);
    const auth = req.auth;

    if (query.channel === "staff") {
      if (!auth) throw new AppError(401, "UNAUTHORIZED", "Autentificarea este necesară.");
      if (ROLE_RANK[auth.role] < ROLE_RANK.helper) {
        throw new AppError(403, "FORBIDDEN", "Canalul staff este rezervat echipei.");
      }
    }

    if (query.channel === "clan") {
      if (!auth) throw new AppError(401, "UNAUTHORIZED", "Autentificarea este necesară.");
      if (!auth.clanId) {
        res.status(200).json({ messages: [] });
        return;
      }
    }

    const rows = (
      query.channel === "clan"
        ? db
            .prepare(
              `SELECT m.id, m.channel, m.sender_id, u.username AS sender_username,
                      u.role AS sender_role, c.tag AS clan_tag, m.content, m.created_at
               FROM chat_messages m
               JOIN users u ON u.id = m.sender_id
               LEFT JOIN clans c ON c.id = u.clan_id
               WHERE m.channel = 'clan' AND m.clan_id = ?
               ORDER BY m.created_at DESC
               LIMIT ?`
            )
            .all(auth!.clanId, query.limit)
        : db
            .prepare(
              `SELECT m.id, m.channel, m.sender_id, u.username AS sender_username,
                      u.role AS sender_role, c.tag AS clan_tag, m.content, m.created_at
               FROM chat_messages m
               JOIN users u ON u.id = m.sender_id
               LEFT JOIN clans c ON c.id = u.clan_id
               WHERE m.channel = ?
               ORDER BY m.created_at DESC
               LIMIT ?`
            )
            .all(query.channel, query.limit)
    ) as {
      id: string;
      channel: ChatChannel;
      sender_id: string;
      sender_username: string;
      sender_role: Role;
      clan_tag: string | null;
      content: string;
      created_at: string;
    }[];

    rows.reverse();
    const messages: ChatMessage[] = rows.map((r) => ({
      id: r.id,
      channel: r.channel,
      senderId: r.sender_id,
      senderUsername: r.sender_username,
      senderRole: r.sender_role,
      clanTag: r.clan_tag,
      content: r.content,
      createdAt: r.created_at,
    }));

    res.status(200).json({ messages });
  })
);

router.post(
  "/api/chat",
  requireAuth,
  chatRateLimiter,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(postChatSchema, req.body);
    const auth = req.auth!;

    if (body.channel === "staff" && ROLE_RANK[auth.role] < ROLE_RANK.helper) {
      throw new AppError(403, "FORBIDDEN", "Nu ai permisiunea de a scrie pe canalul staff.");
    }

    const userRow = db
      .prepare(
        `SELECT u.muted_until, u.clan_id, c.tag AS clan_tag
         FROM users u
         LEFT JOIN clans c ON c.id = u.clan_id
         WHERE u.id = ?`
      )
      .get(auth.userId) as
      | { muted_until: string | null; clan_id: string | null; clan_tag: string | null }
      | undefined;

    if (userRow?.muted_until && Date.parse(userRow.muted_until) > Date.now()) {
      throw new AppError(
        403,
        "FORBIDDEN",
        `Ești pe mute până la ${userRow.muted_until}.`
      );
    }

    if (body.channel === "clan" && !userRow?.clan_id) {
      throw new AppError(409, "CONFLICT", "Trebuie să faci parte dintr-un clan pentru chat-ul de clan.");
    }

    const msgId = `msg_${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();
    const clanIdForRow = body.channel === "clan" ? userRow!.clan_id : null;

    db.prepare(
      `INSERT INTO chat_messages (id, channel, clan_id, sender_id, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(msgId, body.channel, clanIdForRow, auth.userId, body.content, nowIso);

    const message: ChatMessage = {
      id: msgId,
      channel: body.channel,
      senderId: auth.userId,
      senderUsername: auth.username,
      senderRole: auth.role,
      clanTag: userRow?.clan_tag ?? null,
      content: body.content,
      createdAt: nowIso,
    };

    wsHub.broadcastChatMessage(message, clanIdForRow);

    res.status(201).json({ message });
  })
);

// --- ANNOUNCEMENTS ---

router.get(
  "/api/announcements",
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(announcementsQuerySchema, req.query);
    const rows = db
      .prepare(
        `SELECT id, title, body, severity, pinned, author_username, created_at
         FROM announcements
         ORDER BY pinned DESC, created_at DESC
         LIMIT ?`
      )
      .all(query.limit) as {
      id: string;
      title: string;
      body: string;
      severity: "info" | "warning" | "event";
      pinned: number;
      author_username: string;
      created_at: string;
    }[];

    const announcements: Announcement[] = rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      severity: r.severity,
      pinned: r.pinned === 1,
      authorUsername: r.author_username,
      createdAt: r.created_at,
    }));

    res.status(200).json({ announcements });
  })
);

// --- LEADERBOARD ---

router.get(
  "/api/leaderboard",
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(leaderboardQuerySchema, req.query);

    let sql: string;
    if (query.metric === "level") {
      sql = `SELECT u.username, u.display_name, u.role, c.tag AS clan_tag, u.level AS metric_value, u.level
             FROM users u
             LEFT JOIN clans c ON c.id = u.clan_id
             ORDER BY u.level DESC, u.xp DESC
             LIMIT ?`;
    } else if (query.metric === "reputation") {
      sql = `SELECT u.username, u.display_name, u.role, c.tag AS clan_tag, u.reputation AS metric_value, u.level
             FROM users u
             LEFT JOIN clans c ON c.id = u.clan_id
             ORDER BY u.reputation DESC, u.level DESC
             LIMIT ?`;
    } else if (query.metric === "hunts") {
      sql = `SELECT u.username, u.display_name, u.role, c.tag AS clan_tag,
                    (SELECT COUNT(*) FROM hunt_runs h WHERE h.user_id = u.id AND h.outcome = 'victory') AS metric_value,
                    u.level
             FROM users u
             LEFT JOIN clans c ON c.id = u.clan_id
             ORDER BY metric_value DESC, u.level DESC
             LIMIT ?`;
    } else {
      sql = `SELECT u.username, u.display_name, u.role, c.tag AS clan_tag,
                    (u.glaci + COALESCE(b.balance, 0)) AS metric_value, u.level
             FROM users u
             LEFT JOIN clans c ON c.id = u.clan_id
             LEFT JOIN bank_accounts b ON b.user_id = u.id
             ORDER BY metric_value DESC, u.level DESC
             LIMIT ?`;
    }

    const rows = db.prepare(sql).all(query.limit) as {
      username: string;
      display_name: string;
      role: Role;
      clan_tag: string | null;
      metric_value: number;
      level: number;
    }[];

    const entries: LeaderboardEntry[] = rows.map((r, index) => ({
      rank: index + 1,
      username: r.username,
      displayName: r.display_name,
      role: r.role,
      clanTag: r.clan_tag,
      metricValue: r.metric_value,
      level: r.level,
    }));

    res.status(200).json({ metric: query.metric, entries });
  })
);

export default router;
