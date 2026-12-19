import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { clampPopoverPosition, type ClampedPopoverRect } from '../floating-layer.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { POPOVER_CSS, ScenePopoverView } from './scene-popover-view.js';

export function createScenePopoverModule(
  registerCtrl: (ctrl: { toggle: (anchor?: HTMLElement | null) => void; isOpen: () => boolean } | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let unregFloating: (() => void) | null = null;
  let open = false;
  let refreshing = false;
  let nowMs = Date.now();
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

  const triggerQuotaRefresh = (ctx: StageRuntimeContext, forceRefresh: boolean) => {
    if (refreshing) return;
    refreshing = true;
    if (open) paint(ctx);
    void ctx.refreshQuota(forceRefresh).finally(() => {
      refreshing = false;
      nowMs = Date.now();
      if (open && lastCtx) paint(lastCtx);
    });
  };

  const closeDom = () => {
    stopTicker();
    refreshing = false;
    if (!open) return;
    open = false;
    lastAnchor = null;
    if (mountHandle) {
      render(null, mountHandle.container);
      mountHandle.dispose();
      mountHandle = null;
    }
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
        nowMs={nowMs}
        refreshing={refreshing}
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
    open = true;
    nowMs = Date.now();
    lastAnchor = anchorEl ?? null;
    pos = clampPopoverPosition({
      anchorRect: anchorEl ? anchorEl.getBoundingClientRect() : null,
      width: 336,
      estimatedHeight: 540,
      align: 'right',
      preferAbove: true,
      win: lastCtx.win,
    });
    mountHandle = lastCtx.anchors.mountShadowHost('scene-popover', lastCtx.doc.body, { css: POPOVER_CSS });
    lastCtx.floating.open('scenePopover');
    paint(lastCtx);
    lastCtx.syncPartial({});

    // Strict open-only 1s ticker for live "Updated X ago" & reset countdown (0 idle timers!)
    stopTicker();
    ageTicker = setInterval(() => {
      if (!open || !lastCtx) { stopTicker(); return; }
      nowMs = Date.now();
      paint(lastCtx);
    }, 1000);

    const quota = lastCtx.getState().quota ?? lastCtx.getState().telemetry?.quota;
    if (!quota || Date.now() - quota.fetchedAt >= 60_000) {
      triggerQuotaRefresh(lastCtx, false);
    }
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
    update(ctx) { lastCtx = ctx; if (open) paint(ctx); },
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
