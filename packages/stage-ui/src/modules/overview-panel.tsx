import { render } from 'preact';
import { formatCompactTokens, type OverviewTaskState, type QuotaSnapshot } from '@agy-oasis/protocol';
import { ProgressOrbEngine } from '@agy-oasis/sensory-engine';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { findHostOverviewProvider, resolveOverviewContentHost } from '../host-fiber.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme, hexToRgb255 } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext, StageState } from '../types.js';
import { formatQuotaCountdown, resolveCountdownUnits, type QuotaCountdownUnits } from './footer-hud-views.js';

const OVERVIEW_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:block;width:100%;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
.oasis-ov{display:flex;flex-direction:column;color:var(--foreground,var(--oasis-fg));font-size:12px}
.oasis-ov-sec{border-bottom:1px solid var(--border,var(--oasis-border-soft));padding:10px 12px}
.oasis-ov-sec:last-child{border-bottom:0}
.oasis-ov-tog{width:100%;display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:24px;padding:0;border:0;background:transparent;color:var(--muted-foreground,var(--oasis-muted));font:inherit;font-size:11px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;cursor:pointer}
.oasis-ov-tog:hover{color:var(--foreground,var(--oasis-fg))}
.oasis-ov-body{margin-top:8px;display:flex;flex-direction:column;gap:8px}
.oasis-ov-head{display:flex;align-items:center;gap:10px}
.oasis-orb-wrap{width:40px;height:40px;flex-shrink:0;display:flex;align-items:center;justify-content:center;cursor:default}
.oasis-ov-meta{min-width:0;flex:1}
.oasis-ov-focus{font-weight:600;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oasis-ov-mode{font-size:10.5px;color:var(--muted-foreground,var(--oasis-muted));text-transform:capitalize}
.oasis-unread{padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;background:var(--oasis-unread-bg);color:var(--oasis-accent-fg,#fff)}
.oasis-steps{display:flex;flex-direction:column;gap:4px}
.oasis-step{display:flex;align-items:center;gap:6px;font-size:11.5px;opacity:.9}
.oasis-step[data-st="done"]{opacity:.58;text-decoration:line-through}
.oasis-step[data-st="in_progress"]{color:var(--primary,var(--oasis-accent));font-weight:600;opacity:1}
.oasis-step[data-st="failed"]{color:var(--oasis-err-fg)}
.oasis-pills{display:flex;flex-wrap:wrap;gap:4px}
.oasis-pill{padding:1.5px 6px;border-radius:5px;font-size:10.5px;background:var(--secondary,var(--oasis-ctrl-bg));color:var(--foreground,var(--oasis-fg))}
.oasis-qrow{display:flex;flex-direction:column;gap:4px;font-variant-numeric:tabular-nums}
.oasis-qmeta{display:flex;justify-content:space-between;font-size:11px}
.oasis-qtrack{position:relative;height:5px;border-radius:999px;background:var(--secondary,var(--oasis-ctrl-bg));overflow:visible}
.oasis-qfill{height:100%;border-radius:999px;background:var(--primary,var(--oasis-accent))}
.oasis-qfill[data-low="1"]{background:var(--oasis-warn-fg)}
.oasis-qpace{position:absolute;top:-2px;bottom:-2px;width:2px;border-radius:1px;background:var(--oasis-warn-fg)}
.oasis-subs{display:flex;flex-direction:column;gap:4px}
.oasis-sub{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 7px;border-radius:7px;background:var(--secondary,var(--oasis-ctrl-bg));font-size:11px}
.oasis-dot{width:6px;height:6px;border-radius:50%;display:inline-block;margin-right:5px}
.oasis-dot[data-st="running"]{background:var(--success,#10b981)}
.oasis-dot[data-st="waiting"]{background:var(--oasis-warn-fg)}
.oasis-dot[data-st="done"],.oasis-dot[data-st="completed"]{background:var(--oasis-muted,#6b7280)}
.oasis-dot[data-st="error"],.oasis-dot[data-st="failed"]{background:var(--oasis-err-fg)}
`;

const PIN_BTN_CSS = `
${SHADOW_POLARITY_CSS}
:host{display:inline-flex;align-items:center;margin-right:4px}
.oasis-pin{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:6px;border:0;background:transparent;color:var(--muted-foreground,var(--oasis-muted));cursor:pointer;transition:background .14s,color .14s}
.oasis-pin:hover{background:var(--oasis-ctrl-bg);color:var(--oasis-fg)}
.oasis-pin[data-pinned="1"]{background:color-mix(in srgb,var(--oasis-accent) 18%,transparent);color:var(--oasis-accent)}
`;

function statusMark(status: OverviewTaskState['steps'][number]['status']): string {
  if (status === 'done') return '✓';
  if (status === 'in_progress') return '◉';
  if (status === 'failed') return '✕';
  if (status === 'skipped') return '–';
  return '○';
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

function QuotaBar({ label, frac, resetTime, paceFrac, units, paceLabel }: { label: string; frac: number; resetTime?: string | null; paceFrac?: number | null; units?: QuotaCountdownUnits; paceLabel?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
  const cd = formatQuotaCountdown(resetTime, units);
  return (
    <div class="oasis-qrow">
      <div class="oasis-qmeta">
        <span>{label}</span>
        <span>{pct}%{cd ? ` · ${cd}` : ''}</span>
      </div>
      <div class="oasis-qtrack">
        <div class="oasis-qfill" data-low={pct <= 20 ? '1' : '0'} style={{ width: `${pct}%` }} />
        {typeof paceFrac === 'number' && Number.isFinite(paceFrac) && (
          <span class="oasis-qpace" style={{ left: `${Math.max(2, Math.min(98, paceFrac * 100)).toFixed(1)}%` }} title={`${paceLabel ?? 'Pace'} ${Math.round(paceFrac * 100)}%`} />
        )}
      </div>
    </div>
  );
}

function OverviewPanelView({
  overview,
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
  overview: OverviewTaskState;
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
  const toolEntries = Object.entries(overview.toolCounts).slice(0, 8);
  const status = localizeStatus(overview.orbMode, t);
  const hasQuota = showQuota && Boolean(quota?.primary5h || quota?.primary7d);
  const seen = new Set(overview.subagents.map((agent) => agent.id));
  const extraWorkers = workers.filter((worker) => !seen.has(worker.id));
  const agentCount = overview.subagents.length + extraWorkers.length;

  return (
    <section class="oasis-ov" aria-label={t('oasis.overview.title')}>
      <div class="oasis-ov-sec">
        <button type="button" class="oasis-ov-tog" aria-expanded={!collapsed.mission} onClick={() => onToggleSection('mission')}>
          <span>{t('oasis.overview.title')}</span>
          <span>{collapsed.mission ? '▸' : '▾'}</span>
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
                  {status}
                  {overview.retryCount > 0 ? ` · ${overview.retryCount} ${t('oasis.overview.retries')}` : ''}
                </div>
              </div>
              {overview.unreadCount > 0 && <span class="oasis-unread" title={t('oasis.overview.unread')}>{overview.unreadCount}</span>}
            </div>
            {overview.steps.length > 0 && (
              <div class="oasis-steps">
                {overview.steps.map((step, i) => (
                  <div key={`${i}-${step.title}`} class="oasis-step" data-st={step.status}>
                    <span>{statusMark(step.status)}</span>
                    <span>{step.title}</span>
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
            <span>{collapsed.quota ? '▸' : '▾'}</span>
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
                  units={resolveCountdownUnits(t)} paceLabel={t('oasis.telemetry.paceMarker')}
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
            <span>{collapsed.agents ? '▸' : '▾'}</span>
          </button>
          {!collapsed.agents && (
            <div class="oasis-ov-body">
              <div class="oasis-subs">
                {overview.subagents.map((sa) => (
                  <div key={sa.id} class="oasis-sub">
                    <span><span class="oasis-dot" data-st={sa.status} /><strong>{sa.name}</strong>{sa.model ? ` · ${sa.model}` : ''}</span>
                    <span>{sa.tokens > 0 ? formatCompactTokens(sa.tokens) : localizeStatus(sa.status, t)}</span>
                  </div>
                ))}
                {extraWorkers.map((w) => (
                  <div key={w.id} class="oasis-sub">
                    <span><span class="oasis-dot" data-st={w.status} /><strong>{w.label || w.backend}</strong></span>
                    <span>{localizeStatus(w.status, t)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function createOverviewPanelModule(): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let pinMount: ShadowMountHandle | null = null;
  let orbEngine: ProgressOrbEngine | null = null;
  let orbCanvas: HTMLCanvasElement | null = null;
  let orbWrapEl: HTMLDivElement | null = null;
  const collapsed = { mission: false, quota: true, agents: false };

  const attachOrbCanvas = (wrap: HTMLDivElement | null, ctx: StageRuntimeContext) => {
    orbWrapEl = wrap;
    if (!wrap) return;
    if (!orbCanvas) {
      orbCanvas = ctx.doc.createElement('canvas');
      orbEngine = new ProgressOrbEngine(ctx.clock, 'overview-progress-orb');
    }
    if (orbCanvas.parentElement !== wrap) {
      wrap.replaceChildren(orbCanvas);
      orbEngine?.attach(orbCanvas, 38, ctx.isDark());
    }
  };

  const unmountHandles = () => {
    orbEngine?.detach();
    if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); mountHandle = null; }
    if (pinMount) { render(null, pinMount.container); pinMount.dispose(); pinMount = null; }
  };

  const paint = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    const panel = ctx.anchors.findOverviewPanel();
    if (!panel) { unmountHandles(); return; }

    const { contentHost, customizeTrigger } = resolveOverviewContentHost(panel, ctx.win);
    const isDark = ctx.isDark();

    if (customizeTrigger?.parentElement) {
      if (!pinMount || !pinMount.host.isConnected || pinMount.host.parentElement !== customizeTrigger.parentElement) {
        if (pinMount) { render(null, pinMount.container); pinMount.dispose(); }
        pinMount = ctx.anchors.mountShadowHost('overview-pin-btn', customizeTrigger.parentElement, {
          css: PIN_BTN_CSS,
          insertBefore: customizeTrigger,
        });
      }
      applyShadowScheme(pinMount.host, isDark);
      const pinned = Boolean(s.config.composer.pinOverviewPanel);
      panel.setAttribute('data-oasis-pinned', pinned ? '1' : '0');
      render(
        <button
          type="button"
          class="oasis-pin"
          data-pinned={pinned ? '1' : '0'} aria-pressed={pinned}
          title={pinned ? ctx.t('oasis.overview.unpin') : ctx.t('oasis.overview.pinOpen')}
          aria-label={pinned ? ctx.t('oasis.overview.unpin') : ctx.t('oasis.overview.pinOpen')}
          onClick={(e) => {
            e.stopPropagation();
            const nextPin = !pinned;
            ctx.patchConfig({ composer: { pinOverviewPanel: nextPin } });
            if (nextPin) findHostOverviewProvider(ctx.doc)?.setOverlayOpen?.(false);
            ctx.toast(nextPin ? ctx.t('oasis.overview.pinOpen') : ctx.t('oasis.overview.unpin'), 'info', 2000);
          }}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5.5 2.5h5l-.8 4.2 2.3 2v1.3H8.7V14L8 14.5 7.3 14v-4H4V8.7l2.3-2z" />
          </svg>
        </button>,
        pinMount.container,
      );
    }

    const insertTarget =
      contentHost === panel && customizeTrigger?.parentElement
        ? customizeTrigger.parentElement.nextSibling
        : contentHost.firstChild;
    if (!mountHandle || !mountHandle.host.isConnected || mountHandle.host.parentElement !== contentHost) {
      if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); }
      mountHandle = ctx.anchors.mountShadowHost('overview-panel', contentHost, {
        css: OVERVIEW_CSS,
        insertBefore: insertTarget,
      });
    }
    applyShadowScheme(mountHandle.host, isDark);

    const overview: OverviewTaskState = s.overview ?? {
      conversationId: s.activeConversation?.conversationId ?? '',
      orbMode: s.activeConversation?.orbMode ?? 'idle',
      focusText: s.activeConversation?.title || '',
      steps: [],
      toolCounts: {},
      subagents: [],
      retryCount: 0,
      unreadCount: s.activeConversation?.unreadCount ?? 0,
    };

    const orbCore = s.compiledTheme?.tokens?.beamOrb.orbCore ?? s.compiledTheme?.tokens?.accent.primary;
    render(
      <OverviewPanelView
        overview={overview}
        quota={s.quota ?? s.telemetry?.quota ?? null}
        showQuota={s.config.composer.showOverviewQuota !== false}
        workers={s.externalWorkers ?? []}
        collapsed={collapsed}
        onToggleSection={(id) => { collapsed[id] = !collapsed[id]; paint(ctx); }}
        t={ctx.t}
        orbHostRef={(el) => attachOrbCanvas(el, ctx)}
        onTilt={(e) => {
          if (!orbWrapEl) return;
          const r = orbWrapEl.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          orbEngine?.setHoverTilt(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
        }}
        onLeave={() => orbEngine?.clearHoverTilt()}
      />,
      mountHandle.container,
    );
    if (collapsed.mission) orbEngine?.detach();
    else orbEngine?.setMode(overview.orbMode, { isDark, accentRgb: orbCore ? hexToRgb255(orbCore) : undefined });
  };

  return {
    id: 'overviewPanel',
    shouldEnable: (s) => s.config.telemetry.enabled && s.config.telemetry.overviewEnhancement,
    mount(ctx) { collapsed.quota = ctx.getState().config.telemetry.hudShowQuota; paint(ctx); },
    update: paint,
    onRemountCheck: paint,
    dispose() {
      unmountHandles();
      orbEngine = orbCanvas = orbWrapEl = null;
    },
  };
}
