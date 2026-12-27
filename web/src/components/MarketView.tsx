import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Gem,
  Loader2,
  Package,
  Search,
  Sparkles,
  Sword,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  formatNumber,
  formatRelativeTime,
  getRarityMeta,
  type MarketItem,
  type User,
  type VaultItem,
} from '../api';

interface MarketViewProps {
  user: User;
  vaultOpen: boolean;
  onVaultOpenChange: (open: boolean) => void;
  onUserUpdate: (user: User) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

type CategoryFilter = 'all' | 'gear' | 'resources' | 'relics';

const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Toate' },
  { id: 'gear', label: 'Gear' },
  { id: 'resources', label: 'Resurse' },
  { id: 'relics', label: 'Relicve' },
];

function matchCategory(rawCategory: string, filter: CategoryFilter): boolean {
  if (filter === 'all') return true;
  const c = rawCategory.trim().toLowerCase();
  if (filter === 'gear') {
    return c.includes('gear') || c.includes('armor') || c.includes('weapon') || c.includes('arme') || c.includes('armur');
  }
  if (filter === 'resources') {
    return c.includes('res') || c.includes('block') || c.includes('material') || c.includes('item');
  }
  return c.includes('relic') || c.includes('myth') || c.includes('artifact') || c.includes('special');
}

function CategoryIcon({ category }: { category: string }) {
  const c = category.trim().toLowerCase();
  if (c.includes('gear') || c.includes('armor') || c.includes('weapon') || c.includes('arme')) {
    return <Sword className="h-4 w-4 text-[#94A3B8]" />;
  }
  if (c.includes('relic') || c.includes('artifact') || c.includes('special')) {
    return <Sparkles className="h-4 w-4 text-[#7DD3FC]" />;
  }
  return <Gem className="h-4 w-4 text-[#94A3B8]" />;
}

export function MarketView({
  user,
  vaultOpen,
  onVaultOpenChange,
  onUserUpdate,
  onNotify,
}: MarketViewProps) {
  const [items, setItems] = useState<MarketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [buyingId, setBuyingId] = useState<string | number | null>(null);

  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [claimingVault, setClaimingVault] = useState(false);

  const loadMarket = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.market();
      setItems(response.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-a putut încărca piața.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadVault = useCallback(async () => {
    setVaultLoading(true);
    try {
      const response = await api.vault();
      setVaultItems(response.items);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut încărca seiful.',
        'error',
      );
    } finally {
      setVaultLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadMarket();
  }, [loadMarket]);

  useEffect(() => {
    if (!vaultOpen) return;
    void loadVault();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onVaultOpenChange(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [vaultOpen, loadVault, onVaultOpenChange]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (!matchCategory(item.category, filter)) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.seller.toLowerCase().includes(query) ||
        item.rarity.toLowerCase().includes(query)
      );
    });
  }, [items, filter, search]);

  async function handleBuy(item: MarketItem) {
    if (buyingId !== null) return;
    if (user.coins < item.price) {
      onNotify('Fonduri insuficiente pentru acest item.', 'error');
      return;
    }

    setBuyingId(item.id);
    try {
      const response = await api.buyMarketItem(item.id, 1);
      onUserUpdate(response.user);
      onNotify(`Ai cumpărat ${item.name} pentru ${formatNumber(response.spent)} coins.`);
      if (vaultOpen) {
        void loadVault();
      }
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Achiziția a eșuat.',
        'error',
      );
    } finally {
      setBuyingId(null);
    }
  }

  async function handleClaimVault() {
    if (claimingVault || vaultItems.length === 0) return;
    setClaimingVault(true);
    try {
      const response = await api.claimVault();
      onUserUpdate(response.user);
      setVaultItems([]);
      onNotify(
        `${response.claimed} ${response.claimed === 1 ? 'item revendicat' : 'iteme revendicate'} în joc (/claim).`,
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-au putut revendica itemele.',
        'error',
      );
    } finally {
      setClaimingVault(false);
    }
  }

  return (
    <div className="space-y-6 animate-panel-in">
      <div
        className={`flex flex-col justify-between gap-4 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:px-6 ${
          user.vaultCount > 0
            ? 'border-[#38BDF8]/25 bg-[#38BDF8]/[0.07]'
            : 'border-white/[0.07] bg-[#13161D]'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              user.vaultCount > 0
                ? 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#38BDF8]'
                : 'border-white/[0.08] bg-[#1A1E28] text-[#94A3B8]'
            }`}
          >
            <Package className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-[#F8FAFC]">
              Seif <span className="font-mono text-xs text-[#7DD3FC]">/claim</span>
            </p>
            <p className="text-xs text-[#94A3B8]">
              {user.vaultCount > 0
                ? `Ai ${user.vaultCount} ${user.vaultCount === 1 ? 'item pregătit' : 'iteme pregătite'} pentru livrare în Minecraft.`
                : 'Itemele cumpărate pe web intră direct aici pentru ridicare.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onVaultOpenChange(true)}
          className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            user.vaultCount > 0
              ? 'bg-[#F8FAFC] text-[#0C0E12] hover:bg-[#E2E8F0]'
              : 'border border-white/[0.1] bg-[#1A1E28] text-[#F8FAFC] hover:border-white/[0.18]'
          }`}
        >
          <Package className="h-3.5 w-3.5" />
          Deschide Seiful{user.vaultCount > 0 ? ` (${user.vaultCount})` : ''}
        </button>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((entry) => {
            const active = filter === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setFilter(entry.id)}
                className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-white/[0.18] bg-[#F8FAFC] text-[#0C0E12]'
                    : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:border-white/[0.15] hover:text-[#F8FAFC]'
                }`}
              >
                {entry.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Caută item sau vânzător..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#13161D] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors focus:border-[#38BDF8]/50"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-[#94A3B8]">
          <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
          Se încarcă piața...
        </div>
      ) : error ? (
        <div className="surface-panel rounded-2xl p-8 text-center">
          <p className="text-sm text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadMarket()}
            className="mt-4 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 text-xs font-medium text-[#F8FAFC] hover:border-white/[0.2]"
          >
            Reîncearcă
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="surface-panel rounded-2xl py-16 text-center">
          <p className="text-sm text-[#94A3B8]">Niciun item nu corespunde filtrului selectat.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item) => {
            const rarity = getRarityMeta(item.rarity);
            const affordable = user.coins >= item.price;
            const isBuying = buyingId === item.id;

            return (
              <article
                key={item.id}
                className="surface-interactive flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0C0E12]">
                      <CategoryIcon category={item.category} />
                    </div>

                    <div className="flex items-center gap-2">
                      {item.isPlayerListing && (
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                          Jucător
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${rarity.textColor}`}>
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: rarity.dotColor }}
                        />
                        {rarity.label}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Vânzător: <span className="text-[#94A3B8]">{item.seller}</span>
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                  <div className="flex items-center gap-1.5">
                    <Coins className="h-3.5 w-3.5 text-[#38BDF8]" />
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#F8FAFC]">
                      {formatNumber(item.price)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isBuying || !affordable}
                    onClick={() => void handleBuy(item)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                      affordable
                        ? 'bg-[#F8FAFC] text-[#0C0E12] hover:bg-[#E2E8F0] disabled:opacity-60'
                        : 'border border-white/[0.07] bg-white/[0.04] text-[#64748B] cursor-not-allowed'
                    }`}
                    title={affordable ? undefined : 'Fonduri insuficiente'}
                  >
                    {isBuying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {affordable ? 'Cumpără' : 'Insuficient'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {vaultOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
          onClick={() => onVaultOpenChange(false)}
        >
          <aside
            className="animate-drawer-in flex h-full w-full max-w-md flex-col border-l border-white/[0.08] bg-[#13161D]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Seif /claim"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
                  Seif <span className="font-mono text-sm text-[#7DD3FC]">/claim</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Ridică itemele cumpărate direct în inventarul tău.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onVaultOpenChange(false)}
                className="rounded-lg p-1.5 text-[#94A3B8] transition-colors hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
                aria-label="Închide seiful"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {vaultLoading ? (
                <div className="flex items-center justify-center py-16 text-sm text-[#94A3B8]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#38BDF8]" />
                  Se încarcă seiful...
                </div>
              ) : vaultItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-16 text-center">
                  <Package className="mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#94A3B8]">Seiful este gol.</p>
                  <p className="mt-1 max-w-[220px] text-xs text-[#64748B]">
                    Tot ce cumperi din piață va apărea imediat aici.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {vaultItems.map((entry) => {
                    const rarity = getRarityMeta(entry.rarity);
                    return (
                      <li key={entry.id} className="flex items-center justify-between gap-4 py-3.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: rarity.dotColor }}
                            />
                            <p className="truncate text-sm font-medium text-[#F8FAFC]">
                              {entry.itemName}
                            </p>
                          </div>
                          <p className="mt-0.5 pl-3.5 text-[11px] text-[#64748B]">
                            {rarity.label} · {formatRelativeTime(entry.createdAt)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 font-mono text-xs tabular-nums text-[#F8FAFC]">
                          ×{entry.quantity}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="border-t border-white/[0.07] px-6 py-5">
              <button
                type="button"
                disabled={claimingVault || vaultItems.length === 0}
                onClick={() => void handleClaimVault()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#38BDF8] py-3 text-sm font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
              >
                {claimingVault ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Revendică tot (/claim)
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
