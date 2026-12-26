import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db, runInTransaction } from "../db/database.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler, parseOrThrow } from "../middleware/errors.js";
import {
  addLedgerEntry,
  addVaultItem,
  buildFrostHuntsForUser,
  extractorMetricsForLevel,
  HUNT_DEFINITIONS,
  mapServerEvent,
  MAX_SAFE_CURRENCY,
  recalculateAndMapExtractor,
  round2,
  settleUserHunts,
  syncServerEventStatuses,
} from "../services/economy.js";
import { withLock } from "../services/locks.js";
import type {
  ArchonCandidate,
  Extractor,
  HuntParty,
  PerkCode,
  ServerEvent,
} from "../types/models.js";

const router = Router();

const emptyBodySchema = z.object({}).strict();

const startHuntSchema = z
  .object({
    huntCode: z.enum(["frost_wolf", "glacier_golem", "aurora_wyrm", "arch_lich"]),
    partyId: z.string().min(1).max(64).optional(),
  })
  .strict();

const huntPartiesQuerySchema = z
  .object({
    huntCode: z.enum(["frost_wolf", "glacier_golem", "aurora_wyrm", "arch_lich", ""]).optional(),
  })
  .strict();

const archonVoteSchema = z
  .object({
    candidateId: z.string().min(1).max(64),
  })
  .strict();

const eventsQuerySchema = z
  .object({
    status: z.enum(["live", "scheduled", "ended", ""]).optional(),
  })
  .strict();

function loadArchonState(userId?: string): {
  cycleId: string;
  endsAt: string;
  totalVotes: number;
  currentArchon: string;
  candidates: ArchonCandidate[];
} {
  const cycle = db
    .prepare(
      `SELECT cycle_id, current_archon, ends_at
       FROM archon_cycles
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get() as { cycle_id: string; current_archon: string; ends_at: string } | undefined;

  if (!cycle) {
    throw new AppError(404, "NOT_FOUND", "Nu există un ciclu activ de alegeri Arhonte.");
  }

  const candRows = db
    .prepare(
      `SELECT c.id, c.cycle_id, c.name, c.title, c.perk_title, c.perk_description, c.perk_code,
              (SELECT COUNT(*) FROM archon_votes v WHERE v.candidate_id = c.id AND v.cycle_id = c.cycle_id) AS votes
       FROM archon_candidates c
       WHERE c.cycle_id = ?
       ORDER BY votes DESC, c.name ASC`
    )
    .all(cycle.cycle_id) as {
    id: string;
    cycle_id: string;
    name: string;
    title: string;
    perk_title: string;
    perk_description: string;
    perk_code: PerkCode;
    votes: number;
  }[];

  const myVote = userId
    ? (db
        .prepare(`SELECT candidate_id FROM archon_votes WHERE cycle_id = ? AND user_id = ?`)
        .get(cycle.cycle_id, userId) as { candidate_id: string } | undefined)
    : undefined;

  const totalVotes = candRows.reduce((acc, c) => acc + c.votes, 0);

  const candidates: ArchonCandidate[] = candRows.map((c) => ({
    id: c.id,
    cycleId: c.cycle_id,
    name: c.name,
    title: c.title,
    perkTitle: c.perk_title,
    perkDescription: c.perk_description,
    perkCode: c.perk_code,
    votes: c.votes,
    votePct: totalVotes > 0 ? round2((c.votes / totalVotes) * 100) : 0,
    votedByMe: myVote?.candidate_id === c.id,
  }));

  return {
    cycleId: cycle.cycle_id,
    endsAt: cycle.ends_at,
    totalVotes,
    currentArchon: cycle.current_archon,
    candidates,
  };
}

// --- EXTRACTORS ---

router.get(
  "/api/extractors",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const extractors = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const ids = db
          .prepare(`SELECT id FROM extractors WHERE user_id = ? ORDER BY slot_index ASC`)
          .all(userId) as { id: string }[];
        const now = new Date();
        const list: Extractor[] = [];
        for (const row of ids) {
          const ext = recalculateAndMapExtractor(row.id, now);
          if (ext) list.push(ext);
        }
        return list;
      })
    );

    res.status(200).json({ extractors });
  })
);

router.post(
  "/api/extractors/:id/collect",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const extractorId = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const own = db
          .prepare(`SELECT id, item_id FROM extractors WHERE id = ? AND user_id = ?`)
          .get(extractorId, userId) as { id: string; item_id: string } | undefined;

        if (!own) {
          throw new AppError(404, "NOT_FOUND", "Extractorul nu a fost găsit.");
        }

        const now = new Date();
        const recalculated = recalculateAndMapExtractor(extractorId, now)!;
        if (recalculated.storedQty <= 0) {
          throw new AppError(409, "CONFLICT", "Extractorul nu are resurse acumulate de colectat.");
        }

        const collectedQty = recalculated.storedQty;
        const nowIso = now.toISOString();
        db.prepare(
          `UPDATE extractors SET stored_qty = 0, last_calculated_at = ? WHERE id = ?`
        ).run(nowIso, extractorId);

        const vaultItem = addVaultItem({
          userId,
          itemId: own.item_id,
          quantity: collectedQty,
          source: "extractor",
        });

        const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as {
          glaci: number;
        };
        addLedgerEntry({
          userId,
          kind: "extractor",
          deltaGlaci: 0,
          balanceAfter: user.glaci,
          refId: vaultItem.id,
          note: `Colectare extractor: ${collectedQty}x ${recalculated.itemName}`,
          createdAt: nowIso,
        });

        const updatedExtractor: Extractor = {
          ...recalculated,
          storedQty: 0,
          lastCalculatedAt: nowIso,
        };

        return { collectedQty, extractor: updatedExtractor, vaultItem };
      })
    );

    res.status(200).json(result);
  })
);

router.post(
  "/api/extractors/:id/refuel",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const extractorId = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const own = db
          .prepare(`SELECT id, level FROM extractors WHERE id = ? AND user_id = ?`)
          .get(extractorId, userId) as { id: string; level: number } | undefined;

        if (!own) {
          throw new AppError(404, "NOT_FOUND", "Extractorul nu a fost găsit.");
        }

        const now = new Date();
        const current = recalculateAndMapExtractor(extractorId, now)!;
        const costGlaci = current.fuelCostPerRefill;

        const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as {
          glaci: number;
        };
        if (user.glaci < costGlaci) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru realimentare.");
        }

        const newPurse = user.glaci - costGlaci;
        const nowIso = now.toISOString();

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
        db.prepare(
          `UPDATE extractors SET fuel_seconds_remaining = ?, last_calculated_at = ? WHERE id = ?`
        ).run(current.maxFuelSeconds, nowIso, extractorId);

        addLedgerEntry({
          userId,
          kind: "extractor",
          deltaGlaci: -costGlaci,
          balanceAfter: newPurse,
          refId: extractorId,
          note: `Realimentare ${current.name}`,
          createdAt: nowIso,
        });

        const extractor = recalculateAndMapExtractor(extractorId, now)!;
        return { costGlaci, purseGlaci: newPurse, extractor };
      })
    );

    res.status(200).json(result);
  })
);

router.post(
  "/api/extractors/:id/upgrade",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const extractorId = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const own = db
          .prepare(`SELECT id, level, name FROM extractors WHERE id = ? AND user_id = ?`)
          .get(extractorId, userId) as { id: string; level: number; name: string } | undefined;

        if (!own) {
          throw new AppError(404, "NOT_FOUND", "Extractorul nu a fost găsit.");
        }

        const now = new Date();
        const current = recalculateAndMapExtractor(extractorId, now)!;
        if (current.upgradeCost === null || own.level >= 10) {
          throw new AppError(409, "CONFLICT", "Extractorul este deja la nivelul maxim (10).");
        }

        const costGlaci = current.upgradeCost;
        const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as {
          glaci: number;
        };
        if (user.glaci < costGlaci) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru upgrade.");
        }

        const nextLevel = own.level + 1;
        const nextMetrics = extractorMetricsForLevel(nextLevel);
        const newPurse = user.glaci - costGlaci;
        const nowIso = now.toISOString();

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
        db.prepare(
          `UPDATE extractors
           SET level = ?, fuel_seconds_remaining = ?, last_calculated_at = ?
           WHERE id = ?`
        ).run(nextLevel, nextMetrics.maxFuelSeconds, nowIso, extractorId);

        addLedgerEntry({
          userId,
          kind: "extractor",
          deltaGlaci: -costGlaci,
          balanceAfter: newPurse,
          refId: extractorId,
          note: `Upgrade ${own.name} la Nivel ${nextLevel}`,
          createdAt: nowIso,
        });

        const extractor = recalculateAndMapExtractor(extractorId, now)!;
        return { costGlaci, purseGlaci: newPurse, extractor };
      })
    );

    res.status(200).json(result);
  })
);

// --- FROST HUNTS ---

router.get(
  "/api/hunts",
  requireAuth,
  asyncHandler(async (req, res) => {
    const hunts = buildFrostHuntsForUser(req.auth!.userId);
    res.status(200).json({ hunts });
  })
);

router.post(
  "/api/hunts/start",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(startHuntSchema, req.body);
    const userId = req.auth!.userId;

    const def = HUNT_DEFINITIONS.find((h) => h.code === body.huntCode);
    if (!def) {
      throw new AppError(404, "NOT_FOUND", "Vânătoarea nu a fost găsită.");
    }

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        settleUserHunts(userId);

        const active = db
          .prepare(
            `SELECT id FROM hunt_runs
             WHERE user_id = ? AND hunt_code = ? AND outcome = 'pending'
             LIMIT 1`
          )
          .get(userId, def.code);

        if (active) {
          throw new AppError(423, "COOLDOWN_ACTIVE", "Ai deja o expediție activă pentru acest boss.");
        }

        const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as {
          glaci: number;
        };
        if (user.glaci < def.entryCostGlaci) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru taxa de intrare.");
        }

        const now = Date.now();
        const startedAt = new Date(now).toISOString();
        const completesAt = new Date(now + def.durationSeconds * 1000).toISOString();
        const runId = `hnt_${crypto.randomUUID().slice(0, 12)}`;
        const newPurse = user.glaci - def.entryCostGlaci;

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
        db.prepare(
          `INSERT INTO hunt_runs (id, user_id, hunt_code, party_id, started_at, completes_at, outcome)
           VALUES (?, ?, ?, ?, ?, ?, 'pending')`
        ).run(runId, userId, def.code, body.partyId ?? null, startedAt, completesAt);

        addLedgerEntry({
          userId,
          kind: "hunt",
          deltaGlaci: -def.entryCostGlaci,
          balanceAfter: newPurse,
          refId: runId,
          note: `Start Frost Hunt: ${def.name}`,
          createdAt: startedAt,
        });

        const hunts = buildFrostHuntsForUser(userId);
        const hunt = hunts.find((h) => h.code === def.code)!;
        return { hunt, purseGlaci: newPurse };
      })
    );

    // Schedule automatic server-side settlement & WebSocket notification upon completion
    const timer = setTimeout(() => {
      void withLock(`account:${userId}`, () => {
        settleUserHunts(userId);
      });
    }, def.durationSeconds * 1000 + 250);
    timer.unref();

    res.status(201).json(result);
  })
);

router.get(
  "/api/hunts/parties",
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(huntPartiesQuerySchema, req.query);

    const rows = (
      query.huntCode && query.huntCode.length > 0
        ? db
            .prepare(
              `SELECT p.id, p.hunt_code, u.username AS leader_username, p.members_json, p.max_size, p.status
               FROM hunt_parties p
               JOIN users u ON u.id = p.leader_id
               WHERE p.hunt_code = ?
               ORDER BY p.created_at DESC
               LIMIT 30`
            )
            .all(query.huntCode)
        : db
            .prepare(
              `SELECT p.id, p.hunt_code, u.username AS leader_username, p.members_json, p.max_size, p.status
               FROM hunt_parties p
               JOIN users u ON u.id = p.leader_id
               ORDER BY p.created_at DESC
               LIMIT 30`
            )
            .all()
    ) as {
      id: string;
      hunt_code: string;
      leader_username: string;
      members_json: string;
      max_size: number;
      status: "recruiting" | "in_progress";
    }[];

    const parties: HuntParty[] = rows.map((r) => ({
      id: r.id,
      huntCode: r.hunt_code,
      leaderUsername: r.leader_username,
      members: JSON.parse(r.members_json) as string[],
      maxSize: r.max_size,
      status: r.status,
    }));

    res.status(200).json({ parties });
  })
);

// --- ARCHON ELECTIONS ---

router.get(
  "/api/archon",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const state = loadArchonState(req.auth?.userId);
    res.status(200).json(state);
  })
);

router.post(
  "/api/archon/vote",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(archonVoteSchema, req.body);
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const cycle = db
          .prepare(`SELECT cycle_id, ends_at FROM archon_cycles ORDER BY created_at DESC LIMIT 1`)
          .get() as { cycle_id: string; ends_at: string } | undefined;

        if (!cycle) {
          throw new AppError(404, "NOT_FOUND", "Nu există un ciclu activ de alegeri.");
        }
        if (Date.parse(cycle.ends_at) <= Date.now()) {
          throw new AppError(409, "CONFLICT", "Ciclul de alegeri s-a încheiat.");
        }

        const cand = db
          .prepare(`SELECT id FROM archon_candidates WHERE id = ? AND cycle_id = ?`)
          .get(body.candidateId, cycle.cycle_id);
        if (!cand) {
          throw new AppError(404, "NOT_FOUND", "Candidatul nu a fost găsit în ciclul curent.");
        }

        const existingVote = db
          .prepare(`SELECT id FROM archon_votes WHERE cycle_id = ? AND user_id = ?`)
          .get(cycle.cycle_id, userId);
        if (existingVote) {
          throw new AppError(409, "CONFLICT", "Ai votat deja în acest ciclu de alegeri.");
        }

        db.prepare(
          `INSERT INTO archon_votes (id, cycle_id, candidate_id, user_id, created_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(
          `vot_${crypto.randomUUID().slice(0, 12)}`,
          cycle.cycle_id,
          body.candidateId,
          userId,
          new Date().toISOString()
        );

        const state = loadArchonState(userId);
        return {
          cycleId: state.cycleId,
          candidates: state.candidates,
        };
      })
    );

    res.status(200).json(result);
  })
);

// --- SEASON CALENDAR EVENTS ---

router.get(
  "/api/events",
  optionalAuth,
  asyncHandler(async (req, res) => {
    syncServerEventStatuses();
    const query = parseOrThrow(eventsQuerySchema, req.query);
    const userId = req.auth?.userId ?? "";

    const rows = (
      query.status && query.status.length > 0
        ? db
            .prepare(
              `SELECT e.id, e.type, e.title, e.description, e.multiplier, e.status,
                      e.starts_at, e.ends_at, e.launched_by,
                      (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count,
                      EXISTS(SELECT 1 FROM event_rsvps r WHERE r.event_id = e.id AND r.user_id = ?) AS rsvped_by_me
               FROM server_events e
               WHERE e.status = ?
               ORDER BY e.starts_at ASC`
            )
            .all(userId, query.status)
        : db
            .prepare(
              `SELECT e.id, e.type, e.title, e.description, e.multiplier, e.status,
                      e.starts_at, e.ends_at, e.launched_by,
                      (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count,
                      EXISTS(SELECT 1 FROM event_rsvps r WHERE r.event_id = e.id AND r.user_id = ?) AS rsvped_by_me
               FROM server_events e
               ORDER BY e.starts_at ASC`
            )
            .all(userId)
    ) as Parameters<typeof mapServerEvent>[0][];

    const events: ServerEvent[] = rows.map(mapServerEvent);
    res.status(200).json({ events });
  })
);

router.post(
  "/api/events/:id/rsvp",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const eventId = String(req.params.id ?? "").trim();
    const userId = req.auth!.userId;

    const event = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const exists = db
          .prepare(`SELECT id, status FROM server_events WHERE id = ?`)
          .get(eventId) as { id: string; status: string } | undefined;

        if (!exists) {
          throw new AppError(404, "NOT_FOUND", "Evenimentul nu a fost găsit.");
        }
        if (exists.status === "ended") {
          throw new AppError(409, "CONFLICT", "Evenimentul s-a încheiat deja.");
        }

        const existingRsvp = db
          .prepare(`SELECT id FROM event_rsvps WHERE event_id = ? AND user_id = ?`)
          .get(eventId, userId) as { id: string } | undefined;

        if (existingRsvp) {
          db.prepare(`DELETE FROM event_rsvps WHERE id = ?`).run(existingRsvp.id);
        } else {
          db.prepare(
            `INSERT INTO event_rsvps (id, event_id, user_id, created_at)
             VALUES (?, ?, ?, ?)`
          ).run(`rsv_${crypto.randomUUID().slice(0, 12)}`, eventId, userId, new Date().toISOString());
        }

        const row = db
          .prepare(
            `SELECT e.id, e.type, e.title, e.description, e.multiplier, e.status,
                    e.starts_at, e.ends_at, e.launched_by,
                    (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count,
                    EXISTS(SELECT 1 FROM event_rsvps r WHERE r.event_id = e.id AND r.user_id = ?) AS rsvped_by_me
             FROM server_events e
             WHERE e.id = ?`
          )
          .get(userId, eventId) as Parameters<typeof mapServerEvent>[0];

        return mapServerEvent(row);
      })
    );

    res.status(200).json({ event });
  })
);

// --- DAILY COURIER (Curierul Polar) ---

router.post(
  "/api/courier/daily",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const user = db
          .prepare(`SELECT glaci, shards, streak_days, last_daily_at FROM users WHERE id = ?`)
          .get(userId) as {
          glaci: number;
          shards: number;
          streak_days: number;
          last_daily_at: string | null;
        };

        const now = new Date();
        const todayUtc = now.toISOString().slice(0, 10); // YYYY-MM-DD
        const yesterdayUtc = new Date(now.getTime() - 24 * 3600 * 1000).toISOString().slice(0, 10);

        if (user.last_daily_at && user.last_daily_at.slice(0, 10) === todayUtc) {
          throw new AppError(
            423,
            "COOLDOWN_ACTIVE",
            "Ai revendicat deja recompensa Curierului Polar pentru ziua de azi (UTC)."
          );
        }

        const nextStreak =
          user.last_daily_at && user.last_daily_at.slice(0, 10) === yesterdayUtc
            ? user.streak_days + 1
            : 1;

        const cappedBonus = Math.min(nextStreak, 14);
        const rewardGlaci = 500 + cappedBonus * 125;
        const rewardShards = 5 + Math.floor(cappedBonus / 2);
        const newPurse = Math.min(MAX_SAFE_CURRENCY, user.glaci + rewardGlaci);
        const newShards = Math.min(MAX_SAFE_CURRENCY, user.shards + rewardShards);
        const nowIso = now.toISOString();

        db.prepare(
          `UPDATE users
           SET glaci = ?, shards = ?, streak_days = ?, last_daily_at = ?
           WHERE id = ?`
        ).run(newPurse, newShards, nextStreak, nowIso, userId);

        addLedgerEntry({
          userId,
          kind: "courier",
          deltaGlaci: rewardGlaci,
          deltaShards: rewardShards,
          balanceAfter: newPurse,
          note: `Curier Zilnic (Serie: ${nextStreak} zile)`,
          createdAt: nowIso,
        });

        const nextUtcMidnight = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
        ).toISOString();

        return {
          rewardGlaci,
          rewardShards,
          streakDays: nextStreak,
          nextClaimAt: nextUtcMidnight,
          purseGlaci: newPurse,
        };
      })
    );

    res.status(200).json(result);
  })
);

export default router;
