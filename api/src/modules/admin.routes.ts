import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';
import { AuthRequest, MC_USER_RE, ROLE_ORDER, createRateLimiter, requireAuth, requireRole } from '../middleware/auth';
import { adjustCoins, computePlayerSummary } from '../services/economy';
import { rcon, sanitizeMcArg } from '../services/rcon';
import { wsHub } from '../services/wsHub';

const router = Router();
const ticketLimiter = createRateLimiter(15 * 60 * 1000, 10);

// ── Public Ticket Submission (Appeals / Reports / Staff Apply) ─────────
router.post('/tickets', ticketLimiter, (req, res) => {
  const schema = z.object({
    type: z.enum(['appeal', 'report', 'staff_apply']),
    authorName: z.string().trim().regex(MC_USER_RE, 'Username invalid.'),
    targetName: z.string().trim().regex(MC_USER_RE).optional(),
    subject: z.string().trim().min(3).max(100),
    body: z.string().trim().min(15).max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Date tichet invalide.' });
    return;
  }
  const ins = getDb()
    .prepare('INSERT INTO moderation_tickets (type, author_name, target_name, subject, body) VALUES (?, ?, ?, ?, ?)')
    .run(parsed.data.type, parsed.data.authorName, parsed.data.targetName ?? null, parsed.data.subject, parsed.data.body);
  wsHub.broadcast('staff_ticket_new', { id: Number(ins.lastInsertRowid), type: parsed.data.type, author: parsed.data.authorName });
  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
});

// ── Admin Command Center Overview (Economy + Server Health) ────────────
router.get('/admin/overview', requireAuth, requireRole('helper'), (_req, res) => {
  const db = getDb();
  const stats = db
    .prepare(
      `SELECT
        COUNT(*) as total_accounts,
        SUM(CASE WHEN online = 1 THEN 1 ELSE 0 END) as online_players,
        COALESCE(SUM(coins), 0) as total_purse,
        COALESCE(SUM(bank_balance), 0) as total_bank
       FROM accounts`
    )
    .get();
  const openTickets = (db.prepare("SELECT COUNT(*) as c FROM moderation_tickets WHERE status = 'pending'").get()?.c as number) || 0;
  const activeAuctions = (db.prepare("SELECT COUNT(*) as c FROM auctions WHERE status = 'active'").get()?.c as number) || 0;
  const activeWars = (db.prepare("SELECT COUNT(*) as c FROM wars WHERE status = 'active'").get()?.c as number) || 0;

  res.json({
    rconConnected: rcon.isConnected(),
    stats,
    openTickets,
    activeAuctions,
    activeWars,
  });
});

// ── One-Click Event Launcher ───────────────────────────────────────────
const PRESET_EVENTS: Record<string, { title: string; desc: string; category: string; rconCmd: string; durationSec: number }> = {
  mining_fiesta: {
    title: 'Febra Mineritului (2× Drops)',
    desc: 'Double ore drops & +50% XP Pământ timp de 1 oră!',
    category: 'fiesta',
    rconCmd: 'broadcast &b&l[EVENIMENT] &fFebra Mineritului a început! &a+50% XP Pământ & 2x Drops timp de 1 oră!',
    durationSec: 3600,
  },
  double_xp: {
    title: '2× XP Elemente',
    desc: 'Toate cele 5 Elemente primesc XP dublu timp de 1 oră!',
    category: 'fiesta',
    rconCmd: 'broadcast &d&l[EVENIMENT] &f2x XP pe toate Elementele activat pentru 1 oră!',
    durationSec: 3600,
  },
  polar_auction: {
    title: 'Licitația Nopții Polare',
    desc: 'Relicvă Mitică live pe Casa de Licitații (Joc + iPhone)!',
    category: 'polar_auction',
    rconCmd: 'broadcast &5&l[NOAPTEA POLARĂ] &fO relicvă MITICĂ a fost lansată la licitație! Licitează pe web/iPhone!',
    durationSec: 1800,
  },
  world_boss: {
    title: 'Raid: Colosul Polar',
    desc: 'Colosul Polar a fost invocat în arenă!',
    category: 'boss',
    rconCmd: 'broadcast &c&l[WORLD BOSS] &fColosul Polar a apărut! Pregătiți-vă armele!',
    durationSec: 1800,
  },
  wandering_merchant: {
    title: 'Negustorul Rătăcitor',
    desc: 'Oferte limitate disponibile timp de 60 de minute!',
    category: 'merchant',
    rconCmd: 'broadcast &6&l[NEGUSTOR] &fNegustorul Rătăcitor a sosit în Hub cu 3 oferte rare!',
    durationSec: 3600,
  },
};

router.post('/admin/events/launch', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const presetKey = String(req.body?.preset || '');
  const preset = PRESET_EVENTS[presetKey];
  if (!preset) {
    res.status(400).json({ error: 'Preset eveniment invalid.' });
    return;
  }
  const now = Math.floor(Date.now() / 1000);
  const db = getDb();
  const ins = db
    .prepare('INSERT INTO server_events (code, title, description, category, starts_at, ends_at, active, created_by) VALUES (?, ?, ?, ?, ?, ?, 1, ?)')
    .run(presetKey, preset.title, preset.desc, preset.category, now, now + preset.durationSec, req.user!.username);

  if (presetKey === 'polar_auction') {
    db.prepare(
      `INSERT INTO auctions (seller_id, seller_name, item_id, item_name, rarity, quantity, mode, starting_price, current_bid, ends_at, status)
       VALUES (NULL, 'Noaptea Polară', 'polar_crown_mythic', 'Coroana Nordului Mitică', 'MYTHIC', 1, 'polar_night', 7500, 7500, ?, 'active')`
    ).run(now + preset.durationSec);
  }

  db.prepare('INSERT INTO audit_log (admin, action, detail) VALUES (?, ?, ?)').run(req.user!.username, 'event_launch', presetKey);
  await rcon.sendSafe(preset.rconCmd);
  wsHub.broadcast('event_launched', { id: Number(ins.lastInsertRowid), code: presetKey, title: preset.title });
  res.json({ ok: true, eventId: Number(ins.lastInsertRowid), title: preset.title });
});

// ── Unified Moderation Inbox ───────────────────────────────────────────
router.get('/admin/tickets', requireAuth, requireRole('helper'), (_req, res) => {
  const rows = getDb().prepare('SELECT * FROM moderation_tickets ORDER BY CASE WHEN status="pending" THEN 0 ELSE 1 END, created_at DESC LIMIT 60').all();
  res.json({ tickets: rows });
});

router.patch('/admin/tickets/:id', requireAuth, requireRole('moderator'), async (req: AuthRequest, res) => {
  const schema = z.object({
    status: z.enum(['approved', 'rejected']),
    staffNote: z.string().trim().max(300).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Status invalid.' });
    return;
  }
  const id = Number(req.params.id);
  const db = getDb();
  const ticket = db.prepare('SELECT * FROM moderation_tickets WHERE id = ?').get(id) as
    | { id: number; type: string; author_name: string }
    | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Tichet negăsit.' });
    return;
  }

  db.prepare('UPDATE moderation_tickets SET status = ?, reviewed_by = ?, staff_note = ?, reviewed_at = unixepoch() WHERE id = ?')
    .run(parsed.data.status, req.user!.username, parsed.data.staffNote, id);
  db.prepare('INSERT INTO audit_log (admin, action, detail) VALUES (?, ?, ?)')
    .run(req.user!.username, `ticket_${parsed.data.status}`, `#${id} (${ticket.type}) ${ticket.author_name}`);

  if (ticket.type === 'appeal' && parsed.data.status === 'approved' && MC_USER_RE.test(ticket.author_name)) {
    await rcon.sendSafe(`pardon ${ticket.author_name}`);
  }
  res.json({ ok: true });
});

// ── Live Player Inspector & Actions ────────────────────────────────────
router.get('/admin/players/:username', requireAuth, requireRole('helper'), (req, res) => {
  const db = getDb();
  const acc = db.prepare('SELECT id FROM accounts WHERE username = ? COLLATE NOCASE').get(req.params.username) as
    | { id: number }
    | undefined;
  if (!acc) {
    res.status(404).json({ error: 'Jucător negăsit.' });
    return;
  }
  const ledger = db.prepare('SELECT * FROM ledger WHERE account_id = ? ORDER BY created_at DESC LIMIT 20').all(acc.id);
  res.json({ player: computePlayerSummary(acc.id), recentLedger: ledger });
});

router.post('/admin/players/:username/action', requireAuth, requireRole('moderator'), async (req: AuthRequest, res) => {
  const username = String(req.params.username || '');
  if (!MC_USER_RE.test(username)) {
    res.status(400).json({ error: 'Username invalid.' });
    return;
  }
  const schema = z.object({
    action: z.enum(['kick', 'ban', 'give_coins', 'set_role']),
    reason: z.string().trim().max(200).optional(),
    amount: z.number().int().min(-1_000_000).max(1_000_000).optional(),
    role: z.enum(['player', 'helper', 'moderator', 'admin', 'owner']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Acțiune invalidă.' });
    return;
  }

  const db = getDb();
  const { action, reason = 'Acțiune staff', amount, role } = parsed.data;
  if ((action === 'give_coins' || action === 'set_role') && ROLE_ORDER.indexOf(req.user!.role) < ROLE_ORDER.indexOf('admin')) {
    res.status(403).json({ error: 'Necesită rol minim admin.' });
    return;
  }

  if (action === 'kick') await rcon.sendSafe(`kick ${username} ${sanitizeMcArg(reason, 120)}`);
  if (action === 'ban') await rcon.sendSafe(`ban ${username} ${sanitizeMcArg(reason, 120)}`);
  if (action === 'give_coins' && typeof amount === 'number') {
    const acc = db.prepare('SELECT id FROM accounts WHERE username = ? COLLATE NOCASE').get(username) as { id: number } | undefined;
    if (acc) adjustCoins(acc.id, amount, 'admin_adjust', `Ajustat de ${req.user!.username}: ${reason}`);
  }
  if (action === 'set_role' && role) {
    db.prepare('UPDATE accounts SET role = ? WHERE username = ? COLLATE NOCASE').run(role, username);
  }

  db.prepare('INSERT INTO audit_log (admin, action, detail) VALUES (?, ?, ?)')
    .run(req.user!.username, `player_${action}`, `${username} (${reason || amount || role || ''})`);
  res.json({ ok: true });
});

// ── Announcements & Audit Log ──────────────────────────────────────────
router.post('/admin/announcements', requireAuth, requireRole('moderator'), (req: AuthRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(5).max(2000),
    pinned: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Date anunț invalide.' });
    return;
  }
  const ins = getDb()
    .prepare('INSERT INTO announcements (title, body, author, pinned) VALUES (?, ?, ?, ?)')
    .run(parsed.data.title, parsed.data.body, req.user!.username, parsed.data.pinned ? 1 : 0);
  wsHub.broadcast('announcement_new', { id: Number(ins.lastInsertRowid), title: parsed.data.title });
  res.status(201).json({ ok: true, id: Number(ins.lastInsertRowid) });
});

router.get('/admin/audit', requireAuth, requireRole('moderator'), (_req, res) => {
  const logs = getDb().prepare('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 80').all();
  res.json({ logs });
});

export default router;
