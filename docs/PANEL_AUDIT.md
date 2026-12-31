# IceLegends SMP — Auditul Panoului Web (Pre-Upgrade vs. Stare Remediată)

**Data auditului:** 2026  
**Domeniu:** Backend API (`api/src/*`), Interfață Web (`web/src/*`), Securitate, Integritatea Datelor, UX & Branding  
**Principiu de remediere:** Eliminare completă a datelor simulate și a vulnerabilităților fără ștergerea datelor legitime de producție (migrări SQL aditive în `initSchema`).

---

## 1. Rezumat Executiv

Panoul inițial IceLegends SMP v5 conținea un strat semnificativ de date simulate (mock), credențiale hardcodate, mecanisme de generare/mutare de monedă direct din web fără autoritate Minecraft, precum și lipsuri critice de securitate pe autentificare și consolă RCON. În urma upgrade-ului arhitectural, backend-ul API (`api/src/`) a fost transformat într-un strat cinstit, orientat pe integrarea autoritativă cu pluginul Paper **`IceLegendsCore`**, cu zero date simulate pe o bază de date proaspătă și cu migrări ne-distructive pentru bazele de date existente.

---

## 2. Constatări privind Datele Simulate (Mock Data) & Remedierea Lor

| # | Constatare Pre-Upgrade | Impact | Remediere Aplicată (Verificată în Cod) |
|---|---|---|---|
| **M1** | **TPS hardcodat la `19.9`**, stare server fals pozitivă (`online: true`), versiune și număr de jucători online simulați | Afișa un server „online” și performant chiar și când serverul Minecraft era oprit sau neconfigurat. | `GET /api/server` și `GET /api/admin/stats` citesc exclusiv din tabelul `integration_state` populat prin `POST /api/integration/v1/heartbeat`. Când nu există integrare configurată, toate metricile (`online`, `version`, `playersOnline`, `maxPlayers`, `tps`, `mspt`, CPU/RAM/disk/temp/chunks/entities/uptime) sunt `null`, iar statusul este `unconfigured` (`Server neconfigurat`). |
| **M2** | **Jucători online, bresle, mesaje chat, recompense (bounties) și activitate recentă populate artificial (seed)** | Polua mediul de producție cu conturi fictive, bresle inexistente și mesaje false. | Eliminat complet seeding-ul de date fake la inițializarea bazei de date (`createDb` / `initSchema` în `api/src/db.ts`). O bază de date nouă pornește cu 0 utilizatori, 0 bresle, 0 mesaje, 0 activități, 0 recompense. |
| **M3** | **Cont hardcodat `Admin` / `IceLegends2026!`** | Compromitere trivială a rolului de administrator pe orice instanțiere nouă. | Eliminat complet contul hardcodat. Înlocuit cu `bootstrapOwnerIfConfigured()` (`api/src/db.ts`), care rulează **doar** dacă sunt setate explicit `BOOTSTRAP_OWNER_USERNAME` (regex `^[a-zA-Z0-9_]{3,16}$`) și `BOOTSTRAP_OWNER_PASSWORD` (minim 12 caractere), logând acțiunea în `audit_logs` (`owner_bootstrap_create` / `owner_bootstrap_promote`). |
| **M4** | **RCON `mockOutput` în consola web** | Când RCON era deconectat, panoul returna răspunsuri simulate în loc de eroare reală. | Eliminat complet `mockOutput` din `RconService` (`api/src/rcon.ts`). Dacă `RCON_ALLOW_RAW !== 'true'` sau conexiunea RCON lipsește, `executeConsole()` returnează `{ ok: false, statusCode: 503, error: ... }` și scrie un eveniment `rcon_console_blocked` în `audit_logs`. |
| **M5** | **Mutare/generare directă de monedă și recompense din web (`/api/daily`, intrare temniță cu loot/monede instant din web)** | Permitea „tipărirea” de Galbeni, XP și obiecte din panoul web fără validarea serverului Minecraft. | `POST /api/daily` și `POST /api/rpg/dungeons/enter` sunt protejate prin `requireCapability(..., 'economy' | 'dungeons')` și returnează `202 Accepted` (`{ ok: true, queued: true }`) ca cereri transmise către `IceLegendsCore`, fără a credita monede/XP/loot local în SQLite. `POST /api/market/buy` blochează fondurile în `reserved_coins` și creează o livrare `pending` în `deliveries`, fiind activă doar când `capabilities.economy === true`. |

---

## 3. Constatări privind Securitatea & Remedierea Lor

| # | Vulnerabilitate / Risc | Severitate | Remediere Aplicată |
|---|---|---|---|
| **S1** | **Lipsă revocare token-uri JWT** (logout doar în `localStorage` client) | Ridicată | Token-urile JWT (`HS256`, expirare `7d`) includ acum `jti` (UUID v4) și `tv` (`token_version`). Tabelul `revoked_tokens (jti, expires_at)` invalidează token-uri individuale la `POST /api/auth/logout`, iar incrementarea `users.token_version` la `POST /api/auth/logout-all` invalidează toate sesiunile active ale utilizatorului. |
| **S2** | **Lipsă rate limiting pe autentificare și generare coduri de asociere** | Ridicată | Implementat `createRateLimiter()` (`api/src/auth.ts`) cu sliding window per IP + rută și header `Retry-After` (HTTP `429`): `authRateLimiter` (20 cereri / 60s pe `/api/auth/login` și `/api/auth/register`) și `linkRateLimiter` (10 cereri / 60s pe `/api/account/minecraft-link/start`). Adăugat și `DUMMY_HASH` la login pentru protecție împotriva timing attacks / user enumeration. |
| **S3** | **Secret JWT implicit în producție** | Critică | `resolveJwtSecret()` (`api/src/auth.ts`) aruncă eroare fatală la pornire dacă `NODE_ENV === 'production'` și `JWT_SECRET` lipsește sau are sub 32 de caractere. |
| **S4** | **Fallback RCON nerestricționat și execuție comenzi arbitrare** | Critică | `RconService` (`api/src/rcon.ts`): (1) dezactivat implicit (`RCON_ALLOW_RAW` trebuie setat explicit la `'true'`); (2) allowlist strict de 11 comenzi (`list`, `tps`, `say`, `give`, `time`, `weather`, `whitelist`, `help`, `version`, `status`, `kick`); (3) respinge caractere de control (`\x00-\x1f\x7f`) și metacaractere shell (`;`, `&`, `|`, `` ` ``); (4) auditare completă în `audit_logs`. |
| **S5** | **Lipsă autentificare și semnare pe stratul de integrare cu Minecraft** | Critică | Router-ul `/api/integration/v1/*` (`api/src/integration.ts`) necesită `ICELEGENDS_CORE_SECRET` configurat (altfel `503`) și verifică constant-time (`timingSafeEqual`) fie `Authorization: Bearer <secret>`, fie `X-IceLegends-Signature: sha256=<HMAC-SHA256(rawBody, secret)>` folosind `req.rawBody` capturat în `express.json({ verify })`. |
| **S6** | **Risc de expunere a coordonatelor mormintelor (graves)** | Ridicată | Endpoint-ul `GET /api/world/graves` necesită `auth.requireAuth` și interoghează strict `WHERE user_id = ?` cu `req.authUser.id`. Coordonatele nu sunt niciodată expuse pe rute publice, leaderboard-uri sau WebSocket. |
| **S7** | **Lipsă idempotență pe acțiuni critice și deduplicare evenimente** | Medie | Adăugat `runWithIdempotency()` (header `Idempotency-Key`, tabel `idempotency_keys`) pe `POST /api/market/buy`, `POST /api/rpg/class`, `POST /api/rpg/abilities/upgrade`, și deduplicare atomică pe `eventId` în `POST /api/integration/v1/events` (tabel `integration_events`). |
| **S8** | **Lipsă jurnal de audit pentru acțiuni staff** | Medie | Tabel dedicat `audit_logs` și funcția `writeAuditLog()` apelată pe: promovare/schimbare rol (`role_change`), bootstrap owner, broadcast (`admin_broadcast`), execuție/blocare consolă RCON (`rcon_console_exec`, `rcon_console_blocked`), rezolvare raportări (`report_resolve`), creare/validare/publicare/blocare ciorne conținut (`content_*`). |
| **S9** | **CORS permisiv și headere HTTP implicite** | Medie | `helmet()`, `app.disable('x-powered-by')`, limită JSON `128kb`, și `resolveCorsOrigin()` care blochează originile implicit (`origin: false`) în `production` dacă `CORS_ORIGIN` nu este configurat explicit. |

---

## 4. Constatări privind Contrastul, Branding-ul & Localizarea

1. **Branding incorect („Launcher Edition”):** Copiile vechi de UI și titluri făceau referire la un presupus „Launcher Edition” în loc de **IceLegends SMP** (server Paper Minecraft la `mc.ice4legends.com`). Remedierea aliniază identitatea exclusiv la **IceLegends SMP** (monedă: **Galbeni**, fără mențiuni de launcher proprietar).
2. **Contrast și lizibilitate pe tema dark:** Elemente secundare din frontend-ul vechi (ex. `text-[#64748B]` pe `#0C0E12` / `#13161D`) aveau contrast sub pragul WCAG AA pentru text mic. Upgrade-ul de UI trebuie să mențină fundalurile întunecate glaciare (`#0C0E12` / `#13161D`) cu text principal `#F8FAFC` și text secundar minim `#94A3B8` / `#CBD5E1`, iar stările de integrare (`Server neconfigurat`, `Conexiune indisponibilă`, `Date neactualizate`) trebuie afișate explicit prin badge-uri cu contrast ridicat, nu prin cifre „0” sau „19.9” înșelătoare.
3. **Localizare parțială engleză/română:** Răspunsurile API, validările Zod, mesajele de eroare, catalogul RPG/profesii/misiuni/boși/cosmetice și etichetele de stare (`INTEGRATION_STATUS_LABELS`) sunt acum standardizate în **limba română (`ro-RO`)** pe tot backend-ul.
4. **Decuplare frontend vs. backend nou:** Analiza `web/src/api.ts` și `web/src/App.tsx` confirmă că tipurile frontend-ului vechi așteptau încă `online: boolean`, `playersOnline: number`, `tps: number` (non-nullable) și doar 5 tab-uri (`Acasă`, `RPG`, `Piață`, `Social`, `Admin`). Frontend-ul necesită sincronizarea completă a tipurilor cu DTO-urile nullable și cu rutele noi (`/api/bootstrap`, `/api/economy/overview`, `/api/professions`, `/api/quests`, `/api/bestiary`, `/api/pvp`, `/api/world/*`, `/api/cosmetics`, `/api/admin/content/:domain`).

---

## 5. Protecția Datelor Existente (Zero Data Loss)

Toate modificările de schemă din `api/src/db.ts` sunt strict **aditive și idempotente**:
- Tabelele noi (`revoked_tokens`, `minecraft_link_codes`, `integration_state`, `integration_events`, `catalog_snapshots`, `idempotency_keys`, `player_graves`, `deliveries`, `bank_transactions`, `auctions`, `trades`, `guild_members`, `guild_invites`, `territories`, `world_events`, `pvp_ratings`, `pvp_matches`, `reports`, `audit_logs`, `content_drafts`, `content_versions`) folosesc `CREATE TABLE IF NOT EXISTS`.
- Coloanele noi pe tabelele existente (`users`, `chat_messages`, `clans`) sunt adăugate condiționat prin `addColumnIfMissing()` inspectând `PRAGMA table_info(...)`.
- Nu există nicio instrucțiune `DROP TABLE`, `TRUNCATE` sau `DELETE` asupra datelor de utilizatori, bresle, chat sau seif existente.
