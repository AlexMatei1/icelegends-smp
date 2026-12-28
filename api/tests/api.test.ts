import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { WebSocket } from 'ws';
import { createApp, type AppInstance } from '../src/app.js';

describe('IceLegends SMP API', () => {
  let instance: AppInstance;
  let baseUrl = '';
  let wsUrl = '';
  let playerToken = '';
  let modToken = '';
  let adminToken = '';

  async function api<T>(
    path: string,
    init: { method?: string; token?: string; body?: unknown; rawBody?: string } = {},
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {};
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

  before(async () => {
    instance = createApp({
      dbPath: ':memory:',
      jwtSecret: 'test-secret-key-icelegends-v5-at-least-32-chars',
    });
    await new Promise<void>((resolve) => {
      instance.server.listen(0, '127.0.0.1', () => resolve());
    });
    const { port } = instance.server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
    wsUrl = `ws://127.0.0.1:${port}/ws`;
  });

  after(async () => {
    await instance.close();
  });

  it('serves health, server info, and seeded public lists', async () => {
    const health = await api<{ ok: boolean }>('/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.data, { ok: true });

    const server = await api<{
      name: string;
      ip: string;
      version: string;
      online: boolean;
      maxPlayers: number;
      tps: number;
      playersOnline: number;
      recentActivity: unknown[];
    }>('/api/server');
    assert.equal(server.status, 200);
    assert.equal(server.data.name, 'IceLegends SMP');
    assert.equal(server.data.ip, 'mc.ice4legends.com');
    assert.equal(server.data.version, 'Paper 26.1.2');
    assert.equal(server.data.maxPlayers, 100);
    assert.equal(server.data.online, true);
    assert.ok(server.data.playersOnline >= 1);
    assert.ok(server.data.recentActivity.length >= 1);

    const market = await api<{ items: unknown[] }>('/api/market');
    assert.equal(market.data.items.length, 8);

    const chat = await api<{ messages: unknown[] }>('/api/chat');
    assert.equal(chat.data.messages.length, 3);

    const clans = await api<{ clans: unknown[] }>('/api/clans');
    assert.equal(clans.data.clans.length, 3);

    const bounties = await api<{ bounties: unknown[] }>('/api/bounties');
    assert.equal(bounties.data.bounties.length, 2);
  });

  it('handles register, login, seeded Admin owner, and /api/me', async () => {
    const badUser = await api<{ error: string }>('/api/auth/register', {
      method: 'POST',
      body: { username: 'a!', password: '123' },
    });
    assert.equal(badUser.status, 400);
    assert.ok(badUser.data.error.length > 0);

    const reg = await api<{
      token: string;
      user: {
        id: number;
        username: string;
        role: string;
        coins: number;
        dailyClaimed: boolean;
        vaultCount: number;
        rpgClass: string;
        skillPoints: number;
      };
    }>('/api/auth/register', {
      method: 'POST',
      body: { username: 'FrostKnight', password: 'Password123!' },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.username, 'FrostKnight');
    assert.equal(reg.data.user.role, 'player');
    assert.equal(reg.data.user.coins, 2500);
    assert.equal(reg.data.user.dailyClaimed, false);
    assert.equal(reg.data.user.vaultCount, 0);
    assert.equal(reg.data.user.rpgClass, 'warden');
    assert.equal(reg.data.user.skillPoints, 3);
    playerToken = reg.data.token;

    const dup = await api<{ error: string }>('/api/auth/register', {
      method: 'POST',
      body: { username: 'frostknight', password: 'Password123!' },
    });
    assert.equal(dup.status, 409);

    const badLogin = await api<{ error: string }>('/api/auth/login', {
      method: 'POST',
      body: { username: 'Admin', password: 'wrong' },
    });
    assert.equal(badLogin.status, 401);

    const adminLogin = await api<{
      token: string;
      user: {
        username: string;
        role: string;
        coins: number;
        level: number;
        xp: number;
        playtimeHours: number;
        clanName: string | null;
        rpgClass: string;
        skillPoints: number;
      };
    }>('/api/auth/login', {
      method: 'POST',
      body: { username: 'Admin', password: 'IceLegends2026!' },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.role, 'owner');
    assert.equal(adminLogin.data.user.coins, 25000);
    assert.equal(adminLogin.data.user.level, 14);
    assert.equal(adminLogin.data.user.xp, 420);
    assert.equal(adminLogin.data.user.playtimeHours, 86);
    assert.equal(adminLogin.data.user.clanName, 'FrostGuard');
    assert.equal(adminLogin.data.user.rpgClass, 'warden');
    assert.equal(adminLogin.data.user.skillPoints, 5);
    adminToken = adminLogin.data.token;

    const unauthMe = await api<{ error: string }>('/api/me');
    assert.equal(unauthMe.status, 401);

    const me = await api<{ user: { username: string } }>('/api/me', { token: playerToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.username, 'FrostKnight');
  });

  it('claims daily reward once per day', async () => {
    const first = await api<{
      ok: boolean;
      reward: number;
      user: { coins: number; dailyClaimed: boolean };
    }>('/api/daily', { method: 'POST', token: playerToken });
    assert.equal(first.status, 200);
    assert.equal(first.data.ok, true);
    assert.equal(first.data.reward, 500);
    assert.equal(first.data.user.coins, 3000);
    assert.equal(first.data.user.dailyClaimed, true);

    const second = await api<{ error: string }>('/api/daily', {
      method: 'POST',
      token: playerToken,
    });
    assert.equal(second.status, 400);
    assert.ok(second.data.error.length > 0);
  });

  it('buys market items atomically and claims them from vault', async () => {
    const tooExpensive = await api<{ error: string }>('/api/market/buy', {
      method: 'POST',
      token: playerToken,
      body: { itemId: 'far-arctic', quantity: 5 },
    });
    assert.equal(tooExpensive.status, 400);

    const buy = await api<{
      ok: boolean;
      spent: number;
      user: { coins: number; vaultCount: number };
    }>('/api/market/buy', {
      method: 'POST',
      token: playerToken,
      body: { itemId: 'stack-lemn-molid', quantity: 2 },
    });
    assert.equal(buy.status, 200);
    assert.equal(buy.data.spent, 240);
    assert.equal(buy.data.user.coins, 2760);
    assert.equal(buy.data.user.vaultCount, 2);

    const vaultBefore = await api<{ items: Array<{ quantity: number; itemName: string }> }>(
      '/api/vault',
      { token: playerToken },
    );
    assert.equal(vaultBefore.status, 200);
    assert.equal(vaultBefore.data.items.length, 1);
    assert.equal(vaultBefore.data.items[0]?.quantity, 2);

    const claim = await api<{ ok: boolean; claimed: number; user: { vaultCount: number } }>(
      '/api/vault/claim',
      { method: 'POST', token: playerToken },
    );
    assert.equal(claim.status, 200);
    assert.equal(claim.data.ok, true);
    assert.equal(claim.data.claimed, 2);
    assert.equal(claim.data.user.vaultCount, 0);

    const vaultAfter = await api<{ items: unknown[] }>('/api/vault', { token: playerToken });
    assert.equal(vaultAfter.data.items.length, 0);
  });

  it('creates clans and bounties with coin deduction', async () => {
    const clan = await api<{
      ok: boolean;
      clan: { name: string; tag: string; leader: string };
      user: { coins: number; clanName: string };
    }>('/api/clans', {
      method: 'POST',
      token: playerToken,
      body: { name: 'ArcticBlades', tag: 'arct' },
    });
    assert.equal(clan.status, 201);
    assert.equal(clan.data.clan.tag, 'ARCT');
    assert.equal(clan.data.user.clanName, 'ArcticBlades');
    assert.equal(clan.data.user.coins, 2260);

    const lowBounty = await api<{ error: string }>('/api/bounties', {
      method: 'POST',
      token: playerToken,
      body: { target: 'ShadowVex', amount: 50 },
    });
    assert.equal(lowBounty.status, 400);

    const bounty = await api<{
      ok: boolean;
      bounty: { target: string; placer: string; amount: number };
      user: { coins: number };
    }>('/api/bounties', {
      method: 'POST',
      token: playerToken,
      body: { target: 'ShadowVex', amount: 260 },
    });
    assert.equal(bounty.status, 201);
    assert.equal(bounty.data.bounty.placer, 'FrostKnight');
    assert.equal(bounty.data.user.coins, 2000);
  });

  it('broadcasts chat messages and admin broadcasts over WebSocket /ws', async () => {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    try {
      const chatEventPromise = waitForWsEvent(ws);
      const sent = await api<{ ok: boolean; message: { text: string; username: string } }>(
        '/api/chat',
        {
          method: 'POST',
          token: playerToken,
          body: { text: 'Salut tuturor!' },
        },
      );
      assert.equal(sent.status, 201);
      assert.equal(sent.data.message.username, 'FrostKnight');

      const chatEvent = await chatEventPromise;
      assert.equal(chatEvent.type, 'chat');
      assert.equal((chatEvent.message as { text: string }).text, 'Salut tuturor!');

      const broadcastEventPromise = waitForWsEvent(ws);
      const broadcast = await api<{ ok: boolean }>('/api/admin/broadcast', {
        method: 'POST',
        token: adminToken,
        body: { message: 'Eveniment PvP în 10 minute!' },
      });
      assert.equal(broadcast.status, 200);
      assert.equal(broadcast.data.ok, true);

      const broadcastEvent = await broadcastEventPromise;
      assert.deepEqual(broadcastEvent, {
        type: 'broadcast',
        message: 'Eveniment PvP în 10 minute!',
      });
    } finally {
      ws.close();
    }
  });

  it('enforces RBAC on admin endpoints and sanitizes console commands', async () => {
    assert.equal((await api('/api/admin/stats', { token: playerToken })).status, 403);
    assert.equal(
      (
        await api('/api/admin/broadcast', {
          method: 'POST',
          token: playerToken,
          body: { message: 'nope' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api('/api/admin/console', {
          method: 'POST',
          token: playerToken,
          body: { command: 'tps' },
        })
      ).status,
      403,
    );

    const modReg = await api<{ token: string; user: { id: number } }>('/api/auth/register', {
      method: 'POST',
      body: { username: 'IceModerator', password: 'Password123!' },
    });
    assert.equal(modReg.status, 201);
    instance.db.prepare("UPDATE users SET role = 'mod' WHERE id = ?").run(modReg.data.user.id);
    modToken = modReg.data.token;

    const modStats = await api<{
      totalUsers: number;
      totalCoins: number;
      tps: number;
      rconConnected: boolean;
      players: Array<{ username: string }>;
    }>('/api/admin/stats', { token: modToken });
    assert.equal(modStats.status, 200);
    assert.equal(modStats.data.totalUsers, 3);
    assert.equal(modStats.data.rconConnected, false);
    assert.ok(modStats.data.players.length === 3);

    const modConsole = await api<{ error: string }>('/api/admin/console', {
      method: 'POST',
      token: modToken,
      body: { command: 'tps' },
    });
    assert.equal(modConsole.status, 403);

    const ownerConsole = await api<{ ok: boolean; output: string }>('/api/admin/console', {
      method: 'POST',
      token: adminToken,
      body: { command: 'tps' },
    });
    assert.equal(ownerConsole.status, 200);
    assert.equal(ownerConsole.data.ok, true);
    assert.ok(ownerConsole.data.output.includes('19.9'));

    const blockedConsole = await api<{ error: string }>('/api/admin/console', {
      method: 'POST',
      token: adminToken,
      body: { command: 'stop' },
    });
    assert.equal(blockedConsole.status, 400);
    assert.ok(blockedConsole.data.error.length > 0);
  });

  it('returns Romanian JSON errors for unknown routes and malformed JSON', async () => {
    const missing = await api<{ error: string }>('/api/does-not-exist');
    assert.equal(missing.status, 404);
    assert.ok(missing.data.error.length > 0);

    const badJson = await api<{ error: string }>('/api/auth/login', {
      method: 'POST',
      rawBody: '{not valid json',
    });
    assert.equal(badJson.status, 400);
    assert.ok(badJson.data.error.length > 0);
  });

  it('supports RPG profile, class switching, ability upgrades, and dungeon encounters', async () => {
    assert.equal((await api('/api/rpg/profile')).status, 401);

    type RpgProfile = {
      rpgClass: string;
      skillPoints: number;
      stats: {
        hp: number;
        defense: number;
        strength: number;
        critChance: number;
        mana: number;
        speed: number;
      };
      classes: Array<{
        id: string;
        name: string;
        abilities: Array<{
          id: string;
          name: string;
          type: 'active' | 'passive';
          manaCost: number;
          cooldownSec: number;
          rank: number;
          maxRank: number;
        }>;
      }>;
      collections: Array<{
        id: string;
        category: string;
        current: number;
        goal: number;
        tier: number;
        rewardText: string;
      }>;
      dungeons: Array<{
        id: string;
        name: string;
        bossName: string;
        recommendedLevel: number;
        rewardCoins: number;
        rewardXp: number;
        activeRun: boolean;
      }>;
    };

    const initial = await api<RpgProfile>('/api/rpg/profile', { token: playerToken });
    assert.equal(initial.status, 200);
    assert.equal(initial.data.rpgClass, 'warden');
    assert.equal(initial.data.skillPoints, 3);
    assert.equal(initial.data.classes.length, 5);
    assert.ok(initial.data.classes.every((cls) => cls.abilities.length === 4));
    assert.ok(initial.data.collections.length >= 4);
    assert.ok(initial.data.dungeons.length >= 4);
    assert.ok(initial.data.dungeons.every((d) => d.activeRun === false));

    const badClass = await api<{ error: string }>('/api/rpg/class', {
      method: 'POST',
      token: playerToken,
      body: { classId: 'necromancer' },
    });
    assert.equal(badClass.status, 400);

    const switched = await api<{
      ok: boolean;
      rpgClass: string;
      user: { rpgClass: string; skillPoints: number };
    }>('/api/rpg/class', {
      method: 'POST',
      token: playerToken,
      body: { classId: 'mage' },
    });
    assert.equal(switched.status, 200);
    assert.equal(switched.data.ok, true);
    assert.equal(switched.data.rpgClass, 'mage');
    assert.equal(switched.data.user.rpgClass, 'mage');

    const mageProfile = await api<RpgProfile>('/api/rpg/profile', { token: playerToken });
    assert.equal(mageProfile.data.rpgClass, 'mage');
    assert.ok(mageProfile.data.stats.mana > initial.data.stats.mana);

    const missingAbility = await api<{ error: string }>('/api/rpg/abilities/upgrade', {
      method: 'POST',
      token: playerToken,
      body: { abilityId: 'unknown-spell' },
    });
    assert.equal(missingAbility.status, 404);

    for (let expectedRank = 2; expectedRank <= 4; expectedRank++) {
      const upgraded = await api<{
        ok: boolean;
        abilityId: string;
        newRank: number;
        skillPoints: number;
        user: { skillPoints: number };
      }>('/api/rpg/abilities/upgrade', {
        method: 'POST',
        token: playerToken,
        body: { abilityId: 'ice-lance' },
      });
      assert.equal(upgraded.status, 200);
      assert.equal(upgraded.data.ok, true);
      assert.equal(upgraded.data.abilityId, 'ice-lance');
      assert.equal(upgraded.data.newRank, expectedRank);
      assert.equal(upgraded.data.skillPoints, 4 - expectedRank);
      assert.equal(upgraded.data.user.skillPoints, 4 - expectedRank);
    }

    const noPoints = await api<{ error: string }>('/api/rpg/abilities/upgrade', {
      method: 'POST',
      token: playerToken,
      body: { abilityId: 'ice-lance' },
    });
    assert.equal(noPoints.status, 400);

    // Admin has 5 skill points: upgrade frost-bulwark from rank 1 to max rank 5, then verify cap
    for (let expectedRank = 2; expectedRank <= 5; expectedRank++) {
      const adminUpgrade = await api<{ ok: boolean; newRank: number; skillPoints: number }>(
        '/api/rpg/abilities/upgrade',
        {
          method: 'POST',
          token: adminToken,
          body: { abilityId: 'frost-bulwark' },
        },
      );
      assert.equal(adminUpgrade.status, 200);
      assert.equal(adminUpgrade.data.newRank, expectedRank);
    }
    const maxRank = await api<{ error: string }>('/api/rpg/abilities/upgrade', {
      method: 'POST',
      token: adminToken,
      body: { abilityId: 'frost-bulwark' },
    });
    assert.equal(maxRank.status, 400);

    const missingDungeon = await api<{ error: string }>('/api/rpg/dungeons/enter', {
      method: 'POST',
      token: playerToken,
      body: { dungeonId: 'nonexistent-dungeon' },
    });
    assert.equal(missingDungeon.status, 404);

    const beforeDungeon = await api<{ user: { coins: number; xp: number; vaultCount: number } }>(
      '/api/me',
      { token: playerToken },
    );
    const dungeonRes = await api<{
      ok: boolean;
      rewardCoins: number;
      rewardXp: number;
      lootItem: string;
      user: { coins: number; xp: number; vaultCount: number };
    }>('/api/rpg/dungeons/enter', {
      method: 'POST',
      token: playerToken,
      body: { dungeonId: 'frost-cavern' },
    });
    assert.equal(dungeonRes.status, 200);
    assert.equal(dungeonRes.data.ok, true);
    assert.ok(dungeonRes.data.rewardCoins > 0);
    assert.ok(dungeonRes.data.rewardXp > 0);
    assert.ok(dungeonRes.data.lootItem.length > 0);
    assert.equal(
      dungeonRes.data.user.coins,
      beforeDungeon.data.user.coins + dungeonRes.data.rewardCoins,
    );
    assert.equal(dungeonRes.data.user.xp, beforeDungeon.data.user.xp + dungeonRes.data.rewardXp);
    assert.equal(dungeonRes.data.user.vaultCount, beforeDungeon.data.user.vaultCount + 1);

    const vaultAfterDungeon = await api<{ items: Array<{ itemName: string }> }>('/api/vault', {
      token: playerToken,
    });
    assert.equal(vaultAfterDungeon.status, 200);
    assert.equal(vaultAfterDungeon.data.items[0]?.itemName, dungeonRes.data.lootItem);

    const afterProfile = await api<RpgProfile>('/api/rpg/profile', { token: playerToken });
    const iceLance = afterProfile.data.classes
      .find((c) => c.id === 'mage')
      ?.abilities.find((a) => a.id === 'ice-lance');
    assert.equal(iceLance?.rank, 4);

    const combatCol = afterProfile.data.collections.find((c) => c.id === 'combat-dungeons');
    assert.equal(combatCol?.current, 1);
    const frostCavern = afterProfile.data.dungeons.find((d) => d.id === 'frost-cavern');
    assert.equal(frostCavern?.activeRun, true);
  });
});
