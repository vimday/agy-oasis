import { render } from 'preact';
import type { OverviewTaskState } from '@agy-oasis/protocol';
import { ProgressOrbEngine } from '@agy-oasis/sensory-engine';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { findHostOverviewProvider, resolveOverviewContentHost } from '../host-fiber.js';
import { applyShadowScheme, hexToRgb255 } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { wantsThoughtCursive } from './thought-cursive.js';
import { OVERVIEW_CSS, OverviewPanelView, PIN_BTN_CSS, PinOverviewButton } from './overview-panel-views.js';

export function createOverviewPanelModule(): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let pinMount: ShadowMountHandle | null = null;
  let orbEngine: ProgressOrbEngine | null = null;
  let orbCanvas: HTMLCanvasElement | null = null;
  let orbWrapEl: HTMLDivElement | null = null;
  let mountedPanel: HTMLElement | null = null;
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
    mountedPanel?.removeAttribute('data-oasis-pinned');
    mountedPanel = null;
    if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); mountHandle = null; }
    if (pinMount) { render(null, pinMount.container); pinMount.dispose(); pinMount = null; }
  };

  const paint = (ctx: StageRuntimeContext) => {
    const s = ctx.getState();
    const panel = ctx.anchors.findOverviewPanel();
    if (panel !== mountedPanel) unmountHandles();
    if (!panel) return;
    mountedPanel = panel;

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
      const pin = pinned ? '1' : '0';
      if (panel.getAttribute('data-oasis-pinned') !== pin) panel.setAttribute('data-oasis-pinned', pin);
      render(
        <PinOverviewButton
          pinned={pinned}
          label={pinned ? ctx.t('oasis.overview.unpin') : ctx.t('oasis.overview.pinOpen')}
          onToggle={(e) => {
            e.stopPropagation();
            const nextPin = !pinned;
            ctx.patchConfig({ composer: { pinOverviewPanel: nextPin } });
            if (nextPin) findHostOverviewProvider(ctx.doc)?.setOverlayOpen?.(false);
            ctx.toast(nextPin ? ctx.t('oasis.overview.pinOpen') : ctx.t('oasis.overview.unpin'), 'info', 2000);
          }}
        />,
        pinMount.container,
      );
    } else if (pinMount) {
      render(null, pinMount.container);
      pinMount.dispose();
      pinMount = null;
      panel.removeAttribute('data-oasis-pinned');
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
        overview={overview} cursive={wantsThoughtCursive(s)}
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
    onRemountCheck(ctx) {
      const panel = ctx.anchors.findOverviewPanel();
      if (!panel) { if (mountHandle || pinMount) unmountHandles(); return; }
      if (panel === mountedPanel && mountHandle?.host.isConnected && (!pinMount || pinMount.host.isConnected)) return;
      paint(ctx);
    },
    dispose() {
      unmountHandles();
      orbEngine = orbCanvas = orbWrapEl = null;
    },
  };
}
