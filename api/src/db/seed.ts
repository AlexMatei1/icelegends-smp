import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { db, runInTransaction } from "./database.js";
import type { EventType, ItemCategory, PerkCode, Rarity, StockSymbol } from "../types/models.js";

interface SeedExchangeItem {
  itemId: string;
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  iconKey: string;
  basePrice: number;
  liquidity: number;
}

const SEED_EXCHANGE_ITEMS: SeedExchangeItem[] = [
  {
    itemId: "minereu_criolit",
    name: "Minereu de Criolit",
    category: "ore",
    rarity: "common",
    iconKey: "ore_cryolite",
    basePrice: 45,
    liquidity: 4200,
  },
  {
    itemId: "cristal_bruma",
    name: "Cristal de Brumă",
    category: "ore",
    rarity: "frost",
    iconKey: "ore_frost_crystal",
    basePrice: 120,
    liquidity: 2800,
  },
  {
    itemId: "esenta_aurorei",
    name: "Esență a Aurorei",
    category: "essence",
    rarity: "rare",
    iconKey: "essence_aurora",
    basePrice: 360,
    liquidity: 1500,
  },
  {
    itemId: "miez_polar",
    name: "Miez Polar Pur",
    category: "essence",
    rarity: "mythic",
    iconKey: "essence_polar_core",
    basePrice: 1450,
    liquidity: 620,
  },
  {
    itemId: "relicva_valkyriei",
    name: "Relicva Valkyriei de Gheață",
    category: "relic",
    rarity: "mythic",
    iconKey: "relic_valkyrie",
    basePrice: 4200,
    liquidity: 210,
  },
  {
    itemId: "coroana_glaciara",
    name: "Coroana Glaciară Anticǎ",
    category: "relic",
    rarity: "glacial",
    iconKey: "relic_glacial_crown",
    basePrice: 12500,
    liquidity: 85,
  },
  {
    itemId: "lama_viscolului",
    name: "Lama Viscolului",
    category: "gear",
    rarity: "rare",
    iconKey: "gear_blizzard_blade",
    basePrice: 1850,
    liquidity: 340,
  },
  {
    itemId: "scut_tundra",
    name: "Scutul Tundrei Eterne",
    category: "gear",
    rarity: "frost",
    iconKey: "gear_tundra_shield",
    basePrice: 780,
    liquidity: 740,
  },
  {
    itemId: "elixir_gerului",
    name: "Elixir al Gerului",
    category: "consumable",
    rarity: "common",
    iconKey: "consumable_frost_elixir",
    basePrice: 95,
    liquidity: 3100,
  },
  {
    itemId: "fiola_noptii_polare",
    name: "Fiola Nopții Polare",
    category: "consumable",
    rarity: "glacial",
    iconKey: "consumable_polar_vial",
    basePrice: 3200,
    liquidity: 180,
  },
];

interface SeedStock {
  symbol: StockSymbol;
  name: string;
  basePrice: number;
  totalShares: number;
}

const SEED_STOCKS: SeedStock[] = [
  { symbol: "GLAC", name: "Glacia Mining Guild", basePrice: 240, totalShares: 500000 },
  { symbol: "BORE", name: "Borealis Energy Corp", basePrice: 510, totalShares: 320000 },
  { symbol: "CRYO", name: "CryoForge Industries", basePrice: 175, totalShares: 640000 },
  { symbol: "NORD", name: "Nordic Maritime Logistics", basePrice: 390, totalShares: 410000 },
];

interface SeedCandidate {
  id: string;
  name: string;
  title: string;
  perkTitle: string;
  perkDescription: string;
  perkCode: PerkCode;
}

const SEED_ARCHON_CANDIDATES: SeedCandidate[] = [
  {
    id: "cand_valeriu",
    name: "Valeriu Ghețarul",
    title: "Mare Maestru al Minelor Boreale",
    perkTitle: "Decrete ale Adâncurilor (+25% Extracție)",
    perkDescription:
      "1. Decretul Târnăcopului de Gheață (+25% producție extractoare). 2. Decretul Venelor de Criolit (taxă redusă la Piața de Gheață). 3. Decretul Caravanelor Nordice (combustibil cu 15% mai ieftin).",
    perkCode: "mining_boost",
  },
  {
    id: "cand_elena",
    name: "Elena din Aurora",
    title: "Învățătoarea Ordinului Astral",
    perkTitle: "Decrete ale Aurorei (+30% XP RPG)",
    perkDescription:
      "1. Decretul Bibliotecii Polare (+30% XP din vânătoare și activități). 2. Decretul Ucenicilor de Gheață (bonus zilnic la Curier). 3. Decretul Runei Vii (avansare accelerată de nivel).",
    perkCode: "xp_surge",
  },
  {
    id: "cand_radovan",
    name: "Radovan Trezorierul",
    title: "Guvernator al Băncii Glaciare",
    perkTitle: "Decrete ale Trezoreriei (+50% Dobândă Bancară)",
    perkDescription:
      "1. Decretul Seifului Boreal (+50% dobândă la ciclul de 24h). 2. Decretul Siguranței Financiare (comision 0% la depuneri). 3. Decretul Obligațiunilor Nordice (stabilitate sporită la bursă).",
    perkCode: "bank_yield",
  },
  {
    id: "cand_sorana",
    name: "Sorana Vânătoarea",
    title: "Comandant al Gărzii de Viscol",
    perkTitle: "Decrete ale Vânătorii (+20% Noroc Loot)",
    perkDescription:
      "1. Decretul Colților de Lup (+20% șansă de drop rar în Frost Hunts). 2. Decretul Prăzii de Gheață (recompense sporite în Glaci). 3. Decretul Veghei Polare (echipe de vânătoare prioritare).",
    perkCode: "hunt_luck",
  },
  {
    id: "cand_mircea",
    name: "Mircea Făurarul",
    title: "Arhitect al Cetății Polare",
    perkTitle: "Decrete ale Forjei (+20% Producție & Eficiență)",
    perkDescription:
      "1. Decretul Nicovalei Criogenice (+20% randament extractoare). 2. Decretul Rezervelor Strategice (capacitate optimizată în Seif). 3. Decretul Breslelor Unite (sprijin pentru clanuri noi).",
    perkCode: "mining_boost",
  },
];

interface SeedEvent {
  type: EventType;
  title: string;
  description: string;
  multiplier: number;
  offsetStartHours: number;
  durationHours: number;
}

const SEED_EVENTS: SeedEvent[] = [
  {
    type: "blizzard_surge",
    title: "Furtuna Boreală de Deschidere",
    description: "Viscolul aduce cristale pure din nord: extractoarele și piața oferă randament crescut.",
    multiplier: 1.5,
    offsetStartHours: -1,
    durationHours: 6,
  },
  {
    type: "double_xp",
    title: "Noaptea Aurorei — XP Dublu",
    description: "Toate vânătorile Frost Hunt și misiunile de sezon oferă 2x XP pentru avansare rapidă.",
    multiplier: 2.0,
    offsetStartHours: 10,
    durationHours: 4,
  },
  {
    type: "frost_boss",
    title: "Invazia Wyrmului de Gheață",
    description: "Un boss legendar apare pe tărâmurile nordice. Mobilizați clanurile pentru relicve mitice!",
    multiplier: 2.5,
    offsetStartHours: 24,
    durationHours: 3,
  },
  {
    type: "market_frenzy",
    title: "Târgul Mare al Ghețarilor",
    description: "Volatilitate și lichiditate crescută pe Piața de Gheață pentru comercianții curajoși.",
    multiplier: 1.75,
    offsetStartHours: 48,
    durationHours: 5,
  },
  {
    type: "blood_moon",
    title: "Luna Sângerie Polară",
    description: "Creaturile tundrei devin feroce, dar lasă în urmă comori glaciare și Shards suplimentare.",
    multiplier: 3.0,
    offsetStartHours: 72,
    durationHours: 4,
  },
];

/**
 * Provisions starter Bank Account (Tier 1) and Starter Extractor (Slot 1) for a new user.
 * Must be called inside an active transaction when creating a user.
 */
export function provisionNewUserAssets(userId: string, nowIso: string): void {
  db.prepare(
    `INSERT OR IGNORE INTO bank_accounts (user_id, tier, balance, last_interest_at)
     VALUES (?, 1, 0, ?)`
  ).run(userId, nowIso);

  db.prepare(
    `INSERT OR IGNORE INTO extractors (
      id, user_id, slot_index, name, item_id, level, stored_qty, fuel_seconds_remaining, last_calculated_at
    ) VALUES (?, ?, 1, ?, ?, 1, 0, 21600, ?)`
  ).run(
    `ext_${crypto.randomUUID().slice(0, 12)}`,
    userId,
    "Extractor de Criolit Mk.I",
    "minereu_criolit",
    nowIso
  );
}

export function seedDatabase(): void {
  const now = new Date();
  const nowIso = now.toISOString();

  runInTransaction(() => {
    // 1. Seed Piața de Gheață items + 12 historical price points each
    const existingItems = db.prepare("SELECT COUNT(*) AS cnt FROM exchange_items").get() as {
      cnt: number;
    };
    if (existingItems.cnt === 0) {
      const insertItem = db.prepare(
        `INSERT INTO exchange_items (
          item_id, name, category, rarity, icon_key, base_price, buy_price, sell_price,
          open_price_24h, volume_24h, liquidity, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertHistory = db.prepare(
        `INSERT INTO exchange_price_history (id, item_id, ts, buy_price, sell_price, volume)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      for (const item of SEED_EXCHANGE_ITEMS) {
        const points: { ts: string; buyPrice: number; sellPrice: number; volume: number }[] = [];
        let price = item.basePrice;
        let openPrice = item.basePrice;
        let totalVolume = 0;

        for (let i = 11; i >= 0; i--) {
          const ts = new Date(now.getTime() - i * 2 * 3600 * 1000).toISOString();
          const wave = Math.sin((12 - i) * 0.7 + item.basePrice % 5) * 0.04;
          const buyPrice = Math.max(1, Math.round(price * (1 + wave)));
          const sellPrice = Math.max(1, Math.min(buyPrice, Math.round(buyPrice * 0.94)));
          const volume = Math.max(10, Math.round((item.liquidity / 14) * (0.8 + ((i * 7) % 5) * 0.1)));
          if (i === 11) {
            openPrice = buyPrice;
          }
          price = buyPrice;
          totalVolume += volume;
          points.push({ ts, buyPrice, sellPrice, volume });
        }

        const latest = points[points.length - 1]!;
        insertItem.run(
          item.itemId,
          item.name,
          item.category,
          item.rarity,
          item.iconKey,
          item.basePrice,
          latest.buyPrice,
          latest.sellPrice,
          openPrice,
          totalVolume,
          item.liquidity,
          nowIso
        );

        for (const pt of points) {
          insertHistory.run(
            `eph_${crypto.randomUUID().slice(0, 12)}`,
            item.itemId,
            pt.ts,
            pt.buyPrice,
            pt.sellPrice,
            pt.volume
          );
        }
      }
    }

    // 2. Seed Bootstrap Owner user if no users exist
    let ownerRow = db
      .prepare("SELECT id, username FROM users WHERE role = 'owner' LIMIT 1")
      .get() as { id: string; username: string } | undefined;

    if (!ownerRow) {
      const ownerId = `usr_${crypto.randomUUID().slice(0, 12)}`;
      const passwordHash = bcrypt.hashSync(env.OWNER_BOOTSTRAP_PASSWORD, 12);
      db.prepare(
        `INSERT INTO users (
          id, username, email, password_hash, display_name, role, bio, title,
          level, xp, glaci, shards, reputation, online, streak_days, created_at
        ) VALUES (?, ?, ?, ?, ?, 'owner', ?, ?, 25, 4200, 250000, 500, 100, 0, 7, ?)`
      ).run(
        ownerId,
        env.OWNER_BOOTSTRAP_USERNAME,
        env.OWNER_BOOTSTRAP_EMAIL,
        passwordHash,
        "Arhonte Suprem",
        "Fondatorul tărâmului IceLegends SMP RPG v4.",
        "Arhonte Fondator",
        nowIso
      );
      provisionNewUserAssets(ownerId, nowIso);
      ownerRow = { id: ownerId, username: env.OWNER_BOOTSTRAP_USERNAME };
    }

    // 3. Seed Stocks + 12 historical price points each
    const existingStocks = db.prepare("SELECT COUNT(*) AS cnt FROM stocks").get() as { cnt: number };
    if (existingStocks.cnt === 0) {
      const insertStock = db.prepare(
        `INSERT INTO stocks (symbol, name, base_price, price, open_price_24h, total_shares, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const insertStockHist = db.prepare(
        `INSERT INTO stock_price_history (id, symbol, ts, buy_price, sell_price, volume)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      for (const st of SEED_STOCKS) {
        let price = st.basePrice;
        let openPrice = st.basePrice;
        const pts: { ts: string; buyPrice: number; sellPrice: number; volume: number }[] = [];
        for (let i = 11; i >= 0; i--) {
          const ts = new Date(now.getTime() - i * 2 * 3600 * 1000).toISOString();
          const drift = Math.cos((12 - i) * 0.6 + st.basePrice % 7) * 0.035;
          const nextPrice = Math.max(10, Math.round(price * (1 + drift)));
          if (i === 11) {
            openPrice = nextPrice;
          }
          price = nextPrice;
          pts.push({
            ts,
            buyPrice: nextPrice,
            sellPrice: Math.max(1, Math.round(nextPrice * 0.99)),
            volume: 120 + ((i * 37) % 180),
          });
        }
        const latest = pts[pts.length - 1]!;
        insertStock.run(st.symbol, st.name, st.basePrice, latest.buyPrice, openPrice, st.totalShares, nowIso);
        for (const pt of pts) {
          insertStockHist.run(
            `sph_${crypto.randomUUID().slice(0, 12)}`,
            st.symbol,
            pt.ts,
            pt.buyPrice,
            pt.sellPrice,
            pt.volume
          );
        }
      }
    }

    // 4. Seed 5 Archon Candidates for active cycle
    const existingCycle = db.prepare("SELECT COUNT(*) AS cnt FROM archon_cycles").get() as {
      cnt: number;
    };
    if (existingCycle.cnt === 0) {
      const cycleId = "2026-W52";
      const endsAt = new Date(now.getTime() + 5 * 24 * 3600 * 1000).toISOString();
      db.prepare(
        `INSERT INTO archon_cycles (cycle_id, current_archon, ends_at, created_at)
         VALUES (?, ?, ?, ?)`
      ).run(cycleId, "Valeriu Ghețarul", endsAt, nowIso);

      const insertCand = db.prepare(
        `INSERT INTO archon_candidates (id, cycle_id, name, title, perk_title, perk_description, perk_code)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const c of SEED_ARCHON_CANDIDATES) {
        insertCand.run(c.id, cycleId, c.name, c.title, c.perkTitle, c.perkDescription, c.perkCode);
      }
    }

    // 5. Seed Season Calendar events
    const existingEvents = db.prepare("SELECT COUNT(*) AS cnt FROM server_events").get() as {
      cnt: number;
    };
    if (existingEvents.cnt === 0) {
      const insertEvent = db.prepare(
        `INSERT INTO server_events (
          id, type, title, description, multiplier, status, starts_at, ends_at, launched_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const ev of SEED_EVENTS) {
        const startsAt = new Date(now.getTime() + ev.offsetStartHours * 3600 * 1000);
        const endsAt = new Date(startsAt.getTime() + ev.durationHours * 3600 * 1000);
        const status =
          startsAt.getTime() <= now.getTime() && endsAt.getTime() > now.getTime()
            ? "live"
            : startsAt.getTime() > now.getTime()
              ? "scheduled"
              : "ended";
        insertEvent.run(
          `evt_${crypto.randomUUID().slice(0, 12)}`,
          ev.type,
          ev.title,
          ev.description,
          ev.multiplier,
          status,
          startsAt.toISOString(),
          endsAt.toISOString(),
          ownerRow.username,
          nowIso
        );
      }
    }

    // 6. Seed 1 active Polar Night Mythic auction
    const existingAuctions = db.prepare("SELECT COUNT(*) AS cnt FROM auctions").get() as {
      cnt: number;
    };
    if (existingAuctions.cnt === 0) {
      const endsAt = new Date(now.getTime() + 18 * 3600 * 1000).toISOString();
      db.prepare(
        `INSERT INTO auctions (
          id, seller_id, item_id, quantity, starting_bid, current_bid, bid_count,
          highest_bidder_id, status, ends_at, created_at
        ) VALUES (?, ?, 'relicva_valkyriei', 1, 4500, 0, 0, NULL, 'active', ?, ?)`
      ).run(`auc_${crypto.randomUUID().slice(0, 12)}`, ownerRow.id, endsAt, nowIso);
    }

    // 7. Seed pinned Romanian announcements
    const existingAnn = db.prepare("SELECT COUNT(*) AS cnt FROM announcements").get() as {
      cnt: number;
    };
    if (existingAnn.cnt === 0) {
      const insertAnn = db.prepare(
        `INSERT INTO announcements (id, title, body, severity, pinned, author_username, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      insertAnn.run(
        `ann_${crypto.randomUUID().slice(0, 12)}`,
        "Bun venit în IceLegends SMP RPG v4 — Era Nopții Polare!",
        "Piața de Gheață, Licitațiile Mitice, Seiful Offline și Consiliul Arhonților sunt acum active. Conectează-ți contul de Minecraft din profil pentru sincronizare instantanee.",
        "event",
        1,
        ownerRow.username,
        nowIso
      );
      insertAnn.run(
        `ann_${crypto.randomUUID().slice(0, 12)}`,
        "Alegerile Arhontelui — Ciclul 2026-W52",
        "Votează unul dintre cei 5 candidați și alege decretele care vor guverna economia și vânătoarea de gheață în această săptămână.",
        "info",
        1,
        ownerRow.username,
        nowIso
      );
    }

    // 8. Seed recruiting hunt parties
    const existingParties = db.prepare("SELECT COUNT(*) AS cnt FROM hunt_parties").get() as {
      cnt: number;
    };
    if (existingParties.cnt === 0) {
      const insertParty = db.prepare(
        `INSERT INTO hunt_parties (id, hunt_code, leader_id, members_json, max_size, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'recruiting', ?)`
      );
      insertParty.run(
        `pty_${crypto.randomUUID().slice(0, 12)}`,
        "frost_wolf",
        ownerRow.id,
        JSON.stringify([ownerRow.username]),
        4,
        nowIso
      );
      insertParty.run(
        `pty_${crypto.randomUUID().slice(0, 12)}`,
        "glacier_golem",
        ownerRow.id,
        JSON.stringify([ownerRow.username]),
        4,
        nowIso
      );
    }
  });
}
