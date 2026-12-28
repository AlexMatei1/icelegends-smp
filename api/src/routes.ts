import type { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { Router, type Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest, AuthService } from './auth.js';
import {
  getRpgAbilityById,
  getRpgClassById,
  getRpgDungeonById,
  getRpgProfileForUser,
  getUserById,
  isUniqueConstraintError,
  logActivity,
  pickDungeonLoot,
  RPG_CLASS_IDS,
  todayUtc,
  withTransaction,
  XP_PER_LEVEL,
  type ActivityDto,
  type AdminPlayerDto,
  type BountyDto,
  type ChatMessageDto,
  type ClanDto,
  type MarketCategory,
  type MarketItemDto,
  type MarketRarity,
  type UserRole,
  type VaultItemDto,
} from './db.js';
import type { RconService } from './rcon.js';

export type WsEvent =
  | { type: 'chat'; message: ChatMessageDto }
  | { type: 'broadcast'; message: string };

export interface RouterDeps {
  db: DatabaseSync;
  auth: AuthService;
  rcon: RconService;
  broadcastWs: (event: WsEvent) => void;
}

const DAILY_REWARD = 500;
const CLAN_COST = 500;
const SERVER_TPS = 19.9;
const DUMMY_HASH = bcrypt.hashSync('icelegends-timing-guard', 10);

const usernameSchema = z
  .string({ required_error: 'Numele de utilizator este obligatoriu.' })
  .trim()
  .regex(
    /^[a-zA-Z0-9_]{3,16}$/,
    'Numele de utilizator trebuie să aibă între 3 și 16 caractere (litere, cifre, _).',
  );

const registerSchema = z.object({
  username: usernameSchema,
  password: z
    .string({ required_error: 'Parola este obligatorie.' })
    .min(6, 'Parola trebuie să aibă cel puțin 6 caractere.')
    .max(128, 'Parola este prea lungă.'),
});

const loginSchema = z.object({
  username: z
    .string({ required_error: 'Numele de utilizator este obligatoriu.' })
    .trim()
    .min(1, 'Numele de utilizator este obligatoriu.')
    .max(32, 'Nume de utilizator invalid.'),
  password: z
    .string({ required_error: 'Parola este obligatorie.' })
    .min(1, 'Parola este obligatorie.')
    .max(128, 'Parolă invalidă.'),
});

const buySchema = z.object({
  itemId: z
    .string({ required_error: 'ID-ul obiectului este obligatoriu.' })
    .trim()
    .min(1, 'ID-ul obiectului este obligatoriu.')
    .max(64, 'ID-ul obiectului este invalid.'),
  quantity: z
    .number({ invalid_type_error: 'Cantitatea trebuie să fie un număr întreg.' })
    .int('Cantitatea trebuie să fie un număr întreg.')
    .min(1, 'Cantitatea minimă este 1.')
    .max(64, 'Cantitatea maximă per achiziție este 64.'),
});

const chatSchema = z.object({
  text: z
    .string({ required_error: 'Mesajul este obligatoriu.' })
    .trim()
    .min(1, 'Mesajul nu poate fi gol.')
    .max(300, 'Mesajul poate avea maximum 300 de caractere.'),
});

const createClanSchema = z.object({
  name: z
    .string({ required_error: 'Numele clanului este obligatoriu.' })
    .trim()
    .regex(
      /^[a-zA-Z0-9_ -]{3,24}$/,
      'Numele clanului trebuie să aibă între 3 și 24 de caractere valide.',
    ),
  tag: z
    .string({ required_error: 'Tag-ul clanului este obligatoriu.' })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,5}$/, 'Tag-ul clanului trebuie să aibă între 2 și 5 caractere alfanumerice.'),
});

const createBountySchema = z.object({
  target: z
    .string({ required_error: 'Ținta este obligatorie.' })
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,16}$/, 'Numele țintei trebuie să aibă între 3 și 16 caractere valide.'),
  amount: z
    .number({ invalid_type_error: 'Suma trebuie să fie un număr întreg.' })
    .int('Suma trebuie să fie un număr întreg.')
    .min(100, 'Recompensa minimă este de 100 de monede.')
    .max(1_000_000, 'Suma maximă este 1.000.000 de monede.'),
});

const broadcastSchema = z.object({
  message: z
    .string({ required_error: 'Mesajul este obligatoriu.' })
    .trim()
    .min(1, 'Anunțul nu poate fi gol.')
    .max(300, 'Anunțul poate avea maximum 300 de caractere.'),
});

const consoleSchema = z.object({
  command: z
    .string({ required_error: 'Comanda este obligatorie.' })
    .trim()
    .min(1, 'Comanda nu poate fi goală.')
    .max(200, 'Comanda poate avea maximum 200 de caractere.'),
});

const rpgClassSchema = z.object({
  classId: z.enum(RPG_CLASS_IDS, {
    errorMap: () => ({ message: 'Clasa RPG selectată este invalidă.' }),
  }),
});

const upgradeAbilitySchema = z.object({
  abilityId: z
    .string({ required_error: 'ID-ul abilității este obligatoriu.' })
    .trim()
    .min(1, 'ID-ul abilității este obligatoriu.')
    .max(64, 'ID-ul abilității este invalid.'),
});

const enterDungeonSchema = z.object({
  dungeonId: z
    .string({ required_error: 'ID-ul temniței este obligatoriu.' })
    .trim()
    .min(1, 'ID-ul temniței este obligatoriu.')
    .max(64, 'ID-ul temniței este invalid.'),
});

function parseBody<T>(schema: z.ZodType<T>, body: unknown, res: Response): T | null {
  const result = schema.safeParse(body);
  if (!result.success) {
    const message = result.error.issues[0]?.message ?? 'Date de intrare invalide.';
    res.status(400).json({ error: message });
    return null;
  }
  return result.data;
}

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function createRouter({ db, auth, rcon, broadcastWs }: RouterDeps): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  router.post('/auth/register', async (req, res) => {
    const data = parseBody(registerSchema, req.body, res);
    if (!data) return;

    const existing = db
      .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE')
      .get(data.username) as { id: number } | undefined;

    if (existing) {
      res.status(409).json({ error: 'Acest nume de utilizator este deja folosit.' });
      return;
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const now = new Date().toISOString();

    let userId: number;
    try {
      userId = withTransaction(db, () => {
        const result = db
          .prepare(
            `INSERT INTO users (username, password_hash, role, coins, level, xp, playtime_hours, online, rpg_class, skill_points, created_at)
             VALUES (?, ?, 'player', 2500, 1, 0, 0, 1, 'warden', 3, ?)`,
          )
          .run(data.username, passwordHash, now);
        logActivity(db, `${data.username} s-a alăturat IceLegends SMP.`);
        return Number(result.lastInsertRowid);
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'Acest nume de utilizator este deja folosit.' });
        return;
      }
      throw err;
    }

    const user = getUserById(db, userId);
    if (!user) {
      res.status(500).json({ error: 'Nu am putut încărca profilul nou creat.' });
      return;
    }

    const token = auth.signToken(user);
    res.status(201).json({ token, user });
  });

  router.post('/auth/login', async (req, res) => {
    const data = parseBody(loginSchema, req.body, res);
    if (!data) return;

    const row = db
      .prepare(
        'SELECT id, password_hash, role FROM users WHERE username = ? COLLATE NOCASE',
      )
      .get(data.username) as { id: number; password_hash: string; role: UserRole } | undefined;

    const valid = await bcrypt.compare(data.password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !valid) {
      res.status(401).json({ error: 'Nume de utilizator sau parolă incorectă.' });
      return;
    }

    db.prepare('UPDATE users SET online = 1 WHERE id = ?').run(row.id);

    const user = getUserById(db, row.id);
    if (!user) {
      res.status(401).json({ error: 'Contul nu mai există.' });
      return;
    }

    const token = auth.signToken(user);
    res.json({ token, user });
  });

  router.get('/me', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  router.get('/server', (_req, res) => {
    const onlineRow = db
      .prepare('SELECT COUNT(*) AS count FROM users WHERE online = 1')
      .get() as { count: number };
    const activityRows = db
      .prepare('SELECT id, text, created_at FROM activity ORDER BY id DESC LIMIT 15')
      .all() as Array<{ id: number; text: string; created_at: string }>;

    const recentActivity: ActivityDto[] = activityRows.map((row) => ({
      id: row.id,
      text: row.text,
      createdAt: row.created_at,
    }));

    res.json({
      name: 'IceLegends SMP',
      ip: 'mc.ice4legends.com',
      version: 'Paper 26.1.2',
      online: true,
      playersOnline: onlineRow.count,
      maxPlayers: 100,
      tps: SERVER_TPS,
      recentActivity,
    });
  });

  router.post('/daily', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const today = todayUtc();
    try {
      withTransaction(db, () => {
        const result = db
          .prepare(
            `UPDATE users
             SET coins = coins + ?, daily_claimed_at = ?
             WHERE id = ? AND (daily_claimed_at IS NULL OR daily_claimed_at != ?)`,
          )
          .run(DAILY_REWARD, today, authUser.id, today);

        if (Number(result.changes) === 0) {
          throw new HttpError(400, 'Ai revendicat deja recompensa zilnică de astăzi.');
        }

        logActivity(db, `${authUser.username} a revendicat recompensa zilnică (+${DAILY_REWARD}).`);
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    res.json({ ok: true, reward: DAILY_REWARD, user });
  });

  router.get('/market', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, name, category, rarity, price, seller, is_player_listing
         FROM market_items
         ORDER BY is_player_listing ASC, price ASC`,
      )
      .all() as Array<{
      id: string;
      name: string;
      category: MarketCategory;
      rarity: MarketRarity;
      price: number;
      seller: string;
      is_player_listing: number;
    }>;

    const items: MarketItemDto[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      rarity: row.rarity,
      price: row.price,
      seller: row.seller,
      isPlayerListing: row.is_player_listing === 1,
    }));

    res.json({ items });
  });

  router.post('/market/buy', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(buySchema, req.body, res);
    if (!data) return;

    let spent = 0;
    try {
      withTransaction(db, () => {
        const item = db
          .prepare('SELECT id, name, rarity, price, mc_item FROM market_items WHERE id = ?')
          .get(data.itemId) as
          | { id: string; name: string; rarity: string; price: number; mc_item: string }
          | undefined;

        if (!item) {
          throw new HttpError(404, 'Obiectul selectat nu există în piață.');
        }

        spent = item.price * data.quantity;
        const deduct = db
          .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
          .run(spent, authUser.id, spent);

        if (Number(deduct.changes) === 0) {
          throw new HttpError(400, 'Fonduri insuficiente pentru această achiziție.');
        }

        db.prepare(
          `INSERT INTO vault_items (user_id, item_name, rarity, mc_item, quantity, claimed, created_at)
           VALUES (?, ?, ?, ?, ?, 0, ?)`,
        ).run(authUser.id, item.name, item.rarity, item.mc_item, data.quantity, new Date().toISOString());

        logActivity(db, `${authUser.username} a cumpărat ${data.quantity}x ${item.name}.`);
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    res.json({ ok: true, spent, user });
  });

  router.get('/vault', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT id, item_name, rarity, quantity, created_at
         FROM vault_items
         WHERE user_id = ? AND claimed = 0
         ORDER BY id DESC`,
      )
      .all(authUser.id) as Array<{
      id: number;
      item_name: string;
      rarity: string;
      quantity: number;
      created_at: string;
    }>;

    const items: VaultItemDto[] = rows.map((row) => ({
      id: row.id,
      itemName: row.item_name,
      rarity: row.rarity,
      quantity: row.quantity,
      createdAt: row.created_at,
    }));

    res.json({ items });
  });

  router.post('/vault/claim', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    let claimed = 0;
    let toDeliver: Array<{ mcItem: string; quantity: number }> = [];

    withTransaction(db, () => {
      const pending = db
        .prepare(
          'SELECT mc_item, quantity FROM vault_items WHERE user_id = ? AND claimed = 0',
        )
        .all(authUser.id) as Array<{ mc_item: string; quantity: number }>;

      if (pending.length === 0) return;

      toDeliver = pending.map((row) => ({ mcItem: row.mc_item, quantity: row.quantity }));
      claimed = pending.reduce((sum, row) => sum + row.quantity, 0);

      db.prepare('UPDATE vault_items SET claimed = 1 WHERE user_id = ? AND claimed = 0').run(
        authUser.id,
      );
      logActivity(db, `${authUser.username} a revendicat ${claimed} obiect(e) din seif.`);
    });

    if (toDeliver.length > 0) {
      await rcon.deliverItems(authUser.username, toDeliver);
    }

    const user = getUserById(db, authUser.id);
    res.json({ ok: true, claimed, user });
  });

  router.get('/chat', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, username, role, text, created_at
         FROM (
           SELECT id, username, role, text, created_at
           FROM chat_messages
           ORDER BY id DESC
           LIMIT 50
         )
         ORDER BY id ASC`,
      )
      .all() as Array<{
      id: number;
      username: string;
      role: string;
      text: string;
      created_at: string;
    }>;

    const messages: ChatMessageDto[] = rows.map((row) => ({
      id: row.id,
      username: row.username,
      role: row.role,
      text: row.text,
      createdAt: row.created_at,
    }));

    res.json({ messages });
  });

  router.post('/chat', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(chatSchema, req.body, res);
    if (!data) return;

    const createdAt = new Date().toISOString();
    const result = db
      .prepare('INSERT INTO chat_messages (username, role, text, created_at) VALUES (?, ?, ?, ?)')
      .run(authUser.username, authUser.role, data.text, createdAt);

    const message: ChatMessageDto = {
      id: Number(result.lastInsertRowid),
      username: authUser.username,
      role: authUser.role,
      text: data.text,
      createdAt,
    };

    broadcastWs({ type: 'chat', message });
    res.status(201).json({ ok: true, message });
  });

  router.get('/clans', (_req, res) => {
    const rows = db
      .prepare('SELECT id, name, tag, leader, members, level FROM clans ORDER BY level DESC, id ASC')
      .all() as unknown as ClanDto[];

    const clans: ClanDto[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      tag: row.tag,
      leader: row.leader,
      members: row.members,
      level: row.level,
    }));

    res.json({ clans });
  });

  router.post('/clans', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(createClanSchema, req.body, res);
    if (!data) return;

    let clan: ClanDto;
    try {
      clan = withTransaction(db, () => {
        const current = db
          .prepare('SELECT clan_id, coins FROM users WHERE id = ?')
          .get(authUser.id) as { clan_id: number | null; coins: number } | undefined;

        if (!current) {
          throw new HttpError(401, 'Contul nu mai există.');
        }
        if (current.clan_id !== null) {
          throw new HttpError(400, 'Ești deja membru într-un clan.');
        }
        if (current.coins < CLAN_COST) {
          throw new HttpError(400, `Ai nevoie de ${CLAN_COST} de monede pentru a crea un clan.`);
        }

        const insertClan = db
          .prepare('INSERT INTO clans (name, tag, leader, members, level) VALUES (?, ?, ?, 1, 1)')
          .run(data.name, data.tag, authUser.username);
        const clanId = Number(insertClan.lastInsertRowid);

        const update = db
          .prepare(
            'UPDATE users SET coins = coins - ?, clan_id = ? WHERE id = ? AND clan_id IS NULL AND coins >= ?',
          )
          .run(CLAN_COST, clanId, authUser.id, CLAN_COST);

        if (Number(update.changes) === 0) {
          throw new HttpError(400, 'Nu s-a putut crea clanul. Verifică fondurile și statusul curent.');
        }

        logActivity(db, `${authUser.username} a fondat clanul ${data.name} [${data.tag}].`);

        return {
          id: clanId,
          name: data.name,
          tag: data.tag,
          leader: authUser.username,
          members: 1,
          level: 1,
        };
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'Există deja un clan cu acest nume sau tag.' });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    res.status(201).json({ ok: true, clan, user });
  });

  router.get('/bounties', (_req, res) => {
    const rows = db
      .prepare('SELECT id, target, placer, amount FROM bounties ORDER BY amount DESC, id DESC')
      .all() as unknown as BountyDto[];

    const bounties: BountyDto[] = rows.map((row) => ({
      id: row.id,
      target: row.target,
      placer: row.placer,
      amount: row.amount,
    }));

    res.json({ bounties });
  });

  router.post('/bounties', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(createBountySchema, req.body, res);
    if (!data) return;

    if (data.target.toLowerCase() === authUser.username.toLowerCase()) {
      res.status(400).json({ error: 'Nu poți pune o recompensă pe tine însuți.' });
      return;
    }

    let bounty: BountyDto;
    try {
      bounty = withTransaction(db, () => {
        const deduct = db
          .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
          .run(data.amount, authUser.id, data.amount);

        if (Number(deduct.changes) === 0) {
          throw new HttpError(400, 'Fonduri insuficiente pentru a plasa această recompensă.');
        }

        const result = db
          .prepare('INSERT INTO bounties (target, placer, amount, created_at) VALUES (?, ?, ?, ?)')
          .run(data.target, authUser.username, data.amount, new Date().toISOString());

        logActivity(
          db,
          `${authUser.username} a pus o recompensă de ${data.amount} pe ${data.target}.`,
        );

        return {
          id: Number(result.lastInsertRowid),
          target: data.target,
          placer: authUser.username,
          amount: data.amount,
        };
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    res.status(201).json({ ok: true, bounty, user });
  });

  router.get('/rpg/profile', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    res.json(getRpgProfileForUser(db, authUser));
  });

  router.post('/rpg/class', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(rpgClassSchema, req.body, res);
    if (!data) return;

    const classDef = getRpgClassById(data.classId);

    try {
      withTransaction(db, () => {
        const update = db
          .prepare('UPDATE users SET rpg_class = ? WHERE id = ?')
          .run(data.classId, authUser.id);
        if (Number(update.changes) === 0) {
          throw new HttpError(401, 'Contul nu mai există.');
        }
        logActivity(db, `${authUser.username} a ales clasa ${classDef.name}.`);
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    if (!user) {
      res.status(500).json({ error: 'Nu am putut încărca profilul actualizat.' });
      return;
    }

    res.json({ ok: true, user, rpgClass: user.rpgClass });
  });

  router.post('/rpg/abilities/upgrade', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(upgradeAbilitySchema, req.body, res);
    if (!data) return;

    const entry = getRpgAbilityById(data.abilityId);
    if (!entry) {
      res.status(404).json({ error: 'Abilitatea selectată nu există.' });
      return;
    }

    let newRank = 1;
    try {
      newRank = withTransaction(db, () => {
        const rankRow = db
          .prepare('SELECT rank FROM user_abilities WHERE user_id = ? AND ability_id = ?')
          .get(authUser.id, entry.ability.id) as { rank: number } | undefined;
        const currentRank = rankRow?.rank ?? 1;

        if (currentRank >= entry.ability.maxRank) {
          throw new HttpError(
            400,
            `Abilitatea ${entry.ability.name} a atins deja rangul maxim (${entry.ability.maxRank}).`,
          );
        }

        const deduct = db
          .prepare('UPDATE users SET skill_points = skill_points - 1 WHERE id = ? AND skill_points >= 1')
          .run(authUser.id);
        if (Number(deduct.changes) === 0) {
          throw new HttpError(400, 'Nu ai suficiente puncte de abilitate.');
        }

        const nextRank = currentRank + 1;
        db.prepare(
          `INSERT INTO user_abilities (user_id, ability_id, rank)
           VALUES (?, ?, ?)
           ON CONFLICT(user_id, ability_id) DO UPDATE SET rank = excluded.rank`,
        ).run(authUser.id, entry.ability.id, nextRank);

        logActivity(
          db,
          `${authUser.username} a îmbunătățit ${entry.ability.name} la rangul ${nextRank}.`,
        );

        return nextRank;
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    if (!user) {
      res.status(500).json({ error: 'Nu am putut încărca profilul actualizat.' });
      return;
    }

    res.json({
      ok: true,
      abilityId: entry.ability.id,
      newRank,
      skillPoints: user.skillPoints,
      user,
    });
  });

  router.post('/rpg/dungeons/enter', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(enterDungeonSchema, req.body, res);
    if (!data) return;

    const dungeon = getRpgDungeonById(data.dungeonId);
    if (!dungeon) {
      res.status(404).json({ error: 'Temnița selectată nu există.' });
      return;
    }

    const loot = pickDungeonLoot(dungeon);
    const now = new Date().toISOString();

    try {
      withTransaction(db, () => {
        const current = db
          .prepare('SELECT xp FROM users WHERE id = ?')
          .get(authUser.id) as { xp: number } | undefined;
        if (!current) {
          throw new HttpError(401, 'Contul nu mai există.');
        }

        const levelGain =
          Math.floor((current.xp + dungeon.rewardXp) / XP_PER_LEVEL) -
          Math.floor(current.xp / XP_PER_LEVEL);

        db.prepare(
          `UPDATE users
           SET coins = coins + ?, xp = xp + ?, level = level + ?, skill_points = skill_points + ?
           WHERE id = ?`,
        ).run(dungeon.rewardCoins, dungeon.rewardXp, levelGain, levelGain, authUser.id);

        db.prepare(
          `INSERT INTO vault_items (user_id, item_name, rarity, mc_item, quantity, claimed, created_at)
           VALUES (?, ?, ?, ?, 1, 0, ?)`,
        ).run(authUser.id, loot.name, loot.rarity, loot.mcItem, now);

        db.prepare(
          "UPDATE user_dungeons SET status = 'completed' WHERE user_id = ? AND dungeon_id = ? AND status = 'active'",
        ).run(authUser.id, dungeon.id);

        db.prepare(
          `INSERT INTO user_dungeons (user_id, dungeon_id, status, loot_item, reward_coins, reward_xp, created_at)
           VALUES (?, ?, 'active', ?, ?, ?, ?)`,
        ).run(authUser.id, dungeon.id, loot.name, dungeon.rewardCoins, dungeon.rewardXp, now);

        const upsertCollection = db.prepare(
          `INSERT INTO user_collections (user_id, collection_id, current)
           VALUES (?, ?, 1)
           ON CONFLICT(user_id, collection_id) DO UPDATE SET current = current + 1`,
        );
        upsertCollection.run(authUser.id, 'combat-dungeons');
        upsertCollection.run(authUser.id, 'combat-bosses');

        logActivity(
          db,
          `${authUser.username} a intrat în ${dungeon.name} (${dungeon.bossName}) și a obținut ${loot.name}.`,
        );
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    if (!user) {
      res.status(500).json({ error: 'Nu am putut încărca profilul actualizat.' });
      return;
    }

    res.json({
      ok: true,
      rewardCoins: dungeon.rewardCoins,
      rewardXp: dungeon.rewardXp,
      lootItem: loot.name,
      user,
    });
  });

  router.get('/admin/stats', auth.requireAuth, auth.requireRole('mod'), (_req, res) => {
    const totals = db
      .prepare('SELECT COUNT(*) AS total_users, COALESCE(SUM(coins), 0) AS total_coins FROM users')
      .get() as { total_users: number; total_coins: number };

    const playerRows = db
      .prepare(
        'SELECT username, role, coins, online FROM users ORDER BY coins DESC, username ASC LIMIT 100',
      )
      .all() as Array<{ username: string; role: string; coins: number; online: number }>;

    const players: AdminPlayerDto[] = playerRows.map((row) => ({
      username: row.username,
      role: row.role,
      coins: row.coins,
      online: row.online === 1,
    }));

    res.json({
      totalUsers: totals.total_users,
      totalCoins: totals.total_coins,
      tps: SERVER_TPS,
      rconConnected: rcon.isConnected(),
      players,
    });
  });

  router.post(
    '/admin/broadcast',
    auth.requireAuth,
    auth.requireRole('mod'),
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const data = parseBody(broadcastSchema, req.body, res);
      if (!data) return;

      logActivity(db, `[Anunț ${authUser.username}] ${data.message}`);
      broadcastWs({ type: 'broadcast', message: data.message });
      await rcon.broadcast(data.message);

      res.json({ ok: true });
    },
  );

  router.post(
    '/admin/console',
    auth.requireAuth,
    auth.requireRole('admin'),
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const data = parseBody(consoleSchema, req.body, res);
      if (!data) return;

      const result = await rcon.executeConsole(data.command);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      logActivity(db, `${authUser.username} a executat o comandă în consola serverului.`);
      res.json({ ok: true, output: result.output });
    },
  );

  return router;
}
