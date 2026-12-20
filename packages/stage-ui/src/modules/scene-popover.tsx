import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { clampPopoverPosition, type ClampedPopoverRect } from '../floating-layer.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { captureActiveFocus, restoreFocus } from './modal-a11y.js';
import { quotaForPopover } from './scene-popover-telemetry.js';
import { POPOVER_CSS, ScenePopoverView, type PopoverTabId } from './scene-popover-view.js';

export function createScenePopoverModule(
  registerCtrl: (ctrl: { toggle: (anchor?: HTMLElement | null) => void; isOpen: () => boolean } | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let unregFloating: (() => void) | null = null;
  let open = false;
  let refreshing = false;
  let generation = 0;
  let lastRefresh = -Infinity;
  let activeTab: PopoverTabId = 'usage';
  let prevFocus: HTMLElement | null = null;
  let ageTicker: ReturnType<typeof setInterval> | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let lastAnchor: HTMLElement | null = null;
  let pos: ClampedPopoverRect = { left: 900, bottom: 68, maxHeight: 560, placement: 'above' };

  const stopTicker = () => {
    if (ageTicker !== null) {
      clearInterval(ageTicker);
      ageTicker = null;
    }
  };

  const triggerQuotaRefresh = async (ctx: StageRuntimeContext, forceRefresh: boolean) => {
    if (!open || activeTab !== 'usage' || refreshing || !ctx.getState().config.telemetry.enabled) return;
    const ticket = generation;
    lastRefresh = Date.now();
    refreshing = true;
    paint(ctx);
    let failed = false;
    try {
      const quota = await ctx.refreshQuota(forceRefresh);
      failed = !quota || quota.source === 'unavailable';
    } catch { failed = true; }
    if (generation !== ticket || !lastCtx) return;
    refreshing = false;
    if (activeTab !== 'usage') return;
    if (failed && forceRefresh) lastCtx.toast(lastCtx.t('oasis.studio.unavailable'), 'warning');
    paint(lastCtx);
  };

  const syncTicker = () => {
    if (!open || !lastCtx || activeTab !== 'usage' || lastCtx.doc.hidden || !lastCtx.getState().config.telemetry.enabled) {
      stopTicker();
      return;
    }
    if (ageTicker !== null) return;
    const tick = () => {
      if (!open || !lastCtx || activeTab !== 'usage') { stopTicker(); return; }
      const state = lastCtx.getState();
      if (!state.config.telemetry.enabled) { stopTicker(); return; }
      const quota = quotaForPopover(state);
      const now = Date.now();
      const expired = [quota?.primary5h, quota?.primary7d].some((b) => b?.resetTime && Date.parse(b.resetTime) <= now);
      if ((!quota || expired || now - quota.fetchedAt >= 60_000) && now - lastRefresh >= 60_000 && !refreshing) {
        void triggerQuotaRefresh(lastCtx, false);
      } else paint(lastCtx);
    };
    ageTicker = setInterval(tick, 60_000);
    tick();
  };

  const closeDom = () => {
    stopTicker();
    if (!open) return;
    open = false;
    lastCtx?.doc.removeEventListener?.('visibilitychange', syncTicker);
    generation++;
    refreshing = false;
    lastAnchor = null;
    if (mountHandle) {
      render(null, mountHandle.container);
      mountHandle.dispose();
      mountHandle = null;
    }
    restoreFocus(prevFocus);
    prevFocus = null;
    if (lastCtx) lastCtx.syncPartial({});
  };

  const paint = (ctx: StageRuntimeContext) => {
    if (!open || !mountHandle) return;
    applyShadowScheme(mountHandle.host, ctx.isDark());
    render(
      <ScenePopoverView
        state={ctx.getState()}
        ctx={ctx}
        pos={pos}
        nowMs={Date.now()}
        refreshing={refreshing}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (activeTab === tab) return;
          activeTab = tab;
          paint(ctx);
          syncTicker();
        }}
        onRefreshQuota={() => triggerQuotaRefresh(ctx, true)}
        onClose={() => ctx.floating.close('scenePopover')}
      />,
      mountHandle.container,
    );
  };

  const toggle = (anchorEl?: HTMLElement | null) => {
    if (!lastCtx || !lastCtx.doc.body) return;
    if (open) {
      lastCtx.floating.close('scenePopover');
      return;
    }
    if (lastCtx.floating.hasOpenModal()) return;
    prevFocus = captureActiveFocus(lastCtx.doc);
    activeTab = 'usage';
    open = true;
    lastCtx.doc.addEventListener?.('visibilitychange', syncTicker);
    lastAnchor = anchorEl ?? null;
    pos = clampPopoverPosition({
      anchorRect: anchorEl ? anchorEl.getBoundingClientRect() : null,
      width: 338,
      estimatedHeight: 348,
      align: 'right',
      preferAbove: true,
      win: lastCtx.win,
    });
    mountHandle = lastCtx.anchors.mountShadowHost('scene-popover', lastCtx.doc.body, { css: POPOVER_CSS });
    lastCtx.floating.open('scenePopover');
    paint(lastCtx);
    lastCtx.syncPartial({});

    mountHandle.container.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    syncTicker();
  };

  return {
    id: 'scenePopover',
    shouldEnable: () => true,
    mount(ctx) {
      lastCtx = ctx;
      unregFloating = ctx.floating.register({
        id: 'scenePopover',
        getHost: () => mountHandle?.host ?? null,
        getAnchor: () => lastAnchor,
        onClose: closeDom,
      });
      registerCtrl({ toggle, isOpen: () => open });
    },
    update(ctx) { lastCtx = ctx; if (open) { paint(ctx); syncTicker(); } },
    dispose() {
      stopTicker();
      unregFloating?.();
      unregFloating = null;
      closeDom();
      registerCtrl(null);
      lastCtx = null;
    },
  };
}
