import { render } from 'preact';
import {
  DEFAULT_MARKET_SYMBOLS,
  MARKET_PRESET_MAP,
  MARKET_PRESETS,
  formatMarketDeltaPct,
  formatMarketPrice,
  marketDisplayLabel,
  normalizeMarketSymbol,
  normalizeMarketSymbols,
  pinMarketSymbol,
  quoteDirection as protocolQuoteDirection,
  toggleMarketSymbol,
  type MarketQuote,
  type MarketSnapshot,
} from '@agy-oasis/protocol';
import type { ShadowMountHandle } from '../anchor-registry.js';
import { clampPopoverPosition, FLOATING_Z_INDEX } from '../floating-layer.js';
import { applyShadowScheme } from '../shadow-theme.js';
import type { StageRuntimeContext } from '../types.js';
import { CTX_POP_CSS } from './footer-hud-styles.js';

const MARKET_POP_CSS = `${CTX_POP_CSS}
.oasis-mkt-pop{z-index:${FLOATING_Z_INDEX.marketTicker};width:min(320px,100vw - 24px);gap:9px}
.oasis-mkt-head{display:flex;align-items:center;gap:6px}
.oasis-mkt-head strong{font-size:12px;font-weight:650}
.oasis-mkt-time{margin-left:auto;font-size:10px;color:var(--oasis-muted)}
.oasis-mkt-ref{width:24px;height:24px;border-radius:6px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:color 130ms ease,border-color 130ms ease,background-color 130ms ease}
.oasis-mkt-ref:hover{color:var(--oasis-fg);border-color:var(--oasis-border)}
.oasis-mkt-ref[data-spin="1"] svg{animation:oasisMktSpin .75s linear infinite}
@keyframes oasisMktSpin{to{transform:rotate(360deg)}}
.oasis-mkt-list{display:flex;flex-direction:column;gap:1px;border-top:1px solid var(--oasis-border-soft);padding-top:4px}
.oasis-mkt-row{display:flex;align-items:center;gap:8px;padding:6px 6px;border-radius:7px;border:1px solid transparent;background:transparent;color:var(--oasis-fg);font:inherit;cursor:pointer;text-align:left;transition:background-color 130ms ease,border-color 130ms ease}
.oasis-mkt-row:hover{background:var(--oasis-ctrl-bg)}
.oasis-mkt-row[data-pin="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 6.5%,transparent);border-color:var(--oasis-border-soft);box-shadow:inset 2px 0 0 var(--primary,var(--oasis-accent))}
.oasis-mkt-sym{font-weight:600;font-size:11.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oasis-mkt-code{font-size:9.5px;color:var(--oasis-muted);margin-left:4px;font-weight:450;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.oasis-mkt-price{margin-left:auto;font-weight:600;font-size:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
.oasis-mkt-chg{font-size:10.5px;font-weight:600;padding:1.5px 5px;border-radius:5px;min-width:52px;text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
.oasis-mkt-chg[data-dir="up"]{color:var(--oasis-ok-fg);background:color-mix(in srgb,var(--oasis-ok-fg) 13%,transparent)}
.oasis-mkt-chg[data-dir="dn"]{color:var(--oasis-err-fg);background:color-mix(in srgb,var(--oasis-err-fg) 13%,transparent)}
.oasis-mkt-chg[data-dir="flat"]{color:var(--oasis-muted);background:var(--oasis-ctrl-bg)}
.oasis-mkt-chips{display:flex;flex-wrap:wrap;gap:4px;padding-top:4px;border-top:1px solid var(--oasis-border-soft)}
.oasis-mkt-chip{padding:2.5px 7px;border-radius:999px;border:1px solid var(--oasis-border-soft);background:transparent;color:var(--oasis-muted);font:inherit;font-size:10.5px;cursor:pointer}
.oasis-mkt-chip:hover{color:var(--oasis-fg);border-color:var(--oasis-border)}
.oasis-mkt-chip[data-on="1"]{background:color-mix(in srgb,var(--primary,var(--oasis-accent)) 18%,transparent);border-color:color-mix(in srgb,var(--primary,var(--oasis-accent)) 45%,transparent);color:var(--primary,var(--oasis-accent));font-weight:600}
.oasis-mkt-add{display:flex;gap:5px}
.oasis-mkt-add input{flex:1;min-width:0;height:28px;padding:0 9px;border-radius:7px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:11px;outline:none}
.oasis-mkt-add input:focus-visible{border-color:var(--primary,var(--oasis-accent));box-shadow:0 0 0 2px color-mix(in srgb,var(--primary,var(--oasis-accent)) 28%,transparent)}
.oasis-mkt-add button{height:28px;padding:0 10px;border-radius:7px;border:1px solid var(--oasis-border-soft);background:var(--oasis-ctrl-bg);color:var(--oasis-fg);font:inherit;font-size:10.5px;font-weight:600;cursor:pointer}
.oasis-mkt-add button:hover{background:var(--oasis-ctrl-hover);border-color:var(--oasis-border)}
.oasis-mkt-hint{font-size:10px;color:var(--oasis-muted)}
`;

export function quoteDirection(pct: number | null | undefined): 'up' | 'dn' | 'flat' {
  const dir = protocolQuoteDirection(pct);
  return dir === 'down' ? 'dn' : dir;
}

export function FooterMarketPill({
  quote,
  locale,
  open,
  hideDelta,
  btnRef,
  onClick,
}: {
  quote: MarketQuote;
  locale?: string;
  open: boolean;
  hideDelta?: boolean;
  btnRef: (el: HTMLButtonElement | null) => void;
  onClick: (e: MouseEvent) => void;
}) {
  const dir = quoteDirection(quote.changePct);
  const label = marketDisplayLabel(quote, locale);
  const price = formatMarketPrice(quote.price, quote.currency, true);
  const delta = formatMarketDeltaPct(quote.changePct);
  return (
    <button
      type="button"
      class="oasis-pill-btn oasis-mkt-pill"
      ref={btnRef}
      data-open={open ? '1' : '0'}
      data-dir={dir}
      aria-expanded={open}
      aria-haspopup="dialog"
      title={`${label} ${formatMarketPrice(quote.price, quote.currency)} ${delta}`.trim()}
      onClick={onClick}
    >
      <span class="oasis-mkt-lbl">{label}</span>
      <span class={`oasis-mkt-val${hideDelta && dir !== 'flat' ? ` oasis-mkt-${dir}` : ''}`}>{price}</span>
      {!hideDelta && delta && <span class={`oasis-mkt-delta oasis-mkt-${dir}`}>{delta}</span>}
    </button>
  );
}

export interface FooterMarketController {
  isOpen: () => boolean;
  setAnchor: (el: HTMLButtonElement | null) => void;
  toggle: (ctx: StageRuntimeContext, onPaintParent: () => void) => void;
  ensureRegistered: (ctx: StageRuntimeContext, fallbackHost: () => HTMLElement | null, onPaintParent: () => void) => void;
  paintPortal: (ctx: StageRuntimeContext, fallbackHost: HTMLElement | null) => void;
  close: (ctx: StageRuntimeContext) => void;
  dispose: () => void;
}

export function createFooterMarketController(): FooterMarketController {
  let open = false;
  let refreshing = false;
  let refreshQueued = false;
  let disposed = false;
  let customDraft = '';
  let popMount: ShadowMountHandle | null = null;
  let anchorBtn: HTMLButtonElement | null = null;
  let unreg: (() => void) | null = null;
  let lastCtx: StageRuntimeContext | null = null;
  let lastFallbackHost: HTMLElement | null = null;

  const disposePortal = () => {
    if (popMount) { render(null, popMount.container); popMount.dispose(); popMount = null; }
  };

  const refreshQuotes = async (ctx: StageRuntimeContext, fallbackHost: HTMLElement | null) => {
    lastCtx = ctx;
    lastFallbackHost = fallbackHost;
    if (refreshing) { refreshQueued = true; return; }
    refreshing = true;
    paintPortal(ctx, fallbackHost);
    try {
      const snap = await ctx.bridge.rpc?.<MarketSnapshot>('telemetry.getMarket', { forceRefresh: true });
      if (!disposed && snap && Array.isArray(snap.items)) ctx.syncPartial({ market: snap });
    } catch {}
    refreshing = false;
    if (disposed) { refreshQueued = false; return; }
    if (lastCtx) paintPortal(lastCtx, lastFallbackHost);
    if (refreshQueued && lastCtx) {
      refreshQueued = false;
      void refreshQuotes(lastCtx, lastFallbackHost);
    }
  };

  const updateSymbols = async (ctx: StageRuntimeContext, nextSymbols: string[], fallbackHost: HTMLElement | null) => {
    const clean = normalizeMarketSymbols(nextSymbols);
    const finalList = clean.length ? clean : [...DEFAULT_MARKET_SYMBOLS];
    if (ctx.bridge.rpc) {
      const cur = ctx.getState().config;
      const prevSymbols = [...cur.telemetry.marketTickerSymbols];
      ctx.syncPartial({ config: { ...cur, telemetry: { ...cur.telemetry, marketTickerSymbols: finalList } } });
      try {
        const reply = await ctx.bridge.rpc<{ ok?: boolean; error?: string }>('settings.patch', { telemetry: { marketTickerSymbols: finalList } });
        if (reply && typeof reply === 'object' && 'ok' in reply && reply.ok === false) {
          throw new Error(reply.error || 'settings.patch rejected');
        }
      } catch {
        if (!disposed) {
          const latest = ctx.getState().config;
          ctx.syncPartial({ config: { ...latest, telemetry: { ...latest.telemetry, marketTickerSymbols: prevSymbols } } });
          ctx.toast(ctx.t('oasis.health.settingUpdateFailed'), 'error');
        }
        return;
      }
    } else {
      ctx.patchConfig({ telemetry: { marketTickerSymbols: finalList } });
    }
    if (!disposed) void refreshQuotes(ctx, fallbackHost);
  };

  const paintPortal = (ctx: StageRuntimeContext, fallbackHost: HTMLElement | null) => {
    lastCtx = ctx;
    if (!open || !ctx.doc.body) { disposePortal(); return; }
    if (!popMount || !popMount.host.isConnected) {
      disposePortal();
      popMount = ctx.anchors.mountShadowHost('market-ticker-popover', ctx.doc.body, { css: MARKET_POP_CSS });
    }
    applyShadowScheme(popMount.host, ctx.isDark());
    const s = ctx.getState();
    const locale = ctx.getLocale?.();
    const activeSyms = normalizeMarketSymbols(s.config.telemetry.marketTickerSymbols);
    const items = s.market?.items ?? [];
    const updated = s.market?.updatedAt
      ? new Date(s.market.updatedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      : '';
    const anchorRect = (anchorBtn ?? fallbackHost)?.getBoundingClientRect() ?? null;
    const pos = clampPopoverPosition({ anchorRect, width: 320, estimatedHeight: 310, align: 'right', preferAbove: true, win: ctx.win });
    const style = { left: `${pos.left}px`, ...(pos.bottom !== undefined ? { bottom: `${pos.bottom}px` } : { top: `${pos.top ?? 12}px` }), maxHeight: `${pos.maxHeight}px` };

    const toggleSymbol = (sym: string) => {
      const next = toggleMarketSymbol(activeSyms, sym);
      if (next.length === activeSyms.length && next.every((v, i) => v === activeSyms[i])) return;
      updateSymbols(ctx, next, fallbackHost);
    };
    const pinSymbol = (sym: string) => {
      if (activeSyms[0] === sym) return;
      updateSymbols(ctx, pinMarketSymbol(activeSyms, sym), fallbackHost);
    };
    const submitCustom = (e: Event) => {
      e.preventDefault();
      const sym = normalizeMarketSymbol(customDraft);
      if (!sym) return;
      customDraft = '';
      updateSymbols(ctx, activeSyms.includes(sym) ? activeSyms : [...activeSyms, sym], fallbackHost);
    };

    render(
      <div class="oasis-ctx-pop oasis-mkt-pop" style={style} role="dialog" tabIndex={-1} aria-label={ctx.t('oasis.market.title')}>
        <div class="oasis-mkt-head">
          <strong>{ctx.t('oasis.market.title')}</strong>
          {updated && <span class="oasis-mkt-time">{updated}</span>}
          <button type="button" class="oasis-mkt-ref" data-spin={refreshing ? '1' : '0'} disabled={refreshing} title={ctx.t('oasis.market.refresh')} aria-label={ctx.t('oasis.market.refresh')} onClick={() => void refreshQuotes(ctx, fallbackHost)}>
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7" /><path d="M13.5 2.5v2.8h-2.8" />
            </svg>
          </button>
        </div>
        <div class="oasis-mkt-list">
          {items.length ? items.map((q, idx) => {
            const dir = quoteDirection(q.changePct);
            const lbl = marketDisplayLabel(q, locale);
            return (
              <button key={q.symbol} type="button" class="oasis-mkt-row" data-pin={idx === 0 ? '1' : '0'} onClick={() => pinSymbol(q.symbol)}>
                <span class="oasis-mkt-sym">{lbl}{lbl !== q.symbol && <span class="oasis-mkt-code">{q.symbol}</span>}</span>
                <span class="oasis-mkt-price">{formatMarketPrice(q.price, q.currency)}</span>
                <span class="oasis-mkt-chg" data-dir={dir}>{formatMarketDeltaPct(q.changePct) || '0.00%'}</span>
              </button>
            );
          }) : <div class="oasis-mkt-hint">{ctx.t('oasis.market.empty')}</div>}
        </div>
        <div class="oasis-mkt-hint">{ctx.t('oasis.market.pinHint')}</div>
        <div class="oasis-mkt-chips">
          {MARKET_PRESETS.map((p) => (
            <button key={p.id} type="button" class="oasis-mkt-chip" data-on={activeSyms.includes(p.id) ? '1' : '0'} onClick={() => toggleSymbol(p.id)}>
              {marketDisplayLabel({ symbol: p.id, label: p.label, zhLabel: p.zhLabel }, locale)}
            </button>
          ))}
          {activeSyms.filter((sym) => !MARKET_PRESET_MAP[sym]).map((sym) => {
            const q = items.find((item) => item.symbol === sym);
            const lbl = q ? marketDisplayLabel(q, locale) : sym;
            return (
              <button key={sym} type="button" class="oasis-mkt-chip" data-on="1" title={sym} onClick={() => toggleSymbol(sym)}>
                {lbl !== sym ? `${lbl} · ${sym}` : sym} ×
              </button>
            );
          })}
        </div>
        <form class="oasis-mkt-add" onSubmit={submitCustom}>
          <input type="text" value={customDraft} placeholder={ctx.t('oasis.market.addPlaceholder')} onInput={(e) => { customDraft = (e.target as HTMLInputElement).value; }} />
          <button type="submit">{ctx.t('oasis.market.add')}</button>
        </form>
      </div>,
      popMount.container,
    );
  };

  return {
    isOpen: () => open,
    setAnchor: (el) => { anchorBtn = el; },
    ensureRegistered(ctx, fallbackHost, onPaintParent) {
      disposed = false;
      if (unreg) return;
      unreg = ctx.floating.register({
        id: 'marketTicker',
        getHost: () => popMount?.host ?? null,
        getAnchor: () => anchorBtn ?? fallbackHost(),
        onClose: () => {
          open = false;
          customDraft = '';
          if (popMount && lastCtx?.doc.activeElement === popMount.host) anchorBtn?.focus({ preventScroll: true });
          disposePortal();
          onPaintParent();
        },
      });
    },
    toggle(ctx, onPaintParent) {
      if (open) ctx.floating.close('marketTicker');
      else {
        open = true;
        ctx.floating.open('marketTicker');
        onPaintParent();
        popMount?.container.querySelector<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
      }
    },
    paintPortal,
    close(ctx) { if (open) ctx.floating.close('marketTicker'); },
    dispose() {
      disposed = true; refreshQueued = false; customDraft = '';
      unreg?.(); unreg = null; open = false; refreshing = false; anchorBtn = null; lastCtx = null; lastFallbackHost = null;
      disposePortal();
    },
  };
}
