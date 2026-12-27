import { useEffect, useState } from 'react';
import { LogOut, Wifi, WifiOff } from 'lucide-react';
import {
  McBookIcon,
  McCoinIcon,
  McCommandBlockIcon,
  McChestIcon,
  McCrystalIcon,
  McFurnaceIcon,
  McGavelIcon,
  McGiftChestIcon,
  McLanternIcon,
  McPlayerHead,
  McCrownIcon,
  McEmeraldIcon,
} from './McIcons';
import { api, formatGlaci, getErrorMessage, liveSocket } from '../lib/api';
import type { ServerEvent, UserSummary } from '../types';

export type CitadelDestination =
  | { tab: 'hud' }
  | { tab: 'market'; subTab: 'exchange' | 'auctions' | 'bank' | 'vault' }
  | { tab: 'rpg'; subTab?: 'extractors' | 'hunts' | 'archon' | 'events' }
  | { tab: 'community' }
  | { tab: 'admin' };

interface CitadelMapProps {
  user: UserSummary;
  isStaff: boolean;
  wsConnected: boolean;
  onNavigate: (dest: CitadelDestination) => void;
  onUserUpdated: (user: UserSummary) => void;
  onLogout: () => void;
  onToast: (title: string, body: string, tone?: 'info' | 'success' | 'error') => void;
}

type BuildingId = 'codex' | 'market' | 'auctions' | 'vault' | 'forge' | 'tavern' | 'admin';

interface BuildingLore {
  id: BuildingId;
  title: string;
  subtitle: string;
  hotkey: string;
  color: string;
  statLabel: string;
  statValue: string;
  lines: string[];
  dest: CitadelDestination;
}

const SPRUCE_TREES = [
  { x: 64, y: 170, s: 1.05 },
  { x: 112, y: 265, s: 0.9 },
  { x: 62, y: 360, s: 1.1 },
  { x: 105, y: 465, s: 0.85 },
  { x: 1135, y: 178, s: 1.05 },
  { x: 1090, y: 278, s: 0.92 },
  { x: 1138, y: 372, s: 1.08 },
  { x: 1085, y: 472, s: 0.88 },
  { x: 215, y: 115, s: 0.85 },
  { x: 985, y: 118, s: 0.86 },
  { x: 175, y: 605, s: 0.9 },
  { x: 1030, y: 605, s: 0.9 },
  { x: 465, y: 255, s: 0.65 },
  { x: 735, y: 255, s: 0.65 },
];

function PixelSpruce({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${s})`} shapeRendering="crispEdges">
      {/* Ground snow shadow */}
      <rect x="-14" y="4" width="28" height="6" fill="#7D98B3" opacity="0.55" />
      {/* Trunk */}
      <rect x="-3" y="-6" width="6" height="12" fill="#4A2E19" />
      <rect x="-1" y="-6" width="2" height="12" fill="#633D22" />
      {/* Bottom tier */}
      <rect x="-16" y="-14" width="32" height="8" fill="#17382F" />
      <rect x="-14" y="-16" width="28" height="4" fill="#1F4A3E" />
      <rect x="-14" y="-18" width="12" height="3" fill="#E6F4FF" />
      <rect x="2" y="-18" width="12" height="3" fill="#DCEEFF" />
      {/* Mid tier */}
      <rect x="-12" y="-26" width="24" height="8" fill="#1F4A3E" />
      <rect x="-10" y="-28" width="20" height="4" fill="#2A6151" />
      <rect x="-10" y="-30" width="9" height="3" fill="#F0F9FF" />
      <rect x="3" y="-29" width="8" height="3" fill="#DCEEFF" />
      {/* Top tier */}
      <rect x="-8" y="-38" width="16" height="8" fill="#2A6151" />
      <rect x="-6" y="-42" width="12" height="5" fill="#F0F9FF" />
      <rect x="-3" y="-46" width="6" height="5" fill="#FFFFFF" />
    </g>
  );
}

function WatchTower({ x, y, lanternColor = '#55FFFF' }: { x: number; y: number; lanternColor?: string }) {
  return (
    <g transform={`translate(${x}, ${y})`} shapeRendering="crispEdges">
      <rect x="-24" y="14" width="48" height="10" fill="#0D1520" opacity="0.35" />
      {/* Deepslate tower shaft */}
      <rect x="-20" y="-38" width="40" height="56" fill="#283040" />
      <rect x="-20" y="-38" width="12" height="56" fill="#364054" />
      <rect x="8" y="-38" width="12" height="56" fill="#1B212C" />
      {/* Brick accents */}
      <rect x="-20" y="-20" width="40" height="2" fill="#151922" />
      <rect x="-20" y="0" width="40" height="2" fill="#151922" />
      {/* Narrow arrow slit window */}
      <rect x="-3" y="-28" width="6" height="12" fill="#090B10" />
      <rect x="-2" y="-25" width="4" height="7" fill={lanternColor} opacity="0.85" />
      {/* Battlement crown */}
      <rect x="-24" y="-48" width="48" height="12" fill="#39445A" />
      <rect x="-24" y="-54" width="10" height="6" fill="#46536E" />
      <rect x="-5" y="-54" width="10" height="6" fill="#39445A" />
      <rect x="14" y="-54" width="10" height="6" fill="#2A3242" />
      {/* Snow cap */}
      <rect x="-24" y="-56" width="10" height="3" fill="#F0F9FF" />
      <rect x="-5" y="-56" width="10" height="3" fill="#E0F2FE" />
      <rect x="14" y="-56" width="10" height="3" fill="#CFE6FA" />
      {/* Lantern post */}
      <rect x="-2" y="-66" width="4" height="10" fill="#1E293B" />
      <rect x="-4" y="-72" width="8" height="7" fill="#090B10" />
      <rect x="-2" y="-70" width="4" height="4" fill={lanternColor} className="mc-pulse" />
    </g>
  );
}

export function CitadelMap({
  user,
  isStaff,
  wsConnected,
  onNavigate,
  onUserUpdated,
  onLogout,
  onToast,
}: CitadelMapProps) {
  const [hovered, setHovered] = useState<BuildingId | null>(null);
  const [readyVaultCount, setReadyVaultCount] = useState(0);
  const [activeAuctionsCount, setActiveAuctionsCount] = useState(0);
  const [hasPolarNight, setHasPolarNight] = useState(false);
  const [marketAvgDelta, setMarketAvgDelta] = useState<number>(0);
  const [extractorsReady, setExtractorsReady] = useState(0);
  const [extractorsTotal, setExtractorsTotal] = useState(0);
  const [liveEvent, setLiveEvent] = useState<ServerEvent | null>(null);
  const [openTicketsCount, setOpenTicketsCount] = useState(0);
  const [claimingDaily, setClaimingDaily] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadStats() {
      const [vaultRes, aucRes, exchRes, extRes, evRes, adminRes] = await Promise.all([
        api.getVault('ready').catch(() => null),
        api.getAuctions('active').catch(() => null),
        api.getExchange().catch(() => null),
        api.getExtractors().catch(() => null),
        api.getEvents('live').catch(() => null),
        isStaff ? api.getAdminOverview().catch(() => null) : Promise.resolve(null),
      ]);
      if (!active) return;

      if (vaultRes) setReadyVaultCount(vaultRes.readyCount);
      if (aucRes) {
        setActiveAuctionsCount(aucRes.auctions.length);
        const now = Date.now();
        setHasPolarNight(
          aucRes.auctions.some((a) => {
            const rem = new Date(a.endsAt).getTime() - now;
            return rem > 0 && rem <= 60_000;
          }),
        );
      }
      if (exchRes && exchRes.items.length > 0) {
        const avg =
          exchRes.items.reduce((acc, it) => acc + it.change24hPct, 0) / exchRes.items.length;
        setMarketAvgDelta(avg);
      }
      if (extRes) {
        setExtractorsTotal(extRes.extractors.length);
        setExtractorsReady(extRes.extractors.filter((ex) => ex.storedQty > 0).length);
      }
      if (evRes && evRes.events.length > 0) {
        setLiveEvent(evRes.events[0]);
      }
      if (adminRes) {
        setOpenTicketsCount(adminRes.openTickets);
      }
    }
    void loadStats();
    return () => {
      active = false;
    };
  }, [isStaff]);

  useEffect(() => {
    const offEvent = liveSocket.on('event_launched', ({ event }) => {
      setLiveEvent(event);
    });
    const offTick = liveSocket.on('exchange_tick', (data) => {
      if (data.items.length > 0) {
        const avg =
          data.items.reduce((acc, it) => acc + it.change24hPct, 0) / data.items.length;
        setMarketAvgDelta(avg);
      }
    });
    const offSold = liveSocket.on('auction_sold', () => {
      setActiveAuctionsCount((c) => Math.max(0, c - 1));
    });
    return () => {
      offEvent();
      offTick();
      offSold();
    };
  }, []);

  async function handleQuickDaily() {
    setClaimingDaily(true);
    try {
      const res = await api.claimDailyCourier();
      onUserUpdated({
        ...user,
        glaci: res.purseGlaci,
        shards: user.shards + res.rewardShards,
        streakDays: res.streakDays,
        lastDailyAt: new Date().toISOString(),
      });
      onToast(
        'Curierul Nordului',
        `+${formatGlaci(res.rewardGlaci)} Glaci · +${res.rewardShards} Shards (Serie ${res.streakDays}z)!`,
        'success',
      );
    } catch (err) {
      onToast('Curierul Nordului', getErrorMessage(err), 'error');
    } finally {
      setClaimingDaily(false);
    }
  }

  const buildings: Record<BuildingId, BuildingLore> = {
    codex: {
      id: 'codex',
      title: 'Turnul Codexului',
      subtitle: 'Profil Erou & Inventar',
      hotkey: '2',
      color: '#55FFFF',
      statLabel: 'Nivel Erou',
      statValue: `Lv.${user.level} (${user.reputation} Rep)`,
      lines: [
        'Foaia personajului, XP și Elemente',
        'Curierul Zilnic & Conectare /linkweb',
        'Codex jucători & registru Glaci',
      ],
      dest: { tab: 'hud' },
    },
    market: {
      id: 'market',
      title: 'Piața de Gheață',
      subtitle: 'Bursă Live de Resurse',
      hotkey: '3',
      color: '#55FF55',
      statLabel: 'Puls 24h',
      statValue: `${marketAvgDelta >= 0 ? '+' : ''}${marketAvgDelta.toFixed(1)}%`,
      lines: [
        'Cumpără și vinde resurse instant',
        'Grafice live și Banca Nordului',
        'Actualizare automată prin WebSocket',
      ],
      dest: { tab: 'market', subTab: 'exchange' },
    },
    auctions: {
      id: 'auctions',
      title: 'Casa de Licitații',
      subtitle: 'Licitații & Noaptea Polară',
      hotkey: '3',
      color: '#C084FC',
      statLabel: 'Loturi Active',
      statValue: hasPolarNight
        ? `${activeAuctionsCount} · NOAPTE POLARĂ!`
        : `${activeAuctionsCount} active`,
      lines: [
        'Licitează pentru relicve rare',
        'Anti-snipe +60s în ultimul minut',
        'Listează iteme direct din Seif',
      ],
      dest: { tab: 'market', subTab: 'auctions' },
    },
    vault: {
      id: 'vault',
      title: 'Seiful Citadelei',
      subtitle: 'Cufăr Livrat (/claim)',
      hotkey: '3',
      color: '#FFAA00',
      statLabel: 'Gata de Claim',
      statValue: `${readyVaultCount} pachete`,
      lines: [
        'Inventar 9-coloane tip cufăr MC',
        'Trimite itemele direct în joc',
        'Folosește /claim pe server',
      ],
      dest: { tab: 'market', subTab: 'vault' },
    },
    forge: {
      id: 'forge',
      title: 'Forja & Arena',
      subtitle: 'Extractoare, Boss & Archon',
      hotkey: '4',
      color: '#FB923C',
      statLabel: 'Extractoare',
      statValue: `${extractorsReady}/${extractorsTotal || 0} cu resurse`,
      lines: [
        'Extractoare elementale & combustibil',
        'Contracte de vânătoare & Party',
        'Vot Consiliul de Gheață (Archon)',
      ],
      dest: { tab: 'rpg', subTab: 'extractors' },
    },
    tavern: {
      id: 'tavern',
      title: 'Taverna Nordului',
      subtitle: 'Chat MC, Clanuri & Bounty',
      hotkey: '5',
      color: '#FDE047',
      statLabel: 'Conexiune Chat',
      statValue: wsConnected ? 'Web ↔ MC LIVE' : 'Reconectare...',
      lines: [
        'Chat live tip Minecraft (#global/#trade)',
        'Afișe Bounty & Războaie de Clan',
        'Top Clasament & Tichete Suport',
      ],
      dest: { tab: 'community' },
    },
    admin: {
      id: 'admin',
      title: 'Bastionul Admin',
      subtitle: 'Command Block & RCON',
      hotkey: '6',
      color: '#FF5555',
      statLabel: 'Tichete Deschise',
      statValue: `${openTicketsCount} petiții`,
      lines: [
        'Event Launcher 1-click & Anunțuri',
        'Inbox moderare & Inspector jucători',
        'Consolă RCON live auditată',
      ],
      dest: { tab: 'admin' },
    },
  };

  const hoveredLore = hovered ? buildings[hovered] : null;
  const visibleBuildingList: BuildingLore[] = [
    buildings.codex,
    buildings.market,
    buildings.auctions,
    buildings.vault,
    buildings.forge,
    buildings.tavern,
    ...(isStaff ? [buildings.admin] : []),
  ];

  function renderBuildingIcon(id: BuildingId, cls = 'w-5 h-5') {
    switch (id) {
      case 'codex':
        return <McBookIcon className={cls} />;
      case 'market':
        return <McEmeraldIcon className={cls} />;
      case 'auctions':
        return <McGavelIcon className={cls} />;
      case 'vault':
        return <McChestIcon className={cls} />;
      case 'forge':
        return <McFurnaceIcon className={cls} />;
      case 'tavern':
        return <McLanternIcon className={cls} />;
      case 'admin':
        return <McCommandBlockIcon className={cls} />;
    }
  }

  return (
    <div className="relative flex flex-col gap-3">
      {/* COMPACT MINECRAFT HUD TOP STRIP */}
      <div className="mc-window px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Player Plaque */}
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <McPlayerHead username={user.username} avatarUrl={user.avatarUrl} size={36} />
              <span
                className={`absolute -bottom-1 -right-1 h-2.5 w-2.5 border border-[#090B10] ${
                  user.online ? 'bg-[#55FF55]' : 'bg-[#64748B]'
                }`}
                title={user.online ? 'Online în MC' : 'Offline în MC'}
              />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-pixel text-xs font-bold text-white mc-text-shadow-sm sm:text-sm">
                  {user.displayName}
                </span>
                {user.clanTag && (
                  <span className="font-pixel text-[10px] font-bold text-[#FFAA00] mc-text-shadow-sm">
                    [{user.clanTag}]
                  </span>
                )}
              </div>
              <p className="font-pixel text-[9px] uppercase tracking-wider text-[#55FFFF]">
                Lv.{user.level} · {user.role} · Citadela Nordului
              </p>
            </div>
          </div>

          {/* Live Event Pill */}
          {liveEvent && (
            <button
              type="button"
              onClick={() => onNavigate({ tab: 'rpg', subTab: 'events' })}
              className="hidden xl:inline-flex items-center gap-2 border-2 border-[#090B10] bg-[#2D1A42] px-2.5 py-1 shadow-[inset_1px_1px_0_#7E22CE] hover:bg-[#3B2257]"
            >
              <McCrownIcon className="h-4 w-4" />
              <span className="font-pixel text-[10px] text-[#FF55FF] mc-pulse">LIVE</span>
              <span className="font-pixel text-[10px] text-white">
                {liveEvent.title} ({liveEvent.multiplier}x)
              </span>
            </button>
          )}

          {/* Economy, Daily Courier, WS Beacon & Logout */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="mc-panel-inset flex items-center gap-3 px-2.5 py-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#FFFF55] num" title="Glaci">
                <McCoinIcon className="h-4 w-4" />
                <span className="mc-text-shadow-sm">{formatGlaci(user.glaci)}</span>
                <span className="font-pixel text-[9px] text-[#FFAA00]">G</span>
              </div>
              <span className="h-3.5 w-[2px] bg-[#2D3548]" aria-hidden="true" />
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#55FFFF] num" title="Shards">
                <McCrystalIcon className="h-4 w-4" />
                <span className="mc-text-shadow-sm">{formatGlaci(user.shards)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={claimingDaily}
              onClick={handleQuickDaily}
              className="mc-btn-gold px-2.5 py-1.5 text-[10px]"
              title="Revendică Curierul Zilnic"
            >
              <McGiftChestIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{claimingDaily ? '...' : 'Curier'}</span>
            </button>

            <span
              className={`inline-flex items-center gap-1 border-2 border-[#090B10] px-2 py-1 font-pixel text-[9px] font-bold uppercase ${
                wsConnected
                  ? 'bg-[#0F2A1A] text-[#55FF55] shadow-[inset_1px_1px_0_#22C55E]'
                  : 'bg-[#2C1216] text-[#FF5555] shadow-[inset_1px_1px_0_#DC2626]'
              }`}
              title={wsConnected ? 'WebSocket Live activ' : 'WebSocket deconectat'}
            >
              {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span className="hidden md:inline">{wsConnected ? 'LIVE' : 'OFF'}</span>
            </span>

            <button
              type="button"
              onClick={onLogout}
              className="mc-btn px-2 py-1.5 text-[10px]"
              title="Deconectare"
            >
              <LogOut className="h-3.5 w-3.5 text-[#FF5555]" />
            </button>
          </div>
        </div>
      </div>

      {/* INTERACTIVE CITADEL MAP VIEWPORT */}
      <div className="mc-window relative overflow-hidden bg-[#0E1829] p-1">
        <div className="relative w-full overflow-hidden border-2 border-[#090B10] bg-[#101C2E]">
          <svg
            viewBox="0 0 1200 660"
            className="block h-auto w-full select-none"
            role="img"
            aria-label="Harta interactivă Citadela Nordului IceLegends SMP RPG"
          >
            <defs>
              <linearGradient id="polarSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#081020" />
                <stop offset="45%" stopColor="#122640" />
                <stop offset="100%" stopColor="#1F3E61" />
              </linearGradient>
              <linearGradient id="beaconBeam" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#55FFFF" stopOpacity="0.65" />
                <stop offset="60%" stopColor="#38BDF8" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#A5F3FC" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="polarBeam" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#C084FC" stopOpacity="0.58" />
                <stop offset="70%" stopColor="#7E22CE" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#E9D5FF" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="adminBeam" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#FF5555" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#DC2626" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* 1. POLAR NIGHT SKY & AURORA */}
            <g shapeRendering="crispEdges">
              <rect x="0" y="0" width="1200" height="145" fill="url(#polarSky)" />
              {/* Pixel Aurora ribbons */}
              <rect x="60" y="24" width="220" height="12" fill="#22D3EE" opacity="0.16" />
              <rect x="140" y="36" width="280" height="10" fill="#34D399" opacity="0.14" />
              <rect x="340" y="22" width="320" height="14" fill="#22D3EE" opacity="0.12" />
              <rect x="740" y="28" width="290" height="12" fill="#A855F7" opacity="0.14" />
              <rect x="840" y="40" width="250" height="10" fill="#22D3EE" opacity="0.12" />
              {/* Pixel stars */}
              {[
                [42, 18], [130, 52], [248, 16], [385, 42], [492, 14], [612, 22],
                [720, 46], [835, 16], [960, 50], [1085, 22], [1152, 48], [540, 52],
              ].map(([sx, sy], i) => (
                <rect
                  key={i}
                  x={sx}
                  y={sy}
                  width={i % 3 === 0 ? 4 : 3}
                  height={i % 3 === 0 ? 4 : 3}
                  fill={i % 4 === 0 ? '#A5F3FC' : '#F8FAFC'}
                  opacity="0.8"
                  className={i % 2 === 0 ? 'mc-pulse' : undefined}
                />
              ))}
              {/* Distant snowy mountains */}
              <polygon points="0,145 90,65 180,145" fill="#1C314A" />
              <polygon points="90,65 125,95 90,95 65,90" fill="#6D94B8" />
              <polygon points="150,145 270,52 390,145" fill="#203854" />
              <polygon points="270,52 315,88 265,92 232,86" fill="#8AB2D6" />
              <polygon points="820,145 945,56 1070,145" fill="#203854" />
              <polygon points="945,56 988,88 940,94 904,88" fill="#8AB2D6" />
              <polygon points="1020,145 1125,68 1220,145" fill="#1A2E47" />
              <polygon points="1125,68 1160,94 1110,94" fill="#6D94B8" />
            </g>

            {/* 2. SNOWY TUNDRA TERRAIN */}
            <g shapeRendering="crispEdges">
              {/* Outer snow ground */}
              <rect x="0" y="128" width="1200" height="532" fill="#9BB6CE" />
              {/* Elevated snow patches */}
              <rect x="0" y="128" width="1200" height="44" fill="#B5CEE3" />
              <rect x="135" y="140" width="930" height="445" fill="#C7DDF0" />
              <rect x="165" y="162" width="870" height="404" fill="#DCECF9" />
              {/* Subtle tiled voxel snow highlights */}
              <rect x="200" y="210" width="48" height="24" fill="#ECF6FE" />
              <rect x="940" y="240" width="60" height="24" fill="#ECF6FE" />
              <rect x="210" y="425" width="52" height="28" fill="#ECF6FE" />
              <rect x="955" y="440" width="54" height="26" fill="#ECF6FE" />
              <rect x="30" y="200" width="60" height="32" fill="#B8D2E8" />
              <rect x="1105" y="290" width="65" height="36" fill="#B8D2E8" />
              {/* Bedrock/cliff edge rim along bottom */}
              <rect x="0" y="644" width="1200" height="16" fill="#1E2533" />
              <rect x="0" y="640" width="1200" height="6" fill="#5D748C" />
            </g>

            {/* 3. FROZEN WINDING GLACIAL RIVER */}
            <g shapeRendering="crispEdges">
              <path
                d="M0 545 L180 545 L250 572 L470 572 L525 595 L710 595 L775 568 L1010 568 L1085 592 L1200 592 L1200 638 L1065 638 L995 612 L795 612 L725 638 L500 638 L445 614 L230 614 L160 588 L0 588 Z"
                fill="#2F6E9C"
              />
              <path
                d="M0 552 L176 552 L246 579 L468 579 L522 602 L712 602 L777 575 L1008 575 L1082 599 L1200 599 L1200 630 L1068 630 L998 604 L792 604 L722 630 L504 630 L448 606 L234 606 L164 580 L0 580 Z"
                fill="#5BAEE0"
              />
              {/* Ice shine cracks */}
              <rect x="44" y="558" width="60" height="6" fill="#9ED9FA" />
              <rect x="275" y="586" width="90" height="6" fill="#9ED9FA" />
              <rect x="415" y="594" width="32" height="5" fill="#D4F0FF" />
              <rect x="815" y="582" width="76" height="6" fill="#9ED9FA" />
              <rect x="920" y="590" width="44" height="5" fill="#D4F0FF" />
              <rect x="1100" y="608" width="58" height="6" fill="#9ED9FA" />
            </g>

            {/* 4. DEEPSLATE FORTRESS COURTYARD WALLS */}
            <g shapeRendering="crispEdges">
              {/* Wall shadows */}
              <rect x="155" y="152" width="890" height="14" fill="#6F89A3" opacity="0.45" />
              <rect x="155" y="552" width="890" height="18" fill="#6F89A3" opacity="0.55" />
              {/* North Wall */}
              <rect x="160" y="128" width="880" height="28" fill="#2A3242" />
              <rect x="160" y="128" width="880" height="8" fill="#46526B" />
              <rect x="160" y="124" width="880" height="5" fill="#E6F4FF" />
              {/* West Wall */}
              <rect x="152" y="136" width="26" height="414" fill="#252C3B" />
              <rect x="152" y="136" width="8" height="414" fill="#3D485E" />
              <rect x="152" y="136" width="6" height="414" fill="#DCECF9" opacity="0.5" />
              {/* East Wall */}
              <rect x="1022" y="136" width="26" height="414" fill="#1E2430" />
              <rect x="1040" y="136" width="8" height="414" fill="#323B4F" />
              {/* South Wall left & right of Gate */}
              <rect x="156" y="534" width="388" height="28" fill="#2A3242" />
              <rect x="156" y="534" width="388" height="8" fill="#46526B" />
              <rect x="156" y="530" width="388" height="5" fill="#E6F4FF" />
              <rect x="656" y="534" width="388" height="28" fill="#2A3242" />
              <rect x="656" y="534" width="388" height="8" fill="#46526B" />
              <rect x="656" y="530" width="388" height="5" fill="#E6F4FF" />
              {/* Crenellations on south wall */}
              {[190, 250, 310, 370, 430, 490, 690, 750, 810, 870, 930, 990].map((cx) => (
                <rect key={cx} x={cx} y="524" width="22" height="10" fill="#3B465E" />
              ))}
              {/* South Gatehouse Pillars & Timber Bridge over river */}
              <rect x="536" y="514" width="24" height="52" fill="#353F54" />
              <rect x="640" y="514" width="24" height="52" fill="#262E3D" />
              <rect x="560" y="522" width="80" height="40" fill="#1B2230" />
              {/* Gate cyan banner */}
              <rect x="543" y="526" width="10" height="22" fill="#0EA5E9" />
              <rect x="647" y="526" width="10" height="22" fill="#0EA5E9" />
              {/* Bridge planks */}
              <rect x="556" y="558" width="88" height="82" fill="#633D22" />
              <rect x="552" y="558" width="8" height="82" fill="#472A15" />
              <rect x="640" y="558" width="8" height="82" fill="#472A15" />
              {[566, 580, 594, 608, 622].map((py) => (
                <rect key={py} x="560" y={py} width="80" height="4" fill="#8C5934" />
              ))}
            </g>

            {/* 5. COBBLESTONE CITADEL ROADS */}
            <g shapeRendering="crispEdges">
              {/* Vertical Main North-South Road */}
              <rect x="572" y="176" width="56" height="384" fill="#647082" />
              <rect x="578" y="176" width="44" height="384" fill="#7D8A9C" />
              {/* Horizontal East-West Road */}
              <rect x="295" y="346" width="610" height="48" fill="#647082" />
              <rect x="295" y="352" width="610" height="36" fill="#7D8A9C" />
              {/* Diagonal connector roads */}
              <rect x="330" y="255" width="248" height="26" fill="#717E91" />
              <rect x="622" y="255" width="248" height="26" fill="#717E91" />
              <rect x="440" y="476" width="320" height="28" fill="#717E91" />
              {/* Paving stone speckles */}
              {[
                [586, 200], [602, 232], [588, 420], [604, 468], [360, 360], [450, 372],
                [720, 360], [800, 372], [590, 504],
              ].map(([px, py], i) => (
                <rect key={i} x={px} y={py} width="12" height="8" fill="#9AA7B8" />
              ))}
            </g>

            {/* 6. CENTRAL PLAZA & FROST CRYSTAL BEACON */}
            <g transform="translate(600, 365)" shapeRendering="crispEdges">
              {/* Plaza stepped octagon stone floor */}
              <rect x="-86" y="-44" width="172" height="88" fill="#475569" />
              <rect x="-78" y="-50" width="156" height="100" fill="#64748B" />
              <rect x="-66" y="-38" width="132" height="76" fill="#94A3B8" />
              <rect x="-46" y="-26" width="92" height="52" fill="#BAE6FD" />
              {/* Beacon Beam rising skyward */}
              <rect x="-12" y="-360" width="24" height="340" fill="url(#beaconBeam)" />
              {/* Pedestal */}
              <rect x="-26" y="-12" width="52" height="24" fill="#1E293B" />
              <rect x="-20" y="-18" width="40" height="12" fill="#334155" />
              <rect x="-14" y="-22" width="28" height="8" fill="#E0F2FE" />
              {/* Floating Frost Crystal */}
              <g className="mc-float">
                <rect x="-10" y="-56" width="20" height="26" fill="#0EA5E9" />
                <rect x="-6" y="-64" width="12" height="42" fill="#38BDF8" />
                <rect x="-4" y="-58" width="8" height="28" fill="#A5F3FC" />
                <rect x="-2" y="-54" width="4" height="14" fill="#FFFFFF" />
              </g>
              {/* Floating ice ring pips */}
              <rect x="-28" y="-44" width="6" height="6" fill="#55FFFF" className="mc-beacon-anim" />
              <rect x="22" y="-38" width="6" height="6" fill="#A5F3FC" className="mc-beacon-anim" />
            </g>

            {/* Decorative Spruce Trees */}
            {SPRUCE_TREES.map((t, idx) => (
              <PixelSpruce key={idx} x={t.x} y={t.y} s={t.s} />
            ))}

            {/* 4 Corner Watchtowers */}
            <WatchTower x={165} y={142} lanternColor="#55FFFF" />
            <WatchTower x={1035} y={142} lanternColor="#C084FC" />
            <WatchTower x={165} y={536} lanternColor="#FFAA00" />
            <WatchTower x={1035} y={536} lanternColor="#FDE047" />

            {/* =================================================================
                7. CLICKABLE ISOMETRIC MINECRAFT BUILDINGS
                ================================================================= */}

            {/* 7A. NORTH KEEP — Bastionul Admin (clickable for Staff, decorative gatehouse otherwise) */}
            {isStaff ? (
              <g transform="translate(600, 128)">
                <g
                  className="citadel-building citadel-building-admin"
                  role="button"
                  tabIndex={0}
                  aria-label="Deschide Bastionul Admin"
                  onMouseEnter={() => setHovered('admin')}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered('admin')}
                  onBlur={() => setHovered(null)}
                  onClick={() => onNavigate({ tab: 'admin' })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigate({ tab: 'admin' });
                    }
                  }}
                  shapeRendering="crispEdges"
                >
                {/* Redstone beacon beam */}
                <rect x="-10" y="-128" width="20" height="80" fill="url(#adminBeam)" />
                {/* Shadow */}
                <rect x="-66" y="18" width="132" height="16" fill="#090B10" opacity="0.45" />
                {/* Obsidian keep base */}
                <rect x="-56" y="-52" width="112" height="74" fill="#1C1221" />
                <rect x="-56" y="-52" width="26" height="74" fill="#2B1C33" />
                <rect x="30" y="-52" width="26" height="74" fill="#140C17" />
                {/* Crimson side spires */}
                <rect x="-70" y="-76" width="24" height="92" fill="#2A1219" />
                <rect x="46" y="-76" width="24" height="92" fill="#210D13" />
                <rect x="-72" y="-84" width="28" height="10" fill="#991B1B" />
                <rect x="44" y="-84" width="28" height="10" fill="#7F1D1D" />
                {/* Glowing redstone slits */}
                <rect x="-61" y="-54" width="6" height="18" fill="#FF5555" className="mc-pulse" />
                <rect x="55" y="-54" width="6" height="18" fill="#FF5555" className="mc-pulse" />
                {/* Main portal gate */}
                <rect x="-18" y="-14" width="36" height="36" fill="#09050A" />
                <rect x="-12" y="-8" width="24" height="30" fill="#7F1D1D" />
                <rect x="-6" y="-2" width="12" height="24" fill="#DC2626" />
                {/* Floating Command Block above tower */}
                <g transform="translate(0, -76)">
                  <g className="mc-float">
                    <rect x="-14" y="-14" width="28" height="28" fill="#090B10" />
                    <rect x="-11" y="-11" width="22" height="22" fill="#7C3AED" />
                    <rect x="-6" y="-6" width="12" height="12" fill="#18121E" />
                    <rect x="-4" y="-4" width="4" height="4" fill="#FF5555" />
                    <rect x="1" y="-4" width="3" height="3" fill="#55FFFF" />
                    <rect x="-4" y="1" width="3" height="3" fill="#55FF55" />
                    <rect x="1" y="1" width="3" height="3" fill="#FFFF55" />
                  </g>
                </g>
                {/* Floating Sign Banner */}
                <g transform="translate(0, 36)">
                  <rect x="-78" y="-13" width="156" height="26" fill="#261015" />
                  <rect x="-76" y="-11" width="152" height="22" fill="#45131E" />
                  <rect x="-76" y="-11" width="152" height="2" fill="#FF5555" />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill="#FFE4E6"
                    fontFamily="Silkscreen, monospace"
                    fontSize="11"
                    fontWeight="700"
                  >
                    BASTION ADMIN
                  </text>
                  {openTicketsCount > 0 && (
                    <g transform="translate(76, -11)">
                      <rect x="-12" y="-10" width="24" height="18" fill="#DC2626" />
                      <rect x="-14" y="-8" width="2" height="14" fill="#090B10" />
                      <rect x="12" y="-8" width="2" height="14" fill="#090B10" />
                      <text x="0" y="3" textAnchor="middle" fill="#FFFFFF" fontFamily="Silkscreen, monospace" fontSize="9" fontWeight="700">
                        {openTicketsCount}
                      </text>
                    </g>
                  )}
                </g>
              </g>
              </g>
            ) : (
              <g transform="translate(600, 128)" shapeRendering="crispEdges">
                <rect x="-54" y="-46" width="108" height="68" fill="#252E3F" />
                <rect x="-54" y="-46" width="24" height="68" fill="#354259" />
                <rect x="-64" y="-66" width="22" height="82" fill="#2A3447" />
                <rect x="42" y="-66" width="22" height="82" fill="#1D2432" />
                <rect x="-66" y="-70" width="26" height="6" fill="#E6F4FF" />
                <rect x="40" y="-70" width="26" height="6" fill="#DCECF9" />
                <rect x="-18" y="-16" width="36" height="38" fill="#141923" />
                <rect x="-12" y="-8" width="24" height="30" fill="#0C4A6E" />
                <rect x="-56" y="-28" width="10" height="24" fill="#38BDF8" />
                <rect x="46" y="-28" width="10" height="24" fill="#38BDF8" />
              </g>
            )}

            {/* 7B. TURNUL CODEXULUI (North-West → hud) */}
            <g transform="translate(315, 224)">
            <g
              className="citadel-building"
              role="button"
              tabIndex={0}
              aria-label="Deschide Turnul Codexului"
              onMouseEnter={() => setHovered('codex')}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered('codex')}
              onBlur={() => setHovered(null)}
              onClick={() => onNavigate({ tab: 'hud' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate({ tab: 'hud' });
                }
              }}
              shapeRendering="crispEdges"
            >
              <rect x="-58" y="34" width="116" height="16" fill="#0D1520" opacity="0.35" />
              {/* Annex library room */}
              <rect x="10" y="-14" width="44" height="52" fill="#2A3A4F" />
              <rect x="10" y="-20" width="48" height="8" fill="#1B6B8A" />
              <rect x="10" y="-24" width="48" height="5" fill="#E6F4FF" />
              <rect x="22" y="2" width="18" height="16" fill="#55FFFF" opacity="0.85" />
              {/* Main tall wizard tower */}
              <rect x="-46" y="-66" width="66" height="104" fill="#263142" />
              <rect x="-46" y="-66" width="22" height="104" fill="#3A4A63" />
              <rect x="4" y="-66" width="16" height="104" fill="#1A222E" />
              {/* Cyan glowing library windows */}
              <rect x="-24" y="-44" width="14" height="18" fill="#090B10" />
              <rect x="-22" y="-42" width="10" height="14" fill="#55FFFF" />
              <rect x="-24" y="-12" width="14" height="18" fill="#090B10" />
              <rect x="-22" y="-10" width="10" height="14" fill="#38BDF8" />
              {/* Entrance arch */}
              <rect x="-24" y="16" width="22" height="22" fill="#090B10" />
              <rect x="-20" y="20" width="14" height="18" fill="#78350F" />
              {/* Prismarine pointed roof + snow */}
              <rect x="-54" y="-76" width="82" height="12" fill="#0E7490" />
              <rect x="-44" y="-90" width="62" height="14" fill="#0891B2" />
              <rect x="-32" y="-104" width="38" height="14" fill="#06B6D4" />
              <rect x="-20" y="-118" width="14" height="14" fill="#E0F2FE" />
              <rect x="-15" y="-128" width="4" height="10" fill="#55FFFF" />
              <rect x="-54" y="-78" width="32" height="4" fill="#F0F9FF" />
              <rect x="-44" y="-92" width="22" height="4" fill="#E0F2FE" />
              {/* Floating Sign Banner */}
              <g transform="translate(0, 52)">
                <rect x="-78" y="-13" width="156" height="26" fill="#0E1726" />
                <rect x="-76" y="-11" width="152" height="22" fill="#172A40" />
                <rect x="-76" y="-11" width="152" height="2" fill="#55FFFF" />
                <text x="0" y="4" textAnchor="middle" fill="#E0F7FF" fontFamily="Silkscreen, monospace" fontSize="11" fontWeight="700">
                  TURNUL CODEX
                </text>
                {/* Live Level badge */}
                <g transform="translate(76, -12)">
                  <rect x="-22" y="-10" width="44" height="18" fill="#090B10" />
                  <rect x="-20" y="-8" width="40" height="14" fill="#15803D" />
                  <text x="0" y="3" textAnchor="middle" fill="#BBF7D0" fontFamily="Silkscreen, monospace" fontSize="9" fontWeight="700">
                    Lv.{user.level}
                  </text>
                </g>
              </g>
            </g>
            </g>

            {/* 7C. CASA DE LICITAȚII & NOAPTEA POLARĂ (North-East → market/auctions) */}
            <g transform="translate(885, 224)">
            <g
              className="citadel-building citadel-building-auction"
              role="button"
              tabIndex={0}
              aria-label="Deschide Casa de Licitații"
              onMouseEnter={() => setHovered('auctions')}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered('auctions')}
              onBlur={() => setHovered(null)}
              onClick={() => onNavigate({ tab: 'market', subTab: 'auctions' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate({ tab: 'market', subTab: 'auctions' });
                }
              }}
              shapeRendering="crispEdges"
            >
              {/* Polar Night Purple Beacon */}
              <rect x="-12" y="-210" width="24" height="150" fill="url(#polarBeam)" />
              <rect x="-72" y="34" width="144" height="16" fill="#0D1520" opacity="0.38" />
              {/* Grand obsidian & amethyst hall */}
              <rect x="-64" y="-36" width="128" height="74" fill="#231934" />
              <rect x="-64" y="-36" width="30" height="74" fill="#32234B" />
              <rect x="34" y="-36" width="30" height="74" fill="#181024" />
              {/* Gold columns */}
              <rect x="-52" y="-28" width="8" height="66" fill="#CA8A04" />
              <rect x="-24" y="-28" width="8" height="66" fill="#EAB308" />
              <rect x="16" y="-28" width="8" height="66" fill="#EAB308" />
              <rect x="44" y="-28" width="8" height="66" fill="#A16207" />
              {/* Glowing violet stained windows */}
              <rect x="-40" y="-20" width="12" height="22" fill="#C084FC" />
              <rect x="28" y="-20" width="12" height="22" fill="#C084FC" />
              {/* Entrance portal */}
              <rect x="-14" y="4" width="28" height="34" fill="#090612" />
              <rect x="-10" y="8" width="20" height="30" fill="#7E22CE" opacity="0.9" />
              {/* Stepped amethyst roof + gold crest */}
              <rect x="-72" y="-48" width="144" height="14" fill="#4C1D95" />
              <rect x="-56" y="-62" width="112" height="14" fill="#6D28D9" />
              <rect x="-36" y="-76" width="72" height="14" fill="#7E22CE" />
              <rect x="-16" y="-88" width="32" height="12" fill="#FACC15" />
              <rect x="-68" y="-50" width="42" height="4" fill="#F3E8FF" />
              <rect x="28" y="-50" width="36" height="4" fill="#E9D5FF" />
              {/* Floating Sign Banner */}
              <g transform="translate(0, 52)">
                <rect x="-80" y="-13" width="160" height="26" fill="#170C26" />
                <rect x="-78" y="-11" width="156" height="22" fill="#2E164A" />
                <rect x="-78" y="-11" width="156" height="2" fill="#C084FC" />
                <text x="0" y="4" textAnchor="middle" fill="#F3E8FF" fontFamily="Silkscreen, monospace" fontSize="11" fontWeight="700">
                  LICITAȚII
                </text>
                {/* Badge */}
                <g transform="translate(76, -12)">
                  <rect x="-20" y="-10" width="40" height="18" fill="#090B10" />
                  <rect
                    x="-18"
                    y="-8"
                    width="36"
                    height="14"
                    fill={hasPolarNight ? '#C026D3' : '#6D28D9'}
                    className={hasPolarNight ? 'mc-pulse' : undefined}
                  />
                  <text x="0" y="3" textAnchor="middle" fill="#FFFFFF" fontFamily="Silkscreen, monospace" fontSize="9" fontWeight="700">
                    {activeAuctionsCount}
                  </text>
                </g>
              </g>
            </g>
            </g>

            {/* 7D. FORJA EXTRACTOARELOR & ARENA (West-Center → rpg) */}
            <g transform="translate(278, 386)">
            <g
              className="citadel-building"
              role="button"
              tabIndex={0}
              aria-label="Deschide Forja Extractoarelor și Arena RPG"
              onMouseEnter={() => setHovered('forge')}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered('forge')}
              onBlur={() => setHovered(null)}
              onClick={() => onNavigate({ tab: 'rpg', subTab: 'extractors' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate({ tab: 'rpg', subTab: 'extractors' });
                }
              }}
              shapeRendering="crispEdges"
            >
              {/* Smoke rising from blast furnace chimney */}
              <rect x="-46" y="-110" width="14" height="14" fill="#CBD5E1" className="mc-smoke" />
              <rect x="-42" y="-120" width="12" height="12" fill="#94A3B8" className="mc-smoke-delay" />
              {/* Ground shadow */}
              <rect x="-74" y="32" width="148" height="16" fill="#0D1520" opacity="0.38" />
              {/* Stone brick forge body */}
              <rect x="-66" y="-34" width="112" height="70" fill="#475569" />
              <rect x="-66" y="-34" width="28" height="70" fill="#64748B" />
              <rect x="20" y="-34" width="26" height="70" fill="#334155" />
              {/* Tall Chimney */}
              <rect x="-54" y="-86" width="28" height="54" fill="#334155" />
              <rect x="-58" y="-92" width="36" height="8" fill="#1E293B" />
              {/* Giant glowing Blast Furnace opening */}
              <rect x="-34" y="-6" width="44" height="42" fill="#090B10" />
              <rect x="-26" y="4" width="28" height="28" fill="#EA580C" />
              <rect x="-20" y="10" width="16" height="20" fill="#F97316" className="mc-pulse" />
              <rect x="-14" y="18" width="8" height="10" fill="#FEF08A" />
              {/* Snow-capped slate roof */}
              <rect x="-72" y="-44" width="124" height="12" fill="#1E293B" />
              <rect x="-72" y="-48" width="60" height="5" fill="#E6F4FF" />
              {/* Anvil outside */}
              <rect x="52" y="16" width="24" height="6" fill="#64748B" />
              <rect x="58" y="22" width="12" height="10" fill="#334155" />
              <rect x="54" y="30" width="20" height="6" fill="#475569" />
              {/* Archon Gold Banner pole */}
              <rect x="64" y="-62" width="4" height="72" fill="#78350F" />
              <rect x="68" y="-58" width="20" height="32" fill="#EAB308" />
              <rect x="72" y="-50" width="12" height="12" fill="#FEF08A" />
              {/* Floating Sign Banner */}
              <g transform="translate(0, 52)">
                <rect x="-80" y="-13" width="160" height="26" fill="#1E140B" />
                <rect x="-78" y="-11" width="156" height="22" fill="#3D2414" />
                <rect x="-78" y="-11" width="156" height="2" fill="#FB923C" />
                <text x="0" y="4" textAnchor="middle" fill="#FFEDD5" fontFamily="Silkscreen, monospace" fontSize="11" fontWeight="700">
                  FORJA &amp; ARENA
                </text>
                {extractorsReady > 0 && (
                  <g transform="translate(76, -12)">
                    <rect x="-20" y="-10" width="40" height="18" fill="#090B10" />
                    <rect x="-18" y="-8" width="36" height="14" fill="#EA580C" />
                    <text x="0" y="3" textAnchor="middle" fill="#FFFFFF" fontFamily="Silkscreen, monospace" fontSize="9" fontWeight="700">
                      {extractorsReady} RDY
                    </text>
                  </g>
                )}
              </g>
            </g>
            </g>

            {/* 7E. PIAȚA DE GHEAȚĂ (East-Center → market/exchange) */}
            <g transform="translate(908, 386)">
            <g
              className="citadel-building"
              role="button"
              tabIndex={0}
              aria-label="Deschide Piața de Gheață"
              onMouseEnter={() => setHovered('market')}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered('market')}
              onBlur={() => setHovered(null)}
              onClick={() => onNavigate({ tab: 'market', subTab: 'exchange' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate({ tab: 'market', subTab: 'exchange' });
                }
              }}
              shapeRendering="crispEdges"
            >
              <rect x="-78" y="30" width="156" height="16" fill="#0D1520" opacity="0.35" />
              {/* Stall 1 (Cyan/White Wool Market Stall) */}
              <rect x="-70" y="-12" width="66" height="44" fill="#5C3D22" />
              <rect x="-66" y="4" width="58" height="28" fill="#3D2714" />
              {/* Counter goods */}
              <rect x="-58" y="10" width="14" height="12" fill="#38BDF8" />
              <rect x="-40" y="12" width="12" height="10" fill="#4ADE80" />
              <rect x="-24" y="10" width="12" height="12" fill="#FACC15" />
              {/* Striped wool awning */}
              <rect x="-76" y="-28" width="16" height="18" fill="#0EA5E9" />
              <rect x="-60" y="-28" width="16" height="18" fill="#F8FAFC" />
              <rect x="-44" y="-28" width="16" height="18" fill="#0EA5E9" />
              <rect x="-28" y="-28" width="16" height="18" fill="#F8FAFC" />
              <rect x="-12" y="-28" width="16" height="18" fill="#0EA5E9" />
              <rect x="-74" y="-32" width="76" height="5" fill="#E6F4FF" />
              {/* Stall 2 (Emerald/Gold Bazaar Tent) */}
              <rect x="8" y="-20" width="62" height="52" fill="#2A3242" />
              <rect x="14" y="2" width="50" height="30" fill="#17202E" />
              <rect x="20" y="10" width="16" height="16" fill="#22C55E" />
              <rect x="42" y="12" width="16" height="14" fill="#A5F3FC" />
              <rect x="2" y="-36" width="18" height="18" fill="#16A34A" />
              <rect x="20" y="-36" width="18" height="18" fill="#FDE047" />
              <rect x="38" y="-36" width="18" height="18" fill="#16A34A" />
              <rect x="56" y="-36" width="18" height="18" fill="#FDE047" />
              <rect x="14" y="-48" width="50" height="12" fill="#15803D" />
              <rect x="24" y="-56" width="30" height="8" fill="#E6F4FF" />
              {/* Floating Emerald Emblem */}
              <rect x="34" y="-76" width="10" height="14" fill="#55FF55" className="mc-float" />
              {/* Floating Sign Banner */}
              <g transform="translate(0, 52)">
                <rect x="-80" y="-13" width="160" height="26" fill="#091C19" />
                <rect x="-78" y="-11" width="156" height="22" fill="#12382D" />
                <rect x="-78" y="-11" width="156" height="2" fill="#55FF55" />
                <text x="0" y="4" textAnchor="middle" fill="#DCFCE7" fontFamily="Silkscreen, monospace" fontSize="11" fontWeight="700">
                  PIAȚA GHEAȚĂ
                </text>
                {/* Live Pulse badge */}
                <g transform="translate(76, -12)">
                  <rect x="-22" y="-10" width="44" height="18" fill="#090B10" />
                  <rect x="-20" y="-8" width="40" height="14" fill={marketAvgDelta >= 0 ? '#16A34A' : '#DC2626'} />
                  <text x="0" y="3" textAnchor="middle" fill="#FFFFFF" fontFamily="Silkscreen, monospace" fontSize="8" fontWeight="700">
                    {marketAvgDelta >= 0 ? '+' : ''}
                    {marketAvgDelta.toFixed(0)}%
                  </text>
                </g>
              </g>
            </g>
            </g>

            {/* 7F. SEIFUL CITADELEI /claim (South-West → market/vault) */}
            <g transform="translate(425, 488)">
            <g
              className="citadel-building citadel-building-vault"
              role="button"
              tabIndex={0}
              aria-label="Deschide Seiful Citadelei (/claim)"
              onMouseEnter={() => setHovered('vault')}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered('vault')}
              onBlur={() => setHovered(null)}
              onClick={() => onNavigate({ tab: 'market', subTab: 'vault' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate({ tab: 'market', subTab: 'vault' });
                }
              }}
              shapeRendering="crispEdges"
            >
              <rect x="-58" y="20" width="116" height="14" fill="#0D1520" opacity="0.4" />
              {/* Fortified stone & gold treasury building */}
              <rect x="-52" y="-32" width="104" height="56" fill="#2A3242" />
              <rect x="-52" y="-32" width="24" height="56" fill="#3B465C" />
              <rect x="28" y="-32" width="24" height="56" fill="#1C222D" />
              {/* Gold roof trim + snow */}
              <rect x="-58" y="-42" width="116" height="12" fill="#CA8A04" />
              <rect x="-52" y="-50" width="104" height="8" fill="#EAB308" />
              <rect x="-56" y="-53" width="44" height="4" fill="#FEF08A" />
              <rect x="-12" y="-53" width="58" height="4" fill="#F0F9FF" />
              {/* Giant Minecraft Chest facade */}
              <rect x="-26" y="-12" width="52" height="36" fill="#1A0E06" />
              <rect x="-22" y="-8" width="44" height="12" fill="#B47131" />
              <rect x="-22" y="4" width="44" height="2" fill="#291709" />
              <rect x="-22" y="6" width="44" height="14" fill="#925824" />
              <rect x="-4" y="0" width="8" height="12" fill="#FACC15" />
              <rect x="-4" y="0" width="8" height="3" fill="#FEF9C3" />
              {/* Floating Sign Banner */}
              <g transform="translate(0, 38)">
                <rect x="-74" y="-13" width="148" height="26" fill="#1A1407" />
                <rect x="-72" y="-11" width="144" height="22" fill="#3B2D0E" />
                <rect x="-72" y="-11" width="144" height="2" fill="#FFAA00" />
                <text x="0" y="4" textAnchor="middle" fill="#FEF08A" fontFamily="Silkscreen, monospace" fontSize="11" fontWeight="700">
                  SEIF (/CLAIM)
                </text>
                {readyVaultCount > 0 && (
                  <g transform="translate(72, -14)">
                    <g className="mc-float">
                      <rect x="-16" y="-10" width="32" height="20" fill="#090B10" />
                      <rect x="-14" y="-8" width="28" height="16" fill="#F59E0B" />
                      <text x="0" y="4" textAnchor="middle" fill="#1F1202" fontFamily="Silkscreen, monospace" fontSize="10" fontWeight="700">
                        {readyVaultCount}
                      </text>
                    </g>
                  </g>
                )}
              </g>
            </g>
            </g>

            {/* 7G. TAVERNA NORDULUI (South-East → community) */}
            <g transform="translate(775, 488)">
            <g
              className="citadel-building"
              role="button"
              tabIndex={0}
              aria-label="Deschide Taverna Nordului"
              onMouseEnter={() => setHovered('tavern')}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered('tavern')}
              onBlur={() => setHovered(null)}
              onClick={() => onNavigate({ tab: 'community' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate({ tab: 'community' });
                }
              }}
              shapeRendering="crispEdges"
            >
              {/* Warm hearth smoke */}
              <rect x="26" y="-76" width="10" height="10" fill="#E2E8F0" className="mc-smoke" />
              <rect x="-64" y="20" width="128" height="14" fill="#0D1520" opacity="0.4" />
              {/* Spruce timber lodge walls */}
              <rect x="-56" y="-30" width="112" height="54" fill="#5C3D22" />
              <rect x="-56" y="-30" width="24" height="54" fill="#754F2D" />
              <rect x="32" y="-30" width="24" height="54" fill="#422A16" />
              {/* Timber corner logs */}
              <rect x="-58" y="-34" width="10" height="58" fill="#3B2310" />
              <rect x="48" y="-34" width="10" height="58" fill="#2E1B0C" />
              {/* Warm glowing tavern windows */}
              <rect x="-38" y="-12" width="16" height="16" fill="#1F1208" />
              <rect x="-35" y="-9" width="10" height="10" fill="#FDE047" />
              <rect x="22" y="-12" width="16" height="16" fill="#1F1208" />
              <rect x="25" y="-9" width="10" height="10" fill="#FACC15" />
              {/* Door */}
              <rect x="-10" y="-4" width="20" height="28" fill="#291709" />
              <rect x="-6" y="0" width="12" height="24" fill="#8C5934" />
              <rect x="2" y="10" width="2" height="4" fill="#FACC15" />
              {/* Cozy pitched roof with snow */}
              <rect x="-64" y="-40" width="128" height="12" fill="#472A15" />
              <rect x="-48" y="-52" width="96" height="12" fill="#5E381D" />
              <rect x="-30" y="-62" width="60" height="10" fill="#784826" />
              <rect x="22" y="-62" width="16" height="24" fill="#475569" />
              <rect x="-64" y="-43" width="66" height="4" fill="#F0F9FF" />
              <rect x="-48" y="-55" width="44" height="4" fill="#E6F4FF" />
              {/* Bounty Signpost outside */}
              <rect x="-70" y="-2" width="4" height="26" fill="#3B2310" />
              <rect x="-76" y="-8" width="16" height="10" fill="#C98A42" />
              {/* Floating Sign Banner */}
              <g transform="translate(0, 38)">
                <rect x="-74" y="-13" width="148" height="26" fill="#1C1309" />
                <rect x="-72" y="-11" width="144" height="22" fill="#472E19" />
                <rect x="-72" y="-11" width="144" height="2" fill="#FDE047" />
                <text x="0" y="4" textAnchor="middle" fill="#FEF9C3" fontFamily="Silkscreen, monospace" fontSize="11" fontWeight="700">
                  TAVERNA
                </text>
                {wsConnected && (
                  <g transform="translate(72, -12)">
                    <rect x="-20" y="-9" width="40" height="16" fill="#090B10" />
                    <rect x="-18" y="-7" width="36" height="12" fill="#15803D" />
                    <text x="0" y="2" textAnchor="middle" fill="#DCFCE7" fontFamily="Silkscreen, monospace" fontSize="8" fontWeight="700">
                      CHAT
                    </text>
                  </g>
                )}
              </g>
            </g>
            </g>

            {/* Falling square pixel snow flakes directly across the Citadel */}
            <g shapeRendering="crispEdges" pointerEvents="none">
              {[
                [120, 80], [260, 190], [410, 95], [560, 260], [720, 110], [870, 300],
                [1020, 150], [190, 440], [500, 480], [670, 430], [970, 470], [340, 320],
              ].map(([fx, fy], i) => (
                <rect
                  key={i}
                  x={fx}
                  y={fy}
                  width={i % 2 === 0 ? 4 : 3}
                  height={i % 2 === 0 ? 4 : 3}
                  fill="#FFFFFF"
                  opacity="0.65"
                  className={i % 3 === 0 ? 'mc-float' : 'mc-pulse'}
                />
              ))}
            </g>
          </svg>

          {/* Top-left subtle Map Legend Plaque */}
          <div className="pointer-events-none absolute left-3 top-3 hidden sm:block">
            <div className="mc-window bg-[#161922]/95 px-2.5 py-1.5">
              <p className="font-pixel text-[10px] font-bold text-[#55FFFF] mc-text-shadow-sm">
                CITADELA NORDULUI
              </p>
              <p className="text-[10px] text-[#94A3B8]">
                Click pe orice clădire sau apasă 1–{isStaff ? '6' : '5'}
              </p>
            </div>
          </div>

          {/* Authentic Minecraft Dark Purple Lore Tooltip on hover */}
          {hoveredLore && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 max-w-xs sm:bottom-4 sm:left-4">
              <div className="mc-tooltip px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  {renderBuildingIcon(hoveredLore.id, 'w-5 h-5')}
                  <div>
                    <p
                      className="font-pixel text-xs font-bold leading-tight mc-text-shadow-sm"
                      style={{ color: hoveredLore.color }}
                    >
                      {hoveredLore.title}
                    </p>
                    <p className="text-[10px] text-[#94A3B8]">{hoveredLore.subtitle}</p>
                  </div>
                </div>
                <div className="my-1.5 h-[1px] bg-[#5000FF]/50" />
                <p className="font-pixel text-[10px] text-[#FFFF55]">
                  {hoveredLore.statLabel}: <span className="text-white">{hoveredLore.statValue}</span>
                </p>
                <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#CBD5E1]">
                  {hoveredLore.lines.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
                <p className="mt-2 font-pixel text-[9px] text-[#7E8CE0]">
                  Click pentru a deschide · Tasta [{hoveredLore.hotkey}]
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* COMPACT QUICK-ACCESS SIGNPOST STRIP (awesome on mobile/touch & keyboard users) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6 xl:flex xl:flex-wrap">
        {visibleBuildingList.map((b) => (
          <button
            key={b.id}
            type="button"
            onMouseEnter={() => setHovered(b.id)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onNavigate(b.dest)}
            className="mc-window flex items-center gap-2 px-2.5 py-2 text-left hover:bg-[#252B38] xl:flex-1"
          >
            <div className="mc-slot flex h-8 w-8 shrink-0 items-center justify-center">
              {renderBuildingIcon(b.id, 'w-5 h-5')}
            </div>
            <div className="min-w-0">
              <p
                className="truncate font-pixel text-[10px] font-bold leading-tight mc-text-shadow-sm"
                style={{ color: b.color }}
              >
                {b.title}
              </p>
              <p className="truncate text-[10px] text-[#94A3B8] num">{b.statValue}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
