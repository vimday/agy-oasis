import { formatResetCountdown, type QuotaBucket, type QuotaGroup } from '@agy-oasis/protocol';
import type { StageRuntimeContext, StageState } from '../types.js';
import { resolveCountdownUnits } from './footer-hud-views.js';

export function quotaForPopover(state: StageState) {
  const direct = state.quota;
  const telemetry = state.telemetry?.quota;
  return direct && (!telemetry || direct.fetchedAt >= telemetry.fetchedAt) ? direct : telemetry;
}

function isCurrent(bucket: QuotaBucket, now: number) {
  const { remainingFraction, resetTime } = bucket;
  return Number.isFinite(remainingFraction) && remainingFraction >= 0 && remainingFraction <= 1 &&
    (!resetTime || Date.parse(resetTime) > now);
}

export function isWeeklyBucket(b: QuotaBucket): boolean {
  const low = `${b.window || ''} ${b.label || ''} ${b.id || ''}`.toLowerCase();
  return low.includes('7d') || low.includes('week');
}

function formatCompactBurn(b: QuotaBucket, units: { d: string; h: string; m: string }): { text: string; warn: boolean } | null {
  if (typeof b.burnPctPerHour !== 'number' || !Number.isFinite(b.burnPctPerHour) || b.burnPctPerHour <= 0) return null;
  const warn = b.willLastUntilReset === false;
  const mins = typeof b.etaMinutes === 'number' && Number.isFinite(b.etaMinutes) ? Math.round(b.etaMinutes) : null;
  let eta = '';
  if (warn && mins !== null) {
    if (mins < 60) eta = `~${mins}${units.m}`;
    else if (mins < 24 * 60) {
      const h = Math.floor(mins / 60), rem = mins % 60;
      eta = rem > 0 ? `~${h}${units.h}${rem}${units.m}` : `~${h}${units.h}`;
    } else {
      eta = `~${Math.floor(mins / (24 * 60))}${units.d}`;
    }
  }
  return { text: eta ? `-${b.burnPctPerHour.toFixed(1)}%/h · ${eta}` : `-${b.burnPctPerHour.toFixed(1)}%/h`, warn };
}

function bucketDisplayLabel(b: QuotaBucket, t: StageRuntimeContext['t']): string {
  if (isWeeklyBucket(b)) return t('oasis.popover.weeklyLimit');
  const low = `${b.window || ''} ${b.label || ''} ${b.id || ''}`.toLowerCase();
  if (low.includes('5h') || low.includes('5-hour') || low.includes('5 hour')) return t('oasis.popover.fiveHourLimit');
  return b.label || b.window || b.id;
}

export function ScenePopoverTelemetry({
  state, ctx, nowMs, refreshing, onRefreshQuota,
}: {
  state: StageState;
  ctx: StageRuntimeContext;
  nowMs: number;
  refreshing: boolean;
  onRefreshQuota: () => void;
}) {
  const t = ctx.t;
  const latest = quotaForPopover(state);
  const quota = latest?.source === 'unavailable' ? null : latest;
  const units = resolveCountdownUnits(t);
  const primary = [quota?.primary5h, quota?.primary7d].filter((b): b is QuotaBucket => Boolean(b));
  const groups: QuotaGroup[] = (quota?.groups ?? [])
    .map((g) => ({ ...g, buckets: g.buckets.filter((b) => isCurrent(b, nowMs)) }))
    .filter((g) => g.buckets.length > 0);
  const missing = primary.filter((b) => isCurrent(b, nowMs) &&
    !groups.some((g) => g.buckets.some((entry) => entry.id === b.id)));
  if (missing.length) groups.unshift({
    id: 'primary',
    label: quota?.accountPlan && quota.accountPlan !== 'unknown' ? quota.accountPlan : '',
    buckets: missing,
  });
  const updated = (groups.length || quota?.isInformational) && quota?.fetchedAt && Number.isFinite(quota.fetchedAt)
    ? new Date(quota.fetchedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    : '';

  const singleGroupPlan = groups.length === 1 && groups[0].label ? groups[0].label : '';

  return (
    <section class="oasis-pop-tel" aria-busy={refreshing}>
      <div class="oasis-tel-head">
        <strong>{t('oasis.studio.quota')}</strong>
        {singleGroupPlan && <span class="oasis-tel-plan">{singleGroupPlan}</span>}
        <span class="oasis-tel-meta" role="status">
          {updated ? t('oasis.popover.updatedAgo', { age: updated }) : refreshing ? t('oasis.status.connecting') : t('oasis.studio.quotaEmpty')}
        </span>
        <button
          type="button" class="oasis-btn oasis-refresh" disabled={refreshing}
          title={t('oasis.popover.refreshQuota')} aria-label={t('oasis.popover.refreshQuota')}
          onClick={onRefreshQuota}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7M13.5 2.5v2.8h-2.8" />
          </svg>
        </button>
      </div>
      {groups.map((grp) => (
        <div key={grp.id} class="oasis-qgrp">
          {groups.length > 1 && grp.label && <div class="oasis-qgrp-label">{grp.label}</div>}
          {grp.buckets.map((b) => {
            const leftPct = Math.max(0, Math.min(100, Math.round(b.remainingFraction * 100)));
            const weekly = isWeeklyBucket(b);
            const paceFrac = weekly && typeof b.paceExpectedFraction === 'number' && Number.isFinite(b.paceExpectedFraction)
              ? b.paceExpectedFraction : null;
            const cd = formatResetCountdown(b.resetTime, nowMs, units);
            const burn = formatCompactBurn(b, units);
            return (
              <div key={b.id} class="oasis-qrow">
                <div class="oasis-qrow-top">
                  <span class="oasis-qname">{bucketDisplayLabel(b, t)}</span>
                  <span class="oasis-remaining" data-low={leftPct <= 20 ? '1' : '0'}>
                    {t('oasis.popover.leftPct', { pct: leftPct })}
                  </span>
                </div>
                <div class="oasis-qtrack" aria-hidden="true" data-low={leftPct <= 20 ? '1' : '0'}
                  data-week={weekly ? '1' : undefined}>
                  <span style={{ width: `${leftPct}%` }} />
                  {paceFrac !== null && (
                    <span
                      class="oasis-qpace"
                      style={{ left: `${Math.max(2, Math.min(98, paceFrac * 100)).toFixed(1)}%` }}
                    />
                  )}
                </div>
                {(cd || burn) && (
                  <div class="oasis-qreset">
                    {cd && <span>{t('oasis.popover.resetsIn', { time: cd })}</span>}
                    {burn && <span class="oasis-qburn" data-warn={String(burn.warn)}>{cd ? ` · ${burn.text}` : burn.text}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {groups.length === 0 && quota?.isInformational && quota.summaryText && <div class="oasis-tel-meta">{quota.summaryText}</div>}
    </section>
  );
}
