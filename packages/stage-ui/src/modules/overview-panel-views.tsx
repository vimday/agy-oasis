import { useMemo } from 'preact/hooks';
import { formatCompactTokens, type OverviewTaskState, type QuotaSnapshot } from '@agy-oasis/protocol';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';
import type { StageRuntimeContext, StageState } from '../types.js';
import { formatQuotaCountdown, resolveCountdownUnits, type QuotaCountdownUnits } from './footer-hud-views.js';

export const OVERVIEW_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:block;width:100%;min-width:0;contain:inline-size;font-family:var(--oasis-font)}
.oasis-ov{display:flex;flex-direction:column;color:var(--foreground,var(--oasis-fg));font-size:12px}
.oasis-ov-sec{min-width:0;overflow-wrap:anywhere;border-bottom:1px solid var(--oasis-border-soft);padding:10px 12px}
.oasis-ov-sec:last-child{border-bottom:0}
.oasis-ov-tog{width:100%;display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground,var(--oasis-muted));font:inherit;font-size:12px;font-weight:600;cursor:pointer}
.oasis-ov-tog>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.oasis-ov-tog:hover{color:var(--foreground,var(--oasis-fg))}
.oasis-ov-tog:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-ov-body{margin-top:8px;display:flex;flex-direction:column;gap:8px}
.oasis-ov-head{display:flex;align-items:center;gap:10px}
.oasis-orb-wrap{width:40px;height:40px;flex-shrink:0;display:flex;align-items:center;justify-content:center;cursor:default}
.oasis-ov-meta{min-width:0;flex:1}
.oasis-ov-focus{font-weight:600;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-ov-mode i,.oasis-cur{font-family:var(--oasis-font-italic,inherit);font-style:italic;font-feature-settings:var(--oasis-code-features);font-variant-ligatures:var(--oasis-code-ligatures);letter-spacing:0}
.oasis-ov-mode{font-size:10.5px;color:var(--muted-foreground,var(--oasis-muted));text-transform:capitalize}
.oasis-unread{padding:1px 6px;border-radius:999px;font-size:10px;font-weight:600;background:var(--oasis-unread-bg);color:var(--oasis-unread-fg)}
.oasis-steps{display:flex;flex-direction:column;gap:4px}
.oasis-step{display:flex;align-items:center;gap:6px;font-size:11.5px;opacity:.9}
.oasis-step[data-st="done"],.oasis-step[data-st="skipped"]{opacity:.58;text-decoration:line-through}
.oasis-step[data-st="in_progress"]{color:var(--primary,var(--oasis-accent));font-weight:600;opacity:1}
.oasis-step[data-st="failed"]{color:var(--oasis-err-fg)}
.oasis-pills{display:flex;flex-wrap:wrap;gap:4px}
.oasis-pill{padding:1.5px 6px;border-radius:5px;font-size:10.5px;background:color-mix(in srgb,var(--foreground,var(--oasis-fg)) 4.5%,transparent);color:var(--foreground,var(--oasis-fg))}
.oasis-qrow{display:flex;flex-direction:column;gap:4px;font-variant-numeric:tabular-nums}
.oasis-qmeta{display:flex;justify-content:space-between;font-size:11px}
.oasis-ov-chev{width:12px;height:12px;flex-shrink:0;transition:transform var(--oasis-motion-press) var(--oasis-motion-ease);opacity:.72}
.oasis-ov-tog[aria-expanded="true"] .oasis-ov-chev{transform:rotate(90deg)}
.oasis-step-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;border:1.4px solid var(--oasis-muted);box-sizing:border-box}
.oasis-step[data-st="done"] .oasis-step-dot{background:var(--oasis-ok-fg);border-color:transparent}
.oasis-step[data-st="in_progress"] .oasis-step-dot{background:var(--primary,var(--oasis-accent));border-color:transparent;box-shadow:0 0 0 2.5px color-mix(in srgb,var(--primary,var(--oasis-accent)) 24%,transparent)}
.oasis-step[data-st="failed"] .oasis-step-dot{background:var(--oasis-err-fg);border-color:transparent}
.oasis-qtrack{position:relative;height:4px;border-radius:999px;background:color-mix(in srgb,var(--oasis-fg) 10%,transparent);overflow:visible}
:host([data-oasis-scheme="dark"]) .oasis-qtrack{box-shadow:inset 0 1px 1px rgba(0,0,0,.16)}
.oasis-qfill{height:100%;border-radius:999px;background:var(--primary,var(--oasis-accent))}
.oasis-qfill[data-week="1"]{background:var(--oasis-ring-7d)}
.oasis-qfill[data-low="1"]{background:var(--oasis-warn-fg)}
.oasis-qpace{position:absolute;top:-2px;bottom:-2px;width:2px;border-radius:1px;background:var(--oasis-warn-fg);box-shadow:0 0 0 1.5px var(--oasis-opaque-surface);transform:translateX(-50%);pointer-events:none}
.oasis-subs,.oasis-sub-group{display:flex;flex-direction:column;gap:4px}
.oasis-sub-group{content-visibility:auto;contain-intrinsic-block-size:auto var(--estimate)}
.oasis-sub>span:last-child{flex-shrink:0}
.oasis-sub{line-height:16px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4.5px 7px;border-radius:6px;background:color-mix(in srgb,var(--foreground,var(--oasis-fg)) 2.6%,transparent);font-size:11px;transition:background var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-sub:hover{background:color-mix(in srgb,var(--foreground,var(--oasis-fg)) 5%,transparent)}
.oasis-sub>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-dot{width:6px;height:6px;border-radius:50%;display:inline-block;margin-right:5px}
.oasis-dot[data-st="running"]{background:var(--oasis-ok-fg)}
.oasis-dot[data-st="waiting"]{background:var(--oasis-warn-fg)}
.oasis-dot[data-st="done"],.oasis-dot[data-st="completed"]{background:var(--oasis-muted,#6b7280)}
.oasis-dot[data-st="error"],.oasis-dot[data-st="failed"]{background:var(--oasis-err-fg)}
@media (prefers-reduced-motion:reduce){.oasis-ov,.oasis-ov *{transition:none!important;animation:none!important}}
`;

export const PIN_BTN_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:inline-flex;align-items:center;margin-right:4px}
.oasis-pin{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:6px;border:0;background:transparent;color:var(--muted-foreground,var(--oasis-muted));cursor:pointer;transition:background var(--oasis-motion-press) var(--oasis-motion-ease),color var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-pin:hover{background:var(--oasis-ctrl-bg);color:var(--oasis-fg)}
.oasis-pin:focus-visible{outline:2px solid var(--oasis-accent);outline-offset:1px}
.oasis-pin[data-pinned="1"]{background:color-mix(in srgb,var(--oasis-accent) 18%,transparent);color:var(--oasis-accent)}
@media (prefers-reduced-motion:reduce){.oasis-pin{transition:none}}
`;

function OvChevron() {
  return (
    <svg class="oasis-ov-chev" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  );
}

function localizeStatus(status: string, t: StageRuntimeContext['t']): string {
  if (['running', 'working', 'composing', 'solving', 'searching'].includes(status)) return t('oasis.status.working');
  if (status === 'connecting') return t('oasis.status.connecting');
  if (status === 'waiting' || status === 'breathing') return t('oasis.status.waiting');
  if (status === 'idle') return t('oasis.status.idle');
  if (status === 'done' || status === 'completed') return t('Done');
  if (status === 'error' || status === 'failed') return t('Failed');
  return status;
}

function QuotaBar({ label, frac, resetTime, paceFrac, units, paceLabel, isWeek }: {
  label: string;
  frac: number;
  resetTime?: string | null;
  paceFrac?: number | null;
  units?: QuotaCountdownUnits;
  paceLabel?: string;
  isWeek?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
  const cd = formatQuotaCountdown(resetTime, units);
  return (
    <div class="oasis-qrow">
      <div class="oasis-qmeta">
        <span>{label}</span>
        <span>{pct}%{cd ? ` · ${cd}` : ''}</span>
      </div>
      <div class="oasis-qtrack">
        <div class="oasis-qfill" data-week={isWeek ? '1' : undefined} data-low={pct <= 20 ? '1' : '0'} style={{ width: `${pct}%` }} />
        {typeof paceFrac === 'number' && Number.isFinite(paceFrac) && (
          <span
            class="oasis-qpace"
            style={{ left: `${Math.max(2, Math.min(98, paceFrac * 100)).toFixed(1)}%` }}
            title={`${paceLabel ?? 'Pace'} ${Math.round(paceFrac * 100)}%`}
          />
        )}
      </div>
    </div>
  );
}

export function PinOverviewButton({ pinned, label, onToggle }: {
  pinned: boolean;
  label: string;
  onToggle: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      class="oasis-pin"
      data-pinned={pinned ? '1' : '0'}
      aria-pressed={pinned}
      title={label}
      aria-label={label}
      onClick={onToggle}
    >
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5.5 2.5h5l-.8 4.2 2.3 2v1.3H8.7V14L8 14.5 7.3 14v-4H4V8.7l2.3-2z" />
      </svg>
    </button>
  );
}

// Keep every task accessible, but isolate layout and diffing in long histories.
// Snapshots arrive as fresh objects even when only the token meter changed.
type AgentRow = [id: string, name: string, model: string, status: string, detail: string];

function AgentGroup({ rows, cursive }: { rows: AgentRow[]; cursive: boolean }) {
  return useMemo(() => (
    <div class="oasis-sub-group" style={{ '--estimate': `${rows.length * 30 - 4}px` }}>
      {rows.map(([id, name, model, status, detail]) => (
        <div key={id} class="oasis-sub">
          <span><span class="oasis-dot" data-st={status} /><strong>{name}</strong>{model ? ` · ${model}` : ''}</span>
          <span>{cursive && (status === 'running' || status === 'waiting') ? <i class="oasis-cur">{detail}</i> : detail}</span>
        </div>
      ))}
    </div>
  ), [cursive, JSON.stringify(rows)]);
}

export function OverviewPanelView({
  overview, cursive,
  quota,
  showQuota,
  workers,
  collapsed,
  onToggleSection,
  t,
  orbHostRef,
  onTilt,
  onLeave,
}: {
  overview: OverviewTaskState; cursive: boolean;
  quota: QuotaSnapshot | null;
  showQuota: boolean;
  workers: NonNullable<StageState['externalWorkers']>;
  collapsed: Record<'mission' | 'quota' | 'agents', boolean>;
  onToggleSection: (id: 'mission' | 'quota' | 'agents') => void;
  t: StageRuntimeContext['t'];
  orbHostRef: (el: HTMLDivElement | null) => void;
  onTilt: (e: PointerEvent) => void;
  onLeave: () => void;
}) {
  const toolEntries = Object.entries(overview.toolCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const status = localizeStatus(overview.orbMode, t);
  const hasQuota = showQuota && Boolean(quota?.primary5h || quota?.primary7d);
  const seen = new Set(overview.subagents.map((agent) => agent.id));
  const extraWorkers = workers.filter((worker) => !seen.has(worker.id));
  const agentCount = overview.subagents.length + extraWorkers.length;
  const groups = [];
  if (!collapsed.agents && agentCount) {
    const rows = overview.subagents.map<AgentRow>(sa => [sa.id, sa.name, sa.model ?? '', sa.status,
      sa.tokens > 0 ? formatCompactTokens(sa.tokens) : localizeStatus(sa.status, t)]);
    for (const w of extraWorkers) rows.push([w.id, w.label || w.backend, '', w.status, localizeStatus(w.status, t)]);
    for (let i = 0; i < rows.length; i += 16) groups.push(<AgentGroup key={i} rows={rows.slice(i, i + 16)} cursive={cursive} />);
  }

  return (
    <section class="oasis-ov" aria-label={t('oasis.overview.title')}>
      <div class="oasis-ov-sec">
        <button type="button" class="oasis-ov-tog" aria-expanded={!collapsed.mission} onClick={() => onToggleSection('mission')}>
          <span>{t('oasis.overview.title')}</span>
          <OvChevron />
        </button>
        {!collapsed.mission && (
          <div class="oasis-ov-body">
            <div class="oasis-ov-head">
              <div
                class="oasis-orb-wrap"
                ref={orbHostRef}
                onPointerMove={(e) => onTilt(e as unknown as PointerEvent)}
                onPointerLeave={onLeave}
                role="img"
                aria-label={`${t('oasis.stage.progressOrb')} · ${status}`}
              />
              <div class="oasis-ov-meta">
                <div class="oasis-ov-focus">{overview.focusText || t('oasis.status.standingBy')}</div>
                <div class="oasis-ov-mode">
                  {cursive ? <i>{status}</i> : status}
                  {overview.retryCount > 0 ? ` · ${overview.retryCount} ${t('oasis.overview.retries')}` : ''}
                </div>
              </div>
              {overview.unreadCount > 0 && <span class="oasis-unread" title={t('oasis.overview.unread')}>{overview.unreadCount}</span>}
            </div>
            {overview.steps.length > 0 && (
              <div class="oasis-steps">
                {overview.steps.map((step, i) => (
                  <div key={`${i}-${step.title}`} class="oasis-step" data-st={step.status}>
                    <span class="oasis-step-dot" aria-hidden="true" />
                    <span class={cursive ? 'oasis-cur' : undefined}>{step.title}</span>
                  </div>
                ))}
              </div>
            )}
            {toolEntries.length > 0 && (
              <div class="oasis-pills">
                {toolEntries.map(([name, count]) => <span key={name} class="oasis-pill">{name} ×{count}</span>)}
              </div>
            )}
          </div>
        )}
      </div>

      {hasQuota && quota && (
        <div class="oasis-ov-sec">
          <button type="button" class="oasis-ov-tog" aria-expanded={!collapsed.quota} onClick={() => onToggleSection('quota')}>
            <span>{t('oasis.telemetry.quota5h')} / {t('oasis.telemetry.quota7d')}</span>
            <OvChevron />
          </button>
          {!collapsed.quota && (
            <div class="oasis-ov-body">
              {quota.primary5h && <QuotaBar label={t('oasis.telemetry.quota5h')} frac={quota.primary5h.remainingFraction} resetTime={quota.primary5h.resetTime} units={resolveCountdownUnits(t)} />}
              {quota.primary7d && (
                <QuotaBar
                  label={t('oasis.telemetry.quota7d')}
                  frac={quota.primary7d.remainingFraction}
                  resetTime={quota.primary7d.resetTime}
                  paceFrac={quota.primary7d.paceExpectedFraction}
                  units={resolveCountdownUnits(t)}
                  paceLabel={t('oasis.telemetry.paceMarker')}
                  isWeek
                />
              )}
            </div>
          )}
        </div>
      )}

      {agentCount > 0 && (
        <div class="oasis-ov-sec">
          <button type="button" class="oasis-ov-tog" aria-expanded={!collapsed.agents} onClick={() => onToggleSection('agents')}>
            <span>{t('oasis.power.externalAgents')} ({agentCount})</span>
            <OvChevron />
          </button>
          {!collapsed.agents && (
            <div class="oasis-ov-body">
              <div class="oasis-subs">{groups}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
