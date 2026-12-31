import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Crown,
  Flame,
  Heart,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  Snowflake,
  Sparkles,
  Sword,
  X,
  Zap,
} from 'lucide-react';
import { formatDurationRo } from '../../utils/format';

export type SkillNodeType = 'root' | 'passive' | 'active' | 'keystone' | 'ultimate';

export type SkillIconKey =
  | 'snowflake'
  | 'sword'
  | 'shield'
  | 'flame'
  | 'zap'
  | 'heart'
  | 'crown'
  | 'sparkles';

export interface SkillBranch {
  id: string;
  name: string;
  description?: string;
  accentHex?: string;
  side?: 'left' | 'right' | 'center';
}

export interface SkillNodeDefinition {
  id: string;
  name: string;
  description: string;
  branchId?: string;
  type?: SkillNodeType;
  x: number;
  y: number;
  prerequisites: string[];
  currentRank: number;
  maxRank: number;
  costPerRank?: number;
  requiredLevel?: number;
  cooldownSeconds?: number;
  manaCost?: number;
  icon?: SkillIconKey;
  effects?: string[];
}

export type SkillNodeVisualState = 'locked' | 'available' | 'unlocked' | 'maxed';

export interface SkillTreeCanvasProps {
  classNameTitle?: string;
  branches: SkillBranch[];
  nodes: SkillNodeDefinition[];
  availablePoints: number;
  playerLevel?: number;
  integrationAvailable?: boolean;
  integrationUnavailableReason?: string;
  onUpgradeNode?: (nodeId: string) => void | Promise<void>;
  onResetTree?: () => void | Promise<void>;
  className?: string;
}

const SKILL_ICONS: Record<SkillIconKey, ComponentType<{ className?: string }>> = {
  snowflake: Snowflake,
  sword: Sword,
  shield: Shield,
  flame: Flame,
  zap: Zap,
  heart: Heart,
  crown: Crown,
  sparkles: Sparkles,
};

const NODE_TYPE_LABELS: Record<SkillNodeType, string> = {
  root: 'Nod de bază',
  passive: 'Abilitate pasivă',
  active: 'Abilitate activă',
  keystone: 'Piatră de temelie',
  ultimate: 'Abilitate ultimă',
};

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 1.6;
const ZOOM_STEP = 0.15;
const DEFAULT_UNAVAILABLE_REASON =
  'Integrarea cu IceLegendsCore este indisponibilă momentan. Îmbunătățirile necesită conexiune activă cu serverul.';

function getNodeRadius(type: SkillNodeType = 'passive'): number {
  if (type === 'ultimate') return 34;
  if (type === 'root' || type === 'keystone') return 30;
  return 26;
}

function resolveNodeVisualState(
  node: SkillNodeDefinition,
  nodeMap: Map<string, SkillNodeDefinition>,
  availablePoints: number,
  playerLevel?: number,
): SkillNodeVisualState {
  if (node.currentRank >= node.maxRank && node.maxRank > 0) {
    return 'maxed';
  }
  if (node.currentRank > 0) {
    return 'unlocked';
  }
  const prereqsMet = node.prerequisites.every((prereqId) => {
    const prereq = nodeMap.get(prereqId);
    return prereq ? prereq.currentRank > 0 : true;
  });
  const levelMet =
    node.requiredLevel === undefined ||
    playerLevel === undefined ||
    playerLevel >= node.requiredLevel;
  const cost = node.costPerRank ?? 1;

  if (prereqsMet && levelMet && availablePoints >= cost) {
    return 'available';
  }
  return 'locked';
}

export function SkillTreeCanvas({
  classNameTitle,
  branches,
  nodes,
  availablePoints,
  playerLevel,
  integrationAvailable = false,
  integrationUnavailableReason = DEFAULT_UNAVAILABLE_REASON,
  onUpgradeNode,
  onResetTree,
  className = '',
}: SkillTreeCanvasProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => nodes[0]?.id ?? null,
  );
  const [resetPreview, setResetPreview] = useState(false);
  const [confirmUpgradeNodeId, setConfirmUpgradeNodeId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const dragStartRef = useRef<{ pointerX: number; pointerY: number; panX: number; panY: number } | null>(
    null,
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, SkillNodeDefinition>();
    for (const node of nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [nodes]);

  const branchMap = useMemo(() => {
    const map = new Map<string, SkillBranch>();
    for (const branch of branches) {
      map.set(branch.id, branch);
    }
    return map;
  }, [branches]);

  const canvasBounds = useMemo(() => {
    if (nodes.length === 0) {
      return { width: 880, height: 540 };
    }
    let maxX = 820;
    let maxY = 500;
    for (const node of nodes) {
      if (node.x + 140 > maxX) maxX = node.x + 140;
      if (node.y + 120 > maxY) maxY = node.y + 120;
    }
    return { width: maxX, height: maxY };
  }, [nodes]);

  const investedSummary = useMemo(() => {
    let spentPoints = 0;
    let investedNodesCount = 0;
    for (const node of nodes) {
      if (node.currentRank > 0) {
        investedNodesCount += 1;
        spentPoints += node.currentRank * (node.costPerRank ?? 1);
      }
    }
    return { spentPoints, investedNodesCount };
  }, [nodes]);

  const branchLabels = useMemo(() => {
    return branches.map((branch, index) => {
      const branchNodes = nodes.filter((n) => n.branchId === branch.id);
      if (branchNodes.length > 0) {
        const avgX =
          branchNodes.reduce((acc, n) => acc + n.x, 0) / branchNodes.length;
        const minY = Math.min(...branchNodes.map((n) => n.y));
        return {
          branch,
          x: avgX,
          y: Math.max(28, minY - 62),
        };
      }
      const fallbackX =
        branch.side === 'left'
          ? canvasBounds.width * 0.25
          : branch.side === 'right'
            ? canvasBounds.width * 0.75
            : canvasBounds.width * (index === 0 ? 0.28 : 0.72);
      return {
        branch,
        x: fallbackX,
        y: 34,
      };
    });
  }, [branches, nodes, canvasBounds.width]);

  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;
  const selectedNodeState = selectedNode
    ? resolveNodeVisualState(selectedNode, nodeMap, availablePoints, playerLevel)
    : null;

  const confirmNode = confirmUpgradeNodeId ? nodeMap.get(confirmUpgradeNodeId) ?? null : null;

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(MAX_ZOOM, Number((prev + ZOOM_STEP).toFixed(2))));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => Math.max(MIN_ZOOM, Number((prev - ZOOM_STEP).toFixed(2))));
  }, []);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-skill-node="true"]')) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPanning(true);
    dragStartRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isPanning || !dragStartRef.current) return;
    const dx = event.clientX - dragStartRef.current.pointerX;
    const dy = event.clientY - dragStartRef.current.pointerY;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsPanning(false);
    dragStartRef.current = null;
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
    setZoom((prev) =>
      Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + delta).toFixed(2)))),
    );
  };

  const canUpgradeSelected = useMemo(() => {
    if (!selectedNode) return { allowed: false, reason: 'Selectează un nod.' };
    if (selectedNode.currentRank >= selectedNode.maxRank) {
      return { allowed: false, reason: 'Abilitatea este deja la rang maxim.' };
    }
    const prereqsMet = selectedNode.prerequisites.every((id) => {
      const prereq = nodeMap.get(id);
      return prereq ? prereq.currentRank > 0 : true;
    });
    if (!prereqsMet) {
      return { allowed: false, reason: 'Deblochează mai întâi abilitățile premergătoare.' };
    }
    if (
      selectedNode.requiredLevel !== undefined &&
      playerLevel !== undefined &&
      playerLevel < selectedNode.requiredLevel
    ) {
      return {
        allowed: false,
        reason: `Necesită nivelul ${selectedNode.requiredLevel} al personajului.`,
      };
    }
    const cost = selectedNode.costPerRank ?? 1;
    if (availablePoints < cost) {
      return {
        allowed: false,
        reason: `Ai nevoie de ${cost} ${cost === 1 ? 'punct' : 'puncte'} de abilitate.`,
      };
    }
    return { allowed: true, reason: null };
  }, [selectedNode, nodeMap, playerLevel, availablePoints]);

  const handleConfirmUpgrade = async () => {
    if (!confirmNode || !integrationAvailable || !onUpgradeNode) return;
    setSubmitting(true);
    try {
      await onUpgradeNode(confirmNode.id);
      setConfirmUpgradeNodeId(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!integrationAvailable || !onResetTree || investedSummary.spentPoints === 0) return;
    setSubmitting(true);
    try {
      await onResetTree();
      setResetPreview(false);
    } finally {
      setSubmitting(false);
    }
  };

  const edges = useMemo(() => {
    const list: {
      id: string;
      from: SkillNodeDefinition;
      to: SkillNodeDefinition;
      active: boolean;
      highlighted: boolean;
      accent: string;
    }[] = [];

    for (const node of nodes) {
      for (const prereqId of node.prerequisites) {
        const prereq = nodeMap.get(prereqId);
        if (!prereq) continue;
        const branch = node.branchId ? branchMap.get(node.branchId) : undefined;
        const active = prereq.currentRank > 0 && node.currentRank > 0;
        const highlighted = selectedNodeId === node.id || selectedNodeId === prereq.id;
        list.push({
          id: `${prereq.id}->${node.id}`,
          from: prereq,
          to: node,
          active,
          highlighted,
          accent: branch?.accentHex ?? '#38BDF8',
        });
      }
    }
    return list;
  }, [nodes, nodeMap, branchMap, selectedNodeId]);

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#13161D] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {classNameTitle && (
            <h3 className="font-display text-base font-bold text-[#F8FAFC]">
              {classNameTitle}
            </h3>
          )}

          <div className="inline-flex items-center gap-2 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1.5 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span className="text-[#CBD5E1]">Puncte disponibile:</span>
            <span className="font-mono font-bold text-[#F8FAFC]">{availablePoints}</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3 py-1.5 text-xs text-[#94A3B8]">
            <span>Investite:</span>
            <span className="font-mono font-semibold text-[#E2E8F0]">
              {investedSummary.spentPoints}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setResetPreview((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              resetPreview
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                : 'border-white/[0.1] bg-[#1A1E28] text-[#E2E8F0] hover:border-white/[0.2]'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{resetPreview ? 'Închide previzualizarea' : 'Previzualizare resetare'}</span>
          </button>

          <div className="inline-flex items-center rounded-xl border border-white/[0.1] bg-[#0C0E12] p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Micșorează"
              title="Micșorează"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#CBD5E1] transition-colors hover:bg-[#1A1E28] hover:text-[#F8FAFC] disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-11 text-center font-mono text-[11px] text-[#E2E8F0]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Mărește"
              title="Mărește"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#CBD5E1] transition-colors hover:bg-[#1A1E28] hover:text-[#F8FAFC] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              title="Resetează vizualizarea"
              className="ml-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[#94A3B8] transition-colors hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Reset preview banner (non-mutating) */}
      {resetPreview && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5 text-xs">
            <p className="font-display font-semibold text-amber-100">
              Mod previzualizare resetare arbore (fără modificări)
            </p>
            <p className="text-amber-200/85">
              Resetarea ar returna{' '}
              <strong className="font-mono text-[#F8FAFC]">
                +{investedSummary.spentPoints}{' '}
                {investedSummary.spentPoints === 1 ? 'punct' : 'puncte'}
              </strong>{' '}
              din {investedSummary.investedNodesCount}{' '}
              {investedSummary.investedNodesCount === 1
                ? 'abilitate investită'
                : 'abilități investite'}{' '}
              (total după resetare:{' '}
              <strong className="font-mono text-[#F8FAFC]">
                {availablePoints + investedSummary.spentPoints}
              </strong>
              ).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleConfirmReset()}
              disabled={
                !integrationAvailable ||
                !onResetTree ||
                investedSummary.spentPoints === 0 ||
                submitting
              }
              title={
                !integrationAvailable
                  ? integrationUnavailableReason
                  : investedSummary.spentPoints === 0
                    ? 'Nu ai puncte investite de resetat.'
                    : 'Resetează arborele de abilități'
              }
              className="rounded-lg border border-amber-300/35 bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/30 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Confirmă resetarea
            </button>
          </div>
        </div>
      )}

      {/* Main canvas + Inspector layout */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
        {/* Interactive pan & zoom canvas */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`skill-grid-bg relative h-[520px] overflow-hidden rounded-2xl border border-white/[0.08] select-none ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Hint badge */}
          <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-lg border border-white/[0.08] bg-[#13161D]/90 px-2.5 py-1 text-[11px] text-[#94A3B8] backdrop-blur-sm">
            Trage pentru a muta · Ctrl + scroll pentru zoom
          </div>

          {/* Legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-3 rounded-lg border border-white/[0.08] bg-[#13161D]/90 px-3 py-1.5 text-[11px] text-[#CBD5E1] backdrop-blur-sm">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#64748B]" />
              Blocat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
              Disponibil
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Deblocat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Maxim
            </span>
          </div>

          {/* Transformed world layer */}
          <div
            className="absolute inset-0 origin-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
              width: `${canvasBounds.width}px`,
              height: `${canvasBounds.height}px`,
            }}
          >
            {/* Specialization branch labels */}
            {branchLabels.map(({ branch, x, y }) => (
              <div
                key={branch.id}
                style={{ left: `${x}px`, top: `${y}px` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center"
              >
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border bg-[#13161D]/95 px-3 py-1 font-display text-xs font-semibold tracking-wide text-[#F8FAFC] shadow-sm"
                  style={{
                    borderColor: `${branch.accentHex ?? '#38BDF8'}55`,
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: branch.accentHex ?? '#38BDF8' }}
                  />
                  {branch.name}
                </span>
              </div>
            ))}

            {/* Connected SVG edges */}
            <svg
              width={canvasBounds.width}
              height={canvasBounds.height}
              className="pointer-events-none absolute inset-0 overflow-visible"
              aria-hidden="true"
            >
              {edges.map((edge) => {
                const midY = (edge.from.y + edge.to.y) / 2;
                const d = `M ${edge.from.x} ${edge.from.y} C ${edge.from.x} ${midY}, ${edge.to.x} ${midY}, ${edge.to.x} ${edge.to.y}`;
                const strokeColor = resetPreview && edge.active
                  ? '#FBBF24'
                  : edge.active
                    ? edge.accent
                    : edge.highlighted
                      ? 'rgba(125, 211, 252, 0.55)'
                      : 'rgba(148, 163, 184, 0.22)';

                return (
                  <g key={edge.id}>
                    {edge.active && (
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeOpacity={0.22}
                        strokeWidth={6}
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={edge.active || edge.highlighted ? 2.4 : 1.6}
                      strokeDasharray={edge.active ? undefined : '5 5'}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Skill nodes */}
            {nodes.map((node) => {
              const state = resolveNodeVisualState(
                node,
                nodeMap,
                availablePoints,
                playerLevel,
              );
              const isSelected = selectedNodeId === node.id;
              const branch = node.branchId ? branchMap.get(node.branchId) : undefined;
              const accent = branch?.accentHex ?? '#38BDF8';
              const nodeType = node.type ?? 'passive';
              const radius = getNodeRadius(nodeType);
              const diameter = radius * 2;
              const Icon = SKILL_ICONS[node.icon ?? 'sparkles'];
              const refundHighlight = resetPreview && node.currentRank > 0;

              let borderClass = 'border-white/[0.14] bg-[#13161D] text-[#64748B]';
              if (refundHighlight) {
                borderClass = 'border-amber-400 bg-amber-500/15 text-amber-200';
              } else if (state === 'maxed') {
                borderClass = 'border-amber-400/80 bg-[#1B1810] text-amber-300';
              } else if (state === 'unlocked') {
                borderClass = 'border-emerald-400/75 bg-[#101C18] text-emerald-300';
              } else if (state === 'available') {
                borderClass = 'border-[#38BDF8]/80 bg-[#101A24] text-[#7DD3FC]';
              }

              const shapeClass =
                nodeType === 'root' || nodeType === 'keystone'
                  ? 'rounded-2xl'
                  : nodeType === 'ultimate'
                    ? 'rounded-full ring-2 ring-[#67E8F9]/35 ring-offset-2 ring-offset-[#0C0E12]'
                    : 'rounded-full';

              return (
                <button
                  key={node.id}
                  type="button"
                  data-skill-node="true"
                  onClick={() => setSelectedNodeId(node.id)}
                  style={{
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    width: `${diameter}px`,
                    height: `${diameter}px`,
                    boxShadow:
                      isSelected
                        ? `0 0 0 3px ${accent}55, 0 0 24px -4px ${accent}80`
                        : state === 'available'
                          ? '0 0 18px -4px rgba(56, 189, 248, 0.45)'
                          : undefined,
                  }}
                  aria-label={`${node.name} (${node.currentRank}/${node.maxRank})`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center border-2 transition-transform hover:scale-105 ${shapeClass} ${borderClass}`}
                >
                  {state === 'locked' ? (
                    <Lock className="h-4 w-4 text-[#64748B]" />
                  ) : (
                    <Icon className={nodeType === 'ultimate' ? 'h-6 w-6' : 'h-5 w-5'} />
                  )}

                  {/* Rank badge */}
                  <span
                    className={`absolute -bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                      refundHighlight
                        ? 'border-amber-400/60 bg-[#1A150B] text-amber-200'
                        : state === 'maxed'
                          ? 'border-amber-400/60 bg-[#1A150B] text-amber-300'
                          : state === 'unlocked'
                            ? 'border-emerald-400/50 bg-[#0F1B17] text-emerald-300'
                            : state === 'available'
                              ? 'border-[#38BDF8]/60 bg-[#0F1A24] text-[#7DD3FC]'
                              : 'border-white/[0.12] bg-[#13161D] text-[#94A3B8]'
                    }`}
                  >
                    {node.currentRank}/{node.maxRank}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Node Inspector panel */}
        <aside className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
          {selectedNode && selectedNodeState ? (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-white/[0.1] bg-[#1A1E28] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#CBD5E1]">
                    {NODE_TYPE_LABELS[selectedNode.type ?? 'passive']}
                  </span>
                  {selectedNode.branchId && branchMap.get(selectedNode.branchId) && (
                    <span className="rounded-md border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2 py-0.5 text-[10px] font-medium text-[#7DD3FC]">
                      {branchMap.get(selectedNode.branchId)?.name}
                    </span>
                  )}
                </div>

                <h4 className="mt-2 font-display text-lg font-bold text-[#F8FAFC]">
                  {selectedNode.name}
                </h4>

                <div className="mt-1.5 flex items-center gap-2 text-xs">
                  <span className="text-[#94A3B8]">Rang curent:</span>
                  <span className="font-mono font-bold text-[#F8FAFC]">
                    {selectedNode.currentRank} / {selectedNode.maxRank}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      selectedNodeState === 'maxed'
                        ? 'bg-amber-500/15 text-amber-300'
                        : selectedNodeState === 'unlocked'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : selectedNodeState === 'available'
                            ? 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                            : 'bg-white/[0.06] text-[#94A3B8]'
                    }`}
                  >
                    {selectedNodeState === 'maxed'
                      ? 'Maxim'
                      : selectedNodeState === 'unlocked'
                        ? 'Deblocat'
                        : selectedNodeState === 'available'
                          ? 'Disponibil'
                          : 'Blocat'}
                  </span>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                {selectedNode.description}
              </p>

              {/* Mana / Cooldown / Cost */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12] px-3 py-2">
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    <Clock className="h-3 w-3" />
                    Recărcare
                  </div>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[#F8FAFC]">
                    {selectedNode.cooldownSeconds
                      ? formatDurationRo(selectedNode.cooldownSeconds)
                      : 'Pasiv'}
                  </p>
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12] px-3 py-2">
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    <Zap className="h-3 w-3 text-[#38BDF8]" />
                    Cost Mana
                  </div>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-[#F8FAFC]">
                    {selectedNode.manaCost ? `${selectedNode.manaCost} Mana` : 'Fără cost'}
                  </p>
                </div>
              </div>

              {selectedNode.effects && selectedNode.effects.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Efecte
                  </p>
                  <ul className="space-y-1 text-xs text-[#CBD5E1]">
                    {selectedNode.effects.map((effect, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                        <span>{effect}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Prerequisites */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Cerințe premergătoare
                </p>
                {selectedNode.prerequisites.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">Fără cerințe premergătoare.</p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedNode.prerequisites.map((prereqId) => {
                      const prereq = nodeMap.get(prereqId);
                      const met = prereq ? prereq.currentRank > 0 : false;
                      return (
                        <button
                          key={prereqId}
                          type="button"
                          onClick={() => setSelectedNodeId(prereqId)}
                          className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2.5 py-1.5 text-left text-xs transition-colors hover:border-white/[0.16]"
                        >
                          <span className="truncate text-[#E2E8F0]">
                            {prereq?.name ?? prereqId}
                          </span>
                          {met ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-center text-xs text-[#94A3B8]">
              Selectează un nod din arbore pentru a inspecta detaliile abilității.
            </div>
          )}

          {/* Inspector footer action */}
          {selectedNode && (
            <div className="mt-5 space-y-2 border-t border-white/[0.08] pt-4">
              {!integrationAvailable && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>{integrationUnavailableReason}</span>
                </div>
              )}

              {canUpgradeSelected.reason && (
                <p className="text-[11px] text-[#94A3B8]">{canUpgradeSelected.reason}</p>
              )}

              <button
                type="button"
                onClick={() => setConfirmUpgradeNodeId(selectedNode.id)}
                disabled={!canUpgradeSelected.allowed}
                title={
                  !integrationAvailable
                    ? integrationUnavailableReason
                    : canUpgradeSelected.reason ?? 'Îmbunătățește abilitatea'
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2.5 text-xs font-semibold text-[#0C0E12] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-[#1A1E28] disabled:text-[#64748B]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {selectedNode.currentRank >= selectedNode.maxRank
                    ? 'Rang maxim atins'
                    : `Îmbunătățește (${selectedNode.costPerRank ?? 1} ${
                        (selectedNode.costPerRank ?? 1) === 1 ? 'punct' : 'puncte'
                      })`}
                </span>
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Upgrade Confirmation Dialog */}
      {confirmNode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Confirmare îmbunătățire: ${confirmNode.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setConfirmUpgradeNodeId(null)}
        >
          <div
            className="w-full max-w-md animate-modal-in rounded-2xl border border-white/[0.12] bg-[#13161D] p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  Confirmare îmbunătățire
                </p>
                <h4 className="mt-1 font-display text-lg font-bold text-[#F8FAFC]">
                  {confirmNode.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmUpgradeNodeId(null)}
                aria-label="Închide"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#1A1E28] text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-xl border border-white/[0.08] bg-[#0C0E12] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Progres rang</span>
                <span className="font-mono font-semibold text-[#F8FAFC]">
                  Rang {confirmNode.currentRank} → Rang {confirmNode.currentRank + 1}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Cost</span>
                <span className="font-mono font-semibold text-[#7DD3FC]">
                  {confirmNode.costPerRank ?? 1}{' '}
                  {(confirmNode.costPerRank ?? 1) === 1 ? 'punct' : 'puncte'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B8]">Puncte rămase</span>
                <span className="font-mono font-semibold text-[#E2E8F0]">
                  {Math.max(0, availablePoints - (confirmNode.costPerRank ?? 1))}
                </span>
              </div>
            </div>

            {!integrationAvailable && (
              <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>{integrationUnavailableReason}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmUpgradeNodeId(null)}
                className="rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#232938]"
              >
                Anulează
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmUpgrade()}
                disabled={!integrationAvailable || !onUpgradeNode || submitting}
                title={!integrationAvailable ? integrationUnavailableReason : 'Confirmă îmbunătățirea'}
                className="rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0C0E12] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-[#1A1E28] disabled:text-[#64748B]"
              >
                {submitting ? 'Se aplică...' : 'Confirmă îmbunătățirea'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
