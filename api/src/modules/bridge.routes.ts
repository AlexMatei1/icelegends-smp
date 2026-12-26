import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db, runInTransaction } from "../db/database.js";
import { requireAuth, requireBridgeAuth } from "../middleware/auth.js";
import { AppError, asyncHandler, parseOrThrow } from "../middleware/errors.js";
import { addLedgerEntry, createNotification, MAX_SAFE_CURRENCY } from "../services/economy.js";
import { withLock } from "../services/locks.js";

const router = Router();

const emptyBodySchema = z.object({}).strict();

const syncPlayerSchema = z
  .object({
    mcUuid: z.string().trim().min(8).max(64),
    mcUsername: z.string().trim().min(3).max(16),
    linkCode: z
      .string()
      .trim()
      .regex(/^[A-Z0-9]{6}$/)
      .optional(),
    level: z.number().int().min(1).max(10_000).optional(),
    xp: z.number().int().min(0).max(1_000_000_000).optional(),
    glaciDelta: z.number().int().min(-100_000_000).max(100_000_000).optional(),
    online: z.boolean(),
  })
  .strict();

const vaultPullSchema = z
  .object({
    mcUuid: z.string().trim().min(8).max(64),
  })
  .strict();

const LINK_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateLinkCode(): string {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += LINK_ALPHABET[crypto.randomInt(0, LINK_ALPHABET.length)];
  }
  return out;
}

router.post(
  "/api/bridge/link-code",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const userId = req.auth!.userId;

    const result = runInTransaction(() => {
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const expiresAt = new Date(now + 10 * 60_000).toISOString();

      db.prepare(`DELETE FROM bridge_link_codes WHERE user_id = ? OR expires_at <= ?`).run(
        userId,
        nowIso
      );

      let code = generateLinkCode();
      for (let attempt = 0; attempt < 10; attempt++) {
        const collision = db
          .prepare(`SELECT code FROM bridge_link_codes WHERE code = ?`)
          .get(code);
        if (!collision) break;
        code = generateLinkCode();
      }

      db.prepare(
        `INSERT INTO bridge_link_codes (code, user_id, expires_at, created_at)
         VALUES (?, ?, ?, ?)`
      ).run(code, userId, expiresAt, nowIso);

      return { code, expiresAt };
    });

    res.status(200).json(result);
  })
);

router.post(
  "/api/bridge/sync-player",
  requireBridgeAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(syncPlayerSchema, req.body);

    // Resolve target userId before acquiring account lock
    const nowIso = new Date().toISOString();
    let targetUserId: string | null = null;

    if (body.linkCode) {
      const linkRow = db
        .prepare(`SELECT user_id, expires_at FROM bridge_link_codes WHERE code = ?`)
        .get(body.linkCode) as { user_id: string; expires_at: string } | undefined;

      if (!linkRow || Date.parse(linkRow.expires_at) <= Date.now()) {
        throw new AppError(404, "NOT_FOUND", "Codul de conectare Minecraft este invalid sau expirat.");
      }
      targetUserId = linkRow.user_id;
    } else {
      const existing = db
        .prepare(`SELECT id FROM users WHERE mc_uuid = ?`)
        .get(body.mcUuid) as { id: string } | undefined;
      targetUserId = existing?.id ?? null;
    }

    if (!targetUserId) {
      res.status(200).json({ linked: false, userId: null, glaci: null });
      return;
    }

    const result = await withLock(`account:${targetUserId}`, () =>
      runInTransaction(() => {
        if (body.linkCode) {
          // Consume link code atomically (single-use)
          const deleted = db
            .prepare(`DELETE FROM bridge_link_codes WHERE code = ? AND user_id = ?`)
            .run(body.linkCode, targetUserId);
          if (deleted.changes === 0) {
            throw new AppError(409, "CONFLICT", "Codul de conectare a fost deja utilizat.");
          }

          const uuidInUse = db
            .prepare(`SELECT id FROM users WHERE mc_uuid = ? AND id != ?`)
            .get(body.mcUuid, targetUserId);
          if (uuidInUse) {
            throw new AppError(409, "CONFLICT", "Acest UUID Minecraft este deja conectat la alt cont.");
          }

          db.prepare(`UPDATE users SET mc_uuid = ? WHERE id = ?`).run(body.mcUuid, targetUserId);
          createNotification(
            targetUserId!,
            "mc_linked",
            "Cont Minecraft conectat!",
            `Contul tău a fost asociat cu jucătorul Minecraft ${body.mcUsername}.`
          );
        }

        const user = db
          .prepare(`SELECT id, glaci, level, xp FROM users WHERE id = ?`)
          .get(targetUserId) as { id: string; glaci: number; level: number; xp: number } | undefined;

        if (!user) {
          return { linked: false, userId: null, glaci: null };
        }

        let nextGlaci = user.glaci;
        if (body.glaciDelta !== undefined && body.glaciDelta !== 0) {
          const candidate = user.glaci + body.glaciDelta;
          if (candidate < 0) {
            throw new AppError(
              409,
              "INSUFFICIENT_FUNDS",
              "Sincronizarea Bridge a fost respinsă: soldul rezultat ar fi negativ."
            );
          }
          nextGlaci = Math.min(MAX_SAFE_CURRENCY, candidate);
          addLedgerEntry({
            userId: user.id,
            kind: "bridge",
            deltaGlaci: body.glaciDelta,
            balanceAfter: nextGlaci,
            refId: body.mcUuid,
            note: `Sincronizare Minecraft (${body.mcUsername})`,
            createdAt: nowIso,
          });
        }

        const nextLevel = body.level !== undefined ? Math.max(user.level, body.level) : user.level;
        const nextXp =
          body.xp !== undefined && (body.level === undefined || body.level >= user.level)
            ? body.xp
            : user.xp;

        db.prepare(
          `UPDATE users SET glaci = ?, level = ?, xp = ?, online = ? WHERE id = ?`
        ).run(nextGlaci, nextLevel, nextXp, body.online ? 1 : 0, user.id);

        return {
          linked: true,
          userId: user.id,
          glaci: nextGlaci,
        };
      })
    );

    res.status(200).json(result);
  })
);

router.post(
  "/api/bridge/vault-pull",
  requireBridgeAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(vaultPullSchema, req.body);

    const user = db
      .prepare(`SELECT id FROM users WHERE mc_uuid = ?`)
      .get(body.mcUuid) as { id: string } | undefined;

    if (!user) {
      res.status(200).json({ items: [] });
      return;
    }

    const items = await withLock(`account:${user.id}`, () =>
      runInTransaction(() => {
        const queued = db
          .prepare(
            `SELECT id, item_id, quantity
             FROM vault_items
             WHERE user_id = ? AND status = 'queued_mc'
             ORDER BY created_at ASC`
          )
          .all(user.id) as { id: string; item_id: string; quantity: number }[];

        if (queued.length > 0) {
          const nowIso = new Date().toISOString();
          db.prepare(
            `UPDATE vault_items
             SET status = 'claimed', claimed_at = ?
             WHERE user_id = ? AND status = 'queued_mc'`
          ).run(nowIso, user.id);
        }

        return queued.map((q) => ({
          id: q.id,
          itemId: q.item_id,
          quantity: q.quantity,
        }));
      })
    );

    res.status(200).json({ items });
  })
);

export default router;
