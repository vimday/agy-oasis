import { render } from 'preact';
import type { OverviewTaskState } from '@agy-oasis/protocol';
import { ProgressOrbEngine } from '@agy-oasis/sensory-engine';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { findHostOverviewProvider, resolveOverviewContentHost } from '../host-fiber.js';
import { applyShadowScheme, hexToRgb255 } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { resolveComposerLiveActivity } from './composer-dom-running.js';
import { wantsThoughtCursive } from './thought-cursive.js';
import { OVERVIEW_CSS, OverviewPanelView, PIN_BTN_CSS, PinOverviewButton } from './overview-panel-views.js';

const PIN_HOST_STYLE_ID = 'oasis-overview-pin-css';
const PIN_HOST_CSS = '[data-testid="overview-panel"][data-oasis-pinned="1"]{display:flex!important;visibility:visible!important;opacity:1!important;min-width:220px}';

export function createOverviewPanelModule(): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let pinMount: ShadowMountHandle | null = null;
  let orbEngine: ProgressOrbEngine | null = null;
  let orbCanvas: HTMLCanvasElement | null = null;
  let orbWrapEl: HTMLDivElement | null = null;
  let mountedPanel: HTMLElement | null = null;
  let pinStyleEl: HTMLStyleElement | null = null;
  let quotaTicker: ReturnType<typeof setInterval> | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let appliedPinOnMount = false;
  let lastDomRunning = false;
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
    if (quotaTicker !== null) { clearInterval(quotaTicker); quotaTicker = null; }
    mountedPanel?.removeAttribute('data-oasis-pinned');
    mountedPanel = null;
    appliedPinOnMount = false;
    lastDomRunning = false;
    if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); mountHandle = null; }
    if (pinMount) { render(null, pinMount.container); pinMount.dispose(); pinMount = null; }
  };

  const ensurePinHostCss = (doc: Document) => {
    if (pinStyleEl?.isConnected) return;
    const head = doc.head ?? doc.documentElement;
    if (!head || typeof doc.createElement !== 'function') return;
    pinStyleEl = (doc.getElementById?.(PIN_HOST_STYLE_ID) as HTMLStyleElement | null) ?? doc.createElement('style');
    pinStyleEl.id = PIN_HOST_STYLE_ID;
    pinStyleEl.textContent = PIN_HOST_CSS;
    if (!pinStyleEl.isConnected) head.appendChild(pinStyleEl);
  };

  const paint = (ctx: StageRuntimeContext) => {
    lastCtx = ctx;
    const s = ctx.getState();
    const panel = ctx.anchors.findOverviewPanel();
    if (panel !== mountedPanel) unmountHandles();
    if (!panel) return;
    mountedPanel = panel;
    const pinned = Boolean(s.config.composer.pinOverviewPanel);
    if (pinned) {
      ensurePinHostCss(ctx.doc);
      if (!appliedPinOnMount) {
        appliedPinOnMount = true;
        findHostOverviewProvider(ctx.doc)?.setOverlayOpen?.(false);
      }
    } else {
      appliedPinOnMount = false;
    }
    const pin = pinned ? '1' : '0';
    if (panel.getAttribute('data-oasis-pinned') !== pin) panel.setAttribute('data-oasis-pinned', pin);
    const needTicker = !collapsed.quota && s.config.composer.showOverviewQuota !== false && Boolean((s.quota ?? s.telemetry?.quota)?.primary5h || (s.quota ?? s.telemetry?.quota)?.primary7d);
    if (needTicker && quotaTicker === null) {
      quotaTicker = setInterval(() => {
        if (!mountedPanel?.isConnected) { if (quotaTicker !== null) { clearInterval(quotaTicker); quotaTicker = null; } return; }
        if (lastCtx && !lastCtx.doc.hidden) paint(lastCtx);
      }, 60_000);
    } else if (!needTicker && quotaTicker !== null) {
      clearInterval(quotaTicker); quotaTicker = null;
    }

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

    const baseOverview: OverviewTaskState = s.overview ?? {
      conversationId: s.activeConversation?.conversationId ?? '',
      orbMode: s.activeConversation?.orbMode ?? 'idle',
      focusText: s.activeConversation?.title || '',
      steps: [],
      toolCounts: {},
      subagents: [],
      retryCount: 0,
      unreadCount: s.activeConversation?.unreadCount ?? 0,
    };
    const activeCid = baseOverview.conversationId || s.activeConversation?.conversationId || '';
    const isWaiting = Boolean(s.activeConversation?.isWaitingUser || (activeCid && s.sidebarStates?.[activeCid]?.state === 'waiting'));
    const domLive = baseOverview.orbMode === 'idle' && !isWaiting
      ? resolveComposerLiveActivity(ctx, s, ctx.anchors.findOuterComposerCard?.() ?? null)
      : null;
    lastDomRunning = Boolean(domLive?.domRunning);
    const overview: OverviewTaskState = domLive?.domRunning ? { ...baseOverview, orbMode: 'working' } : baseOverview;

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
      if (panel === mountedPanel && mountHandle?.host.isConnected && (!pinMount || pinMount.host.isConnected)) {
        const s = ctx.getState();
        const baseMode = s.overview?.orbMode ?? s.activeConversation?.orbMode ?? 'idle';
        if (baseMode === 'idle') {
          const cid = s.overview?.conversationId || s.activeConversation?.conversationId || '';
          const waiting = Boolean(s.activeConversation?.isWaitingUser || (cid && s.sidebarStates?.[cid]?.state === 'waiting'));
          const nowDom = !waiting && resolveComposerLiveActivity(ctx, s, ctx.anchors.findOuterComposerCard?.() ?? null).domRunning;
          if (nowDom !== lastDomRunning) paint(ctx);
        }
        return;
      }
      paint(ctx);
    },
    dispose() {
      unmountHandles();
      pinStyleEl?.remove(); pinStyleEl = null;
      orbEngine = orbCanvas = orbWrapEl = lastCtx = null;
    },
  };
}
