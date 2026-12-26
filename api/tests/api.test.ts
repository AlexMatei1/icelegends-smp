import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { initDatabase, closeDatabase } from '../src/db/database';
import { applySchema } from '../src/db/schema';
import { seedInitialData } from '../src/db/seed';
import { createApp } from '../src/app';

process.env.NODE_ENV = 'test';

let server: http.Server;
let baseUrl = '';
let ownerToken = '';
let playerToken = '';

async function req(method: string, path: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

before(async () => {
  const db = initDatabase(':memory:');
  applySchema(db);
  seedInitialData(db);
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDatabase();
});

describe('IceLegends SMP RPG v3 API', () => {
  it('returns healthy status', async () => {
    const r = await req('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.ok, true);
    assert.equal(r.data.version, '3.0.0');
  });

  it('registers first account as owner and second as player', async () => {
    const r1 = await req('POST', '/api/auth/register', {
      username: 'AlexOwner',
      password: 'password123',
      platform: 'ios',
      deviceName: 'iPhone 16 Pro',
    });
    assert.equal(r1.status, 201);
    assert.equal((r1.data.user as Record<string, unknown>).role, 'owner');
    ownerToken = r1.data.token as string;

    const r2 = await req('POST', '/api/auth/register', {
      username: 'NordHunter',
      password: 'password123',
      platform: 'web',
    });
    assert.equal(r2.status, 201);
    assert.equal((r2.data.user as Record<string, unknown>).role, 'player');
    playerToken = r2.data.token as string;
  });

  it('buys from Piața de Gheață and queues item in Offline Vault (/claim)', async () => {
    const buy = await req('POST', '/api/exchange/instant-buy', { itemId: 'diamond', quantity: 2 }, ownerToken);
    assert.equal(buy.status, 200);
    assert.equal(buy.data.ok, true);

    const vault = await req('GET', '/api/vault', undefined, ownerToken);
    assert.equal(vault.status, 200);
    const items = vault.data.items as Record<string, unknown>[];
    assert.equal(items.length, 1);
    assert.equal(items[0].item_id, 'diamond');
    assert.equal(items[0].quantity, 2);
  });

  it('deposits and withdraws cleanly in Banca Nordului', async () => {
    const dep = await req('POST', '/api/bank/deposit', { amount: 200 }, ownerToken);
    assert.equal(dep.status, 200);
    assert.equal(dep.data.bankBalance, 200);

    const wd = await req('POST', '/api/bank/withdraw', { amount: 50 }, ownerToken);
    assert.equal(wd.status, 200);
    assert.equal(wd.data.bankBalance, 150);
  });

  it('claims Curierul Nordului daily once and rejects double-claim', async () => {
    const first = await req('POST', '/api/courier/daily', {}, playerToken);
    assert.equal(first.status, 200);
    assert.equal(first.data.streak, 1);

    const second = await req('POST', '/api/courier/daily', {}, playerToken);
    assert.equal(second.status, 400);
  });

  it('votes in Consiliul de Gheață (Alegeri Arhonte)', async () => {
    const v = await req('POST', '/api/archon/vote', { candidateId: 'aurelia' }, playerToken);
    assert.equal(v.status, 200);
    assert.equal(v.data.ok, true);
  });

  it('enforces RBAC and launches events from Admin Command Center', async () => {
    const denied = await req('POST', '/api/admin/events/launch', { preset: 'mining_fiesta' }, playerToken);
    assert.equal(denied.status, 403);

    const ok = await req('POST', '/api/admin/events/launch', { preset: 'polar_auction' }, ownerToken);
    assert.equal(ok.status, 200);
    assert.equal(ok.data.ok, true);
  });
});
