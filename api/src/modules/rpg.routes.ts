import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { addVaultItem, adjustCoins } from '../services/economy';
import { withLock } from '../services/locks';
import { wsHub } from '../services/wsHub';

const router = Router();

// ── 1. Extractoare Elementale (Passive Offline Generators) ─────────────
function calcExtractorProduced(ext: { tier: number; fuel_until: number; last_collected_at: number }) {
  const now = Math.floor(Date.now() / 1000);
  const elapsedHours = Math.max(0, (now - ext.last_collected_at) / 3600);
  const basePerHour = 2 + ext.tier * 1.5;
  const boosted = ext.fuel_until > now ? 1.25 : 1.0;
  const maxStorage = 32 + ext.tier * 16;
  const stored = Math.min(maxStorage, Math.floor(elapsedHours * basePerHour * boosted));
  return { stored, maxStorage, boosted: ext.fuel_until > now };
}

router.get('/extractors', requireAuth, (req: AuthRequest, res) => {
  const rows = getDb()
    .prepare('SELECT * FROM extractors WHERE account_id = ? ORDER BY id ASC')
    .all(req.user!.id) as {
    id: number;
    element: string;
    resource_id: string;
    resource_name: string;
    tier: number;
    fuel_until: number;
    last_collected_at: number;
  }[];

  const extractors = rows.map((r) => ({
    ...r,
    ...calcExtractorProduced(r),
    upgradeCost: r.tier * 2500,
    refuelCost: 300,
  }));
  res.json({ extractors });
});

router.post('/extractors/:id/collect', requireAuth, async (req: AuthRequest, res) => {
  const extId = Number(req.params.id);
  const sellInstant = Boolean(req.body?.sellInstant);

  try {
    const out = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const ext = db.prepare('SELECT * FROM extractors WHERE id = ? AND account_id = ?').get(extId, req.user!.id) as
        | { id: number; resource_id: string; resource_name: string; tier: number; fuel_until: number; last_collected_at: number }
        | undefined;
      if (!ext) throw new Error('Extractor inexistent.');

      const { stored } = calcExtractorProduced(ext);
      if (stored < 1) throw new Error('Extractorul nu are încă resurse produse.');

      db.prepare('UPDATE extractors SET last_collected_at = unixepoch() WHERE id = ?').run(ext.id);
      db.prepare('UPDATE accounts SET legend_xp = legend_xp + ? WHERE id = ?').run(stored * 2, req.user!.id);

      if (sellInstant) {
        const item = db.prepare('SELECT sell_price FROM exchange_items WHERE id = ?').get(ext.resource_id) as
          | { sell_price: number }
          | undefined;
        const unit = item?.sell_price || 50;
        const earned = Math.round(unit * stored);
        adjustCoins(req.user!.id, earned, 'extractor_sell', `Vândut ${stored}x ${ext.resource_name}`);
        return { mode: 'sold', quantity: stored, earned };
      }

      addVaultItem({
        accountId: req.user!.id,
        itemId: ext.resource_id,
        itemName: ext.resource_name,
        rarity: 'RARE',
        quantity: stored,
        source: 'Extractor Elemental',
      });
      return { mode: 'vault', quantity: stored };
    });
    res.json({ ok: true, ...out });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/extractors/:id/refuel', requireAuth, async (req: AuthRequest, res) => {
  const extId = Number(req.params.id);
  try {
    await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const ext = db.prepare('SELECT id FROM extractors WHERE id = ? AND account_id = ?').get(extId, req.user!.id);
      if (!ext) throw new Error('Extractor inexistent.');
      adjustCoins(req.user!.id, -300, 'extractor_fuel', 'Esență Elementală (+25% viteză 24h)');
      db.prepare('UPDATE extractors SET fuel_until = unixepoch() + 86400 WHERE id = ?').run(extId);
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/extractors/:id/upgrade', requireAuth, async (req: AuthRequest, res) => {
  const extId = Number(req.params.id);
  try {
    const newTier = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const ext = db.prepare('SELECT id, tier, resource_name FROM extractors WHERE id = ? AND account_id = ?').get(extId, req.user!.id) as
        | { id: number; tier: number; resource_name: string }
        | undefined;
      if (!ext) throw new Error('Extractor inexistent.');
      if (ext.tier >= 10) throw new Error('Extractorul este deja la nivelul maxim (Tier 10).');
      const cost = ext.tier * 2500;
      adjustCoins(req.user!.id, -cost, 'extractor_upgrade', `Upgrade ${ext.resource_name} → Tier ${ext.tier + 1}`);
      db.prepare('UPDATE extractors SET tier = tier + 1 WHERE id = ?').run(ext.id);
      return ext.tier + 1;
    });
    res.json({ ok: true, tier: newTier });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── 2. Contracte de Vânătoare (Frost Hunts) & Party Finder ─────────────
const HUNT_CATALOG: Record<string, { name: string; baseGoal: number; baseCoins: number; baseXp: number }> = {
  frost_guardian: { name: 'Gardianul de Gheață', baseGoal: 12, baseCoins: 600,  baseXp: 150 },
  ash_king:       { name: 'Regele Cenușii',      baseGoal: 15, baseCoins: 1100, baseXp: 260 },
  end_shadow:     { name: 'Umbra End-ului',      baseGoal: 10, baseCoins: 1600, baseXp: 380 },
  polar_colossus: { name: 'Colosul Polar',       baseGoal: 1,  baseCoins: 3500, baseXp: 800 },
};

router.get('/hunts', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const active = db.prepare("SELECT * FROM frost_hunts WHERE account_id = ? ORDER BY created_at DESC LIMIT 10").all(req.user!.id);
  const parties = db.prepare("SELECT * FROM raid_parties WHERE status = 'open' ORDER BY created_at DESC LIMIT 20").all();
  res.json({ catalog: HUNT_CATALOG, hunts: active, parties });
});

router.post('/hunts/start', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    bossType: z.enum(['frost_guardian', 'ash_king', 'end_shadow', 'polar_colossus']),
    tier: z.number().int().min(1).max(4).default(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Contract invalid.' });
    return;
  }
  const db = getDb();
  const existing = db.prepare("SELECT id FROM frost_hunts WHERE account_id = ? AND status = 'active'").get(req.user!.id);
  if (existing) {
    res.status(409).json({ error: 'Ai deja un Contract de Vânătoare activ.' });
    return;
  }
  const cfg = HUNT_CATALOG[parsed.data.bossType];
  const goal = cfg.baseGoal * parsed.data.tier;
  const rewardCoins = cfg.baseCoins * parsed.data.tier;
  const rewardXp = cfg.baseXp * parsed.data.tier;
  const ins = db
    .prepare('INSERT INTO frost_hunts (account_id, boss_type, tier, goal, reward_coins, reward_xp) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user!.id, parsed.data.bossType, parsed.data.tier, goal, rewardCoins, rewardXp);
  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
});

router.post('/hunts/parties', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    bossType: z.enum(['frost_guardian', 'ash_king', 'end_shadow', 'polar_colossus']),
    tier: z.number().int().min(1).max(4).default(1),
    note: z.string().trim().max(120).default('Caut echipă pentru Raid!'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Date grup invalide.' });
    return;
  }
  const ins = getDb()
    .prepare('INSERT INTO raid_parties (leader_id, leader_name, boss_type, tier, note, members_json) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user!.id, req.user!.username, parsed.data.bossType, parsed.data.tier, parsed.data.note, JSON.stringify([req.user!.username]));
  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
});

// ── 3. Consiliul de Gheață (Alegeri Arhonte) ───────────────────────────
router.get('/archon', (req: AuthRequest, res) => {
  const db = getDb();
  const candidates = (db.prepare('SELECT * FROM archon_candidates ORDER BY votes DESC').all() as {
    id: string;
    name: string;
    title: string;
    element: string;
    perks_json: string;
    votes: number;
    is_active_archon: number;
  }[]).map((c) => ({
    ...c,
    perks: JSON.parse(c.perks_json) as string[],
    isActive: Boolean(c.is_active_archon),
  }));
  res.json({ candidates });
});

router.post('/archon/vote', requireAuth, (req: AuthRequest, res) => {
  const candidateId = String(req.body?.candidateId || '');
  const db = getDb();
  const cand = db.prepare('SELECT id, name FROM archon_candidates WHERE id = ?').get(candidateId) as
    | { id: string; name: string }
    | undefined;
  if (!cand) {
    res.status(404).json({ error: 'Candidat inexistent.' });
    return;
  }
  const prev = db.prepare('SELECT candidate_id FROM archon_votes WHERE account_id = ?').get(req.user!.id) as
    | { candidate_id: string }
    | undefined;
  if (prev) {
    if (prev.candidate_id === candidateId) {
      res.json({ ok: true, message: 'Ai votat deja acest Arhonte.' });
      return;
    }
    db.prepare('UPDATE archon_candidates SET votes = MAX(0, votes - 1) WHERE id = ?').run(prev.candidate_id);
    db.prepare('UPDATE archon_votes SET candidate_id = ?, voted_at = unixepoch() WHERE account_id = ?').run(candidateId, req.user!.id);
  } else {
    db.prepare('INSERT INTO archon_votes (account_id, candidate_id) VALUES (?, ?)').run(req.user!.id, candidateId);
  }
  db.prepare('UPDATE archon_candidates SET votes = votes + 1 WHERE id = ?').run(candidateId);
  wsHub.broadcast('archon_vote', { candidateId, voter: req.user!.username });
  res.json({ ok: true, votedFor: cand.name });
});

// ── 4. Calendar Sezon & Curierul Nordului (Daily + Season Pass) ────────
router.get('/events', (_req, res) => {
  const events = getDb().prepare('SELECT * FROM server_events ORDER BY starts_at ASC').all();
  res.json({ events });
});

router.post('/events/:id/rsvp', requireAuth, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const upd = getDb().prepare('UPDATE server_events SET rsvp_count = rsvp_count + 1 WHERE id = ?').run(id);
  if (upd.changes === 0) {
    res.status(404).json({ error: 'Eveniment inexistent.' });
    return;
  }
  res.json({ ok: true });
});

router.post('/courier/daily', requireAuth, async (req: AuthRequest, res) => {
  try {
    const out = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const today = Math.floor(Date.now() / 86400000);
      const acc = db.prepare('SELECT daily_streak, last_daily_day FROM accounts WHERE id = ?').get(req.user!.id) as {
        daily_streak: number;
        last_daily_day: number;
      };
      if (acc.last_daily_day >= today) {
        throw new Error('Ai revendicat deja recompensa de la Curierul Nordului azi!');
      }
      const nextStreak = acc.last_daily_day === today - 1 ? acc.daily_streak + 1 : 1;
      const rewardCoins = Math.min(nextStreak, 7) * 150 + (nextStreak >= 7 ? 300 : 0);
      const rewardSeasonXp = 120;
      db.prepare('UPDATE accounts SET daily_streak = ?, last_daily_day = ?, season_xp = season_xp + ?, legend_xp = legend_xp + 50 WHERE id = ?')
        .run(nextStreak, today, rewardSeasonXp, req.user!.id);
      const balanceAfter = adjustCoins(req.user!.id, rewardCoins, 'daily_courier', `Curierul Nordului — Ziua ${nextStreak}`);
      return { streak: nextStreak, rewardCoins, rewardSeasonXp, balanceAfter };
    });
    res.json({ ok: true, ...out });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

export default router;
