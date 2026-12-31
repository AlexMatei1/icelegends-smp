import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { WebSocket } from 'ws';
import { createApp, type AppInstance } from '../src/app.js';

async function startTestApp(options: Parameters<typeof createApp>[0] = {}): Promise<{
  instance: AppInstance;
  baseUrl: string;
  wsUrl: string;
}> {
  const instance = createApp({
    dbPath: ':memory:',
    jwtSecret: 'test-secret-key-icelegends-v5-at-least-32-chars',
    ...options,
  });
  await new Promise<void>((resolve) => {
    instance.server.listen(0, '127.0.0.1', () => resolve());
  });
  const { port } = instance.server.address() as AddressInfo;
  return {
    instance,
    baseUrl: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}/ws`,
  };
}

async function reqJson<T>(
  baseUrl: string,
  path: string,
  init: {
    method?: string;
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
  } = {},
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  if (init.token) {
    headers.Authorization = `Bearer ${init.token}`;
  }
  if (init.body !== undefined || init.rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.rawBody ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

function waitForWsEvent(ws: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS event timeout')), 3000);
    ws.once('message', (raw) => {
      clearTimeout(timer);
      resolve(JSON.parse(raw.toString()) as Record<string, unknown>);
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('1. Zero mock data on fresh unconfigured DB', () => {
  let instance: AppInstance;
  let baseUrl = '';

  before(async () => {
    const started = await startTestApp({
      integrationSecret: null,
      rateLimit: { enabled: false },
    });
    instance = started.instance;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await instance.close();
  });

  it('reports unconfigured integration with null telemetry and zero seeded mock records', async () => {
    const health = await reqJson<{ ok: boolean; integrationStatus: string }>(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.data, { ok: true, integrationStatus: 'unconfigured' });

    const server = await reqJson<{
      name: string;
      ip: string;
      online: boolean | null;
      version: string | null;
      playersOnline: number | null;
      maxPlayers: number | null;
      tps: number | null;
      integration: { status: string; statusLabel: string };
      recentActivity: unknown[];
      leaderboard: unknown[];
    }>(baseUrl, '/api/server');
    assert.equal(server.status, 200);
    assert.equal(server.data.name, 'IceLegends SMP');
    assert.equal(server.data.ip, 'mc.ice4legends.com');
    assert.equal(server.data.online, null);
    assert.equal(server.data.version, null);
    assert.equal(server.data.playersOnline, null);
    assert.equal(server.data.maxPlayers, null);
    assert.equal(server.data.tps, null);
    assert.equal(server.data.integration.status, 'unconfigured');
    assert.equal(server.data.integration.statusLabel, 'Server neconfigurat');
    assert.equal(server.data.recentActivity.length, 0);
    assert.equal(server.data.leaderboard.length, 0);

    // No hardcoded Admin account
    const fakeAdminLogin = await reqJson<{ error: string }>(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'Admin', password: 'IceLegends2026!' },
    });
    assert.equal(fakeAdminLogin.status, 401);

    // No seeded clans, chat, bounties, market items
    const guilds = await reqJson<{ guilds: unknown[]; bankEnabled: boolean }>(baseUrl, '/api/guilds');
    assert.equal(guilds.data.guilds.length, 0);
    assert.equal(guilds.data.bankEnabled, false);

    const chat = await reqJson<{ messages: unknown[] }>(baseUrl, '/api/chat');
    assert.equal(chat.data.messages.length, 0);

    const bounties = await reqJson<{ bounties: unknown[] }>(baseUrl, '/api/bounties');
    assert.equal(bounties.data.bounties.length, 0);

    const market = await reqJson<{ items: unknown[]; currency: string }>(baseUrl, '/api/market');
    assert.equal(market.data.items.length, 0);
    assert.equal(market.data.currency, 'Galbeni');

    // Catalog endpoints return Romanian reference data
    const bootstrap = await reqJson<{
      rarities: Array<{ id: string; label: string }>;
      featureFlags: { currency: string; guildBankEnabled: boolean; pvpGamblingEnabled: boolean };
    }>(baseUrl, '/api/bootstrap');
    assert.equal(bootstrap.status, 200);
    assert.equal(bootstrap.data.rarities.length, 7);
    assert.equal(bootstrap.data.featureFlags.currency, 'Galbeni');
    assert.equal(bootstrap.data.featureFlags.guildBankEnabled, false);
    assert.equal(bootstrap.data.featureFlags.pvpGamblingEnabled, false);

    const profs = await reqJson<{ maxActive: number; professions: unknown[] }>(
      baseUrl,
      '/api/professions',
    );
    assert.equal(profs.status, 200);
    assert.equal(profs.data.maxActive, 2);
    assert.equal(profs.data.professions.length, 6);

    const cosmetics = await reqJson<{ decorativeOnly: boolean; p2w: boolean }>(
      baseUrl,
      '/api/cosmetics',
    );
    assert.equal(cosmetics.status, 200);
    assert.equal(cosmetics.data.decorativeOnly, true);
    assert.equal(cosmetics.data.p2w, false);
  });
});

describe('2. Rate limiting on auth endpoints', () => {
  let instance: AppInstance;
  let baseUrl = '';

  before(async () => {
    const started = await startTestApp({
      integrationSecret: null,
      rateLimit: { enabled: true, windowMs: 60_000, maxRequests: 3 },
    });
    instance = started.instance;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await instance.close();
  });

  it('blocks excessive login attempts with HTTP 429 in Romanian', async () => {
    for (let i = 0; i < 3; i++) {
      const attempt = await reqJson<{ error: string }>(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'NoUser', password: 'wrongpassword' },
      });
      assert.equal(attempt.status, 401);
    }

    const limited = await reqJson<{ error: string; retryAfterSec: number }>(
      baseUrl,
      '/api/auth/login',
      {
        method: 'POST',
        body: { username: 'NoUser', password: 'wrongpassword' },
      },
    );
    assert.equal(limited.status, 429);
    assert.ok(limited.data.error.includes('Prea multe cereri'));
    assert.ok(limited.data.retryAfterSec >= 1);
  });
});

describe('3. Full platform flow: Auth, RBAC, Integration, Graves, Mutations, Content, Chat/WS', () => {
  const INTEGRATION_SECRET = 'core-super-secret-token-icelegends-2026';
  let instance: AppInstance;
  let baseUrl = '';
  let wsUrl = '';

  let ownerToken = '';
  let adminToken = '';
  let modToken = '';
  let playerAToken = '';
  let playerBToken = '';

  before(async () => {
    const started = await startTestApp({
      integrationSecret: INTEGRATION_SECRET,
      bootstrapOwner: {
        username: 'IceFounder',
        password: 'UltraSecureOwnerPassword2026!',
      },
      rateLimit: { enabled: false },
    });
    instance = started.instance;
    baseUrl = started.baseUrl;
    wsUrl = started.wsUrl;
  });

  after(async () => {
    await instance.close();
  });

  it('bootstraps owner securely, registers zero-balance users, and supports logout & logout-all', async () => {
    const ownerLogin = await reqJson<{
      token: string;
      user: { username: string; role: string; coins: number; bankCoins: number; skillPoints: number };
    }>(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'IceFounder', password: 'UltraSecureOwnerPassword2026!' },
    });
    assert.equal(ownerLogin.status, 200);
    assert.equal(ownerLogin.data.user.role, 'owner');
    assert.equal(ownerLogin.data.user.coins, 0);
    assert.equal(ownerLogin.data.user.bankCoins, 0);
    assert.equal(ownerLogin.data.user.skillPoints, 0);
    ownerToken = ownerLogin.data.token;

    // Register PlayerA — must start with 0 coins, 0 bankCoins, 0 reservedCoins, offline, 0 skillPoints
    const regA = await reqJson<{
      token: string;
      user: {
        username: string;
        role: string;
        coins: number;
        bankCoins: number;
        reservedCoins: number;
        online: boolean;
        skillPoints: number;
      };
    }>(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { username: 'PlayerAlpha', password: 'Password123!' },
    });
    assert.equal(regA.status, 201);
    assert.equal(regA.data.user.coins, 0);
    assert.equal(regA.data.user.bankCoins, 0);
    assert.equal(regA.data.user.reservedCoins, 0);
    assert.equal(regA.data.user.online, false);
    assert.equal(regA.data.user.skillPoints, 0);
    playerAToken = regA.data.token;

    // Register PlayerB
    const regB = await reqJson<{ token: string }>(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { username: 'PlayerBeta', password: 'Password123!' },
    });
    assert.equal(regB.status, 201);
    playerBToken = regB.data.token;

    // Test single-token revocation via /api/auth/logout
    const secondLogin = await reqJson<{ token: string }>(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'PlayerAlpha', password: 'Password123!' },
    });
    assert.equal(secondLogin.status, 200);
    const disposableToken = secondLogin.data.token;

    const logoutRes = await reqJson<{ ok: boolean }>(baseUrl, '/api/auth/logout', {
      method: 'POST',
      token: disposableToken,
    });
    assert.equal(logoutRes.status, 200);

    const revokedMe = await reqJson<{ error: string }>(baseUrl, '/api/me', {
      token: disposableToken,
    });
    assert.equal(revokedMe.status, 401);

    // Original token still works until logout-all
    const stillValid = await reqJson<{ user: { username: string } }>(baseUrl, '/api/me', {
      token: playerAToken,
    });
    assert.equal(stillValid.status, 200);

    // Test /api/auth/logout-all invalidates ALL tokens for that user
    const tempLogin1 = await reqJson<{ token: string }>(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'PlayerAlpha', password: 'Password123!' },
    });
    const logoutAll = await reqJson<{ ok: boolean }>(baseUrl, '/api/auth/logout-all', {
      method: 'POST',
      token: tempLogin1.data.token,
    });
    assert.equal(logoutAll.status, 200);

    assert.equal((await reqJson(baseUrl, '/api/me', { token: playerAToken })).status, 401);
    assert.equal((await reqJson(baseUrl, '/api/me', { token: tempLogin1.data.token })).status, 401);

    // Re-login PlayerAlpha for subsequent tests
    const reloginA = await reqJson<{ token: string }>(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'PlayerAlpha', password: 'Password123!' },
    });
    assert.equal(reloginA.status, 200);
    playerAToken = reloginA.data.token;
  });

  it('enforces RBAC across player, mod, admin, and owner roles', async () => {
    const regMod = await reqJson<{ token: string }>(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { username: 'ModNordic', password: 'Password123!' },
    });
    assert.equal(regMod.status, 201);
    modToken = regMod.data.token;

    const regAdmin = await reqJson<{ token: string }>(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { username: 'AdminGlacial', password: 'Password123!' },
    });
    assert.equal(regAdmin.status, 201);
    adminToken = regAdmin.data.token;

    // Player cannot access mod/admin/owner routes
    assert.equal((await reqJson(baseUrl, '/api/admin/monitoring', { token: playerAToken })).status, 403);
    assert.equal((await reqJson(baseUrl, '/api/admin/audit-logs', { token: playerAToken })).status, 403);
    assert.equal(
      (
        await reqJson(baseUrl, '/api/admin/role', {
          method: 'POST',
          token: playerAToken,
          body: { username: 'ModNordic', role: 'mod' },
        })
      ).status,
      403,
    );

    // Owner promotes ModNordic -> mod and AdminGlacial -> admin
    const promoteMod = await reqJson<{ ok: boolean; user: { role: string } }>(
      baseUrl,
      '/api/admin/role',
      {
        method: 'POST',
        token: ownerToken,
        body: { username: 'ModNordic', role: 'mod' },
      },
    );
    assert.equal(promoteMod.status, 200);
    assert.equal(promoteMod.data.user.role, 'mod');

    const promoteAdmin = await reqJson<{ ok: boolean; user: { role: string } }>(
      baseUrl,
      '/api/admin/role',
      {
        method: 'POST',
        token: ownerToken,
        body: { username: 'AdminGlacial', role: 'admin' },
      },
    );
    assert.equal(promoteAdmin.status, 200);
    assert.equal(promoteAdmin.data.user.role, 'admin');

    // Mod can access monitoring/players/reports, but NOT audit-logs or role change
    assert.equal((await reqJson(baseUrl, '/api/admin/monitoring', { token: modToken })).status, 200);
    assert.equal((await reqJson(baseUrl, '/api/admin/players', { token: modToken })).status, 200);
    assert.equal((await reqJson(baseUrl, '/api/admin/audit-logs', { token: modToken })).status, 403);
    assert.equal(
      (
        await reqJson(baseUrl, '/api/admin/role', {
          method: 'POST',
          token: modToken,
          body: { username: 'PlayerAlpha', role: 'mod' },
        })
      ).status,
      403,
    );

    // Admin can access audit logs & content drafts, but NOT owner-only role change
    const auditLogs = await reqJson<{ logs: Array<{ action: string }> }>(
      baseUrl,
      '/api/admin/audit-logs',
      { token: adminToken },
    );
    assert.equal(auditLogs.status, 200);
    assert.ok(auditLogs.data.logs.some((l) => l.action === 'role_change'));

    assert.equal(
      (
        await reqJson(baseUrl, '/api/admin/role', {
          method: 'POST',
          token: adminToken,
          body: { username: 'PlayerAlpha', role: 'mod' },
        })
      ).status,
      403,
    );

    // Raw console disabled by default (503)
    const consoleRes = await reqJson<{ error: string }>(baseUrl, '/api/admin/console', {
      method: 'POST',
      token: adminToken,
      body: { command: 'tps' },
    });
    assert.equal(consoleRes.status, 503);
  });

  it('blocks game-changing web mutations until IceLegendsCore capabilities are active', async () => {
    const daily = await reqJson<{ error: string }>(baseUrl, '/api/daily', {
      method: 'POST',
      token: playerAToken,
    });
    assert.equal(daily.status, 503);
    assert.ok(daily.data.error.includes('IceLegendsCore'));

    const buy = await reqJson<{ error: string }>(baseUrl, '/api/market/buy', {
      method: 'POST',
      token: playerAToken,
      body: { itemId: 'any-item', quantity: 1 },
    });
    assert.equal(buy.status, 503);

    const claim = await reqJson<{ error: string }>(baseUrl, '/api/vault/claim', {
      method: 'POST',
      token: playerAToken,
    });
    assert.equal(claim.status, 503);

    const classSwitch = await reqJson<{ error: string }>(baseUrl, '/api/rpg/class', {
      method: 'POST',
      token: playerAToken,
      body: { classId: 'mage' },
    });
    assert.equal(classSwitch.status, 503);

    const upgrade = await reqJson<{ error: string }>(baseUrl, '/api/rpg/abilities/upgrade', {
      method: 'POST',
      token: playerAToken,
      body: { abilityId: 'ice-lance' },
    });
    assert.equal(upgrade.status, 503);

    const dungeon = await reqJson<{ error: string }>(baseUrl, '/api/rpg/dungeons/enter', {
      method: 'POST',
      token: playerAToken,
      body: { dungeonId: 'frost-cavern' },
    });
    assert.equal(dungeon.status, 503);
  });

  it('ingests IceLegendsCore heartbeat, link-confirm, authoritative player sync, event deduplication, and catalog sync', async () => {
    // Reject unauthorized integration calls
    const badAuth = await reqJson<{ error: string }>(baseUrl, '/api/integration/v1/heartbeat', {
      method: 'POST',
      token: 'wrong-secret',
      body: { online: true },
    });
    assert.equal(badAuth.status, 401);

    // Send valid heartbeat with HMAC-SHA256 signature
    const hbPayload = JSON.stringify({
      online: true,
      version: 'Paper 1.21.4-IceLegendsCore',
      playersOnline: 18,
      maxPlayers: 120,
      tps: 19.95,
      mspt: 14.2,
      cpuUsage: 32.5,
      ramUsedMb: 4096,
      ramMaxMb: 8192,
      capabilities: {
        economy: true,
        rpg: true,
        dungeons: true,
        graves: true,
        chatBridge: true,
        contentPublish: false,
      },
      season: { id: 'sezon-1', name: 'Sezonul 1: Zorii Ghețarului' },
    });
    const sig = createHmac('sha256', INTEGRATION_SECRET).update(hbPayload).digest('hex');

    const hbRes = await reqJson<{ ok: boolean; status: string; statusLabel: string }>(
      baseUrl,
      '/api/integration/v1/heartbeat',
      {
        method: 'POST',
        rawBody: hbPayload,
        headers: { 'X-IceLegends-Signature': `sha256=${sig}` },
      },
    );
    assert.equal(hbRes.status, 200);
    assert.equal(hbRes.data.status, 'connected');
    assert.equal(hbRes.data.statusLabel, 'Conectat');

    // Verify /api/server now returns real telemetry
    const server = await reqJson<{
      online: boolean;
      version: string;
      playersOnline: number;
      maxPlayers: number;
      tps: number;
      season: { name: string };
    }>(baseUrl, '/api/server');
    assert.equal(server.data.online, true);
    assert.equal(server.data.version, 'Paper 1.21.4-IceLegendsCore');
    assert.equal(server.data.playersOnline, 18);
    assert.equal(server.data.maxPlayers, 120);
    assert.equal(server.data.tps, 19.95);
    assert.equal(server.data.season.name, 'Sezonul 1: Zorii Ghețarului');

    // Minecraft UUID link flow for PlayerAlpha
    const startLink = await reqJson<{ code: string; command: string }>(
      baseUrl,
      '/api/account/minecraft-link/start',
      { method: 'POST', token: playerAToken },
    );
    assert.equal(startLink.status, 201);
    assert.equal(startLink.data.code.length, 8);

    const confirmLink = await reqJson<{
      ok: boolean;
      user: { minecraftUuid: string; minecraftName: string; minecraftLinked: boolean };
    }>(baseUrl, '/api/integration/v1/players/link-confirm', {
      method: 'POST',
      token: INTEGRATION_SECRET,
      body: {
        code: startLink.data.code,
        minecraftUuid: '11111111-2222-3333-4444-555555555555',
        minecraftName: 'AlphaMC',
      },
    });
    assert.equal(confirmLink.status, 200);
    assert.equal(confirmLink.data.user.minecraftLinked, true);
    assert.equal(confirmLink.data.user.minecraftName, 'AlphaMC');

    // Code cannot be reused
    const reuseLink = await reqJson<{ error: string }>(
      baseUrl,
      '/api/integration/v1/players/link-confirm',
      {
        method: 'POST',
        token: INTEGRATION_SECRET,
        body: {
          code: startLink.data.code,
          minecraftUuid: '99999999-2222-3333-4444-555555555555',
          minecraftName: 'OtherMC',
        },
      },
    );
    assert.equal(reuseLink.status, 409);

    // Authoritative player sync updates wallet, bank, class, skillPoints, equipment, professions
    const syncRes = await reqJson<{
      ok: boolean;
      user: {
        coins: number;
        bankCoins: number;
        level: number;
        rpgClass: string;
        skillPoints: number;
        equipment: Record<string, unknown>;
      };
    }>(baseUrl, '/api/integration/v1/players/sync', {
      method: 'POST',
      token: INTEGRATION_SECRET,
      body: {
        minecraftUuid: '11111111-2222-3333-4444-555555555555',
        level: 12,
        xp: 5600,
        coins: 4200,
        bankCoins: 15000,
        reservedCoins: 200,
        playtimeHours: 48,
        online: true,
        rpgClass: 'mage',
        skillPoints: 4,
        equipment: { weapon: 'Sceptrul Ghețarului', armor: 'Robă Boreală' },
        professions: { active: [{ id: 'alchimist', level: 8 }], archived: [] },
      },
    });
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.data.user.coins, 4200);
    assert.equal(syncRes.data.user.bankCoins, 15000);
    assert.equal(syncRes.data.user.rpgClass, 'mage');
    assert.equal(syncRes.data.user.skillPoints, 4);
    assert.equal(syncRes.data.user.equipment.weapon, 'Sceptrul Ghețarului');

    // Now that rpg capability is active, ability upgrade works with Idempotency-Key
    const idempKey = 'upgrade-ice-lance-1';
    const upg1 = await reqJson<{ ok: boolean; newRank: number; skillPoints: number }>(
      baseUrl,
      '/api/rpg/abilities/upgrade',
      {
        method: 'POST',
        token: playerAToken,
        headers: { 'Idempotency-Key': idempKey },
        body: { abilityId: 'ice-lance' },
      },
    );
    assert.equal(upg1.status, 200);
    assert.equal(upg1.data.newRank, 2);
    assert.equal(upg1.data.skillPoints, 3);

    // Repeating same Idempotency-Key returns cached response without spending another point
    const upg2 = await reqJson<{ ok: boolean; newRank: number; skillPoints: number }>(
      baseUrl,
      '/api/rpg/abilities/upgrade',
      {
        method: 'POST',
        token: playerAToken,
        headers: { 'Idempotency-Key': idempKey },
        body: { abilityId: 'ice-lance' },
      },
    );
    assert.equal(upg2.status, 200);
    assert.equal(upg2.data.newRank, 2);
    assert.equal(upg2.data.skillPoints, 3);

    // Event deduplication
    const ev1 = await reqJson<{ ok: boolean; deduplicated: boolean }>(
      baseUrl,
      '/api/integration/v1/events',
      {
        method: 'POST',
        token: INTEGRATION_SECRET,
        body: {
          eventId: 'evt-boss-001',
          eventType: 'boss_kill',
          payload: {
            minecraftUuid: '11111111-2222-3333-4444-555555555555',
            playerName: 'AlphaMC',
            bossName: 'Arhontele Boreal',
          },
        },
      },
    );
    assert.equal(ev1.status, 200);
    assert.equal(ev1.data.deduplicated, false);

    const ev2 = await reqJson<{ ok: boolean; deduplicated: boolean }>(
      baseUrl,
      '/api/integration/v1/events',
      {
        method: 'POST',
        token: INTEGRATION_SECRET,
        body: {
          eventId: 'evt-boss-001',
          eventType: 'boss_kill',
          payload: {
            minecraftUuid: '11111111-2222-3333-4444-555555555555',
            playerName: 'AlphaMC',
            bossName: 'Arhontele Boreal',
          },
        },
      },
    );
    assert.equal(ev2.status, 200);
    assert.equal(ev2.data.deduplicated, true);

    // Catalog sync (including exact IceLegendsCore 0.2.0 dynamic IDs)
    const catSync = await reqJson<{ ok: boolean; catalogVersion: string }>(
      baseUrl,
      '/api/integration/v1/catalog/sync',
      {
        method: 'POST',
        token: INTEGRATION_SECRET,
        body: {
          catalogVersion: '0.2.0',
          items: [
            {
              id: 'rune_plate',
              name: 'Armătură runică',
              description: 'Întărește o piesă de armură, o singură dată.',
              rarity: 'epic',
              mcItem: 'netherite_scrap',
            },
          ],
          dungeons: [{ id: 'mina-clopotului-mut', name: 'Mina Clopotului Mut', bossName: 'Paznicul de Bronz', recommendedLevel: 5 }],
          bosses: [{ id: 'paznicul-de-bronz', name: 'Paznicul de Bronz', dungeonId: 'mina-clopotului-mut', health: 1200 }],
          quests: [{ id: 'daily-ore', category: 'daily', title: 'Minereu Nordic' }],
        },
      },
    );
    assert.equal(catSync.status, 201);
    assert.equal(catSync.data.catalogVersion, '0.2.0');

    // Verify dynamic catalog IDs are served by /api/dungeons, /api/bestiary, /api/quests
    const syncedDungeons = await reqJson<{ dungeons: Array<{ id: string }> }>(baseUrl, '/api/dungeons');
    assert.equal(syncedDungeons.status, 200);
    assert.equal(syncedDungeons.data.dungeons[0]?.id, 'mina-clopotului-mut');

    const syncedBosses = await reqJson<{ bosses: Array<{ id: string }> }>(baseUrl, '/api/bestiary');
    assert.equal(syncedBosses.status, 200);
    assert.equal(syncedBosses.data.bosses[0]?.id, 'paznicul-de-bronz');

    // Verify IceLegendsCore 0.2.0 players/sync payload with classId + skills + nullable classId
    const corePlayerSync = await reqJson<{ ok: boolean; user: { rpgClass: string; coins: number; bankCoins: number } }>(
      baseUrl,
      '/api/integration/v1/players/sync',
      {
        method: 'POST',
        token: INTEGRATION_SECRET,
        body: {
          minecraftUuid: '11111111-2222-3333-4444-555555555555',
          minecraftName: 'AlphaMC',
          online: true,
          coins: 700,
          bankCoins: 400,
          reservedCoins: 0,
          classId: 'ranger',
          level: 2,
          xp: 40,
          skillPoints: 0,
          skills: ['hunter_a1'],
          stats: { hp: 20, defense: 0, strength: 1, critChance: 0, mana: 100, speed: 0.1 },
          professions: { active: [{ id: 'fierar', level: 2, xp: 120 }], archived: [], switchCooldownEndsAt: null },
        },
      },
    );
    assert.equal(corePlayerSync.status, 200);
    assert.equal(corePlayerSync.data.user.rpgClass, 'ranger');
    assert.equal(corePlayerSync.data.user.coins, 700);
    assert.equal(corePlayerSync.data.user.bankCoins, 400);
  });

  it('strictly isolates private graves so PlayerBeta never sees PlayerAlpha coordinates', async () => {
    const graveEv = await reqJson<{ ok: boolean }>(baseUrl, '/api/integration/v1/events', {
      method: 'POST',
      token: INTEGRATION_SECRET,
      body: {
        eventId: 'evt-grave-alpha-1',
        eventType: 'grave_created',
        payload: {
          graveId: 'grave-9001',
          minecraftUuid: '11111111-2222-3333-4444-555555555555',
          world: 'world_nether',
          x: -412,
          y: 68,
          z: 995,
          itemCount: 24,
        },
      },
    });
    assert.equal(graveEv.status, 200);

    // Unauthenticated request rejected
    assert.equal((await reqJson(baseUrl, '/api/world/graves')).status, 401);

    // PlayerAlpha sees their own grave
    const alphaGraves = await reqJson<{
      privateOnly: boolean;
      graves: Array<{ world: string; x: number; y: number; z: number; itemCount: number }>;
    }>(baseUrl, '/api/world/graves', { token: playerAToken });
    assert.equal(alphaGraves.status, 200);
    assert.equal(alphaGraves.data.privateOnly, true);
    assert.equal(alphaGraves.data.graves.length, 1);
    assert.equal(alphaGraves.data.graves[0]?.x, -412);
    assert.equal(alphaGraves.data.graves[0]?.z, 995);

    // PlayerBeta sees ZERO graves (never PlayerAlpha's coordinates)
    const betaGraves = await reqJson<{ graves: unknown[] }>(baseUrl, '/api/world/graves', {
      token: playerBToken,
    });
    assert.equal(betaGraves.status, 200);
    assert.equal(betaGraves.data.graves.length, 0);
  });

  it('handles admin content drafts, validation, capability-gated publish, version history, and audit logs', async () => {
    // Create invalid draft first
    const badDraft = await reqJson<{ ok: boolean; draft: { id: number } }>(
      baseUrl,
      '/api/admin/content/items/drafts',
      {
        method: 'POST',
        token: adminToken,
        body: { name: 'Ciornă Incompletă', payload: { rarity: 'epic' } },
      },
    );
    assert.equal(badDraft.status, 201);

    const badVal = await reqJson<{ ok: boolean; status: string; errors: string[] }>(
      baseUrl,
      `/api/admin/content/items/drafts/${badDraft.data.draft.id}/validate`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(badVal.status, 200);
    assert.equal(badVal.data.ok, false);
    assert.equal(badVal.data.status, 'invalid');
    assert.ok(badVal.data.errors.length > 0);

    // Create valid draft
    const goodDraft = await reqJson<{ ok: boolean; draft: { id: number } }>(
      baseUrl,
      '/api/admin/content/items/drafts',
      {
        method: 'POST',
        token: adminToken,
        body: {
          name: 'Sabie Glaciară v1',
          payload: { id: 'sabie-glaciara-v1', name: 'Sabie Glaciară', rarity: 'legendary' },
        },
      },
    );
    assert.equal(goodDraft.status, 201);
    const draftId = goodDraft.data.draft.id;

    const goodVal = await reqJson<{ ok: boolean; status: string }>(
      baseUrl,
      `/api/admin/content/items/drafts/${draftId}/validate`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(goodVal.status, 200);
    assert.equal(goodVal.data.ok, true);
    assert.equal(goodVal.data.status, 'validated');

    // Publish blocked when contentPublish capability is false -> 503 + audit log
    const blockedPub = await reqJson<{ error: string }>(
      baseUrl,
      `/api/admin/content/items/drafts/${draftId}/publish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(blockedPub.status, 503);

    // Enable contentPublish via heartbeat
    await reqJson(baseUrl, '/api/integration/v1/heartbeat', {
      method: 'POST',
      token: INTEGRATION_SECRET,
      body: {
        online: true,
        capabilities: { contentPublish: true, economy: true, rpg: true },
      },
    });

    // Now publish succeeds and creates version 1
    const pub = await reqJson<{ ok: boolean; versionNumber: number }>(
      baseUrl,
      `/api/admin/content/items/drafts/${draftId}/publish`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(pub.status, 201);
    assert.equal(pub.data.versionNumber, 1);

    const versions = await reqJson<{ versions: Array<{ versionNumber: number }> }>(
      baseUrl,
      '/api/admin/content/items/versions',
      { token: adminToken },
    );
    assert.equal(versions.status, 200);
    assert.equal(versions.data.versions.length, 1);
    assert.equal(versions.data.versions[0]?.versionNumber, 1);

    const logs = await reqJson<{ logs: Array<{ action: string }> }>(
      baseUrl,
      '/api/admin/audit-logs',
      { token: adminToken },
    );
    assert.ok(logs.data.logs.some((l) => l.action === 'content_publish_blocked'));
    assert.ok(logs.data.logs.some((l) => l.action === 'content_publish'));
  });

  it('supports chat channels (web vs minecraft source), WebSocket broadcast, and moderation reports', async () => {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    try {
      // Web global chat -> source: 'web' + WS broadcast
      const webEventPromise = waitForWsEvent(ws);
      const sentWeb = await reqJson<{
        ok: boolean;
        message: { source: string; channel: string; text: string };
      }>(baseUrl, '/api/chat', {
        method: 'POST',
        token: playerAToken,
        body: { text: 'Salut din panoul web!', channel: 'global' },
      });
      assert.equal(sentWeb.status, 201);
      assert.equal(sentWeb.data.message.source, 'web');
      assert.equal(sentWeb.data.message.channel, 'global');

      const wsWebEvt = await webEventPromise;
      assert.equal(wsWebEvt.type, 'chat');
      assert.equal((wsWebEvt.message as { source: string }).source, 'web');

      // Minecraft chat_bridge event -> source: 'minecraft' + WS broadcast
      const mcEventPromise = waitForWsEvent(ws);
      const mcBridge = await reqJson<{ ok: boolean }>(baseUrl, '/api/integration/v1/events', {
        method: 'POST',
        token: INTEGRATION_SECRET,
        body: {
          eventId: 'evt-mc-chat-1',
          eventType: 'chat_bridge',
          payload: {
            username: 'AlphaMC',
            role: 'player',
            text: 'Salut direct din Minecraft!',
            channel: 'global',
          },
        },
      });
      assert.equal(mcBridge.status, 200);

      const wsMcEvt = await mcEventPromise;
      assert.equal(wsMcEvt.type, 'chat');
      assert.equal((wsMcEvt.message as { source: string }).source, 'minecraft');

      // Private chat between PlayerAlpha and PlayerBeta
      const priv = await reqJson<{ ok: boolean; message: { channel: string; source: string } }>(
        baseUrl,
        '/api/chat',
        {
          method: 'POST',
          token: playerAToken,
          body: {
            text: 'Mesaj privat pentru Beta',
            channel: 'private',
            recipientUsername: 'PlayerBeta',
          },
        },
      );
      assert.equal(priv.status, 201);
      assert.equal(priv.data.message.channel, 'private');

      const betaPrivChat = await reqJson<{ messages: Array<{ text: string }> }>(
        baseUrl,
        '/api/chat?channel=private',
        { token: playerBToken },
      );
      assert.equal(betaPrivChat.status, 200);
      assert.ok(betaPrivChat.data.messages.some((m) => m.text === 'Mesaj privat pentru Beta'));

      // Moderation report + mod resolve
      const reportRes = await reqJson<{ ok: boolean; reportId: number }>(baseUrl, '/api/reports', {
        method: 'POST',
        token: playerAToken,
        body: {
          targetName: 'PlayerBeta',
          category: 'spam',
          reason: 'Testare raportare spam pe chat.',
        },
      });
      assert.equal(reportRes.status, 201);

      const resolveRes = await reqJson<{ ok: boolean; status: string }>(
        baseUrl,
        `/api/admin/reports/${reportRes.data.reportId}/resolve`,
        {
          method: 'POST',
          token: modToken,
          body: { status: 'resolved', resolutionNote: 'Verificat și soluționat.' },
        },
      );
      assert.equal(resolveRes.status, 200);
      assert.equal(resolveRes.data.status, 'resolved');
    } finally {
      ws.close();
    }
  });
});
