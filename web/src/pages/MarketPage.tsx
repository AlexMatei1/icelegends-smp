import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  LayoutGrid,
  List,
  MoonStar,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
} from 'lucide-react';
import {
  McBankChestIcon,
  McChestIcon,
  McCoinIcon,
  McEmeraldIcon,
  McGavelIcon,
  McItemIcon,
} from '../components/McIcons';
import { IceSlot, OreButton, OreSlider } from '../components/OreUi';
import { PriceSparkline } from '../components/PriceSparkline';
import { RARITY_CONFIG, RarityBadge } from '../components/RarityBadge';
import { McDivider, McWindow, McWindowHeader } from '../components/RpgFrame';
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
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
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
  const [selectedVaultItem, setSelectedVaultItem] = useState<VaultItem | null>(null);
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
        setSelectedVaultItem(res.items[0] ?? null);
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

  // Double-Chest grid padding (always multiple of 9, minimum 27 slots)
  const chestSlotCount = Math.max(27, Math.ceil(vaultItems.length / 9) * 9);
  const chestSlots: (VaultItem | null)[] = Array.from(
    { length: chestSlotCount },
    (_, i) => vaultItems[i] ?? null,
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
          `Ai vândut ${qty}x ${res.item.name} pentru +${formatGlaci(res.earnedGlaci)} G.`,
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
      onToast('Ofertă Invalidă', `Minim: ${formatGlaci(auction.minNextBid)} Glaci.`, 'error');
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
      onToast('Licitație Creată', `${res.auction.itemName} listat pe piață.`, 'success');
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
          onToast('Banca Nordului', 'Introdu o sumă validă (min 1 Glaci).', 'error');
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
            ? `Ai depus ${formatGlaci(amt)} G.`
            : `Ai retras ${formatGlaci(amt)} G.`,
          'success',
        );
      } else if (action === 'interest') {
        const res = await api.bankClaimInterest();
        setBank(res.bank);
        onPurseUpdated(res.bank.purseGlaci);
        onToast('Dobândă Colectată', `+${formatGlaci(res.claimedGlaci)} Glaci!`, 'success');
      } else {
        const res = await api.bankUpgrade();
        setBank(res.bank);
        onPurseUpdated(res.bank.purseGlaci);
        onToast('Upgrade Bancă', `Seiful a ajuns la Tier ${res.upgradedToTier}.`, 'success');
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
      setSelectedVaultItem(refreshed.items[0] ?? null);
      onToast(
        'Seiful Personal',
        `${res.queuedCount} iteme trimise în coadă. Tastează /claim în Minecraft!`,
        'success',
      );
    } catch (err) {
      onToast('Seiful Personal', getErrorMessage(err), 'error');
    } finally {
      setClaimingAll(false);
    }
  }

  return (
    <div className="space-y-4">
      <McWindowHeader
        badge="Economia Citadelei"
        title="Târgul & Seiful de Gheață"
        subtitle="Bursă live, Casa de Licitații, Banca Nordului și Cufărul /claim (9 coloane MC)"
        icon={<McEmeraldIcon className="h-7 w-7" />}
        accent="green"
        right={
          <div className="mc-panel-inset flex items-center gap-2 px-3 py-1.5 font-mono text-xs font-bold text-[#FFFF55] num">
            <McCoinIcon className="h-4 w-4" />
            <span>{formatGlaci(user.glaci)} G</span>
          </div>
        }
      />

      {/* Creative Inventory Style Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'exchange', label: 'Piața de Gheață', icon: <McEmeraldIcon className="h-4 w-4" /> },
            { id: 'auctions', label: 'Licitații', icon: <McGavelIcon className="h-4 w-4" /> },
            { id: 'bank', label: 'Banca & Bursa', icon: <McBankChestIcon className="h-4 w-4" /> },
            { id: 'vault', label: 'Seif (/claim)', icon: <McChestIcon className="h-4 w-4" /> },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={
                active
                  ? tab.id === 'auctions'
                    ? 'mc-tab-active-purple'
                    : tab.id === 'vault'
                      ? 'mc-tab-active-gold'
                      : 'mc-tab-active'
                  : 'mc-tab'
              }
            >
              {tab.icon}
              {tab.label}
              {tab.id === 'vault' && vaultReadyCount > 0 && (
                <span className="border border-[#090B10] bg-[#FFAA00] px-1.5 py-0.5 text-[9px] text-[#1F1202]">
                  {vaultReadyCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. PIAȚA DE GHEAȚĂ — CHEST SLOT SHOP + PURPLE LORE INSPECTOR */}
      {subTab === 'exchange' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <McWindow className="p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[180px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#94A3B8]" />
                  <input
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="Caută resurse..."
                    className="mc-input py-1.5 pl-8 text-xs"
                  />
                </div>
                <div className="flex gap-1.5">
                  <OreButton
                    variant={viewMode === 'grid' ? 'ice' : 'stone'}
                    size="sm"
                    onClick={() => setViewMode('grid')}
                    title="Grilă Inventar"
                    aria-label="Grilă Inventar"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </OreButton>
                  <OreButton
                    variant={viewMode === 'table' ? 'ice' : 'stone'}
                    size="sm"
                    onClick={() => setViewMode('table')}
                    title="Registru Tabel"
                    aria-label="Registru Tabel"
                  >
                    <List className="h-3.5 w-3.5" />
                  </OreButton>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <OreButton
                    key={cat.value || 'all'}
                    variant={category === cat.value ? 'gold' : 'stone'}
                    size="sm"
                    onClick={() => setCategory(cat.value)}
                  >
                    {cat.label}
                  </OreButton>
                ))}
              </div>
            </McWindow>

            <McWindow className="p-3.5 sm:p-4">
              {viewMode === 'grid' ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                  {items.map((item, idx) => {
                    const isSel = selectedItem?.itemId === item.itemId;
                    const isUp = item.change24hPct >= 0;
                    const rar = RARITY_CONFIG[item.rarity];
                    const align =
                      idx % 5 === 0 ? 'left' : idx % 5 === 4 ? 'right' : 'center';
                    return (
                      <div
                        key={item.itemId}
                        onClick={() => setSelectedItemId(item.itemId)}
                        className={`mc-panel-inset flex cursor-pointer flex-col items-center gap-1.5 p-2 text-center transition-colors ${
                          isSel
                            ? 'border-[#F8FAFC] bg-[#222B3F]'
                            : 'hover:bg-[#191E2A]'
                        }`}
                      >
                        <IceSlot
                          size="lg"
                          glint
                          rarity={item.rarity}
                          selected={isSel}
                          stackCount={item.stockHeld > 0 ? item.stockHeld : undefined}
                          tooltipAlign={align}
                          onClick={() => setSelectedItemId(item.itemId)}
                          ariaLabel={`${item.name}, cumpărare ${formatGlaci(item.buyPrice)} Glaci`}
                          item={
                            <McItemIcon
                              iconKey={item.iconKey}
                              category={item.category}
                              itemId={item.itemId}
                              className="h-9 w-9"
                            />
                          }
                          tooltip={{
                            title: item.name,
                            rarity: item.rarity,
                            subtitle: `${rar.label} · ${item.category}`,
                            lines: [
                              {
                                label: 'Buy',
                                value: `${formatGlaci(item.buyPrice)} G`,
                                color: '#55FFFF',
                              },
                              {
                                label: 'Sell',
                                value: `${formatGlaci(item.sellPrice)} G`,
                                color: '#FFFF55',
                              },
                              {
                                label: '24h',
                                value: `${isUp ? '+' : ''}${item.change24hPct.toFixed(1)}%`,
                                color: isUp ? '#55FF55' : '#FF5555',
                              },
                              {
                                label: 'În Seif',
                                value: `${item.stockHeld}x`,
                                color: '#F8FAFC',
                              },
                            ],
                            footer: 'Click pentru tranzacție rapidă',
                          }}
                        />
                        <p
                          className="line-clamp-1 w-full font-pixel text-[9px] font-bold"
                          style={{ color: rar.textHex }}
                        >
                          {item.name}
                        </p>
                        <div className="flex w-full items-center justify-between gap-1 px-0.5 font-mono text-[10px] font-bold num">
                          <span className="text-white">{formatGlaci(item.buyPrice)}G</span>
                          <span className={isUp ? 'text-[#55FF55]' : 'text-[#FF5555]'}>
                            {isUp ? '+' : ''}
                            {item.change24hPct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {items.length === 0 && (
                    <p className="col-span-full py-10 text-center text-xs text-[#64748B]">
                      Nicio resursă găsită pe Piața de Gheață.
                    </p>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b-2 border-[#090B10] bg-[#12151D]">
                      <tr>
                        <th className="px-3 py-2.5 font-pixel text-[10px] text-[#55FFFF]">Item</th>
                        <th className="px-3 py-2.5 font-pixel text-[10px] text-[#55FFFF]">Buy</th>
                        <th className="px-3 py-2.5 font-pixel text-[10px] text-[#FFAA00]">Sell</th>
                        <th className="px-3 py-2.5 font-pixel text-[10px] text-[#94A3B8]">24h</th>
                        <th className="px-3 py-2.5 text-right font-pixel text-[10px] text-[#94A3B8]">
                          Seif
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#090B10]">
                      {items.map((item) => {
                        const isSel = selectedItem?.itemId === item.itemId;
                        const isUp = item.change24hPct >= 0;
                        return (
                          <tr
                            key={item.itemId}
                            onClick={() => setSelectedItemId(item.itemId)}
                            className={`cursor-pointer ${
                              isSel ? 'bg-[#262F42]' : 'hover:bg-[#222836]'
                            }`}
                          >
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <McItemIcon
                                  iconKey={item.iconKey}
                                  category={item.category}
                                  itemId={item.itemId}
                                  className="h-6 w-6"
                                />
                                <span className="font-semibold text-white">{item.name}</span>
                                <RarityBadge rarity={item.rarity} />
                              </div>
                            </td>
                            <td className="px-3 py-2.5 font-bold text-[#55FFFF] num">
                              {formatGlaci(item.buyPrice)} G
                            </td>
                            <td className="px-3 py-2.5 font-bold text-[#FFFF55] num">
                              {formatGlaci(item.sellPrice)} G
                            </td>
                            <td className="px-3 py-2.5 num">
                              <span
                                className={`inline-flex items-center gap-0.5 font-bold ${
                                  isUp ? 'text-[#55FF55]' : 'text-[#FF5555]'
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
                            <td className="px-3 py-2.5 text-right font-bold text-white num">
                              {item.stockHeld}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </McWindow>
          </div>

          {/* Right: Authentic Minecraft Purple Tooltip Lore & Trade Box */}
          <McWindow className="h-fit p-4 lg:col-span-4">
            {selectedItem ? (
              <div className="space-y-4">
                {/* Purple MC Tooltip Header */}
                <div className="mc-tooltip p-3.5">
                  <div className="flex items-center gap-3">
                    <IceSlot
                      size="md"
                      glint
                      rarity={selectedItem.rarity}
                      stackCount={selectedItem.stockHeld > 0 ? selectedItem.stockHeld : undefined}
                      item={
                        <McItemIcon
                          iconKey={selectedItem.iconKey}
                          category={selectedItem.category}
                          itemId={selectedItem.itemId}
                          className="h-8 w-8"
                        />
                      }
                    />
                    <div className="min-w-0">
                      <h3
                        className="truncate font-pixel text-sm font-bold"
                        style={{ color: RARITY_CONFIG[selectedItem.rarity].textHex }}
                      >
                        {selectedItem.name}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <RarityBadge rarity={selectedItem.rarity} />
                        <span className="font-mono text-[10px] text-[#94A3B8] num">
                          Vol: {formatGlaci(selectedItem.volume24h)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* History Range Switch */}
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-[10px] text-[#94A3B8]">ISTORIC PREȚ</span>
                  <div className="flex gap-1.5">
                    {(['1h', '24h', '7d'] as const).map((r) => (
                      <OreButton
                        key={r}
                        variant={historyRange === r ? 'ice' : 'stone'}
                        size="sm"
                        onClick={() => setHistoryRange(r)}
                      >
                        {r}
                      </OreButton>
                    ))}
                  </div>
                </div>

                <PriceSparkline
                  points={historyPoints}
                  height={110}
                  showLabels
                  positive={selectedItem.change24hPct >= 0}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="ice-slot ice-slot-glint p-2.5 text-center">
                    <p className="font-pixel text-[9px] text-[#94A3B8]">CUMPĂRARE</p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#55FFFF] num">
                      {formatGlaci(selectedItem.buyPrice)} G
                    </p>
                  </div>
                  <div className="ice-slot ice-slot-glint p-2.5 text-center">
                    <p className="font-pixel text-[9px] text-[#94A3B8]">VÂNZARE</p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#FFFF55] num">
                      {formatGlaci(selectedItem.sellPrice)} G
                    </p>
                  </div>
                </div>

                {(() => {
                  const qtyNum = Math.max(1, Math.floor(Number(tradeQty) || 1));
                  const maxAffordable = Math.max(
                    1,
                    Math.floor(user.glaci / Math.max(1, selectedItem.buyPrice)),
                  );
                  const sliderMax = Math.max(
                    64,
                    Math.min(512, Math.max(selectedItem.stockHeld, maxAffordable)),
                  );
                  return (
                    <div className="space-y-3">
                      <OreSlider
                        tone="ice"
                        label="Cantitate Rapidă"
                        valueLabel={`${qtyNum}x`}
                        min={1}
                        max={sliderMax}
                        value={Math.min(sliderMax, qtyNum)}
                        onChange={(val) => setTradeQty(String(val))}
                        segments={16}
                      />

                      <div className="flex flex-wrap gap-1.5">
                        {[1, 8, 16, 32, 64].map((preset) => (
                          <OreButton
                            key={preset}
                            size="sm"
                            variant={qtyNum === preset ? 'ice' : 'stone'}
                            onClick={() => setTradeQty(String(preset))}
                            className="flex-1 px-1.5"
                          >
                            {preset}
                          </OreButton>
                        ))}
                        {selectedItem.stockHeld > 0 && (
                          <OreButton
                            size="sm"
                            variant={qtyNum === selectedItem.stockHeld ? 'gold' : 'stone'}
                            onClick={() => setTradeQty(String(selectedItem.stockHeld))}
                            className="px-2"
                          >
                            ALL
                          </OreButton>
                        )}
                      </div>

                      <div>
                        <label className="mb-1 flex justify-between text-[11px]">
                          <span className="font-pixel text-[9px] uppercase text-[#55FFFF]">
                            Cantitate Exactă
                          </span>
                          <span className="font-mono text-[#94A3B8] num">
                            În Seif:{' '}
                            <strong className="text-white">{selectedItem.stockHeld}</strong>
                          </span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={tradeQty}
                          onChange={(e) => setTradeQty(e.target.value)}
                          className="mc-input num"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <OreButton
                          variant="emerald"
                          size="md"
                          disabled={trading}
                          onClick={() => handleExchangeTrade('buy')}
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          Cumpără
                        </OreButton>
                        <OreButton
                          variant="gold"
                          size="md"
                          disabled={trading || selectedItem.stockHeld <= 0}
                          onClick={() => handleExchangeTrade('sell')}
                        >
                          Vinde
                        </OreButton>
                      </div>

                      <div className="mc-panel-inset flex items-center justify-between px-3 py-1.5 font-mono text-[11px] num">
                        <span className="text-[#94A3B8]">Cost / Valoare:</span>
                        <span className="space-x-2">
                          <strong className="text-[#55FF55]">
                            -{formatGlaci(selectedItem.buyPrice * qtyNum)}G
                          </strong>
                          <span className="text-[#475569]">/</span>
                          <strong className="text-[#FFFF55]">
                            +{formatGlaci(selectedItem.sellPrice * qtyNum)}G
                          </strong>
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <p className="py-10 text-center text-xs text-[#64748B]">
                Selectează un slot din Piața de Gheață.
              </p>
            )}
          </McWindow>
        </div>
      )}

      {/* 2. CASA DE LICITAȚII */}
      {subTab === 'auctions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(['ending', 'price', 'newest'] as const).map((s) => (
                <OreButton
                  key={s}
                  variant={auctionSort === s ? 'purple' : 'stone'}
                  size="sm"
                  onClick={() => setAuctionSort(s)}
                >
                  {s === 'ending' ? 'Se termină curând' : s === 'price' ? 'Preț' : 'Cele mai noi'}
                </OreButton>
              ))}
            </div>
            <OreButton
              variant="gold"
              size="sm"
              onClick={() => setShowCreateAuction((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" />
              Listează Lot
            </OreButton>
          </div>

          {showCreateAuction && (
            <form
              onSubmit={handleCreateAuction}
              className="mc-window-purple grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div>
                <label className="mb-1 block font-pixel text-[9px] text-[#E9D5FF]">Item Seif</label>
                <select
                  value={newAucItemId}
                  onChange={(e) => setNewAucItemId(e.target.value)}
                  className="mc-input py-1.5 text-xs"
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
                <label className="mb-1 block font-pixel text-[9px] text-[#E9D5FF]">Cantitate</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={newAucQty}
                  onChange={(e) => setNewAucQty(e.target.value)}
                  className="mc-input py-1.5 text-xs num"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block font-pixel text-[9px] text-[#E9D5FF]">Start (G)</label>
                <input
                  type="number"
                  min={1}
                  value={newAucStart}
                  onChange={(e) => setNewAucStart(e.target.value)}
                  className="mc-input py-1.5 text-xs num"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block font-pixel text-[9px] text-[#E9D5FF]">Durată</label>
                <select
                  value={newAucDuration}
                  onChange={(e) =>
                    setNewAucDuration(Number(e.target.value) as 1 | 6 | 12 | 24 | 48)
                  }
                  className="mc-input py-1.5 text-xs"
                >
                  {[1, 6, 12, 24, 48].map((h) => (
                    <option key={h} value={h}>
                      {h} ore
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <OreButton
                  type="submit"
                  variant="gold"
                  size="md"
                  fullWidth
                  disabled={creatingAuction || !newAucItemId}
                >
                  {creatingAuction ? '...' : 'Pornește Licitația'}
                </OreButton>
              </div>
            </form>
          )}

          <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {auctions.map((auc) => {
              const remainingMs = new Date(auc.endsAt).getTime() - nowMs;
              const isPolarNight = remainingMs > 0 && remainingMs <= 60_000;
              return (
                <McWindow
                  key={auc.id}
                  tone={isPolarNight ? 'purple' : 'slate'}
                  className="flex flex-col justify-between p-4"
                >
                  <div>
                    <div className="flex items-start gap-3">
                      <IceSlot
                        size="md"
                        glint={auc.rarity !== 'common'}
                        rarity={auc.rarity}
                        stackCount={auc.quantity}
                        tooltipAlign="left"
                        item={<McItemIcon itemId={auc.itemId} className="h-8 w-8" />}
                        tooltip={{
                          title: auc.itemName,
                          rarity: auc.rarity,
                          subtitle: `Vânzător: ${auc.sellerUsername}`,
                          lines: [
                            { label: 'Cantitate', value: `x${auc.quantity}`, color: '#F8FAFC' },
                            {
                              label: 'Minim Bid',
                              value: `${formatGlaci(auc.minNextBid)} G`,
                              color: '#FFFF55',
                            },
                          ],
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <h4
                          className="truncate font-pixel text-xs font-bold"
                          style={{ color: RARITY_CONFIG[auc.rarity].textHex }}
                        >
                          {auc.itemName}
                        </h4>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <RarityBadge rarity={auc.rarity} />
                          <span className="text-[10px] text-[#94A3B8]">
                            de {auc.sellerUsername}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isPolarNight && (
                      <div className="mt-2.5 flex items-center gap-1.5 border-2 border-[#C084FC] bg-[#2D1445] px-2 py-1 font-pixel text-[9px] font-bold text-[#F3E8FF] mc-pulse">
                        <MoonStar className="h-3.5 w-3.5" />
                        NOAPTEA POLARĂ · +60s Anti-Snipe
                      </div>
                    )}

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="mc-slot p-2">
                        <p className="font-pixel text-[8px] text-[#94A3B8]">OFERTĂ</p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-[#FFFF55] num">
                          {formatGlaci(auc.currentBid || auc.startingBid)} G
                        </p>
                      </div>
                      <div className="mc-slot p-2">
                        <p className="font-pixel text-[8px] text-[#94A3B8]">TIMP</p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono text-xs font-bold text-[#55FFFF] num">
                          <Clock className="h-3 w-3" />
                          {formatTimeLeft(auc.endsAt, nowMs)}
                        </p>
                      </div>
                    </div>

                    <p className="mt-2 text-[11px] text-[#94A3B8]">
                      Lider:{' '}
                      <strong className="text-white">
                        {auc.highestBidderUsername ?? 'Nimeni'}
                      </strong>{' '}
                      <span className="num">({auc.bidCount} oferte)</span>
                    </p>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <input
                      type="number"
                      min={auc.minNextBid}
                      value={bidAmounts[auc.id] ?? String(auc.minNextBid)}
                      onChange={(e) =>
                        setBidAmounts((prev) => ({ ...prev, [auc.id]: e.target.value }))
                      }
                      className="mc-input py-1.5 text-xs num"
                    />
                    <OreButton
                      variant="gold"
                      size="sm"
                      disabled={biddingId === auc.id || remainingMs <= 0}
                      onClick={() => handleBid(auc)}
                      className="shrink-0"
                    >
                      <McGavelIcon className="h-3.5 w-3.5" />
                      Bid
                    </OreButton>
                  </div>
                </McWindow>
              );
            })}
            {auctions.length === 0 && (
              <McWindow className="p-10 text-center text-xs text-[#64748B] md:col-span-2 xl:col-span-3">
                Nu există licitații active acum.
              </McWindow>
            )}
          </div>
        </div>
      )}

      {/* 3. BANCA NORDULUI & BURSA */}
      {subTab === 'bank' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <McWindow tone="gold" className="space-y-4 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="mc-slot flex h-12 w-12 items-center justify-center">
                  <McBankChestIcon className="h-8 w-8" />
                </div>
                <div>
                  <p className="font-pixel text-[9px] uppercase text-[#FFAA00]">Seif Monetar</p>
                  <h3 className="font-pixel text-base font-bold text-white mc-text-shadow-sm">
                    Banca Nordului
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    {bank ? `${bank.tierName} · Tier ${bank.tier}/5` : 'Se încarcă...'}
                  </p>
                </div>
              </div>
              <span className="border-2 border-[#22C55E] bg-[#0F2A1A] px-2 py-1 font-pixel text-[10px] text-[#55FF55]">
                {bank ? `${bank.interestRatePct}% / 24h` : '—'}
              </span>
            </div>

            <McDivider />

            {bank && (
              <>
                <div>
                  <div className="mb-1.5 flex justify-between text-xs num">
                    <span className="font-pixel text-[10px] text-[#94A3B8]">Sold</span>
                    <span className="font-bold text-[#FFFF55]">
                      {formatGlaci(bank.balance)} / {formatGlaci(bank.capacity)} G
                    </span>
                  </div>
                  <div className="mc-bar-track h-3.5">
                    <div
                      className="h-full bg-[#FACC15]"
                      style={{
                        width: `${Math.min(100, Math.round((bank.balance / Math.max(1, bank.capacity)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                {(() => {
                  const bankAmtNum = Math.max(0, Math.floor(Number(bankAmount) || 0));
                  const bankSliderMax = Math.max(100, bank.purseGlaci, bank.balance);
                  const step = bankSliderMax >= 10000 ? 100 : bankSliderMax >= 1000 ? 10 : 1;
                  return (
                    <div className="space-y-2.5">
                      <OreSlider
                        tone="gold"
                        label="Sumă Depunere / Retragere"
                        valueLabel={`${formatGlaci(bankAmtNum)} G`}
                        min={0}
                        max={bankSliderMax}
                        step={step}
                        value={Math.min(bankSliderMax, bankAmtNum)}
                        onChange={(val) => setBankAmount(val > 0 ? String(val) : '')}
                        segments={12}
                      />

                      <div className="flex flex-wrap gap-1.5">
                        <OreButton
                          size="sm"
                          variant="stone"
                          onClick={() =>
                            setBankAmount(String(Math.max(1, Math.floor(bank.purseGlaci * 0.25))))
                          }
                          disabled={bank.purseGlaci <= 0}
                        >
                          25% G
                        </OreButton>
                        <OreButton
                          size="sm"
                          variant="stone"
                          onClick={() =>
                            setBankAmount(String(Math.max(1, Math.floor(bank.purseGlaci * 0.5))))
                          }
                          disabled={bank.purseGlaci <= 0}
                        >
                          50% G
                        </OreButton>
                        <OreButton
                          size="sm"
                          variant="emerald"
                          onClick={() => setBankAmount(String(bank.purseGlaci))}
                          disabled={bank.purseGlaci <= 0}
                        >
                          Max Purse
                        </OreButton>
                        <OreButton
                          size="sm"
                          variant="ice"
                          onClick={() => setBankAmount(String(bank.balance))}
                          disabled={bank.balance <= 0}
                        >
                          Tot Seif
                        </OreButton>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <input
                          type="number"
                          min={1}
                          value={bankAmount}
                          onChange={(e) => setBankAmount(e.target.value)}
                          placeholder="Sumă Glaci..."
                          className="mc-input min-w-[130px] flex-1 num"
                        />
                        <OreButton
                          variant="emerald"
                          size="md"
                          disabled={bankBusy}
                          onClick={() => handleBankAction('deposit')}
                        >
                          Depune
                        </OreButton>
                        <OreButton
                          variant="stone"
                          size="md"
                          disabled={bankBusy}
                          onClick={() => handleBankAction('withdraw')}
                        >
                          Retrage
                        </OreButton>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <OreButton
                    variant="ice"
                    size="md"
                    fullWidth
                    disabled={bankBusy || bank.pendingInterest <= 0}
                    onClick={() => handleBankAction('interest')}
                  >
                    Dobândă (+{formatGlaci(bank.pendingInterest)}G)
                  </OreButton>
                  <OreButton
                    variant="gold"
                    size="md"
                    fullWidth
                    disabled={bankBusy || bank.upgradeCost === null}
                    onClick={() => handleBankAction('upgrade')}
                  >
                    {bank.upgradeCost !== null
                      ? `Upgrade (${formatGlaci(bank.upgradeCost)}G)`
                      : 'Tier Maxim'}
                  </OreButton>
                </div>

                <p className="text-[11px] text-[#94A3B8]">
                  Următoarea dobândă:{' '}
                  <span className="font-mono text-white">{formatShortDate(bank.nextInterestAt)}</span>
                </p>
              </>
            )}
          </McWindow>

          <McWindow className="space-y-3.5 p-4 sm:p-5">
            <div>
              <p className="font-pixel text-[9px] uppercase text-[#55FFFF]">Acțiuni Citadela</p>
              <h3 className="font-pixel text-base font-bold text-white mc-text-shadow-sm">
                Bursa Boreală
              </h3>
            </div>
            <McDivider />
            <div className="space-y-3">
              {stocks.map((st) => {
                const hold = holdings.find((h) => h.symbol === st.symbol);
                const isUp = st.change24hPct >= 0;
                return (
                  <div key={st.symbol} className="mc-panel-inset space-y-2 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="border border-[#FFAA00] bg-[#291E08] px-1.5 py-0.5 font-pixel text-[10px] font-bold text-[#FFFF55]">
                          {st.symbol}
                        </span>
                        <span className="ml-2 text-xs font-semibold text-white">{st.name}</span>
                      </div>
                      <div className="text-right num">
                        <span className="text-xs font-bold text-white">
                          {formatGlaci(st.price)} G
                        </span>
                        <span
                          className={`ml-2 text-[11px] font-bold ${
                            isUp ? 'text-[#55FF55]' : 'text-[#FF5555]'
                          }`}
                        >
                          {isUp ? '+' : ''}
                          {st.change24hPct.toFixed(2)}%
                        </span>
                      </div>
                    </div>

                    <PriceSparkline
                      points={st.history}
                      height={46}
                      positive={isUp}
                      tone={isUp ? 'gold' : 'trend'}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#94A3B8] num">
                        Deții: <strong className="text-white">{hold?.shares ?? 0}</strong>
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
                          className="mc-input w-20 py-1 text-xs num"
                        />
                        <OreButton
                          variant="emerald"
                          size="sm"
                          disabled={stockBusy === st.symbol}
                          onClick={() => handleTradeStock(st.symbol, 'buy')}
                        >
                          Buy
                        </OreButton>
                        <OreButton
                          variant="crimson"
                          size="sm"
                          disabled={stockBusy === st.symbol || !hold || hold.shares <= 0}
                          onClick={() => handleTradeStock(st.symbol, 'sell')}
                        >
                          Sell
                        </OreButton>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </McWindow>
        </div>
      )}

      {/* 4. SEIFUL PERSONAL (/claim) — AUTHENTIC 9-COLUMN MINECRAFT DOUBLE CHEST */}
      {subTab === 'vault' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <McWindow tone="slate" className="p-4 sm:p-5 lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <McChestIcon className="h-6 w-6" />
                <h3 className="font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                  Cufărul Citadelei (9 × {Math.ceil(chestSlotCount / 9)})
                </h3>
              </div>
              <OreButton
                variant="gold"
                size="sm"
                disabled={claimingAll || vaultReadyCount === 0}
                onClick={handleClaimAllVault}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${claimingAll ? 'animate-spin' : ''}`} />
                Revendică Tot (/claim)
              </OreButton>
            </div>

            <div className="mb-4 flex flex-wrap gap-1.5">
              {(['ready', 'queued_mc', 'claimed'] as const).map((st) => (
                <OreButton
                  key={st}
                  variant={vaultStatusFilter === st ? 'ice' : 'stone'}
                  size="sm"
                  onClick={() => setVaultStatusFilter(st)}
                >
                  {st === 'ready'
                    ? `Gata (${vaultReadyCount})`
                    : st === 'queued_mc'
                      ? 'În Coadă MC'
                      : 'Revendicate'}
                </OreButton>
              ))}
            </div>

            {/* 9-column authentic Minecraft Chest Grid with IceSlots */}
            <div className="mc-panel-inset overflow-x-auto bg-[#161922] p-2 md:overflow-visible">
              <div className="grid min-w-[360px] grid-cols-9 gap-1">
                {chestSlots.map((vi, idx) => {
                  const isSel = Boolean(vi && selectedVaultItem?.id === vi.id);
                  const col = idx % 9;
                  const align = col === 0 ? 'left' : col === 8 ? 'right' : 'center';
                  return (
                    <IceSlot
                      key={vi ? vi.id : `empty-${idx}`}
                      size="fill"
                      empty={!vi}
                      selected={isSel}
                      glint={Boolean(vi && vi.rarity !== 'common')}
                      rarity={vi?.rarity}
                      stackCount={vi?.quantity}
                      tooltipAlign={align}
                      onClick={vi ? () => setSelectedVaultItem(vi) : undefined}
                      ariaLabel={vi ? `${vi.itemName} (x${vi.quantity})` : 'Slot gol'}
                      item={
                        vi ? (
                          <McItemIcon
                            category={vi.category}
                            itemId={vi.itemId}
                            className="h-7 w-7 sm:h-8 sm:w-8"
                          />
                        ) : undefined
                      }
                      tooltip={
                        vi
                          ? {
                              title: vi.itemName,
                              rarity: vi.rarity,
                              subtitle: `${RARITY_CONFIG[vi.rarity].label} · ${vi.category}`,
                              lines: [
                                { label: 'Cantitate', value: `x${vi.quantity}`, color: '#FFFF55' },
                                { label: 'Sursă', value: vi.source, color: '#55FFFF' },
                                { label: 'Status', value: vi.status, color: '#55FF55' },
                              ],
                              footer: 'Click pentru detalii complete',
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            </div>
          </McWindow>

          {/* Purple Lore Tooltip Inspector for Selected Vault Slot */}
          <McWindow className="h-fit p-4 lg:col-span-4">
            <h4 className="mb-3 font-pixel text-xs font-bold uppercase text-[#FFAA00] mc-text-shadow-sm">
              Inspector Slot
            </h4>
            {selectedVaultItem ? (
              <div className="mc-tooltip p-4">
                <div className="flex items-center gap-3">
                  <IceSlot
                    size="md"
                    glint
                    rarity={selectedVaultItem.rarity}
                    stackCount={selectedVaultItem.quantity}
                    item={
                      <McItemIcon
                        category={selectedVaultItem.category}
                        itemId={selectedVaultItem.itemId}
                        className="h-8 w-8"
                      />
                    }
                  />
                  <div>
                    <p
                      className="font-pixel text-xs font-bold"
                      style={{ color: RARITY_CONFIG[selectedVaultItem.rarity].textHex }}
                    >
                      {selectedVaultItem.itemName}
                    </p>
                    <p className="font-pixel text-[10px] text-[#FFFF55]">
                      Cantitate: x{selectedVaultItem.quantity}
                    </p>
                  </div>
                </div>
                <div className="my-2.5 h-[1px] bg-[#5000FF]/50" />
                <div className="space-y-1 text-xs text-[#CBD5E1]">
                  <p>
                    Raritate: <RarityBadge rarity={selectedVaultItem.rarity} className="ml-1" />
                  </p>
                  <p>
                    Categorie: <span className="text-white">{selectedVaultItem.category}</span>
                  </p>
                  <p>
                    Sursă: <span className="text-[#55FFFF]">{selectedVaultItem.source}</span>
                  </p>
                  <p>
                    Status: <span className="text-[#55FF55]">{selectedVaultItem.status}</span>
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Adăugat: {formatShortDate(selectedVaultItem.createdAt)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mc-panel-inset py-10 text-center text-xs text-[#64748B]">
                Selectează un item din cufăr pentru detalii.
              </p>
            )}
          </McWindow>
        </div>
      )}
    </div>
  );
}
