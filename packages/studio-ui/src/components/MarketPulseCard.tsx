import { useEffect, useRef, useState } from 'preact/hooks';
import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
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
  quoteDirection,
  reorderMarketItems,
  toggleMarketSymbol,
  type MarketSnapshot,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { IconSync } from './Icons.js';
import { checkResult } from './settings-actions.js';

interface Props {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function MarketPulseCard({ snapshot, onLocalPatch, onStatus, t }: Props) {
  const api = useStudioApi();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [settledEmpty, setSettledEmpty] = useState(false);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const queuedRef = useRef(false);
  useEffect(() => () => { mountedRef.current = false; }, []);
  useEffect(() => {
    if (snapshot.market?.items?.length || snapshot.market?.updatedAt) { setSettledEmpty(false); return; }
    const timer = setTimeout(() => { if (mountedRef.current) setSettledEmpty(true); }, 5_000);
    return () => clearTimeout(timer);
  }, [snapshot.market?.items?.length, snapshot.market?.updatedAt]);

  if (snapshot.telemetryEnabled === false || snapshot.marketTickerEnabled === false) return null;

  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang ?? null);
  const isCn = locale === 'zh-CN' || locale === 'zh-TW';
  const symbols = normalizeMarketSymbols(snapshot.marketTickerSymbols?.length ? snapshot.marketTickerSymbols : DEFAULT_MARKET_SYMBOLS);
  const items = snapshot.market?.items ?? [];
  const updated = snapshot.market?.updatedAt
    ? new Date(snapshot.market.updatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    : '';

  const refresh = async () => {
    if (inFlightRef.current) { queuedRef.current = true; return; }
    inFlightRef.current = true;
    setBusy(true);
    try {
      const res = await api.callRpc<MarketSnapshot>('telemetry.getMarket', { forceRefresh: true });
      if (!mountedRef.current) return;
      if (res.ok && res.data) onLocalPatch({ market: res.data });
      else onStatus(res.error?.message ?? t('oasis.studio.unavailable'));
    } catch (err) {
      if (mountedRef.current) onStatus(err instanceof Error ? err.message : t('oasis.studio.unavailable'));
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
        setSettledEmpty(true);
        if (queuedRef.current) { queuedRef.current = false; void refresh(); }
      }
    }
  };

  const commitSymbols = async (next: string[]) => {
    const clean = normalizeMarketSymbols(next);
    const finalList = clean.length ? clean : [...DEFAULT_MARKET_SYMBOLS];
    const prev = snapshot.marketTickerSymbols;
    onLocalPatch({ marketTickerSymbols: finalList });
    try {
      checkResult(await api.updateSettings({ marketTickerSymbols: finalList }), t('oasis.health.settingUpdateFailed'));
      if (mountedRef.current) await refresh();
    } catch (err) {
      if (!mountedRef.current) return;
      onLocalPatch({ marketTickerSymbols: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed'));
    }
  };

  const togglePreset = (id: string) => {
    const next = toggleMarketSymbol(symbols, id);
    if (next.length === symbols.length && next.every((v, i) => v === symbols[i])) return;
    void commitSymbols(next);
  };

  const pinSymbol = (id: string) => {
    if (symbols[0] === id) return;
    const prevSymbols = snapshot.marketTickerSymbols;
    const prevMarket = snapshot.market;
    const next = pinMarketSymbol(symbols, id);
    const reordered = reorderMarketItems(items, next);
    onLocalPatch({ marketTickerSymbols: next, market: { updatedAt: snapshot.market?.updatedAt ?? 0, items: reordered } });
    void api.updateSettings({ marketTickerSymbols: next })
      .then((res) => checkResult(res, t('oasis.health.settingUpdateFailed')))
      .catch((err) => {
      if (!mountedRef.current) return;
      onLocalPatch({ marketTickerSymbols: prevSymbols, market: prevMarket });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed'));
    });
  };

  const addCustom = (e: Event) => {
    e.preventDefault();
    const sym = normalizeMarketSymbol(draft);
    if (!sym) return;
    setDraft('');
    if (!symbols.includes(sym)) void commitSymbols([...symbols, sym]);
  };

  return (
    <section class="oasis-card oasis-market" aria-busy={busy}>
      <div class="oasis-card-head">
        <h3>{t('oasis.market.title', 'Market Pulse')}</h3>
        <div class="oasis-row">
          {updated && <span class="oasis-muted oasis-mono">{updated}</span>}
          <button type="button" class="oasis-btn ghost sm" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
            {t('oasis.market.presets', 'Watchlist')}
          </button>
          <button type="button" class="oasis-icon-btn" disabled={busy} title={t('oasis.market.refresh', 'Refresh quotes')}
            aria-label={t('oasis.market.refresh', 'Refresh quotes')} onClick={() => void refresh()}>
            <IconSync size={14} class={busy ? 'oasis-spin' : undefined} />
          </button>
        </div>
      </div>

      {items.length > 0 ? (
        <div class="oasis-market-grid" data-cn={isCn ? '1' : '0'}>
          {items.map((q, idx) => {
            const rawDir = quoteDirection(q.changePct);
            const dir = rawDir === 'down' ? 'dn' : rawDir;
            const lbl = marketDisplayLabel(q, locale);
            return (
              <button key={q.symbol} type="button" class="oasis-market-tile" data-pin={idx === 0 ? '1' : '0'}
                title={t('oasis.market.pinHint', 'Click a symbol to pin it in the footer')}
                onClick={() => pinSymbol(q.symbol)}>
                <div class="oasis-market-top">
                  <span class="oasis-market-name">
                    {idx === 0 && (
                      <svg class="oasis-market-pin" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M4.2 2h3.6l-.5 3.1 1.5 1.4H3.2l1.5-1.4L4.2 2Z" />
                        <path d="M6 6.5V10.5" />
                      </svg>
                    )}
                    {lbl}
                  </span>
                  {lbl !== q.symbol && <span class="oasis-market-code">{q.symbol}</span>}
                </div>
                <div class="oasis-market-bot">
                  <strong class="oasis-market-price oasis-mono">{formatMarketPrice(q.price, q.currency)}</strong>
                  <span class="oasis-market-chg oasis-mono" data-dir={dir}>{formatMarketDeltaPct(q.changePct) || '0.00%'}</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div class="oasis-empty-box oasis-between">
          <span>{(settledEmpty || snapshot.market?.updatedAt) ? t('oasis.studio.unavailable', 'Quotes unavailable — check network or retry') : t('oasis.market.empty', 'Fetching live quotes…')}</span>
          {(settledEmpty || snapshot.market?.updatedAt) && (
            <button type="button" class="oasis-btn sm" disabled={busy} onClick={() => void refresh()}>{t('oasis.action.refresh', 'Retry')}</button>
          )}
        </div>
      )}

      {editing && (
        <div class="oasis-market-edit">
          <div class="oasis-market-chips">
            {MARKET_PRESETS.map((p) => (
              <button key={p.id} type="button" class="oasis-btn sm" data-active={String(symbols.includes(p.id))}
                onClick={() => togglePreset(p.id)}>
                {marketDisplayLabel({ symbol: p.id, label: p.label, zhLabel: p.zhLabel }, locale)}
              </button>
            ))}
            {symbols.filter((sym) => !MARKET_PRESET_MAP[sym]).map((sym) => {
              const q = items.find((item) => item.symbol === sym);
              const lbl = q ? marketDisplayLabel(q, locale) : sym;
              return (
                <button key={sym} type="button" class="oasis-btn sm" data-active="true" title={sym}
                  onClick={() => togglePreset(sym)}>
                  {lbl !== sym ? `${lbl} · ${sym}` : sym} ×
                </button>
              );
            })}
          </div>
          <form class="oasis-row" onSubmit={addCustom}>
            <input class="oasis-input" style={{ flex: 1 }} value={draft}
              placeholder={t('oasis.market.addPlaceholder', 'Add code (e.g. 688262, 600519, TSLA)')}
              onInput={(e) => setDraft((e.target as HTMLInputElement).value)} />
            <button type="submit" class="oasis-btn sm">{t('oasis.market.add', 'Add')}</button>
          </form>
        </div>
      )}
    </section>
  );
}
