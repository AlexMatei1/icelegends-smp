<div align="center">

# ❄️ IceLegends SMP (v2 — iOS Edition)

**A custom Romanian Minecraft Survival SMP ecosystem**  
*iPhone Companion App (Flutter / iOS) · Node.js Web Panel & API · Custom Skript Engine · Docker Stack*

<br/>

[![Minecraft](https://img.shields.io/badge/PaperMC-26.1.2-62b447?style=for-the-badge&logo=minecraft&logoColor=white)](https://papermc.io)
[![iOS](https://img.shields.io/badge/iPhone-iOS_Flutter-000000?style=for-the-badge&logo=apple&logoColor=white)](https://flutter.dev)
[![Node.js](https://img.shields.io/badge/Node.js-20_Express-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docker.com)
[![Skript](https://img.shields.io/badge/Skript-2.15.3-7C3AED?style=for-the-badge)](https://skriptlang.org)

<br/>

🌐 **Minecraft Server:** `mc.ice4legends.com` &nbsp;|&nbsp; 🖥️ **Web Portal:** `https://mc.ice4legends.com/player`

</div>

---

## 📋 What's Inside

IceLegends SMP is a 4-part full-stack Minecraft project. For a complete deep-dive into how every component works and talks to each other, read **[`ARCHITECTURE.md`](ARCHITECTURE.md)**.

```
icelegends SMP/
├── 📱 app/                   iPhone (iOS) Flutter companion app (18 screens)
│   ├── ios/                  Xcode project, Info.plist, LaunchScreen, Assets
│   ├── lib/core/             API client (iOS Keychain), Auth, GoRouter, Ice Theme
│   ├── lib/features/         Dashboard, Profile, Missions, Bounties, Wars, Stocks, Shop, Clans, Admin…
│   ├── lib/shared/           Models & reusable widgets (IceCard, McItem, PlayerAvatar)
│   └── test/                 Unit tests
│
├── 🖥️  panel/                Node.js Express REST API + WebSocket Console + Web Portal
│   ├── server.js             REST API, SQLite (WAL), RCON bridge, WS console, cron jobs
│   ├── Dockerfile            Production non-root Node 20 Alpine image with HEALTHCHECK
│   └── public/player/        Unified web portal (HTML/CSS/JS)
│
├── 📜 skripts/smp/           45 custom Skript gameplay scripts (single-server Multiverse)
├── ⚙️  config/               Paper, Spigot & server.properties reference configs
├── 🧩 plugin-configs/        Active plugin configs (LuckPerms, EssentialsX, Quests, MythicMobs, etc.)
├── 🔧 scripts/               VPS setup, backup, LuckPerms & Paper update scripts
├── 🐳 docker-compose.yml     Full Docker stack (PaperMC, MariaDB, Panel, playit.gg, Cloudflare)
├── 📖 ARCHITECTURE.md        Full technical walkthrough of the codebase & v2 upgrades
├── ✅ CHECKLIST.md           Pre-launch & season security checklist
└── 📄 .env.example           Complete environment variables template
```

---

## 📱 iPhone (iOS) Companion App

Built with **Flutter**, **Riverpod**, **GoRouter**, and **iOS Keychain** (`flutter_secure_storage`), designed exclusively for iPhone with native swipe-back navigation, dark-ice aurora theme, and 120Hz ProMotion support.

### Features (18 Screens)
| Tab / Menu | Feature | Description |
|---|---|---|
| **Bottom Tabs** | Dashboard · Profile · Missions · Leaderboard · Menu | Live server status, 5-element skills radar, daily contracts, wealth/playtime rankings |
| **Economy & PvP** | Bounties · Stocks · Shop · Wars · Clans | Place bounties, trade player stocks, buy items, declare 24h wars, manage clans |
| **Community** | Social Feed · Announcements · Time Capsule · Vote · Ban Appeal | Friends & posts, staff news, scheduled in-game books, Safari vote links, ban appeals |
| **Staff Only** | Admin Panel | Live TPS/RAM, online player kick/ban, server broadcast, live WebSocket RCON console |

### Build & Run on iPhone / Simulator (macOS + Xcode)

```bash
cd app

# 1. Install Dart & iOS CocoaPods dependencies
flutter pub get
cd ios && pod install && cd ..

# 2. Run on iOS Simulator or connected iPhone
flutter run -d ios

# Optional: point to a local/staging backend
flutter run -d ios --dart-define=API_BASE_URL=http://localhost:3000

# 3. Open in Xcode for Signing, Bundle ID, and TestFlight / App Store archive
open ios/Runner.xcworkspace

# 4. Run unit tests
flutter test
```

> **Xcode Setup Note:** Open `app/ios/Runner.xcworkspace`, select the **Runner** target → **Signing & Capabilities**, choose your Apple Developer Team, and set your unique Bundle Identifier (e.g. `com.icelegends.smp`).

---

## 🐳 Server & Panel Stack (Docker)

```
iPhone App / Web Browser
        │  HTTPS + WSS
        ▼
  cloudflared (Cloudflare Tunnel)
        │
        ▼
  panel (Node.js 20 · SQLite WAL · Port 3000)
        │  RCON (25575) + Read-only data volume
        ▼
  mc (PaperMC 26.1.2 · 3GB G1GC · Multiverse Hub+SMP+Shop) ──► mc-mysql (MariaDB 10.11)
        ▲
        │  TCP/UDP 25565
  playit.gg Tunnel ◄── Minecraft Players
```

### Quick Start (VPS / Docker)

```bash
# 1. Configure secrets
cp .env.example .env
chmod 600 .env
nano .env   # Fill in ALL values (JWT_SECRET, RCON_PASSWORD, MYSQL_*, tokens)

# 2. Start the stack
docker compose up -d --build

# 3. Deploy Skript scripts to the server
cp skripts/smp/*.sk data/plugins/Skript/scripts/
docker exec mc rcon-cli "sk reload all"
```

---

## 🔑 Environment Variables

See [`.env.example`](.env.example) for the complete template. Key required variables:

| Variable | Required | Description |
|---|---|---|
| `PANEL_JWT_SECRET` | Yes | Random 32+ char hex secret for signing player/iOS JWTs |
| `PANEL_ADMIN_PASSWORD` | Yes | Initial admin password |
| `RCON_PASSWORD` | Yes | Internal RCON password (never expose port 25575) |
| `MYSQL_ROOT_PASSWORD` / `MYSQL_PASSWORD` | Yes | MariaDB credentials for LuckPerms |
| `ONLINE_MODE` | Yes | `true` (recommended) — set `false` only with an auth plugin |
| `PLAYIT_SECRET_KEY` | Yes | playit.gg tunnel secret for Minecraft traffic |
| `CLOUDFLARE_TUNNEL_TOKEN` | Yes | Cloudflare Tunnel token for `mc.ice4legends.com` |
| `OWNER_USERNAME` | Optional | Minecraft username auto-promoted to `owner` on panel boot |

---

## 🛡️ Security & v2 Cleanup Summary

This v2 reset cleaned up legacy multi-server Velocity leftovers and patched critical issues:
- **Removed dead/sensitive files:** Committed player userdata (`shared/`), legacy `velocity/`, duplicate `skripts/hub/` & `skripts/shop/`, stray Python patchers, legacy `panel/public/admin/`, and non-iOS Flutter platforms (`android/`, `linux/`, `windows/`, `macos/`, `web/`).
- **Patched Skript exploits:** 64× Auction House item dupe, infinite Ancient Debris/crop skill dupe, negative `/sell` quantity, freeze relog bypass, self-kill bounty exploit, Nether/End XP exclusion, and `variables.csv` disk thrashing.
- **Hardened Panel & Infra:** Fail-fast JWT validation, rate limiting, per-player mutexes (eliminating TOCTOU coin/stock/war double-spends), RCON injection validation, Paper 26.1.2 book component syntax, Stored XSS fixes, non-root Docker image, and re-enabled Paper watchdog (`MAX_TICK_TIME=60000`).
- **Upgraded iPhone App:** Fixed `crafatar.com` avatar typo, WS JSON injection, `Clan.fromJson` crash, `logout()` token ordering, `GoRouter` rebuild bug + `/admin` guard, `url_launcher` for Safari vote links, iOS Keychain storage, Romanian `timeago`, 120fps scrolling optimization, and working unit tests.

---

<div align="center">

**© 2025–2026 IceLegends / AlexMatei1**

</div>
