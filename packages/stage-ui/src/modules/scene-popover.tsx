import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { clampPopoverPosition, type ClampedPopoverRect } from '../floating-layer.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { captureActiveFocus, restoreFocus } from './modal-a11y.js';
import { POPOVER_CSS, ScenePopoverView, type PopoverTabId } from './scene-popover-view.js';

export function createScenePopoverModule(
  registerCtrl: (ctrl: { toggle: (anchor?: HTMLElement | null) => void; isOpen: () => boolean } | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let unregFloating: (() => void) | null = null;
  let open = false;
  let refreshing = false;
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

  const triggerQuotaRefresh = (ctx: StageRuntimeContext, forceRefresh: boolean) => {
    if (refreshing || !ctx.getState().config.telemetry.enabled) return;
    refreshing = true;
    if (open) paint(ctx);
    void ctx.refreshQuota(forceRefresh).catch(() => null).then((quota) => {
      refreshing = false;
      if (!open || !lastCtx) return;
      if ((!quota || quota.source === 'unavailable') && forceRefresh) lastCtx.toast(lastCtx.t('oasis.studio.unavailable'), 'warning');
      paint(lastCtx);
    });
  };

  const closeDom = () => {
    stopTicker();
    if (!open) return;
    open = false;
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
        onSelectTab={(tab) => { activeTab = tab; paint(ctx); }}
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
    lastAnchor = anchorEl ?? null;
    pos = clampPopoverPosition({
      anchorRect: anchorEl ? anchorEl.getBoundingClientRect() : null,
      width: 320,
      estimatedHeight: 310,
      align: 'right',
      preferAbove: true,
      win: lastCtx.win,
    });
    mountHandle = lastCtx.anchors.mountShadowHost('scene-popover', lastCtx.doc.body, { css: POPOVER_CSS });
    lastCtx.floating.open('scenePopover');
    paint(lastCtx);
    lastCtx.syncPartial({});

    mountHandle.container.querySelector<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
    const { telemetry, quota: direct, config } = lastCtx.getState();
    if (!config.telemetry.enabled) return;
    const quota = direct ?? telemetry?.quota;
    if (!quota || Date.now() - quota.fetchedAt >= 60_000) triggerQuotaRefresh(lastCtx, false);
    ageTicker = setInterval(() => {
      if (!open || !lastCtx) { stopTicker(); return; }
      paint(lastCtx);
    }, 60_000);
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
