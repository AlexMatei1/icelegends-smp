import { useEffect, useState } from 'react';
import { TrendingUp, Gavel, Landmark, PackageCheck, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { RarityBadge } from '../components/RarityBadge';

interface ExchangeItem {
  id: string;
  name: string;
  category: string;
  rarity: string;
  buy_price: number;
  sell_price: number;
  volume_24h: number;
}

interface AuctionRow {
  id: number;
  seller_name: string;
  item_name: string;
  rarity: string;
  quantity: number;
  mode: string;
  current_bid: number;
  highest_bidder_name: string | null;
}

interface VaultItem {
  id: number;
  item_name: string;
  rarity: string;
  quantity: number;
  source: string;
}

export function MarketPage({ onRefreshUser, onToast }: { onRefreshUser: () => void; onToast: (msg: string) => void }) {
  const [tab, setTab] = useState<'exchange' | 'auctions' | 'bank' | 'vault'>('exchange');
  const [items, setItems] = useState<ExchangeItem[]>([]);
  const [auctions, setAuctions] = useState<AuctionRow[]>([]);
  const [vault, setVault] = useState<VaultItem[]>([]);
  const [bank, setBank] = useState<{ coins: number; bankBalance: number; tier: { name: string; maxBalance: number; interestRate: number } } | null>(null);
  const [bankAmt, setBankAmt] = useState('500');

  async function loadAll() {
    const [ex, au, bk, vl] = await Promise.all([
      apiFetch<{ items: ExchangeItem[] }>('/api/exchange'),
      apiFetch<{ auctions: AuctionRow[] }>('/api/auctions'),
      apiFetch<{ coins: number; bankBalance: number; tier: { name: string; maxBalance: number; interestRate: number } }>('/api/bank'),
      apiFetch<{ items: VaultItem[] }>('/api/vault'),
    ]);
    setItems(ex.items);
    setAuctions(au.auctions);
    setBank(bk);
    setVault(vl.items);
  }

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  async function instantBuy(itemId: string, qty = 1) {
    try {
      const r = await apiFetch<{ totalCost: number }>('/api/exchange/instant-buy', {
        method: 'POST',
        body: JSON.stringify({ itemId, quantity: qty }),
      });
      onToast(`Cumpărat ${qty}x pentru ${r.totalCost} coins! Trimis în Seiful Personal (/claim).`);
      await loadAll();
      onRefreshUser();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  async function placeBid(auc: AuctionRow) {
    const bidAmt = auc.mode === 'bin' ? auc.current_bid : Math.ceil(auc.current_bid * 1.1);
    try {
      await apiFetch(`/api/auctions/${auc.id}/bid`, {
        method: 'POST',
        body: JSON.stringify({ amount: bidAmt }),
      });
      onToast(auc.mode === 'bin' ? `Ai cumpărat ${auc.item_name}!` : `Ai licitat ${bidAmt} coins pe ${auc.item_name}!`);
      await loadAll();
      onRefreshUser();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  async function bankAction(action: 'deposit' | 'withdraw' | 'upgrade') {
    try {
      await apiFetch(`/api/bank/${action}`, {
        method: 'POST',
        body: action === 'upgrade' ? '{}' : JSON.stringify({ amount: parseInt(bankAmt, 10) || 0 }),
      });
      onToast('Operațiune bancară finalizată!');
      await loadAll();
      onRefreshUser();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  async function claimVault() {
    try {
      const r = await apiFetch<{ delivered: number }>('/api/vault/claim-all', { method: 'POST' });
      onToast(`Livrate ${r.delivered} iteme în joc!`);
      await loadAll();
      onRefreshUser();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          ['exchange', 'Piața de Gheață', TrendingUp],
          ['auctions', 'Licitații & Noaptea Polară', Gavel],
          ['bank', 'Banca Nordului', Landmark],
          ['vault', `Seif /claim (${vault.length})`, PackageCheck],
        ].map(([id, label, Icon]) => {
          const Comp = Icon as typeof TrendingUp;
          return (
            <button
              key={id as string}
              onClick={() => setTab(id as typeof tab)}
              className={tab === id ? 'ice-btn-primary' : 'ice-btn-ghost'}
            >
              <Comp className="h-4 w-4" />
              {label as string}
            </button>
          );
        })}
      </div>

      {tab === 'exchange' && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <div key={it.id} className="ice-card flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between">
                  <RarityBadge rarity={it.rarity} />
                  <span className="text-[11px] text-slate-400">Vol 24h: {it.volume_24h}</span>
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-white">{it.name}</h3>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-black/30 p-2.5 text-xs">
                  <div>
                    <div className="text-slate-400">Instant Buy</div>
                    <div className="font-bold text-[#FFD580]">{it.buy_price} coins</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Instant Sell</div>
                    <div className="font-bold text-[#64FFDA]">{it.sell_price} coins</div>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <button onClick={() => instantBuy(it.id, 1)} className="ice-btn-primary flex-1 text-xs">
                  Cumpără 1×
                </button>
                <button onClick={() => instantBuy(it.id, 8)} className="ice-btn-ghost text-xs">
                  8×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'auctions' && (
        <div className="grid gap-3 md:grid-cols-2">
          {auctions.map((a) => (
            <div
              key={a.id}
              className={`ice-card p-4 ${a.mode === 'polar_night' ? 'border-fuchsia-400/50 shadow-[0_0_25px_rgba(217,70,239,0.18)]' : ''}`}
            >
              <div className="flex items-center justify-between">
                <RarityBadge rarity={a.rarity} />
                {a.mode === 'polar_night' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-300">
                    <Sparkles className="h-3 w-3" /> NOAPTEA POLARĂ LIVE
                  </span>
                )}
              </div>
              <h3 className="mt-2 font-display text-lg font-bold text-white">
                {a.quantity}× {a.item_name}
              </h3>
              <p className="text-xs text-slate-400">
                Vânzător: <span className="text-slate-200">{a.seller_name}</span>
                {a.highest_bidder_name && <> · Top ofertă: <span className="text-[#64DFDF]">{a.highest_bidder_name}</span></>}
              </p>
              <div className="mt-4 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">{a.mode === 'bin' ? 'Preț Fix' : 'Ofertă Curentă'}</div>
                  <div className="font-display text-xl font-extrabold text-[#FFD580]">{a.current_bid.toLocaleString('ro-RO')} coins</div>
                </div>
                <button onClick={() => placeBid(a)} className="ice-btn-primary">
                  {a.mode === 'bin' ? 'Cumpără Acum' : 'Licitează +10%'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'bank' && bank && (
        <div className="ice-card max-w-xl space-y-4 p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-400">Rang Bancă: {bank.tier.name}</div>
              <div className="font-display text-3xl font-extrabold text-[#64DFDF]">
                {bank.bankBalance.toLocaleString('ro-RO')} <span className="text-sm text-slate-400">/ {bank.tier.maxBalance.toLocaleString('ro-RO')} coins</span>
              </div>
            </div>
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
              +{(bank.tier.interestRate * 100).toFixed(1)}% Dobândă / 31h
            </div>
          </div>
          <div className="flex gap-2">
            <input className="ice-input" type="number" value={bankAmt} onChange={(e) => setBankAmt(e.target.value)} />
            <button onClick={() => bankAction('deposit')} className="ice-btn-primary">Depune</button>
            <button onClick={() => bankAction('withdraw')} className="ice-btn-ghost">Retrage</button>
          </div>
          <button onClick={() => bankAction('upgrade')} className="ice-btn-ghost w-full text-xs text-[#FFD580]">
            Upgrade Rang Bancă (crește limita + dobânda)
          </button>
        </div>
      )}

      {tab === 'vault' && (
        <div className="ice-card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-white">Seiful Personal Offline (/claim)</h3>
              <p className="text-xs text-slate-400">Itemele cumpărate offline te așteaptă aici și se livrează instant când scrii /claim în joc.</p>
            </div>
            <button onClick={claimVault} className="ice-btn-primary">Livrează în Joc</button>
          </div>
          {vault.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Seiful este gol. Cumpără de pe Piața de Gheață sau colectează Extractoarele!</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {vault.map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded-xl border border-cyan-400/15 bg-black/30 p-3">
                  <div>
                    <RarityBadge rarity={v.rarity} />
                    <div className="mt-1 font-semibold text-white">{v.quantity}× {v.item_name}</div>
                    <div className="text-[11px] text-slate-400">Sursă: {v.source}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
