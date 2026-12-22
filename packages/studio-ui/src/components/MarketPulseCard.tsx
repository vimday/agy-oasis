import { useState } from 'preact/hooks';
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
  type MarketSnapshot,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { IconSync } from './Icons.js';

interface Props {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

function direction(pct: number | null | undefined): 'up' | 'dn' | 'flat' {
  if (pct === null || pct === undefined || !Number.isFinite(pct) || Math.abs(pct) < 0.005) return 'flat';
  return pct > 0 ? 'up' : 'dn';
}

export function MarketPulseCard({ snapshot, onLocalPatch, onStatus, t }: Props) {
  const api = useStudioApi();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (snapshot.telemetryEnabled === false || snapshot.marketTickerEnabled === false) return null;

  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang ?? null);
  const symbols = normalizeMarketSymbols(snapshot.marketTickerSymbols?.length ? snapshot.marketTickerSymbols : DEFAULT_MARKET_SYMBOLS);
  const items = snapshot.market?.items ?? [];
  const updated = snapshot.market?.updatedAt
    ? new Date(snapshot.market.updatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    : '';

  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.callRpc<MarketSnapshot>('telemetry.getMarket', { forceRefresh: true });
      if (res.ok && res.data) onLocalPatch({ market: res.data });
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.studio.unavailable'));
    } finally {
      setBusy(false);
    }
  };

  const commitSymbols = async (next: string[]) => {
    const clean = normalizeMarketSymbols(next);
    const finalList = clean.length ? clean : [...DEFAULT_MARKET_SYMBOLS];
    const prev = snapshot.marketTickerSymbols;
    onLocalPatch({ marketTickerSymbols: finalList });
    try {
      await api.updateSettings({ marketTickerSymbols: finalList });
      await refresh();
    } catch (err) {
      onLocalPatch({ marketTickerSymbols: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed'));
    }
  };

  const togglePreset = (id: string) => {
    const has = symbols.includes(id);
    if (has && symbols.length <= 1) return;
    void commitSymbols(has ? symbols.filter((s) => s !== id) : [...symbols, id]);
  };

  const pinSymbol = (id: string) => {
    if (symbols[0] === id) return;
    const next = [id, ...symbols.filter((s) => s !== id)];
    const reordered = items.slice().sort((a, b) => next.indexOf(a.symbol) - next.indexOf(b.symbol));
    onLocalPatch({ marketTickerSymbols: next, market: { updatedAt: snapshot.market?.updatedAt ?? 0, items: reordered } });
    void api.updateSettings({ marketTickerSymbols: next }).catch(() => {});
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
        <div class="oasis-row" style={{ gap: '6px' }}>
          {updated && <span class="oasis-muted" style={{ fontSize: '11px' }}>{updated}</span>}
          <button type="button" class="oasis-btn ghost sm" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
            {t('oasis.market.presets', 'Watchlist')}
          </button>
          <button type="button" class="oasis-btn ghost sm" disabled={busy} title={t('oasis.market.refresh', 'Refresh quotes')}
            aria-label={t('oasis.market.refresh', 'Refresh quotes')} onClick={() => void refresh()}>
            <IconSync size={13} />
          </button>
        </div>
      </div>

      {items.length > 0 ? (
        <div class="oasis-market-grid">
          {items.map((q, idx) => {
            const dir = direction(q.changePct);
            const lbl = marketDisplayLabel(q, locale);
            return (
              <button key={q.symbol} type="button" class="oasis-market-tile" data-pin={idx === 0 ? '1' : '0'}
                title={t('oasis.market.pinHint', 'Click a symbol to pin it in the footer')}
                onClick={() => pinSymbol(q.symbol)}>
                <div class="oasis-market-top">
                  <span class="oasis-market-name">{lbl}</span>
                  {lbl !== q.symbol && <span class="oasis-market-code">{q.symbol}</span>}
                  {idx === 0 && <span class="oasis-market-pin" aria-hidden="true" />}
                </div>
                <div class="oasis-market-bot">
                  <strong class="oasis-market-price">{formatMarketPrice(q.price, q.currency)}</strong>
                  <span class="oasis-market-chg" data-dir={dir}>{formatMarketDeltaPct(q.changePct) || '0.00%'}</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div class="oasis-muted" style={{ fontSize: '12px' }}>{t('oasis.market.empty', 'Fetching live quotes…')}</div>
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
          <form class="oasis-row" style={{ gap: '6px' }} onSubmit={addCustom}>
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
