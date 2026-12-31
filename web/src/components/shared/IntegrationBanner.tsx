import type { ComponentType } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Link2Off,
  Loader2,
  ServerOff,
  Settings2,
  WifiOff,
} from 'lucide-react';
import { formatDateTimeRo, formatRelativeTimeRo } from '../../utils/format';

export type IntegrationStatus =
  | 'unconfigured'
  | 'disconnected'
  | 'syncing'
  | 'stale'
  | 'unlinked'
  | 'unavailable'
  | 'connected';

interface StatusVisualConfig {
  label: string;
  defaultDescription: string;
  icon: ComponentType<{ className?: string }>;
  spin?: boolean;
  dotClass: string;
  iconColorClass: string;
  iconBgClass: string;
  borderClass: string;
  badgeClass: string;
}

export const INTEGRATION_STATUS_CONFIG: Record<IntegrationStatus, StatusVisualConfig> = {
  unconfigured: {
    label: 'Server neconfigurat',
    defaultDescription:
      'Integrarea cu pluginul IceLegendsCore nu este configurată încă. Unele date din joc nu sunt disponibile.',
    icon: Settings2,
    dotClass: 'bg-[#94A3B8]',
    iconColorClass: 'text-[#CBD5E1]',
    iconBgClass: 'bg-white/[0.06] border-white/[0.08]',
    borderClass: 'border-white/[0.09]',
    badgeClass: 'border-white/[0.12] bg-white/[0.05] text-[#CBD5E1]',
  },
  disconnected: {
    label: 'Conexiune indisponibilă',
    defaultDescription:
      'Nu se poate stabili conexiunea cu serverul Minecraft. Acțiunile live sunt suspendate temporar.',
    icon: WifiOff,
    dotClass: 'bg-rose-400',
    iconColorClass: 'text-rose-300',
    iconBgClass: 'bg-rose-500/12 border-rose-400/20',
    borderClass: 'border-rose-400/20',
    badgeClass: 'border-rose-400/25 bg-rose-500/10 text-rose-200',
  },
  syncing: {
    label: 'Se sincronizează',
    defaultDescription:
      'Datele profilului și inventarului se actualizează acum cu IceLegendsCore.',
    icon: Loader2,
    spin: true,
    dotClass: 'bg-[#38BDF8]',
    iconColorClass: 'text-[#38BDF8]',
    iconBgClass: 'bg-[#38BDF8]/12 border-[#38BDF8]/25',
    borderClass: 'border-[#38BDF8]/25',
    badgeClass: 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]',
  },
  stale: {
    label: 'Date neactualizate',
    defaultDescription:
      'Afișăm ultima captură salvată. Sincronizarea recentă cu serverul a întârziat.',
    icon: Clock,
    dotClass: 'bg-amber-400',
    iconColorClass: 'text-amber-300',
    iconBgClass: 'bg-amber-500/12 border-amber-400/25',
    borderClass: 'border-amber-400/25',
    badgeClass: 'border-amber-400/25 bg-amber-500/10 text-amber-200',
  },
  unlinked: {
    label: 'Cont Minecraft neasociat',
    defaultDescription:
      'Asociază-ți contul de pe serverul IceLegends SMP pentru a debloca inventarul, abilitățile și economia live.',
    icon: Link2Off,
    dotClass: 'bg-amber-400',
    iconColorClass: 'text-amber-300',
    iconBgClass: 'bg-amber-500/12 border-amber-400/25',
    borderClass: 'border-amber-400/25',
    badgeClass: 'border-amber-400/25 bg-amber-500/10 text-amber-200',
  },
  unavailable: {
    label: 'Funcționalitate indisponibilă momentan',
    defaultDescription:
      'Această secțiune este temporar indisponibilă în timp ce integrarea cu serverul este oprită sau în mentenanță.',
    icon: ServerOff,
    dotClass: 'bg-[#94A3B8]',
    iconColorClass: 'text-[#CBD5E1]',
    iconBgClass: 'bg-white/[0.06] border-white/[0.1]',
    borderClass: 'border-white/[0.1]',
    badgeClass: 'border-white/[0.12] bg-white/[0.05] text-[#CBD5E1]',
  },
  connected: {
    label: 'Sincronizat cu IceLegendsCore',
    defaultDescription:
      'Conexiunea cu serverul Minecraft este activă, iar datele RPG sunt actualizate în timp real.',
    icon: CheckCircle2,
    dotClass: 'bg-emerald-400',
    iconColorClass: 'text-emerald-300',
    iconBgClass: 'bg-emerald-500/12 border-emerald-400/25',
    borderClass: 'border-emerald-400/20',
    badgeClass: 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200',
  },
};

export interface IntegrationStatusBadgeProps {
  status: IntegrationStatus;
  label?: string;
  lastSyncedAt?: string | Date | number | null;
  className?: string;
}

export function IntegrationStatusBadge({
  status,
  label,
  lastSyncedAt,
  className = '',
}: IntegrationStatusBadgeProps) {
  const config = INTEGRATION_STATUS_CONFIG[status];
  const Icon = config.icon;
  const resolvedLabel = label ?? config.label;
  const tooltip = lastSyncedAt
    ? `${resolvedLabel} · Ultima sincronizare: ${formatDateTimeRo(lastSyncedAt)}`
    : resolvedLabel;

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${config.badgeClass} ${className}`}
    >
      {config.spin ? (
        <Icon className={`h-3 w-3 shrink-0 animate-spin ${config.iconColorClass}`} />
      ) : (
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${config.dotClass}`} />
      )}
      <span>{resolvedLabel}</span>
    </span>
  );
}

export interface IntegrationBannerProps {
  status: IntegrationStatus;
  title?: string;
  description?: string;
  lastSyncedAt?: string | Date | number | null;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  compact?: boolean;
  className?: string;
}

export function IntegrationBanner({
  status,
  title,
  description,
  lastSyncedAt,
  actionLabel,
  onAction,
  actionDisabled = false,
  compact = false,
  className = '',
}: IntegrationBannerProps) {
  const config = INTEGRATION_STATUS_CONFIG[status];
  const Icon = config.icon;
  const resolvedTitle = title ?? config.label;
  const resolvedDescription = description ?? config.defaultDescription;

  return (
    <div
      role={status === 'disconnected' || status === 'stale' ? 'alert' : 'status'}
      className={`flex flex-col gap-3 rounded-xl border bg-[#13161D] sm:flex-row sm:items-center sm:justify-between ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
      } ${config.borderClass} ${className}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 flex shrink-0 items-center justify-center rounded-lg border ${
            compact ? 'h-7 w-7' : 'h-9 w-9'
          } ${config.iconBgClass}`}
        >
          <Icon
            className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} ${config.iconColorClass} ${
              config.spin ? 'animate-spin' : ''
            }`}
          />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-sm font-semibold text-[#F8FAFC]">
              {resolvedTitle}
            </p>
            {status === 'stale' && (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            )}
            {lastSyncedAt && (
              <span
                title={formatDateTimeRo(lastSyncedAt)}
                className="font-mono text-[11px] text-[#94A3B8]"
              >
                · {formatRelativeTimeRo(lastSyncedAt)}
              </span>
            )}
          </div>
          {resolvedDescription && (
            <p className="mt-0.5 text-xs leading-relaxed text-[#94A3B8]">
              {resolvedDescription}
            </p>
          )}
        </div>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          disabled={actionDisabled}
          className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#1A1E28] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#38BDF8]/40 hover:bg-[#222836] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
