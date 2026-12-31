# IceLegends SMP — Specificație Tehnică pentru Pluginul `IceLegendsCore` (Paper Java)

**Destinatar:** Agentul AI (Claude) responsabil de implementarea pluginului Paper Java **`IceLegendsCore`**  
**Scop:** Specificație completă și direct implementabilă pentru integrarea serverului Minecraft (`mc.ice4legends.com`) cu backend-ul panoului web IceLegends SMP.

---

## 1. Principii de Arhitectură & Reguli de Securitate Obligatorii

1. **Minecraft (`IceLegendsCore`) este sursa autoritativă de adevăr** pentru: soldurile de **Galbeni** (Wallet, Bank, Reserved), inventar, obiecte custom, clase RPG, puncte de abilitate, profesii, progres misiuni, temnițe, boși, rating PvP ELO, teritorii, morminte și telemetrie.
2. **Nu expuneți RCON la internet:** dacă RCON este folosit vreodată, acesta rămâne strict pe interfață privată (`127.0.0.1` sau VPN/VLAN intern). Integrarea principală se face exclusiv prin **HTTPS outbound** din `IceLegendsCore` către `/api/integration/v1/*`.
3. **Autentificare pe fiecare cerere outbound:**
   - Configurați în `config.yml` (fără a-l comite în git): `panel.baseUrl` (ex. `https://api.ice4legends.com`) și `panel.secret` (identic cu `ICELEGENDS_CORE_SECRET` din backend).
   - Trimiteți pe **fiecare** cerere HTTP:
     - `Authorization: Bearer <panel.secret>`
     - `X-IceLegends-Signature: sha256=<HMAC_SHA256_HEX_LOWERCASE(rawJsonBody, panel.secret)>`
     - `Content-Type: application/json`
4. **Confidențialitate absolută pentru Morminte (Private Graves):**
   - Coordonatele mormintelor (`world`, `x`, `y`, `z`) se trimit **doar** prin `eventType: "grave_created"` și nu se difuzează **niciodată** în chat global, în `activity`, în Discord sau către alți jucători.
5. **Reguli de produs nenegociabile:**
   - Moneda unică: **Galbeni**.
   - **Fără bancă de breaslă** (`guildBankEnabled = false`).
   - **Fără pariuri / gambling în PvP** (`pvpGamblingEnabled = false`).
   - **Zero Pay-to-Win:** toate cosmeticele sunt exclusiv decorative (`decorativeOnly = true`).
6. **Non-blocking pe firul principal Paper:** toate apelurile HTTP către API trebuie executate **asincron** (ex. `java.net.http.HttpClient` pe executor async), cu retry exponential backoff și coadă persistentă pentru evenimente critice (folosind același `eventId` la retry).

---

## 2. Endpoint-uri pe care `IceLegendsCore` Trebuie să le Apeleze

### A. Endpoint-uri **[IMPLEMENTATE în Panel Backend — Gata de Apelat Azi]**

| Metodă & Rută | Când se apelează | Scop |
|---|---|---|
| `POST /api/integration/v1/heartbeat` | La fiecare **30–60s** (timeout stale = 120s) și la `onDisable()` cu `online: false` | Raportează starea serverului, TPS/MSPT/CPU/RAM/disk/temp/chunks/entities/uptime, `capabilities` active și obiectul `season`. |
| `POST /api/integration/v1/events` | La producerea fiecărui eveniment din joc | Trimite evenimente deduplicate după `eventId` (UUID/ULID). |
| `POST /api/integration/v1/players/link-confirm` | Când jucătorul execută `/link <code>` | Confirmă asocierea `code` + `minecraftUuid` + `minecraftName`. |
| `POST /api/integration/v1/players/sync` | La join, quit, schimbare clasă/nivel/sold/profesii și periodic (ex. 5 min) pentru jucătorii online asociați | Actualizează snapshot-ul complet al jucătorului pe panou. |
| `POST /api/integration/v1/catalog/sync` | La pornirea serverului (`onEnable`) și după `/icelegends reload` | Publică snapshot-ul cataloagelor active (`catalogVersion`, `items`, `classes`, `professions`, `quests`, `dungeons`, `bosses`, `shops`). |

### B. Endpoint-uri **[PROPUSE / Necesită Coordonare v1.1 pentru Sincronizare Bidirecțională]**

Următoarele endpoint-uri **nu sunt încă expuse** în `api/src/integration.ts`, dar vor fi necesare pentru a închide buclele Web -> Minecraft și sincronizarea entităților secundare:
- `GET /api/integration/v1/pending-actions` & `POST /api/integration/v1/pending-actions/:id/ack` — pentru ca pluginul să preia: (1) livrările `pending` din `deliveries` (achiziții piață + `/vault/claim`), (2) cererile `POST /api/daily`, (3) cererile `POST /api/rpg/dungeons/enter`, (4) mesajele de chat `source = 'web'` pentru bridge Web -> Minecraft.
- `POST /api/integration/v1/economy/sync` — pentru sincronizarea `market_items`, `auctions`, `trades`, `bank_transactions`.
- `POST /api/integration/v1/guilds/sync` — pentru sincronizarea `clans`, `guild_members`, `guild_invites`, `territories`.
- `POST /api/integration/v1/pvp/sync` — pentru sincronizarea `pvp_ratings` și `pvp_matches`.
- `GET /api/integration/v1/content/:domain/latest` — pentru descărcarea și validarea versiunilor publicate din `content_versions` înainte de a raporta `capabilities.contentPublish: true`.

---

## 3. Contractul Exact al Evenimentelor (`POST /api/integration/v1/events`)

Toate evenimentele folosesc wrapper-ul:
```json
{
  "eventId": "uuid-sau-ulid-unic-max-128",
  "eventType": "<tip_eveniment>",
  "payload": { }
}
```

### Tipuri implementate în backend (`integrationEventSchema`):

1. **`chat_bridge`**
   ```json
   {
     "username": "FrostKnight",
     "role": "player",
     "text": "Mesaj max 300 caractere",
     "channel": "global",
     "guildId": null
   }
   ```
   *(Backend-ul stochează mesajul cu `source = 'minecraft'` și îl difuzează live prin WebSocket.)*

2. **`world_event`**
   ```json
   {
     "id": "evt-furtuna-20261230",
     "name": "Furtuna Cristalelor",
     "type": "minerit",
     "description": "Noduri temporare de cristal au apărut în zona arctică.",
     "status": "active",
     "startsAt": "2026-12-30T18:00:00.000Z",
     "endsAt": "2026-12-30T19:00:00.000Z"
   }
   ```

3. **`grave_created`** *(STRICT PRIVAT)*
   ```json
   {
     "graveId": "grave-9f81c2",
     "minecraftUuid": "550e8400-e29b-41d4-a716-446655440000",
     "world": "world",
     "x": -245,
     "y": 68,
     "z": 1120,
     "itemCount": 27,
     "expiresAt": "2026-12-30T19:30:00.000Z"
   }
   ```

4. **`grave_recovered`**
   ```json
   { "graveId": "grave-9f81c2" }
   ```

5. **`boss_kill`**
   ```json
   {
     "bossId": "dragonul-de-bazalt",
     "bossName": "Dragonul de Bazalt",
     "playerName": "FrostKnight",
     "minecraftUuid": "550e8400-e29b-41d4-a716-446655440000"
   }
   ```

6. **`dungeon_clear`**
   ```json
   {
     "dungeonId": "glacial-citadel",
     "dungeonName": "Citadela Glacială",
     "playerName": "FrostKnight",
     "minecraftUuid": "550e8400-e29b-41d4-a716-446655440000"
   }
   ```

7. **`delivery_update`**
   ```json
   {
     "deliveryId": "deliv-1029",
     "status": "delivered"
   }
   ```
   *(Valori recomandate pentru `status`: `pending`, `delivering`, `delivered`, `failed`, `refunded`.)*

8. **`activity`**
   ```json
   { "text": "FrostKnight a atins nivelul 20!" }
   ```

---

## 4. Modele de Date & Identificatori Canonici (`api/src/catalog.ts`)

`IceLegendsCore` trebuie să folosească exact acești identificatori pentru compatibilitate imediată cu panoul:

### 4.1 Rarități Obiecte (7 niveluri)
| `id` | Etichetă (`ro-RO`) | Ordine | Culoare Hex |
|---|---|:---:|---|
| `common` | Comun | 1 | `#9ca3af` |
| `uncommon` | Neobișnuit | 2 | `#22c55e` |
| `rare` | Rar | 3 | `#3b82f6` |
| `epic` | Epic | 4 | `#a855f7` |
| `legendary` | Legendar | 5 | `#f59e0b` |
| `mythic` | Mitic | 6 | `#ef4444` |
| `glacial_relic` | Relicvă Glaciară | 7 | `#38bdf8` |

*(Pentru obiecte custom, folosiți ID-uri stabile snake_case, ex. `sabie_runica_nord`, și `mcItem` conform `^[a-z0-9_]{1,48}$` pentru item-ul vanilla suport.)*

### 4.2 Clase RPG (5 clase), Statistici & Abilități
- **ID-uri clase (`RPG_CLASS_IDS`):** `warden` (Gardian Glaciar — Tank), `berserker` (Berserker de Jar — Melee DPS), `mage` (Mag al Gheții — Magic DPS), `ranger` (Vânător din Umbre — Ranged DPS), `alchemist` (Alchimist Nordic — Support).
- **Statistici (`stats` în `players/sync`):** `{ hp, defense, strength, critChance, mana, speed }` (toate `number`).
- **Abilități (rang `1..5`, 4 abilități/clasă: 2 `active`, 1 `passive`, 1 `ultimate`):**
  - `warden`: `frost-bulwark`, `permafrost-slam`, `cryo-aegis`, `fortress-of-winter`
  - `berserker`: `molten-cleave`, `ash-leap`, `bloodlust-surge`, `inferno-execution`
  - `mage`: `ice-lance`, `blink-step`, `arcane-tempest`, `blizzard-nova`
  - `ranger`: `piercing-volley`, `frost-trap`, `phantom-arrow`, `eclipse-barrage`
  - `alchemist`: `healing-elixir`, `frost-vial`, `philosophers-aura`, `sanctuary-brew`
- **Arbore de abilități (`skillTree`):** 6 noduri per clasă (1 root `core`, 2 ramuri de specializare cu câte 2 noduri, 1 nod `ultimate`).

### 4.3 Profesii (6 profesii, maxim 2 active simultan)
- **ID-uri:** `miner`, `fierar`, `herbalist`, `alchimist`, `tamplar`, `bucatar`.
- **Format `professions` în `players/sync`:**
  ```json
  {
    "active": [
      { "id": "miner", "level": 12, "xp": 340 },
      { "id": "fierar", "level": 8, "xp": 90 }
    ],
    "archived": [
      { "id": "herbalist", "level": 5, "xp": 0 }
    ],
    "switchCooldownEndsAt": "2027-01-02T10:00:00.000Z"
  }
  ```
- **Regulă:** Pluginul impune maxim 2 profesii active; la schimbare, progresul vechi se arhivează și se aplică cooldown.

### 4.4 Economie (Galbeni), Piețe, Seif vs. Livrări
- **Solduri sincronizate per jucător:** `coins` (Wallet), `bankCoins` (Bank), `reservedCoins` (Reserved pentru achiziții web în curs).
- **NPC Shops vs. Player Marketplace:** `market_items` cu `is_player_listing = 0` (NPC) sau `1` (jucător), categorii `gear | resources | relics`.
- **Licitații (`auctions`):** `sellerName`, `itemName`, `rarity`, `currentBid`, `buyoutPrice`, `highestBidder`, `endsAt`, `status`.
- **Schimburi (`trades`):** loguri de trade jucător-jucător (`initiatorName`, `partnerName`, `summary`, `status`).
- **Seif (`vault_items`) vs. Livrări (`deliveries`):** Seiful păstrează obiecte nerevendicate; revendicarea mută obiectele în `deliveries` (`pending`) pentru livrare sigură în inventar prin `/claim` (cu verificare de sloturi libere în inventar pentru a preveni pierderea obiectelor).

### 4.5 Misiuni, Temnițe, Boși, Bresle, PvP, Teritorii, Sezoane, Cosmetice
- **Misiuni (`QUEST_CATALOG`):** 6 categorii — `main`, `daily`, `weekly`, `profession`, `guild`, `seasonal`.
- **Temnițe (`RPG_DUNGEONS`):** `frost-cavern` (normal), `obsidian-crypt` (eroic), `glacial-citadel` (eroic), `ember-throne` (mitic).
- **Bestiar Boși (`BOSS_BESTIARY`):** `yeti-de-cristal`, `cavalerul-de-cenusa`, `arhontele-boreal`, `dragonul-de-bazalt`.
- **Bresle (`clans`):** roluri `leader`, `officer`, `veteran`, `member`; XP și nivel; **fără bancă de breaslă**.
- **PvP Arena:** moduri `casual_1v1`, `ranked_1v1`, `casual_2v2`, `ranked_2v2`; rating ELO pornind de la `1000`, `wins`, `losses`, `streak`; **fără pariuri/mize**.
- **Teritorii (`territories`):** `id`, `name`, `guildId`, `guildName`, `world`, `chunkCount`, `status`.
- **Sezoane & Evenimente Mondiale:** `season` în heartbeat; `world_events` prin `eventType: "world_event"` (șabloane: `furtuna-cristalelor`, `invazia-ghetarului`, `targul-nordic`).
- **Cosmetice (`COSMETIC_CATALOG`):** sloturi `titlu`, `particule`, `mantie`, `rama_profil`, `efect_eliminare`; `decorativeOnly: true`, `p2w: false`.

### 4.6 Metrici de Monitorizare Server (`heartbeat`)
Trimiteți la 30–60s: `online`, `version`, `playersOnline`, `maxPlayers`, `tps`, `mspt`, `cpuUsage`, `ramUsedMb`, `ramMaxMb`, `diskUsagePct`, `temperatureC` (sau `null` dacă nu e disponibilă pe host), `loadedChunks`, `entityCount`, `uptimeSec`, `backupStatus`.

---

## 5. Comenzi Minecraft & UX Jucător Obligatorii

| Comandă | Permisiune | Comportament & Integrare |
|---|---|---|
| `/link <code>` | `icelegends.link` (toți jucătorii) | Validează formatul `^[A-Z0-9]{8}$`, trimite async `POST /api/integration/v1/players/link-confirm` cu UUID + nume Minecraft. Afișează mesaj clar în română la `200`, `404`, `409`, `410`. Imediat după succes, declanșează `POST /api/integration/v1/players/sync`. |
| `/claim` | `icelegends.claim` (toți jucătorii) | Verifică livrările `pending` ale jucătorului, verifică spațiul liber în inventar, acordă obiectele custom/vanilla și trimite `eventType: "delivery_update"` (`status: "delivered"`) + `players/sync` (eliberând `reservedCoins`). |
| `/grave` | `icelegends.grave` (toți jucătorii) | Afișează **doar jucătorului proprietar** lista mormintelor sale active și coordonatele (niciodată în chat public). |
| `/class`, `/skills`, `/professions` | `icelegends.rpg` | Deschid meniurile GUI in-game; la orice schimbare validată, apelează async `POST /api/integration/v1/players/sync`. |
| `/bal`, `/bank` | `icelegends.economy` | Afișează soldul în **Galbeni** (Portofel / Bancă / Rezervați) și declanșează sync la modificări. |
| `/icelegends sync` | `icelegends.admin` | Forțează un `heartbeat` + `catalog/sync` + `players/sync` pentru jucătorii online (util la depanare). |

---

## 6. Checklist de Pornire pentru `IceLegendsCore`

1. La `onEnable()`: încarcă `panel.baseUrl` și `panel.secret`; pornește scheduler-ul async de `heartbeat` (30s) cu `capabilities.syncing = true` până termină `catalog/sync`, apoi setează `syncing = false` și activează **doar** capabilitățile real implementate în plugin.
2. La `onDisable()`: trimite sincron (cu timeout scurt 2–3s) un ultim `heartbeat` cu `online: false` astfel încât panoul să afișeze imediat `Conexiune indisponibilă`.
3. Nu raportați `true` pentru o capabilitate (ex. `contentPublish`, `deliveries`, `economy`) până când modulul Java corespunzător nu este complet testat end-to-end cu backend-ul.
