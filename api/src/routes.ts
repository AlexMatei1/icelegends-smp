import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { Router, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest, AuthService } from './auth.js';
import {
  ACHIEVEMENT_CATALOG,
  BOSS_BESTIARY,
  CONTENT_DOMAINS,
  COSMETIC_CATALOG,
  getRpgAbilityById,
  getRpgClassById,
  getRpgDungeonById,
  PROFESSIONS,
  QUEST_CATALOG,
  RARITY_TIERS,
  RPG_CLASSES,
  RPG_COLLECTIONS,
  RPG_DUNGEONS,
  RPG_CLASS_IDS,
  WORLD_EVENT_TEMPLATES,
  type ContentDomain,
} from './catalog.js';
import {
  getInternalUserById,
  getRpgProfileForUser,
  getUserById,
  isUniqueConstraintError,
  logActivity,
  toPublicUser,
  withTransaction,
  writeAuditLog,
  type ActivityDto,
  type AdminPlayerDto,
  type BountyDto,
  type ChatChannel,
  type ChatMessageDto,
  type ClanDto,
  type MarketCategory,
  type MarketItemDto,
  type UserRole,
  type VaultItemDto,
} from './db.js';
import {
  CAPABILITY_UNAVAILABLE_ERROR,
  getIntegrationState,
  getLatestCatalogSnapshot,
  isCapabilityActive,
  requireCapability,
  runWithIdempotency,
} from './integration.js';
import type { RconService } from './rcon.js';

export type WsEvent =
  | { type: 'chat'; message: ChatMessageDto }
  | { type: 'broadcast'; message: string };

export interface RouterDeps {
  db: DatabaseSync;
  auth: AuthService;
  rcon: RconService;
  broadcastWs: (event: WsEvent) => void;
  integrationSecretConfigured: boolean;
  authRateLimiter: RequestHandler;
  linkRateLimiter: RequestHandler;
}

const DUMMY_HASH = bcrypt.hashSync('icelegends-timing-guard', 10);
const LINK_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateLinkCode(): string {
  const bytes = randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += LINK_CODE_ALPHABET[(bytes[i] ?? 0) % LINK_CODE_ALPHABET.length];
  }
  return out;
}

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
  channel: z.enum(['global', 'guild', 'private']).optional().default('global'),
  recipientUsername: z.string().trim().min(3).max(16).optional(),
});

const createGuildSchema = z.object({
  name: z
    .string({ required_error: 'Numele breslei este obligatoriu.' })
    .trim()
    .regex(
      /^[a-zA-Z0-9_ -]{3,24}$/,
      'Numele breslei trebuie să aibă între 3 și 24 de caractere valide.',
    ),
  tag: z
    .string({ required_error: 'Tag-ul breslei este obligatoriu.' })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,5}$/, 'Tag-ul breslei trebuie să aibă între 2 și 5 caractere alfanumerice.'),
  description: z.string().trim().max(200).optional().default(''),
});

const createBountySchema = z.object({
  target: z
    .string({ required_error: 'Ținta este obligatorie.' })
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,16}$/, 'Numele țintei trebuie să aibă între 3 și 16 caractere valide.'),
  amount: z
    .number({ invalid_type_error: 'Suma trebuie să fie un număr întreg.' })
    .int('Suma trebuie să fie un număr întreg.')
    .min(100, 'Recompensa minimă este de 100 de Galbeni.')
    .max(1_000_000, 'Suma maximă este 1.000.000 de Galbeni.'),
});

const reportSchema = z.object({
  targetName: z
    .string({ required_error: 'Numele jucătorului raportat este obligatoriu.' })
    .trim()
    .min(2, 'Numele țintei este prea scurt.')
    .max(32, 'Numele țintei este prea lung.'),
  category: z.enum(['limbaj', 'cheat', 'grief', 'spam', 'altele']).default('altele'),
  reason: z
    .string({ required_error: 'Motivul raportării este obligatoriu.' })
    .trim()
    .min(5, 'Te rugăm să descrii motivul (minim 5 caractere).')
    .max(500, 'Descrierea poate avea maximum 500 de caractere.'),
});

const resolveReportSchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  resolutionNote: z.string().trim().max(300).optional().default(''),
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

const roleChangeSchema = z.object({
  username: usernameSchema,
  role: z.enum(['player', 'mod', 'admin', 'owner'], {
    errorMap: () => ({ message: 'Rolul specificat este invalid.' }),
  }),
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

const createDraftSchema = z.object({
  name: z
    .string({ required_error: 'Numele ciornei este obligatoriu.' })
    .trim()
    .min(2, 'Numele ciornei trebuie să aibă cel puțin 2 caractere.')
    .max(80, 'Numele ciornei poate avea maximum 80 de caractere.'),
  payload: z.record(z.unknown(), {
    required_error: 'Conținutul ciornei (payload) este obligatoriu.',
  }),
});

const contentPayloadBaseSchema = z.object({
  id: z.string().trim().min(2, 'Câmpul „id” este obligatoriu și trebuie să aibă cel puțin 2 caractere.'),
  name: z.string().trim().min(2, 'Câmpul „name” este obligatoriu și trebuie să aibă cel puțin 2 caractere.'),
});

function parseBody<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  body: unknown,
  res: Response,
): T | null {
  const result = schema.safeParse(body);
  if (!result.success) {
    const message = result.error.issues[0]?.message ?? 'Date de intrare invalide.';
    res.status(400).json({ error: message });
    return null;
  }
  return result.data;
}

function isValidContentDomain(value: string): value is ContentDomain {
  return (CONTENT_DOMAINS as readonly string[]).includes(value);
}

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function createRouter({
  db,
  auth,
  rcon,
  broadcastWs,
  integrationSecretConfigured,
  authRateLimiter,
  linkRateLimiter,
}: RouterDeps): Router {
  const router = Router();

  const getIntegration = () => getIntegrationState(db, integrationSecretConfigured);

  // ── Health & Bootstrap ───────────────────────────────────────────────────
  router.get('/health', (_req, res) => {
    const integration = getIntegration();
    res.json({ ok: true, integrationStatus: integration.status });
  });

  router.get('/bootstrap', (_req, res) => {
    const integration = getIntegration();
    res.json({
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        configured: integration.configured,
        lastHeartbeatAt: integration.lastHeartbeatAt,
      },
      capabilities: integration.capabilities,
      featureFlags: {
        currency: 'Galbeni',
        guildBankEnabled: false,
        pvpGamblingEnabled: false,
        cosmeticsDecorativeOnly: true,
        rawConsoleAllowed: rcon.isRawAllowed(),
      },
      rarities: RARITY_TIERS,
    });
  });

  router.get('/server', (_req, res) => {
    const integration = getIntegration();
    const activityRows = db
      .prepare('SELECT id, text, created_at FROM activity ORDER BY id DESC LIMIT 15')
      .all() as Array<{ id: number; text: string; created_at: string }>;

    const recentActivity: ActivityDto[] = activityRows.map((row) => ({
      id: row.id,
      text: row.text,
      createdAt: row.created_at,
    }));

    const eventRows = db
      .prepare("SELECT id, name, type, description, status, starts_at, ends_at FROM world_events WHERE status = 'active' ORDER BY updated_at DESC LIMIT 10")
      .all() as Array<{
      id: string;
      name: string;
      type: string;
      description: string;
      status: string;
      starts_at: string | null;
      ends_at: string | null;
    }>;

    const leaderboardRows = db
      .prepare(
        `SELECT username, level, xp, playtime_hours, rpg_class, minecraft_name
         FROM users
         ORDER BY level DESC, xp DESC, id ASC
         LIMIT 10`,
      )
      .all() as Array<{
      username: string;
      level: number;
      xp: number;
      playtime_hours: number;
      rpg_class: string;
      minecraft_name: string | null;
    }>;

    res.json({
      name: 'IceLegends SMP',
      ip: 'mc.ice4legends.com',
      online: integration.online,
      version: integration.version,
      playersOnline: integration.playersOnline,
      maxPlayers: integration.maxPlayers,
      tps: integration.tps,
      mspt: integration.mspt,
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        configured: integration.configured,
        lastHeartbeatAt: integration.lastHeartbeatAt,
        capabilities: integration.capabilities,
      },
      season: integration.season,
      activeEvents: eventRows.map((e) => ({
        id: e.id,
        name: e.name,
        type: e.type,
        description: e.description,
        status: e.status,
        startsAt: e.starts_at,
        endsAt: e.ends_at,
      })),
      recentActivity,
      leaderboard: leaderboardRows.map((row, idx) => ({
        rank: idx + 1,
        username: row.username,
        minecraftName: row.minecraft_name,
        level: row.level,
        xp: row.xp,
        playtimeHours: row.playtime_hours,
        rpgClass: row.rpg_class,
      })),
    });
  });

  // ── Auth ─────────────────────────────────────────────────────────────────
  router.post('/auth/register', authRateLimiter, async (req, res) => {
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
            `INSERT INTO users (username, password_hash, role, coins, bank_coins, reserved_coins, level, xp, playtime_hours, online, rpg_class, skill_points, token_version, created_at)
             VALUES (?, ?, 'player', 0, 0, 0, 1, 0, 0, 0, 'warden', 0, 1, ?)`,
          )
          .run(data.username, passwordHash, now);
        logActivity(db, `${data.username} s-a înregistrat pe portalul IceLegends SMP.`);
        return Number(result.lastInsertRowid);
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'Acest nume de utilizator este deja folosit.' });
        return;
      }
      throw err;
    }

    const record = getInternalUserById(db, userId);
    if (!record) {
      res.status(500).json({ error: 'Nu am putut încărca profilul nou creat.' });
      return;
    }

    const token = auth.signToken({
      id: record.id,
      role: record.role,
      tokenVersion: record.tokenVersion,
    });
    res.status(201).json({ token, user: toPublicUser(record) });
  });

  router.post('/auth/login', authRateLimiter, async (req, res) => {
    const data = parseBody(loginSchema, req.body, res);
    if (!data) return;

    const row = db
      .prepare('SELECT id, password_hash, role FROM users WHERE username = ? COLLATE NOCASE')
      .get(data.username) as { id: number; password_hash: string; role: UserRole } | undefined;

    const valid = await bcrypt.compare(data.password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !valid) {
      res.status(401).json({ error: 'Nume de utilizator sau parolă incorectă.' });
      return;
    }

    const record = getInternalUserById(db, row.id);
    if (!record) {
      res.status(401).json({ error: 'Contul nu mai există.' });
      return;
    }

    const token = auth.signToken({
      id: record.id,
      role: record.role,
      tokenVersion: record.tokenVersion,
    });
    res.json({ token, user: toPublicUser(record) });
  });

  router.post('/auth/logout', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authTokenJti) {
      auth.revokeToken(req.authTokenJti, req.authTokenExp);
    }
    res.json({ ok: true, message: 'Te-ai deconectat cu succes.' });
  });

  router.post('/auth/logout-all', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }
    auth.revokeAllUserTokens(authUser.id);
    if (req.authTokenJti) {
      auth.revokeToken(req.authTokenJti, req.authTokenExp);
    }
    res.json({ ok: true, message: 'Toate sesiunile active au fost invalidate.' });
  });

  router.get('/me', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // ── Minecraft Account Linking ────────────────────────────────────────────
  router.post(
    '/account/minecraft-link/start',
    auth.requireAuth,
    linkRateLimiter,
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
      let code = generateLinkCode();

      withTransaction(db, () => {
        db.prepare('DELETE FROM minecraft_link_codes WHERE user_id = ? AND used_at IS NULL').run(
          authUser.id,
        );
        for (let attempt = 0; attempt < 5; attempt++) {
          const exists = db
            .prepare('SELECT code FROM minecraft_link_codes WHERE code = ?')
            .get(code) as { code: string } | undefined;
          if (!exists) break;
          code = generateLinkCode();
        }
        db.prepare(
          'INSERT INTO minecraft_link_codes (code, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
        ).run(code, authUser.id, expiresAt, now.toISOString());
      });

      res.status(201).json({
        ok: true,
        code,
        expiresAt,
        command: `/link ${code}`,
        instructions: `Intră pe serverul mc.ice4legends.com și rulează comanda /link ${code} în următoarele 10 minute.`,
      });
    },
  );

  router.delete('/account/minecraft-link', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    db.prepare('UPDATE users SET minecraft_uuid = NULL, minecraft_name = NULL WHERE id = ?').run(
      authUser.id,
    );
    const user = getUserById(db, authUser.id);
    res.json({ ok: true, user, message: 'Asocierea cu contul Minecraft a fost eliminată.' });
  });

  // ── RPG & Progression ────────────────────────────────────────────────────
  router.get('/rpg', auth.optionalAuth, (req: AuthenticatedRequest, res) => {
    const integration = getIntegration();
    if (req.authUser) {
      const profile = getRpgProfileForUser(db, req.authUser);
      res.json({
        ...profile,
        integration: {
          status: integration.status,
          statusLabel: integration.statusLabel,
          rpgEnabled: integration.capabilities.rpg,
          dungeonsEnabled: integration.capabilities.dungeons,
        },
      });
      return;
    }

    res.json({
      rpgClass: null,
      skillPoints: 0,
      stats: null,
      equipment: null,
      classes: RPG_CLASSES,
      skillTree: RPG_CLASSES[0]?.skillTree ?? [],
      collections: RPG_COLLECTIONS.map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        current: 0,
        goal: c.goals[0] ?? 1,
        tier: 0,
        rewardText: c.rewardText,
      })),
      dungeons: RPG_DUNGEONS.map((d) => ({
        id: d.id,
        name: d.name,
        bossName: d.bossName,
        difficulty: d.difficulty,
        partySize: d.partySize,
        recommendedLevel: d.recommendedLevel,
        rewardGalbeni: d.rewardGalbeni,
        rewardXp: d.rewardXp,
        mechanics: d.mechanics,
        activeRun: false,
      })),
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        rpgEnabled: integration.capabilities.rpg,
        dungeonsEnabled: integration.capabilities.dungeons,
      },
    });
  });

  router.get('/rpg/profile', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }
    const integration = getIntegration();
    res.json({
      ...getRpgProfileForUser(db, authUser),
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        rpgEnabled: integration.capabilities.rpg,
      },
    });
  });

  router.post(
    '/rpg/class',
    auth.requireAuth,
    requireCapability(db, integrationSecretConfigured, 'rpg'),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const data = parseBody(rpgClassSchema, req.body, res);
      if (!data) return;

      const classDef = getRpgClassById(data.classId);

      runWithIdempotency(db, req, res, authUser.id, 'POST:/api/rpg/class', () => {
        withTransaction(db, () => {
          db.prepare('UPDATE users SET rpg_class = ? WHERE id = ?').run(data.classId, authUser.id);
          logActivity(db, `${authUser.username} a ales clasa ${classDef.name}.`);
        });
        const user = getUserById(db, authUser.id);
        return {
          status: 200,
          body: { ok: true, user, rpgClass: user?.rpgClass ?? data.classId },
        };
      });
    },
  );

  router.post(
    '/rpg/abilities/upgrade',
    auth.requireAuth,
    requireCapability(db, integrationSecretConfigured, 'rpg'),
    (req: AuthenticatedRequest, res) => {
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

      runWithIdempotency(db, req, res, authUser.id, 'POST:/api/rpg/abilities/upgrade', () => {
        try {
          const newRank = withTransaction(db, () => {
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
              .prepare(
                'UPDATE users SET skill_points = skill_points - 1 WHERE id = ? AND skill_points >= 1',
              )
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

          const user = getUserById(db, authUser.id);
          return {
            status: 200,
            body: {
              ok: true,
              abilityId: entry.ability.id,
              newRank,
              skillPoints: user?.skillPoints ?? 0,
              user,
            },
          };
        } catch (err) {
          if (err instanceof HttpError) {
            return { status: err.status, body: { error: err.message } };
          }
          throw err;
        }
      });
    },
  );

  router.post(
    '/rpg/dungeons/enter',
    auth.requireAuth,
    requireCapability(db, integrationSecretConfigured, 'dungeons'),
    (req: AuthenticatedRequest, res) => {
      const data = parseBody(enterDungeonSchema, req.body, res);
      if (!data) return;

      const dungeon = getRpgDungeonById(data.dungeonId);
      if (!dungeon) {
        res.status(404).json({ error: 'Temnița selectată nu există.' });
        return;
      }

      res.status(202).json({
        ok: true,
        queued: true,
        dungeonId: dungeon.id,
        message: `Cererea de intrare în ${dungeon.name} a fost transmisă către serverul Minecraft.`,
      });
    },
  );

  router.get('/professions', auth.optionalAuth, (req: AuthenticatedRequest, res) => {
    const integration = getIntegration();
    const profData = req.authUser?.professions ?? null;
    const active = Array.isArray(profData?.active) ? profData.active : [];
    const archived = Array.isArray(profData?.archived) ? profData.archived : [];
    const switchCooldownEndsAt =
      typeof profData?.switchCooldownEndsAt === 'string' ? profData.switchCooldownEndsAt : null;

    res.json({
      maxActive: 2,
      professions: PROFESSIONS,
      activeProfessions: active,
      archivedProfessions: archived,
      switchCooldownEndsAt,
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        professionsEnabled: integration.capabilities.professions,
      },
    });
  });

  router.get('/quests', auth.optionalAuth, (_req, res) => {
    const integration = getIntegration();
    const snapshot = getLatestCatalogSnapshot(db);
    const quests =
      snapshot?.quests && snapshot.quests.length > 0
        ? snapshot.quests.map((q, idx) => ({
            id: typeof q.id === 'string' ? q.id : `quest-${idx}`,
            category: typeof q.category === 'string' ? q.category : 'daily',
            title: typeof q.title === 'string' ? q.title : typeof q.name === 'string' ? q.name : 'Misiune',
            description: typeof q.description === 'string' ? q.description : '',
            objective: typeof q.objective === 'string' ? q.objective : typeof q.description === 'string' ? q.description : '',
            rewardGalbeni: typeof q.rewardGalbeni === 'number' ? q.rewardGalbeni : 0,
            rewardXp: typeof q.rewardXp === 'number' ? q.rewardXp : 0,
          }))
        : QUEST_CATALOG;
    res.json({
      catalogVersion: snapshot?.catalogVersion ?? null,
      categories: [
        { id: 'main', label: 'Principale' },
        { id: 'daily', label: 'Zilnice' },
        { id: 'weekly', label: 'Săptămânale' },
        { id: 'profession', label: 'Profesii' },
        { id: 'guild', label: 'Breaslă' },
        { id: 'seasonal', label: 'De sezon' },
      ],
      quests,
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        questsEnabled: integration.capabilities.quests,
      },
    });
  });

  router.get('/dungeons', auth.optionalAuth, (_req, res) => {
    const integration = getIntegration();
    const snapshot = getLatestCatalogSnapshot(db);
    const dungeons =
      snapshot?.dungeons && snapshot.dungeons.length > 0
        ? snapshot.dungeons.map((d, idx) => ({
            id: typeof d.id === 'string' ? d.id : `dungeon-${idx}`,
            name: typeof d.name === 'string' ? d.name : 'Temniță',
            bossName: typeof d.bossName === 'string' ? d.bossName : 'Boss necunoscut',
            difficulty: typeof d.difficulty === 'string' ? d.difficulty : 'Normal',
            recommendedLevel: typeof d.recommendedLevel === 'number' ? d.recommendedLevel : 1,
            partySize: typeof d.partySize === 'string' ? d.partySize : '1–4 jucători',
            entryRequirements: typeof d.entryRequirements === 'string' ? d.entryRequirements : 'Fără cerințe speciale',
            rewardCoins: typeof d.rewardCoins === 'number' ? d.rewardCoins : 0,
            rewardXp: typeof d.rewardXp === 'number' ? d.rewardXp : 0,
            lootTable: Array.isArray(d.lootTable) ? d.lootTable : [],
          }))
        : RPG_DUNGEONS;
    res.json({
      catalogVersion: snapshot?.catalogVersion ?? null,
      dungeons,
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        dungeonsEnabled: integration.capabilities.dungeons,
      },
    });
  });

  router.get('/bestiary', auth.optionalAuth, (_req, res) => {
    const integration = getIntegration();
    const snapshot = getLatestCatalogSnapshot(db);
    const bosses =
      snapshot?.bosses && snapshot.bosses.length > 0
        ? snapshot.bosses.map((b, idx) => ({
            id: typeof b.id === 'string' ? b.id : `boss-${idx}`,
            name: typeof b.name === 'string' ? b.name : 'Boss necunoscut',
            title: typeof b.title === 'string' ? b.title : 'Paznic',
            dungeonId: typeof b.dungeonId === 'string' ? b.dungeonId : '',
            health: typeof b.health === 'number' ? b.health : 0,
            difficulty: typeof b.difficulty === 'string' ? b.difficulty : 'Normal',
            abilities: Array.isArray(b.abilities) ? b.abilities : [],
            weaknesses: Array.isArray(b.weaknesses) ? b.weaknesses : [],
            drops: Array.isArray(b.drops) ? b.drops : [],
            discovered: typeof b.discovered === 'boolean' ? b.discovered : true,
          }))
        : BOSS_BESTIARY;
    res.json({
      catalogVersion: snapshot?.catalogVersion ?? null,
      bosses,
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
      },
    });
  });

  router.get('/achievements', auth.optionalAuth, (req: AuthenticatedRequest, res) => {
    const integration = getIntegration();
    const unlockedIds: string[] = [];
    if (req.authUser?.minecraftLinked) {
      unlockedIds.push('primul-pas-in-nord');
    }
    res.json({
      achievements: ACHIEVEMENT_CATALOG.map((ach) => ({
        ...ach,
        unlocked: unlockedIds.includes(ach.id),
      })),
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
      },
    });
  });

  // ── Economy (Galbeni) ────────────────────────────────────────────────────
  router.get('/economy/overview', auth.optionalAuth, (req: AuthenticatedRequest, res) => {
    const integration = getIntegration();
    const marketRows = db
      .prepare(
        `SELECT id, name, category, rarity, price, seller, is_player_listing
         FROM market_items
         ORDER BY is_player_listing ASC, price ASC`,
      )
      .all() as Array<{
      id: string;
      name: string;
      category: MarketCategory;
      rarity: MarketItemDto['rarity'];
      price: number;
      seller: string;
      is_player_listing: number;
    }>;

    const auctionRows = db
      .prepare("SELECT id, seller_name, item_name, rarity, current_bid, buyout_price, highest_bidder, ends_at, status FROM auctions WHERE status = 'active' ORDER BY ends_at ASC LIMIT 50")
      .all() as Array<{
      id: number;
      seller_name: string;
      item_name: string;
      rarity: string;
      current_bid: number;
      buyout_price: number | null;
      highest_bidder: string | null;
      ends_at: string;
      status: string;
    }>;

    const tradeRows = db
      .prepare('SELECT id, initiator_name, partner_name, summary_json, status, created_at FROM trades ORDER BY id DESC LIMIT 25')
      .all() as Array<{
      id: number;
      initiator_name: string;
      partner_name: string;
      summary_json: string;
      status: string;
      created_at: string;
    }>;

    let bankSummary: Record<string, unknown> | null = null;
    let vaultItems: VaultItemDto[] = [];
    let deliveries: Array<Record<string, unknown>> = [];

    if (req.authUser) {
      const txRows = db
        .prepare('SELECT id, type, amount, balance_after, note, created_at FROM bank_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 20')
        .all(req.authUser.id) as Array<{
        id: number;
        type: string;
        amount: number;
        balance_after: number;
        note: string | null;
        created_at: string;
      }>;

      bankSummary = {
        wallet: req.authUser.coins,
        bankCoins: req.authUser.bankCoins,
        reservedCoins: req.authUser.reservedCoins,
        transactions: txRows.map((t) => ({
          id: t.id,
          type: t.type,
          amount: t.amount,
          balanceAfter: t.balance_after,
          note: t.note,
          createdAt: t.created_at,
        })),
      };

      const vRows = db
        .prepare(
          'SELECT id, item_name, rarity, quantity, created_at FROM vault_items WHERE user_id = ? AND claimed = 0 ORDER BY id DESC',
        )
        .all(req.authUser.id) as Array<{
        id: number;
        item_name: string;
        rarity: string;
        quantity: number;
        created_at: string;
      }>;
      vaultItems = vRows.map((r) => ({
        id: r.id,
        itemName: r.item_name,
        rarity: r.rarity,
        quantity: r.quantity,
        createdAt: r.created_at,
      }));

      const dRows = db
        .prepare(
          'SELECT id, external_id, item_name, mc_item, quantity, status, created_at, updated_at FROM deliveries WHERE user_id = ? ORDER BY id DESC LIMIT 30',
        )
        .all(req.authUser.id) as Array<{
        id: number;
        external_id: string | null;
        item_name: string;
        mc_item: string;
        quantity: number;
        status: string;
        created_at: string;
        updated_at: string;
      }>;
      deliveries = dRows.map((d) => ({
        id: d.id,
        externalId: d.external_id,
        itemName: d.item_name,
        mcItem: d.mc_item,
        quantity: d.quantity,
        status: d.status,
        createdAt: d.created_at,
        updatedAt: d.updated_at,
      }));
    }

    const mappedMarket: MarketItemDto[] = marketRows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      rarity: row.rarity,
      price: row.price,
      seller: row.seller,
      isPlayerListing: row.is_player_listing === 1,
    }));

    res.json({
      currency: 'Galbeni',
      shops: mappedMarket.filter((m) => !m.isPlayerListing),
      marketplace: mappedMarket.filter((m) => m.isPlayerListing),
      auctions: auctionRows.map((a) => ({
        id: a.id,
        sellerName: a.seller_name,
        itemName: a.item_name,
        rarity: a.rarity,
        currentBid: a.current_bid,
        buyoutPrice: a.buyout_price,
        highestBidder: a.highest_bidder,
        endsAt: a.ends_at,
        status: a.status,
      })),
      bank: bankSummary,
      vault: vaultItems,
      deliveries,
      trades: tradeRows.map((t) => ({
        id: t.id,
        initiatorName: t.initiator_name,
        partnerName: t.partner_name,
        summary: JSON.parse(t.summary_json) as unknown,
        status: t.status,
        createdAt: t.created_at,
      })),
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        economyEnabled: integration.capabilities.economy,
        deliveriesEnabled: integration.capabilities.deliveries,
      },
    });
  });

  router.post(
    '/daily',
    auth.requireAuth,
    requireCapability(db, integrationSecretConfigured, 'economy'),
    (_req, res) => {
      res.status(202).json({
        ok: true,
        queued: true,
        message: 'Cererea pentru recompensa zilnică a fost trimisă către IceLegendsCore.',
      });
    },
  );

  router.get('/market', (_req, res) => {
    const integration = getIntegration();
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
      rarity: MarketItemDto['rarity'];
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

    res.json({
      currency: 'Galbeni',
      items,
      integrationStatus: integration.status,
      economyEnabled: integration.capabilities.economy,
    });
  });

  router.post(
    '/market/buy',
    auth.requireAuth,
    requireCapability(db, integrationSecretConfigured, 'economy'),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const data = parseBody(buySchema, req.body, res);
      if (!data) return;

      runWithIdempotency(db, req, res, authUser.id, 'POST:/api/market/buy', () => {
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
              .prepare(
                'UPDATE users SET coins = coins - ?, reserved_coins = reserved_coins + ? WHERE id = ? AND coins >= ?',
              )
              .run(spent, spent, authUser.id, spent);

            if (Number(deduct.changes) === 0) {
              throw new HttpError(400, 'Fonduri insuficiente (Galbeni) pentru această achiziție.');
            }

            const now = new Date().toISOString();
            db.prepare(
              `INSERT INTO deliveries (user_id, item_name, mc_item, quantity, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
            ).run(authUser.id, item.name, item.mc_item, data.quantity, now, now);

            logActivity(db, `${authUser.username} a comandat ${data.quantity}x ${item.name} (${spent} Galbeni).`);
          });
        } catch (err) {
          if (err instanceof HttpError) {
            return { status: err.status, body: { error: err.message } };
          }
          throw err;
        }

        const user = getUserById(db, authUser.id);
        return { status: 200, body: { ok: true, spent, currency: 'Galbeni', user } };
      });
    },
  );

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

  router.post(
    '/vault/claim',
    auth.requireAuth,
    requireCapability(db, integrationSecretConfigured, 'deliveries'),
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      let claimed = 0;
      const now = new Date().toISOString();

      withTransaction(db, () => {
        const pending = db
          .prepare('SELECT item_name, mc_item, quantity FROM vault_items WHERE user_id = ? AND claimed = 0')
          .all(authUser.id) as Array<{ item_name: string; mc_item: string; quantity: number }>;

        if (pending.length === 0) return;

        for (const row of pending) {
          claimed += row.quantity;
          db.prepare(
            `INSERT INTO deliveries (user_id, item_name, mc_item, quantity, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
          ).run(authUser.id, row.item_name, row.mc_item, row.quantity, now, now);
        }

        db.prepare('UPDATE vault_items SET claimed = 1 WHERE user_id = ? AND claimed = 0').run(
          authUser.id,
        );
        logActivity(db, `${authUser.username} a solicitat livrarea a ${claimed} obiect(e) din seif.`);
      });

      const user = getUserById(db, authUser.id);
      res.json({ ok: true, claimed, user });
    },
  );

  router.get('/deliveries', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT id, external_id, item_name, mc_item, quantity, status, created_at, updated_at
         FROM deliveries
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 50`,
      )
      .all(authUser.id) as Array<{
      id: number;
      external_id: string | null;
      item_name: string;
      mc_item: string;
      quantity: number;
      status: string;
      created_at: string;
      updated_at: string;
    }>;

    res.json({
      deliveries: rows.map((d) => ({
        id: d.id,
        externalId: d.external_id,
        itemName: d.item_name,
        mcItem: d.mc_item,
        quantity: d.quantity,
        status: d.status,
        createdAt: d.created_at,
        updatedAt: d.updated_at,
      })),
    });
  });

  router.get('/bank', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const txRows = db
      .prepare(
        'SELECT id, type, amount, balance_after, note, created_at FROM bank_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 50',
      )
      .all(authUser.id) as Array<{
      id: number;
      type: string;
      amount: number;
      balance_after: number;
      note: string | null;
      created_at: string;
    }>;

    res.json({
      currency: 'Galbeni',
      wallet: authUser.coins,
      bankCoins: authUser.bankCoins,
      reservedCoins: authUser.reservedCoins,
      transactions: txRows.map((t) => ({
        id: t.id,
        type: t.type,
        amount: t.amount,
        balanceAfter: t.balance_after,
        note: t.note,
        createdAt: t.created_at,
      })),
    });
  });

  router.get('/auctions', (_req, res) => {
    const integration = getIntegration();
    const rows = db
      .prepare(
        `SELECT id, seller_name, item_name, rarity, current_bid, buyout_price, highest_bidder, ends_at, status
         FROM auctions
         WHERE status = 'active'
         ORDER BY ends_at ASC
         LIMIT 50`,
      )
      .all() as Array<{
      id: number;
      seller_name: string;
      item_name: string;
      rarity: string;
      current_bid: number;
      buyout_price: number | null;
      highest_bidder: string | null;
      ends_at: string;
      status: string;
    }>;

    res.json({
      currency: 'Galbeni',
      auctions: rows.map((a) => ({
        id: a.id,
        sellerName: a.seller_name,
        itemName: a.item_name,
        rarity: a.rarity,
        currentBid: a.current_bid,
        buyoutPrice: a.buyout_price,
        highestBidder: a.highest_bidder,
        endsAt: a.ends_at,
        status: a.status,
      })),
      integrationStatus: integration.status,
    });
  });

  router.get('/trades', (_req, res) => {
    const rows = db
      .prepare('SELECT id, initiator_name, partner_name, summary_json, status, created_at FROM trades ORDER BY id DESC LIMIT 50')
      .all() as Array<{
      id: number;
      initiator_name: string;
      partner_name: string;
      summary_json: string;
      status: string;
      created_at: string;
    }>;

    res.json({
      trades: rows.map((t) => ({
        id: t.id,
        initiatorName: t.initiator_name,
        partnerName: t.partner_name,
        summary: JSON.parse(t.summary_json) as unknown,
        status: t.status,
        createdAt: t.created_at,
      })),
    });
  });

  router.get('/bounties', (_req, res) => {
    const rows = db
      .prepare('SELECT id, target, placer, amount FROM bounties ORDER BY amount DESC, id DESC')
      .all() as unknown as BountyDto[];

    res.json({ currency: 'Galbeni', bounties: rows });
  });

  router.post(
    '/bounties',
    auth.requireAuth,
    requireCapability(db, integrationSecretConfigured, 'economy'),
    (req: AuthenticatedRequest, res) => {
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

      try {
        const bounty = withTransaction(db, () => {
          const deduct = db
            .prepare('UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?')
            .run(data.amount, authUser.id, data.amount);

          if (Number(deduct.changes) === 0) {
            throw new HttpError(400, 'Fonduri insuficiente (Galbeni) pentru a plasa această recompensă.');
          }

          const result = db
            .prepare('INSERT INTO bounties (target, placer, amount, created_at) VALUES (?, ?, ?, ?)')
            .run(data.target, authUser.username, data.amount, new Date().toISOString());

          logActivity(
            db,
            `${authUser.username} a pus o recompensă de ${data.amount} Galbeni pe ${data.target}.`,
          );

          return {
            id: Number(result.lastInsertRowid),
            target: data.target,
            placer: authUser.username,
            amount: data.amount,
          };
        });

        const user = getUserById(db, authUser.id);
        res.status(201).json({ ok: true, bounty, user });
      } catch (err) {
        if (err instanceof HttpError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        throw err;
      }
    },
  );

  // ── Guilds (and /clans alias) ────────────────────────────────────────────
  const handleGetGuilds: RequestHandler = (req: AuthenticatedRequest, res) => {
    const integration = getIntegration();
    const guildRows = db
      .prepare('SELECT id, name, tag, leader, description, members, level, xp FROM clans ORDER BY level DESC, xp DESC, id ASC')
      .all() as Array<{
      id: number;
      name: string;
      tag: string;
      leader: string;
      description: string;
      members: number;
      level: number;
      xp: number;
    }>;

    const guilds: ClanDto[] = guildRows.map((row) => ({
      id: row.id,
      name: row.name,
      tag: row.tag,
      leader: row.leader,
      description: row.description ?? '',
      members: row.members,
      level: row.level,
      xp: row.xp ?? 0,
      bankEnabled: false,
    }));

    const territories = db
      .prepare('SELECT id, name, guild_id, guild_name, world, chunk_count, status FROM territories ORDER BY chunk_count DESC')
      .all() as Array<{
      id: string;
      name: string;
      guild_id: number | null;
      guild_name: string | null;
      world: string;
      chunk_count: number;
      status: string;
    }>;

    let myGuild: Record<string, unknown> | null = null;
    let invites: Array<Record<string, unknown>> = [];

    if (req.authUser) {
      if (req.authUser.clanId) {
        const g = guilds.find((item) => item.id === req.authUser?.clanId) ?? null;
        if (g) {
          const memberRows = db
            .prepare(
              `SELECT u.id, u.username, u.level, u.online, gm.role, gm.joined_at
               FROM guild_members gm
               JOIN users u ON u.id = gm.user_id
               WHERE gm.guild_id = ?
               ORDER BY gm.joined_at ASC`,
            )
            .all(g.id) as Array<{
            id: number;
            username: string;
            level: number;
            online: number;
            role: string;
            joined_at: string;
          }>;

          myGuild = {
            ...g,
            membersList: memberRows.map((m) => ({
              userId: m.id,
              username: m.username,
              level: m.level,
              online: m.online === 1,
              role: m.role,
              joinedAt: m.joined_at,
            })),
          };
        }
      }

      const inviteRows = db
        .prepare(
          `SELECT gi.id, gi.guild_id, c.name AS guild_name, c.tag AS guild_tag, gi.invited_by, gi.status, gi.created_at
           FROM guild_invites gi
           JOIN clans c ON c.id = gi.guild_id
           WHERE gi.invited_user_id = ? AND gi.status = 'pending'
           ORDER BY gi.id DESC`,
        )
        .all(req.authUser.id) as Array<{
        id: number;
        guild_id: number;
        guild_name: string;
        guild_tag: string;
        invited_by: string;
        status: string;
        created_at: string;
      }>;
      invites = inviteRows.map((i) => ({
        id: i.id,
        guildId: i.guild_id,
        guildName: i.guild_name,
        guildTag: i.guild_tag,
        invitedBy: i.invited_by,
        status: i.status,
        createdAt: i.created_at,
      }));
    }

    res.json({
      bankEnabled: false,
      roles: [
        { id: 'leader', label: 'Lider' },
        { id: 'officer', label: 'Ofițer' },
        { id: 'veteran', label: 'Veteran' },
        { id: 'member', label: 'Membru' },
      ],
      guilds,
      clans: guilds,
      myGuild,
      invites,
      objectives: QUEST_CATALOG.filter((q) => q.category === 'guild'),
      rankings: guilds.map((g, idx) => ({
        rank: idx + 1,
        id: g.id,
        name: g.name,
        tag: g.tag,
        level: g.level,
        xp: g.xp,
        members: g.members,
      })),
      territories: territories.map((t) => ({
        id: t.id,
        name: t.name,
        guildId: t.guild_id,
        guildName: t.guild_name,
        world: t.world,
        chunkCount: t.chunk_count,
        status: t.status,
      })),
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        guildsEnabled: integration.capabilities.guilds,
      },
    });
  };

  const handleCreateGuild: RequestHandler = (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(createGuildSchema, req.body, res);
    if (!data) return;

    const now = new Date().toISOString();
    let guild: ClanDto;
    try {
      guild = withTransaction(db, () => {
        const current = db
          .prepare('SELECT clan_id FROM users WHERE id = ?')
          .get(authUser.id) as { clan_id: number | null } | undefined;

        if (!current) {
          throw new HttpError(401, 'Contul nu mai există.');
        }
        if (current.clan_id !== null) {
          throw new HttpError(400, 'Ești deja membru într-o breaslă.');
        }

        const insertGuild = db
          .prepare(
            'INSERT INTO clans (name, tag, leader, description, members, level, xp, created_at) VALUES (?, ?, ?, ?, 1, 1, 0, ?)',
          )
          .run(data.name, data.tag, authUser.username, data.description, now);
        const guildId = Number(insertGuild.lastInsertRowid);

        db.prepare('UPDATE users SET clan_id = ? WHERE id = ? AND clan_id IS NULL').run(
          guildId,
          authUser.id,
        );
        db.prepare(
          "INSERT OR IGNORE INTO guild_members (guild_id, user_id, role, joined_at) VALUES (?, ?, 'leader', ?)",
        ).run(guildId, authUser.id, now);

        logActivity(db, `${authUser.username} a fondat breasla ${data.name} [${data.tag}].`);

        return {
          id: guildId,
          name: data.name,
          tag: data.tag,
          leader: authUser.username,
          description: data.description,
          members: 1,
          level: 1,
          xp: 0,
          bankEnabled: false,
        };
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'Există deja o breaslă cu acest nume sau tag.' });
        return;
      }
      throw err;
    }

    const user = getUserById(db, authUser.id);
    res.status(201).json({ ok: true, guild, clan: guild, user });
  };

  router.get('/guilds', auth.optionalAuth, handleGetGuilds);
  router.post('/guilds', auth.requireAuth, handleCreateGuild);
  router.get('/clans', auth.optionalAuth, handleGetGuilds);
  router.post('/clans', auth.requireAuth, handleCreateGuild);

  // ── Chat & Moderation Reports ────────────────────────────────────────────
  router.get('/chat', auth.optionalAuth, (req: AuthenticatedRequest, res) => {
    const channelParam = typeof req.query.channel === 'string' ? req.query.channel : 'global';
    const channel: ChatChannel =
      channelParam === 'guild' || channelParam === 'private' ? channelParam : 'global';

    type RawChatRow = {
      id: number;
      username: string;
      role: string;
      text: string;
      channel: ChatChannel;
      source: 'web' | 'minecraft';
      guild_id: number | null;
      recipient_user_id: number | null;
      created_at: string;
    };

    let rows: RawChatRow[] = [];

    if (channel === 'global') {
      rows = db
        .prepare(
          `SELECT id, username, role, text, channel, source, guild_id, recipient_user_id, created_at
           FROM (
             SELECT id, username, role, text, channel, source, guild_id, recipient_user_id, created_at
             FROM chat_messages
             WHERE channel = 'global'
             ORDER BY id DESC
             LIMIT 50
           )
           ORDER BY id ASC`,
        )
        .all() as unknown as RawChatRow[];
    } else if (channel === 'guild') {
      if (!req.authUser) {
        res.status(401).json({ error: 'Autentificare necesară pentru chat-ul breslei.' });
        return;
      }
      if (!req.authUser.clanId) {
        res.json({ channel, messages: [] });
        return;
      }
      rows = db
        .prepare(
          `SELECT id, username, role, text, channel, source, guild_id, recipient_user_id, created_at
           FROM (
             SELECT id, username, role, text, channel, source, guild_id, recipient_user_id, created_at
             FROM chat_messages
             WHERE channel = 'guild' AND guild_id = ?
             ORDER BY id DESC
             LIMIT 50
           )
           ORDER BY id ASC`,
        )
        .all(req.authUser.clanId) as unknown as RawChatRow[];
    } else {
      if (!req.authUser) {
        res.status(401).json({ error: 'Autentificare necesară pentru mesajele private.' });
        return;
      }
      rows = db
        .prepare(
          `SELECT id, username, role, text, channel, source, guild_id, recipient_user_id, created_at
           FROM (
             SELECT id, username, role, text, channel, source, guild_id, recipient_user_id, created_at
             FROM chat_messages
             WHERE channel = 'private' AND (recipient_user_id = ? OR username = ? COLLATE NOCASE)
             ORDER BY id DESC
             LIMIT 50
           )
           ORDER BY id ASC`,
        )
        .all(req.authUser.id, req.authUser.username) as unknown as RawChatRow[];
    }

    const messages: ChatMessageDto[] = rows.map((row) => ({
      id: row.id,
      username: row.username,
      role: row.role,
      text: row.text,
      channel: row.channel,
      source: row.source === 'minecraft' ? 'minecraft' : 'web',
      guildId: row.guild_id ?? null,
      recipientUserId: row.recipient_user_id ?? null,
      createdAt: row.created_at,
    }));

    res.json({ channel, messages });
  });

  router.post('/chat', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(chatSchema, req.body, res);
    if (!data) return;

    let guildId: number | null = null;
    let recipientUserId: number | null = null;

    if (data.channel === 'guild') {
      if (!authUser.clanId) {
        res.status(400).json({ error: 'Nu ești membru în nicio breaslă.' });
        return;
      }
      guildId = authUser.clanId;
    } else if (data.channel === 'private') {
      if (!data.recipientUsername) {
        res.status(400).json({ error: 'Destinatarul este obligatoriu pentru mesajele private.' });
        return;
      }
      const recipient = db
        .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE')
        .get(data.recipientUsername) as { id: number } | undefined;
      if (!recipient) {
        res.status(404).json({ error: 'Destinatarul specificat nu a fost găsit.' });
        return;
      }
      recipientUserId = recipient.id;
    }

    const createdAt = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO chat_messages (username, role, text, channel, source, guild_id, recipient_user_id, created_at)
         VALUES (?, ?, ?, ?, 'web', ?, ?, ?)`,
      )
      .run(
        authUser.username,
        authUser.role,
        data.text,
        data.channel,
        guildId,
        recipientUserId,
        createdAt,
      );

    const message: ChatMessageDto = {
      id: Number(result.lastInsertRowid),
      username: authUser.username,
      role: authUser.role,
      text: data.text,
      channel: data.channel,
      source: 'web',
      guildId,
      recipientUserId,
      createdAt,
    };

    if (data.channel === 'global') {
      broadcastWs({ type: 'chat', message });
    }
    res.status(201).json({ ok: true, message });
  });

  router.post('/reports', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const data = parseBody(reportSchema, req.body, res);
    if (!data) return;

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO reports (reporter_user_id, reporter_name, target_name, category, reason, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?)`,
      )
      .run(authUser.id, authUser.username, data.targetName, data.category, data.reason, now);

    res.status(201).json({
      ok: true,
      reportId: Number(result.lastInsertRowid),
      message: 'Raportarea a fost înregistrată și va fi analizată de echipa de moderare.',
    });
  });

  // ── PvP (No gambling / no betting) ───────────────────────────────────────
  router.get('/pvp', auth.optionalAuth, (req: AuthenticatedRequest, res) => {
    const integration = getIntegration();

    const leaderboardRows = db
      .prepare(
        `SELECT u.username, pr.rating, pr.wins, pr.losses, pr.streak, pr.mode
         FROM pvp_ratings pr
         JOIN users u ON u.id = pr.user_id
         ORDER BY pr.rating DESC, pr.wins DESC
         LIMIT 50`,
      )
      .all() as Array<{
      username: string;
      rating: number;
      wins: number;
      losses: number;
      streak: number;
      mode: string;
    }>;

    const matchRows = db
      .prepare('SELECT id, mode, ranked, winner_name, loser_name, rating_delta, created_at FROM pvp_matches ORDER BY id DESC LIMIT 25')
      .all() as Array<{
      id: number;
      mode: string;
      ranked: number;
      winner_name: string;
      loser_name: string;
      rating_delta: number;
      created_at: string;
    }>;

    let playerRating: Record<string, unknown> | null = null;
    if (req.authUser) {
      const pr = db
        .prepare('SELECT rating, wins, losses, streak, mode, updated_at FROM pvp_ratings WHERE user_id = ?')
        .get(req.authUser.id) as
        | { rating: number; wins: number; losses: number; streak: number; mode: string; updated_at: string }
        | undefined;
      playerRating = pr
        ? {
            rating: pr.rating,
            wins: pr.wins,
            losses: pr.losses,
            streak: pr.streak,
            mode: pr.mode,
            updatedAt: pr.updated_at,
          }
        : {
            rating: 1000,
            wins: 0,
            losses: 0,
            streak: 0,
            mode: '1v1',
            updatedAt: null,
          };
    }

    res.json({
      gamblingEnabled: false,
      bettingEnabled: false,
      modes: [
        { id: 'casual_1v1', label: 'Duel Casual 1v1', ranked: false },
        { id: 'ranked_1v1', label: 'Duel Clasat 1v1', ranked: true },
        { id: 'casual_2v2', label: 'Arenă Casual 2v2', ranked: false },
        { id: 'ranked_2v2', label: 'Arenă Clasată 2v2', ranked: true },
      ],
      playerRating,
      leaderboard: leaderboardRows.map((r, idx) => ({
        rank: idx + 1,
        username: r.username,
        rating: r.rating,
        wins: r.wins,
        losses: r.losses,
        streak: r.streak,
        mode: r.mode,
      })),
      matches: matchRows.map((m) => ({
        id: m.id,
        mode: m.mode,
        ranked: m.ranked === 1,
        winnerName: m.winner_name,
        loserName: m.loser_name,
        ratingDelta: m.rating_delta,
        createdAt: m.created_at,
      })),
      tournaments: [],
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        pvpEnabled: integration.capabilities.pvp,
      },
    });
  });

  // ── World, Private Graves, Seasons, Events, Cosmetics ────────────────────
  router.get('/world/territories', (_req, res) => {
    const integration = getIntegration();
    const rows = db
      .prepare('SELECT id, name, guild_id, guild_name, world, chunk_count, status, updated_at FROM territories ORDER BY chunk_count DESC')
      .all() as Array<{
      id: string;
      name: string;
      guild_id: number | null;
      guild_name: string | null;
      world: string;
      chunk_count: number;
      status: string;
      updated_at: string;
    }>;

    res.json({
      territories: rows.map((t) => ({
        id: t.id,
        name: t.name,
        guildId: t.guild_id,
        guildName: t.guild_name,
        world: t.world,
        chunkCount: t.chunk_count,
        status: t.status,
        updatedAt: t.updated_at,
      })),
      integrationStatus: integration.status,
    });
  });

  // STRICTLY scoped to req.authUser.id — NEVER return another player's grave coordinates!
  router.get('/world/graves', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Autentificare necesară.' });
      return;
    }

    const integration = getIntegration();
    const rows = db
      .prepare(
        `SELECT id, external_id, world, x, y, z, item_count, expires_at, recovered_at, created_at
         FROM player_graves
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 25`,
      )
      .all(authUser.id) as Array<{
      id: number;
      external_id: string | null;
      world: string;
      x: number;
      y: number;
      z: number;
      item_count: number;
      expires_at: string | null;
      recovered_at: string | null;
      created_at: string;
    }>;

    res.json({
      privateOnly: true,
      graves: rows.map((g) => ({
        id: g.id,
        externalId: g.external_id,
        world: g.world,
        x: g.x,
        y: g.y,
        z: g.z,
        itemCount: g.item_count,
        expiresAt: g.expires_at,
        recoveredAt: g.recovered_at,
        active: g.recovered_at === null,
        createdAt: g.created_at,
      })),
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
        gravesEnabled: integration.capabilities.graves,
      },
    });
  });

  router.get('/world/season', (_req, res) => {
    const integration = getIntegration();
    res.json({
      season: integration.season,
      active: integration.season !== null,
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
      },
    });
  });

  router.get('/world/events', (_req, res) => {
    const integration = getIntegration();
    const rows = db
      .prepare('SELECT id, name, type, description, status, starts_at, ends_at, updated_at FROM world_events ORDER BY updated_at DESC LIMIT 30')
      .all() as Array<{
      id: string;
      name: string;
      type: string;
      description: string;
      status: string;
      starts_at: string | null;
      ends_at: string | null;
      updated_at: string;
    }>;

    res.json({
      events: rows.map((e) => ({
        id: e.id,
        name: e.name,
        type: e.type,
        description: e.description,
        status: e.status,
        startsAt: e.starts_at,
        endsAt: e.ends_at,
        updatedAt: e.updated_at,
      })),
      templates: WORLD_EVENT_TEMPLATES,
      integration: {
        status: integration.status,
        statusLabel: integration.statusLabel,
      },
    });
  });

  router.get('/cosmetics', (_req, res) => {
    const integration = getIntegration();
    res.json({
      decorativeOnly: true,
      p2w: false,
      cosmetics: COSMETIC_CATALOG,
      integrationStatus: integration.status,
    });
  });

  // ── Admin & Moderation ───────────────────────────────────────────────────
  router.get('/admin/monitoring', auth.requireAuth, auth.requireRole('mod'), (_req, res) => {
    const integration = getIntegration();
    const userTotals = db
      .prepare(
        `SELECT
           COUNT(*) AS total_users,
           SUM(CASE WHEN minecraft_uuid IS NOT NULL THEN 1 ELSE 0 END) AS linked_users,
           COALESCE(SUM(coins), 0) AS total_wallet_coins,
           COALESCE(SUM(bank_coins), 0) AS total_bank_coins
         FROM users`,
      )
      .get() as {
      total_users: number;
      linked_users: number;
      total_wallet_coins: number;
      total_bank_coins: number;
    };

    const openReports = (
      db.prepare("SELECT COUNT(*) AS count FROM reports WHERE status = 'open'").get() as {
        count: number;
      }
    ).count;

    res.json({
      integration,
      rconConfigured: rcon.isConfigured(),
      rconConnected: rcon.isConnected(),
      rawConsoleAllowed: rcon.isRawAllowed(),
      metrics: {
        totalUsers: userTotals.total_users,
        linkedUsers: userTotals.linked_users ?? 0,
        totalWalletCoins: userTotals.total_wallet_coins,
        totalBankCoins: userTotals.total_bank_coins,
        openReports,
      },
    });
  });

  router.get('/admin/stats', auth.requireAuth, auth.requireRole('mod'), (_req, res) => {
    const integration = getIntegration();
    const totals = db
      .prepare('SELECT COUNT(*) AS total_users, COALESCE(SUM(coins), 0) AS total_coins FROM users')
      .get() as { total_users: number; total_coins: number };

    const playerRows = db
      .prepare(
        'SELECT id, username, role, coins, bank_coins, reserved_coins, level, online, minecraft_uuid, minecraft_name FROM users ORDER BY level DESC, username ASC LIMIT 100',
      )
      .all() as Array<{
      id: number;
      username: string;
      role: UserRole;
      coins: number;
      bank_coins: number;
      reserved_coins: number;
      level: number;
      online: number;
      minecraft_uuid: string | null;
      minecraft_name: string | null;
    }>;

    const players: AdminPlayerDto[] = playerRows.map((row) => ({
      id: row.id,
      username: row.username,
      role: row.role,
      coins: row.coins,
      bankCoins: row.bank_coins,
      reservedCoins: row.reserved_coins,
      level: row.level,
      online: row.online === 1,
      minecraftUuid: row.minecraft_uuid,
      minecraftName: row.minecraft_name,
      minecraftLinked: Boolean(row.minecraft_uuid),
    }));

    res.json({
      totalUsers: totals.total_users,
      totalCoins: totals.total_coins,
      tps: integration.tps,
      mspt: integration.mspt,
      online: integration.online,
      integrationStatus: integration.status,
      rconConnected: rcon.isConnected(),
      players,
    });
  });

  router.get('/admin/players', auth.requireAuth, auth.requireRole('mod'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, username, role, coins, bank_coins, reserved_coins, level, online, minecraft_uuid, minecraft_name
         FROM users
         ORDER BY id ASC
         LIMIT 200`,
      )
      .all() as Array<{
      id: number;
      username: string;
      role: UserRole;
      coins: number;
      bank_coins: number;
      reserved_coins: number;
      level: number;
      online: number;
      minecraft_uuid: string | null;
      minecraft_name: string | null;
    }>;

    const players: AdminPlayerDto[] = rows.map((row) => ({
      id: row.id,
      username: row.username,
      role: row.role,
      coins: row.coins,
      bankCoins: row.bank_coins,
      reservedCoins: row.reserved_coins,
      level: row.level,
      online: row.online === 1,
      minecraftUuid: row.minecraft_uuid,
      minecraftName: row.minecraft_name,
      minecraftLinked: Boolean(row.minecraft_uuid),
    }));

    res.json({ players });
  });

  router.get('/admin/reports', auth.requireAuth, auth.requireRole('mod'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, reporter_name, target_name, category, reason, status, resolution_note, resolved_by, resolved_at, created_at
         FROM reports
         ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, id DESC
         LIMIT 100`,
      )
      .all() as Array<{
      id: number;
      reporter_name: string;
      target_name: string;
      category: string;
      reason: string;
      status: string;
      resolution_note: string | null;
      resolved_by: string | null;
      resolved_at: string | null;
      created_at: string;
    }>;

    res.json({
      reports: rows.map((r) => ({
        id: r.id,
        reporterName: r.reporter_name,
        targetName: r.target_name,
        category: r.category,
        reason: r.reason,
        status: r.status,
        resolutionNote: r.resolution_note,
        resolvedBy: r.resolved_by,
        resolvedAt: r.resolved_at,
        createdAt: r.created_at,
      })),
    });
  });

  router.post(
    '/admin/reports/:id/resolve',
    auth.requireAuth,
    auth.requireRole('mod'),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const reportId = Number(req.params.id);
      if (!Number.isInteger(reportId) || reportId <= 0) {
        res.status(400).json({ error: 'ID-ul raportării este invalid.' });
        return;
      }

      const data = parseBody(resolveReportSchema, req.body, res);
      if (!data) return;

      const now = new Date().toISOString();
      const result = db
        .prepare(
          `UPDATE reports
           SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = ?
           WHERE id = ?`,
        )
        .run(data.status, data.resolutionNote, authUser.username, now, reportId);

      if (Number(result.changes) === 0) {
        res.status(404).json({ error: 'Raportarea nu a fost găsită.' });
        return;
      }

      writeAuditLog(db, {
        actorUserId: authUser.id,
        actorName: authUser.username,
        actorRole: authUser.role,
        action: 'report_resolve',
        targetType: 'report',
        targetId: String(reportId),
        details: { status: data.status, resolutionNote: data.resolutionNote },
      });

      res.json({ ok: true, reportId, status: data.status });
    },
  );

  router.get('/admin/audit-logs', auth.requireAuth, auth.requireRole('admin'), (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, actor_user_id, actor_name, actor_role, action, target_type, target_id, details_json, created_at
         FROM audit_logs
         ORDER BY id DESC
         LIMIT 100`,
      )
      .all() as Array<{
      id: number;
      actor_user_id: number | null;
      actor_name: string;
      actor_role: string;
      action: string;
      target_type: string;
      target_id: string | null;
      details_json: string | null;
      created_at: string;
    }>;

    res.json({
      logs: rows.map((row) => ({
        id: row.id,
        actorUserId: row.actor_user_id,
        actorName: row.actor_name,
        actorRole: row.actor_role,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        details: row.details_json ? (JSON.parse(row.details_json) as unknown) : null,
        createdAt: row.created_at,
      })),
    });
  });

  router.post(
    '/admin/broadcast',
    auth.requireAuth,
    auth.requireRole('admin'),
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const data = parseBody(broadcastSchema, req.body, res);
      if (!data) return;

      logActivity(db, `[Anunț ${authUser.username}] ${data.message}`);
      writeAuditLog(db, {
        actorUserId: authUser.id,
        actorName: authUser.username,
        actorRole: authUser.role,
        action: 'admin_broadcast',
        targetType: 'server',
        details: { message: data.message },
      });

      broadcastWs({ type: 'broadcast', message: data.message });
      const relayedToMc = await rcon.broadcast(data.message);

      res.json({ ok: true, relayedToMc });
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
      writeAuditLog(db, {
        actorUserId: authUser.id,
        actorName: authUser.username,
        actorRole: authUser.role,
        action: result.ok ? 'rcon_console_exec' : 'rcon_console_blocked',
        targetType: 'rcon',
        details: { command: data.command, ok: result.ok },
      });

      if (!result.ok) {
        res.status(result.statusCode ?? 400).json({ error: result.error });
        return;
      }

      logActivity(db, `${authUser.username} a executat o comandă în consola serverului.`);
      res.json({ ok: true, output: result.output });
    },
  );

  router.post(
    '/admin/role',
    auth.requireAuth,
    auth.requireRole('owner'),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const data = parseBody(roleChangeSchema, req.body, res);
      if (!data) return;

      const target = db
        .prepare('SELECT id, username, role FROM users WHERE username = ? COLLATE NOCASE')
        .get(data.username) as { id: number; username: string; role: UserRole } | undefined;

      if (!target) {
        res.status(404).json({ error: 'Utilizatorul specificat nu a fost găsit.' });
        return;
      }

      if (target.id === authUser.id && data.role !== 'owner') {
        res.status(400).json({ error: 'Nu îți poți retrograda propriul rol de owner.' });
        return;
      }

      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(data.role, target.id);
      writeAuditLog(db, {
        actorUserId: authUser.id,
        actorName: authUser.username,
        actorRole: authUser.role,
        action: 'role_change',
        targetType: 'user',
        targetId: String(target.id),
        details: { username: target.username, previousRole: target.role, newRole: data.role },
      });

      const updated = getUserById(db, target.id);
      res.json({ ok: true, user: updated });
    },
  );

  // ── Admin Content Editors (Drafts, Validation, Publish, Versions) ────────
  router.get(
    '/admin/content/:domain',
    auth.requireAuth,
    auth.requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const domain = String(req.params.domain ?? '');
      if (!isValidContentDomain(domain)) {
        res.status(400).json({ error: 'Domeniul de conținut specificat este invalid.' });
        return;
      }

      const { active: publishEnabled, state } = isCapabilityActive(
        db,
        integrationSecretConfigured,
        'contentPublish',
      );

      const drafts = db
        .prepare(
          `SELECT id, domain, name, status, payload_json, validation_errors_json, created_by, updated_by, created_at, updated_at
           FROM content_drafts
           WHERE domain = ?
           ORDER BY id DESC
           LIMIT 50`,
        )
        .all(domain) as Array<{
        id: number;
        domain: string;
        name: string;
        status: string;
        payload_json: string;
        validation_errors_json: string | null;
        created_by: string;
        updated_by: string;
        created_at: string;
        updated_at: string;
      }>;

      const latestVersion = db
        .prepare(
          'SELECT id, version_number, published_by, published_at FROM content_versions WHERE domain = ? ORDER BY version_number DESC LIMIT 1',
        )
        .get(domain) as
        | { id: number; version_number: number; published_by: string; published_at: string }
        | undefined;

      res.json({
        domain,
        publishEnabled,
        integrationStatus: state.status,
        latestVersion: latestVersion
          ? {
              id: latestVersion.id,
              versionNumber: latestVersion.version_number,
              publishedBy: latestVersion.published_by,
              publishedAt: latestVersion.published_at,
            }
          : null,
        drafts: drafts.map((d) => ({
          id: d.id,
          domain: d.domain,
          name: d.name,
          status: d.status,
          payload: JSON.parse(d.payload_json) as unknown,
          validationErrors: d.validation_errors_json
            ? (JSON.parse(d.validation_errors_json) as string[])
            : [],
          createdBy: d.created_by,
          updatedBy: d.updated_by,
          createdAt: d.created_at,
          updatedAt: d.updated_at,
        })),
      });
    },
  );

  router.post(
    '/admin/content/:domain/drafts',
    auth.requireAuth,
    auth.requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const domain = String(req.params.domain ?? '');
      if (!isValidContentDomain(domain)) {
        res.status(400).json({ error: 'Domeniul de conținut specificat este invalid.' });
        return;
      }

      const data = parseBody(createDraftSchema, req.body, res);
      if (!data) return;

      const now = new Date().toISOString();
      const result = db
        .prepare(
          `INSERT INTO content_drafts (domain, name, status, payload_json, created_by, updated_by, created_at, updated_at)
           VALUES (?, ?, 'draft', ?, ?, ?, ?, ?)`,
        )
        .run(
          domain,
          data.name,
          JSON.stringify(data.payload),
          authUser.username,
          authUser.username,
          now,
          now,
        );

      const draftId = Number(result.lastInsertRowid);
      writeAuditLog(db, {
        actorUserId: authUser.id,
        actorName: authUser.username,
        actorRole: authUser.role,
        action: 'content_draft_create',
        targetType: `content:${domain}`,
        targetId: String(draftId),
        details: { name: data.name },
      });

      res.status(201).json({
        ok: true,
        draft: {
          id: draftId,
          domain,
          name: data.name,
          status: 'draft',
          payload: data.payload,
          createdBy: authUser.username,
          createdAt: now,
        },
      });
    },
  );

  router.post(
    '/admin/content/:domain/drafts/:id/validate',
    auth.requireAuth,
    auth.requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const domain = String(req.params.domain ?? '');
      if (!isValidContentDomain(domain)) {
        res.status(400).json({ error: 'Domeniul de conținut specificat este invalid.' });
        return;
      }

      const draftId = Number(req.params.id);
      if (!Number.isInteger(draftId) || draftId <= 0) {
        res.status(400).json({ error: 'ID-ul ciornei este invalid.' });
        return;
      }

      const draft = db
        .prepare('SELECT id, payload_json FROM content_drafts WHERE id = ? AND domain = ?')
        .get(draftId, domain) as { id: number; payload_json: string } | undefined;

      if (!draft) {
        res.status(404).json({ error: 'Ciorna nu a fost găsită.' });
        return;
      }

      const payload = JSON.parse(draft.payload_json) as unknown;
      const parsed = contentPayloadBaseSchema.safeParse(payload);
      const errors = parsed.success ? [] : parsed.error.issues.map((i) => i.message);
      const newStatus = parsed.success ? 'validated' : 'invalid';
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE content_drafts
         SET status = ?, validation_errors_json = ?, updated_by = ?, updated_at = ?
         WHERE id = ?`,
      ).run(newStatus, JSON.stringify(errors), authUser.username, now, draftId);

      writeAuditLog(db, {
        actorUserId: authUser.id,
        actorName: authUser.username,
        actorRole: authUser.role,
        action: 'content_draft_validate',
        targetType: `content:${domain}`,
        targetId: String(draftId),
        details: { valid: parsed.success, errors },
      });

      res.json({
        ok: parsed.success,
        draftId,
        status: newStatus,
        errors,
      });
    },
  );

  router.post(
    '/admin/content/:domain/drafts/:id/publish',
    auth.requireAuth,
    auth.requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Autentificare necesară.' });
        return;
      }

      const domain = String(req.params.domain ?? '');
      if (!isValidContentDomain(domain)) {
        res.status(400).json({ error: 'Domeniul de conținut specificat este invalid.' });
        return;
      }

      const draftId = Number(req.params.id);
      if (!Number.isInteger(draftId) || draftId <= 0) {
        res.status(400).json({ error: 'ID-ul ciornei este invalid.' });
        return;
      }

      const draft = db
        .prepare('SELECT id, name, status, payload_json FROM content_drafts WHERE id = ? AND domain = ?')
        .get(draftId, domain) as
        | { id: number; name: string; status: string; payload_json: string }
        | undefined;

      if (!draft) {
        res.status(404).json({ error: 'Ciorna nu a fost găsită.' });
        return;
      }

      const { active: publishEnabled, state } = isCapabilityActive(
        db,
        integrationSecretConfigured,
        'contentPublish',
      );

      if (!publishEnabled) {
        writeAuditLog(db, {
          actorUserId: authUser.id,
          actorName: authUser.username,
          actorRole: authUser.role,
          action: 'content_publish_blocked',
          targetType: `content:${domain}`,
          targetId: String(draftId),
          details: { reason: 'contentPublish capability disabled', integrationStatus: state.status },
        });
        res.status(503).json({
          error: CAPABILITY_UNAVAILABLE_ERROR,
          capability: 'contentPublish',
          integrationStatus: state.status,
        });
        return;
      }

      if (draft.status !== 'validated') {
        res.status(400).json({
          error: 'Ciorna trebuie validată înainte de publicare.',
        });
        return;
      }

      const now = new Date().toISOString();
      const versionNumber = withTransaction(db, () => {
        const latest = db
          .prepare('SELECT COALESCE(MAX(version_number), 0) AS max_v FROM content_versions WHERE domain = ?')
          .get(domain) as { max_v: number };
        const nextVersion = latest.max_v + 1;

        db.prepare(
          `INSERT INTO content_versions (domain, draft_id, version_number, payload_json, published_by, published_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(domain, draft.id, nextVersion, draft.payload_json, authUser.username, now);

        db.prepare(
          "UPDATE content_drafts SET status = 'published', updated_by = ?, updated_at = ? WHERE id = ?",
        ).run(authUser.username, now, draft.id);

        writeAuditLog(db, {
          actorUserId: authUser.id,
          actorName: authUser.username,
          actorRole: authUser.role,
          action: 'content_publish',
          targetType: `content:${domain}`,
          targetId: String(draft.id),
          details: { versionNumber: nextVersion, name: draft.name },
        });

        return nextVersion;
      });

      res.status(201).json({
        ok: true,
        domain,
        draftId: draft.id,
        versionNumber,
        publishedAt: now,
      });
    },
  );

  router.get(
    '/admin/content/:domain/versions',
    auth.requireAuth,
    auth.requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const domain = String(req.params.domain ?? '');
      if (!isValidContentDomain(domain)) {
        res.status(400).json({ error: 'Domeniul de conținut specificat este invalid.' });
        return;
      }

      const rows = db
        .prepare(
          `SELECT id, domain, draft_id, version_number, payload_json, published_by, published_at
           FROM content_versions
           WHERE domain = ?
           ORDER BY version_number DESC
           LIMIT 50`,
        )
        .all(domain) as Array<{
        id: number;
        domain: string;
        draft_id: number | null;
        version_number: number;
        payload_json: string;
        published_by: string;
        published_at: string;
      }>;

      res.json({
        domain,
        versions: rows.map((v) => ({
          id: v.id,
          domain: v.domain,
          draftId: v.draft_id,
          versionNumber: v.version_number,
          payload: JSON.parse(v.payload_json) as unknown,
          publishedBy: v.published_by,
          publishedAt: v.published_at,
        })),
      });
    },
  );

  return router;
}
