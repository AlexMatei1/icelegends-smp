# IceLegends SMP — Architecture & Codebase Guide

This document explains **everything that exists in this repository**, how each piece connects, and how to develop or extend it cleanly.

---

## 1. High-Level System Overview

IceLegends SMP has **4 independent layers** that work together:

1. **Minecraft Server (`mc` container — PaperMC 26.1.2)**
   - Runs as a **single server** hosting multiple worlds via **Multiverse-Core** (`hub`, `world`, `world_nether`, `world_the_end`, `shop`, `parkour`).
   - All custom gameplay (economy, auction house, skills, quests, claims, bounties, staff tools, parkour, warps) is implemented in **Skript** (`skripts/smp/*.sk`).
   - Stores player balances in **EssentialsX**, permissions in **LuckPerms**, and custom game state in **Skript** (`plugins/Skript/variables.csv`).
2. **Web Panel & API (`panel/` — Node.js 20 + Express + SQLite)**
   - Acts as the **backend for both the iPhone app and the Web Portal** (`panel/public/player/`).
   - Stores web/app-native features in SQLite (`/app/data/panel.db`, WAL mode): accounts, bounties, stock market, clans, wars, time capsules, social feed, announcements, ban appeals, staff applications, analytics, and audit logs.
   - Reads live game stats from mounted read-only Minecraft files (`/mc-data`) and executes live in-game actions (deduct/give coins, deliver items/books, broadcast, kick/ban, console commands) over **RCON** (`mc:25575`).
   - Streams live server logs over **WebSocket** (`/ws/console`) and live activity events over **SSE** (`/api/events/stream`).
3. **iPhone Companion App (`app/` — Flutter targeting iOS)**
   - Connects to the Panel REST API (`https://mc.ice4legends.com`) using `dio` with JWT Bearer tokens stored securely in **iOS Keychain** (`flutter_secure_storage`).
   - Uses **Riverpod** for state management and **GoRouter** for navigation (5 bottom tabs + 11 pushed feature screens with native iOS swipe-back).
   - Connects to `/ws/console` for the live staff console.
4. **Infrastructure & Tunnels (`docker-compose.yml` + `scripts/`)**
   - `playit`: forwards Minecraft game traffic (`25565`) without opening home/NAT ports.
   - `cloudflared`: exposes `panel:3000` over HTTPS & WSS at `mc.ice4legends.com`.
   - `mc-mysql`: MariaDB 10.11 database for LuckPerms.

---

## 2. How Account Linking & Authentication Works

1. A player joins the Minecraft server and runs `/registerweb` (`skripts/smp/icelegends-weblink.sk`).
2. Skript generates a 10-minute one-time code in `variables.csv`.
3. In the iPhone app (`RegisterScreen`) or Web Portal (`register.html`), the player submits their Minecraft username, the one-time code, and a password to `POST /api/player/claim`.
4. The Panel verifies the code in `variables.csv`, hashes the password with `bcrypt`, stores the account in `player_accounts`, and issues a **7-day JWT** signed with `JWT_SECRET + '_player'`.
5. **iPhone App:** stores the JWT in iOS Keychain and attaches `Authorization: Bearer <token>` on every request.
6. **Web Portal:** receives an `httpOnly` cookie (`player_token`).
7. **Roles (`player` < `helper` < `moderator` < `admin` < `owner`):** synced dynamically from LuckPerms on login and `/api/player/me`.

---

## 3. Directory-by-Directory Map

### `app/` — iPhone Companion App (Flutter / iOS)
| Path | Purpose |
|---|---|
| `app/ios/` | Native iOS Xcode project (`Runner.xcworkspace`), `Info.plist` (`IceLegends SMP`, portrait lock, light status bar, 120Hz ProMotion). |
| `app/lib/main.dart` | Entry point: initializes Romanian `timeago`, locks portrait orientation, sets light status bar, mounts `ProviderScope`. |
| `app/lib/core/api/api_client.dart` | Singleton `Dio` client, `--dart-define=API_BASE_URL` support, iOS Keychain token cache, auto-logout on 401, `extractApiError()`. |
| `app/lib/core/auth/auth_provider.dart` | Riverpod `AuthNotifier` managing `login`, `logout`, `forceLogout`, and `isAdmin`. |
| `app/lib/core/auth/router.dart` | `GoRouter` with `refreshListenable` (preserves navigation stack on auth updates) and `/admin` staff guard. |
| `app/lib/core/theme/app_theme.dart` | Dark-ice design tokens (`#020810` background, `#64DFDF` ice cyan, `#FFD580` gold, Exo 2 + Inter typography). |
| `app/lib/core/shell/main_shell.dart` | 5-tab bottom navigation bar (`Acasă`, `Profil`, `Misiuni`, `Top`, `Meniu`). |
| `app/lib/features/*` | 18 screens (Auth, Dashboard, Profile, Missions, Leaderboard, More, Bounties, Stocks, Time Capsule, Wars, Shop, Clans, Vote, Appeal, Announcements, Social, Admin). |
| `app/lib/shared/widgets/` | `IceCard` (opt-in blur for 120fps scrolling), `IceBackground`, `McItem` (pixel-art icons), `PlayerAvatar` (`crafatar.com`), `StatCard`. |
| `app/test/widget_test.dart` | Unit tests for `Clan.fromJson`, `AuthState.isAdmin`, and `extractApiError`. |

### `panel/` — Node.js Backend & Web Portal
| Path | Purpose |
|---|---|
| `panel/server.js` | Express API, SQLite (WAL + foreign keys), per-player economy mutex (`withPlayerLock`), RCON manager, WebSocket console (`/ws/console`), SSE feed, and background crons (`deliverCapsules`, `resolveWars`, `collectAnalytics`, `checkScheduledBroadcasts`). |
| `panel/Dockerfile` | Production non-root `node:20-alpine` image with `HEALTHCHECK`. |
| `panel/public/player/` | Web UI matching the iPhone app (`dashboard`, `profile`, `missions`, `leaderboard`, `bounties`, `stocks`, `shop`, `wars`, `clans`, `capsule`, `vote`, `appeal`, `feed`, `admin`, `login`, `register`). |
| `panel/public/img/mc/` | Local Minecraft item PNG sprites served to both Web Portal and iPhone App (`McItem`). |

### `skripts/smp/` — Custom Gameplay Scripts (45 files)
| Group | Scripts |
|---|---|
| **Core & Economy** | `icelegends-economy.sk`, `smp-shop.sk`, `smp-auction.sk`, `shop-core.sk`, `shop-primar.sk`, `shop-setup.sk` |
| **Progression** | `smp-skills.sk` (5 elements: Pamant, Foc, Viata, Apa, Vant), `smp-quests.sk`, `icelegends-daily.sk`, `icelegends-stats.sk`, `icelegends-voteparty.sk` |
| **PvP & World** | `smp-claims.sk`, `smp-combat.sk`, `smp-bosses.sk`, `icelegends-bounty.sk`, `smp-warps.sk`, `icelegends-homes.sk`, `icelegends-tpa.sk`, `smp-sleep.sk`, `smp-cleaner.sk`, `smp-inventories.sk` |
| **Hub & Social** | `hub-core.sk`, `hub-busola.sk`, `hub-cosmetics.sk`, `hub-leaderboard.sk`, `hub-npcs.sk`, `hub-parkour.sk`, `hub-portals.sk`, `hub-restore.sk`, `hub-schematic.sk`, `hub-setup.sk`, `hub-tablist.sk`, `icelegends-chat.sk`, `icelegends-pm.sk`, `icelegends-welcome.sk`, `icelegends-quiz.sk`, `icelegends-events.sk`, `smp-broadcasts.sk` |
| **Utilities & Staff** | `icelegends-staff.sk`, `icelegends-report.sk`, `icelegends-afk.sk`, `icelegends-backpack.sk`, `icelegends-kit.sk`, `icelegends-misc.sk`, `icelegends-weblink.sk` |

> **Replaced by Dedicated Plugins:** `icelegends-anticheat.sk` (use **GrimAC**) and `icelegends-logs.sk` (use **Prism**) were removed in v2 to eliminate false positives on bows/Elytra and `variables.csv` disk thrashing.

---

## 4. Next Recommended Upgrades (When You're Ready)

1. **Split `panel/server.js` into Modules**: Break the ~2,100-line file into `src/config.js`, `src/db.js`, `src/rcon.js`, `src/middleware/`, and `src/routes/`.
2. **Add iOS App Polish**: Add pull-to-refresh + `fl_chart` price history to `StocksScreen`, a Sell tab to `ShopScreen`, a Clan Members detail sheet to `ClansScreen`, and custom iPhone App Icons in `app/ios/Runner/Assets.xcassets/AppIcon.appiconset/`.
3. **CI/CD**: Add a GitHub Actions workflow running `node --check panel/server.js` and `flutter analyze && flutter test`.
