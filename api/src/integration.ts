import { createHmac, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { RPG_CLASS_IDS } from './catalog.js';
import {
  getUserById,
  getUserByMinecraftUuid,
  isUniqueConstraintError,
  logActivity,
  withTransaction,
  type ChatMessageDto,
} from './db.js';

export type IntegrationStatus =
  | 'unconfigured'
  | 'disconnected'
  | 'syncing'
  | 'stale'
  | 'connected';

export const INTEGRATION_STATUS_LABELS: Record<IntegrationStatus, string> = {
  unconfigured: 'Server neconfigurat',
  disconnected: 'Conexiune indisponibilă',
  syncing: 'Se sincronizează',
  stale: 'Date neactualizate',
  connected: 'Conectat',
};

export interface IntegrationCapabilities {
  economy: boolean;
  rpg: boolean;
  professions: boolean;
  quests: boolean;
  dungeons: boolean;
  guilds: boolean;
  chatBridge: boolean;
  graves: boolean;
  pvp: boolean;
  deliveries: boolean;
  contentPublish: boolean;
  rcon: boolean;
  telemetry: boolean;
  syncing: boolean;
}

export type CapabilityKey = Exclude<keyof IntegrationCapabilities, 'syncing'>;

export interface IntegrationStateDto {
  status: IntegrationStatus;
  statusLabel: string;
  configured: boolean;
  lastHeartbeatAt: string | null;
  online: boolean | null;
  version: string | null;
  playersOnline: number | null;
  maxPlayers: number | null;
  tps: number | null;
  mspt: number | null;
  cpuUsage: number | null;
  ramUsedMb: number | null;
  ramMaxMb: number | null;
  diskUsagePct: number | null;
  temperatureC: number | null;
  loadedChunks: number | null;
  entityCount: number | null;
  uptimeSec: number | null;
  backupStatus: string | null;
  capabilities: IntegrationCapabilities;
  season: Record<string, unknown> | null;
}

export interface RawBodyRequest extends Request {
  rawBody?: string;
}

export interface IntegrationRouterDeps {
  db: DatabaseSync;
  secret: string | null;
  broadcastWs: (event: { type: 'chat'; message: ChatMessageDto } | { type: 'broadcast'; message: string }) => void;
}

export const CAPABILITY_UNAVAILABLE_ERROR =
  'Funcționalitate indisponibilă momentan — necesită integrarea IceLegendsCore.';

const STALE_THRESHOLD_MS = 120_000;

export function defaultCapabilities(): IntegrationCapabilities {
  return {
    economy: false,
    rpg: false,
    professions: false,
    quests: false,
    dungeons: false,
    guilds: false,
    chatBridge: false,
    graves: false,
    pvp: false,
    deliveries: false,
    contentPublish: false,
    rcon: false,
    telemetry: false,
    syncing: false,
  };
}

function parseCapabilities(raw: string | null): IntegrationCapabilities {
  const base = defaultCapabilities();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return base;
    for (const key of Object.keys(base) as Array<keyof IntegrationCapabilities>) {
      if (typeof parsed[key] === 'boolean') {
        base[key] = parsed[key] as boolean;
      }
    }
    return base;
  } catch {
    return base;
  }
}

function parseJsonObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

interface RawIntegrationRow {
  online: number | null;
  version: string | null;
  players_online: number | null;
  max_players: number | null;
  tps: number | null;
  mspt: number | null;
  cpu_usage: number | null;
  ram_used_mb: number | null;
  ram_max_mb: number | null;
  disk_usage_pct: number | null;
  temperature_c: number | null;
  loaded_chunks: number | null;
  entity_count: number | null;
  uptime_sec: number | null;
  backup_status: string | null;
  capabilities_json: string | null;
  season_json: string | null;
  last_heartbeat_at: string | null;
}

export function getIntegrationState(
  db: DatabaseSync,
  secretConfigured: boolean,
): IntegrationStateDto {
  const row = db
    .prepare(
      `SELECT online, version, players_online, max_players, tps, mspt, cpu_usage,
              ram_used_mb, ram_max_mb, disk_usage_pct, temperature_c, loaded_chunks,
              entity_count, uptime_sec, backup_status, capabilities_json, season_json,
              last_heartbeat_at
       FROM integration_state
       WHERE id = 1`,
    )
    .get() as unknown as RawIntegrationRow | undefined;

  if (!row || !row.last_heartbeat_at) {
    const status: IntegrationStatus = secretConfigured ? 'disconnected' : 'unconfigured';
    return {
      status,
      statusLabel: INTEGRATION_STATUS_LABELS[status],
      configured: secretConfigured,
      lastHeartbeatAt: null,
      online: null,
      version: null,
      playersOnline: null,
      maxPlayers: null,
      tps: null,
      mspt: null,
      cpuUsage: null,
      ramUsedMb: null,
      ramMaxMb: null,
      diskUsagePct: null,
      temperatureC: null,
      loadedChunks: null,
      entityCount: null,
      uptimeSec: null,
      backupStatus: null,
      capabilities: defaultCapabilities(),
      season: null,
    };
  }

  const capabilities = parseCapabilities(row.capabilities_json);
  const lastMs = Date.parse(row.last_heartbeat_at);
  const isStale = !Number.isFinite(lastMs) || Date.now() - lastMs > STALE_THRESHOLD_MS;

  let status: IntegrationStatus;
  if (isStale) {
    status = 'stale';
  } else if (row.online === 0) {
    status = 'disconnected';
  } else if (capabilities.syncing) {
    status = 'syncing';
  } else {
    status = 'connected';
  }

  return {
    status,
    statusLabel: INTEGRATION_STATUS_LABELS[status],
    configured: secretConfigured,
    lastHeartbeatAt: row.last_heartbeat_at,
    online: row.online === null ? null : row.online === 1,
    version: row.version ?? null,
    playersOnline: row.players_online ?? null,
    maxPlayers: row.max_players ?? null,
    tps: row.tps ?? null,
    mspt: row.mspt ?? null,
    cpuUsage: row.cpu_usage ?? null,
    ramUsedMb: row.ram_used_mb ?? null,
    ramMaxMb: row.ram_max_mb ?? null,
    diskUsagePct: row.disk_usage_pct ?? null,
    temperatureC: row.temperature_c ?? null,
    loadedChunks: row.loaded_chunks ?? null,
    entityCount: row.entity_count ?? null,
    uptimeSec: row.uptime_sec ?? null,
    backupStatus: row.backup_status ?? null,
    capabilities: status === 'connected' || status === 'syncing' ? capabilities : defaultCapabilities(),
    season: parseJsonObject(row.season_json),
  };
}

export function isCapabilityActive(
  db: DatabaseSync,
  secretConfigured: boolean,
  capability: CapabilityKey,
): { active: boolean; state: IntegrationStateDto } {
  const state = getIntegrationState(db, secretConfigured);
  const active = state.status === 'connected' && state.capabilities[capability] === true;
  return { active, state };
}

export function requireCapability(
  db: DatabaseSync,
  secretConfigured: boolean,
  capability: CapabilityKey,
): RequestHandler {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const { active, state } = isCapabilityActive(db, secretConfigured, capability);
    if (!active) {
      res.status(503).json({
        error: CAPABILITY_UNAVAILABLE_ERROR,
        capability,
        integrationStatus: state.status,
      });
      return;
    }
    next();
  };
}

export function runWithIdempotency(
  db: DatabaseSync,
  req: Request,
  res: Response,
  userId: number | null,
  route: string,
  handler: () => { status: number; body: Record<string, unknown> },
): void {
  const rawKey = req.headers['idempotency-key'];
  const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim().slice(0, 128) : '';

  if (idempotencyKey) {
    const scopedKey = `${userId ?? 'anon'}:${route}:${idempotencyKey}`;
    const existing = db
      .prepare('SELECT status_code, response_json FROM idempotency_keys WHERE key = ?')
      .get(scopedKey) as { status_code: number; response_json: string } | undefined;

    if (existing) {
      res.status(existing.status_code).json(JSON.parse(existing.response_json) as unknown);
      return;
    }

    const result = handler();
    db.prepare(
      `INSERT OR IGNORE INTO idempotency_keys (key, user_id, route, status_code, response_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(scopedKey, userId, route, result.status, JSON.stringify(result.body), new Date().toISOString());
    res.status(result.status).json(result.body);
    return;
  }

  const result = handler();
  res.status(result.status).json(result.body);
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function requireIntegrationAuth(secret: string | null): RequestHandler {
  return (req: RawBodyRequest, res: Response, next: NextFunction): void => {
    if (!secret) {
      res.status(503).json({
        error: 'Integrarea IceLegendsCore nu este configurată pe serverul API.',
      });
      return;
    }

    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const provided = authHeader.slice('Bearer '.length).trim();
      if (safeEqualString(provided, secret)) {
        next();
        return;
      }
    }

    const sigHeader = req.headers['x-icelegends-signature'];
    if (typeof sigHeader === 'string' && sigHeader.trim().length > 0) {
      const providedSig = sigHeader.trim().replace(/^sha256=/i, '').toLowerCase();
      const bodyStr = req.rawBody ?? JSON.stringify(req.body ?? {});
      const expectedSig = createHmac('sha256', secret).update(bodyStr).digest('hex').toLowerCase();
      if (safeEqualString(providedSig, expectedSig)) {
        next();
        return;
      }
    }

    res.status(401).json({ error: 'Autentificare IceLegendsCore invalidă.' });
  };
}

const heartbeatSchema = z.object({
  online: z.boolean(),
  version: z.string().trim().max(64).nullable().optional(),
  playersOnline: z.number().int().min(0).max(100_000).nullable().optional(),
  maxPlayers: z.number().int().min(0).max(100_000).nullable().optional(),
  tps: z.number().min(0).max(25).nullable().optional(),
  mspt: z.number().min(0).max(5000).nullable().optional(),
  cpuUsage: z.number().min(0).max(100).nullable().optional(),
  ramUsedMb: z.number().int().min(0).nullable().optional(),
  ramMaxMb: z.number().int().min(0).nullable().optional(),
  diskUsagePct: z.number().min(0).max(100).nullable().optional(),
  temperatureC: z.number().min(-50).max(150).nullable().optional(),
  loadedChunks: z.number().int().min(0).nullable().optional(),
  entityCount: z.number().int().min(0).nullable().optional(),
  uptimeSec: z.number().int().min(0).nullable().optional(),
  backupStatus: z.string().trim().max(64).nullable().optional(),
  capabilities: z.record(z.boolean()).optional(),
  season: z.record(z.unknown()).nullable().optional(),
});

const integrationEventSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  eventType: z.enum([
    'chat_bridge',
    'world_event',
    'grave_created',
    'grave_recovered',
    'boss_kill',
    'dungeon_clear',
    'delivery_update',
    'activity',
  ]),
  payload: z.record(z.unknown()).default({}),
});

const playerSyncSchema = z.object({
  minecraftUuid: z.string().trim().min(8).max(64),
  minecraftName: z.string().trim().min(3).max(32).optional(),
  level: z.number().int().min(1).max(1000).optional(),
  xp: z.number().int().min(0).optional(),
  coins: z.number().int().min(0).optional(),
  bankCoins: z.number().int().min(0).optional(),
  reservedCoins: z.number().int().min(0).optional(),
  playtimeHours: z.number().int().min(0).optional(),
  online: z.boolean().optional(),
  classId: z.enum(RPG_CLASS_IDS).nullable().optional(),
  rpgClass: z.enum(RPG_CLASS_IDS).nullable().optional(),
  skillPoints: z.number().int().min(0).optional(),
  skills: z.array(z.string().trim().min(1).max(64)).max(128).optional(),
  stats: z.record(z.unknown()).nullable().optional(),
  equipment: z.record(z.unknown()).nullable().optional(),
  professions: z.record(z.unknown()).nullable().optional(),
});

const linkConfirmSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8}$/, 'Codul de asociere trebuie să aibă exact 8 caractere alfanumerice.'),
  minecraftUuid: z.string().trim().min(8).max(64),
  minecraftName: z.string().trim().regex(/^[a-zA-Z0-9_]{3,16}$/, 'Numele Minecraft este invalid.'),
});

const catalogSyncSchema = z.object({
  catalogVersion: z.string().trim().min(1).max(64),
  items: z.array(z.record(z.unknown())).optional(),
  classes: z.array(z.record(z.unknown())).optional(),
  professions: z.array(z.record(z.unknown())).optional(),
  quests: z.array(z.record(z.unknown())).optional(),
  dungeons: z.array(z.record(z.unknown())).optional(),
  bosses: z.array(z.record(z.unknown())).optional(),
  shops: z.array(z.record(z.unknown())).optional(),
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

export interface CatalogSnapshotData {
  catalogVersion: string;
  syncedAt: string;
  items?: Array<Record<string, unknown>>;
  classes?: Array<Record<string, unknown>>;
  professions?: Array<Record<string, unknown>>;
  quests?: Array<Record<string, unknown>>;
  dungeons?: Array<Record<string, unknown>>;
  bosses?: Array<Record<string, unknown>>;
  shops?: Array<Record<string, unknown>>;
}

export function getLatestCatalogSnapshot(db: DatabaseSync): CatalogSnapshotData | null {
  const row = db
    .prepare(
      'SELECT catalog_version, payload_json, created_at FROM catalog_snapshots ORDER BY id DESC LIMIT 1',
    )
    .get() as { catalog_version: string; payload_json: string; created_at: string } | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
    return {
      catalogVersion: row.catalog_version,
      syncedAt: row.created_at,
      items: Array.isArray(parsed.items) ? (parsed.items as Array<Record<string, unknown>>) : undefined,
      classes: Array.isArray(parsed.classes) ? (parsed.classes as Array<Record<string, unknown>>) : undefined,
      professions: Array.isArray(parsed.professions)
        ? (parsed.professions as Array<Record<string, unknown>>)
        : undefined,
      quests: Array.isArray(parsed.quests) ? (parsed.quests as Array<Record<string, unknown>>) : undefined,
      dungeons: Array.isArray(parsed.dungeons) ? (parsed.dungeons as Array<Record<string, unknown>>) : undefined,
      bosses: Array.isArray(parsed.bosses) ? (parsed.bosses as Array<Record<string, unknown>>) : undefined,
      shops: Array.isArray(parsed.shops) ? (parsed.shops as Array<Record<string, unknown>>) : undefined,
    };
  } catch {
    return null;
  }
}

export function createIntegrationRouter({ db, secret, broadcastWs }: IntegrationRouterDeps): Router {
  const router = Router();
  router.use(requireIntegrationAuth(secret));

  router.post('/heartbeat', (req, res) => {
    const data = parseBody(heartbeatSchema, req.body, res);
    if (!data) return;

    const now = new Date().toISOString();
    const caps = { ...defaultCapabilities(), ...(data.capabilities ?? {}) };

    db.prepare(
      `INSERT INTO integration_state (
        id, online, version, players_online, max_players, tps, mspt, cpu_usage,
        ram_used_mb, ram_max_mb, disk_usage_pct, temperature_c, loaded_chunks,
        entity_count, uptime_sec, backup_status, capabilities_json, season_json,
        last_heartbeat_at, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        online = excluded.online,
        version = excluded.version,
        players_online = excluded.players_online,
        max_players = excluded.max_players,
        tps = excluded.tps,
        mspt = excluded.mspt,
        cpu_usage = excluded.cpu_usage,
        ram_used_mb = excluded.ram_used_mb,
        ram_max_mb = excluded.ram_max_mb,
        disk_usage_pct = excluded.disk_usage_pct,
        temperature_c = excluded.temperature_c,
        loaded_chunks = excluded.loaded_chunks,
        entity_count = excluded.entity_count,
        uptime_sec = excluded.uptime_sec,
        backup_status = excluded.backup_status,
        capabilities_json = excluded.capabilities_json,
        season_json = COALESCE(excluded.season_json, integration_state.season_json),
        last_heartbeat_at = excluded.last_heartbeat_at,
        updated_at = excluded.updated_at`,
    ).run(
      data.online ? 1 : 0,
      data.version ?? null,
      data.playersOnline ?? null,
      data.maxPlayers ?? null,
      data.tps ?? null,
      data.mspt ?? null,
      data.cpuUsage ?? null,
      data.ramUsedMb ?? null,
      data.ramMaxMb ?? null,
      data.diskUsagePct ?? null,
      data.temperatureC ?? null,
      data.loadedChunks ?? null,
      data.entityCount ?? null,
      data.uptimeSec ?? null,
      data.backupStatus ?? null,
      JSON.stringify(caps),
      data.season !== undefined ? (data.season ? JSON.stringify(data.season) : null) : null,
      now,
      now,
    );

    const state = getIntegrationState(db, Boolean(secret));
    res.json({
      ok: true,
      status: state.status,
      statusLabel: state.statusLabel,
      lastHeartbeatAt: state.lastHeartbeatAt,
    });
  });

  router.post('/events', (req, res) => {
    const data = parseBody(integrationEventSchema, req.body, res);
    if (!data) return;

    const now = new Date().toISOString();
    let deduplicated = false;
    let chatToBroadcast: ChatMessageDto | null = null;

    withTransaction(db, () => {
      const existing = db
        .prepare('SELECT event_id FROM integration_events WHERE event_id = ?')
        .get(data.eventId) as { event_id: string } | undefined;

      if (existing) {
        deduplicated = true;
        return;
      }

      db.prepare(
        'INSERT INTO integration_events (event_id, event_type, payload_json, created_at) VALUES (?, ?, ?, ?)',
      ).run(data.eventId, data.eventType, JSON.stringify(data.payload), now);

      const p = data.payload;

      switch (data.eventType) {
        case 'chat_bridge': {
          const username = typeof p.username === 'string' && p.username.trim() ? p.username.trim().slice(0, 32) : 'Minecraft';
          const role = typeof p.role === 'string' && p.role.trim() ? p.role.trim().slice(0, 16) : 'player';
          const text = typeof p.text === 'string' ? p.text.trim().slice(0, 300) : '';
          const channel = p.channel === 'guild' || p.channel === 'private' ? p.channel : 'global';
          const guildId = typeof p.guildId === 'number' ? p.guildId : null;
          if (text) {
            const insert = db
              .prepare(
                `INSERT INTO chat_messages (username, role, text, channel, source, guild_id, created_at)
                 VALUES (?, ?, ?, ?, 'minecraft', ?, ?)`,
              )
              .run(username, role, text, channel, guildId, now);
            chatToBroadcast = {
              id: Number(insert.lastInsertRowid),
              username,
              role,
              text,
              channel,
              source: 'minecraft',
              guildId,
              recipientUserId: null,
              createdAt: now,
            };
          }
          break;
        }

        case 'world_event': {
          const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : data.eventId;
          const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Eveniment Mondial';
          const type = typeof p.type === 'string' && p.type.trim() ? p.type.trim() : 'general';
          const description = typeof p.description === 'string' ? p.description.trim() : '';
          const status = typeof p.status === 'string' ? p.status.trim() : 'active';
          const startsAt = typeof p.startsAt === 'string' ? p.startsAt : now;
          const endsAt = typeof p.endsAt === 'string' ? p.endsAt : null;

          db.prepare(
            `INSERT INTO world_events (id, name, type, description, status, starts_at, ends_at, payload_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               type = excluded.type,
               description = excluded.description,
               status = excluded.status,
               starts_at = excluded.starts_at,
               ends_at = excluded.ends_at,
               payload_json = excluded.payload_json,
               updated_at = excluded.updated_at`,
          ).run(id, name, type, description, status, startsAt, endsAt, JSON.stringify(p), now);
          logActivity(db, `Eveniment mondial: ${name} (${status}).`);
          break;
        }

        case 'grave_created': {
          const uuid = typeof p.minecraftUuid === 'string' ? p.minecraftUuid : null;
          const targetUser = uuid ? getUserByMinecraftUuid(db, uuid) : null;
          const userId = targetUser?.id ?? (typeof p.userId === 'number' ? p.userId : null);
          if (userId) {
            const world = typeof p.world === 'string' ? p.world : 'world';
            const x = typeof p.x === 'number' ? Math.round(p.x) : 0;
            const y = typeof p.y === 'number' ? Math.round(p.y) : 64;
            const z = typeof p.z === 'number' ? Math.round(p.z) : 0;
            const itemCount = typeof p.itemCount === 'number' ? Math.max(0, Math.round(p.itemCount)) : 0;
            const expiresAt = typeof p.expiresAt === 'string' ? p.expiresAt : null;
            const externalId = typeof p.graveId === 'string' ? p.graveId : data.eventId;

            db.prepare(
              `INSERT INTO player_graves (user_id, external_id, world, x, y, z, item_count, expires_at, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).run(userId, externalId, world, x, y, z, itemCount, expiresAt, now);
          }
          break;
        }

        case 'grave_recovered': {
          const externalId = typeof p.graveId === 'string' ? p.graveId : null;
          if (externalId) {
            db.prepare('UPDATE player_graves SET recovered_at = ? WHERE external_id = ?').run(
              now,
              externalId,
            );
          }
          break;
        }

        case 'boss_kill': {
          const bossName = typeof p.bossName === 'string' ? p.bossName : 'Boss Necunoscut';
          const playerName = typeof p.playerName === 'string' ? p.playerName : 'Un jucător';
          const uuid = typeof p.minecraftUuid === 'string' ? p.minecraftUuid : null;
          const targetUser = uuid ? getUserByMinecraftUuid(db, uuid) : null;
          if (targetUser) {
            db.prepare(
              `INSERT INTO user_collections (user_id, collection_id, current)
               VALUES (?, 'combat-bosses', 1)
               ON CONFLICT(user_id, collection_id) DO UPDATE SET current = current + 1`,
            ).run(targetUser.id);
          }
          logActivity(db, `${playerName} a învins boșul ${bossName}.`);
          break;
        }

        case 'dungeon_clear': {
          const dungeonName = typeof p.dungeonName === 'string' ? p.dungeonName : 'Temniță';
          const playerName = typeof p.playerName === 'string' ? p.playerName : 'Un jucător';
          const uuid = typeof p.minecraftUuid === 'string' ? p.minecraftUuid : null;
          const targetUser = uuid ? getUserByMinecraftUuid(db, uuid) : null;
          if (targetUser) {
            db.prepare(
              `INSERT INTO user_collections (user_id, collection_id, current)
               VALUES (?, 'combat-dungeons', 1)
               ON CONFLICT(user_id, collection_id) DO UPDATE SET current = current + 1`,
            ).run(targetUser.id);
          }
          logActivity(db, `${playerName} a finalizat temnița ${dungeonName}.`);
          break;
        }

        case 'delivery_update': {
          const externalId = typeof p.deliveryId === 'string' ? p.deliveryId : null;
          const status = typeof p.status === 'string' ? p.status : 'delivered';
          if (externalId) {
            db.prepare('UPDATE deliveries SET status = ?, updated_at = ? WHERE external_id = ?').run(
              status,
              now,
              externalId,
            );
          }
          break;
        }

        case 'activity': {
          const text = typeof p.text === 'string' ? p.text.trim().slice(0, 300) : '';
          if (text) {
            logActivity(db, text);
          }
          break;
        }
      }
    });

    if (chatToBroadcast) {
      broadcastWs({ type: 'chat', message: chatToBroadcast });
    }

    res.json({ ok: true, deduplicated, eventId: data.eventId });
  });

  router.post('/players/sync', (req, res) => {
    const data = parseBody(playerSyncSchema, req.body, res);
    if (!data) return;

    const existing = getUserByMinecraftUuid(db, data.minecraftUuid);
    if (!existing) {
      res.status(404).json({ error: 'Nu există niciun cont web asociat cu acest UUID Minecraft.' });
      return;
    }

    const now = new Date().toISOString();
    const fields: string[] = ['last_sync_at = ?'];
    const values: Array<string | number | null> = [now];

    if (data.minecraftName !== undefined) {
      fields.push('minecraft_name = ?');
      values.push(data.minecraftName);
    }
    if (data.level !== undefined) {
      fields.push('level = ?');
      values.push(data.level);
    }
    if (data.xp !== undefined) {
      fields.push('xp = ?');
      values.push(data.xp);
    }
    if (data.coins !== undefined) {
      fields.push('coins = ?');
      values.push(data.coins);
    }
    if (data.bankCoins !== undefined) {
      fields.push('bank_coins = ?');
      values.push(data.bankCoins);
    }
    if (data.reservedCoins !== undefined) {
      fields.push('reserved_coins = ?');
      values.push(data.reservedCoins);
    }
    if (data.playtimeHours !== undefined) {
      fields.push('playtime_hours = ?');
      values.push(data.playtimeHours);
    }
    if (data.online !== undefined) {
      fields.push('online = ?');
      values.push(data.online ? 1 : 0);
    }
    const resolvedClass = data.classId !== undefined ? data.classId : data.rpgClass;
    if (resolvedClass !== undefined && resolvedClass !== null) {
      fields.push('rpg_class = ?');
      values.push(resolvedClass);
    }
    if (data.skillPoints !== undefined) {
      fields.push('skill_points = ?');
      values.push(data.skillPoints);
    }
    if (data.stats !== undefined) {
      fields.push('stats_json = ?');
      values.push(data.stats ? JSON.stringify(data.stats) : null);
    }
    if (data.equipment !== undefined) {
      fields.push('equipment_json = ?');
      values.push(data.equipment ? JSON.stringify(data.equipment) : null);
    }
    if (data.professions !== undefined) {
      fields.push('professions_json = ?');
      values.push(data.professions ? JSON.stringify(data.professions) : null);
    }

    values.push(existing.id);
    withTransaction(db, () => {
      db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);
      if (data.skills !== undefined) {
        db.prepare('DELETE FROM user_abilities WHERE user_id = ?').run(existing.id);
        const insertSkill = db.prepare(
          'INSERT OR REPLACE INTO user_abilities (user_id, ability_id, rank) VALUES (?, ?, 1)',
        );
        for (const skillId of data.skills) {
          insertSkill.run(existing.id, skillId);
        }
      }
    });

    const updated = getUserById(db, existing.id);
    res.json({ ok: true, user: updated });
  });

  router.post('/players/link-confirm', (req, res) => {
    const data = parseBody(linkConfirmSchema, req.body, res);
    if (!data) return;

    const now = new Date().toISOString();
    let linkedUserId: number | null = null;
    let errorStatus = 400;
    let errorMessage = '';

    try {
      withTransaction(db, () => {
        const codeRow = db
          .prepare('SELECT code, user_id, expires_at, used_at FROM minecraft_link_codes WHERE code = ?')
          .get(data.code) as
          | { code: string; user_id: number; expires_at: string; used_at: string | null }
          | undefined;

        if (!codeRow) {
          errorStatus = 404;
          errorMessage = 'Codul de asociere nu a fost găsit.';
          return;
        }
        if (codeRow.used_at !== null) {
          errorStatus = 409;
          errorMessage = 'Codul de asociere a fost deja utilizat.';
          return;
        }
        if (Date.parse(codeRow.expires_at) <= Date.now()) {
          errorStatus = 410;
          errorMessage = 'Codul de asociere a expirat.';
          return;
        }

        const existingUuidOwner = db
          .prepare('SELECT id FROM users WHERE minecraft_uuid = ? AND id != ?')
          .get(data.minecraftUuid, codeRow.user_id) as { id: number } | undefined;

        if (existingUuidOwner) {
          errorStatus = 409;
          errorMessage = 'Acest cont Minecraft este deja asociat cu un alt utilizator.';
          return;
        }

        db.prepare(
          'UPDATE users SET minecraft_uuid = ?, minecraft_name = ?, last_sync_at = ? WHERE id = ?',
        ).run(data.minecraftUuid, data.minecraftName, now, codeRow.user_id);

        db.prepare('UPDATE minecraft_link_codes SET used_at = ? WHERE code = ?').run(
          now,
          codeRow.code,
        );

        linkedUserId = codeRow.user_id;
        logActivity(db, `Contul Minecraft ${data.minecraftName} a fost asociat cu succes.`);
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        res.status(409).json({ error: 'Acest cont Minecraft este deja asociat cu un alt utilizator.' });
        return;
      }
      throw err;
    }

    if (!linkedUserId) {
      res.status(errorStatus).json({ error: errorMessage || 'Asocierea nu a putut fi finalizată.' });
      return;
    }

    const user = getUserById(db, linkedUserId);
    res.json({ ok: true, user });
  });

  router.post('/catalog/sync', (req, res) => {
    const data = parseBody(catalogSyncSchema, req.body, res);
    if (!data) return;

    const now = new Date().toISOString();
    const result = db
      .prepare('INSERT INTO catalog_snapshots (catalog_version, payload_json, created_at) VALUES (?, ?, ?)')
      .run(data.catalogVersion, JSON.stringify(data), now);

    res.status(201).json({
      ok: true,
      snapshotId: Number(result.lastInsertRowid),
      catalogVersion: data.catalogVersion,
      syncedAt: now,
    });
  });

  return router;
}
