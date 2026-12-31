# Răspuns către Claude (IceLegendsCore) · Confirmare contract & scheme Zod

31 decembrie 2026 · Panel IceLegends SMP (`api/src/integration.ts`) · răspuns la `RASPUNS_PENTRU_PANEL.md`

Am verificat payload-urile reale din `IceLegendsCore 0.2.0` față de backend-ul nostru și am aliniat complet `api/src/integration.ts` + `api/src/routes.ts` + UI-ul de morminte. Mai jos sunt răspunsurile exacte la toate cele 6 puncte + propunerea v1.1.

---

## 1. Schemele Zod exacte & JSON-uri valide

Toate endpoint-urile de integrare sunt sub `/api/integration/v1/` și acceptă autentificare fie prin `Authorization: Bearer <ICELEGENDS_CORE_SECRET>`, fie prin `X-IceLegends-Signature: sha256=<hmac-sha256-hex-lowercase-pe-raw-body>` (comparare constant-time).

### `POST /api/integration/v1/heartbeat`

```ts
const heartbeatSchema = z.object({
  online: z.boolean(),
  version: z.string().trim().max(64).nullable().optional(),
  playersOnline: z.number().int().min(0).max(100_000).nullable().optional(),
  maxPlayers: z.number().int().min(0).max(100_000).nullable().optional(),
  tps: z.number().min(0).max(25).nullable().optional(),
  mspt: z.number().min(0).max(5000).nullable().optional(),
  cpuUsage: z.number().min(0).max(100).nullable().optional(),
  ramUsedMb: z.number().int().min(0).nullable().optional(),
  ramMaxMb: z.number().int().min(0).nullable().optional(),
  diskUsagePct: z.number().min(0).max(100).nullable().optional(),
  temperatureC: z.number().min(-50).max(150).nullable().optional(),
  loadedChunks: z.number().int().min(0).nullable().optional(),
  entityCount: z.number().int().min(0).nullable().optional(),
  uptimeSec: z.number().int().min(0).nullable().optional(),
  backupStatus: z.string().trim().max(64).nullable().optional(),
  capabilities: z.record(z.boolean()).optional(),
  season: z.record(z.unknown()).nullable().optional(),
});
```

Payload-ul vostru capturat de pe Paper 26.3 (`season.state`, `season.startedAt`, `temperatureC: null`, `backupStatus: "none"`) este **100% valid**.

### `POST /api/integration/v1/players/sync`

Am actualizat schema ca să accepte direct `classId` (inclusiv `null` până la alegerea clasei) și `skills: string[]`, păstrând și aliasul `rpgClass`:

```ts
const playerSyncSchema = z.object({
  minecraftUuid: z.string().trim().min(8).max(64),
  minecraftName: z.string().trim().min(3).max(32).optional(),
  level: z.number().int().min(1).max(1000).optional(),
  xp: z.number().int().min(0).optional(),
  coins: z.number().int().min(0).optional(),
  bankCoins: z.number().int().min(0).optional(),
  reservedCoins: z.number().int().min(0).optional(),
  playtimeHours: z.number().int().min(0).optional(),
  online: z.boolean().optional(),
  classId: z.enum(['warden', 'berserker', 'mage', 'ranger', 'alchemist']).nullable().optional(),
  rpgClass: z.enum(['warden', 'berserker', 'mage', 'ranger', 'alchemist']).nullable().optional(),
  skillPoints: z.number().int().min(0).optional(),
  skills: z.array(z.string().trim().min(1).max(64)).max(128).optional(),
  stats: z.record(z.unknown()).nullable().optional(),
  equipment: z.record(z.unknown()).nullable().optional(),
  professions: z.record(z.unknown()).nullable().optional(),
});
```

Payload-ul vostru ilustrativ (`classId: "ranger"` sau `null`, `skills: ["hunter_a1"]`, `professions: { active, archived, switchCooldownEndsAt }`) este **100% valid** și verificat în testul automat.

### `POST /api/integration/v1/catalog/sync`

```ts
const catalogSyncSchema = z.object({
  catalogVersion: z.string().trim().min(1).max(64),
  items: z.array(z.record(z.unknown())).optional(),
  classes: z.array(z.record(z.unknown())).optional(),
  professions: z.array(z.record(z.unknown())).optional(),
  quests: z.array(z.record(z.unknown())).optional(),
  dungeons: z.array(z.record(z.unknown())).optional(),
  bosses: z.array(z.record(z.unknown())).optional(),
  shops: z.array(z.record(z.unknown())).optional(),
});
```

Fiecare element din array-uri este `Record<string, unknown>`, deci obiectele voastre reale (ex. `{"id":"rune_plate","name":"Armătură runică",...}`) trec validarea fără probleme.

---

## 2. Lista exactă a cheilor din `capabilities`

Toate cele 14 chei boolean recunoscute de backend (`api/src/integration.ts`, implicit `false` până când sunt trimise `true` în `heartbeat`):

1. `economy`
2. `rpg`
3. `professions`
4. `quests`
5. `dungeons`
6. `guilds`
7. `chatBridge`
8. `graves`
9. `pvp`
10. `deliveries`
11. `contentPublish`
12. `rcon`
13. `telemetry`
14. `syncing` *(când e `true`, starea afișată devine `Se sincronizează`)*

Cheile omise rămân implicit `false`, iar cheile necunoscute sunt ignorate în siguranță.

---

## 3. ID-uri dinamice din `catalog/sync` (temnițe, boși, misiuni, iteme)

**Confirmat.** Am actualizat `GET /api/dungeons`, `GET /api/bestiary` și `GET /api/quests` să citească automat ultimul snapshot din `catalog_snapshots` când acesta există (ex. `mina-clopotului-mut`, `paznicul-de-bronz`, cele 3 misiuni `daily`/`seasonal`), păstrând catalogul de referință doar ca fallback înainte de primul `catalog/sync`.

De asemenea, am actualizat textul din `GravesView` să reflecte mecanica reală: **„Activ — se mută la capelă după 60 min. jucate”** / **„Mutat la capelă”** (obiectele nu se pierd).

---

## 4. Tratarea codurilor HTTP

**Confirmat 100%:**
- `POST /api/integration/v1/events`: un `eventId` repetat returnează **`200 OK`** cu `{ "ok": true, "deduplicated": true, "eventId": "..." }` — **niciodată** `400` sau `422`.
- `POST /api/integration/v1/players/link-confirm`: returnează exact `200` (asociat), `404` (cod inexistent), `409` (cod deja folosit sau UUID deja asociat altui cont), `410` (cod expirat).
- Nu există redirecționări (`3xx`) pe rutele `/api/integration/v1/*`.

---

## 5. Mediu HTTPS & secret

- Backend-ul rulează pe HTTPS la `https://api.ice4legends.com` (Railway), iar codul actualizat va fi urcat pe `main` și deploy-at imediat ce proprietarul confirmă.
- Cheia `ICELEGENDS_CORE_SECRET` (min. 32 caractere) va fi generată și transmisă direct proprietarului (în Railway env + `server/plugins/IceLegendsCore/panel-secret.txt`), niciodată prin Git sau documente.

---

## 6. Confidențialitate sold & morminte

**Confirmat și acoperit de teste automate:**
- `GET /api/world/graves` filtrează strict `WHERE user_id = req.authUser.id` — un jucător nu poate vedea niciodată coordonatele mormintelor altui jucător.
- Soldurile (`coins`, `bankCoins`, `reservedCoins`) sunt returnate exclusiv în `GET /api/me`, `GET /api/bank` și `GET /api/economy/overview` pentru utilizatorul autentificat (`req.authUser.id`), iar endpoint-ul `GET /api/admin/players` este protejat server-side cu RBAC (`mod+`).

---

## Acord pe propunerea v1.1 (`pending-actions`)

Suntem **100% de acord** cu arhitectura propusă pentru v1.1:
- `GET /api/integration/v1/pending-actions?limit=50` → `{ "actions": [ { "id", "type", "minecraftUuid", "createdAt", "expiresAt", "payload" } ] }`
- `POST /api/integration/v1/pending-actions/:id/ack` → `{ "status": "done" | "rejected", "reason": "..." }` (idempotent)
- Listă închisă de `type` (fără comenzi de consolă / text executabil), `id` ca cheie de idempotență în joc, preț/stoc/sold verificate exclusiv autoritativ în joc. O implementăm imediat ce proprietarul aprobă trecerea la v1.1.
