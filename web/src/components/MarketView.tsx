import { useCallback, useEffect, useMemo, useState, type ComponentType, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Filter,
  Gavel,
  Handshake,
  Info,
  Landmark,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Vault,
  X,
  XCircle,
} from 'lucide-react';
import {
  api,
  ApiError,
  copyToClipboard,
  type AuctionEntry,
  type BankTransaction,
  type DeliveryItem,
  type EconomyOverviewResponse,
  type IntegrationStatus,
  type MarketItem,
  type TradeEntry,
  type User,
  type VaultItem,
} from '../api';
import {
  formatDateTimeRo,
  formatGalbeni,
  formatNumber,
  formatRelativeTimeRo,
  getRarityMeta,
  RARITY_META,
  RARITY_ORDER,
  type ItemRarity,
} from '../utils/format';
import {
  IntegrationBanner,
  IntegrationStatusBadge,
} from './shared/IntegrationBanner';
import { ItemCard, ItemIcon, type ItemDefinition } from './shared/ItemCard';

export type EconomyMode =
  | 'shops'
  | 'marketplace'
  | 'auctions'
  | 'bank'
  | 'vault'
  | 'deliveries'
  | 'trades';

export interface MarketViewProps {
  user: User;
  mode?: EconomyMode;
  onModeChange?: (mode: EconomyMode) => void;
  onUserUpdate: (user: User) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

interface ModeTabDef {
  id: EconomyMode;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
}

const MODE_TABS: readonly ModeTabDef[] = [
  { id: 'shops', label: 'Magazine NPC', shortLabel: 'NPC', icon: Store },
  { id: 'marketplace', label: 'Piața Jucătorilor', shortLabel: 'Piață', icon: ShoppingBag },
  { id: 'auctions', label: 'Casa de Licitații', shortLabel: 'Licitații', icon: Gavel },
  { id: 'bank', label: 'Bancă', shortLabel: 'Bancă', icon: Landmark },
  { id: 'vault', label: 'Seif Personal', shortLabel: 'Seif', icon: Vault },
  { id: 'deliveries', label: 'Centrul de Livrări', shortLabel: 'Livrări', icon: Truck },
  { id: 'trades', label: 'Negocieri & Schimburi', shortLabel: 'Schimburi', icon: Handshake },
] as const;

const VAULT_DEFAULT_CAPACITY = 54;
const MARKET_FEE_PERCENT = 5;

function marketItemToCardDef(item: MarketItem): ItemDefinition {
  return {
    id: item.id,
    name: item.name,
    rarity: item.rarity,
    category: item.category,
    priceGalbeni: item.price,
    description: item.isPlayerListing
      ? `Listat de ${item.seller} pe Piața Jucătorilor. Achiziția livrează obiectul în Centrul de Livrări (/claim).`
      : `Vândut de ${item.seller} la preț fix. Stocul și limitele sunt sincronizate cu IceLegendsCore.`,
  };
}

function vaultItemToCardDef(item: VaultItem): ItemDefinition {
  return {
    id: `vault-${item.id}`,
    name: item.itemName,
    rarity: item.rarity,
    quantity: item.quantity,
    category: 'Seif Personal',
    description: `Depozitat ${formatRelativeTimeRo(item.createdAt)} (${formatDateTimeRo(item.createdAt)}).`,
  };
}

function getDeliveryStatusMeta(status: string): {
  label: string;
  key: 'pending' | 'delivered' | 'failed';
  badgeClass: string;
  icon: ComponentType<{ className?: string }>;
} {
  const normalized = status.trim().toLowerCase();
  if (
    normalized === 'delivered' ||
    normalized === 'claimed' ||
    normalized === 'completed' ||
    normalized === 'livrat'
  ) {
    return {
      label: 'Livrat',
      key: 'delivered',
      badgeClass: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
      icon: CheckCircle2,
    };
  }
  if (normalized === 'failed' || normalized === 'error' || normalized === 'esuat') {
    return {
      label: 'Eșuat',
      key: 'failed',
      badgeClass: 'border-rose-400/30 bg-rose-500/12 text-rose-200',
      icon: XCircle,
    };
  }
  return {
    label: 'În așteptare',
    key: 'pending',
    badgeClass: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
    icon: Clock,
  };
}

function getTxCategory(type: string): 'deposit' | 'withdraw' | 'transfer' | 'market' | 'other' {
  const t = type.trim().toLowerCase();
  if (t.includes('deposit') || t.includes('depun')) return 'deposit';
  if (t.includes('withdraw') || t.includes('retrag')) return 'withdraw';
  if (t.includes('transfer')) return 'transfer';
  if (t.includes('market') || t.includes('shop') || t.includes('auction') || t.includes('buy') || t.includes('trade')) {
    return 'market';
  }
  return 'other';
}

function getTxLabel(type: string): string {
  const cat = getTxCategory(type);
  if (cat === 'deposit') return 'Depunere';
  if (cat === 'withdraw') return 'Retragere';
  if (cat === 'transfer') return 'Transfer';
  if (cat === 'market') return 'Piață / Licitație';
  return type || 'Tranzacție';
}

interface ParsedTradeSummary {
  offeredText: string;
  requestedText: string;
  priceGalbeni: number | null;
  initiatorConfirmed: boolean;
  partnerConfirmed: boolean;
  expiresAt: string | null;
  note: string | null;
}

function parseTradeSummary(summary: unknown): ParsedTradeSummary {
  if (typeof summary === 'string' && summary.trim()) {
    return {
      offeredText: summary.trim(),
      requestedText: 'Negociere în curs',
      priceGalbeni: null,
      initiatorConfirmed: false,
      partnerConfirmed: false,
      expiresAt: null,
      note: null,
    };
  }
  if (summary && typeof summary === 'object') {
    const record = summary as Record<string, unknown>;
    const offeredText =
      typeof record.offered === 'string'
        ? record.offered
        : typeof record.offer === 'string'
          ? record.offer
          : 'Ofertă personalizată';
    const requestedText =
      typeof record.requested === 'string'
        ? record.requested
        : typeof record.request === 'string'
          ? record.request
          : 'Contra-ofertă';
    const priceGalbeni =
      typeof record.priceGalbeni === 'number'
        ? record.priceGalbeni
        : typeof record.price === 'number'
          ? record.price
          : null;
    const initiatorConfirmed = Boolean(record.initiatorConfirmed);
    const partnerConfirmed = Boolean(record.partnerConfirmed);
    const expiresAt = typeof record.expiresAt === 'string' ? record.expiresAt : null;
    const note = typeof record.note === 'string' ? record.note : null;
    return {
      offeredText,
      requestedText,
      priceGalbeni,
      initiatorConfirmed,
      partnerConfirmed,
      expiresAt,
      note,
    };
  }
  return {
    offeredText: 'Schimb direct între jucători',
    requestedText: 'Detalii sincronizate din joc',
    priceGalbeni: null,
    initiatorConfirmed: false,
    partnerConfirmed: false,
    expiresAt: null,
    note: null,
  };
}

function getTradeStatusMeta(status: string): { label: string; badgeClass: string; active: boolean } {
  const s = status.trim().toLowerCase();
  if (s === 'completed' || s === 'accepted' || s === 'finalizat') {
    return {
      label: 'Finalizat',
      badgeClass: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
      active: false,
    };
  }
  if (s === 'confirmed' || s === 'confirmat') {
    return {
      label: 'Confirmat',
      badgeClass: 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]',
      active: true,
    };
  }
  if (s === 'expired' || s === 'cancelled' || s === 'rejected' || s === 'expirat') {
    return {
      label: s === 'expired' || s === 'expirat' ? 'Expirat' : 'Anulat',
      badgeClass: 'border-rose-400/30 bg-rose-500/12 text-rose-200',
      active: false,
    };
  }
  return {
    label: 'În negociere',
    badgeClass: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
    active: true,
  };
}

export function MarketView({
  user,
  mode,
  onModeChange,
  onUserUpdate,
  onNotify,
}: MarketViewProps) {
  const [internalMode, setInternalMode] = useState<EconomyMode>(mode ?? 'shops');

  useEffect(() => {
    if (mode) {
      setInternalMode(mode);
    }
  }, [mode]);

  const activeMode = mode ?? internalMode;

  const handleModeChange = useCallback(
    (next: EconomyMode) => {
      setInternalMode(next);
      onModeChange?.(next);
    },
    [onModeChange],
  );

  // Overview data
  const [overview, setOverview] = useState<EconomyOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Shop state
  const [shopSearch, setShopSearch] = useState('');
  const [shopCategory, setShopCategory] = useState<string>('all');
  const [shopQuantities, setShopQuantities] = useState<Record<string, number>>({});
  const [buyingId, setBuyingId] = useState<string | null>(null);

  // Marketplace state
  const [marketSearch, setMarketSearch] = useState('');
  const [marketRarity, setMarketRarity] = useState<'all' | ItemRarity>('all');
  const [marketCategory, setMarketCategory] = useState<string>('all');
  const [marketMinPrice, setMarketMinPrice] = useState('');
  const [marketMaxPrice, setMarketMaxPrice] = useState('');
  const [marketMinLevel, setMarketMinLevel] = useState('');
  const [confirmBuyItem, setConfirmBuyItem] = useState<MarketItem | null>(null);

  // Auctions state
  const [auctionFilter, setAuctionFilter] = useState<'all' | 'active' | 'ended'>('all');
  const [bidAmounts, setBidAmounts] = useState<Record<number, string>>({});

  // Bank state
  const [bankAction, setBankAction] = useState<'deposit' | 'withdraw' | 'transfer'>('deposit');
  const [bankAmount, setBankAmount] = useState('');
  const [transferTarget, setTransferTarget] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'deposit' | 'withdraw' | 'transfer' | 'market'>(
    'all',
  );
  const [txSearch, setTxSearch] = useState('');

  // Vault state
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultRarity, setVaultRarity] = useState<'all' | ItemRarity>('all');

  // Deliveries state
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'pending' | 'delivered' | 'failed'>(
    'all',
  );
  const [copiedClaim, setCopiedClaim] = useState(false);

  // Trades state
  const [tradeFilter, setTradeFilter] = useState<'all' | 'active' | 'history'>('all');

  const loadEconomy = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await api.economyOverview();
      setOverview(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Nu s-au putut încărca datele economiei.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadEconomy(false);
  }, [loadEconomy]);

  useEffect(() => {
    if (!confirmBuyItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirmBuyItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmBuyItem]);

  const integrationStatus: IntegrationStatus = overview?.integration.status ?? 'unconfigured';
  const economyEnabled = overview?.integration.economyEnabled ?? false;
  const deliveriesEnabled = overview?.integration.deliveriesEnabled ?? false;

  const walletCoins = overview?.bank?.wallet ?? user.coins;
  const bankCoins = overview?.bank?.bankCoins ?? user.bankCoins;
  const reservedCoins = overview?.bank?.reservedCoins ?? user.reservedCoins;

  const shops = overview?.shops ?? [];
  const marketplace = overview?.marketplace ?? [];
  const auctions = overview?.auctions ?? [];
  const transactions = overview?.bank?.transactions ?? [];
  const vaultItems = overview?.vault ?? [];
  const deliveries = overview?.deliveries ?? [];
  const trades = overview?.trades ?? [];

  const pendingDeliveriesCount = useMemo(
    () => deliveries.filter((d) => getDeliveryStatusMeta(d.status).key === 'pending').length,
    [deliveries],
  );

  // Derived categories for shops and marketplace
  const shopCategories = useMemo(() => {
    const set = new Set<string>();
    shops.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [shops]);

  const marketCategories = useMemo(() => {
    const set = new Set<string>();
    marketplace.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [marketplace]);

  // Filtered shops
  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    return shops.filter((item) => {
      if (shopCategory !== 'all' && item.category !== shopCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.seller.toLowerCase().includes(q)
      );
    });
  }, [shops, shopCategory, shopSearch]);

  // Filtered marketplace
  const filteredMarketplace = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    const minP = marketMinPrice.trim() ? Number(marketMinPrice) : null;
    const maxP = marketMaxPrice.trim() ? Number(marketMaxPrice) : null;
    const minLvl = marketMinLevel.trim() ? Number(marketMinLevel) : null;

    return marketplace.filter((item) => {
      if (marketCategory !== 'all' && item.category !== marketCategory) return false;
      if (marketRarity !== 'all') {
        const meta = getRarityMeta(item.rarity);
        if (meta.id !== marketRarity) return false;
      }
      if (minP !== null && Number.isFinite(minP) && item.price < minP) return false;
      if (maxP !== null && Number.isFinite(maxP) && item.price > maxP) return false;
      if (minLvl !== null && Number.isFinite(minLvl) && minLvl > 1) {
        // Level requirement metadata is enforced once item stats sync from IceLegendsCore
        if (user.level < minLvl) return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.seller.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [
    marketplace,
    marketCategory,
    marketRarity,
    marketMinPrice,
    marketMaxPrice,
    marketMinLevel,
    marketSearch,
    user.level,
  ]);

  // Filtered auctions
  const filteredAuctions = useMemo(() => {
    return auctions.filter((entry) => {
      const active =
        entry.status.toLowerCase() === 'active' && new Date(entry.endsAt).getTime() > Date.now();
      if (auctionFilter === 'active') return active;
      if (auctionFilter === 'ended') return !active;
      return true;
    });
  }, [auctions, auctionFilter]);

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txFilter !== 'all' && getTxCategory(tx.type) !== txFilter) return false;
      if (!q) return true;
      return (
        tx.type.toLowerCase().includes(q) ||
        (tx.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [transactions, txFilter, txSearch]);

  const marketTransactions = useMemo(
    () => transactions.filter((tx) => getTxCategory(tx.type) === 'market'),
    [transactions],
  );

  // Filtered vault
  const filteredVault = useMemo(() => {
    const q = vaultSearch.trim().toLowerCase();
    return vaultItems.filter((item) => {
      if (vaultRarity !== 'all' && getRarityMeta(item.rarity).id !== vaultRarity) return false;
      if (!q) return true;
      return item.itemName.toLowerCase().includes(q);
    });
  }, [vaultItems, vaultSearch, vaultRarity]);

  // Filtered deliveries
  const filteredDeliveries = useMemo(() => {
    return deliveries.filter((item) => {
      if (deliveryFilter === 'all') return true;
      return getDeliveryStatusMeta(item.status).key === deliveryFilter;
    });
  }, [deliveries, deliveryFilter]);

  // Filtered trades
  const filteredTrades = useMemo(() => {
    return trades.filter((entry) => {
      const meta = getTradeStatusMeta(entry.status);
      if (tradeFilter === 'active') return meta.active;
      if (tradeFilter === 'history') return !meta.active;
      return true;
    });
  }, [trades, tradeFilter]);

  // Actions
  async function handleBuyItem(item: MarketItem, quantity = 1) {
    if (!economyEnabled) {
      onNotify(
        'Economia live este indisponibilă până la conectarea serverului IceLegendsCore.',
        'error',
      );
      return;
    }
    const totalPrice = item.price * quantity;
    if (walletCoins < totalPrice) {
      onNotify(`Sold insuficient în portofel. Ai nevoie de ${formatGalbeni(totalPrice)}.`, 'error');
      return;
    }
    if (buyingId !== null) return;

    setBuyingId(item.id);
    try {
      const response = await api.buyMarketItem(item.id, quantity);
      onUserUpdate(response.user);
      setConfirmBuyItem(null);
      onNotify(
        `Ai cumpărat ${quantity > 1 ? `${quantity}× ` : ''}${item.name} pentru ${formatGalbeni(response.spent)}. Obiectul a fost trimis în Centrul de Livrări (/claim).`,
      );
      void loadEconomy(true);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Tranzacția nu a putut fi finalizată.',
        'error',
      );
    } finally {
      setBuyingId(null);
    }
  }

  function handleGatedBankSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!economyEnabled) {
      onNotify(
        'Operațiunile bancare necesită conexiune activă cu IceLegendsCore. Moneda nu poate fi emisă local.',
        'error',
      );
      return;
    }
    const parsedAmount = Math.floor(Number(bankAmount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      onNotify('Introdu o sumă validă în Galbeni.', 'error');
      return;
    }
    if (bankAction === 'transfer' && !transferTarget.trim()) {
      onNotify('Introdu numele jucătorului destinatar.', 'error');
      return;
    }
    onNotify(
      'Operațiunile bancare directe din panoul web vor fi activate odată cu endpoint-ul de sincronizare IceLegendsCore.',
      'info',
    );
  }

  function handleGatedAuctionBid(auction: AuctionEntry) {
    if (!economyEnabled) {
      onNotify(
        'Licitațiile live necesită conexiune activă cu IceLegendsCore pentru rezervarea Galbenilor.',
        'error',
      );
      return;
    }
    const minIncrement = Math.max(10, Math.ceil(auction.currentBid * 0.05));
    const minBid = auction.currentBid + minIncrement;
    const raw = Number(bidAmounts[auction.id] ?? minBid);
    if (!Number.isFinite(raw) || raw < minBid) {
      onNotify(`Oferta minimă este ${formatGalbeni(minBid)}.`, 'error');
      return;
    }
    if (walletCoins < raw) {
      onNotify('Fonduri insuficiente în portofel pentru această licitație.', 'error');
      return;
    }
    onNotify(
      'Plasarea ofertelor la licitații se sincronizează prin IceLegendsCore imediat ce modulul de licitații live este activ.',
      'info',
    );
  }

  async function handleCopyClaim() {
    const ok = await copyToClipboard('/claim');
    if (ok) {
      setCopiedClaim(true);
      onNotify('Comanda /claim a fost copiată în clipboard.');
      window.setTimeout(() => setCopiedClaim(false), 2000);
    }
  }

  const vaultUsedSlots = vaultItems.length;
  const vaultCapacityPct = Math.min(
    100,
    Math.round((vaultUsedSlots / VAULT_DEFAULT_CAPACITY) * 100),
  );

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Header + Balances */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold text-[#F8FAFC]">Economie & Piață</h1>
            <IntegrationStatusBadge status={integrationStatus} />
          </div>
          <p className="text-xs text-[#94A3B8]">
            Monedă oficială: <strong className="text-[#F8FAFC]">Galbeni</strong> · Sincronizată
            exclusiv cu serverul Minecraft IceLegendsCore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2">
            <Coins className="h-4 w-4 text-[#FBBF24]" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Portofel</p>
              <p className="font-mono text-xs font-semibold tabular-nums text-[#F8FAFC]">
                {formatGalbeni(walletCoins)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2">
            <Landmark className="h-4 w-4 text-[#38BDF8]" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Bancă</p>
              <p className="font-mono text-xs font-semibold tabular-nums text-[#F8FAFC]">
                {formatGalbeni(bankCoins)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2">
            <Clock className="h-4 w-4 text-amber-300" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Rezervați</p>
              <p className="font-mono text-xs font-semibold tabular-nums text-[#F8FAFC]">
                {formatGalbeni(reservedCoins)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadEconomy(true)}
            disabled={refreshing}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-3.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#38BDF8]/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Actualizează
          </button>
        </div>
      </div>

      {/* Top Pill Tab Bar */}
      <nav
        aria-label="Sub-secțiuni Economie"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {MODE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeMode === tab.id;
          const badgeCount =
            tab.id === 'deliveries' && pendingDeliveriesCount > 0
              ? pendingDeliveriesCount
              : tab.id === 'vault' && vaultItems.length > 0
                ? vaultItems.length
                : null;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleModeChange(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#F8FAFC]'
                  : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F8FAFC]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#38BDF8]' : 'text-[#94A3B8]'}`} />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
              {badgeCount !== null && (
                <span className="rounded-full bg-[#38BDF8]/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#7DD3FC]">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Honest Integration Banner whenever economy isn't connected */}
      {!economyEnabled && (
        <IntegrationBanner
          status={integrationStatus}
          title="Economia live așteaptă conectarea IceLegendsCore"
          description="Pentru a preveni generarea independentă de Galbeni sau obiecte, achizițiile, licitațiile, transferurile bancare și schimburile sunt blocate până la sincronizarea activă cu serverul Minecraft."
          actionLabel="Reverifică starea"
          onAction={() => void loadEconomy(true)}
          actionDisabled={refreshing}
        />
      )}

      {/* Main Content */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-white/[0.07] bg-[#13161D] py-24 text-sm text-[#94A3B8]">
          <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
          Se încarcă modulul economic...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-400/25 bg-[#13161D] p-8 text-center">
          <p className="text-sm text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadEconomy(false)}
            className="mt-4 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#38BDF8]/40"
          >
            Reîncearcă
          </button>
        </div>
      ) : (
        <>
          {/* 1. MAGAZINE NPC */}
          {activeMode === 'shops' && (
            <section className="space-y-5">
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#13161D] p-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Magazine NPC Oficiale
                  </h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Prețuri fixe în Galbeni, limite de achiziție și stoc controlat de server.
                    Vânzarea obiectelor către NPC se efectuează direct în joc.
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0C0E12] px-3 py-1.5 text-[11px] text-[#CBD5E1]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Prețuri fixe · Fără inflație web
                </span>
              </div>

              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShopCategory('all')}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      shopCategory === 'all'
                        ? 'border-white/[0.18] bg-[#F8FAFC] text-[#0C0E12]'
                        : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Toate ({shops.length})
                  </button>
                  {shopCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setShopCategory(cat)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        shopCategory === cat
                          ? 'border-white/[0.18] bg-[#F8FAFC] text-[#0C0E12]'
                          : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={shopSearch}
                    onChange={(e) => setShopSearch(e.target.value)}
                    placeholder="Caută obiect sau negustor..."
                    className="w-full rounded-xl border border-white/[0.08] bg-[#13161D] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                  />
                </div>
              </div>

              {filteredShops.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] py-16 text-center">
                  <Store className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    Nu există oferte NPC disponibile momentan.
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Catalogul magazinelor NPC se sincronizează din IceLegendsCore.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredShops.map((item) => {
                    const qty = shopQuantities[item.id] ?? 1;
                    const total = item.price * qty;
                    const affordable = walletCoins >= total;
                    const isBuying = buyingId === item.id;
                    const sellPreview = Math.max(1, Math.floor(item.price * 0.4));

                    return (
                      <ItemCard
                        key={item.id}
                        item={marketItemToCardDef(item)}
                        footer={
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                              <span>
                                Negustor: <strong className="text-[#CBD5E1]">{item.seller}</strong>
                              </span>
                              <span>Limită: max. 16 / comandă</span>
                            </div>

                            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0C0E12] px-2.5 py-1.5 text-[11px]">
                              <span className="text-[#94A3B8]">Previzualizare vânzare NPC</span>
                              <span className="font-mono text-[#CBD5E1]">
                                ~{formatGalbeni(sellPreview)} / buc
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <label htmlFor={`qty-${item.id}`} className="sr-only">
                                  Cantitate
                                </label>
                                <input
                                  id={`qty-${item.id}`}
                                  type="number"
                                  min={1}
                                  max={16}
                                  value={qty}
                                  disabled={!economyEnabled}
                                  onChange={(e) => {
                                    const next = Math.max(
                                      1,
                                      Math.min(16, Math.floor(Number(e.target.value) || 1)),
                                    );
                                    setShopQuantities((prev) => ({ ...prev, [item.id]: next }));
                                  }}
                                  className="w-14 rounded-lg border border-white/[0.1] bg-[#0C0E12] px-2 py-1.5 text-center font-mono text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]/50 disabled:opacity-50"
                                />
                                <span className="font-mono text-xs font-semibold text-[#FBBF24]">
                                  {formatGalbeni(total)}
                                </span>
                              </div>

                              <button
                                type="button"
                                disabled={!economyEnabled || !affordable || isBuying}
                                onClick={() => void handleBuyItem(item, qty)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3.5 py-2 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
                              >
                                {isBuying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                {!economyEnabled
                                  ? 'Indisponibil'
                                  : affordable
                                    ? 'Cumpără'
                                    : 'Fonduri insuficiente'}
                              </button>
                            </div>
                          </div>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 2. PIAȚA JUCĂTORILOR */}
          {activeMode === 'marketplace' && (
            <section className="space-y-5">
              {/* Fee notice */}
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#38BDF8]/20 bg-[#38BDF8]/[0.05] p-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
                  <p className="text-xs leading-relaxed text-[#CBD5E1]">
                    Listările jucătorilor includ o <strong className="text-[#F8FAFC]">taxă configurabilă de piață ({MARKET_FEE_PERCENT}%)</strong> la finalizare. Obiectele cumpărate sunt livrate automat în{' '}
                    <button
                      type="button"
                      onClick={() => handleModeChange('deliveries')}
                      className="font-semibold text-[#7DD3FC] underline-offset-2 hover:underline"
                    >
                      Centrul de Livrări (/claim)
                    </button>
                    .
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#7DD3FC]">
                  {filteredMarketplace.length} listări
                </span>
              </div>

              {/* Filters */}
              <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#13161D] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
                  <Filter className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Filtre Piață
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="relative lg:col-span-2">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={marketSearch}
                      onChange={(e) => setMarketSearch(e.target.value)}
                      placeholder="Caută obiect, categorie sau vânzător..."
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                    />
                  </div>

                  <select
                    value={marketCategory}
                    onChange={(e) => setMarketCategory(e.target.value)}
                    aria-label="Categorie"
                    className="rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3 py-2 text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]/50"
                  >
                    <option value="all">Toate categoriile</option>
                    {marketCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={marketMinPrice}
                      onChange={(e) => setMarketMinPrice(e.target.value)}
                      placeholder="Preț min"
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-2.5 py-2 font-mono text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                    />
                    <span className="text-[#64748B]">–</span>
                    <input
                      type="number"
                      min={0}
                      value={marketMaxPrice}
                      onChange={(e) => setMarketMaxPrice(e.target.value)}
                      placeholder="Preț max"
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-2.5 py-2 font-mono text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                    />
                  </div>

                  <input
                    type="number"
                    min={1}
                    value={marketMinLevel}
                    onChange={(e) => setMarketMinLevel(e.target.value)}
                    placeholder="Nivel minim"
                    className="rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3 py-2 font-mono text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                  />
                </div>

                {/* 7-tier rarity pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setMarketRarity('all')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                      marketRarity === 'all'
                        ? 'border-white/[0.2] bg-[#F8FAFC] text-[#0C0E12]'
                        : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Toate raritățile
                  </button>
                  {RARITY_ORDER.map((rId) => {
                    const meta = RARITY_META[rId];
                    const active = marketRarity === rId;
                    return (
                      <button
                        key={rId}
                        type="button"
                        onClick={() => setMarketRarity(rId)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? meta.badgeClass
                            : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.hex }}
                        />
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Listings */}
              {filteredMarketplace.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] py-16 text-center">
                  <ShoppingBag className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    Nicio listare de la jucători nu corespunde filtrelor.
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Listările active apar automat când jucătorii pun obiecte la vânzare pe server.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredMarketplace.map((item) => {
                    const affordable = walletCoins >= item.price;
                    return (
                      <ItemCard
                        key={item.id}
                        item={marketItemToCardDef(item)}
                        footer={
                          <div className="space-y-3">
                            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                              <span>
                                Vânzător: <strong className="text-[#CBD5E1]">{item.seller}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                                <Clock className="h-3 w-3" />
                                Expirare 48h
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-3">
                              <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#FBBF24]">
                                <Coins className="h-3.5 w-3.5" />
                                {formatGalbeni(item.price)}
                              </span>

                              <button
                                type="button"
                                disabled={!economyEnabled || !affordable}
                                onClick={() => setConfirmBuyItem(item)}
                                className="rounded-xl bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0C0E12] transition-colors hover:bg-[#E2E8F0] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
                              >
                                {!economyEnabled
                                  ? 'Indisponibil'
                                  : affordable
                                    ? 'Cumpără'
                                    : 'Insuficient'}
                              </button>
                            </div>
                          </div>
                        }
                      />
                    );
                  })}
                </div>
              )}

              {/* Market transaction history */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Istoric Tranzacții Piață
                </h3>
                {marketTransactions.length === 0 ? (
                  <p className="mt-3 text-xs text-[#94A3B8]">
                    Nu există încă tranzacții de piață înregistrate pentru contul tău.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-white/[0.06]">
                    {marketTransactions.slice(0, 8).map((tx) => (
                      <li
                        key={tx.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[#F8FAFC]">
                            {tx.note || getTxLabel(tx.type)}
                          </p>
                          <p className="text-[11px] text-[#94A3B8]">
                            {formatDateTimeRo(tx.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-semibold ${
                            tx.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {tx.amount >= 0 ? '+' : ''}
                          {formatGalbeni(tx.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {/* 3. CASA DE LICITAȚII */}
          {activeMode === 'auctions' && (
            <section className="space-y-5">
              {/* Reserved Galbeni notice */}
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <Gavel className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="text-xs leading-relaxed text-[#CBD5E1]">
                    <p className="font-semibold text-[#F8FAFC]">
                      Protecție Sold Rezervat & Rambursare Automată
                    </p>
                    <p className="mt-0.5 text-[#94A3B8]">
                      Când licitezi, suma este blocată în soldul tău{' '}
                      <strong className="text-amber-200">
                        Rezervat ({formatGalbeni(reservedCoins)})
                      </strong>
                      . Dacă oferta ta este depășită, IceLegendsCore returnează automat Galbenii în
                      portofel.
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {(['all', 'active', 'ended'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setAuctionFilter(tab)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        auctionFilter === tab
                          ? 'border-white/[0.2] bg-[#F8FAFC] text-[#0C0E12]'
                          : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {tab === 'all' ? 'Toate' : tab === 'active' ? 'Active' : 'Încheiate'}
                    </button>
                  ))}
                </div>
              </div>

              {filteredAuctions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] py-16 text-center">
                  <Gavel className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    Nu există licitații în această categorie.
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Licitațiile create în joc sau prin sistemul sincronizat apar aici cu cronometru
                    live și istoric de oferte.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredAuctions.map((auction) => {
                    const rarity = getRarityMeta(auction.rarity);
                    const minIncrement = Math.max(10, Math.ceil(auction.currentBid * 0.05));
                    const nextMinBid = auction.currentBid + minIncrement;
                    const isEnded =
                      auction.status.toLowerCase() !== 'active' ||
                      new Date(auction.endsAt).getTime() <= Date.now();
                    const bidInput = bidAmounts[auction.id] ?? String(nextMinBid);

                    return (
                      <article
                        key={auction.id}
                        className={`flex flex-col justify-between rounded-2xl border bg-[#13161D] p-5 ${rarity.borderClass}`}
                      >
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <ItemIcon
                                item={{ name: auction.itemName, rarity: auction.rarity }}
                                size="md"
                              />
                              <div className="min-w-0">
                                <span
                                  className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${rarity.badgeClass}`}
                                >
                                  {rarity.label}
                                </span>
                                <h3 className="mt-1 truncate font-display text-base font-bold text-[#F8FAFC]">
                                  {auction.itemName}
                                </h3>
                                <p className="text-xs text-[#94A3B8]">
                                  Vânzător:{' '}
                                  <strong className="text-[#CBD5E1]">{auction.sellerName}</strong>
                                </p>
                              </div>
                            </div>

                            <span
                              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                                isEnded
                                  ? 'border-white/[0.1] bg-white/[0.05] text-[#94A3B8]'
                                  : 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                              }`}
                            >
                              {isEnded ? 'Încheiată' : formatRelativeTimeRo(auction.endsAt)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/[0.07] bg-[#0C0E12] p-3 text-xs sm:grid-cols-3">
                            <div>
                              <p className="text-[10px] uppercase text-[#94A3B8]">Ofertă curentă</p>
                              <p className="mt-0.5 font-mono font-semibold text-[#FBBF24]">
                                {formatGalbeni(auction.currentBid)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase text-[#94A3B8]">Pas minim</p>
                              <p className="mt-0.5 font-mono font-semibold text-[#F8FAFC]">
                                +{formatGalbeni(minIncrement)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase text-[#94A3B8]">
                                Cumpărare directă
                              </p>
                              <p className="mt-0.5 font-mono font-semibold text-[#7DD3FC]">
                                {auction.buyoutPrice !== null
                                  ? formatGalbeni(auction.buyoutPrice)
                                  : 'Indisponibil'}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                            <span>
                              Cel mai bun ofertant:{' '}
                              <strong className="text-[#F8FAFC]">
                                {auction.highestBidder ?? 'Fără oferte încă'}
                              </strong>
                            </span>
                            <span className="font-mono text-[11px]">
                              Expiră: {formatDateTimeRo(auction.endsAt)}
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 border-t border-white/[0.07] pt-4">
                          {isEnded ? (
                            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                              <span>
                                Rezultat:{' '}
                                <strong className="text-[#F8FAFC]">
                                  {auction.highestBidder
                                    ? `Câștigat de ${auction.highestBidder}`
                                    : 'Fără oferte · Returnat vânzătorului'}
                                </strong>
                              </span>
                              <span className="text-emerald-300">Rambursări procesate</span>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <input
                                type="number"
                                min={nextMinBid}
                                value={bidInput}
                                disabled={!economyEnabled}
                                onChange={(e) =>
                                  setBidAmounts((prev) => ({
                                    ...prev,
                                    [auction.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 rounded-xl border border-white/[0.1] bg-[#0C0E12] px-3 py-2 font-mono text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]/50 disabled:opacity-50"
                              />
                              <button
                                type="button"
                                disabled={!economyEnabled}
                                onClick={() => handleGatedAuctionBid(auction)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
                              >
                                <Gavel className="h-3.5 w-3.5" />
                                Licitează
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 4. BANCĂ */}
          {activeMode === 'bank' && (
            <section className="space-y-5">
              {/* 3 Balance Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#94A3B8]">Sold Portofel</span>
                    <Coins className="h-4 w-4 text-[#FBBF24]" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#F8FAFC]">
                    {formatGalbeni(walletCoins)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    Disponibil imediat pentru cumpărături și schimburi.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#38BDF8]/25 bg-[#13161D] p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#94A3B8]">Cont Bancar</span>
                    <Landmark className="h-4 w-4 text-[#38BDF8]" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#F8FAFC]">
                    {formatGalbeni(bankCoins)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    Fonduri protejate în seiful bancar IceLegends.
                  </p>
                </div>

                <div className="rounded-2xl border border-amber-400/20 bg-[#13161D] p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#94A3B8]">Sold Rezervat</span>
                    <Clock className="h-4 w-4 text-amber-300" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#F8FAFC]">
                    {formatGalbeni(reservedCoins)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    Blocat temporar pentru licitații active și oferte în curs.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Operations panel */}
                <form
                  onSubmit={handleGatedBankSubmit}
                  className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-5"
                >
                  <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Operațiuni Bancare
                  </h2>

                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.07] bg-[#0C0E12] p-1">
                    {(
                      [
                        { id: 'deposit', label: 'Depunere', icon: ArrowDownLeft },
                        { id: 'withdraw', label: 'Retragere', icon: ArrowUpRight },
                        { id: 'transfer', label: 'Transfer', icon: Send },
                      ] as const
                    ).map((op) => {
                      const Icon = op.icon;
                      const active = bankAction === op.id;
                      return (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => setBankAction(op.id)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#1A1E28] text-[#F8FAFC]'
                              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {op.label}
                        </button>
                      );
                    })}
                  </div>

                  {bankAction === 'transfer' && (
                    <div>
                      <label
                        htmlFor="bank-recipient"
                        className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                      >
                        Jucător destinatar
                      </label>
                      <input
                        id="bank-recipient"
                        type="text"
                        value={transferTarget}
                        disabled={!economyEnabled}
                        onChange={(e) => setTransferTarget(e.target.value)}
                        placeholder="ex. FrostKnight"
                        className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50 disabled:opacity-50"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="bank-amount"
                      className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                    >
                      Sumă (Galbeni)
                    </label>
                    <input
                      id="bank-amount"
                      type="number"
                      min={1}
                      value={bankAmount}
                      disabled={!economyEnabled}
                      onChange={(e) => setBankAmount(e.target.value)}
                      placeholder="ex. 1000"
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50 disabled:opacity-50"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!economyEnabled}
                    className="w-full rounded-xl bg-[#38BDF8] py-2.5 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
                  >
                    {!economyEnabled
                      ? 'Necesită sincronizare IceLegendsCore'
                      : bankAction === 'deposit'
                        ? 'Depune în Bancă'
                        : bankAction === 'withdraw'
                          ? 'Retrage în Portofel'
                          : 'Trimite Transfer'}
                  </button>
                </form>

                {/* Filterable Transaction History */}
                <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-7">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                      Istoric Tranzacții
                    </h2>
                    <div className="relative w-full sm:w-52">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                      <input
                        type="text"
                        value={txSearch}
                        onChange={(e) => setTxSearch(e.target.value)}
                        placeholder="Filtrează după notă..."
                        className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'Toate' },
                        { id: 'deposit', label: 'Depuneri' },
                        { id: 'withdraw', label: 'Retrageri' },
                        { id: 'transfer', label: 'Transferuri' },
                        { id: 'market', label: 'Piață / Licitații' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTxFilter(f.id)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                          txFilter === f.id
                            ? 'border-white/[0.2] bg-[#F8FAFC] text-[#0C0E12]'
                            : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredTransactions.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/[0.08] py-12 text-center text-xs text-[#94A3B8]">
                      Nicio tranzacție înregistrată pentru filtrul selectat.
                    </div>
                  ) : (
                    <ul className="divide-y divide-white/[0.06]">
                      {filteredTransactions.map((tx: BankTransaction) => (
                        <li
                          key={tx.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md border border-white/[0.08] bg-[#0C0E12] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                                {getTxLabel(tx.type)}
                              </span>
                              <span className="truncate font-medium text-[#F8FAFC]">
                                {tx.note || 'Operațiune cont'}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#94A3B8]">
                              {formatDateTimeRo(tx.createdAt)} · Sold final:{' '}
                              <span className="font-mono text-[#CBD5E1]">
                                {formatGalbeni(tx.balanceAfter)}
                              </span>
                            </p>
                          </div>

                          <span
                            className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                              tx.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {tx.amount >= 0 ? '+' : ''}
                            {formatGalbeni(tx.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 5. SEIF PERSONAL */}
          {activeMode === 'vault' && (
            <section className="space-y-5">
              {/* Capacity + Upgrade info */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                        Seif Personal (Depozit Minecraft)
                      </h2>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        Spațiu sigur de stocare pentru obiectele tale din joc. Separat de{' '}
                        <button
                          type="button"
                          onClick={() => handleModeChange('deliveries')}
                          className="font-medium text-[#7DD3FC] hover:underline"
                        >
                          Centrul de Livrări (/claim)
                        </button>
                        .
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#F8FAFC]">
                      {vaultUsedSlots} / {VAULT_DEFAULT_CAPACITY} sloturi ({vaultCapacityPct}%)
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-[#38BDF8] transition-all"
                      style={{ width: `${vaultCapacityPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-[#38BDF8]/20 bg-[#38BDF8]/[0.05] p-5 lg:col-span-4">
                  <div>
                    <p className="font-display text-sm font-semibold text-[#F8FAFC]">
                      Extindere Capacitate Seif
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                      Nivelurile suplimentare de depozitare (+27 / +54 sloturi) se deblochează prin
                      progresie RPG și configurare IceLegendsCore — fără avantaje Pay-to-Win.
                    </p>
                  </div>
                  <span className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0C0E12] px-2.5 py-1 text-[11px] text-[#CBD5E1]">
                    <Vault className="h-3.5 w-3.5 text-[#38BDF8]" />
                    Nivel curent: Standard ({VAULT_DEFAULT_CAPACITY} sloturi)
                  </span>
                </div>
              </div>

              {/* Search & rarity filter */}
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVaultRarity('all')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium ${
                      vaultRarity === 'all'
                        ? 'border-white/[0.2] bg-[#F8FAFC] text-[#0C0E12]'
                        : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Toate ({vaultItems.length})
                  </button>
                  {RARITY_ORDER.map((rId) => {
                    const meta = RARITY_META[rId];
                    return (
                      <button
                        key={rId}
                        type="button"
                        onClick={() => setVaultRarity(rId)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium ${
                          vaultRarity === rId
                            ? meta.badgeClass
                            : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={vaultSearch}
                    onChange={(e) => setVaultSearch(e.target.value)}
                    placeholder="Caută în seif..."
                    className="w-full rounded-xl border border-white/[0.08] bg-[#13161D] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                  />
                </div>
              </div>

              {filteredVault.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] py-16 text-center">
                  <Package className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F8FAFC]">Seiful personal este gol.</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Obiectele depozitate în seiful tău din Minecraft vor fi sincronizate și afișate
                    aici.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredVault.map((item) => (
                    <ItemCard key={item.id} item={vaultItemToCardDef(item)} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 6. CENTRUL DE LIVRĂRI */}
          {activeMode === 'deliveries' && (
            <section className="space-y-5">
              {!deliveriesEnabled && (
                <IntegrationBanner
                  status={integrationStatus}
                  title="Livrările în joc așteaptă IceLegendsCore"
                  description="Coada de livrări este monitorizată, însă revendicarea efectivă prin comanda /claim necesită conectarea serverului Minecraft."
                  compact
                />
              )}

              {/* /claim Instruction Card */}
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#38BDF8]/25 bg-[#38BDF8]/[0.07] p-5 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#38BDF8]">
                    <Truck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                      Centrul de Livrări — Ridicare în joc cu{' '}
                      <code className="rounded bg-[#0C0E12] px-2 py-0.5 font-mono text-xs text-[#7DD3FC]">
                        /claim
                      </code>
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                      Aici ajung obiectele cumpărate din Piață, premiile câștigate la Licitații,
                      obiectele returnate și recompensele de la Evenimente. Secțiune strict separată
                      de Seiful Personal.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyClaim()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-[#0C0E12] transition-colors hover:bg-[#E2E8F0]"
                >
                  {copiedClaim ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedClaim ? 'Copiat /claim' : 'Copiază /claim'}
                </button>
              </div>

              {/* Status filters */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Toate (${deliveries.length})` },
                    { id: 'pending', label: `În așteptare (${pendingDeliveriesCount})` },
                    {
                      id: 'delivered',
                      label: `Livrate (${deliveries.filter((d) => getDeliveryStatusMeta(d.status).key === 'delivered').length})`,
                    },
                    {
                      id: 'failed',
                      label: `Eșuate (${deliveries.filter((d) => getDeliveryStatusMeta(d.status).key === 'failed').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDeliveryFilter(f.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      deliveryFilter === f.id
                        ? 'border-white/[0.2] bg-[#F8FAFC] text-[#0C0E12]'
                        : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredDeliveries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] py-16 text-center">
                  <Truck className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    Nu există livrări pentru filtrul selectat.
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Când cumperi un obiect sau câștigi o licitație, livrarea apare aici și poate fi
                    ridicată cu <code className="font-mono text-[#7DD3FC]">/claim</code>.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredDeliveries.map((delivery: DeliveryItem) => {
                    const statusMeta = getDeliveryStatusMeta(delivery.status);
                    const StatusIcon = statusMeta.icon;
                    return (
                      <div
                        key={delivery.id}
                        className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-4 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <ItemIcon
                            item={{
                              name: delivery.itemName,
                              rarity: 'rare',
                              quantity: delivery.quantity,
                            }}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-display text-sm font-semibold text-[#F8FAFC]">
                                {delivery.itemName}
                              </p>
                              <code className="rounded bg-[#0C0E12] px-2 py-0.5 font-mono text-[10px] text-[#94A3B8]">
                                {delivery.mcItem}
                              </code>
                            </div>
                            <p className="mt-1 text-[11px] text-[#94A3B8]">
                              Creat: {formatDateTimeRo(delivery.createdAt)} · Actualizat:{' '}
                              {formatRelativeTimeRo(delivery.updatedAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 font-mono text-xs text-[#F8FAFC]">
                            ×{formatNumber(delivery.quantity)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
                          >
                            <StatusIcon className="h-3.5 w-3.5" />
                            {statusMeta.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 7. NEGOCIERI & SCHIMBURI */}
          {activeMode === 'trades' && (
            <section className="space-y-5">
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#13161D] p-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Negocieri & Schimburi Directe
                  </h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Cereri de cumpărare, oferte comerciale și contraoferte cu confirmare obligatorie
                    din partea ambilor jucători și expirare automată.
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Toate' },
                      { id: 'active', label: 'În negociere' },
                      { id: 'history', label: 'Istoric' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTradeFilter(f.id)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        tradeFilter === f.id
                          ? 'border-white/[0.2] bg-[#F8FAFC] text-[#0C0E12]'
                          : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTrades.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] py-16 text-center">
                  <Handshake className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F8FAFC]">
                    Nu ai negocieri sau schimburi în această secțiune.
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Ofertele inițiate cu alți jucători pe server apar aici împreună cu starea
                    confirmării bilaterale.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredTrades.map((trade: TradeEntry) => {
                    const details = parseTradeSummary(trade.summary);
                    const statusMeta = getTradeStatusMeta(trade.status);

                    return (
                      <article
                        key={trade.id}
                        className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5"
                      >
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                              <span>{trade.initiatorName}</span>
                              <ArrowLeftRight className="h-4 w-4 text-[#38BDF8]" />
                              <span>{trade.partnerName}</span>
                            </div>
                            <span
                              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/[0.07] bg-[#0C0E12] p-3 text-xs sm:grid-cols-2">
                            <div>
                              <p className="text-[10px] uppercase text-[#94A3B8]">Ofertă</p>
                              <p className="mt-0.5 font-medium text-[#F8FAFC]">
                                {details.offeredText}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase text-[#94A3B8]">Solicitare</p>
                              <p className="mt-0.5 font-medium text-[#F8FAFC]">
                                {details.requestedText}
                              </p>
                            </div>
                          </div>

                          {details.priceGalbeni !== null && (
                            <p className="text-xs text-[#94A3B8]">
                              Preț negociat:{' '}
                              <strong className="font-mono text-[#FBBF24]">
                                {formatGalbeni(details.priceGalbeni)}
                              </strong>
                            </p>
                          )}

                          {/* Both-party confirmation indicator */}
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                                details.initiatorConfirmed
                                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                                  : 'border-white/[0.07] bg-[#0C0E12] text-[#94A3B8]'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {trade.initiatorName}:{' '}
                                {details.initiatorConfirmed ? 'Confirmat' : 'În așteptare'}
                              </span>
                            </div>
                            <div
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                                details.partnerConfirmed
                                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                                  : 'border-white/[0.07] bg-[#0C0E12] text-[#94A3B8]'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {trade.partnerName}:{' '}
                                {details.partnerConfirmed ? 'Confirmat' : 'În așteptare'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-[11px] text-[#94A3B8]">
                          <span>
                            Creat: {formatDateTimeRo(trade.createdAt)}
                            {details.expiresAt
                              ? ` · Expiră ${formatRelativeTimeRo(details.expiresAt)}`
                              : ''}
                          </span>
                          {statusMeta.active && (
                            <button
                              type="button"
                              disabled={!economyEnabled}
                              onClick={() =>
                                onNotify(
                                  'Confirmarea și contraofertele se finalizează prin sincronizarea IceLegendsCore.',
                                  'info',
                                )
                              }
                              className="rounded-lg border border-white/[0.1] bg-[#1A1E28] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#38BDF8]/40 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Contra-ofertă / Confirmă
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Purchase Confirmation Modal (Marketplace) */}
      {confirmBuyItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmare achiziție"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setConfirmBuyItem(null)}
        >
          <div
            className="w-full max-w-md animate-panel-in rounded-2xl border border-white/[0.1] bg-[#13161D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                Confirmă achiziția
              </h3>
              <button
                type="button"
                onClick={() => setConfirmBuyItem(null)}
                aria-label="Închide"
                className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0C0E12] p-3.5">
              <ItemIcon
                item={{
                  name: confirmBuyItem.name,
                  rarity: confirmBuyItem.rarity,
                  category: confirmBuyItem.category,
                }}
                size="md"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-[#F8FAFC]">
                  {confirmBuyItem.name}
                </p>
                <p className="text-xs text-[#94A3B8]">
                  Vânzător: <strong className="text-[#CBD5E1]">{confirmBuyItem.seller}</strong>
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Preț listare</span>
                <span className="font-mono font-semibold text-[#FBBF24]">
                  {formatGalbeni(confirmBuyItem.price)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Sold curent portofel</span>
                <span className="font-mono text-[#CBD5E1]">{formatGalbeni(walletCoins)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-white/[0.06] pt-2">
                <span className="text-[#94A3B8]">Sold estimat după achiziție</span>
                <span className="font-mono font-semibold text-[#F8FAFC]">
                  {formatGalbeni(Math.max(0, walletCoins - confirmBuyItem.price))}
                </span>
              </div>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-[#94A3B8]">
              Obiectul va fi adăugat în Centrul de Livrări și va putea fi ridicat în joc cu{' '}
              <code className="font-mono text-[#7DD3FC]">/claim</code>. Taxa de piață (
              {MARKET_FEE_PERCENT}%) este suportată conform setărilor serverului.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmBuyItem(null)}
                className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                Anulează
              </button>
              <button
                type="button"
                disabled={!economyEnabled || buyingId === confirmBuyItem.id}
                onClick={() => void handleBuyItem(confirmBuyItem, 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] hover:bg-[#7DD3FC] disabled:opacity-50"
              >
                {buyingId === confirmBuyItem.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirmă plata
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
