import { Router } from 'express';
import { z } from 'zod';
import { getDb, runInTransaction } from '../db/database';
import { AuthRequest, MC_USER_RE, requireAuth } from '../middleware/auth';
import { adjustCoins, notifyUser } from '../services/economy';
import { withLock } from '../services/locks';
import { rcon, sanitizeMcArg } from '../services/rcon';
import { wsHub } from '../services/wsHub';

const router = Router();

// ── 1. Clanuri (Ghilde) ────────────────────────────────────────────────
router.get('/clans', (_req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT c.*, a.username as owner_name,
        (SELECT COUNT(*) FROM clan_members cm WHERE cm.clan_id = c.id) as member_count
       FROM clans c JOIN accounts a ON a.id = c.owner_id
       ORDER BY c.level DESC, c.wins DESC`
    )
    .all();
  res.json({ clans: rows });
});

router.post('/clans', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(3).max(24),
    tag: z.string().trim().regex(/^[A-Za-z0-9]{2,5}$/, 'Tag-ul trebuie să aibă 2-5 caractere alfanumerice.'),
    description: z.string().trim().max(180).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Date clan invalide.' });
    return;
  }
  try {
    const clanId = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const inClan = db.prepare('SELECT clan_id FROM clan_members WHERE account_id = ?').get(req.user!.id);
      if (inClan) throw new Error('Ești deja într-un clan.');
      adjustCoins(req.user!.id, -500, 'clan_create', `Creare clan ${parsed.data.name}`);
      return runInTransaction((tx) => {
        const ins = tx
          .prepare('INSERT INTO clans (name, tag, owner_id, description) VALUES (?, ?, ?, ?)')
          .run(parsed.data.name, parsed.data.tag.toUpperCase(), req.user!.id, parsed.data.description);
        const id = Number(ins.lastInsertRowid);
        tx.prepare("INSERT INTO clan_members (clan_id, account_id, role) VALUES (?, ?, 'leader')").run(id, req.user!.id);
        return id;
      });
    });
    res.status(201).json({ ok: true, clanId });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/clans/:id/join', requireAuth, (req: AuthRequest, res) => {
  const clanId = Number(req.params.id);
  const db = getDb();
  const inClan = db.prepare('SELECT clan_id FROM clan_members WHERE account_id = ?').get(req.user!.id);
  if (inClan) {
    res.status(400).json({ error: 'Ești deja membru într-un clan.' });
    return;
  }
  const clan = db.prepare('SELECT id FROM clans WHERE id = ?').get(clanId);
  if (!clan) {
    res.status(404).json({ error: 'Clan inexistent.' });
    return;
  }
  db.prepare("INSERT INTO clan_members (clan_id, account_id, role) VALUES (?, ?, 'member')").run(clanId, req.user!.id);
  res.json({ ok: true });
});

router.post('/clans/leave', requireAuth, (req: AuthRequest, res) => {
  getDb().prepare('DELETE FROM clan_members WHERE account_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ── 2. Războaie 24h & Bounty Board ─────────────────────────────────────
router.get('/wars', (_req, res) => {
  const rows = getDb()
    .prepare("SELECT * FROM wars WHERE status IN ('pending', 'active') ORDER BY declared_at DESC")
    .all();
  res.json({ wars: rows });
});

router.post('/wars/declare', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    targetName: z.string().trim().regex(MC_USER_RE, 'Username țintă invalid.'),
    stake: z.number().int().min(0).max(50000).default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Date război invalide.' });
    return;
  }
  if (parsed.data.targetName.toLowerCase() === req.user!.username.toLowerCase()) {
    res.status(400).json({ error: 'Nu poți declara război împotriva ta.' });
    return;
  }
  try {
    const warId = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      if (parsed.data.stake > 0) {
        adjustCoins(req.user!.id, -parsed.data.stake, 'war_stake', `Miză război vs ${parsed.data.targetName}`);
      }
      const target = db.prepare('SELECT id FROM accounts WHERE username = ? COLLATE NOCASE').get(parsed.data.targetName) as
        | { id: number }
        | undefined;
      const ins = db
        .prepare('INSERT INTO wars (challenger_id, challenger_name, target_id, target_name, stake) VALUES (?, ?, ?, ?, ?)')
        .run(req.user!.id, req.user!.username, target?.id ?? null, parsed.data.targetName, parsed.data.stake);
      if (target) {
        notifyUser(target.id, 'war', 'Provocare la Război!', `${req.user!.username} ți-a declarat război (miză ${parsed.data.stake} coins).`);
      }
      return Number(ins.lastInsertRowid);
    });
    wsHub.broadcast('war_declared', { warId, challenger: req.user!.username, target: parsed.data.targetName, stake: parsed.data.stake });
    res.status(201).json({ ok: true, warId });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/wars/:id/accept', requireAuth, async (req: AuthRequest, res) => {
  const warId = Number(req.params.id);
  try {
    await withLock(`war:${warId}`, () =>
      withLock(`account:${req.user!.id}`, () => {
        const db = getDb();
        const war = db.prepare("SELECT * FROM wars WHERE id = ? AND status = 'pending'").get(warId) as
          | { id: number; challenger_id: number; challenger_name: string; target_name: string; stake: number }
          | undefined;
        if (!war) throw new Error('Războiul nu mai este în așteptare.');
        if (war.target_name.toLowerCase() !== req.user!.username.toLowerCase()) {
          throw new Error('Nu ești ținta acestui război.');
        }
        if (war.stake > 0) {
          adjustCoins(req.user!.id, -war.stake, 'war_stake', `Acceptat război vs ${war.challenger_name}`);
        }
        const now = Math.floor(Date.now() / 1000);
        db.prepare("UPDATE wars SET status = 'active', target_id = ?, accepted_at = ?, ends_at = ? WHERE id = ?")
          .run(req.user!.id, now, now + 86400, war.id);
        notifyUser(war.challenger_id, 'war', 'Războiul a început!', `${req.user!.username} a acceptat provocarea. 24h de lupte!`);
      })
    );
    wsHub.broadcast('war_started', { warId });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.get('/bounties', (_req, res) => {
  const rows = getDb()
    .prepare("SELECT * FROM bounties WHERE status = 'active' ORDER BY amount DESC")
    .all();
  res.json({ bounties: rows });
});

router.post('/bounties', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    targetName: z.string().trim().regex(MC_USER_RE, 'Username țintă invalid.'),
    amount: z.number().int().min(100).max(250000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Date bounty invalide.' });
    return;
  }
  if (parsed.data.targetName.toLowerCase() === req.user!.username.toLowerCase()) {
    res.status(400).json({ error: 'Nu poți pune bounty pe tine.' });
    return;
  }
  try {
    const id = await withLock(`account:${req.user!.id}`, () => {
      adjustCoins(req.user!.id, -parsed.data.amount, 'bounty_place', `Bounty pe ${parsed.data.targetName}`);
      const ins = getDb()
        .prepare('INSERT INTO bounties (placer_id, placer_name, target_name, amount) VALUES (?, ?, ?, ?)')
        .run(req.user!.id, req.user!.username, parsed.data.targetName, parsed.data.amount);
      return Number(ins.lastInsertRowid);
    });
    wsHub.broadcast('bounty_placed', { id, target: parsed.data.targetName, amount: parsed.data.amount, placer: req.user!.username });
    res.status(201).json({ ok: true, id });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── 3. Live Chat (Web / iPhone ↔ Minecraft) ────────────────────────────
router.get('/chat', (req, res) => {
  const channel = typeof req.query.channel === 'string' ? req.query.channel : 'global';
  const rows = getDb()
    .prepare('SELECT * FROM chat_messages WHERE channel = ? ORDER BY id DESC LIMIT 50')
    .all(channel)
    .reverse();
  res.json({ messages: rows });
});

router.post('/chat', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    channel: z.enum(['global', 'clan']).default('global'),
    message: z.string().trim().min(1).max(240),
    source: z.enum(['web', 'ios']).default('web'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Mesaj invalid.' });
    return;
  }
  const clean = sanitizeMcArg(parsed.data.message, 240);
  const ins = getDb()
    .prepare('INSERT INTO chat_messages (channel, sender_name, sender_role, source, message) VALUES (?, ?, ?, ?, ?)')
    .run(parsed.data.channel, req.user!.username, req.user!.role, parsed.data.source, clean);

  const msgObj = {
    id: Number(ins.lastInsertRowid),
    channel: parsed.data.channel,
    sender_name: req.user!.username,
    sender_role: req.user!.role,
    source: parsed.data.source,
    message: clean,
    created_at: Math.floor(Date.now() / 1000),
  };
  wsHub.broadcast('chat_message', msgObj);
  if (parsed.data.channel === 'global') {
    const tag = parsed.data.source === 'ios' ? '&b[iPhone]' : '&9[Web]';
    rcon.sendSafe(`broadcast ${tag} &f${req.user!.username}&8: &7${clean}`).catch(() => {});
  }
  res.status(201).json({ ok: true, message: msgObj });
});

// ── 4. Announcements & Leaderboard ─────────────────────────────────────
router.get('/announcements', (_req, res) => {
  const rows = getDb().prepare('SELECT * FROM announcements ORDER BY pinned DESC, created_at DESC LIMIT 25').all();
  res.json({ announcements: rows });
});

router.get('/leaderboard', (req, res) => {
  const by = typeof req.query.by === 'string' ? req.query.by : 'networth';
  const orderSql =
    by === 'power'
      ? 'legend_xp DESC'
      : by === 'playtime'
        ? 'playtime_minutes DESC'
        : by === 'kills'
          ? 'kills DESC'
          : '(coins + bank_balance) DESC';

  const rows = getDb()
    .prepare(
      `SELECT id, uuid, username, title, role, coins, bank_balance,
              (coins + bank_balance) as total_wealth,
              legend_xp, playtime_minutes, kills, online
       FROM accounts ORDER BY ${orderSql} LIMIT 25`
    )
    .all();
  res.json({ leaderboard: rows });
});

export default router;
