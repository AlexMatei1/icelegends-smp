# IceLegends SMP — Contract API de Integrare Minecraft (`IceLegendsCore`)

Acest document definește contractul tehnic exact HTTP și WebSocket dintre backend-ul panoului web (`api/src/integration.ts`, `api/src/routes.ts`, `api/src/app.ts`) și pluginul Paper Java **`IceLegendsCore`**.

---

## 1. Convenții Generale & Statut de Implementare

- **Base URL Integrare:** `/api/integration/v1`
- **Content-Type:** `application/json; charset=utf-8` (limita corpului JSON: `128kb`)
- **Format Timp:** ISO-8601 UTC (ex. `2026-12-30T08:00:00.000Z`)
- **WebSocket public/client:** `/ws` (emite evenimente `{ type: "chat", message }` și `{ type: "broadcast", message }` către browserele conectate)

În acest document distingem explicit între:
- **[IMPLEMENTAT & VERIFICAT pe Panel Backend]** — rute, scheme Zod și tabele SQLite deja existente și testate în `api/src/`.
- **[PROPUS / ÎN AȘTEPTARE pe IceLegendsCore]** — apeluri outbound din plugin, callback-uri opționale din backend spre plugin sau extensii viitoare.

---

## 2. Autentificare (`requireIntegrationAuth`) — **[IMPLEMENTAT & VERIFICAT]**

Toate rutele sub `/api/integration/v1/*` necesită configurarea variabilei de mediu `ICELEGENDS_CORE_SECRET` pe backend. Dacă lipsește, serverul răspunde cu **`503 Service Unavailable`**:
```json
{ "error": "Integrarea IceLegendsCore nu este configurată pe serverul API." }
```

Pluginul se poate autentifica prin oricare dintre următoarele două mecanisme (verificate constant-time cu `crypto.timingSafeEqual`):

1. **Bearer Token:**
   ```http
   Authorization: Bearer <ICELEGENDS_CORE_SECRET>
   ```
2. **Semnătură HMAC-SHA256 peste corpul brut (`rawBody`):**
   ```http
   X-IceLegends-Signature: sha256=<hex_lowercase_hmac_sha256>
   ```
   *(Prefixul `sha256=` este opțional la verificare; semnătura se calculează cu `HMAC-SHA256(rawRequestBodyUtf8, ICELEGENDS_CORE_SECRET)`.)*

**Recomandare producție:** Trimiteți **ambele** headere (`Authorization: Bearer` + `X-IceLegends-Signature`) exclusiv peste HTTPS/TLS. Eșecul autentificării returnează **`401 Unauthorized`**:
```json
{ "error": "Autentificare IceLegendsCore invalidă." }
```

---

## 3. Endpoint-uri `/api/integration/v1/*` — **[IMPLEMENTAT & VERIFICAT]**

### 3.1 `POST /api/integration/v1/heartbeat`

Actualizează starea de sănătate, telemetria, capabilitățile și informațiile de sezon ale serverului Minecraft. Trebuie apelat periodic la **30–60 secunde** (pragul de expirare `stale` este **120 secunde**).

**Request JSON (`heartbeatSchema`):**
```json
{
  "online": true,
  "version": "Paper 1.21.4",
  "playersOnline": 42,
  "maxPlayers": 150,
  "tps": 19.95,
  "mspt": 14.2,
  "cpuUsage": 31.5,
  "ramUsedMb": 6144,
  "ramMaxMb": 16384,
  "diskUsagePct": 44.2,
  "temperatureC": 58.0,
  "loadedChunks": 4820,
  "entityCount": 1340,
  "uptimeSec": 86400,
  "backupStatus": "ok",
  "capabilities": {
    "economy": true,
    "rpg": true,
    "professions": true,
    "quests": true,
    "dungeons": true,
    "guilds": true,
    "chatBridge": true,
    "graves": true,
    "pvp": true,
    "deliveries": true,
    "contentPublish": false,
    "rcon": false,
    "telemetry": true,
    "syncing": false
  },
  "season": {
    "id": "season-1",
    "name": "Sezonul 1: Zorii Ghețarului",
    "endsAt": "2027-03-01T00:00:00.000Z"
  }
}
```

**Reguli Zod (`heartbeatSchema`):**
- `online`: `boolean` (**obligatoriu**)
- `version`: `string` max 64, nullable/optional
- `playersOnline`, `maxPlayers`: `int` `[0..100000]`, nullable/optional
- `tps`: `number` `[0..25]`, nullable/optional
- `mspt`: `number` `[0..5000]`, nullable/optional
- `cpuUsage`, `diskUsagePct`: `number` `[0..100]`, nullable/optional
- `ramUsedMb`, `ramMaxMb`, `loadedChunks`, `entityCount`, `uptimeSec`: `int >= 0`, nullable/optional
- `temperatureC`: `number` `[-50..150]`, nullable/optional
- `backupStatus`: `string` max 64, nullable/optional
- `capabilities`: `Record<string, boolean>` optional (cheile necunoscute sunt ignorate; cele lipsă devin `false`)
- `season`: `Record<string, unknown>` nullable/optional (dacă nu e trimis, `COALESCE` păstrează sezonul anterior)

**Response `200 OK`:**
```json
{
  "ok": true,
  "status": "connected",
  "statusLabel": "Conectat",
  "lastHeartbeatAt": "2026-12-30T08:00:00.000Z"
}
```

---

### 3.2 `POST /api/integration/v1/events`

Ingestie de evenimente din Minecraft cu **deduplicare atomică după `eventId`**.

**Request JSON (`integrationEventSchema`):**
```json
{
  "eventId": "evt_01J9X7K2M4P6Q8R0",
  "eventType": "chat_bridge",
  "payload": {
    "username": "FrostKnight",
    "role": "player",
    "text": "Salut din Minecraft!",
    "channel": "global",
    "guildId": null
  }
}
```

**Reguli Zod:**
- `eventId`: `string` trim, lungime `1..128` (**obligatoriu**, cheie primară în `integration_events`)
- `eventType`: enum strict:
  1. `chat_bridge` — inserează în `chat_messages` (`source = 'minecraft'`) și difuzează pe WebSocket (`/ws`) `{ type: "chat", message }`. Payload: `{ username, role?, text, channel?: "global"|"guild"|"private", guildId?: number }`.
  2. `world_event` — upsert în `world_events` + intrare în `activity`. Payload: `{ id?, name, type?, description?, status?, startsAt?, endsAt? }`.
  3. `grave_created` — inserează în `player_graves` (strict privat, nu se loghează în `activity` și nu se difuzează pe WS). Payload: `{ minecraftUuid, userId?, graveId?, world, x, y, z, itemCount, expiresAt? }`.
  4. `grave_recovered` — setează `recovered_at` pe `player_graves` după `external_id = payload.graveId`. Payload: `{ graveId }`.
  5. `boss_kill` — incrementează colecția `combat-bosses` pentru jucătorul identificat prin `minecraftUuid` + intrare în `activity`. Payload: `{ bossName, playerName, minecraftUuid? }`.
  6. `dungeon_clear` — incrementează colecția `combat-dungeons` pentru `minecraftUuid` + intrare în `activity`. Payload: `{ dungeonName, playerName, minecraftUuid? }`.
  7. `delivery_update` — actualizează `status` și `updated_at` în `deliveries` după `external_id = payload.deliveryId`. Payload: `{ deliveryId, status }`.
  8. `activity` — scrie în `activity` (`text` max 300 caractere). Payload: `{ text }`.
- `payload`: `Record<string, unknown>` (default `{}`)

**Response `200 OK`:**
```json
{
  "ok": true,
  "deduplicated": false,
  "eventId": "evt_01J9X7K2M4P6Q8R0"
}
```
*(La retrimiterea aceluiași `eventId`, backend-ul nu re-procesează evenimentul și returnează `deduplicated: true`.)*

---

### 3.3 `POST /api/integration/v1/players/sync`

Sincronizează snapshot-ul autoritativ al unui jucător din Minecraft către profilul web asociat prin `minecraftUuid`.

**Request JSON (`playerSyncSchema`):**
```json
{
  "minecraftUuid": "550e8400-e29b-41d4-a716-446655440000",
  "minecraftName": "FrostKnight",
  "level": 18,
  "xp": 420,
  "coins": 3450,
  "bankCoins": 12000,
  "reservedCoins": 0,
  "playtimeHours": 64,
  "online": true,
  "rpgClass": "warden",
  "skillPoints": 3,
  "stats": { "hp": 310, "defense": 145, "strength": 72, "critChance": 18, "mana": 160, "speed": 105 },
  "equipment": { "weapon": "sabie_runica_nord", "helmet": "casca_gheata_runica" },
  "professions": {
    "active": [
      { "id": "miner", "level": 12, "xp": 340 },
      { "id": "fierar", "level": 9, "xp": 120 }
    ],
    "archived": [],
    "switchCooldownEndsAt": null
  }
}
```

**Reguli Zod:**
- `minecraftUuid`: `string` `8..64` (**obligatoriu**)
- `minecraftName`: `string` `3..32`, optional
- `level`: `int` `1..1000`, optional
- `xp`, `coins`, `bankCoins`, `reservedCoins`, `playtimeHours`, `skillPoints`: `int >= 0`, optional
- `online`: `boolean`, optional
- `rpgClass`: `'warden' | 'berserker' | 'mage' | 'ranger' | 'alchemist'`, optional
- `stats`, `equipment`, `professions`: `Record<string, unknown> | null`, optional

**Răspunsuri:**
- `200 OK`: `{ "ok": true, "user": <UserDto> }`
- `404 Not Found`: `{ "error": "Nu există niciun cont web asociat cu acest UUID Minecraft." }`

---

### 3.4 `POST /api/integration/v1/players/link-confirm`

Finalizează asocierea contului după ce jucătorul a generat un cod în portal (`POST /api/account/minecraft-link/start`) și a rulat `/link <CODE>` în Minecraft.

**Request JSON (`linkConfirmSchema`):**
```json
{
  "code": "K7M9P2X4",
  "minecraftUuid": "550e8400-e29b-41d4-a716-446655440000",
  "minecraftName": "FrostKnight"
}
```

**Reguli Zod:**
- `code`: 8 caractere alfanumerice uppercase (`^[A-Z0-9]{8}$`, generat fără caractere ambigue `0, 1, I, O`)
- `minecraftUuid`: `string` `8..64`
- `minecraftName`: `^[a-zA-Z0-9_]{3,16}$`

**Răspunsuri:**
- `200 OK`: `{ "ok": true, "user": <UserDto> }`
- `404 Not Found`: cod negăsit
- `409 Conflict`: cod deja utilizat **sau** `minecraftUuid` deja asociat altui cont
- `410 Gone`: cod expirat (valabilitate: **10 minute**)

---

### 3.5 `POST /api/integration/v1/catalog/sync`

Salvează un snapshot versionat al cataloagelor din `IceLegendsCore` în tabelul `catalog_snapshots`.

**Request JSON (`catalogSyncSchema`):**
```json
{
  "catalogVersion": "2026.12.1",
  "items": [],
  "classes": [],
  "professions": [],
  "quests": [],
  "dungeons": [],
  "bosses": [],
  "shops": []
}
```

**Response `201 Created`:**
```json
{
  "ok": true,
  "snapshotId": 1,
  "catalogVersion": "2026.12.1",
  "syncedAt": "2026-12-30T08:00:00.000Z"
}
```

---

## 4. Semantică Idempotență & Deduplicare — **[IMPLEMENTAT & VERIFICAT]**

1. **Header `Idempotency-Key` (rute client -> API):**
   - Suportat pe `POST /api/market/buy`, `POST /api/rpg/class`, `POST /api/rpg/abilities/upgrade`.
   - Cheia este scopată intern ca `${userId ?? 'anon'}:${route}:${idempotencyKey}` (max 128 caractere) și persistată în `idempotency_keys (key, user_id, route, status_code, response_json, created_at)`.
   - Cererile repetate cu aceeași cheie returnează exact același status HTTP și corp JSON fără a re-executa tranzacția.
2. **Deduplicare `eventId` (`IceLegendsCore` -> API):**
   - `POST /api/integration/v1/events` verifică și inserează `eventId` în `integration_events` în interiorul unei tranzacții `BEGIN IMMEDIATE`.
   - Retry-urile de rețea din `IceLegendsCore` sunt sigure și idempotente.

---

## 5. Stări Cinstite de Fallback (`ro-RO`)

| Cod / Situație | Text Oficial UI | Semnificație |
|---|---|---|
| `unconfigured` | **Server neconfigurat** | `ICELEGENDS_CORE_SECRET` nu este setat în backend. |
| `disconnected` | **Conexiune indisponibilă** | Secret configurat, dar fără heartbeat sau `online: false`. |
| `syncing` | **Se sincronizează** | Serverul execută sincronizarea inițială (`capabilities.syncing: true`). |
| `stale` | **Date neactualizate** | Ultimul heartbeat are peste 120 de secunde; capabilitățile sunt dezactivate automat. |
| `!user.minecraftLinked` | **Cont Minecraft neasociat** | Utilizatorul web nu a finalizat `/link <code>` pe server. |
| HTTP `503` capability gate | **Funcționalitate indisponibilă momentan** | Capabilitatea necesară nu este raportată activă de `IceLegendsCore`. |

---

## 6. Extensii Propuse / În Așteptare pe `IceLegendsCore` — **[PROPUS / PENDING]**

Următoarele fluxuri necesită implementare pe partea pluginului Paper `IceLegendsCore` (și eventuale endpoint-uri de pull/webhook dedicate într-o iterație v1.1):

1. **Pull / Dispatch pentru coada de acțiuni web (`deliveries`, `daily`, `dungeons/enter`, `chat` web->MC):**
   - *Propus:* `GET /api/integration/v1/pending-actions` (long-poll sau polling la 5s) + `POST /api/integration/v1/pending-actions/:id/ack`, sau webhook securizat HMAC către un endpoint privat intern al pluginului.
2. **Sincronizare completă a entităților secundare:**
   - *Propus:* endpoint-uri batch `/api/integration/v1/economy/sync` (market_items, auctions, trades, bank_transactions), `/api/integration/v1/guilds/sync` (clans, guild_members, territories), `/api/integration/v1/pvp/sync` (pvp_ratings, pvp_matches).
3. **Publicare conținut din panou către `IceLegendsCore`:**
   - *Propus:* `GET /api/integration/v1/content/:domain/latest` prin care pluginul descarcă versiunea publicată din `content_versions` și validează/reîncarcă configurația înainte de a activa `capabilities.contentPublish: true`.
