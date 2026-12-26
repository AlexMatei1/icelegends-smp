# IceLegends SMP RPG v4 — Canonical Technical Specification

> 100% original Romanian Minecraft SMP RPG ecosystem. Currency: **Glaci** (coins, safe integer) & **Shards** (event tokens, safe integer). UI copy in Romanian; JSON/WS keys & enums in English (`camelCase` in JSON/WS, `snake_case` in SQLite).

## 0. Monorepo, Stack & Global Conventions

| App | Path | Stack |
| --- | --- | --- |
| Backend | `api/` | Node.js 22+ (`node:sqlite` `DatabaseSync`, WAL + FK), TS, Express 5, `ws`, `zod`, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `rcon-client` |
| Web | `web/` | React 19, TS, Vite, Tailwind CSS, `lucide-react` (Ice Aurora dark glassmorphism, inline SVG live price charts, WS live feed) |
| Mobile | `app/` | Flutter iOS-first (Cupertino + Ice Aurora, Riverpod, Dio, `flutter_secure_storage`, `fl_chart`, `web_socket_channel`, `cached_network_image`, `google_fonts`) |

- **Base URL & Health**: `http://localhost:4000` (REST `/api/*`, WS `/ws/live`). `GET /api/health` → `{ ok: true, version: "4.0.0", ts: string }`.
- **Auth**: `Authorization: Bearer <accessToken>` (JWT HS256, 15m TTL, `{ sub, username, role, sid }`). Opaque `refreshToken` (32-byte random hex, 30d TTL, SHA-256 hashed in DB, rotated on every refresh). Skript Bridge uses `X-Bridge-Secret`.
- **Primitives**: All timestamps are ISO-8601 UTC strings (`2026-12-26T12:00:00.000Z`). All currency/count fields are safe non-negative integers (`0..9_000_000_000_000`, never floats). `change24hPct` is rounded to 2 decimals.
- **Error Envelope** (every 4xx/5xx): `{ "error": { "code": ErrorCode, "message": string, "details"?: Record<string, string[]> } }`
  Codes: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `INSUFFICIENT_FUNDS` (409), `COOLDOWN_ACTIVE` (423), `LOCKED` (423), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500), `BRIDGE_UNAVAILABLE` (503).
- **Ice Aurora Tokens** (`web/` + `app/`): bg `#050914`, surface `#0B1224CC`, border `#38BDF82E`, frost `#7DD3FC`, auroraCyan `#22D3EE`, auroraViolet `#818CF8`, glacialMint `#34D399`, emberWarn `#FBBF24`, crimson `#FB7185`, text `#F1F5F9`, muted `#94A3B8`. Fonts: `Space Grotesk`/`Inter` + `JetBrains Mono` (numerals).
- **RBAC Hierarchy**: `player (0) < helper (1) < moderator (2) < admin (3) < owner (4)`.
- **Enums**:
  - `Role`: `"player" | "helper" | "moderator" | "admin" | "owner"`
  - `Rarity`: `"common" | "frost" | "rare" | "mythic" | "glacial"`
  - `ItemCategory`: `"ore" | "relic" | "essence" | "gear" | "consumable"`
  - `AuctionStatus`: `"active" | "sold" | "expired" | "cancelled"`
  - `VaultStatus`: `"ready" | "queued_mc" | "claimed"`
  - `HuntTier`: `"t1" | "t2" | "t3" | "t4"` · `WarStatus`: `"pending" | "active" | "completed" | "declined"`
  - `TicketStatus`: `"open" | "in_progress" | "resolved" | "dismissed"` · `TicketCategory`: `"bug" | "report" | "appeal" | "economy" | "other"`
  - `ChatChannel`: `"global" | "trade" | "clan" | "staff"` · `EventType`: `"blizzard_surge" | "double_xp" | "frost_boss" | "market_frenzy" | "blood_moon"`

---

## 1. Exact JSON Shapes

```ts
export interface UserSummary {
  id: string; username: string; displayName: string; role: Role; mcUuid: string | null;
  avatarUrl: string | null; bio: string; title: string; // username: ^[A-Za-z0-9_]{3,16}$, bio <= 200
  level: number; xp: number; xpNext: number; glaci: number; shards: number; reputation: number;
  clanId: string | null; clanTag: string | null; online: boolean;
  mutedUntil: string | null; bannedUntil: string | null;
  streakDays: number; lastDailyAt: string | null; createdAt: string;
}

export interface ExchangeItem {
  itemId: string; name: string; category: ItemCategory; rarity: Rarity; iconKey: string;
  buyPrice: number; sellPrice: number; // instant unit prices (Glaci), sellPrice <= buyPrice
  volume24h: number; liquidity: number; change24hPct: number;
  stockHeld: number; // caller's vault "ready" quantity (0 when unauthenticated)
  updatedAt: string;
}

export interface PricePoint { ts: string; buyPrice: number; sellPrice: number; volume: number; }

export interface Auction {
  id: string; sellerId: string; sellerUsername: string;
  itemId: string; itemName: string; rarity: Rarity; quantity: number;
  startingBid: number; currentBid: number; minNextBid: number; // max(startingBid, ceil(currentBid*1.05))
  bidCount: number; highestBidderId: string | null; highestBidderUsername: string | null;
  status: AuctionStatus; endsAt: string; createdAt: string; // +60s anti-snipe if bid <60s from end
}

export interface BankStatus {
  tier: number; tierName: string; // tiers 1..5, e.g. "Seif Boreal"
  balance: number; capacity: number; interestRatePct: number; // per 24h cycle
  pendingInterest: number; lastInterestAt: string; nextInterestAt: string;
  upgradeCost: number | null; purseGlaci: number; // upgradeCost null at tier 5
}

export interface VaultItem {
  id: string; itemId: string; itemName: string; category: ItemCategory; rarity: Rarity; quantity: number;
  source: "exchange" | "auction" | "extractor" | "hunt" | "event" | "courier" | "admin";
  status: VaultStatus; createdAt: string; claimedAt: string | null;
}

export interface Extractor {
  id: string; slotIndex: number; name: string; itemId: string; itemName: string; // slot 1..6
  level: number; ratePerHour: number; storedQty: number; maxStorage: number; // level 1..10
  fuelSecondsRemaining: number; maxFuelSeconds: number; fuelCostPerRefill: number;
  upgradeCost: number | null; lastCalculatedAt: string; // upgradeCost null at level 10
}

export interface FrostHunt {
  id: string; code: "frost_wolf" | "glacier_golem" | "aurora_wyrm" | "arch_lich"; name: string;
  tier: HuntTier; recommendedLevel: number; entryCostGlaci: number; durationSeconds: number;
  minRewardGlaci: number; maxRewardGlaci: number; rewardXp: number;
  lootPreview: { itemId: string; itemName: string; rarity: Rarity; dropPct: number }[];
  activeRun: { runId: string; startedAt: string; completesAt: string; outcome: "pending" | "victory" | "defeat" } | null;
}

export interface ArchonCandidate {
  id: string; cycleId: string; name: string; title: string; // cycleId e.g. "2026-W52"
  perkTitle: string; perkDescription: string;
  perkCode: "mining_boost" | "xp_surge" | "bank_yield" | "hunt_luck";
  votes: number; votePct: number; votedByMe: boolean;
}

export interface ServerEvent {
  id: string; type: EventType; title: string; description: string; multiplier: number;
  status: "scheduled" | "live" | "ended"; startsAt: string; endsAt: string;
  rsvpCount: number; rsvpedByMe: boolean; launchedBy: string;
}

export interface Clan {
  id: string; name: string; tag: string; description: string; // name 3..24, tag 2..5 [A-Z0-9]
  leaderId: string; leaderUsername: string; memberCount: number; maxMembers: number;
  level: number; treasuryGlaci: number; warWins: number; warLosses: number; rating: number; createdAt: string;
}

export interface War {
  id: string; attackerClanId: string; attackerTag: string; attackerName: string;
  defenderClanId: string; defenderTag: string; defenderName: string;
  wagerGlaci: number; status: WarStatus; attackerScore: number; defenderScore: number;
  winnerClanId: string | null; startsAt: string | null; endsAt: string | null; createdAt: string;
}

export interface Bounty {
  id: string; creatorId: string; creatorUsername: string; targetUsername: string;
  rewardGlaci: number; reason: string; status: "open" | "claimed" | "expired"; // reason <= 120
  claimedByUsername: string | null; expiresAt: string; createdAt: string;
}

export interface ChatMessage {
  id: string; channel: ChatChannel; senderId: string; senderUsername: string; senderRole: Role;
  clanTag: string | null; content: string; createdAt: string; // content 1..280 plain text
}

export interface ModerationTicket {
  id: string; reporterId: string; reporterUsername: string; targetUsername: string | null;
  category: TicketCategory; subject: string; description: string; status: TicketStatus;
  resolutionNote: string | null; assignedToUsername: string | null; createdAt: string; updatedAt: string;
}

export interface AdminOverview {
  onlineWebUsers: number; totalUsers: number; linkedMcUsers: number;
  activeAuctions: number; openTickets: number; activeWars: number; liveEvents: ServerEvent[];
  economyCirculation: { totalPurse: number; totalBank: number; volume24h: number };
  rconStatus: "connected" | "mock" | "disconnected"; serverUptimeSec: number; updatedAt: string;
}
```

**Auxiliary response shapes**:
- `AuthResponse`: `{ accessToken: string, refreshToken: string, user: UserSummary }`
- `SessionItem`: `{ id: string, userAgent: string, ipPrefix: string, createdAt: string, lastUsedAt: string, current: boolean }`
- `NotificationItem`: `{ id: string, type: string, title: string, body: string, read: boolean, createdAt: string }`
- `LedgerEntry`: `{ id: string, kind: "exchange_buy" | "exchange_sell" | "auction_bid" | "auction_refund" | "auction_payout" | "bank_deposit" | "bank_withdraw" | "bank_interest" | "bank_upgrade" | "stock_trade" | "extractor" | "hunt" | "courier" | "bounty" | "war" | "admin" | "bridge", deltaGlaci: number, deltaShards: number, balanceAfter: number, refId: string | null, note: string, createdAt: string }`
- `CodexProfile`: `{ user: Omit<UserSummary, "glaci" | "shards" | "mutedUntil" | "bannedUntil">, stats: { huntsWon: number, auctionsWon: number, extractorsLevelSum: number, bankTier: number, tradeVolume: number, rank: number }, canGiveRep: boolean }`
- `Stock`: `{ symbol: "GLAC" | "BORE" | "CRYO" | "NORD", name: string, price: number, change24hPct: number, marketCap: number, history: PricePoint[] }`
- `StockHolding`: `{ symbol: string, name: string, shares: number, avgCost: number, currentPrice: number, value: number, unrealizedPnl: number }`
- `HuntParty`: `{ id: string, huntCode: string, leaderUsername: string, members: string[], maxSize: number, status: "recruiting" | "in_progress" }`
- `Announcement`: `{ id: string, title: string, body: string, severity: "info" | "warning" | "event", pinned: boolean, authorUsername: string, createdAt: string }`
- `AuditEntry`: `{ id: string, actorUsername: string, actorRole: Role, action: string, target: string, payload: Record<string, unknown>, createdAt: string }`
- `LeaderboardEntry`: `{ rank: number, username: string, displayName: string, role: Role, clanTag: string | null, metricValue: number, level: number }`

---

## 2. Exact REST API Routes

Auth: `Public` (no JWT), `Public*` (optional JWT; hydrates user flags like `stockHeld`, `canGiveRep`, `votedByMe`, `rsvpedByMe`), `User` (valid JWT), `Role(x)` (`>= x`), `Bridge` (`X-Bridge-Secret`). All bodies use `zod` `.strict()`.

### Auth & Accounts
| Method & Path | Auth | Request Body / Query | Response JSON |
| --- | --- | --- | --- |
| `POST /api/auth/register` | Public | `{ username, email, password (8..72) }` | `201 AuthResponse` |
| `POST /api/auth/login` | Public | `{ identifier (email\|username), password }` | `200 AuthResponse` |
| `POST /api/auth/refresh` | Public | `{ refreshToken }` | `200 AuthResponse` |
| `POST /api/auth/logout` | User | `{ refreshToken? }` | `200 { ok: true }` |
| `GET /api/me` | User | — | `200 { user: UserSummary }` |
| `PATCH /api/me/profile` | User | `{ displayName? (2..24), bio? (<=200), title? (<=32), avatarUrl? (https URL\|null) }` | `200 { user: UserSummary }` |
| `GET /api/me/sessions` | User | — | `200 { sessions: SessionItem[] }` |
| `GET /api/me/notifications` | User | `?unreadOnly=true\|false&limit=50` | `200 { notifications: NotificationItem[], unreadCount: number }` |
| `GET /api/me/ledger` | User | `?limit=50&before=<iso>` | `200 { entries: LedgerEntry[], nextCursor: string\|null }` |
| `GET /api/codex/:username` | Public* | — | `200 CodexProfile` |
| `POST /api/codex/:username/rep` | User | `{ note? (<=80) }` (24h cooldown, no self-rep) | `200 { targetUsername: string, reputation: number, cooldownEndsAt: string }` |

### Economy & Offline Vault
| Method & Path | Auth | Request Body / Query | Response JSON |
| --- | --- | --- | --- |
| `GET /api/exchange` | Public* | `?category=&q=` | `200 { items: ExchangeItem[], serverTs: string }` |
| `GET /api/exchange/:itemId/history` | Public | `?range=1h\|24h\|7d` (default `24h`) | `200 { itemId: string, range: string, points: PricePoint[] }` |
| `POST /api/exchange/instant-buy` | User | `{ itemId, quantity (1..10000), maxUnitPrice? }` | `200 { item: ExchangeItem, spentGlaci: number, purseGlaci: number, vaultItem: VaultItem }` |
| `POST /api/exchange/instant-sell` | User | `{ itemId, quantity (1..10000), minUnitPrice? }` | `200 { item: ExchangeItem, earnedGlaci: number, purseGlaci: number, remainingVaultQty: number }` |
| `GET /api/auctions` | Public | `?status=active&q=&sort=ending\|price\|newest` | `200 { auctions: Auction[] }` |
| `POST /api/auctions` | User | `{ itemId, quantity (1..1000), startingBid (1..1e9), durationHours (1\|6\|12\|24\|48) }` | `201 { auction: Auction }` (escrows vault item) |
| `POST /api/auctions/:id/bid` | User | `{ amount (int >= minNextBid) }` | `200 { auction: Auction, purseGlaci: number }` |
| `GET /api/bank` | User | — | `200 BankStatus` |
| `POST /api/bank/deposit` | User | `{ amount (int >= 1) }` | `200 BankStatus` |
| `POST /api/bank/withdraw` | User | `{ amount (int >= 1) }` | `200 BankStatus` |
| `POST /api/bank/claim-interest` | User | `{}` | `200 { claimedGlaci: number, bank: BankStatus }` |
| `POST /api/bank/upgrade` | User | `{}` | `200 { upgradedToTier: number, costGlaci: number, bank: BankStatus }` |
| `GET /api/stocks` | Public | — | `200 { stocks: Stock[], updatedAt: string }` |
| `GET /api/stocks/portfolio` | User | — | `200 { holdings: StockHolding[], totalValue: number, totalPnl: number, purseGlaci: number }` |
| `POST /api/stocks/trade` | User | `{ symbol: "GLAC"\|"BORE"\|"CRYO"\|"NORD", side: "buy"\|"sell", shares (1..10000) }` | `200 { holding: StockHolding\|null, executedPrice: number, deltaGlaci: number, purseGlaci: number }` |
| `GET /api/vault` | User | `?status=ready\|queued_mc\|claimed` | `200 { items: VaultItem[], readyCount: number }` |
| `POST /api/vault/claim-all` | User | `{}` | `200 { queuedCount: number, items: VaultItem[] }` (`ready` → `queued_mc`) |

### RPG Progression
| Method & Path | Auth | Request Body / Query | Response JSON |
| --- | --- | --- | --- |
| `GET /api/extractors` | User | — | `200 { extractors: Extractor[] }` |
| `POST /api/extractors/:id/collect` | User | `{}` | `200 { collectedQty: number, extractor: Extractor, vaultItem: VaultItem }` |
| `POST /api/extractors/:id/refuel` | User | `{}` | `200 { costGlaci: number, purseGlaci: number, extractor: Extractor }` |
| `POST /api/extractors/:id/upgrade` | User | `{}` | `200 { costGlaci: number, purseGlaci: number, extractor: Extractor }` |
| `GET /api/hunts` | User | — (settles expired `activeRun` server-side) | `200 { hunts: FrostHunt[] }` |
| `POST /api/hunts/start` | User | `{ huntCode, partyId? }` | `201 { hunt: FrostHunt, purseGlaci: number }` (timer settles + notifies) |
| `GET /api/hunts/parties` | User | `?huntCode=` | `200 { parties: HuntParty[] }` |
| `GET /api/archon` | Public* | — | `200 { cycleId: string, endsAt: string, totalVotes: number, currentArchon: string, candidates: ArchonCandidate[] }` |
| `POST /api/archon/vote` | User | `{ candidateId }` (1 vote/cycle) | `200 { cycleId: string, candidates: ArchonCandidate[] }` |
| `GET /api/events` | Public* | `?status=live\|scheduled\|ended` | `200 { events: ServerEvent[] }` |
| `POST /api/events/:id/rsvp` | User | `{}` (toggle RSVP) | `200 { event: ServerEvent }` |
| `POST /api/courier/daily` | User | `{}` (1/UTC day) | `200 { rewardGlaci: number, rewardShards: number, streakDays: number, nextClaimAt: string, purseGlaci: number }` |

### Community
| Method & Path | Auth | Request Body / Query | Response JSON |
| --- | --- | --- | --- |
| `GET /api/clans` | Public | `?q=` | `200 { clans: Clan[] }` |
| `POST /api/clans` | User | `{ name (3..24), tag (2..5 A-Z0-9), description? (<=160) }` (5000 Glaci) | `201 { clan: Clan, purseGlaci: number }` |
| `POST /api/clans/:id/join` | User | `{}` | `200 { clan: Clan }` |
| `POST /api/clans/leave` | User | `{}` (disbands if sole leader) | `200 { ok: true }` |
| `GET /api/wars` | Public | `?status=` | `200 { wars: War[] }` |
| `POST /api/wars/declare` | User | `{ defenderClanId, wagerGlaci (1000..500000) }` (leader, escrows treasury) | `201 { war: War }` |
| `POST /api/wars/:id/accept` | User | `{}` (defender leader, matches wager) | `200 { war: War }` |
| `GET /api/bounties` | Public | `?status=open` | `200 { bounties: Bounty[] }` |
| `POST /api/bounties` | User | `{ targetUsername, rewardGlaci (500..1e7), reason (<=120) }` (escrows Glaci) | `201 { bounty: Bounty, purseGlaci: number }` |
| `GET /api/chat` | Public* | `?channel=global\|trade\|clan\|staff&limit=60` (`clan`/`staff` gated) | `200 { messages: ChatMessage[] }` |
| `POST /api/chat` | User | `{ channel, content (1..280) }` (`staff` requires `>= helper`) | `201 { message: ChatMessage }` |
| `GET /api/announcements` | Public | `?limit=20` | `200 { announcements: Announcement[] }` |
| `GET /api/leaderboard` | Public | `?metric=glaci\|level\|reputation\|hunts&limit=50` | `200 { metric: string, entries: LeaderboardEntry[] }` |

### Admin Command Center
| Method & Path | Auth | Request Body / Query | Response JSON |
| --- | --- | --- | --- |
| `POST /api/tickets` | User | `{ category, subject (4..80), description (10..1000), targetUsername? }` | `201 { ticket: ModerationTicket }` |
| `GET /api/admin/overview` | Role(helper) | — | `200 AdminOverview` |
| `POST /api/admin/events/launch` | Role(admin) | `{ type, title (3..60), description (<=200), multiplier (1.1..5), durationMinutes (5..720) }` | `201 { event: ServerEvent }` |
| `GET /api/admin/tickets` | Role(helper) | `?status=` | `200 { tickets: ModerationTicket[] }` |
| `PATCH /api/admin/tickets/:id` | Role(helper) | `{ status, resolutionNote? (<=400) }` | `200 { ticket: ModerationTicket }` |
| `GET /api/admin/players/:username` | Role(helper) | — | `200 { user: UserSummary, ledger: LedgerEntry[], tickets: ModerationTicket[] }` |
| `POST /api/admin/players/:username/action` | Role(moderator) | `{ action: "warn"\|"mute"\|"unmute"\|"ban"\|"unban"\|"grant_glaci"\|"grant_shards"\|"set_role", reason (3..200), durationMinutes?, amount?, role? }` (`grant_*` require `>= admin`; `set_role` requires `owner`; never target `role >= caller.role`) | `200 { ok: true, user: UserSummary }` |
| `POST /api/admin/announcements` | Role(admin) | `{ title (3..80), body (5..1000), severity, pinned? }` | `201 { announcement: Announcement }` |
| `GET /api/admin/audit` | Role(moderator) | `?limit=100` | `200 { entries: AuditEntry[] }` |

### Skript Bridge (Minecraft Server ↔ API)
| Method & Path | Auth | Request Body | Response JSON |
| --- | --- | --- | --- |
| `POST /api/bridge/link-code` | User | `{}` | `200 { code: string, expiresAt: string }` (`[A-Z0-9]{6}`, 10m TTL) |
| `POST /api/bridge/sync-player` | Bridge | `{ mcUuid, mcUsername, linkCode?, level?, xp?, glaciDelta?, online }` | `200 { linked: boolean, userId: string\|null, glaci: number\|null }` |
| `POST /api/bridge/vault-pull` | Bridge | `{ mcUuid }` | `200 { items: { id: string, itemId: string, quantity: number }[] }` (`queued_mc` → `claimed`) |

---

## 3. Exact WebSocket Protocol (`/ws/live`)

- **Connect**: `ws://<host>:4000/ws/live?token=<accessToken>` OR header `Authorization: Bearer <accessToken>`. No token → anonymous read-only socket (public events only). Invalid/expired token → close `4401 Unauthorized`.
- **Envelope**: Every frame is `{ "type": string, "ts": string, "data": object }`. Heartbeat every `25s`; reconnect backoff `1s → 2s → 4s → max 30s`.

### Server → Client Events
| `type` | Scope | `data` Shape |
| --- | --- | --- |
| `connected` | Socket | `{ socketId: string, authenticated: boolean, userId: string\|null, role: Role\|null, serverVersion: "4.0.0" }` |
| `exchange_tick` | Public | `{ items: { itemId: string, buyPrice: number, sellPrice: number, change24hPct: number, volume24h: number }[] }` (10s + trades) |
| `auction_bid` | Public | `{ auctionId: string, currentBid: number, minNextBid: number, bidCount: number, highestBidderUsername: string, endsAt: string }` |
| `auction_sold` | Public | `{ auctionId: string, itemId: string, itemName: string, finalPrice: number, winnerUsername: string\|null, status: "sold"\|"expired" }` |
| `chat_message` | Channel | `ChatMessage` (`clan` → clan members only; `staff` → `role >= helper` only) |
| `event_launched` | Public | `{ event: ServerEvent }` |
| `notification` | User | `NotificationItem` (only matching `userId` sockets) |
| `console_out` | Admin | `{ commandId: string, command: string, output: string, mock: boolean }` (`role >= admin` only) |
| `console_error` | Admin | `{ commandId: string\|null, code: string, message: string }` |
| `pong` | Socket | `{ clientTs: string\|null }` (reply to `ping`) |

### Client → Server Commands
| `type` | Auth | `data` Shape | Behavior |
| --- | --- | --- | --- |
| `ping` | Any | `{ clientTs?: string }` | Replies with `pong` frame |
| `console_cmd` | `admin` / `owner` | `{ commandId: string, command: string (1..160) }` | Runs sanitized RCON cmd; emits `console_out`/`console_error` + `audit_logs` |

---

## 4. Security, Concurrency & Anti-Exploit Guarantees

1. **Deadlock-Free Async Locking**: Keyed mutex (`api/src/lib/locks.ts`) for `account:<userId>`, `auction:<auctionId>`, `clan:<clanId>`. Multi-key ops (auction bids, wars, grants) **sort lock keys lexicographically** before acquisition.
2. **SQLite Atomicity**: Single `DatabaseSync` with `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`. Every balance/item/vote/war/vault mutation runs in `BEGIN IMMEDIATE ... COMMIT` (rollback on throw) and inserts an immutable `ledger_entries` row. Unique constraints: `users.username` (NOCASE), `users.email` (NOCASE), `clans.name`, `clans.tag`, `archon_votes(cycle_id, user_id)`, `event_rsvps(event_id, user_id)`.
3. **Zero Client Trust & `zod` Strictness**: Every body/query/param validated with `.strict()` (rejects unknown fields, negative/float amounts, oversized strings). Prices, spreads, fees, cooldowns, interest, hunt RNG, and rewards computed solely on server (`maxUnitPrice`/`minUnitPrice` = slippage guards only).
4. **Auth & Session Hardening**: `bcryptjs` (cost 12). Refresh tokens stored as SHA-256 hashes; reuse of a rotated token revokes all sessions for that user. `helmet()`, strict `CORS_ORIGINS` allowlist, JSON body limit `64kb`.
5. **RBAC**: `requireRole(minRole)` checks live DB role & `bannedUntil`. Moderators cannot act on `role >= caller.role`. `staff` chat & admin WS fan-out re-verify socket role per send.
6. **Rate Limiting** (sliding window per IP + `userId`): `/api/auth/*` `10/min`, `/api/chat` `20/min`, `/api/exchange/instant-*` + `/api/auctions/*/bid` + `/api/stocks/trade` `60/min`, global `240/min`. Responds `429 RATE_LIMITED` + `Retry-After`.
7. **RCON Sanitization & Mock Fallback**: Rejects `\r`, `\n`, `;`, `|`, `&`, `` ` ``, `$`. Allowlist prefixes: `list`, `tps`, `say `, `tell `, `broadcast `, `time set `, `weather `, `save-all`, `whitelist list`, `icelegends ` (`owner` adds `kick `, `ban `, `pardon `, `give `). Hard-blocked: `op`, `deop`, `stop`, `restart`, `reload`, `execute`, `eval`. Offline/unset `RCON_HOST` returns simulated output with `mock: true`.
8. **Skript Bridge Verification**: `X-Bridge-Secret` validated via `crypto.timingSafeEqual` against `BRIDGE_SECRET` (min 24 chars in prod). `linkCode` is single-use and cleared atomically. `glaciDelta` rejects negative resulting balance.
9. **SQLi & XSS Safety**: Parameterized `?` prepared statements exclusively (zero string interpolation). User text rendered as plain text nodes in React/Flutter (never `dangerouslySetInnerHTML`).
