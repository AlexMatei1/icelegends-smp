import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { getDb, runInTransaction } from '../db/database';
import {
  AuthRequest,
  MC_USER_RE,
  createRateLimiter,
  requireAuth,
  Role,
} from '../middleware/auth';
import { computePlayerSummary, notifyUser } from '../services/economy';

const router = Router();
const authLimiter = createRateLimiter(15 * 60 * 1000, 30);

const registerSchema = z.object({
  username: z.string().trim().regex(MC_USER_RE, 'Username Minecraft invalid (3-16 caractere).'),
  password: z.string().min(6, 'Parola trebuie să aibă minim 6 caractere.').max(100),
  linkCode: z.string().trim().optional(),
  deviceName: z.string().trim().max(80).optional(),
  platform: z.enum(['web', 'ios']).optional(),
});

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
  deviceName: z.string().trim().max(80).optional(),
  platform: z.enum(['web', 'ios']).optional(),
});

function issueSession(account: { id: number; uuid: string; username: string; role: Role }, deviceName: string, platform: 'web' | 'ios') {
  const sid = crypto.randomUUID();
  const refreshRaw = crypto.randomBytes(32).toString('hex');
  const refreshHash = crypto.createHash('sha256').update(refreshRaw).digest('hex');
  const expiresAt = Math.floor(Date.now() / 1000) + 30 * 86400;

  getDb()
    .prepare(
      `INSERT INTO sessions (id, account_id, refresh_token_hash, device_name, platform, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(sid, account.id, refreshHash, deviceName, platform, expiresAt);

  const accessToken = jwt.sign(
    { sub: account.id, uuid: account.uuid, username: account.username, role: account.role, sid },
    env.jwtSecret,
    { expiresIn: '2h' }
  );

  return { accessToken, refreshToken: `${sid}.${refreshRaw}`, sessionId: sid };
}

function setAuthCookies(res: import('express').Response, accessToken: string) {
  res.cookie('icl_access', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: 2 * 3600 * 1000,
  });
}

// POST /api/auth/register
router.post('/auth/register', authLimiter, (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Date invalide.' });
    return;
  }

  const { username, password, linkCode, deviceName = 'IceLegends Client', platform = 'web' } = parsed.data;
  const db = getDb();

  let uuid = crypto
    .createHash('md5')
    .update(`OfflinePlayer:${username}`)
    .digest('hex')
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

  if (linkCode) {
    const codeRow = db
      .prepare('SELECT * FROM link_codes WHERE code = ? AND used = 0 AND expires_at > unixepoch()')
      .get(linkCode) as { uuid: string; username: string } | undefined;
    if (!codeRow || codeRow.username.toLowerCase() !== username.toLowerCase()) {
      res.status(400).json({ error: 'Codul /registerweb este invalid sau expirat.' });
      return;
    }
    uuid = codeRow.uuid;
    db.prepare('UPDATE link_codes SET used = 1 WHERE code = ?').run(linkCode);
  }

  const existing = db.prepare('SELECT id FROM accounts WHERE username = ? COLLATE NOCASE').get(username);
  if (existing) {
    res.status(409).json({ error: 'Există deja un cont cu acest username.' });
    return;
  }

  const totalAccounts = (db.prepare('SELECT COUNT(*) as c FROM accounts').get()?.c as number) || 0;
  const role: Role =
    (env.ownerUsername && env.ownerUsername.toLowerCase() === username.toLowerCase()) || totalAccounts === 0
      ? 'owner'
      : 'player';

  const passwordHash = bcrypt.hashSync(password, 10);

  const accountId = runInTransaction((tx) => {
    const ins = tx
      .prepare('INSERT INTO accounts (uuid, username, password_hash, role, coins) VALUES (?, ?, ?, ?, 1000)')
      .run(uuid, username, passwordHash, role);
    const id = Number(ins.lastInsertRowid);
    const elements = ['pamant', 'foc', 'viata', 'apa', 'vant'];
    const insSkill = tx.prepare('INSERT INTO element_skills (account_id, element, xp, level) VALUES (?, ?, 0, 1)');
    for (const el of elements) insSkill.run(id, el);
    // Starter Extractor so new players can interact immediately on iPhone/Web
    tx.prepare(
      `INSERT INTO extractors (account_id, element, resource_id, resource_name, tier, fuel_until)
       VALUES (?, 'pamant', 'diamond', 'Diamant Pur', 1, unixepoch() + 86400)`
    ).run(id);
    return id;
  });

  const tokens = issueSession({ id: accountId, uuid, username, role }, deviceName, platform);
  setAuthCookies(res, tokens.accessToken);
  notifyUser(accountId, 'welcome', 'Bun venit în IceLegends SMP RPG!', 'Ai primit 1.000 coins și un Extractor de Diamant gratuit.');

  res.status(201).json({
    ok: true,
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user: computePlayerSummary(accountId),
  });
});

// POST /api/auth/login
router.post('/auth/login', authLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Completează username-ul și parola.' });
    return;
  }
  const { username, password, deviceName = 'IceLegends Client', platform = 'web' } = parsed.data;
  const db = getDb();
  const acc = db.prepare('SELECT * FROM accounts WHERE username = ? COLLATE NOCASE').get(username) as
    | { id: number; uuid: string; username: string; password_hash: string; role: Role }
    | undefined;

  if (!acc || !bcrypt.compareSync(password, acc.password_hash)) {
    res.status(401).json({ error: 'Username sau parolă incorectă.' });
    return;
  }

  db.prepare('UPDATE accounts SET last_seen_at = unixepoch() WHERE id = ?').run(acc.id);
  const tokens = issueSession(acc, deviceName, platform);
  setAuthCookies(res, tokens.accessToken);

  res.json({
    ok: true,
    token: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user: computePlayerSummary(acc.id),
  });
});

// POST /api/auth/refresh
router.post('/auth/refresh', (req, res) => {
  const raw = String(req.body?.refreshToken || '');
  const [sid, secret] = raw.split('.');
  if (!sid || !secret) {
    res.status(400).json({ error: 'Refresh token invalid.' });
    return;
  }
  const db = getDb();
  const session = db
    .prepare('SELECT * FROM sessions WHERE id = ? AND revoked = 0 AND expires_at > unixepoch()')
    .get(sid) as { id: string; account_id: number; refresh_token_hash: string } | undefined;

  const hash = crypto.createHash('sha256').update(secret).digest('hex');
  if (!session || session.refresh_token_hash !== hash) {
    res.status(401).json({ error: 'Sesiune expirată sau revocată.' });
    return;
  }

  const acc = db.prepare('SELECT id, uuid, username, role FROM accounts WHERE id = ?').get(session.account_id) as
    | { id: number; uuid: string; username: string; role: Role }
    | undefined;
  if (!acc) {
    res.status(401).json({ error: 'Cont inexistent.' });
    return;
  }

  const accessToken = jwt.sign(
    { sub: acc.id, uuid: acc.uuid, username: acc.username, role: acc.role, sid: session.id },
    env.jwtSecret,
    { expiresIn: '2h' }
  );
  setAuthCookies(res, accessToken);
  res.json({ ok: true, token: accessToken });
});

// POST /api/auth/logout
router.post('/auth/logout', requireAuth, (req: AuthRequest, res) => {
  if (req.user?.sessionId) {
    getDb().prepare('UPDATE sessions SET revoked = 1 WHERE id = ?').run(req.user.sessionId);
  }
  res.clearCookie('icl_access');
  res.json({ ok: true });
});

// GET /api/me
router.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: computePlayerSummary(req.user!.id) });
});

// PATCH /api/me/profile
router.patch('/me/profile', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    bio: z.string().trim().max(240).optional(),
    title: z.string().trim().min(2).max(40).optional(),
    discordHandle: z.string().trim().max(50).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Date profil invalide.' });
    return;
  }
  const db = getDb();
  const cur = db.prepare('SELECT bio, title, discord_handle FROM accounts WHERE id = ?').get(req.user!.id) as {
    bio: string;
    title: string;
    discord_handle: string;
  };
  db.prepare('UPDATE accounts SET bio = ?, title = ?, discord_handle = ? WHERE id = ?').run(
    parsed.data.bio ?? cur.bio,
    parsed.data.title ?? cur.title,
    parsed.data.discordHandle ?? cur.discord_handle,
    req.user!.id
  );
  res.json({ ok: true, user: computePlayerSummary(req.user!.id) });
});

// GET /api/me/sessions & DELETE /api/me/sessions/:id
router.get('/me/sessions', requireAuth, (req: AuthRequest, res) => {
  const rows = getDb()
    .prepare('SELECT id, device_name, platform, created_at, expires_at FROM sessions WHERE account_id = ? AND revoked = 0 ORDER BY created_at DESC')
    .all(req.user!.id);
  res.json({ sessions: rows, currentSessionId: req.user!.sessionId });
});

router.delete('/me/sessions/:id', requireAuth, (req: AuthRequest, res) => {
  getDb()
    .prepare('UPDATE sessions SET revoked = 1 WHERE id = ? AND account_id = ?')
    .run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

// GET /api/me/notifications & POST /api/me/notifications/read
router.get('/me/notifications', requireAuth, (req: AuthRequest, res) => {
  const rows = getDb()
    .prepare('SELECT * FROM notifications WHERE account_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(req.user!.id);
  res.json({ notifications: rows });
});

router.post('/me/notifications/read', requireAuth, (req: AuthRequest, res) => {
  getDb().prepare('UPDATE notifications SET read = 1 WHERE account_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// GET /api/me/ledger
router.get('/me/ledger', requireAuth, (req: AuthRequest, res) => {
  const rows = getDb()
    .prepare('SELECT * FROM ledger WHERE account_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.user!.id);
  res.json({ ledger: rows });
});

// GET /api/codex/:username — Public RPG Profile
router.get('/codex/:username', (req, res) => {
  const db = getDb();
  const acc = db.prepare('SELECT id FROM accounts WHERE username = ? COLLATE NOCASE').get(req.params.username) as
    | { id: number }
    | undefined;
  if (!acc) {
    res.status(404).json({ error: 'Jucătorul nu a fost găsit în Codex.' });
    return;
  }
  const summary = computePlayerSummary(acc.id);
  const relics = db.prepare('SELECT * FROM relic_hall WHERE account_id = ? ORDER BY donated_at DESC').all(acc.id);
  const collections = db.prepare('SELECT * FROM collections WHERE account_id = ? ORDER BY amount DESC').all(acc.id);
  const clan = db
    .prepare(
      `SELECT c.id, c.name, c.tag, c.level, cm.role
       FROM clan_members cm JOIN clans c ON c.id = cm.clan_id WHERE cm.account_id = ?`
    )
    .get(acc.id);
  res.json({ profile: summary, relics, collections, clan: clan || null });
});

// POST /api/codex/:username/rep
router.post('/codex/:username/rep', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const target = db.prepare('SELECT id, username FROM accounts WHERE username = ? COLLATE NOCASE').get(req.params.username) as
    | { id: number; username: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Jucător negăsit.' });
    return;
  }
  if (target.id === req.user!.id) {
    res.status(400).json({ error: 'Nu îți poți da +rep singur.' });
    return;
  }
  db.prepare('UPDATE accounts SET reputation = reputation + 1 WHERE id = ?').run(target.id);
  notifyUser(target.id, 'rep', 'Ai primit +1 Reputație!', `${req.user!.username} ți-a acordat +rep în Codex.`);
  res.json({ ok: true });
});

export default router;
