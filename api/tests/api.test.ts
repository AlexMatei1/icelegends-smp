import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "icelegends-v4-api-test-"));
process.env.NODE_ENV = "test";
process.env.DB_PATH = path.join(tempDir, "icelegends-test.sqlite");
process.env.JWT_SECRET = "icelegends-v4-test-jwt-secret-key-2026";
process.env.BRIDGE_SECRET = "icelegends-v4-test-bridge-secret-2026";

const { env } = await import("../src/config/env.js");
const { closeDatabase } = await import("../src/db/database.js");
const { initSchema } = await import("../src/db/schema.js");
const { seedDatabase } = await import("../src/db/seed.js");
const { createApp } = await import("../src/app.js");
const { wsHub } = await import("../src/services/wsHub.js");

interface ApiResult<T = Record<string, unknown>> {
  status: number;
  headers: Headers;
  body: T;
}

let server: http.Server;
let baseUrl = "";

async function requestJson<T = Record<string, unknown>>(
  method: string,
  route: string,
  options: {
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  const parsed = (text.length > 0 ? JSON.parse(text) : {}) as T;
  return { status: res.status, headers: res.headers, body: parsed };
}

before(async () => {
  initSchema();
  seedDatabase();

  const app = createApp();
  server = http.createServer(app);
  wsHub.attach(server);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  wsHub.close();
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  closeDatabase();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("IceLegends SMP RPG v4 — API Integration Suite", () => {
  let playerAToken = "";
  let playerARefresh = "";
  let playerAId = "";
  const playerAUsername = "FrostTesterA";

  let playerBToken = "";
  const playerBUsername = "FrostTesterB";

  let ownerToken = "";

  test("GET /api/health returns 200 with canonical v4 shape and 404 uses error envelope", async () => {
    const health = await requestJson<{ ok: boolean; version: string; ts: string }>(
      "GET",
      "/api/health"
    );
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
    assert.equal(health.body.version, "4.0.0");
    assert.ok(!Number.isNaN(Date.parse(health.body.ts)), "ts must be valid ISO-8601");

    const missing = await requestJson<{ error: { code: string; message: string } }>(
      "GET",
      "/api/non-existent-route"
    );
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");
    assert.equal(typeof missing.body.error.message, "string");
  });

  test("Auth: register, zod strictness, duplicate conflict, login, refresh rotation & reuse revocation", async () => {
    // 1. Register Player A
    const regA = await requestJson<{
      accessToken: string;
      refreshToken: string;
      user: Record<string, unknown>;
    }>("POST", "/api/auth/register", {
      body: {
        username: playerAUsername,
        email: "frost.tester.a@icelegends.ro",
        password: "Password123!",
      },
    });
    assert.equal(regA.status, 201);
    assert.ok(regA.body.accessToken.length > 20);
    assert.equal(regA.body.refreshToken.length, 64);
    assert.equal(regA.body.user.username, playerAUsername);
    assert.equal(regA.body.user.role, "player");
    assert.equal(regA.body.user.glaci, 2500);
    assert.equal(regA.body.user.shards, 25);
    assert.equal(regA.body.user.level, 1);
    assert.equal(regA.body.user.xpNext, 250);
    assert.equal(regA.body.user.online, false);

    playerAToken = regA.body.accessToken;
    playerARefresh = regA.body.refreshToken;
    playerAId = String(regA.body.user.id);

    // 2. Register Player B
    const regB = await requestJson<{
      accessToken: string;
      refreshToken: string;
      user: { username: string };
    }>("POST", "/api/auth/register", {
      body: {
        username: playerBUsername,
        email: "frost.tester.b@icelegends.ro",
        password: "Password123!",
      },
    });
    assert.equal(regB.status, 201);
    assert.equal(regB.body.user.username, playerBUsername);
    playerBToken = regB.body.accessToken;

    // 3. Duplicate registration (case-insensitive username) -> 409 CONFLICT
    const dupReg = await requestJson<{ error: { code: string } }>("POST", "/api/auth/register", {
      body: {
        username: "frosttestera",
        email: "another@icelegends.ro",
        password: "Password123!",
      },
    });
    assert.equal(dupReg.status, 409);
    assert.equal(dupReg.body.error.code, "CONFLICT");

    // 4. Strict zod validation rejects unknown keys
    const invalidBody = await requestJson<{ error: { code: string } }>("PATCH", "/api/me/profile", {
      token: playerAToken,
      body: { displayName: "GlacialA", unexpectedField: true },
    });
    assert.equal(invalidBody.status, 400);
    assert.equal(invalidBody.body.error.code, "VALIDATION_ERROR");

    // 5. Login invalid password -> 401 UNAUTHORIZED
    const badLogin = await requestJson<{ error: { code: string } }>("POST", "/api/auth/login", {
      body: { identifier: playerAUsername, password: "WrongPassword!" },
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.body.error.code, "UNAUTHORIZED");

    // 6. Refresh token rotation
    const refreshed = await requestJson<{
      accessToken: string;
      refreshToken: string;
      user: { id: string };
    }>("POST", "/api/auth/refresh", {
      body: { refreshToken: playerARefresh },
    });
    assert.equal(refreshed.status, 200);
    assert.equal(refreshed.body.user.id, playerAId);
    assert.notEqual(refreshed.body.refreshToken, playerARefresh);

    const rotatedAccess = refreshed.body.accessToken;

    // Verify new rotated accessToken works on /api/me
    const meOk = await requestJson<{ user: { id: string } }>("GET", "/api/me", {
      token: rotatedAccess,
    });
    assert.equal(meOk.status, 200);
    assert.equal(meOk.body.user.id, playerAId);

    // 7. Reuse of old rotated refreshToken -> 401 & revokes ALL sessions for user
    const reuseAttempt = await requestJson<{ error: { code: string } }>("POST", "/api/auth/refresh", {
      body: { refreshToken: playerARefresh },
    });
    assert.equal(reuseAttempt.status, 401);
    assert.equal(reuseAttempt.body.error.code, "UNAUTHORIZED");

    // Verify rotatedAccess was revoked by reuse detection
    const meRevoked = await requestJson<{ error: { code: string } }>("GET", "/api/me", {
      token: rotatedAccess,
    });
    assert.equal(meRevoked.status, 401);
    assert.equal(meRevoked.body.error.code, "UNAUTHORIZED");

    // 8. Re-login Player A with email identifier
    const loginA = await requestJson<{
      accessToken: string;
      refreshToken: string;
      user: { id: string };
    }>("POST", "/api/auth/login", {
      body: { identifier: "frost.tester.a@icelegends.ro", password: "Password123!" },
    });
    assert.equal(loginA.status, 200);
    assert.equal(loginA.body.user.id, playerAId);
    playerAToken = loginA.body.accessToken;
    playerARefresh = loginA.body.refreshToken;
  });

  test("Piața de Gheață: instant-buy, slippage guard, instant-sell, Vault /claim & Bridge pull", async () => {
    // Public exchange list has 10 seeded items and stockHeld=0 when unauthenticated
    const publicEx = await requestJson<{
      items: Array<{ itemId: string; buyPrice: number; sellPrice: number; stockHeld: number }>;
      serverTs: string;
    }>("GET", "/api/exchange");
    assert.equal(publicEx.status, 200);
    assert.equal(publicEx.body.items.length, 10);
    assert.ok(publicEx.body.items.every((it) => it.stockHeld === 0));

    const cryolite = publicEx.body.items.find((i) => i.itemId === "minereu_criolit");
    assert.ok(cryolite, "minereu_criolit must exist in seeded exchange");

    // Price history
    const hist = await requestJson<{ itemId: string; range: string; points: unknown[] }>(
      "GET",
      "/api/exchange/minereu_criolit/history?range=24h"
    );
    assert.equal(hist.status, 200);
    assert.equal(hist.body.itemId, "minereu_criolit");
    assert.ok(hist.body.points.length >= 1);

    // Slippage guard rejects if maxUnitPrice < buyPrice
    const slippageFail = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/exchange/instant-buy",
      {
        token: playerAToken,
        body: { itemId: "minereu_criolit", quantity: 1, maxUnitPrice: 1 },
      }
    );
    assert.equal(slippageFail.status, 409);
    assert.equal(slippageFail.body.error.code, "CONFLICT");

    // Instant buy 5x minereu_criolit
    const buyRes = await requestJson<{
      item: { itemId: string; stockHeld: number; buyPrice: number };
      spentGlaci: number;
      purseGlaci: number;
      vaultItem: { id: string; itemId: string; quantity: number; status: string; source: string };
    }>("POST", "/api/exchange/instant-buy", {
      token: playerAToken,
      body: {
        itemId: "minereu_criolit",
        quantity: 5,
        maxUnitPrice: cryolite.buyPrice,
      },
    });
    assert.equal(buyRes.status, 200);
    assert.equal(buyRes.body.spentGlaci, cryolite.buyPrice * 5);
    assert.equal(buyRes.body.purseGlaci, 2500 - buyRes.body.spentGlaci);
    assert.equal(buyRes.body.vaultItem.status, "ready");
    assert.equal(buyRes.body.vaultItem.source, "exchange");
    assert.equal(buyRes.body.vaultItem.quantity, 5);
    assert.equal(buyRes.body.item.stockHeld, 5);

    // Instant sell 2x minereu_criolit
    const currentItem = buyRes.body.item;
    const sellRes = await requestJson<{
      item: { stockHeld: number };
      earnedGlaci: number;
      purseGlaci: number;
      remainingVaultQty: number;
    }>("POST", "/api/exchange/instant-sell", {
      token: playerAToken,
      body: { itemId: "minereu_criolit", quantity: 2 },
    });
    assert.equal(sellRes.status, 200);
    assert.ok(sellRes.body.earnedGlaci > 0);
    assert.equal(sellRes.body.remainingVaultQty, 3);
    assert.equal(sellRes.body.item.stockHeld, 3);
    assert.equal(sellRes.body.purseGlaci, buyRes.body.purseGlaci + sellRes.body.earnedGlaci);
    assert.ok(currentItem.buyPrice > 0);

    // Selling more than held -> 409 INSUFFICIENT_FUNDS
    const oversell = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/exchange/instant-sell",
      {
        token: playerAToken,
        body: { itemId: "minereu_criolit", quantity: 10 },
      }
    );
    assert.equal(oversell.status, 409);
    assert.equal(oversell.body.error.code, "INSUFFICIENT_FUNDS");

    // Vault ready & /claim-all -> queued_mc
    const vaultBefore = await requestJson<{
      items: Array<{ id: string; quantity: number; status: string }>;
      readyCount: number;
    }>("GET", "/api/vault?status=ready", { token: playerAToken });
    assert.equal(vaultBefore.status, 200);
    assert.equal(vaultBefore.body.readyCount, 1);
    assert.equal(vaultBefore.body.items[0]?.quantity, 3);

    const claimAll = await requestJson<{
      queuedCount: number;
      items: Array<{ status: string; quantity: number }>;
    }>("POST", "/api/vault/claim-all", {
      token: playerAToken,
      body: {},
    });
    assert.equal(claimAll.status, 200);
    assert.equal(claimAll.body.queuedCount, 1);
    assert.equal(claimAll.body.items[0]?.status, "queued_mc");

    const vaultAfter = await requestJson<{ readyCount: number }>(
      "GET",
      "/api/vault?status=ready",
      { token: playerAToken }
    );
    assert.equal(vaultAfter.status, 200);
    assert.equal(vaultAfter.body.readyCount, 0);

    // Bridge auth check + link + vault-pull -> claimed
    const badBridge = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/bridge/vault-pull",
      {
        headers: { "X-Bridge-Secret": "wrong-secret" },
        body: { mcUuid: "11111111-2222-3333-4444-555555555555" },
      }
    );
    assert.equal(badBridge.status, 401);

    const linkCodeRes = await requestJson<{ code: string; expiresAt: string }>(
      "POST",
      "/api/bridge/link-code",
      { token: playerAToken, body: {} }
    );
    assert.equal(linkCodeRes.status, 200);
    assert.match(linkCodeRes.body.code, /^[A-Z0-9]{6}$/);

    const mcUuid = "11111111-2222-3333-4444-555555555555";
    const syncRes = await requestJson<{ linked: boolean; userId: string; glaci: number }>(
      "POST",
      "/api/bridge/sync-player",
      {
        headers: { "X-Bridge-Secret": env.BRIDGE_SECRET },
        body: {
          mcUuid,
          mcUsername: playerAUsername,
          linkCode: linkCodeRes.body.code,
          online: true,
        },
      }
    );
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.body.linked, true);
    assert.equal(syncRes.body.userId, playerAId);

    const pullRes = await requestJson<{
      items: Array<{ id: string; itemId: string; quantity: number }>;
    }>("POST", "/api/bridge/vault-pull", {
      headers: { "X-Bridge-Secret": env.BRIDGE_SECRET },
      body: { mcUuid },
    });
    assert.equal(pullRes.status, 200);
    assert.equal(pullRes.body.items.length, 1);
    assert.equal(pullRes.body.items[0]?.itemId, "minereu_criolit");
    assert.equal(pullRes.body.items[0]?.quantity, 3);
  });

  test("Banca Nordului: deposit, withdraw & insufficient funds validation", async () => {
    const initial = await requestJson<{
      tier: number;
      tierName: string;
      balance: number;
      capacity: number;
      purseGlaci: number;
    }>("GET", "/api/bank", { token: playerAToken });
    assert.equal(initial.status, 200);
    assert.equal(initial.body.tier, 1);
    assert.equal(initial.body.tierName, "Seif Boreal");
    assert.equal(initial.body.balance, 0);
    assert.equal(initial.body.capacity, 50_000);

    const startPurse = initial.body.purseGlaci;

    // Deposit 500
    const dep = await requestJson<{ balance: number; purseGlaci: number }>(
      "POST",
      "/api/bank/deposit",
      { token: playerAToken, body: { amount: 500 } }
    );
    assert.equal(dep.status, 200);
    assert.equal(dep.body.balance, 500);
    assert.equal(dep.body.purseGlaci, startPurse - 500);

    // Deposit more than purse -> 409 INSUFFICIENT_FUNDS
    const depFail = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/bank/deposit",
      { token: playerAToken, body: { amount: 10_000_000 } }
    );
    assert.equal(depFail.status, 409);
    assert.equal(depFail.body.error.code, "INSUFFICIENT_FUNDS");

    // Withdraw 200
    const wd = await requestJson<{ balance: number; purseGlaci: number }>(
      "POST",
      "/api/bank/withdraw",
      { token: playerAToken, body: { amount: 200 } }
    );
    assert.equal(wd.status, 200);
    assert.equal(wd.body.balance, 300);
    assert.equal(wd.body.purseGlaci, startPurse - 300);

    // Withdraw more than bank balance -> 409 INSUFFICIENT_FUNDS
    const wdFail = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/bank/withdraw",
      { token: playerAToken, body: { amount: 999_999 } }
    );
    assert.equal(wdFail.status, 409);
    assert.equal(wdFail.body.error.code, "INSUFFICIENT_FUNDS");
  });

  test("Auctions: create auction, self-bid block, live bid & outbid refund", async () => {
    // Login seeded Owner (250,000 Glaci)
    const ownerLogin = await requestJson<{ accessToken: string }>("POST", "/api/auth/login", {
      body: { identifier: env.OWNER_BOOTSTRAP_USERNAME, password: env.OWNER_BOOTSTRAP_PASSWORD },
    });
    assert.equal(ownerLogin.status, 200);
    ownerToken = ownerLogin.body.accessToken;

    // Player A buys 2x cristal_bruma so they have ready vault stock to auction
    const buyForAuction = await requestJson("POST", "/api/exchange/instant-buy", {
      token: playerAToken,
      body: { itemId: "cristal_bruma", quantity: 2 },
    });
    assert.equal(buyForAuction.status, 200);

    // Create auction
    const created = await requestJson<{
      auction: {
        id: string;
        startingBid: number;
        currentBid: number;
        minNextBid: number;
        bidCount: number;
        status: string;
      };
    }>("POST", "/api/auctions", {
      token: playerAToken,
      body: {
        itemId: "cristal_bruma",
        quantity: 2,
        startingBid: 300,
        durationHours: 1,
      },
    });
    assert.equal(created.status, 201);
    const aucId = created.body.auction.id;
    assert.equal(created.body.auction.status, "active");
    assert.equal(created.body.auction.currentBid, 0);
    assert.equal(created.body.auction.minNextBid, 300);

    // Seller cannot bid on own auction
    const selfBid = await requestJson<{ error: { code: string } }>(
      "POST",
      `/api/auctions/${aucId}/bid`,
      { token: playerAToken, body: { amount: 300 } }
    );
    assert.equal(selfBid.status, 409);
    assert.equal(selfBid.body.error.code, "CONFLICT");

    // Bid below minNextBid is rejected
    const lowBid = await requestJson<{ error: { code: string } }>(
      "POST",
      `/api/auctions/${aucId}/bid`,
      { token: playerBToken, body: { amount: 250 } }
    );
    assert.equal(lowBid.status, 409);
    assert.equal(lowBid.body.error.code, "CONFLICT");

    // Player B bids 300 (starting purse = 2500 -> 2200)
    const bidB = await requestJson<{
      auction: { currentBid: number; minNextBid: number; bidCount: number; highestBidderUsername: string };
      purseGlaci: number;
    }>("POST", `/api/auctions/${aucId}/bid`, {
      token: playerBToken,
      body: { amount: 300 },
    });
    assert.equal(bidB.status, 200);
    assert.equal(bidB.body.auction.currentBid, 300);
    assert.equal(bidB.body.auction.minNextBid, 315); // ceil(300 * 1.05)
    assert.equal(bidB.body.auction.bidCount, 1);
    assert.equal(bidB.body.auction.highestBidderUsername, playerBUsername);
    assert.equal(bidB.body.purseGlaci, 2200);

    // Owner outbids Player B with 400
    const bidOwner = await requestJson<{
      auction: { currentBid: number; bidCount: number; highestBidderUsername: string };
    }>("POST", `/api/auctions/${aucId}/bid`, {
      token: ownerToken,
      body: { amount: 400 },
    });
    assert.equal(bidOwner.status, 200);
    assert.equal(bidOwner.body.auction.currentBid, 400);
    assert.equal(bidOwner.body.auction.bidCount, 2);
    assert.equal(bidOwner.body.auction.highestBidderUsername, env.OWNER_BOOTSTRAP_USERNAME);

    // Verify Player B received full 300 Glaci refund + ledger entry + notification
    const playerBMe = await requestJson<{ user: { glaci: number } }>("GET", "/api/me", {
      token: playerBToken,
    });
    assert.equal(playerBMe.status, 200);
    assert.equal(playerBMe.body.user.glaci, 2500);

    const playerBLedger = await requestJson<{
      entries: Array<{ kind: string; deltaGlaci: number; refId: string | null }>;
    }>("GET", "/api/me/ledger?limit=10", { token: playerBToken });
    assert.equal(playerBLedger.status, 200);
    const refundEntry = playerBLedger.body.entries.find(
      (e) => e.kind === "auction_refund" && e.refId === aucId
    );
    assert.ok(refundEntry, "Player B must have an auction_refund ledger entry");
    assert.equal(refundEntry.deltaGlaci, 300);

    const playerBNotifs = await requestJson<{
      notifications: Array<{ type: string }>;
    }>("GET", "/api/me/notifications?limit=10", { token: playerBToken });
    assert.equal(playerBNotifs.status, 200);
    assert.ok(
      playerBNotifs.body.notifications.some((n) => n.type === "auction_outbid"),
      "Player B must receive auction_outbid notification"
    );
  });

  test("Curierul Nordului: daily claim reward & 423 COOLDOWN_ACTIVE double-claim rejection", async () => {
    const meBefore = await requestJson<{ user: { glaci: number; shards: number } }>(
      "GET",
      "/api/me",
      { token: playerAToken }
    );
    assert.equal(meBefore.status, 200);

    const claim = await requestJson<{
      rewardGlaci: number;
      rewardShards: number;
      streakDays: number;
      nextClaimAt: string;
      purseGlaci: number;
    }>("POST", "/api/courier/daily", {
      token: playerAToken,
      body: {},
    });
    assert.equal(claim.status, 200);
    assert.equal(claim.body.streakDays, 1);
    assert.equal(claim.body.rewardGlaci, 625); // 500 + 1*125
    assert.equal(claim.body.rewardShards, 5);
    assert.equal(claim.body.purseGlaci, meBefore.body.user.glaci + 625);
    assert.ok(!Number.isNaN(Date.parse(claim.body.nextClaimAt)));

    // Immediate second claim on same UTC day -> 423 COOLDOWN_ACTIVE
    const doubleClaim = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/courier/daily",
      { token: playerAToken, body: {} }
    );
    assert.equal(doubleClaim.status, 423);
    assert.equal(doubleClaim.body.error.code, "COOLDOWN_ACTIVE");
  });

  test("Archon Council: candidate listing, voting & duplicate vote rejection", async () => {
    const initial = await requestJson<{
      cycleId: string;
      totalVotes: number;
      candidates: Array<{ id: string; votes: number; votedByMe: boolean }>;
    }>("GET", "/api/archon", { token: playerAToken });
    assert.equal(initial.status, 200);
    assert.equal(initial.body.cycleId, "2026-W52");
    assert.equal(initial.body.candidates.length, 5);
    assert.ok(initial.body.candidates.every((c) => c.votedByMe === false));

    const unauthVote = await requestJson<{ error: { code: string } }>("POST", "/api/archon/vote", {
      body: { candidateId: "cand_valeriu" },
    });
    assert.equal(unauthVote.status, 401);

    const voteRes = await requestJson<{
      cycleId: string;
      candidates: Array<{ id: string; votes: number; votedByMe: boolean }>;
    }>("POST", "/api/archon/vote", {
      token: playerAToken,
      body: { candidateId: "cand_valeriu" },
    });
    assert.equal(voteRes.status, 200);
    const valeriu = voteRes.body.candidates.find((c) => c.id === "cand_valeriu");
    assert.ok(valeriu);
    assert.equal(valeriu.votes, 1);
    assert.equal(valeriu.votedByMe, true);

    // Duplicate vote in same cycle -> 409 CONFLICT
    const dupVote = await requestJson<{ error: { code: string } }>("POST", "/api/archon/vote", {
      token: playerAToken,
      body: { candidateId: "cand_elena" },
    });
    assert.equal(dupVote.status, 409);
    assert.equal(dupVote.body.error.code, "CONFLICT");
  });

  test("Admin RBAC hierarchy & 1-click Event Launcher + Audit Log", async () => {
    // 1. Plain player cannot access admin overview or launch events
    const playerOverview = await requestJson<{ error: { code: string } }>(
      "GET",
      "/api/admin/overview",
      { token: playerAToken }
    );
    assert.equal(playerOverview.status, 403);
    assert.equal(playerOverview.body.error.code, "FORBIDDEN");

    const playerLaunch = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/admin/events/launch",
      {
        token: playerAToken,
        body: {
          type: "blizzard_surge",
          title: "Unauthorized Event",
          description: "Should fail",
          multiplier: 2,
          durationMinutes: 30,
        },
      }
    );
    assert.equal(playerLaunch.status, 403);
    assert.equal(playerLaunch.body.error.code, "FORBIDDEN");

    // 2. Owner cannot assign 'owner' role via API
    const promoteToOwner = await requestJson<{ error: { code: string } }>(
      "POST",
      `/api/admin/players/${playerBUsername}/action`,
      {
        token: ownerToken,
        body: { action: "set_role", role: "owner", reason: "Privilege escalation test" },
      }
    );
    assert.equal(promoteToOwner.status, 403);
    assert.equal(promoteToOwner.body.error.code, "FORBIDDEN");

    // 3. Owner promotes Player B to 'moderator'
    const promoteToMod = await requestJson<{ ok: boolean; user: { role: string } }>(
      "POST",
      `/api/admin/players/${playerBUsername}/action`,
      {
        token: ownerToken,
        body: { action: "set_role", role: "moderator", reason: "Promovare moderator QA" },
      }
    );
    assert.equal(promoteToMod.status, 200);
    assert.equal(promoteToMod.body.ok, true);
    assert.equal(promoteToMod.body.user.role, "moderator");

    // 4. Moderator can read /api/admin/overview (role >= helper)
    const modOverview = await requestJson<{ totalUsers: number; rconStatus: string }>(
      "GET",
      "/api/admin/overview",
      { token: playerBToken }
    );
    assert.equal(modOverview.status, 200);
    assert.ok(modOverview.body.totalUsers >= 3);
    assert.equal(modOverview.body.rconStatus, "mock");

    // 5. Moderator CANNOT launch events (requires admin) or grant_glaci or punish owner
    const modLaunch = await requestJson<{ error: { code: string } }>(
      "POST",
      "/api/admin/events/launch",
      {
        token: playerBToken,
        body: {
          type: "double_xp",
          title: "Mod Event Fail",
          description: "Should fail",
          multiplier: 2,
          durationMinutes: 30,
        },
      }
    );
    assert.equal(modLaunch.status, 403);

    const modGrant = await requestJson<{ error: { code: string } }>(
      "POST",
      `/api/admin/players/${playerAUsername}/action`,
      {
        token: playerBToken,
        body: { action: "grant_glaci", amount: 500, reason: "Unauthorized grant" },
      }
    );
    assert.equal(modGrant.status, 403);

    const modVsOwner = await requestJson<{ error: { code: string } }>(
      "POST",
      `/api/admin/players/${env.OWNER_BOOTSTRAP_USERNAME}/action`,
      {
        token: playerBToken,
        body: { action: "warn", reason: "Cannot warn superior role" },
      }
    );
    assert.equal(modVsOwner.status, 403);

    // 6. Owner launches 1-click live event
    const launched = await requestJson<{
      event: {
        id: string;
        type: string;
        title: string;
        multiplier: number;
        status: string;
        launchedBy: string;
      };
    }>("POST", "/api/admin/events/launch", {
      token: ownerToken,
      body: {
        type: "blizzard_surge",
        title: "Furtună Boreală 2x QA",
        description: "Test eveniment lansat din panoul Admin.",
        multiplier: 2,
        durationMinutes: 60,
      },
    });
    assert.equal(launched.status, 201);
    assert.equal(launched.body.event.status, "live");
    assert.equal(launched.body.event.multiplier, 2);
    assert.equal(launched.body.event.launchedBy, env.OWNER_BOOTSTRAP_USERNAME);

    const liveEvents = await requestJson<{ events: Array<{ id: string }> }>(
      "GET",
      "/api/events?status=live"
    );
    assert.equal(liveEvents.status, 200);
    assert.ok(liveEvents.body.events.some((e) => e.id === launched.body.event.id));

    // 7. Audit log records admin actions
    const audit = await requestJson<{ entries: Array<{ action: string; target: string }> }>(
      "GET",
      "/api/admin/audit?limit=20",
      { token: playerBToken }
    );
    assert.equal(audit.status, 200);
    assert.ok(audit.body.entries.some((a) => a.action === "launch_event"));
    assert.ok(audit.body.entries.some((a) => a.action === "player_set_role"));

    // 8. Logout invalidates active session token
    const logoutRes = await requestJson<{ ok: boolean }>("POST", "/api/auth/logout", {
      token: playerBToken,
      body: {},
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.ok, true);

    const afterLogoutMe = await requestJson<{ error: { code: string } }>("GET", "/api/me", {
      token: playerBToken,
    });
    assert.equal(afterLogoutMe.status, 401);
    assert.equal(afterLogoutMe.body.error.code, "UNAUTHORIZED");
  });
});
