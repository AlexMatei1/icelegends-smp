import { SqliteDb } from './database';

export function seedInitialData(db: SqliteDb): void {
  const now = Math.floor(Date.now() / 1000);

  // ── Piața de Gheață — Default Commodities ────────────────────────────
  const items = [
    ['diamond',        'Diamant Pur',           'mining',  'RARE',      'diamond',       180,  165],
    ['ancient_debris', 'Resturi Antice',        'mining',  'EPIC',      'diamond_sword', 950,  890],
    ['emerald',        'Smarald de Nord',       'mining',  'UNCOMMON',  'emerald',       75,   68],
    ['gold_ingot',     'Lingou de Aur',         'mining',  'COMMON',    'gold_ingot',    42,   38],
    ['frost_crystal',  'Cristal de Gheață',     'relics',  'LEGENDARY', 'ender_eye',     1450, 1340],
    ['blaze_essence',  'Esență de Foc',         'combat',  'RARE',      'blaze_powder',  120,  108],
    ['ender_pearl',    'Perlă a Vidului',       'combat',  'UNCOMMON',  'ender_pearl',   64,   58],
    ['golden_apple',   'Măr de Aur Încântat',   'farming', 'EPIC',      'golden_apple',  620,  570],
    ['totem',          'Totem al Nemuririi',    'relics',  'MYTHIC',    'totem',         4200, 3900],
  ] as const;

  const insItem = db.prepare(`
    INSERT OR IGNORE INTO exchange_items (id, name, category, rarity, mc_item, buy_price, sell_price, volume_24h, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insHist = db.prepare(`
    INSERT INTO exchange_price_history (item_id, buy_price, sell_price, ts) VALUES (?, ?, ?, ?)
  `);

  const histCount = (db.prepare('SELECT COUNT(*) as c FROM exchange_price_history').get()?.c as number) || 0;
  for (const [id, name, cat, rarity, mc, buy, sell] of items) {
    insItem.run(id, name, cat, rarity, mc, buy, sell, Math.floor(200 + Math.random() * 1400), now);
    if (histCount === 0) {
      // Seed 12 historical points for crisp charts right away
      for (let i = 11; i >= 0; i--) {
        const wave = 1 + Math.sin(i * 0.7) * 0.06;
        insHist.run(id, Math.round(buy * wave), Math.round(sell * wave), now - i * 3600);
      }
    }
  }

  // ── Consiliul de Gheață — 5 Archon Candidates ────────────────────────
  const archons = [
    [
      'boreas', 'Arhontele Boreas', 'Stăpânul Ghetarilor', 'apa',
      JSON.stringify(['+35% XP pe toate Elementele', 'Febra Mineritului 2× weekend', '+15% drop rar la pescuit']),
      1,
    ],
    [
      'ignis', 'Arhontele Ignis', 'Făurarul Cenușii', 'foc',
      JSON.stringify(['Dublu Loot la Contracte de Vânătoare', '+20% Damage împotriva Boss-urilor', 'Cost -25% la upgrade arme']),
      0,
    ],
    [
      'aurelia', 'Arhonta Aurelia', 'Păzitoarea Tezaurului', 'pamant',
      JSON.stringify(['0% Taxă pe Piața de Gheață & Licitații', '+50% Dobândă în Banca Nordului', 'O Licitație a Nopții Polare extra']),
      0,
    ],
    [
      'sylva', 'Arhonta Sylva', 'Inima Nordului', 'viata',
      JSON.stringify(['+40% viteză Extractoare Elementale', 'Recolte duble în Overworld & Nether', 'Regenerare pasivă în teritorii']),
      0,
    ],
    [
      'zephyr', 'Arhontele Zephyr', 'Umbra Vântului', 'vant',
      JSON.stringify(['+25% Coins din Războaie & Bounties', 'Negustorul Rătăcitor apare de 2× mai des', 'Cooldown -50% la Warps & Home']),
      0,
    ],
  ] as const;

  const insArchon = db.prepare(`
    INSERT OR IGNORE INTO archon_candidates (id, name, title, element, perks_json, votes, is_active_archon)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `);
  for (const row of archons) {
    insArchon.run(...row);
  }

  // ── Season Calendar — Upcoming Events ────────────────────────────────
  const evCount = (db.prepare('SELECT COUNT(*) as c FROM server_events').get()?.c as number) || 0;
  if (evCount === 0) {
    const insEv = db.prepare(`
      INSERT INTO server_events (code, title, description, category, starts_at, ends_at, active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insEv.run('mining_fiesta', 'Febra Mineritului', 'Double ore drops + +50% XP Pământ în toate lumile!', 'fiesta', now + 3600 * 3, now + 3600 * 5, 0);
    insEv.run('polar_auction', 'Licitația Nopții Polare', '3 relicve Mitice scoase la licitație live (Joc + iPhone).', 'polar_auction', now + 3600 * 8, now + 3600 * 9, 0);
    insEv.run('frost_colossus', 'Raid: Colosul Polar', 'World Boss cu 15.000 HP — drop garantat Cristal de Gheață!', 'boss', now + 3600 * 20, now + 3600 * 21, 0);
    insEv.run('wandering_merchant', 'Negustorul Rătăcitor', 'Apare 60 de minute cu 3 oferte limitate de sezon.', 'merchant', now + 3600 * 12, now + 3600 * 13, 0);
  }

  // ── Seed 1 Live Polar Night Auction if empty ─────────────────────────
  const aucCount = (db.prepare('SELECT COUNT(*) as c FROM auctions').get()?.c as number) || 0;
  if (aucCount === 0) {
    db.prepare(`
      INSERT INTO auctions (seller_id, seller_name, item_id, item_name, rarity, quantity, mode, starting_price, current_bid, ends_at, status)
      VALUES (NULL, 'Noaptea Polară', 'frostblade_mythic', 'Lama Gheții Eterne', 'MYTHIC', 1, 'polar_night', 5000, 5000, ?, 'active')
    `).run(now + 3600 * 12);
  }
}
