import { render } from 'preact';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { clampPopoverPosition } from '../floating-layer.js';
import { findHostOverviewProvider } from '../host-fiber.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageHostModule, StageRuntimeContext } from '../types.js';
import { CTX_POP_CSS, HUD_CSS } from './footer-hud-styles.js';
import { createFooterHostDock } from './footer-hud-overlay.js';
import { createFooterMarketController, FooterMarketPill } from './footer-market.js';
import {
  CacheZapIcon, ContextBreakdownPopover, CtxLayersIcon, DualQuotaRing,
  formatCompactResetWindow, formatTokenCount, resolveFooterHudLayout,
} from './footer-hud-views.js';

export { computePaceMarkerAngleRad, formatCompactResetWindow, formatQuotaCountdown, formatTokenCount, resolveCountdownUnits, resolveFooterHudLayout } from './footer-hud-views.js';

export function createFooterHudModule(): StageHostModule {
  const dock = createFooterHostDock();
  let popMount: ShadowMountHandle | null = null;
  let unregFloating: (() => void) | null = null;
  let ctxBtnEl: HTMLButtonElement | null = null, cacheBtnEl: HTMLButtonElement | null = null, quotaBtnEl: HTMLButtonElement | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let breakdownOpen = false, breakdownMode: 'context' | 'cache' = 'context', focusBound = false;
  let minuteTimer: ReturnType<typeof setTimeout> | null = null;
  const marketCtrl = createFooterMarketController();
  let resizeFrame: number | null = null;
  let layoutChanged: (() => boolean) | null = null;
  const cancelResize = () => {
    if (resizeFrame !== null) lastCtx?.win.cancelAnimationFrame?.(resizeFrame);
    resizeFrame = null;
  };
  // Both observers position the HUD immediately. Re-render only on layout changes.
  const flushResize = () => {
    resizeFrame = null;
    if (lastCtx && (!layoutChanged || dock.handle?.host.style.display === 'none' || layoutChanged() || breakdownOpen || marketCtrl.isOpen())) paint(lastCtx);
  };
  const scheduleResize = () => {
    if (resizeFrame !== null || !lastCtx) return;
    if (lastCtx.win.requestAnimationFrame) resizeFrame = lastCtx.win.requestAnimationFrame(flushResize);
    else flushResize();
  };

  const stopMinuteTicker = () => {
    if (minuteTimer !== null) { clearTimeout(minuteTimer); minuteTimer = null; }
  };

  const syncMinuteTicker = (ctx: StageRuntimeContext) => {
    const state = ctx.getState();
    const q = state.config.telemetry.hudShowQuota ? state.quota ?? state.telemetry?.quota : null;
    const hasReset = Boolean(q?.primary5h?.resetTime || q?.primary7d?.resetTime);
    const visible = !ctx.doc.hidden && (typeof ctx.doc.hasFocus !== 'function' || ctx.doc.hasFocus() !== false);
    if (!hasReset || !visible || !dock.handle?.host.isConnected) { stopMinuteTicker(); return; }
    if (minuteTimer !== null) return;
    minuteTimer = setTimeout(() => { minuteTimer = null; if (lastCtx) paint(lastCtx); }, 60_000);
  };

  const onFocusVis = () => {
    if (!lastCtx) return;
    if (lastCtx.doc.hidden) stopMinuteTicker();
    else paint(lastCtx);
  };

  const bindFocus = (ctx: StageRuntimeContext) => {
    if (focusBound) return;
    focusBound = true;
    ctx.win.addEventListener('focus', onFocusVis); ctx.win.addEventListener('blur', stopMinuteTicker); ctx.doc.addEventListener('visibilitychange', onFocusVis);
  };
  const unbindFocus = (ctx: StageRuntimeContext | null) => {
    cancelResize(); stopMinuteTicker(); layoutChanged = null;
    if (!focusBound || !ctx) return;
    focusBound = false;
    ctx.win.removeEventListener('focus', onFocusVis); ctx.win.removeEventListener('blur', stopMinuteTicker); ctx.doc.removeEventListener('visibilitychange', onFocusVis);
  };
  let activeBreakdownAnchor: HTMLButtonElement | null = null, inPaint = false;
  const closeBreakdownPortal = () => {
    breakdownOpen = false;
    const focusBack = activeBreakdownAnchor?.isConnected ? activeBreakdownAnchor : (ctxBtnEl ?? cacheBtnEl);
    activeBreakdownAnchor = null;
    if (popMount && lastCtx?.doc.activeElement === popMount.host) focusBack?.focus({ preventScroll: true });
    if (popMount) { render(null, popMount.container); popMount.dispose(); popMount = null; }
    if (lastCtx && !inPaint) paint(lastCtx);
  };

  const paintBreakdownPortal = (ctx: StageRuntimeContext) => {
    if (!breakdownOpen || !ctx.doc.body) {
      if (popMount) { render(null, popMount.container); popMount.dispose(); popMount = null; }
      return;
    }
    if (!popMount || !popMount.host.isConnected) {
      if (popMount) { render(null, popMount.container); popMount.dispose(); }
      popMount = ctx.anchors.mountShadowHost('context-breakdown-popover', ctx.doc.body, { css: CTX_POP_CSS });
    }
    applyShadowScheme(popMount.host, ctx.isDark());
    const s = ctx.getState();
    const conv = s.activeConversation;
    const anchorRect = (activeBreakdownAnchor?.isConnected ? activeBreakdownAnchor : (ctxBtnEl ?? cacheBtnEl ?? dock.handle?.host))?.getBoundingClientRect() ?? null;
    const pos = clampPopoverPosition({ anchorRect, width: 300, estimatedHeight: 280, align: 'right', preferAbove: true, win: ctx.win });

    const popTps = (s.speedHistory?.length ? s.speedHistory[s.speedHistory.length - 1] : 0) || (conv?.avgDecodeTps ?? 0);
    render(
      <ContextBreakdownPopover
        mode={breakdownMode}
        onModeChange={(next) => { if (breakdownMode !== next) { breakdownMode = next; paint(ctx); } }}
        ctxData={conv?.context ?? null} tps={popTps} ttftMs={conv?.avgTtftMs ?? 0} cacheRate={conv?.cacheHitRate ?? 0}
        cacheReadTokens={conv?.totalCacheReadTokens ?? 0} inputTokens={conv?.totalInputTokens ?? 0} outputTokens={conv?.totalOutputTokens ?? 0} turnCount={conv?.turnCount ?? 0}
        speedHistory={s.speedHistory ?? []} cacheHistory={s.cacheHistory ?? []} pos={pos} t={ctx.t}
        onCompact={s.config.telemetry.hudShowCompactButton && Math.round(conv?.context.usagePct ?? 0) >= 80 ? undefined : () => { ctx.floating.close('contextBreakdown'); ctx.triggerCompact(); }}
      />,
      popMount.container,
    );
  };

  const paint = (ctx: StageRuntimeContext) => {
    cancelResize();
    const mountHandle = dock.handle;
    if (!mountHandle) return;
    if (mountHandle.host.style.display === 'none') {
      stopMinuteTicker(); layoutChanged = null;
      if (breakdownOpen) ctx.floating.close('contextBreakdown');
      if (marketCtrl.isOpen()) marketCtrl.close(ctx);
      return;
    }
    applyShadowScheme(mountHandle.host, ctx.isDark());
    const s = ctx.getState();
    const conv = s.activeConversation;
    const pct = Math.round(conv?.context.usagePct ?? 0);
    const q = s.quota ?? s.telemetry?.quota ?? null;
    const f5 = q?.primary5h ? Math.round(q.primary5h.remainingFraction * 100) : null;
    const f7 = q?.primary7d ? Math.round(q.primary7d.remainingFraction * 100) : null;
    const ctxWarn = pct >= 80;
    const quotaWarn = (f5 !== null && f5 <= 20) || (f7 !== null && f7 <= 20);
    const latestTps = s.speedHistory?.length ? s.speedHistory[s.speedHistory.length - 1] : 0;
    const avgTps = conv?.avgDecodeTps ?? 0, liveTps = latestTps > 0 ? latestTps : avgTps, unit = ctx.t('oasis.time.speedUnit');
    const hasSpeed = Boolean(s.config.telemetry.hudShowSpeed && liveTps > 0);
    const speedTitle = latestTps > 0 && avgTps > 0 ? `${ctx.t('oasis.telemetry.speed')} · ${latestTps.toFixed(1)} ${unit} (avg ${avgTps.toFixed(1)})` : ctx.t('oasis.telemetry.speed');
    const hasCacheData = Boolean(conv && ((conv.totalInputTokens + conv.totalCacheReadTokens) > 0 || conv.cacheHitRate > 0));
    const cachePct = hasCacheData ? Math.round((conv?.cacheHitRate ?? 0) * 100) : null;
    const cacheTier = cachePct === null ? null : cachePct >= 80 ? 'high' : cachePct >= 50 ? 'mid' : cachePct >= 20 ? 'low' : 'cold';
    const ctxTooltip = conv && conv.context.totalTokens > 0
      ? `${ctx.t('oasis.telemetry.context')} ${pct}% (${formatTokenCount(conv.context.totalTokens)} / ${formatTokenCount(conv.context.maxTokens)})`
      : ctx.t('oasis.telemetry.context');
    const activeSubs = (s.overview?.subagents ?? []).filter((sa) => sa.status === 'running' || sa.status === 'waiting');
    const anySubWaiting = activeSubs.some((sa) => sa.status === 'waiting');
    const leadQuote = s.config.telemetry.marketTickerEnabled !== false && s.config.telemetry.hudShowMarketTicker !== false
      ? (s.market?.items?.[0] ?? null) : null;
    const hasCtxData = Boolean(conv && conv.context.totalTokens > 0);
    const hasCacheChipData = Boolean(s.config.telemetry.hudShowCache !== false && cachePct !== null && cacheTier);
    const showCtxChip = Boolean(s.config.telemetry.hudShowCtx && (hasCtxData || !(s.config.telemetry.hudShowQuota || leadQuote || s.config.telemetry.hudShowExportMd || activeSubs.length > 0 || hasCacheChipData || hasSpeed)));
    const options = {
      hasCtx: showCtxChip, hasSpeed, hasCache: hasCacheChipData,
      hasQuota5h: Boolean(s.config.telemetry.hudShowQuota && f5 !== null),
      hasQuota7d: Boolean(s.config.telemetry.hudShowQuota && f7 !== null),
      hasMarket: Boolean(leadQuote),
      hasMarketDelta: Boolean(leadQuote && leadQuote.changePct !== null && leadQuote.changePct !== undefined),
      hasCompact: Boolean(ctxWarn && s.config.telemetry.hudShowCompactButton),
      hasExport: Boolean(s.config.telemetry.hudShowExportMd), hasSubagent: activeSubs.length > 0,
    };
    const currentLayout = () => resolveFooterHudLayout({ ...options, toolbarW: dock.toolbarW,
      availW: dock.isOverlay && dock.availW !== undefined ? Math.max(0, dock.availW - 44) : undefined });
    const layout = currentLayout(), keys = Object.keys(layout) as (keyof typeof layout)[];
    layoutChanged = () => { const next = currentLayout(); return keys.some((k) => next[k] !== layout[k]); };
    const w5Full = formatCompactResetWindow(q?.primary5h?.resetTime, ctx.t('oasis.hud.q5Short'));
    const w7Full = formatCompactResetWindow(q?.primary7d?.resetTime, ctx.t('oasis.hud.q7Short'));
    const w5 = layout.shortWindows ? formatCompactResetWindow(q?.primary5h?.resetTime, ctx.t('oasis.hud.q5Short'), Date.now(), true) : w5Full;
    const w7 = layout.shortWindows ? formatCompactResetWindow(q?.primary7d?.resetTime, ctx.t('oasis.hud.q7Short'), Date.now(), true) : w7Full;
    const speed = hasSpeed ? `${Math.round(liveTps)}${layout.compactSpeed ? '' : ' '}${unit}` : '';
    const quotaSummary = [
      f5 !== null && `${w5Full} ${f5}%`,
      f7 !== null && `${w7Full} ${f7}%`,
    ].filter(Boolean).join(' · ');

    const openBreakdown = (mode: 'context' | 'cache') => (e: MouseEvent) => {
      e.stopPropagation();
      const clicked = e.currentTarget instanceof HTMLButtonElement ? e.currentTarget : null;
      if (breakdownOpen && breakdownMode === mode) { ctx.floating.close('contextBreakdown'); return; }
      breakdownMode = mode; activeBreakdownAnchor = clicked;
      if (!breakdownOpen) { breakdownOpen = true; ctx.floating.open('contextBreakdown'); }
      paint(ctx);
      popMount?.container.querySelector<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
    };

    const showSubGroup = layout.showSubagent && activeSubs.length > 0;
    const showCacheChip = layout.showCache && s.config.telemetry.hudShowCache !== false && cachePct !== null && Boolean(cacheTier);
    const showCompactChip = ctxWarn && s.config.telemetry.hudShowCompactButton;
    const showCtxGroup = Boolean(showCtxChip || showCacheChip || showCompactChip);
    const showRateGroup = Boolean(s.config.telemetry.hudShowQuota || (layout.showSpeed && speed));
    const showMktGroup = Boolean(layout.showMarket && leadQuote);
    const showExpGroup = Boolean(s.config.telemetry.hudShowExportMd);
    if (breakdownMode === 'cache' && !hasCacheChipData && showCtxChip) breakdownMode = 'context';
    else if (breakdownMode === 'context' && !showCtxChip && hasCacheChipData) breakdownMode = 'cache';

    render(
      <div class="oasis-hud-group" data-density={layout.density} data-compact={layout.compact ? '1' : '0'}>
        {showSubGroup && (
          <button
            type="button" class="oasis-sub-pill"
            title={activeSubs.map((sa) => `${sa.name} (${sa.status})`).join(', ')}
            onClick={(e) => {
              e.stopPropagation();
              const ov = findHostOverviewProvider(ctx.doc);
              if (ov?.togglePanel) ov.togglePanel();
              else if (ov?.setOverlayOpen) ov.setOverlayOpen(true);
              else ctx.openNativePage('live');
            }}
          >
            <span class="oasis-sub-dot" data-wait={anySubWaiting ? '1' : '0'} aria-hidden="true" />
            <span>{activeSubs.length === 1 ? activeSubs[0].name : String(activeSubs.length)}</span>
          </button>
        )}
        {showSubGroup && (showCtxGroup || showRateGroup || showMktGroup || showExpGroup) && <span class="oasis-hud-sep" aria-hidden="true" />}

        {showCtxChip && (
          <button
            type="button" class="oasis-pill-btn" ref={(el) => { ctxBtnEl = el; }}
            data-warn={ctxWarn ? '1' : '0'} data-open={breakdownOpen && breakdownMode === 'context' ? '1' : '0'}
            aria-expanded={breakdownOpen && breakdownMode === 'context'} aria-haspopup="dialog" title={ctxTooltip}
            aria-label={`${ctx.t('oasis.telemetry.context')} · ${hasCtxData ? `${pct}%` : ctx.t('oasis.hud.ctxEmpty')}`}
            onMouseEnter={() => ctx.setRingSpotlight(true)} onMouseLeave={() => ctx.setRingSpotlight(false)}
            onClick={openBreakdown('context')}
          >
            <CtxLayersIcon /><span class="oasis-pct">{hasCtxData ? `${pct}%` : '—'}</span>
          </button>
        )}

        {showCacheChip && cacheTier && (
          <button
            type="button" class="oasis-pill-btn oasis-cache-chip" ref={(el) => { cacheBtnEl = el; }}
            data-tier={cacheTier} data-open={breakdownOpen && breakdownMode === 'cache' ? '1' : '0'}
            aria-expanded={breakdownOpen && breakdownMode === 'cache'} aria-haspopup="dialog"
            aria-label={`${ctx.t('oasis.telemetry.cacheHit')} ${cachePct}%`}
            title={`${ctx.t('oasis.telemetry.cacheHit')}: ${cachePct}%`} onClick={openBreakdown('cache')}
          >
            <CacheZapIcon /><span>{cachePct}%</span>
          </button>
        )}

        {showCompactChip && (
          <button type="button" class="oasis-compact-chip" title={ctx.t('oasis.hud.compactTooltip')}
            onClick={(e) => { e.stopPropagation(); ctx.triggerCompact(); }}>/compact</button>
        )}
        {showCtxGroup && (showRateGroup || showMktGroup || showExpGroup) && <span class="oasis-hud-sep" aria-hidden="true" />}

        {s.config.telemetry.hudShowQuota && (
          <button
            type="button" class="oasis-pill-btn" ref={(el) => { quotaBtnEl = el; }}
            data-warn={quotaWarn ? '1' : '0'} data-open={ctx.isPopoverOpen() ? '1' : '0'}
            aria-expanded={ctx.isPopoverOpen()} aria-haspopup="dialog" aria-keyshortcuts="Alt+Shift+O"
            aria-label={`${ctx.t('oasis.stage.quickControls')} · ${quotaSummary || ctx.t('oasis.studio.quotaEmpty')}`}
            title={`${ctx.t('oasis.stage.quickControls')} · Alt+Shift+O`}
            onClick={(e) => { e.stopPropagation(); ctx.togglePopover(quotaBtnEl ?? mountHandle?.host ?? null); }}
          >
            {q && (f5 !== null || f7 !== null) ? (
              <>
                <DualQuotaRing quota={q} />
                <span class="oasis-qpair">
                  {f5 !== null && (
                    <span class={`oasis-qseg${f5 <= 20 ? ' oasis-qlow' : ''}`}>
                      {layout.showQuotaWindows && <span class="oasis-qwin">{w5}</span>}<span class="oasis-qval">{f5}%</span>
                    </span>
                  )}
                  {f5 !== null && f7 !== null && layout.showQuota7d && <span class="oasis-qsep" aria-hidden="true">·</span>}
                  {f7 !== null && layout.showQuota7d && (
                    <span class={`oasis-qseg${f7 <= 20 ? ' oasis-qlow' : ''}`}>
                      {layout.showQuotaWindows && <span class="oasis-qwin">{w7}</span>}<span class="oasis-qval">{f7}%</span>
                    </span>
                  )}
                </span>
              </>
            ) : (<span>{ctx.t(`oasis.scene.${s.config.scene}`)}</span>)}
          </button>
        )}
        {layout.showSpeed && speed && <span class="oasis-spd" title={speedTitle}>{speed}</span>}
        {showRateGroup && (showMktGroup || showExpGroup) && <span class="oasis-hud-sep" aria-hidden="true" />}
        {showMktGroup && leadQuote && (
          <FooterMarketPill
            quote={leadQuote} locale={ctx.getLocale?.()} open={marketCtrl.isOpen()} hideDelta={!layout.showMarketDelta}
            btnRef={(el) => marketCtrl.setAnchor(el)} onClick={(e) => { e.stopPropagation(); marketCtrl.toggle(ctx, () => paint(ctx)); }}
          />
        )}
        {showMktGroup && showExpGroup && <span class="oasis-hud-sep" aria-hidden="true" />}

        {showExpGroup && (
          <button
            type="button" class="oasis-icon-btn" data-oasis-export="1"
            title={ctx.t('oasis.session.exportMdTitle')} aria-label={ctx.t('oasis.session.exportMd')}
            onClick={(e) => { e.stopPropagation(); void ctx.exportActiveMarkdown(); }}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M8 2.5v7.5M5 7.5 8 10.5l3-3M3 12.5h10" />
            </svg>
          </button>
        )}
      </div>,
      mountHandle.container,
    );
    const canShowBreakdown = showCtxChip || showCacheChip;
    inPaint = true;
    try { if (breakdownOpen && !canShowBreakdown) ctx.floating.close('contextBreakdown'); if (marketCtrl.isOpen() && (!layout.showMarket || !leadQuote)) marketCtrl.close(ctx); } finally { inPaint = false; }
    paintBreakdownPortal(ctx);
    marketCtrl.paintPortal(ctx, mountHandle?.host ?? null);
    syncMinuteTicker(ctx);
  };

  const ensureMounted = (ctx: StageRuntimeContext, remountOnly = false) => {
    const toolbar = ctx.anchors.findComposerBottomToolbar();
    if (!toolbar) {
      ctx.setRingSpotlight(false);
      if (dock.handle) { ctx.floating.close('contextBreakdown'); marketCtrl.close(ctx); dock.clear((c) => render(null, c)); }
      unbindFocus(ctx); return;
    }
    if (!unregFloating) {
      unregFloating = ctx.floating.register({
        id: 'contextBreakdown', getHost: () => popMount?.host ?? null, onClose: closeBreakdownPortal,
        getAnchors: () => {
          const btns = [activeBreakdownAnchor?.isConnected ? activeBreakdownAnchor : null, ctxBtnEl?.isConnected ? ctxBtnEl : null, cacheBtnEl?.isConnected ? cacheBtnEl : null].filter(Boolean) as HTMLElement[];
          return btns.length ? btns : [dock.handle?.host ?? null];
        },
      });
    }
    marketCtrl.ensureRegistered(ctx, () => dock.handle?.host ?? null, () => { if (lastCtx && !inPaint) paint(lastCtx); });
    const status = dock.ensure(ctx, toolbar, HUD_CSS, remountOnly, scheduleResize, (c) => render(null, c));
    if (status === 'unchanged') return;
    if (status === 'aligned') { scheduleResize(); return; }
    bindFocus(ctx); paint(ctx);
  };

  return {
    id: 'footerHud',
    shouldEnable: ({ config: { telemetry: hud }, market }) => hud.enabled && (
      hud.hudShowCtx || hud.hudShowCache !== false || hud.hudShowQuota || hud.hudShowSpeed || hud.hudShowExportMd || hud.hudShowCompactButton ||
      (hud.marketTickerEnabled !== false && hud.hudShowMarketTicker !== false && Boolean(market?.items?.length))
    ),
    mount(ctx) { lastCtx = ctx; ensureMounted(ctx, false); },
    update(ctx) { lastCtx = ctx; ensureMounted(ctx, false); },
    onRemountCheck(ctx) { lastCtx = ctx; ensureMounted(ctx, true); },
    onCardResize(card, ctx) {
      if (!dock.handle?.host.isConnected) { if (card) ensureMounted(ctx); return; }
      if (dock.align(ctx, Boolean(card))) scheduleResize();
    },
    dispose() {
      lastCtx?.setRingSpotlight(false); unregFloating?.(); unregFloating = null;
      marketCtrl.dispose(); unbindFocus(lastCtx); breakdownOpen = false;
      if (popMount) { render(null, popMount.container); popMount.dispose(); popMount = null; }
      dock.clear((c) => render(null, c));
      ctxBtnEl = null; cacheBtnEl = null; quotaBtnEl = null; lastCtx = null;
    },
  };
}
