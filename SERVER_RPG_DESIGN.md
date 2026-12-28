# ❄️ IceLegends SMP RPG — Modded Minecraft Server Blueprint (Claude Handoff Spec)

> **Scopul acestui document:** Specificația completă de design și integrare pentru construirea **serverului Minecraft modat SMP RPG** (în spiritul progresiei adânci din Hypixel SkyBlock, adaptat într-un SMP RPG de gheață cu clase, abilități, dungeons, colecții, economie și sincronizare live cu **Web Panel-ul** și **aplicația de iPhone** din acest repository).

---

## 1. Platformă Recomandată & Stack Tehnic Server

| Componentă | Recomandare | De ce |
|---|---|---|
| **Server Core** | **NeoForge 1.21.1+** sau **Fabric 1.21.1+** *(alternativ: PaperMC + custom Java RPG Plugin + Resource Pack)* | Permite iteme 3D custom, abilități cu particule/animații reale, boss-uri cu AI custom, UI custom și compatibilitate excelentă cu modpack-uri RPG. |
| **Mod Core Custom** | `icelegends-rpg` (Java 21 mod server-side + client optional / Polymer pentru vanilla-friendly) | Gestionează clasele, statisticile RPG, mana, abilitățile, colecțiile, dungeons și bridge-ul HTTP/WebSocket cu `api/`. |
| **Bază de Date** | SQLite/PostgreSQL partajat sau sincronizare prin REST API (`api/` pe port `4000`) | Sursa unică de adevăr pentru Web Panel, iPhone App și serverul Minecraft. |
| **Bridge Live** | HTTP REST + WebSocket (`/ws`) + RCON (`25575`) | Sincronizează instant chat-ul, Seiful `/claim`, cumpărăturile offline, clasele, upgrade-urile de abilități și comenzile Admin. |

---

## 2. Sistemul de Statistici RPG (Custom Combat Math)

În loc de damage-ul simplu din Minecraft vanilla, fiecare jucător are **6 statistici RPG** calculate dinamic din: **Nivel + Clasă + Armură + Armă + Abilități + Colecții + Reforges**:

| Statistică | Simbol | Rol în Gameplay |
|---|---|---|
| **Health (HP)** | `❤` | Viața maximă RPG (ex: `100 → 5.000+ HP`), afișată în Action Bar (nu umple ecranul cu 100 de inimi). |
| **Defense** | `🛡` | Reducere procentuală de damage: `DamageReduction = Defense / (Defense + 100)`. |
| **Strength** | `⚔` | Multiplicator de damage fizic: `FinalDmg = BaseDmg * (1 + Strength / 100)`. |
| **Crit Chance / Crit Dmg** | `☣` | Șansa de lovitură critică (`%`) + multiplicator (`+50%` până la `+350%`). |
| **Intelligence (Mana)** | `✎` | Pool de Mana maximă + regenerare Mana/sec + scaling pentru abilități magice. |
| **Speed** | `✦` | Viteza de mișcare (`100` = normal, până la `400` cap). |

---

## 3. Cele 5 Clase RPG & Abilități (Sincronizate cu Panel + iPhone)

Jucătorii își pot alege și upgrada clasa atât **în joc (`/class`)**, cât și **din Web Panel / iPhone App**:

| ID Clasă | Nume | Rol | Abilități (4 / clasă, Rank 1–5) |
|---|---|---|---|
| `warden` | **Glacial Warden** | Tank / Control | **Frost Bulwark** *(Active: scut de gheață -45% dmg)* · **Permafrost Slam** *(Active: AoE slow & knockback)* · **Glacial Taunt** *(Active: atrage aggro-ul boss-ului)* · **Cryo Aegis** *(Passive: +15% Defense lângă aliați)* |
| `berserker` | **Ember Berserker** | Melee Burst DPS | **Molten Cleave** *(Active: lovitură con de foc)* · **Bloodlust Surge** *(Active: +30% Strength 8s)* · **Ash Leap** *(Active: dash exploziv)* · **Inferno Execution** *(Passive: +25% dmg sub 35% HP)* |
| `mage` | **Frostweaver Mage** | Arcane AoE / Mana | **Ice Lance** *(Active: proiectil perforant cu Mana scaling)* · **Blizzard Nova** *(Active: furtună AoE 5s)* · **Blink Step** *(Active: teleport 8 blocuri)* · **Arcane Tempest** *(Passive: +20% Mana regen)* |
| `ranger` | **Shadow Ranger** | Ranged Crit / Mobility | **Piercing Volley** *(Active: 3 săgeți instant)* · **Frost Trap** *(Active: capcană imobilizatoare)* · **Wind Dash** *(Active: dodge + Speed)* · **Phantom Arrow** *(Passive: +18% Crit Chance la distanță)* |
| `alchemist` | **Nordic Alchemist** | Support / Magic Find | **Healing Elixir** *(Active: vindecă party AoE)* · **Midas Brew** *(Active: +35% coins/drops 20s)* · **Frost Vial** *(Active: slăbește armura boss-ului)* · **Philosopher's Aura** *(Passive: +15% Drop Rar)* |

---

## 4. Progresie Lume & Insule / Zone RPG

1. **Citadela Nordului (Hub Central — Safe Zone)**
   - NPC-uri interactive: *Maestrul Claselor*, *Piața de Gheață*, *Bancherul*, *Gardianul Seifului (`/claim`)*, *Portalul Dungeons*.
2. **Zona 1 — Pădurile de Brumă (Lv. 1–10)**: resurse de bază, lupi de gheață, primele colecții.
3. **Zona 2 — Minele de Criolit & Adâncurile (Lv. 10–25)**: minereuri custom cu regenerare, mobi elită, *Cripta Înghețată (Dungeon I)*.
4. **Zona 3 — Muntele de Cenușă (Lv. 25–40)**: zonă vulcanică Nether-style, *Forja Cenușii (Dungeon II)*.
5. **Zona 4 — Ruinele Vidului Polar (Lv. 40–60)**: End-game, *Sanctuarul Vidului (Dungeon III)* și **World Boss: Colosul Polar**.
6. **SMP Survival World (Claimuri & Clanuri)**: Lumea liberă de construit baze, ferme, teritorii de clan și Războaie 24h!

---

## 5. Sistem de Iteme Custom, Rarități & Colecții

- **Rarități:** `COMMON` (Alb) → `RARE` (Albastru) → `EPIC` (Mov) → `LEGENDARY` (Auriu) → `MYTHIC` (Roz/Glacial).
- **NBT / Item Components (1.21+):** Fiecare item custom stochează `icelegends:item_id`, `icelegends:rarity`, `icelegends:stats` (`strength`, `crit`, `mana`), `icelegends:ability`, și `icelegends:reforge`.
- **Colecții (5 ramuri):** *Minerit*, *Combat*, *Agricultură*, *Explorare*, *Relicve de Gheață* — fiecare nivel de colecție deblochează rețete custom, +HP/+Strength permanent și bonusuri pe Piață.
- **Dungeons & Bosses:** Instanțe pe 1–4 jucători cu scor (`S+ / S / A / B`), cufere de loot la final și drop-uri rare sincronizate automat cu **Seiful `/claim`** din Panel/iPhone.

---

## 6. Contractul de Integrare cu Backend-ul (`api/` din acest repo)

Serverul Minecraft modat comunică direct cu `api/` (port `4000`):

| Direcție | Endpoint / Canal | Rol |
|---|---|---|
| **MC → API** | `POST /api/chat` | Trimite mesajele din chat-ul Minecraft către Web Panel & iPhone în timp real (`/ws`). |
| **API → MC** | RCON `say` / `give` / `broadcast` | Livrare instant din **Seiful `/claim`**, anunțuri globale din Admin, executare comenzi din Consola Web/iPhone. |
| **API ↔ MC** | `GET /api/rpg/profile`, `POST /api/rpg/class`, `POST /api/rpg/abilities/upgrade` | Sincronizează clasa aleasă, punctele de abilitate și rank-ul abilităților între joc și telefon. |
| **API ↔ MC** | `GET /api/vault`, `POST /api/vault/claim` | Când jucătorul cumpără de pe telefon offline, itemul stă în `vault_items`; în joc scrie `/claim` și mod-ul îi oferă itemul custom cu NBT complet! |

---

## 7. Prompt Gata de Dat lui Claude pentru Serverul Modat

> *"Folosește `SERVER_RPG_DESIGN.md` ca specificație principală. Creează un mod server-side pentru NeoForge 1.21.1 (`icelegends-rpg`) care implementează cele 6 statistici RPG, cele 5 clase (`warden`, `berserker`, `mage`, `ranger`, `alchemist`) cu abilitățile lor pe right-click / taste, iteme custom cu rarități, colecții, 4 dungeons instanced și un client HTTP/WebSocket care se conectează la backend-ul din `api/` (`http://localhost:4000`) pentru `/claim`, chat live și sincronizare de clasă/abilități."*
