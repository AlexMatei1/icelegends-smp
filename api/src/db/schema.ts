import { SqliteDb } from './database';

export function applySchema(db: SqliteDb): void {
  db.exec(`
    -- ── Accounts, Sessions & Notifications ─────────────────────────────
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player', -- player | helper | moderator | admin | owner
      title TEXT NOT NULL DEFAULT 'Călător al Nordului',
      bio TEXT NOT NULL DEFAULT '',
      discord_handle TEXT NOT NULL DEFAULT '',
      reputation INTEGER NOT NULL DEFAULT 0,
      coins INTEGER NOT NULL DEFAULT 500,
      bank_balance INTEGER NOT NULL DEFAULT 0,
      bank_tier INTEGER NOT NULL DEFAULT 1, -- 1..4 (Începător..Imperial)
      last_interest_at INTEGER NOT NULL DEFAULT (unixepoch()),
      legend_xp INTEGER NOT NULL DEFAULT 0,
      season_xp INTEGER NOT NULL DEFAULT 0,
      season_tier_claimed INTEGER NOT NULL DEFAULT 0,
      daily_streak INTEGER NOT NULL DEFAULT 0,
      last_daily_day INTEGER NOT NULL DEFAULT 0,
      playtime_minutes INTEGER NOT NULL DEFAULT 0,
      kills INTEGER NOT NULL DEFAULT 0,
      deaths INTEGER NOT NULL DEFAULT 0,
      online INTEGER NOT NULL DEFAULT 0,
      current_world TEXT NOT NULL DEFAULT 'world',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      last_seen_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      refresh_token_hash TEXT NOT NULL,
      device_name TEXT NOT NULL DEFAULT 'Unknown Device',
      platform TEXT NOT NULL DEFAULT 'web', -- web | ios
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      expires_at INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS link_codes (
      code TEXT PRIMARY KEY,
      uuid TEXT NOT NULL,
      username TEXT NOT NULL COLLATE NOCASE,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      delta INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      category TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── 5-Element Mastery, Collections & Relic Hall ────────────────────
    CREATE TABLE IF NOT EXISTS element_skills (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      element TEXT NOT NULL, -- pamant | foc | viata | apa | vant
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (account_id, element)
    );

    CREATE TABLE IF NOT EXISTS collections (
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      resource_id TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      tier INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (account_id, resource_id)
    );

    CREATE TABLE IF NOT EXISTS relic_hall (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      rarity TEXT NOT NULL, -- COMMON | UNCOMMON | RARE | EPIC | LEGENDARY | MYTHIC
      power_bonus INTEGER NOT NULL DEFAULT 10,
      donated_at INTEGER NOT NULL DEFAULT (unixepoch()),
      UNIQUE(account_id, item_id)
    );

    -- ── Offline Vault (/claim) ─────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS vault_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      rarity TEXT NOT NULL DEFAULT 'COMMON',
      quantity INTEGER NOT NULL DEFAULT 1,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      source TEXT NOT NULL DEFAULT 'system',
      claimed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      claimed_at INTEGER
    );

    -- ── Piața de Gheață (Live Commodity Exchange) ──────────────────────
    CREATE TABLE IF NOT EXISTS exchange_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL, -- mining | farming | combat | relics
      rarity TEXT NOT NULL DEFAULT 'COMMON',
      mc_item TEXT NOT NULL,
      buy_price REAL NOT NULL,
      sell_price REAL NOT NULL,
      volume_24h INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS exchange_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL REFERENCES exchange_items(id),
      side TEXT NOT NULL, -- buy | sell
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      filled INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open', -- open | filled | cancelled
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS exchange_price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id TEXT NOT NULL REFERENCES exchange_items(id),
      buy_price REAL NOT NULL,
      sell_price REAL NOT NULL,
      ts INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── Casa de Licitații (BIN + Bidding + Noaptea Polară) ─────────────
    CREATE TABLE IF NOT EXISTS auctions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      seller_name TEXT NOT NULL,
      item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      rarity TEXT NOT NULL DEFAULT 'RARE',
      quantity INTEGER NOT NULL DEFAULT 1,
      mode TEXT NOT NULL DEFAULT 'bin', -- bin | bid | polar_night
      starting_price INTEGER NOT NULL,
      current_bid INTEGER NOT NULL,
      highest_bidder_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      highest_bidder_name TEXT,
      ends_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active', -- active | sold | expired | cancelled
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── Bursa de Jucători ──────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS stock_holdings (
      investor_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      target_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      shares INTEGER NOT NULL DEFAULT 0,
      avg_price REAL NOT NULL DEFAULT 100,
      PRIMARY KEY (investor_id, target_id)
    );

    CREATE TABLE IF NOT EXISTS stock_price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      price REAL NOT NULL,
      ts INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── Extractoare Elementale (Passive Offline Generators) ────────────
    CREATE TABLE IF NOT EXISTS extractors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      element TEXT NOT NULL, -- pamant | foc | viata | apa | vant
      resource_id TEXT NOT NULL,
      resource_name TEXT NOT NULL,
      tier INTEGER NOT NULL DEFAULT 1, -- 1..10
      fuel_until INTEGER NOT NULL DEFAULT 0,
      last_collected_at INTEGER NOT NULL DEFAULT (unixepoch()),
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── Contracte de Vânătoare (Frost Hunts) & Party Finder ────────────
    CREATE TABLE IF NOT EXISTS frost_hunts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      boss_type TEXT NOT NULL, -- frost_guardian | ash_king | end_shadow | polar_colossus
      tier INTEGER NOT NULL DEFAULT 1, -- 1..4
      progress INTEGER NOT NULL DEFAULT 0,
      goal INTEGER NOT NULL DEFAULT 10,
      reward_coins INTEGER NOT NULL DEFAULT 500,
      reward_xp INTEGER NOT NULL DEFAULT 150,
      status TEXT NOT NULL DEFAULT 'active', -- active | completed | claimed
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS raid_parties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      leader_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      leader_name TEXT NOT NULL,
      boss_type TEXT NOT NULL,
      tier INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      max_members INTEGER NOT NULL DEFAULT 4,
      members_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'open', -- open | started | closed
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── Consiliul de Gheață (Alegeri Arhonte) ──────────────────────────
    CREATE TABLE IF NOT EXISTS archon_candidates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      element TEXT NOT NULL,
      perks_json TEXT NOT NULL,
      votes INTEGER NOT NULL DEFAULT 0,
      is_active_archon INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS archon_votes (
      account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      candidate_id TEXT NOT NULL REFERENCES archon_candidates(id),
      voted_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── Calendar Sezon, Negustorul Rătăcitor & Evenimente ──────────────
    CREATE TABLE IF NOT EXISTS server_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL, -- fiesta | boss | polar_auction | merchant | war
      starts_at INTEGER NOT NULL,
      ends_at INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 0,
      rsvp_count INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT 'system'
    );

    -- ── Clanuri (Ghilde), Războaie & Bounties ──────────────────────────
    CREATE TABLE IF NOT EXISTS clans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL COLLATE NOCASE,
      tag TEXT UNIQUE NOT NULL COLLATE NOCASE,
      owner_id INTEGER NOT NULL REFERENCES accounts(id),
      description TEXT NOT NULL DEFAULT '',
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      treasury INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS clan_members (
      clan_id INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      account_id INTEGER UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member', -- leader | officer | member
      joined_at INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY (clan_id, account_id)
    );

    CREATE TABLE IF NOT EXISTS wars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challenger_id INTEGER NOT NULL REFERENCES accounts(id),
      challenger_name TEXT NOT NULL,
      target_id INTEGER REFERENCES accounts(id),
      target_name TEXT NOT NULL COLLATE NOCASE,
      stake INTEGER NOT NULL DEFAULT 0,
      challenger_kills INTEGER NOT NULL DEFAULT 0,
      target_kills INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending', -- pending | active | ended
      winner_name TEXT,
      declared_at INTEGER NOT NULL DEFAULT (unixepoch()),
      accepted_at INTEGER,
      ends_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS bounties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      placer_id INTEGER NOT NULL REFERENCES accounts(id),
      placer_name TEXT NOT NULL,
      target_name TEXT NOT NULL COLLATE NOCASE,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active', -- active | claimed | cancelled
      claimed_by TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      claimed_at INTEGER
    );

    -- ── Chat Live, Feed Social & Time Capsules ─────────────────────────
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL DEFAULT 'global', -- global | clan | staff
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL DEFAULT 'player',
      source TEXT NOT NULL DEFAULT 'web', -- mc | ios | web
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS time_capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_id INTEGER NOT NULL REFERENCES accounts(id),
      from_name TEXT NOT NULL,
      to_name TEXT NOT NULL COLLATE NOCASE,
      message TEXT NOT NULL,
      deliver_at INTEGER NOT NULL,
      delivered INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    -- ── Moderare Unificată, Anunțuri & Audit Log ───────────────────────
    CREATE TABLE IF NOT EXISTS moderation_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL, -- appeal | report | staff_apply
      author_name TEXT NOT NULL,
      target_name TEXT,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
      reviewed_by TEXT,
      staff_note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      reviewed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      author TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
  `);
}
