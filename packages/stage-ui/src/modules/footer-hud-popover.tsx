import { useId } from 'preact/hooks';
import { formatCompactTokens, formatLatencyMs, type ContextBreakdown } from '@agy-oasis/protocol';
import type { ClampedPopoverRect } from '../floating-layer.js';
import type { StageRuntimeContext } from '../types.js';

export function Sparkline({ values, label, unit, valuePrefix }: { values: readonly number[]; label: string; unit?: string; valuePrefix?: string }) {
  const gradId = useId();
  const clean = values.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));
  if (!clean.length) return null;
  const peak = Math.max(0, ...clean);
  const allEqual = clean.length > 1 && clean.every((v) => Math.abs(v - clean[0]!) < 1e-6);
  const max = unit === '%' ? 100 : Math.max(1, allEqual && peak > 0 ? peak * 1.25 : peak);
  const coords = clean.map((v, idx) => ({
    x: clean.length === 1 ? 50 : (idx / (clean.length - 1)) * 100,
    y: 24 - Math.min(1, v / max) * 20,
  }));
  const line = 'M' + coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L');
  const first = coords[0]!, last = coords[coords.length - 1]!, latest = clean[clean.length - 1] ?? 0;
  const formatted = unit === '%' ? `${Math.round(latest)}%` : unit ? `${latest.toFixed(1)} ${unit}` : latest.toFixed(1);
  return (
    <div>
      <div class="oasis-meta">
        <span>{label}</span>
        <strong style={{ color: 'var(--oasis-fg)', fontWeight: 580 }}>{valuePrefix ? `${valuePrefix} ${formatted}` : formatted}</strong>
      </div>
      <svg class="oasis-spark" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop stop-color="currentColor" stop-opacity=".18" />
            <stop offset="1" stop-color="currentColor" stop-opacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2="100" y1="24" y2="24" stroke="var(--oasis-border-soft)" stroke-width="1" vector-effect="non-scaling-stroke" />
        {coords.length > 1 ? (
          <>
            <path d={`${line} L${last.x.toFixed(1)},24 L${first.x.toFixed(1)},24 Z`} fill={`url(#${gradId})`} />
            <path d={line} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          </>
        ) : (
          <circle cx={first.x.toFixed(1)} cy={first.y.toFixed(1)} r="2.2" fill="currentColor" />
        )}
      </svg>
    </div>
  );
}

export interface ContextBreakdownPopoverProps {
  mode?: 'context' | 'cache';
  onModeChange?: (next: 'context' | 'cache') => void;
  ctxData: ContextBreakdown | null;
  tps: number;
  ttftMs?: number;
  cacheRate: number;
  cacheReadTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
  turnCount?: number;
  speedHistory: readonly number[];
  cacheHistory: readonly number[];
  pos: ClampedPopoverRect;
  t: StageRuntimeContext['t'];
  onCompact?: () => void;
}

export function ContextBreakdownPopover({
  mode = 'context', onModeChange, ctxData, tps, ttftMs = 0, cacheRate,
  cacheReadTokens = 0, inputTokens = 0, outputTokens = 0, turnCount = 0,
  speedHistory, cacheHistory, pos, t, onCompact,
}: ContextBreakdownPopoverProps) {
  const style = {
    left: `${pos.left}px`,
    ...(pos.bottom !== undefined ? { bottom: `${pos.bottom}px` } : { top: `${pos.top ?? 12}px` }),
    maxHeight: `${pos.maxHeight}px`,
  };
  const hasCtx = Boolean(ctxData && ctxData.totalTokens > 0);
  const hasCache = (cacheReadTokens + inputTokens) > 0 || cacheRate > 0 || cacheHistory.length > 0;
  const effMode: 'context' | 'cache' = mode === 'cache' && !hasCache && hasCtx ? 'context' : mode === 'context' && !hasCtx && hasCache ? 'cache' : mode;
  const pctCache = Math.round(cacheRate * 100);
  const latestPrefix = t('oasis.dashboard.latest');
  const tabOrder = ['context', 'cache'] as const;
  const onTabKeyDown = (idx: number) => (e: KeyboardEvent) => {
    const nextIdx = e.key === 'Home' ? 0 : e.key === 'End' ? 1
      : e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp' ? (idx ^ 1) : -1;
    if (nextIdx < 0 || !onModeChange) return;
    e.preventDefault();
    onModeChange(tabOrder[nextIdx]!);
    ((e.currentTarget as HTMLElement | null)?.parentElement?.querySelectorAll('[role="tab"]')[nextIdx] as HTMLElement | undefined)?.focus?.();
  };
  const tabs = onModeChange && hasCtx && hasCache ? (
    <div class="oasis-ctx-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={effMode === 'context'} tabIndex={effMode === 'context' ? 0 : -1} onKeyDown={onTabKeyDown(0)} onClick={() => onModeChange('context')}>{t('oasis.hud.ctxShort')} {Math.round(ctxData!.usagePct)}%</button>
      <button type="button" role="tab" aria-selected={effMode === 'cache'} tabIndex={effMode === 'cache' ? 0 : -1} onKeyDown={onTabKeyDown(1)} onClick={() => onModeChange('cache')}>{t('oasis.dashboard.cachePrefix')} {pctCache}%</button>
    </div>
  ) : null;

  if (effMode === 'cache') {
    if (!hasCache) {
      return (
        <div class="oasis-ctx-pop" style={style} role="dialog" tabIndex={-1} aria-label={t('oasis.telemetry.cacheHit')}>
          <div class="oasis-ctx-row"><strong>{t('oasis.telemetry.cacheHit')}</strong></div>
          <div class="oasis-meta"><span>{t('oasis.hud.ctxEmpty')}</span></div>
        </div>
      );
    }
    const promptTotal = Math.max(1, cacheReadTokens + inputTokens);
    const cacheRows: readonly (readonly [string, number, boolean])[] = [
      [t('oasis.dashboard.prefixReuse'), cacheReadTokens, true],
      [t('oasis.dashboard.tokenIn'), inputTokens, false],
      ...(outputTokens > 0 ? [[t('oasis.dashboard.tokenOut'), outputTokens, false] as const] : []),
    ];
    return (
      <div class="oasis-ctx-pop" style={style} role="dialog" tabIndex={-1} aria-label={t('oasis.telemetry.cacheHit')}>
        {tabs}
        <div class="oasis-ctx-row">
          <strong>{t('oasis.telemetry.cacheHit')} {pctCache}%</strong>
          <span class="oasis-ctx-val">{formatCompactTokens(cacheReadTokens)} / {formatCompactTokens(cacheReadTokens + inputTokens)}</span>
        </div>
        <div class="oasis-meta">
          <span>{turnCount > 0 ? `${turnCount} ${t('oasis.dashboard.reqsUnit')}` : t('oasis.dashboard.prefixReuse')}</span>
          {(tps > 0 || ttftMs > 0) && <span class="oasis-ctx-val">{tps > 0 ? `${tps.toFixed(1)} ${t('oasis.time.speedUnit')}` : ''}{ttftMs > 0 ? `${tps > 0 ? ' · ' : ''}${t('oasis.dashboard.ttftPrefix')} ${formatLatencyMs(ttftMs)}` : ''}</span>}
        </div>
        <div class="oasis-ctx-sec">
          {cacheRows.map(([name, val, ok]) => (
            <div key={name} class="oasis-ctx-row">
              <span class="oasis-ctx-lbl" title={name}>{name}</span>
              <div class="oasis-bar-bg"><div class="oasis-bar-fill" data-ok={ok ? '1' : '0'} style={{ width: `${Math.min(100, Math.round((val / promptTotal) * 100))}%` }} /></div>
              <span class="oasis-ctx-val" style={{ width: '48px', textAlign: 'right' }}>{formatCompactTokens(val)}</span>
            </div>
          ))}
        </div>
        {(cacheHistory.length > 1 || speedHistory.length > 1) && (
          <div class="oasis-ctx-sec">
            {cacheHistory.length > 1 && <Sparkline values={cacheHistory} label={t('oasis.dashboard.cacheCurve')} unit="%" valuePrefix={latestPrefix} />}
            {speedHistory.length > 1 && <Sparkline values={speedHistory} label={t('oasis.telemetry.speed')} unit={t('oasis.time.speedUnit')} valuePrefix={latestPrefix} />}
          </div>
        )}
        {onCompact && ctxData && ctxData.usagePct >= 80 && (
          <div class="oasis-ctx-row oasis-ctx-sec" style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
            <button type="button" class="oasis-compact-chip" onClick={onCompact} title={t('oasis.hud.compactTooltip')}>{t('oasis.telemetry.compactNow')}</button>
          </div>
        )}
      </div>
    );
  }

  if (!hasCtx || !ctxData) {
    return (
      <div class="oasis-ctx-pop" style={style} role="dialog" tabIndex={-1} aria-label={t('oasis.telemetry.context')}>
        <div class="oasis-ctx-row"><strong>{t('oasis.telemetry.context')}</strong></div>
        <div class="oasis-meta"><span>{t('oasis.hud.ctxEmpty')}</span></div>
      </div>
    );
  }

  const total = Math.max(1, ctxData.totalTokens);
  const rows: readonly [string, number][] = [
    [t('oasis.ctx.system'), ctxData.systemTokens + ctxData.rulesTokens],
    [t('oasis.ctx.skills'), ctxData.skillsTokens],
    [t('oasis.ctx.history'), ctxData.historyTokens],
    [t('oasis.ctx.tools'), ctxData.toolsTokens],
    [t('oasis.ctx.attachments'), ctxData.attachmentsTokens],
  ];

  return (
    <div class="oasis-ctx-pop" style={style} role="dialog" tabIndex={-1} aria-label={t('oasis.telemetry.context')}>
      {tabs}
      <div class="oasis-ctx-row">
        <strong>{t('oasis.telemetry.context')} {Math.round(ctxData.usagePct)}%</strong>
        <span class="oasis-ctx-val">{t('oasis.hud.ctxUsed')}: {formatCompactTokens(ctxData.totalTokens)} / {formatCompactTokens(ctxData.maxTokens)}</span>
      </div>
      <div class="oasis-meta">
        <span>{t('oasis.hud.ctxAvailable')}: <span class="oasis-ctx-val">{formatCompactTokens(Math.max(0, ctxData.maxTokens - ctxData.totalTokens))}</span></span>
        {ctxData.compactionCount > 0 && <span class="oasis-ctx-val" title={t('oasis.telemetry.compactNow')}>×{ctxData.compactionCount}</span>}
      </div>
      <div class="oasis-ctx-sec">
        {rows.map(([name, val]) => (
          <div key={name} class="oasis-ctx-row">
            <span class="oasis-ctx-lbl" title={name}>{name}</span>
            <div class="oasis-bar-bg">
              <div class="oasis-bar-fill" data-warn={ctxData.usagePct >= 80 ? '1' : '0'} style={{ width: `${Math.min(100, Math.round((val / total) * 100))}%` }} />
            </div>
            <span class="oasis-ctx-val" style={{ width: '48px', textAlign: 'right' }}>{formatCompactTokens(val)}</span>
          </div>
        ))}
      </div>
      <div class="oasis-ctx-sec">
        <div class="oasis-meta">
          <span>{t('oasis.telemetry.cacheHit')}: <span class="oasis-ctx-val">{hasCache ? `${pctCache}%` : '—'}</span></span>
          {(tps > 0 || ttftMs > 0) && <span class="oasis-ctx-val">{tps > 0 ? `${tps.toFixed(1)} ${t('oasis.time.speedUnit')}` : ''}{ttftMs > 0 ? `${tps > 0 ? ' · ' : ''}${t('oasis.dashboard.ttftPrefix')} ${formatLatencyMs(ttftMs)}` : ''}</span>}
        </div>
        {speedHistory.length > 1 && <Sparkline values={speedHistory} label={t('oasis.telemetry.speed')} unit={t('oasis.time.speedUnit')} valuePrefix={latestPrefix} />}
        {cacheHistory.length > 1 && <Sparkline values={cacheHistory} label={t('oasis.dashboard.cacheCurve')} unit="%" valuePrefix={latestPrefix} />}
      </div>
      <div class="oasis-ctx-row oasis-ctx-sec" style={{ flexDirection: 'row' }}>
        <span class="oasis-ctx-note">{ctxData.reconciled ? t('oasis.ctx.reconciled') : t('oasis.ctx.estimated')}</span>
        {onCompact && <button type="button" class="oasis-compact-chip" onClick={onCompact} title={t('oasis.hud.compactTooltip')}>{t('oasis.telemetry.compactNow')}</button>}
      </div>
    </div>
  );
}
