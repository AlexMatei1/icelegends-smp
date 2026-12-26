import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Coins,
  Gavel,
  Landmark,
  MoonStar,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Store,
  TrendingUp,
} from 'lucide-react';
import { PriceSparkline } from '../components/PriceSparkline';
import { RarityBadge } from '../components/RarityBadge';
import { RpgDivider, RpgFrame, RpgSectionHeader } from '../components/RpgFrame';
import {
  api,
  formatGlaci,
  formatShortDate,
  formatTimeLeft,
  getErrorMessage,
  liveSocket,
} from '../lib/api';
import type {
  Auction,
  BankStatus,
  ExchangeItem,
  ItemCategory,
  PricePoint,
  Stock,
  StockHolding,
  StockSymbol,
  UserSummary,
  VaultItem,
  VaultStatus,
} from '../types';

export type MarketSubTab = 'exchange' | 'auctions' | 'bank' | 'vault';

interface MarketPageProps {
  user: UserSummary;
  initialSubTab?: MarketSubTab;
  onPurseUpdated: (purseGlaci: number) => void;
  onToast: (title: string, body: string, tone?: 'info' | 'success' | 'error') => void;
}

const CATEGORIES: { value: '' | ItemCategory; label: string }[] = [
  { value: '', label: 'Toate' },
  { value: 'ore', label: 'Minereuri' },
  { value: 'essence', label: 'Esențe' },
  { value: 'relic', label: 'Relicve' },
  { value: 'gear', label: 'Echipament' },
  { value: 'consumable', label: 'Consumabile' },
];

export function MarketPage({
  user,
  initialSubTab = 'exchange',
  onPurseUpdated,
  onToast,
}: MarketPageProps) {
  const [subTab, setSubTab] = useState<MarketSubTab>(initialSubTab);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Exchange state
  const [items, setItems] = useState<ExchangeItem[]>([]);
  const [category, setCategory] = useState<'' | ItemCategory>('');
  const [searchQ, setSearchQ] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [historyRange, setHistoryRange] = useState<'1h' | '24h' | '7d'>('24h');
  const [historyPoints, setHistoryPoints] = useState<PricePoint[]>([]);
  const [tradeQty, setTradeQty] = useState('1');
  const [trading, setTrading] = useState(false);

  // Auctions state
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [auctionSort, setAuctionSort] = useState<'ending' | 'price' | 'newest'>('ending');
  const [bidAmounts, setBidAmounts] = useState<Record<string, string>>({});
  const [biddingId, setBiddingId] = useState<string | null>(null);
  const [showCreateAuction, setShowCreateAuction] = useState(false);
  const [newAucItemId, setNewAucItemId] = useState('');
  const [newAucQty, setNewAucQty] = useState('1');
  const [newAucStart, setNewAucStart] = useState('500');
  const [newAucDuration, setNewAucDuration] = useState<1 | 6 | 12 | 24 | 48>(12);
  const [creatingAuction, setCreatingAuction] = useState(false);

  // Bank & Stocks state
  const [bank, setBank] = useState<BankStatus | null>(null);
  const [bankAmount, setBankAmount] = useState('');
  const [bankBusy, setBankBusy] = useState(false);
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [holdings, setHoldings] = useState<StockHolding[]>([]);
  const [stockShares, setStockShares] = useState<Record<string, string>>({});
  const [stockBusy, setStockBusy] = useState<string | null>(null);

  // Vault state
  const [vaultStatusFilter, setVaultStatusFilter] = useState<VaultStatus>('ready');
  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [vaultReadyCount, setVaultReadyCount] = useState(0);
  const [claimingAll, setClaimingAll] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Load Exchange
  useEffect(() => {
    if (subTab !== 'exchange') return;
    let active = true;
    void api
      .getExchange(category, searchQ)
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        if (!selectedItemId && res.items.length > 0) {
          setSelectedItemId(res.items[0].itemId);
        }
      })
      .catch((err) => onToast('Piața de Gheață', getErrorMessage(err), 'error'));
    return () => {
      active = false;
    };
  }, [subTab, category, searchQ, selectedItemId, onToast]);

  // Load selected item price history
  useEffect(() => {
    if (subTab !== 'exchange' || !selectedItemId) return;
    let active = true;
    void api
      .getExchangeHistory(selectedItemId, historyRange)
      .then((res) => {
        if (active) setHistoryPoints(res.points);
      })
      .catch(() => {
        if (active) setHistoryPoints([]);
      });
    return () => {
      active = false;
    };
  }, [subTab, selectedItemId, historyRange]);

  // Load Auctions + ready vault items for creating auctions
  useEffect(() => {
    if (subTab !== 'auctions') return;
    let active = true;
    void Promise.all([api.getAuctions('active', '', auctionSort), api.getVault('ready')])
      .then(([aucRes, vaultRes]) => {
        if (!active) return;
        setAuctions(aucRes.auctions);
        setVaultItems(vaultRes.items);
        setVaultReadyCount(vaultRes.readyCount);
        if (!newAucItemId && vaultRes.items.length > 0) {
          setNewAucItemId(vaultRes.items[0].itemId);
        }
      })
      .catch((err) => onToast('Licitații', getErrorMessage(err), 'error'));
    return () => {
      active = false;
    };
  }, [subTab, auctionSort, newAucItemId, onToast]);

  // Load Bank & Stocks
  useEffect(() => {
    if (subTab !== 'bank') return;
    let active = true;
    void Promise.all([api.getBank(), api.getStocks(), api.getStockPortfolio()])
      .then(([bankRes, stocksRes, portRes]) => {
        if (!active) return;
        setBank(bankRes);
        setStocks(stocksRes.stocks);
        setHoldings(portRes.holdings);
      })
      .catch((err) => onToast('Banca Nordului', getErrorMessage(err), 'error'));
    return () => {
      active = false;
    };
  }, [subTab, onToast]);

  // Load Vault
  useEffect(() => {
    if (subTab !== 'vault') return;
    let active = true;
    void api
      .getVault(vaultStatusFilter)
      .then((res) => {
        if (!active) return;
        setVaultItems(res.items);
        setVaultReadyCount(res.readyCount);
      })
      .catch((err) => onToast('Seiful Personal', getErrorMessage(err), 'error'));
    return () => {
      active = false;
    };
  }, [subTab, vaultStatusFilter, onToast]);

  // Live WebSocket subscriptions
  useEffect(() => {
    const offTick = liveSocket.on('exchange_tick', (data) => {
      const map = new Map(data.items.map((it) => [it.itemId, it]));
      setItems((prev) =>
        prev.map((item) => {
          const patch = map.get(item.itemId);
          return patch
            ? {
                ...item,
                buyPrice: patch.buyPrice,
                sellPrice: patch.sellPrice,
                change24hPct: patch.change24hPct,
                volume24h: patch.volume24h,
              }
            : item;
        }),
      );
      if (selectedItemId) {
        const tick = map.get(selectedItemId);
        if (tick) {
          setHistoryPoints((prev) => [
            ...prev.slice(-47),
            {
              ts: new Date().toISOString(),
              buyPrice: tick.buyPrice,
              sellPrice: tick.sellPrice,
              volume: tick.volume24h,
            },
          ]);
        }
      }
    });

    const offBid = liveSocket.on('auction_bid', (data) => {
      setAuctions((prev) =>
        prev.map((a) =>
          a.id === data.auctionId
            ? {
                ...a,
                currentBid: data.currentBid,
                minNextBid: data.minNextBid,
                bidCount: data.bidCount,
                highestBidderUsername: data.highestBidderUsername,
                endsAt: data.endsAt,
              }
            : a,
        ),
      );
    });

    const offSold = liveSocket.on('auction_sold', (data) => {
      setAuctions((prev) => prev.filter((a) => a.id !== data.auctionId));
    });

    return () => {
      offTick();
      offBid();
      offSold();
    };
  }, [selectedItemId]);

  const selectedItem = useMemo(
    () => items.find((i) => i.itemId === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId],
  );

  async function handleExchangeTrade(side: 'buy' | 'sell') {
    if (!selectedItem) return;
    const qty = Math.max(1, Math.floor(Number(tradeQty) || 0));
    setTrading(true);
    try {
      if (side === 'buy') {
        const res = await api.instantBuy({
          itemId: selectedItem.itemId,
          quantity: qty,
          maxUnitPrice: Math.ceil(selectedItem.buyPrice * 1.05),
        });
        setItems((prev) => prev.map((it) => (it.itemId === res.item.itemId ? res.item : it)));
        onPurseUpdated(res.purseGlaci);
        onToast(
          'Cumpărare Instant',
          `Ai cumpărat ${qty}x ${res.item.name} pentru ${formatGlaci(res.spentGlaci)} G.`,
          'success',
        );
      } else {
        const res = await api.instantSell({
          itemId: selectedItem.itemId,
          quantity: qty,
          minUnitPrice: Math.floor(selectedItem.sellPrice * 0.95),
        });
        setItems((prev) => prev.map((it) => (it.itemId === res.item.itemId ? res.item : it)));
        onPurseUpdated(res.purseGlaci);
        onToast(
          'Vânzare Instant',
          `Ai vândut ${qty}x ${res.item.name} și ai încasat +${formatGlaci(res.earnedGlaci)} G.`,
          'success',
        );
      }
    } catch (err) {
      onToast('Piața de Gheață', getErrorMessage(err), 'error');
    } finally {
      setTrading(false);
    }
  }

  async function handleBid(auction: Auction) {
    const raw = bidAmounts[auction.id];
    const amount = Math.floor(Number(raw || auction.minNextBid));
    if (!Number.isFinite(amount) || amount < auction.minNextBid) {
      onToast(
        'Ofertă Invalidă',
        `Oferta minimă este ${formatGlaci(auction.minNextBid)} Glaci.`,
        'error',
      );
      return;
    }
    setBiddingId(auction.id);
    try {
      const res = await api.bidAuction(auction.id, amount);
      setAuctions((prev) => prev.map((a) => (a.id === res.auction.id ? res.auction : a)));
      onPurseUpdated(res.purseGlaci);
      onToast(
        'Ofertă Plasată',
        `Conduci licitația pentru ${auction.itemName} cu ${formatGlaci(amount)} G!`,
        'success',
      );
    } catch (err) {
      onToast('Licitație', getErrorMessage(err), 'error');
    } finally {
      setBiddingId(null);
    }
  }

  async function handleCreateAuction(e: FormEvent) {
    e.preventDefault();
    if (!newAucItemId) return;
    setCreatingAuction(true);
    try {
      const res = await api.createAuction({
        itemId: newAucItemId,
        quantity: Math.max(1, Math.floor(Number(newAucQty) || 1)),
        startingBid: Math.max(1, Math.floor(Number(newAucStart) || 1)),
        durationHours: newAucDuration,
      });
      setAuctions((prev) => [res.auction, ...prev]);
      setShowCreateAuction(false);
      onToast('Licitație Creată', `${res.auction.itemName} a fost listat pe piață.`, 'success');
    } catch (err) {
      onToast('Licitație Nouă', getErrorMessage(err), 'error');
    } finally {
      setCreatingAuction(false);
    }
  }

  async function handleBankAction(action: 'deposit' | 'withdraw' | 'interest' | 'upgrade') {
    setBankBusy(true);
    try {
      if (action === 'deposit' || action === 'withdraw') {
        const amt = Math.floor(Number(bankAmount));
        if (!Number.isFinite(amt) || amt < 1) {
          onToast('Banca Nordului', 'Introdu o sumă validă (minim 1 Glaci).', 'error');
          return;
        }
        const updated =
          action === 'deposit' ? await api.bankDeposit(amt) : await api.bankWithdraw(amt);
        setBank(updated);
        onPurseUpdated(updated.purseGlaci);
        setBankAmount('');
        onToast(
          'Banca Nordului',
          action === 'deposit'
            ? `Ai depus ${formatGlaci(amt)} G în seif.`
            : `Ai retras ${formatGlaci(amt)} G în pungă.`,
          'success',
        );
      } else if (action === 'interest') {
        const res = await api.bankClaimInterest();
        setBank(res.bank);
        onPurseUpdated(res.bank.purseGlaci);
        onToast('Dobândă Colectată', `+${formatGlaci(res.claimedGlaci)} Glaci adăugați!`, 'success');
      } else {
        const res = await api.bankUpgrade();
        setBank(res.bank);
        onPurseUpdated(res.bank.purseGlaci);
        onToast(
          'Upgrade Bancă',
          `Seiful a fost upgradat la Tier ${res.upgradedToTier} (${res.bank.tierName}).`,
          'success',
        );
      }
    } catch (err) {
      onToast('Banca Nordului', getErrorMessage(err), 'error');
    } finally {
      setBankBusy(false);
    }
  }

  async function handleTradeStock(symbol: StockSymbol, side: 'buy' | 'sell') {
    const shares = Math.max(1, Math.floor(Number(stockShares[symbol] || '1')));
    setStockBusy(symbol);
    try {
      const res = await api.tradeStock({ symbol, side, shares });
      onPurseUpdated(res.purseGlaci);
      const port = await api.getStockPortfolio();
      setHoldings(port.holdings);
      onToast(
        `Bursa ${symbol}`,
        `${side === 'buy' ? 'Cumpărat' : 'Vândut'} ${shares} acțiuni la ${formatGlaci(res.executedPrice)} G.`,
        'success',
      );
    } catch (err) {
      onToast(`Bursa ${symbol}`, getErrorMessage(err), 'error');
    } finally {
      setStockBusy(null);
    }
  }

  async function handleClaimAllVault() {
    setClaimingAll(true);
    try {
      const res = await api.claimAllVault();
      setVaultReadyCount(0);
      const refreshed = await api.getVault(vaultStatusFilter);
      setVaultItems(refreshed.items);
      onToast(
        'Seiful Personal',
        `${res.queuedCount} iteme trimise în Minecraft. Tastează /claim în joc!`,
        'success',
      );
    } catch (err) {
      onToast('Seiful Personal', getErrorMessage(err), 'error');
    } finally {
      setClaimingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      <RpgSectionHeader
        eyebrow="Economia Nordului"
        title="Târgul Citadelei"
        subtitle="Negoț live de resurse, licitații cu anti-snipe Noaptea Polară, Banca Nordului și Seiful Personal"
        icon={<Store className="h-5 w-5" />}
        right={
          <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#D4AF37]/45 bg-[#1D1910] px-3.5 py-2 text-xs font-bold text-[#F3D58D] num">
            <Coins className="h-4 w-4 text-[#D4AF37]" />
            <span>Pungă: {formatGlaci(user.glaci)} Glaci</span>
          </div>
        }
      />

      {/* Sub-navigation stone tablets */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'exchange', label: 'Piața de Gheață', icon: TrendingUp },
            { id: 'auctions', label: 'Casa de Licitații', icon: Gavel },
            { id: 'bank', label: 'Banca & Bursa', icon: Landmark },
            { id: 'vault', label: 'Seif (/claim)', icon: Package },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={active ? 'rpg-subtab-active' : 'rpg-subtab'}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {tab.id === 'vault' && vaultReadyCount > 0 && (
                <span className="rounded-[2px] bg-[#D4AF37] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#191205] num">
                  {vaultReadyCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. PIAȚA DE GHEAȚĂ */}
      {subTab === 'exchange' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#D4AF37]/70" />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Caută resurse, relicve, esențe..."
                  className="rpg-input pl-9"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.value || 'all'}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={`rounded-[2px] border px-2.5 py-1.5 font-display text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                      category === cat.value
                        ? 'border-[#D4AF37]/65 bg-[#2A2210] text-[#F3D58D]'
                        : 'border-[#2A3447] bg-[#121826]/70 text-[#9EA8B8] hover:border-[#D4AF37]/35 hover:text-[#EAE6DC]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <RpgFrame className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D4AF37]/25 bg-[#0C111C]">
                    <tr>
                      <th className="rpg-th px-4 py-3">Resursă</th>
                      <th className="rpg-th px-4 py-3">Cumpără</th>
                      <th className="rpg-th px-4 py-3">Vinde</th>
                      <th className="rpg-th px-4 py-3">24h</th>
                      <th className="rpg-th px-4 py-3 text-right">În Seif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4AF37]/10">
                    {items.map((item) => {
                      const isSel = selectedItem?.itemId === item.itemId;
                      const isUp = item.change24hPct >= 0;
                      return (
                        <tr
                          key={item.itemId}
                          onClick={() => setSelectedItemId(item.itemId)}
                          className={`cursor-pointer transition ${
                            isSel
                              ? 'bg-[#252016]/85 shadow-[inset_3px_0_0_#D4AF37]'
                              : 'hover:bg-[#182133]/75'
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[#EAE6DC]">{item.name}</span>
                              <RarityBadge rarity={item.rarity} />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#CBE8FF] num">
                            {formatGlaci(item.buyPrice)} G
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#F3D58D] num">
                            {formatGlaci(item.sellPrice)} G
                          </td>
                          <td className="px-4 py-3.5 num">
                            <span
                              className={`inline-flex items-center gap-0.5 font-semibold ${
                                isUp ? 'text-[#62C79D]' : 'text-[#E36875]'
                              }`}
                            >
                              {isUp ? (
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowDownRight className="h-3.5 w-3.5" />
                              )}
                              {isUp ? '+' : ''}
                              {item.change24hPct.toFixed(2)}%
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-[#EAE6DC] num">
                            {item.stockHeld}
                          </td>
                        </tr>
                      );
                    })}
                    {items.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-[#6B7689]">
                          Nicio resursă găsită pe Piața de Gheață.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </RpgFrame>
          </div>

          {/* Right Trade + Sparkline Card */}
          <RpgFrame ornate tone="gold" className="h-fit p-5">
            {selectedItem ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold tracking-wide text-[#EAE6DC]">
                      {selectedItem.name}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <RarityBadge rarity={selectedItem.rarity} />
                      <span className="text-[11px] text-[#9EA8B8] num">
                        Vol 24h: {formatGlaci(selectedItem.volume24h)}
                      </span>
                    </div>
                  </div>
                  <div className="rpg-panel-recessed flex gap-0.5 p-0.5">
                    {(['1h', '24h', '7d'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setHistoryRange(r)}
                        className={`rounded-[1px] px-2 py-1 font-mono text-[10px] font-bold transition ${
                          historyRange === r
                            ? 'bg-[#2A2210] text-[#F3D58D] border border-[#D4AF37]/50'
                            : 'text-[#9EA8B8] hover:text-[#EAE6DC]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <PriceSparkline
                    points={historyPoints}
                    height={112}
                    showLabels
                    positive={selectedItem.change24hPct >= 0}
                  />
                </div>

                <div className="rpg-panel-recessed mt-4 grid grid-cols-2 divide-x divide-[#D4AF37]/15 p-3 text-xs">
                  <div className="pr-3">
                    <p className="font-display text-[9px] font-bold uppercase tracking-[0.14em] text-[#9EA8B8]">
                      Preț Cumpărare
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-[#CBE8FF] num">
                      {formatGlaci(selectedItem.buyPrice)} G
                    </p>
                  </div>
                  <div className="pl-3">
                    <p className="font-display text-[9px] font-bold uppercase tracking-[0.14em] text-[#9EA8B8]">
                      Preț Vânzare
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-[#F3D58D] num">
                      {formatGlaci(selectedItem.sellPrice)} G
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1.5 flex justify-between text-[11px]">
                      <span className="font-display font-bold uppercase tracking-[0.1em] text-[#D4AF37]/85">
                        Cantitate (1–10.000)
                      </span>
                      <span className="text-[#9EA8B8] num">În seif: {selectedItem.stockHeld}</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={tradeQty}
                      onChange={(e) => setTradeQty(e.target.value)}
                      className="rpg-input num"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={trading}
                      onClick={() => handleExchangeTrade('buy')}
                      className="rpg-btn-frost py-2.5"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      Cumpără
                    </button>
                    <button
                      type="button"
                      disabled={trading || selectedItem.stockHeld <= 0}
                      onClick={() => handleExchangeTrade('sell')}
                      className="rpg-btn-gold py-2.5 text-xs"
                    >
                      Vinde
                    </button>
                  </div>

                  <p className="text-[11px] text-[#9EA8B8] num">
                    Total estimat cumpărare:{' '}
                    <strong className="text-[#F3D58D]">
                      {formatGlaci(selectedItem.buyPrice * Math.max(1, Number(tradeQty) || 1))} G
                    </strong>
                  </p>
                </div>
              </>
            ) : (
              <p className="py-10 text-center text-sm text-[#6B7689]">
                Selectează o resursă pentru registru și schimb.
              </p>
            )}
          </RpgFrame>
        </div>
      )}

      {/* 2. CASA DE LICITAȚII + NOAPTEA POLARĂ */}
      {subTab === 'auctions' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ending', 'price', 'newest'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setAuctionSort(s)}
                  className={`rounded-[2px] border px-3 py-1.5 font-display text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                    auctionSort === s
                      ? 'border-[#D4AF37]/65 bg-[#2A2210] text-[#F3D58D]'
                      : 'border-[#2A3447] bg-[#121826]/70 text-[#9EA8B8] hover:text-[#EAE6DC]'
                  }`}
                >
                  {s === 'ending' ? 'Se termină curând' : s === 'price' ? 'Preț' : 'Cele mai noi'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowCreateAuction((v) => !v)}
              className="rpg-btn-gold text-xs"
            >
              <Plus className="h-4 w-4" />
              Creează Licitație
            </button>
          </div>

          {showCreateAuction && (
            <form
              onSubmit={handleCreateAuction}
              className="rpg-panel grid gap-3.5 p-5 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div>
                <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                  Item din Seif
                </label>
                <select
                  value={newAucItemId}
                  onChange={(e) => setNewAucItemId(e.target.value)}
                  className="rpg-input"
                  required
                >
                  {vaultItems.length === 0 && <option value="">Seif gol</option>}
                  {vaultItems.map((vi) => (
                    <option key={vi.id} value={vi.itemId}>
                      {vi.itemName} (x{vi.quantity})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                  Cantitate
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={newAucQty}
                  onChange={(e) => setNewAucQty(e.target.value)}
                  className="rpg-input num"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                  Preț Start (Glaci)
                </label>
                <input
                  type="number"
                  min={1}
                  value={newAucStart}
                  onChange={(e) => setNewAucStart(e.target.value)}
                  className="rpg-input num"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                  Durată
                </label>
                <select
                  value={newAucDuration}
                  onChange={(e) =>
                    setNewAucDuration(Number(e.target.value) as 1 | 6 | 12 | 24 | 48)
                  }
                  className="rpg-input"
                >
                  {[1, 6, 12, 24, 48].map((h) => (
                    <option key={h} value={h}>
                      {h} ore
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creatingAuction || !newAucItemId}
                  className="rpg-btn-gold w-full py-2.5 text-xs"
                >
                  {creatingAuction ? 'Se listează...' : 'Listează Lotul'}
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {auctions.map((auc) => {
              const remainingMs = new Date(auc.endsAt).getTime() - nowMs;
              const isPolarNight = remainingMs > 0 && remainingMs <= 60_000;
              return (
                <RpgFrame
                  key={auc.id}
                  tone={isPolarNight ? 'violet' : 'slate'}
                  ornate={isPolarNight}
                  className="flex flex-col justify-between p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-display text-base font-bold text-[#EAE6DC]">
                          {auc.itemName}{' '}
                          <span className="font-mono text-xs font-semibold text-[#7CC6FE] num">
                            x{auc.quantity}
                          </span>
                        </h4>
                        <p className="text-[11px] text-[#9EA8B8]">
                          Vânzător: <span className="text-[#EAE6DC]/80">{auc.sellerUsername}</span>
                        </p>
                      </div>
                      <RarityBadge rarity={auc.rarity} />
                    </div>

                    {isPolarNight && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-[2px] border border-[#9B6BCE]/60 bg-[#251A36] px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-[#DFC4FA]">
                        <MoonStar className="h-3.5 w-3.5" />
                        Noaptea Polară · Anti-Snipe +60s
                      </div>
                    )}

                    <div className="rpg-panel-recessed mt-3.5 grid grid-cols-2 divide-x divide-[#D4AF37]/15 p-3 text-xs">
                      <div className="pr-2.5">
                        <p className="font-display text-[9px] font-bold uppercase tracking-[0.12em] text-[#9EA8B8]">
                          Ofertă Curentă
                        </p>
                        <p className="mt-0.5 font-mono font-bold text-[#F3D58D] num">
                          {formatGlaci(auc.currentBid || auc.startingBid)} G
                        </p>
                      </div>
                      <div className="pl-2.5">
                        <p className="font-display text-[9px] font-bold uppercase tracking-[0.12em] text-[#9EA8B8]">
                          Timp Rămas
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono font-semibold text-[#CBE8FF] num">
                          <Clock className="h-3.5 w-3.5 text-[#7CC6FE]" />
                          {formatTimeLeft(auc.endsAt, nowMs)}
                        </p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-[11px] text-[#9EA8B8]">
                      Lider:{' '}
                      <strong className="text-[#EAE6DC]">
                        {auc.highestBidderUsername ?? 'Nicio ofertă'}
                      </strong>{' '}
                      <span className="num">({auc.bidCount} oferte)</span>
                    </p>
                  </div>

                  <div className="mt-4 flex gap-2">
                    <input
                      type="number"
                      min={auc.minNextBid}
                      value={bidAmounts[auc.id] ?? String(auc.minNextBid)}
                      onChange={(e) =>
                        setBidAmounts((prev) => ({ ...prev, [auc.id]: e.target.value }))
                      }
                      className="rpg-input py-1.5 text-xs num"
                    />
                    <button
                      type="button"
                      disabled={biddingId === auc.id || remainingMs <= 0}
                      onClick={() => handleBid(auc)}
                      className="rpg-btn-gold shrink-0 px-3 py-1.5 text-[11px]"
                    >
                      <Gavel className="h-3.5 w-3.5" />
                      Licitează
                    </button>
                  </div>
                </RpgFrame>
              );
            })}
            {auctions.length === 0 && (
              <RpgFrame className="p-10 text-center text-sm text-[#6B7689] md:col-span-2 xl:col-span-3">
                Nu există licitații active în Casa de Licitații.
              </RpgFrame>
            )}
          </div>
        </div>
      )}

      {/* 3. BANCA NORDULUI & BURSA */}
      {subTab === 'bank' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <RpgFrame ornate tone="gold" className="space-y-4 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]/80">
                  Tezaurul Regal
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-[#EAE6DC]">
                  Banca Nordului
                </h3>
                <p className="text-xs text-[#9EA8B8]">
                  {bank ? `${bank.tierName} · Tier ${bank.tier} / 5` : 'Se deschide seiful...'}
                </p>
              </div>
              <span className="rounded-[2px] border border-[#3FA37A]/50 bg-[#132922] px-2.5 py-1 font-mono text-xs font-bold text-[#7BD9B2] num">
                {bank ? `${bank.interestRatePct}% / 24h` : '—'}
              </span>
            </div>

            <RpgDivider />

            {bank && (
              <>
                <div>
                  <div className="mb-1.5 flex justify-between text-xs num">
                    <span className="font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#9EA8B8]">
                      Sold Bancar
                    </span>
                    <span className="font-bold text-[#F3D58D]">
                      {formatGlaci(bank.balance)} / {formatGlaci(bank.capacity)} G
                    </span>
                  </div>
                  <div className="rpg-bar-track h-3">
                    <div
                      className="rpg-bar-gold h-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.round((bank.balance / Math.max(1, bank.capacity)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="number"
                    min={1}
                    value={bankAmount}
                    onChange={(e) => setBankAmount(e.target.value)}
                    placeholder="Sumă Glaci..."
                    className="rpg-input min-w-[140px] flex-1 num"
                  />
                  <button
                    type="button"
                    disabled={bankBusy}
                    onClick={() => handleBankAction('deposit')}
                    className="rpg-btn-gold shrink-0 text-xs"
                  >
                    Depune
                  </button>
                  <button
                    type="button"
                    disabled={bankBusy}
                    onClick={() => handleBankAction('withdraw')}
                    className="rpg-btn-iron shrink-0"
                  >
                    Retrage
                  </button>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={bankBusy || bank.pendingInterest <= 0}
                    onClick={() => handleBankAction('interest')}
                    className="rpg-btn-frost py-2.5"
                  >
                    Dobândă (+{formatGlaci(bank.pendingInterest)} G)
                  </button>
                  <button
                    type="button"
                    disabled={bankBusy || bank.upgradeCost === null}
                    onClick={() => handleBankAction('upgrade')}
                    className="rpg-btn-iron py-2.5"
                  >
                    {bank.upgradeCost !== null
                      ? `Upgrade (${formatGlaci(bank.upgradeCost)} G)`
                      : 'Tier Maxim Atins'}
                  </button>
                </div>
                <p className="text-[11px] text-[#9EA8B8]">
                  Următorul ciclu de dobândă:{' '}
                  <span className="font-mono text-[#EAE6DC]">
                    {formatShortDate(bank.nextInterestAt)}
                  </span>
                </p>
              </>
            )}
          </RpgFrame>

          {/* Bursa Boreală */}
          <RpgFrame className="space-y-4 p-5 sm:p-6">
            <div>
              <p className="font-display text-[10px] font-bold uppercase tracking-[0.2em] text-[#7CC6FE]/80">
                Pactele Negustorilor
              </p>
              <h3 className="mt-0.5 font-display text-lg font-bold text-[#EAE6DC]">
                Bursa Boreală
              </h3>
            </div>
            <RpgDivider tone="frost" />

            <div className="space-y-3.5">
              {stocks.map((st) => {
                const hold = holdings.find((h) => h.symbol === st.symbol);
                const isUp = st.change24hPct >= 0;
                return (
                  <div key={st.symbol} className="rpg-panel-elevated p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="rounded-[2px] border border-[#D4AF37]/40 bg-[#2A2210] px-1.5 py-0.5 font-mono text-xs font-bold text-[#F3D58D]">
                          {st.symbol}
                        </span>
                        <span className="ml-2 text-xs font-medium text-[#EAE6DC]">{st.name}</span>
                      </div>
                      <div className="text-right num">
                        <span className="text-sm font-bold text-[#EAE6DC]">
                          {formatGlaci(st.price)} G
                        </span>
                        <span
                          className={`ml-2 text-xs font-semibold ${
                            isUp ? 'text-[#62C79D]' : 'text-[#E36875]'
                          }`}
                        >
                          {isUp ? '+' : ''}
                          {st.change24hPct.toFixed(2)}%
                        </span>
                      </div>
                    </div>

                    <div className="my-2.5">
                      <PriceSparkline
                        points={st.history}
                        height={48}
                        positive={isUp}
                        tone={isUp ? 'gold' : 'trend'}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#9EA8B8] num">
                        Deții: <strong className="text-[#EAE6DC]">{hold?.shares ?? 0}</strong>{' '}
                        acțiuni
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={stockShares[st.symbol] ?? '1'}
                          onChange={(e) =>
                            setStockShares((prev) => ({ ...prev, [st.symbol]: e.target.value }))
                          }
                          className="rpg-input w-20 py-1 text-xs num"
                        />
                        <button
                          type="button"
                          disabled={stockBusy === st.symbol}
                          onClick={() => handleTradeStock(st.symbol, 'buy')}
                          className="rpg-btn-frost px-2.5 py-1 text-[10px]"
                        >
                          Buy
                        </button>
                        <button
                          type="button"
                          disabled={stockBusy === st.symbol || !hold || hold.shares <= 0}
                          onClick={() => handleTradeStock(st.symbol, 'sell')}
                          className="rpg-btn-crimson px-2.5 py-1 text-[10px]"
                        >
                          Sell
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </RpgFrame>
        </div>
      )}

      {/* 4. SEIFUL PERSONAL (/claim) */}
      {subTab === 'vault' && (
        <RpgFrame className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ready', 'queued_mc', 'claimed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setVaultStatusFilter(st)}
                  className={`rounded-[2px] border px-3 py-1.5 font-display text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                    vaultStatusFilter === st
                      ? 'border-[#D4AF37]/65 bg-[#2A2210] text-[#F3D58D]'
                      : 'border-[#2A3447] bg-[#121826]/70 text-[#9EA8B8] hover:text-[#EAE6DC]'
                  }`}
                >
                  {st === 'ready'
                    ? 'Gata de Revendicat'
                    : st === 'queued_mc'
                      ? 'În Coadă MC'
                      : 'Revendicate'}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={claimingAll || vaultReadyCount === 0}
              onClick={handleClaimAllVault}
              className="rpg-btn-gold text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${claimingAll ? 'animate-spin' : ''}`} />
              Revendică Tot în Minecraft (/claim)
            </button>
          </div>

          <RpgDivider />

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {vaultItems.map((vi) => (
              <div
                key={vi.id}
                className="rpg-panel-elevated flex items-center justify-between gap-3 p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#EAE6DC]">{vi.itemName}</span>
                    <RarityBadge rarity={vi.rarity} />
                  </div>
                  <p className="mt-1 text-[11px] text-[#9EA8B8]">
                    Sursă: <span className="text-[#EAE6DC]/80">{vi.source}</span> ·{' '}
                    {formatShortDate(vi.createdAt)}
                  </p>
                </div>
                <span className="shrink-0 rounded-[2px] border border-[#D4AF37]/35 bg-[#0A0E16] px-2.5 py-1 font-mono text-sm font-bold text-[#F3D58D] num">
                  x{vi.quantity}
                </span>
              </div>
            ))}
            {vaultItems.length === 0 && (
              <p className="py-10 text-center text-sm text-[#6B7689] sm:col-span-2 lg:col-span-3">
                Nu există relicve sau resurse în această secțiune a seifului.
              </p>
            )}
          </div>
        </RpgFrame>
      )}
    </div>
  );
}
