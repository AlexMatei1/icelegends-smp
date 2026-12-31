# IceLegends SMP — Arhitectura Sistemului

Acest document descrie arhitectura actuală a panoului web **IceLegends SMP** și frontiera de integrare cu serverul Paper Minecraft prin pluginul modular **`IceLegendsCore`**.

---

## 1. Vedere de Ansamblu (High-Level Architecture)

```mermaid
flowchart LR
  subgraph Client["Frontend Web (React 19 + Vite 6 + Tailwind v4)"]
    UI["SPA Portal IceLegends SMP\n(ro-RO, Europe/Bucharest)"]
    WSClient["Client WebSocket (/ws)"]
  end

  subgraph Backend["API Backend (Node >= 22.5, Express 5, TypeScript)"]
    API["REST API (/api/*)\nHelmet + CORS + Zod + RateLimit"]
    INT["Integration API (/api/integration/v1/*)\nBearer / HMAC-SHA256"]
    WSS["WebSocketServer (/ws)\nChat global & Broadcast"]
    RCON["RconService (opțional, allowlist)\nRCON_ALLOW_RAW=false implicit"]
    SQLite[("SQLite (node:sqlite)\nWAL + FK + Tranzacții")]
  end

  subgraph MC["Server Minecraft (Paper Java)"]
    CORE["Plugin IceLegendsCore\n(Sursă de adevăr autoritativă)"]
  end

  UI -- "HTTPS JSON + JWT" --> API
  WSClient <-- "WSS Events" --> WSS
  API --> SQLite
  INT --> SQLite
  INT -- "chat_bridge" --> WSS
  CORE -- "HTTPS POST + HMAC/Bearer\nHeartbeat, Events, Sync" --> INT
  RCON -. "TCP intern (doar privat)" .-> MC
```

### Componente și Stack Tehnic

| Strat | Tehnologii | Responsabilitate |
|---|---|---|
| **Web Frontend** (`web/`) | React `19.0.0`, Vite `6.2.0`, Tailwind CSS `4.1.4` (`@tailwindcss/vite`), TypeScript `5.7`, `lucide-react` | Portalul jucătorilor și consola staff, afișare cinstită a stărilor de integrare, formatare `ro-RO` și fus orar `Europe/Bucharest`. |
| **API Backend** (`api/`) | Node.js `>=22.5.0`, Express `5.1.0`, `node:sqlite` (`DatabaseSync`), `ws` `8.18.1`, `zod` `3.24.2`, `jsonwebtoken` `9.0.2`, `bcryptjs` `2.4.3`, `helmet` `8.1.0`, `rcon-client` `4.2.5` | Autentificare/RBAC, persistență locală (proiecție + audit + draft-uri), API public/player/staff, gateway securizat `/api/integration/v1/*`, WebSocket live. |
| **Server Minecraft** | Paper Java + Plugin **`IceLegendsCore`** (extern, în dezvoltare separată) | Autoritatea unică pentru economie (Galbeni), inventar/livrări, clase RPG, profesii, misiuni, temnițe, boși, PvP ELO, teritorii, morminte, telemetrie. |

---

## 2. Frontiera Modulară de Integrare (`IceLegendsCore`)

Panoul web tratează `IceLegendsCore` ca **sursă autoritativă de adevăr** pentru starea din joc. Baza de date SQLite a panoului păstrează:
1. **Stare proprie web:** conturi web (`users.password_hash`, `role`, `token_version`), token-uri revocate (`revoked_tokens`), coduri temporare de asociere (`minecraft_link_codes`), raportări moderare (`reports`), jurnal de audit (`audit_logs`), ciorne și versiuni de conținut (`content_drafts`, `content_versions`), chei de idempotență (`idempotency_keys`).
2. **Proiecție sincronizată din Minecraft:** telemetrie și capabilități (`integration_state`), snapshot-uri jucător (`users.coins`, `bank_coins`, `reserved_coins`, `level`, `xp`, `rpg_class`, `skill_points`, `stats_json`, `equipment_json`, `professions_json`, `online`, `last_sync_at`), evenimente deduplicate (`integration_events`), morminte private (`player_graves`), livrări (`deliveries`), evenimente mondiale (`world_events`), cataloage (`catalog_snapshots`), licitații/schimburi/teritorii/PvP.

### Mașina de Stări a Integrării (`IntegrationStatus`)

Calculată dinamic în `getIntegrationState()` (`api/src/integration.ts`) cu prag de expirare **`STALE_THRESHOLD_MS = 120_000` (120 secunde)**:

| Status Intern | Etichetă UI (`ro-RO`) | Condiție | Capabilități Active |
|---|---|---|---|
| `unconfigured` | `Server neconfigurat` | `ICELEGENDS_CORE_SECRET` nu este setat și nu există heartbeat | Toate `false` |
| `disconnected` | `Conexiune indisponibilă` | Secret setat dar fără heartbeat, sau ultimul heartbeat are `online: false` | Toate `false` |
| `syncing` | `Se sincronizează` | Heartbeat recent (`<= 120s`), `online: true`, `capabilities.syncing === true` | Raportate de plugin, dar rutele `requireCapability` cer `status === 'connected'` |
| `stale` | `Date neactualizate` | Ultimul heartbeat este mai vechi de 120 de secunde | Toate resetate la `false` |
| `connected` | `Conectat` | Heartbeat recent (`<= 120s`), `online: true`, `capabilities.syncing === false` | Exact cele raportate `true` de `IceLegendsCore` |

### Feature Flags & Capabilități (`GET /api/bootstrap`)

- **Feature flags fixe (reguli de produs):**
  - `currency: "Galbeni"` (moneda unică a serverului)
  - `guildBankEnabled: false` (banca de breaslă este dezactivată intenționat)
  - `pvpGamblingEnabled: false` (pariurile / jocurile de noroc PvP sunt strict interzise)
  - `cosmeticsDecorativeOnly: true` (cosmeticele sunt exclusiv decorative, zero Pay-to-Win)
  - `rawConsoleAllowed: boolean` (dictat de `RCON_ALLOW_RAW === 'true'`, implicit `false`)
- **Capabilități dinamice (`IntegrationCapabilities`):**
  `economy`, `rpg`, `professions`, `quests`, `dungeons`, `guilds`, `chatBridge`, `graves`, `pvp`, `deliveries`, `contentPublish`, `rcon`, `telemetry`, plus flag-ul tranzitoriu `syncing`.
- Rutele sensibile folosesc middleware-ul `requireCapability(db, secretConfigured, capability)` și returnează HTTP `503` cu mesajul standard:
  `Funcționalitate indisponibilă momentan — necesită integrarea IceLegendsCore.`

---

## 3. Matricea RBAC (`player`, `mod`, `admin`, `owner`)

Nivelurile ierarhice sunt definite în `ROLE_LEVEL` (`api/src/db.ts`): `player (0) < mod (1) < admin (2) < owner (3)`. Middleware-ul `auth.requireRole(minRole)` impune nivelul minim pe fiecare rută.

| Resursă / Acțiune | Public | `player` | `mod` | `admin` | `owner` |
|---|:---:|:---:|:---:|:---:|:---:|
| `GET /api/health`, `/bootstrap`, `/server`, `/market`, `/auctions`, `/trades`, `/bounties`, `/world/territories`, `/world/season`, `/world/events`, `/cosmetics` | Da | Da | Da | Da | Da |
| `GET /api/rpg`, `/professions`, `/quests`, `/dungeons`, `/bestiary`, `/achievements`, `/guilds`, `/pvp`, `/chat?channel=global` | Da (date publice) | Da (+ date personale) | Da | Da | Da |
| `POST /api/auth/logout`, `/logout-all`, `GET /api/me` | Nu | Da | Da | Da | Da |
| `POST /api/account/minecraft-link/start`, `DELETE /api/account/minecraft-link` | Nu | Da | Da | Da | Da |
| `GET /api/world/graves` (strict mormintele proprii) | Nu | Da | Da | Da | Da |
| `GET /api/vault`, `/deliveries`, `/bank`, `/rpg/profile` | Nu | Da | Da | Da | Da |
| `POST /api/chat` (`global`, `guild`, `private`), `POST /api/guilds`, `POST /api/reports` | Nu | Da | Da | Da | Da |
| `POST /api/daily`, `/market/buy`, `/vault/claim`, `/bounties`, `/rpg/class`, `/rpg/abilities/upgrade`, `/rpg/dungeons/enter` | Nu | Da* | Da* | Da* | Da* |
| `GET /api/admin/monitoring`, `/admin/stats`, `/admin/players`, `/admin/reports`, `POST /api/admin/reports/:id/resolve` | Nu | Nu | Da | Da | Da |
| `GET /api/admin/audit-logs`, `POST /api/admin/broadcast`, `POST /api/admin/console` | Nu | Nu | Nu | Da | Da |
| `GET/POST /api/admin/content/:domain*` (drafts, validate, publish*, versions) | Nu | Nu | Nu | Da | Da |
| `POST /api/admin/role` (schimbare roluri; nu își poate retrograda propriul rol `owner`) | Nu | Nu | Nu | Nu | Da |

*\*Necesită suplimentar ca respectiva capabilitate `IceLegendsCore` să fie activă (`connected` + capability `true`), altfel returnează `503`.*

---

## 4. Izolarea Mormintelor Private (Private Graves)

- **Tabel:** `player_graves (id, user_id, external_id, world, x, y, z, item_count, expires_at, recovered_at, created_at)` cu index `idx_graves_user_id`.
- **Ingestie:** exclusiv prin `POST /api/integration/v1/events` cu `eventType: "grave_created"` și `"grave_recovered"`.
- **Acces:** exclusiv prin `GET /api/world/graves` protejat de `auth.requireAuth`, filtrat hard-coded prin `WHERE user_id = ?` (`req.authUser.id`), cu răspuns marcat `{ privateOnly: true, graves: [...] }`.
- **Interdicții:** coordonatele `x, y, z` nu sunt transmise pe WebSocket, nu apar în `activity`, nu sunt expuse pe profiluri publice și nu sunt accesibile altor jucători.

---

## 5. Modelul de Autoritate Economică (Galbeni)

Moneda unică este **Galbeni**, împărțită în trei solduri per jucător în `users`:
- `coins` — portofel disponibil (Wallet)
- `bank_coins` — sold în bancă personală (Bank)
- `reserved_coins` — fonduri rezervate/blocate în tranzit pentru comenzi web (Reserved)

**Reguli de autoritate:**
1. **Minecraft (`IceLegendsCore`) este autoritatea finală** asupra soldurilor reale. `POST /api/integration/v1/players/sync` suprascrie proiecția web cu soldurile reale (`coins`, `bankCoins`, `reservedCoins`).
2. **Nicio generare de monedă în web:** panoul nu adaugă niciodată Galbeni direct. `POST /api/daily` doar confirmă preluarea cererii (`202 Accepted`) când `capabilities.economy === true`.
3. **Achiziții cu rezervare + livrare:** `POST /api/market/buy` (protejat de `capabilities.economy` și `Idempotency-Key`) mută atomically suma din `coins` în `reserved_coins` și creează un rând `pending` în `deliveries`. `IceLegendsCore` livrează obiectul în joc și trimite evenimentul `delivery_update` + sincronizarea finală de sold.
4. **Fără bancă de breaslă și fără pariuri PvP:** `bankEnabled: false` pe bresle și `gamblingEnabled: false, bettingEnabled: false` pe `/api/pvp`.

---

## 6. Fluxul de Conținut Administrativ (Draft → Validate → Publish → Versions)

Cele **10 domenii de conținut** (`CONTENT_DOMAINS` în `api/src/catalog.ts`):
`items`, `classes`, `professions`, `quests`, `dungeons`, `bosses`, `shops`, `events`, `seasons`, `cosmetics`.

```mermaid
stateDiagram-v2
  [*] --> draft: POST /api/admin/content/:domain/drafts
  draft --> validated: POST .../validate (schema validă)
  draft --> invalid: POST .../validate (erori Zod)
  invalid --> validated: Corectare + revalidare
  validated --> published: POST .../publish (doar dacă capabilities.contentPublish = true)
```

- **Draft & Validare:** funcționează oricând offline/online pentru `admin`/`owner`, salvând payload-ul JSON și erorile de validare în `content_drafts` (validare de bază curentă: `id` și `name` string >= 2 caractere).
- **Publicare:** blocată cu HTTP `503` și înregistrată ca `content_publish_blocked` în `audit_logs` cât timp `capabilities.contentPublish` nu este activ pe un server `connected`. Când este activă, creează o versiune imutabilă incrementată în `content_versions` (`version_number`) și marchează ciorna ca `published`.
- **Istoric versiuni:** consultabil prin `GET /api/admin/content/:domain/versions`.

---

## 7. Localizare, Timp și Bază de Date

- **Limbă:** Română (`ro-RO`) pentru toate mesajele de eroare, validări, etichete de stare și cataloage.
- **Timp & Fus orar:** Stocare în SQLite și transport API în format **ISO-8601 UTC** (`new Date().toISOString()`). Afișarea în interfața web se formatează pentru **`ro-RO`** și fusul orar **`Europe/Bucharest`**.
- **Persistență SQLite:** `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, tranzacții `BEGIN IMMEDIATE` prin `withTransaction()` pentru eliminarea race condition-urilor pe solduri, coduri de asociere și deduplicare.
