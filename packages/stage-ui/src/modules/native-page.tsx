import {
  OasisApp,
  STUDIO_CSS,
  normalizeStudioSection,
  type StudioHostActions,
  type StudioSectionId,
  type StudioSnapshot,
  type StudioTransport,
} from '@agy-oasis/studio-ui';
import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { findHostRouter, navigateToConversation } from '../host-fiber.js';
import { SHADOW_POLARITY_CSS, applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { captureActiveFocus, restoreFocus } from './modal-a11y.js';
import { buildFallbackSnapshot, canDismissNativePage, resolveNativeSnapshot } from './native-page-state.js';
import { createStageRpcTransport } from './stage-rpc-transport.js';

/** Unified Full Oasis (`/oasis`) stylesheet sharing `${STUDIO_CSS}` 1:1 with the Right Sidecar. */
export const NATIVE_PAGE_CSS = `
:host{all:initial;position:fixed;top:var(--oasis-page-top,0px);right:var(--oasis-page-right,0px);bottom:0;left:var(--oasis-page-left,240px);z-index:2147482600;display:flex;width:auto;height:auto;container-type:inline-size;font:12.5px/1.45 var(--oasis-font,ui-sans-serif,system-ui,-apple-system,sans-serif);-webkit-font-smoothing:antialiased;color:var(--oasis-fg);background:var(--oasis-s0,var(--background,var(--oasis-opaque-surface)))}
${SHADOW_POLARITY_CSS}
${STUDIO_CSS}
.oasis-shadow-root:focus{outline:none}
.oasis-shadow-root{flex:1 1 auto;width:100%;height:100%;min-width:0;display:flex}
.oasis-shadow-root>*{flex:1 1 auto;width:100%;height:100%;min-width:0}
.oasis-shadow-root .oasis-shell[data-layout="full"]{min-height:0;height:100%;width:100%}
`;

export interface NativePageController {
  open: (section?: string) => void;
  close: (syncUrl?: boolean) => void;
  isOpen: () => boolean;
}

export const normalizeFullOasisSection = normalizeStudioSection;

export function computeNativePageInsets(
  doc: Document, win: Window, sidebarEl: HTMLElement | null,
): { left: number; right: number } {
  const vw = win.innerWidth || 1280;
  let left = 0;
  if (sidebarEl) {
    const sr = sidebarEl.getBoundingClientRect();
    if (sr.width > 40 && sr.right < vw * 0.5) left = Math.max(0, Math.round(sr.right));
  }
  let right = 0;
  const sash = doc.querySelector('[data-testid="side-panel-sash"]') as HTMLElement | null;
  if (sash) {
    const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(sash) : null;
    const visible = !cs || (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0');
    const r = sash.getBoundingClientRect();
    if (visible && r.width > 0 && r.height > 0 && r.left > left + 220 && r.left < vw - 24) {
      right = Math.max(0, Math.round(vw - r.left));
    }
  }
  return { left, right };
}

export function computeNativePageTopPx(doc: Document, win: Window, fallbackTop = 0): number {
  const isVis = (el: HTMLElement | null): boolean => {
    if (!el) return false;
    const cs = typeof win.getComputedStyle === 'function' ? win.getComputedStyle(el) : null;
    return !cs || (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0');
  };
  const nav = doc.querySelector('[data-testid="sidebar-navigation-items"]') as HTMLElement | null;
  if (nav && isVis(nav)) {
    const nr = nav.getBoundingClientRect();
    if (nr.top >= 20 && nr.top <= 96) return Math.max(32, Math.min(64, Math.round(nr.top)));
  }
  const titlebar = doc.querySelector('[data-testid="pane-titlebar-toolbar"]') as HTMLElement | null;
  const toggleBtn = doc.querySelector('[data-testid="toggle-overview-panel"]') as HTMLElement | null;
  const bar = (titlebar ?? toggleBtn?.closest('header, [data-testid*="titlebar"]') ?? toggleBtn?.parentElement ?? doc.querySelector('header')) as HTMLElement | null;
  if (bar && isVis(bar)) {
    const r = bar.getBoundingClientRect();
    if (r.height > 0 && r.top <= 24 && r.bottom >= 20) return Math.max(40, Math.min(64, Math.round(r.bottom)));
  }
  return fallbackTop >= 32 ? Math.max(40, Math.min(64, Math.round(fallbackTop))) : 0;
}

export function createNativePageModule(
  registerCtrl: (ctrl: NativePageController | null) => void,
): StageHostModule {
  let mountHandle: ShadowMountHandle | null = null;
  let transport: StudioTransport | null = null;
  let open = false;
  let connected = false;
  let navigationKey = 0;
  let prevFocus: HTMLElement | null = null;
  let section: StudioSectionId = 'live';
  let liveSnapshot: StudioSnapshot | null = null;
  let fallbackSnapshot: StudioSnapshot | null = null;
  let memoBaseSnapshot: StudioSnapshot | null = null;
  let memoEffectiveSnapshot: StudioSnapshot | null = null;
  let lastUpdateSig = '';
  let lastFreshJson = '';
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let refreshing = false;
  let refreshQueued = false;
  let retryDelay = 1000;
  let lastCtx: StageRuntimeContext | null = null;
  let keyListener: ((e: KeyboardEvent) => void) | null = null;
  let resizeListener: (() => void) | null = null;
  let layoutRO: ResizeObserver | null = null;
  let lastKnownTopPx = 0;
  let routeRegistered = false;

  const tryRegisterRouterRoute = (ctx: StageRuntimeContext) => {
    if (routeRegistered) return;
    const router = findHostRouter(ctx.doc);
    const parent = router?.routesById?.['/manager-layout/manager-landing-layout'];
    const RouteCtor = parent?.children?.[0]?.constructor;
    const ReactGlobal = (globalThis as { React?: { createElement?: (...a: unknown[]) => unknown; useEffect?: (fn: () => void | (() => void), deps: unknown[]) => void } }).React;
    if (!router || !parent || !RouteCtor || !ReactGlobal?.createElement) return;
    try {
      const OasisRouteBridge = () => {
        ReactGlobal.useEffect?.(() => { if (!open) openPage('live', false); return () => { if (open) closePage(false); }; }, []);
        return ReactGlobal.createElement!('div', { 'data-oasis-route-placeholder': '1', style: { width: '100%', height: '100%' } });
      };
      const existing = router.routesById?.['/manager-layout/manager-landing-layout/oasis'];
      if (existing?.update) existing.update({ component: OasisRouteBridge });
      else if (typeof parent.addChildren === 'function') {
        parent.addChildren([...(parent.children ?? []), new RouteCtor({ getParentRoute: () => parent, path: '/oasis', component: OasisRouteBridge })]);
        router.routeTree = null;
        router.update?.({ routeTree: router.options?.routeTree });
      }
      routeRegistered = true;
    } catch {}
  };

  const syncHostInsets = (ctx: StageRuntimeContext) => {
    if (!mountHandle) return;
    const { left, right } = computeNativePageInsets(ctx.doc, ctx.win, ctx.anchors.findSidebar());
    const top = computeNativePageTopPx(ctx.doc, ctx.win, lastKnownTopPx);
    if (top > 0) lastKnownTopPx = top;
    mountHandle.host.style.setProperty('--oasis-page-top', `${top}px`);
    mountHandle.host.style.setProperty('--oasis-page-left', `${left}px`);
    mountHandle.host.style.setProperty('--oasis-page-right', `${right}px`);
  };

  const bindLayoutObserver = (ctx: StageRuntimeContext) => {
    layoutRO?.disconnect();
    layoutRO = null;
    if (typeof ResizeObserver !== 'function') return;
    layoutRO = new ResizeObserver(() => { if (open && lastCtx) syncHostInsets(lastCtx); });
    if (ctx.doc.body) layoutRO.observe(ctx.doc.body);
    const sb = ctx.anchors.findSidebar();
    if (sb) layoutRO.observe(sb);
    const sash = ctx.doc.querySelector('[data-testid="side-panel-sash"]');
    if (sash) layoutRO.observe(sash);
  };

  const hostActions: StudioHostActions = {
    openConversation: (id) => { closePage(false); if (lastCtx) navigateToConversation(id, lastCtx.doc, lastCtx.win); },
    exportConversationMd: (id) => { void lastCtx?.exportConversationMarkdown(id); },
    openCommandPalette: () => { lastCtx?.toggleCommandPalette(); },
    previewMelodyTrack: (track) => { lastCtx?.previewMelodyTrack(track); },
    openSidecarPane: () => { void lastCtx?.openSidecarPane(); },
    closeFullOasis: () => { closePage(true); },
  };

  const computeUpdateSig = (ctx: StageRuntimeContext): string => {
    const st = ctx.getState();
    let cfgJson = '';
    try { cfgJson = JSON.stringify(st.config); } catch {}
    const live = `${st.telemetry?.tsMs ?? 0}|${st.activeConversation?.conversationId ?? ''}|${st.activeConversation?.turnCount ?? 0}` +
      `|${st.overview?.conversationId ?? ''}|${st.overview?.orbMode ?? ''}|${st.focus?.activeMinutes ?? 0}|${st.externalWorkers?.length ?? 0}`;
    return `${cfgJson}|${st.quota?.fetchedAt ?? 0}|${live}|${Boolean(st.isScreenMirrored)}`;
  };

  const getEffectiveSnapshot = (ctx: StageRuntimeContext, isDark: boolean): StudioSnapshot => {
    const base = liveSnapshot ?? fallbackSnapshot ?? (fallbackSnapshot = buildFallbackSnapshot(ctx));
    const previous = memoBaseSnapshot === base ? memoEffectiveSnapshot : null;
    memoBaseSnapshot = base;
    memoEffectiveSnapshot = resolveNativeSnapshot(ctx, base, isDark, previous);
    return memoEffectiveSnapshot;
  };

  const paint = (ctx: StageRuntimeContext) => {
    if (!open || !mountHandle || !transport) return;
    const isDark = ctx.isDark();
    applyShadowScheme(mountHandle.host, isDark);
    mountHandle.container.setAttribute('data-oasis-scheme', isDark ? 'dark' : 'light');
    const st = ctx.getState();
    if (st.config.theme.applyToHost && st.compiledTheme?.tokens?.surfaces?.s1) {
      mountHandle.host.style.setProperty('--oasis-s0', st.compiledTheme.tokens.surfaces.s1);
    } else {
      mountHandle.host.style.removeProperty('--oasis-s0');
    }
    syncHostInsets(ctx);
    const effectiveSnapshot = getEffectiveSnapshot(ctx, isDark);
    render(
      <OasisApp
        layoutMode="full" initialSection={section} navigationKey={navigationKey} connected={connected}
        transport={transport} externalSnapshot={effectiveSnapshot} hostActions={hostActions}
      />,
      mountHandle.container,
    );
  };

  // Coalesce telemetry bursts without resetting a pending timer or starving slow RPCs.
  const scheduleRefresh = (delay = 250) => {
    if (!open) return;
    if (refreshing) { refreshQueued = true; return; }
    if (refreshTimer !== null) return;
    refreshTimer = setTimeout(() => { refreshTimer = null; void refreshSnapshot(); }, delay);
  };

  const refreshSnapshot = async () => {
    const current = transport;
    if (!open || !current) return;
    if (refreshing) { refreshQueued = true; return; }
    refreshing = true;
    let repaint = false;
    try {
      const fresh = await current.getSnapshot();
      if (current !== transport) return;
      if (!fresh?.theme || !Array.isArray(fresh.sessions)) throw new Error('Invalid studio snapshot');
      const freshJson = JSON.stringify(fresh);
      repaint = !connected || freshJson !== lastFreshJson;
      connected = true;
      retryDelay = 1000;
      if (repaint) { lastFreshJson = freshJson; liveSnapshot = fresh; }
    } catch {
      if (current !== transport) return;
      repaint = connected;
      connected = false;
    } finally {
      if (current === transport) {
        refreshing = false;
        if (refreshQueued || !connected) scheduleRefresh(connected ? 250 : retryDelay);
        if (!connected) retryDelay = Math.min(30_000, retryDelay * 2);
        refreshQueued = false;
      }
    }
    if (repaint && lastCtx) paint(lastCtx);
  };

  const openPage = (sec?: string, syncUrl = true) => {
    if (!lastCtx || !lastCtx.doc.body) return;
    section = normalizeFullOasisSection(sec);
    navigationKey += 1;
    lastCtx.floating.closeAll(false);
    if (!open) prevFocus = captureActiveFocus(lastCtx.doc);
    open = true;
    transport ??= createStageRpcTransport(lastCtx, { onMutated: () => scheduleRefresh() });
    if (!mountHandle || !mountHandle.host.isConnected) {
      if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); }
      mountHandle = lastCtx.anchors.mountShadowHost('native-page', lastCtx.doc.body, { css: NATIVE_PAGE_CSS });
    }
    if (!keyListener) {
      keyListener = (e) => {
        if (!open || lastCtx?.floating.hasAnyOpen() || !canDismissNativePage(e)) return;
        e.preventDefault();
        closePage(true);
      };
      lastCtx.doc.addEventListener('keydown', keyListener);
    }
    if (!resizeListener) {
      resizeListener = () => { if (open && lastCtx) syncHostInsets(lastCtx); };
      lastCtx.win.addEventListener('resize', resizeListener);
    }
    bindLayoutObserver(lastCtx);
    if (syncUrl && routeRegistered && lastCtx.win.location?.pathname !== '/oasis') {
      try { void findHostRouter(lastCtx.doc)?.navigate({ to: '/oasis' }); } catch {}
    }
    lastUpdateSig = computeUpdateSig(lastCtx);
    fallbackSnapshot = buildFallbackSnapshot(lastCtx);
    memoBaseSnapshot = null;
    memoEffectiveSnapshot = null;
    paint(lastCtx);
    mountHandle.container.tabIndex = -1;
    mountHandle.container.focus?.({ preventScroll: true });
    if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; }
    void refreshSnapshot();
  };

  const closePage = (syncUrl = true) => {
    if (!open) return;
    open = false;
    refreshing = false;
    refreshQueued = false;
    retryDelay = 1000;
    connected = false;
    liveSnapshot = null;
    if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; }
    layoutRO?.disconnect();
    layoutRO = null;
    if (keyListener && lastCtx) { lastCtx.doc.removeEventListener('keydown', keyListener); keyListener = null; }
    if (resizeListener && lastCtx) { lastCtx.win.removeEventListener('resize', resizeListener); resizeListener = null; }
    if (mountHandle) { render(null, mountHandle.container); mountHandle.dispose(); mountHandle = null; }
    if (syncUrl) restoreFocus(prevFocus);
    prevFocus = null;
    transport = null;
    fallbackSnapshot = null;
    memoBaseSnapshot = null;
    memoEffectiveSnapshot = null;
    lastUpdateSig = '';
    lastFreshJson = '';
    if (syncUrl && lastCtx?.win.location?.pathname === '/oasis') {
      try {
        if ((lastCtx.win.history?.length ?? 0) > 1) lastCtx.win.history.back();
        else void findHostRouter(lastCtx.doc)?.navigate({ to: '/' });
      } catch {}
    }
  };

  return {
    id: 'nativePage',
    shouldEnable: () => true,
    mount(ctx) {
      lastCtx = ctx;
      registerCtrl({ open: (sec) => openPage(sec, true), close: closePage, isOpen: () => open });
      tryRegisterRouterRoute(ctx);
      if (ctx.win.location?.pathname === '/oasis') openPage('live', false);
    },
    update(ctx) {
      lastCtx = ctx;
      tryRegisterRouterRoute(ctx);
      if (!open) return;
      const previous = memoEffectiveSnapshot;
      const dark = ctx.isDark();
      if (getEffectiveSnapshot(ctx, dark) !== previous) paint(ctx);
      const sig = computeUpdateSig(ctx);
      if (sig !== lastUpdateSig) {
        lastUpdateSig = sig;
        scheduleRefresh();
      }
    },
    onRemountCheck(ctx) {
      lastCtx = ctx;
      if (ctx.win.location?.pathname === '/oasis' && !open) openPage('live', false);
      else if (open && ctx.win.location?.pathname && ctx.win.location.pathname !== '/oasis' && routeRegistered) closePage(false);
      else if (open) syncHostInsets(ctx);
    },
    dispose() {
      closePage(false);
      registerCtrl(null);
      lastCtx = null;
    },
  };
}
