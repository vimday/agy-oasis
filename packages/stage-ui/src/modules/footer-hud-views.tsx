import { formatCompactTokens, formatResetCountdown, type QuotaSnapshot } from '@agy-oasis/protocol';
import type { StageRuntimeContext, StageState } from '../types.js';
export { ContextBreakdownPopover, Sparkline, type ContextBreakdownPopoverProps } from './footer-hud-popover.js';

export function resolveHudSpeedDisplay(
  s: Pick<StageState, 'activeConversation' | 'speedHistory' | 'liveSpeed'>,
  t: StageRuntimeContext['t'],
): { liveTps: number; unit: string; title: string } {
  const latestTps = s.speedHistory?.length ? s.speedHistory[s.speedHistory.length - 1]! : 0;
  const avgTps = s.activeConversation?.avgDecodeTps ?? 0;
  const ls = s.liveSpeed;
  const liveTps = (ls && Number.isFinite(ls.totalTps) && ls.totalTps > 0 ? ls.totalTps : 0) || (latestTps > 0 ? latestTps : avgTps);
  const unit = t('oasis.time.speedUnit');
  const label = t('oasis.telemetry.speed');
  if (ls && ls.activeSubagentStreams > 0 && Number.isFinite(ls.totalTps) && ls.totalTps > 0 && Number.isFinite(ls.subagentTps)) {
    const subWord = ls.activeSubagentStreams === 1 ? 'subagent' : 'subagents';
    const detail = ls.mainTps > 0
      ? `main ${ls.mainTps.toFixed(1)} + ${ls.activeSubagentStreams} ${subWord} ${ls.subagentTps.toFixed(1)}`
      : `${ls.activeSubagentStreams} ${subWord}`;
    return { liveTps, unit, title: `${label} · ${liveTps.toFixed(1)} ${unit} (${detail})` };
  }
  const title = liveTps > 0 && avgTps > 0 ? `${label} · ${liveTps.toFixed(1)} ${unit} (avg ${avgTps.toFixed(1)})` : liveTps > 0 ? `${label} · ${liveTps.toFixed(1)} ${unit}` : label;
  return { liveTps, unit, title };
}

export interface FooterHudLayoutInput {
  toolbarW: number; availW?: number; hasCtx: boolean; hasCache: boolean; hasQuota5h: boolean; hasQuota7d: boolean;
  hasSpeed: boolean; wideSpeed?: boolean; hasMarket: boolean; hasMarketDelta: boolean;
  hasCompact: boolean; hasExport: boolean; hasSubagent: boolean;
}

export type FooterHudDensity = 'normal' | 'compact' | 'tight';

export interface FooterHudLayout {
  density: FooterHudDensity; compact: boolean; shortWindows: boolean; compactSpeed: boolean;
  showMarket: boolean; showMarketDelta: boolean; showSpeed: boolean; showCache: boolean;
  showQuota7d: boolean; showQuotaWindows: boolean; showSubagent: boolean;
}

/**
 * Keeps all enabled telemetry visible on normal and medium dialogs by tightening spacing
 * and formatting first (`4.4h` -> `4h`, `162 t/s` -> `162t/s`), shedding secondary pills
 * only on genuinely narrow split-panes so the host model picker is never crushed to "Ge...".
 */
export function resolveFooterHudLayout(input: FooterHudLayoutInput): FooterHudLayout {
  const avail = typeof input.availW === 'number' && Number.isFinite(input.availW) && input.availW >= 0
    ? input.availW
    : Math.max(0, (input.toolbarW > 0 ? input.toolbarW : 960) - 385);
  const hasQuota = input.hasQuota5h || input.hasQuota7d;
  const hasBothQuota = input.hasQuota5h && input.hasQuota7d;
  const full = (density: FooterHudDensity): FooterHudLayout => ({
    density, compact: density !== 'normal', shortWindows: density !== 'normal', compactSpeed: density !== 'normal',
    showMarket: input.hasMarket, showMarketDelta: input.hasMarket && input.hasMarketDelta,
    showSpeed: input.hasSpeed, showCache: input.hasCache,
    showQuota7d: input.hasQuota7d, showQuotaWindows: hasQuota, showSubagent: input.hasSubagent,
  });
  const speedW = (c: boolean) => (input.wideSpeed ? (c ? 45 : 51) : (c ? 39 : 44));
  const widthOf = (c: boolean) =>
    (input.hasCtx ? (c ? 38 : 45) : 0) + (input.hasCache ? (c ? 38 : 45) : 0) +
    (hasQuota ? (c ? 40 : 46) + (hasBothQuota ? (c ? 28 : 34) : 0) + (hasBothQuota ? (c ? 32 : 42) : (c ? 18 : 22)) : 0) +
    (input.hasSpeed ? speedW(c) : 0) +
    (input.hasMarket ? (c ? 60 : 66) + (input.hasMarketDelta ? (c ? 38 : 40) : 0) : 0) +
    (input.hasSubagent ? (c ? 60 : 64) : 0) + (input.hasCompact ? (c ? 58 : 60) : 0) + (input.hasExport ? (c ? 24 : 26) : 0);

  if (widthOf(false) <= avail) return full('normal');
  const compactW = widthOf(true);
  if (compactW <= avail) return full('compact');

  const out = full('tight');
  let used = compactW;
  const shed = (cond: boolean, px: number, fn: () => void) => { if (cond && used > avail) { used -= px; fn(); } };
  shed(out.showMarketDelta, 38, () => { out.showMarketDelta = false; });
  shed(out.showQuotaWindows, hasBothQuota ? 32 : 18, () => { out.showQuotaWindows = false; });
  shed(out.showMarket, 60, () => { out.showMarket = false; });
  shed(out.showSpeed, speedW(true), () => { out.showSpeed = false; });
  shed(out.showCache, 38, () => { out.showCache = false; });
  shed(out.showSubagent, 60, () => { out.showSubagent = false; });
  shed(hasBothQuota && out.showQuota7d, 28, () => { out.showQuota7d = false; });
  return out;
}

export function formatTokenCount(tokens: number): string {
  return formatCompactTokens(tokens);
}

export interface QuotaCountdownUnits {
  d: string;
  h: string;
  m: string;
  resetting?: string;
}

export function resolveCountdownUnits(t: StageRuntimeContext['t']): QuotaCountdownUnits {
  return {
    d: t('oasis.time.daysShort'),
    h: t('oasis.time.hoursShort'),
    m: t('oasis.time.countdownMinutes'),
    resetting: t('oasis.time.resetting'),
  };
}

export function formatQuotaCountdown(
  isoStr: string | null | undefined, units?: QuotaCountdownUnits, nowMs = Date.now(),
): string {
  if (!isoStr || !Number.isFinite(Date.parse(isoStr))) return '';
  return formatResetCountdown(isoStr, nowMs, units)?.replace(' ', '') ?? units?.resetting ?? 'resetting';
}

/**
 * Formats an exact compact reset duration for the footer quota pill (e.g. `3.5d`, `4.2h`, `45m`, `<1m`).
 * Falls back to the nominal window label (`5h` / `7d`) only when `resetTime` is absent or invalid.
 */
export function formatCompactResetWindow(
  isoStr: string | null | undefined,
  fallbackLabel: string,
  nowMs = Date.now(),
  integer = false,
): string {
  if (!isoStr) return fallbackLabel;
  const targetMs = Date.parse(isoStr);
  if (!Number.isFinite(targetMs)) return fallbackLabel;
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return '0m';
  if (diffMs < 60_000) return '<1m';
  if (diffMs < 3_600_000) return `${Math.round(diffMs / 60_000)}m`;
  if (diffMs < 86_400_000) {
    if (integer) return `${Math.max(1, Math.round(diffMs / 3_600_000))}h`;
    const hours = Math.round((diffMs / 3_600_000) * 10) / 10;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
  }
  if (integer) return `${Math.max(1, Math.round(diffMs / 86_400_000))}d`;
  const days = Math.round((diffMs / 86_400_000) * 10) / 10;
  return `${Number.isInteger(days) ? days : days.toFixed(1)}d`;
}

/** Crisp 12px outline stacked-layers icon representing context window usage. */
export function CtxLayersIcon() {
  return (
    <svg class="oasis-hud-ico" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M8 2.2 2.2 5.2 8 8.2l5.8-3L8 2.2Z" />
      <path d="M2.2 8.2 8 11.2l5.8-3" />
      <path d="M2.2 11.1 8 14.1l5.8-3" />
    </svg>
  );
}

/** Crisp 12px outline lightning-bolt icon representing prompt cache hit ratio. */
export function CacheZapIcon() {
  return (
    <svg class="oasis-hud-ico" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9.1 1.9 3.7 8.7h4.1l-.9 5.4 5.4-6.8H8.2l.9-5.4Z" />
    </svg>
  );
}

/**
 * Computes the clockwise SVG angle (in radians, 0 at 3 o'clock, -PI/2 at 12 o'clock)
 * matching the `rotate(-90deg)` remaining-quota progress arc.
 */
export function computePaceMarkerAngleRad(paceExpectedFraction: number): number {
  const clamped = Math.max(0, Math.min(1, paceExpectedFraction));
  return clamped * 2 * Math.PI - Math.PI / 2;
}

/** Concentric 5h (outer) / 7d (inner) Dual-Ring Quota indicator with 7-day uniform pace marker tick. */
export function DualQuotaRing({ quota }: { quota: QuotaSnapshot }) {
  const f5 = quota.primary5h ? Math.max(0, Math.min(100, Math.round(quota.primary5h.remainingFraction * 100))) : null;
  const f7 = quota.primary7d ? Math.max(0, Math.min(100, Math.round(quota.primary7d.remainingFraction * 100))) : null;
  const d5 = f5 === null ? 100 : f5 <= 0 ? 100 : 100 - Math.min(100, Math.max(4, f5));
  const d7 = f7 === null ? 100 : f7 <= 0 ? 100 : 100 - Math.min(100, Math.max(4, f7));
  const paceFrac = quota.primary7d?.paceExpectedFraction ?? null;
  const paceAngle = paceFrac !== null ? computePaceMarkerAngleRad(paceFrac) : null;

  return (
    <svg class="oasis-ring" width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <circle class="oasis-ring-trk" cx="8" cy="8" r="6.2" />
      {f5 !== null && (
        <circle
          class="oasis-ring-prg"
          cx="8"
          cy="8"
          r="6.2"
          pathLength={100}
          stroke-dasharray="100"
          stroke-dashoffset={String(d5)}
        />
      )}
      {f7 !== null && (
        <>
          <circle class="oasis-ring-trk" cx="8" cy="8" r="3.6" />
          <circle
            class="oasis-ring-inner"
            cx="8"
            cy="8"
            r="3.6"
            pathLength={100}
            stroke-dasharray="100"
            stroke-dashoffset={String(d7)}
          />
        </>
      )}
      {paceAngle !== null && (
        <line
          class="oasis-pace-tick"
          x1={(8 + Math.cos(paceAngle) * 2.0).toFixed(2)}
          y1={(8 + Math.sin(paceAngle) * 2.0).toFixed(2)}
          x2={(8 + Math.cos(paceAngle) * 4.4).toFixed(2)}
          y2={(8 + Math.sin(paceAngle) * 4.4).toFixed(2)}
        />
      )}
    </svg>
  );
}
