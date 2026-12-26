import { db } from "./database.js";

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      tag TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '',
      leader_id TEXT NOT NULL,
      max_members INTEGER NOT NULL DEFAULT 15,
      level INTEGER NOT NULL DEFAULT 1,
      treasury_glaci INTEGER NOT NULL DEFAULT 0 CHECK (treasury_glaci >= 0),
      war_wins INTEGER NOT NULL DEFAULT 0,
      war_losses INTEGER NOT NULL DEFAULT 0,
      rating INTEGER NOT NULL DEFAULT 1000,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player',
      mc_uuid TEXT UNIQUE,
      avatar_url TEXT,
      bio TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT 'Explorator Boreal',
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      glaci INTEGER NOT NULL DEFAULT 2500 CHECK (glaci >= 0),
      shards INTEGER NOT NULL DEFAULT 25 CHECK (shards >= 0),
      reputation INTEGER NOT NULL DEFAULT 0,
      clan_id TEXT REFERENCES clans(id) ON DELETE SET NULL,
      online INTEGER NOT NULL DEFAULT 0,
      muted_until TEXT,
      banned_until TEXT,
      streak_days INTEGER NOT NULL DEFAULT 0,
      last_daily_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT NOT NULL DEFAULT 'unknown',
      ip_prefix TEXT NOT NULL DEFAULT '0.0.0.x',
      created_at TEXT NOT NULL,
      last_used_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      replaced_by_session_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      delta_glaci INTEGER NOT NULL DEFAULT 0,
      delta_shards INTEGER NOT NULL DEFAULT 0,
      balance_after INTEGER NOT NULL,
      ref_id TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ledger_user_created ON ledger_entries(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS reputation_logs (
      id TEXT PRIMARY KEY,
      giver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_rep_giver_target ON reputation_logs(giver_id, target_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS exchange_items (
      item_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      rarity TEXT NOT NULL,
      icon_key TEXT NOT NULL,
      base_price INTEGER NOT NULL,
      buy_price INTEGER NOT NULL,
      sell_price INTEGER NOT NULL,
      open_price_24h INTEGER NOT NULL,
      volume_24h INTEGER NOT NULL DEFAULT 0,
      liquidity INTEGER NOT NULL DEFAULT 1000,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exchange_price_history (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES exchange_items(item_id) ON DELETE CASCADE,
      ts TEXT NOT NULL,
      buy_price INTEGER NOT NULL,
      sell_price INTEGER NOT NULL,
      volume INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_exchange_history_item_ts ON exchange_price_history(item_id, ts DESC);

    CREATE TABLE IF NOT EXISTS vault_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL REFERENCES exchange_items(item_id),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      source TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ready',
      created_at TEXT NOT NULL,
      claimed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_vault_user_status ON vault_items(user_id, status);

    CREATE TABLE IF NOT EXISTS auctions (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL REFERENCES exchange_items(item_id),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      starting_bid INTEGER NOT NULL CHECK (starting_bid > 0),
      current_bid INTEGER NOT NULL DEFAULT 0 CHECK (current_bid >= 0),
      bid_count INTEGER NOT NULL DEFAULT 0,
      highest_bidder_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'active',
      ends_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auctions_status_ends ON auctions(status, ends_at);

    CREATE TABLE IF NOT EXISTS bank_accounts (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      tier INTEGER NOT NULL DEFAULT 1 CHECK (tier BETWEEN 1 AND 5),
      balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
      last_interest_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stocks (
      symbol TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      base_price INTEGER NOT NULL,
      price INTEGER NOT NULL,
      open_price_24h INTEGER NOT NULL,
      total_shares INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_price_history (
      id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE,
      ts TEXT NOT NULL,
      buy_price INTEGER NOT NULL,
      sell_price INTEGER NOT NULL,
      volume INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_stock_history_sym_ts ON stock_price_history(symbol, ts DESC);

    CREATE TABLE IF NOT EXISTS stock_holdings (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      symbol TEXT NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE,
      shares INTEGER NOT NULL CHECK (shares > 0),
      avg_cost INTEGER NOT NULL CHECK (avg_cost >= 0),
      PRIMARY KEY (user_id, symbol)
    );

    CREATE TABLE IF NOT EXISTS extractors (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slot_index INTEGER NOT NULL CHECK (slot_index BETWEEN 1 AND 6),
      name TEXT NOT NULL,
      item_id TEXT NOT NULL REFERENCES exchange_items(item_id),
      level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 10),
      stored_qty INTEGER NOT NULL DEFAULT 0 CHECK (stored_qty >= 0),
      fuel_seconds_remaining INTEGER NOT NULL DEFAULT 21600 CHECK (fuel_seconds_remaining >= 0),
      last_calculated_at TEXT NOT NULL,
      UNIQUE (user_id, slot_index)
    );

    CREATE TABLE IF NOT EXISTS hunt_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      hunt_code TEXT NOT NULL,
      party_id TEXT,
      started_at TEXT NOT NULL,
      completes_at TEXT NOT NULL,
      outcome TEXT NOT NULL DEFAULT 'pending',
      reward_glaci INTEGER NOT NULL DEFAULT 0,
      reward_xp INTEGER NOT NULL DEFAULT 0,
      loot_item_id TEXT,
      settled_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_hunt_runs_user_code ON hunt_runs(user_id, hunt_code, started_at DESC);

    CREATE TABLE IF NOT EXISTS hunt_parties (
      id TEXT PRIMARY KEY,
      hunt_code TEXT NOT NULL,
      leader_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      members_json TEXT NOT NULL,
      max_size INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'recruiting',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS archon_cycles (
      cycle_id TEXT PRIMARY KEY,
      current_archon TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS archon_candidates (
      id TEXT PRIMARY KEY,
      cycle_id TEXT NOT NULL REFERENCES archon_cycles(cycle_id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      perk_title TEXT NOT NULL,
      perk_description TEXT NOT NULL,
      perk_code TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS archon_votes (
      id TEXT PRIMARY KEY,
      cycle_id TEXT NOT NULL REFERENCES archon_cycles(cycle_id) ON DELETE CASCADE,
      candidate_id TEXT NOT NULL REFERENCES archon_candidates(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE (cycle_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS server_events (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      multiplier REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled',
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      launched_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_rsvps (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES server_events(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE (event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS wars (
      id TEXT PRIMARY KEY,
      attacker_clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      defender_clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      wager_glaci INTEGER NOT NULL CHECK (wager_glaci > 0),
      status TEXT NOT NULL DEFAULT 'pending',
      attacker_score INTEGER NOT NULL DEFAULT 0,
      defender_score INTEGER NOT NULL DEFAULT 0,
      winner_clan_id TEXT REFERENCES clans(id) ON DELETE SET NULL,
      starts_at TEXT,
      ends_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bounties (
      id TEXT PRIMARY KEY,
      creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_username TEXT NOT NULL,
      reward_glaci INTEGER NOT NULL CHECK (reward_glaci > 0),
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      claimed_by_username TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      clan_id TEXT REFERENCES clans(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chat_channel_created ON chat_messages(channel, created_at DESC);

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      pinned INTEGER NOT NULL DEFAULT 0,
      author_username TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS moderation_tickets (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_username TEXT,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_note TEXT,
      assigned_to_username TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS bridge_link_codes (
      code TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}
