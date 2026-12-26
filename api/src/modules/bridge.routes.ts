import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { getDb } from '../db/database';
import { MC_USER_RE } from '../middleware/auth';
import { wsHub } from '../services/wsHub';

const router = Router();

function requireBridgeAuth(req: Request, res: Response, next: NextFunction): void {
  const secret = req.headers['x-bridge-secret'];
  if (!secret || secret !== env.bridgeSecret) {
    res.status(401).json({ error: 'Unauthorized bridge request.' });
    return;
  }
  next();
}

// POST /api/bridge/link-code — called by /registerweb in-game
router.post('/bridge/link-code', requireBridgeAuth, (req, res) => {
  const schema = z.object({
    uuid: z.string().min(8),
    username: z.string().regex(MC_USER_RE),
    code: z.string().min(4).max(12),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid link payload.' });
    return;
  }
  const expiresAt = Math.floor(Date.now() / 1000) + 600;
  getDb()
    .prepare('INSERT OR REPLACE INTO link_codes (code, uuid, username, expires_at, used) VALUES (?, ?, ?, ?, 0)')
    .run(parsed.data.code, parsed.data.uuid, parsed.data.username, expiresAt);
  res.json({ ok: true, expiresAt });
});

// POST /api/bridge/sync-player — called by smp-bridge.sk on join/quit/skill-up
router.post('/bridge/sync-player', requireBridgeAuth, (req, res) => {
  const schema = z.object({
    username: z.string().regex(MC_USER_RE),
    online: z.boolean().optional(),
    world: z.string().max(40).optional(),
    killsDelta: z.number().int().min(0).max(50).optional(),
    deathsDelta: z.number().int().min(0).max(50).optional(),
    playtimeDelta: z.number().int().min(0).max(60).optional(),
    element: z.enum(['pamant', 'foc', 'viata', 'apa', 'vant']).optional(),
    elementXpDelta: z.number().int().min(0).max(5000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sync payload.' });
    return;
  }

  const db = getDb();
  const acc = db.prepare('SELECT id FROM accounts WHERE username = ? COLLATE NOCASE').get(parsed.data.username) as
    | { id: number }
    | undefined;
  if (!acc) {
    res.json({ ok: true, synced: false });
    return;
  }

  if (typeof parsed.data.online === 'boolean') {
    db.prepare('UPDATE accounts SET online = ?, last_seen_at = unixepoch() WHERE id = ?')
      .run(parsed.data.online ? 1 : 0, acc.id);
  }
  if (parsed.data.world) {
    db.prepare('UPDATE accounts SET current_world = ? WHERE id = ?').run(parsed.data.world, acc.id);
  }
  if (parsed.data.killsDelta) {
    db.prepare('UPDATE accounts SET kills = kills + ?, legend_xp = legend_xp + ? WHERE id = ?')
      .run(parsed.data.killsDelta, parsed.data.killsDelta * 10, acc.id);
  }
  if (parsed.data.deathsDelta) {
    db.prepare('UPDATE accounts SET deaths = deaths + ? WHERE id = ?').run(parsed.data.deathsDelta, acc.id);
  }
  if (parsed.data.playtimeDelta) {
    db.prepare('UPDATE accounts SET playtime_minutes = playtime_minutes + ? WHERE id = ?').run(parsed.data.playtimeDelta, acc.id);
  }
  if (parsed.data.element && parsed.data.elementXpDelta) {
    db.prepare(
      `INSERT INTO element_skills (account_id, element, xp, level) VALUES (?, ?, ?, 1)
       ON CONFLICT(account_id, element) DO UPDATE SET
         xp = xp + excluded.xp,
         level = MIN(100, CAST(sqrt((xp + excluded.xp) / 25.0) AS INTEGER) + 1)`
    ).run(acc.id, parsed.data.element, parsed.data.elementXpDelta);
  }

  wsHub.sendToUser(acc.id, 'player_synced', parsed.data);
  res.json({ ok: true, synced: true });
});

// POST /api/bridge/vault-pull — called by /claim in-game to atomically pull pending items
router.post('/bridge/vault-pull', requireBridgeAuth, (req, res) => {
  const username = String(req.body?.username || '');
  if (!MC_USER_RE.test(username)) {
    res.status(400).json({ error: 'Invalid username.' });
    return;
  }
  const db = getDb();
  const acc = db.prepare('SELECT id FROM accounts WHERE username = ? COLLATE NOCASE').get(username) as
    | { id: number }
    | undefined;
  if (!acc) {
    res.json({ items: [] });
    return;
  }
  const items = db
    .prepare('SELECT id, item_id, item_name, rarity, quantity FROM vault_items WHERE account_id = ? AND claimed = 0 LIMIT 15')
    .all(acc.id) as { id: number; item_id: string; item_name: string; rarity: string; quantity: number }[];

  for (const it of items) {
    db.prepare('UPDATE vault_items SET claimed = 1, claimed_at = unixepoch() WHERE id = ?').run(it.id);
  }
  res.json({ items });
});

export default router;
