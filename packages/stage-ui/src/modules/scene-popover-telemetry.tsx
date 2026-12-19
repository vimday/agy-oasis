import {
  formatCompactTokens,
  formatRelativeAge,
  formatResetCountdown,
  type QuotaBucket,
  type QuotaGroup,
} from '@agy-oasis/protocol';
import type { StageRuntimeContext, StageState } from '../types.js';
import { resolveCountdownUnits } from './footer-hud-views.js';

function ringTone(pct: number): 'ok' | 'warn' | 'crit' {
  if (pct > 40) return 'ok';
  if (pct >= 15) return 'warn';
  return 'crit';
}

function QuotaMiniRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const dashOffset = clamped <= 0 ? 100 : 100 - Math.max(4, clamped);
  return (
    <svg class="oasis-qring" data-tone={ringTone(clamped)} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle class="oasis-qring-trk" cx="8" cy="8" r="6" />
      <circle class="oasis-qring-prg" cx="8" cy="8" r="6" pathLength={100} stroke-dasharray="100" stroke-dashoffset={String(dashOffset)} />
    </svg>
  );
}

function bucketDisplayLabel(b: QuotaBucket, t: StageRuntimeContext['t']): string {
  const low = `${b.window || ''} ${b.label || ''} ${b.id || ''}`.toLowerCase();
  if (low.includes('7d') || low.includes('week')) return t('oasis.popover.weeklyLimit');
  if (low.includes('5h') || low.includes('5-hour') || low.includes('5 hour')) return t('oasis.popover.fiveHourLimit');
  return b.label || b.window || b.id;
}

export function ScenePopoverTelemetry({
  state,
  ctx,
  nowMs,
  refreshing,
  onRefreshQuota,
}: {
  state: StageState;
  ctx: StageRuntimeContext;
  nowMs: number;
  refreshing: boolean;
  onRefreshQuota: () => void;
}) {
  const t = ctx.t;
  const ctxData = state.activeConversation?.context ?? null;
  const quota = state.quota ?? state.telemetry?.quota ?? null;
  if (!ctxData && !quota) return null;

  const units = resolveCountdownUnits(t);
  const cdUnits = units ? { d: units.d, h: units.h, m: units.m } : undefined;

  const maxTok = Math.max(1, ctxData?.maxTokens ?? 1);
  const totalTok = Math.max(0, ctxData?.totalTokens ?? 0);
  const rawInstr =
    (ctxData?.systemTokens ?? 0) +
    (ctxData?.rulesTokens ?? 0) +
    (ctxData?.skillsTokens ?? 0) +
    (ctxData?.toolsTokens ?? 0);
  const rawConv = (ctxData?.historyTokens ?? 0) + (ctxData?.attachmentsTokens ?? 0);
  const instrTok = rawInstr;
  const convTok = rawInstr + rawConv > 0 ? rawConv : totalTok;
  const freeTok = Math.max(0, maxTok - totalTok);
  const pctUsed = Math.max(0, Math.min(100, Math.round(ctxData?.usagePct ?? (totalTok / maxTok) * 100)));
  const instrPct = Math.min(100, (instrTok / maxTok) * 100);
  const convPct = Math.min(100 - instrPct, (convTok / maxTok) * 100);

  const groups: readonly QuotaGroup[] = quota
    ? quota.groups.length > 0
      ? quota.groups
      : [
          {
            id: 'primary',
            label: quota.accountPlan && quota.accountPlan !== 'unknown' ? quota.accountPlan : '',
            buckets: [quota.primary5h, quota.primary7d].filter((b): b is QuotaBucket => Boolean(b)),
          },
        ].filter((g) => g.buckets.length > 0)
    : [];

  return (
    <div class="oasis-pop-tel">
      {ctxData && (
        <div class="oasis-tel-block">
          <div class="oasis-tel-head">
            <span class="oasis-tel-title">{t('oasis.popover.contextWindow')}</span>
            <span class="oasis-tel-meta oasis-num">
              <strong class="oasis-num">{t('oasis.popover.usedPct', { pct: pctUsed })}</strong>
              {' · '}
              {t('oasis.popover.tokensOf', { used: formatCompactTokens(totalTok), max: formatCompactTokens(maxTok) })}
            </span>
          </div>
          <div class="oasis-ctx-seg-bar" aria-hidden="true">
            {instrPct > 0 && <span class="oasis-ctx-seg-a" style={{ width: `${instrPct.toFixed(2)}%` }} />}
            {convPct > 0 && <span class="oasis-ctx-seg-b" style={{ width: `${convPct.toFixed(2)}%` }} />}
          </div>
          <div class="oasis-ctx-legend">
            <div class="oasis-ctx-leg-row">
              <span class="oasis-ctx-leg-lbl"><span class="oasis-ctx-dot oasis-dot-a" />{t('oasis.popover.instructionsTools')}</span>
              <span class="oasis-num">{formatCompactTokens(instrTok)}</span>
            </div>
            <div class="oasis-ctx-leg-row">
              <span class="oasis-ctx-leg-lbl"><span class="oasis-ctx-dot oasis-dot-b" />{t('oasis.popover.conversation')}</span>
              <span class="oasis-num">{formatCompactTokens(convTok)}</span>
            </div>
            <div class="oasis-ctx-leg-row">
              <span class="oasis-ctx-leg-lbl"><span class="oasis-ctx-dot oasis-dot-c" />{t('oasis.popover.free')}</span>
              <span class="oasis-num">{formatCompactTokens(freeTok)}</span>
            </div>
          </div>
        </div>
      )}

      {quota && (
        <div class="oasis-tel-block">
          <div class="oasis-tel-head">
            <span class="oasis-tel-title">{t('oasis.popover.usage')}</span>
            <span class="oasis-row-inline">
              <span class="oasis-tel-meta">{t('oasis.popover.updatedAgo', { age: formatRelativeAge(quota.fetchedAt, nowMs) })}</span>
              <button
                type="button"
                class="oasis-spin-btn"
                data-spin={refreshing ? '1' : '0'}
                title={t('oasis.popover.refreshQuota')}
                aria-label={t('oasis.popover.refreshQuota')}
                onClick={onRefreshQuota}
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7M13.5 2.5v2.8h-2.8" />
                </svg>
              </button>
            </span>
          </div>
          {groups.length > 0 ? (
            <div class="oasis-qgroups">
              {groups.map((grp) => (
                <div key={grp.id} class="oasis-qgrp">
                  {grp.label && <div class="oasis-qgrp-lbl">{grp.label}</div>}
                  {grp.buckets.map((b) => {
                    const leftPct = Math.max(0, Math.min(100, Math.round(b.remainingFraction * 100)));
                    const cd = formatResetCountdown(b.resetTime, nowMs, cdUnits);
                    return (
                      <div key={b.id} class="oasis-qrow">
                        <div class="oasis-qrow-left">
                          <span class="oasis-qrow-name">{bucketDisplayLabel(b, t)}</span>
                          {cd && <span class="oasis-qrow-sub oasis-num">{t('oasis.popover.resetsIn', { time: cd })}</span>}
                        </div>
                        <span class="oasis-qrow-right oasis-num">
                          <span class="oasis-num">{t('oasis.popover.leftPct', { pct: leftPct })}</span>
                          <QuotaMiniRing pct={leftPct} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            quota.summaryText && <div class="oasis-tel-meta">{quota.summaryText}</div>
          )}
        </div>
      )}
    </div>
  );
}
