import { useMemo, useRef, useLayoutEffect } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  formatCompactTokens,
  formatCurrency,
  formatLatencyMs,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioSnapshot } from '../types.js';
import { RequestTrends } from './AreaSparkline.js';
import { TodayUsage } from './TodayUsage.js';
import { defaultRequests, type RequestView } from './view-state.js';

interface DashboardTabProps {
  snapshot: StudioSnapshot;
  t: TranslatorFn;
  view: RequestView;
  setView: (patch: Partial<RequestView>) => void;
  reveal: (id: string) => void;
}

const ANOMALY_HINTS: Record<string, { key: OasisMessageKey; fallback: string }> = {
  'cache-drop': { key: 'oasis.dashboard.anomalyCacheDrop', fallback: 'Prompt cache hit rate fell sharply versus the prior turn.' },
  'model-switch': { key: 'oasis.dashboard.anomalyModelSwitch', fallback: 'Model changed mid-conversation, invalidating warm prefix cache.' },
  compaction: { key: 'oasis.dashboard.anomalyCompaction', fallback: 'Context window compaction occurred on this turn.' },
  '429-retry': { key: 'oasis.dashboard.anomalyRateLimit', fallback: 'Rate limit (HTTP 429) or retry loop detected.' },
};

export function DashboardTab({ snapshot, t, view, setView, reveal }: DashboardTabProps) {
  const { source, model, exact, anomalies, session, page, expandedId } = view;
  const explorer = useRef<HTMLElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const jump = useRef(false);
  const currentSession = snapshot.sessions.find((s) => s.conversationId === session);
  const filteredRequests = useMemo(() => {
    const q = model.trim().toLowerCase();
    return snapshot.requests.filter((r) => {
      if (session && r.conversationId !== session) return false;
      if (source !== 'all' && r.source !== source) return false;
      if (anomalies && !r.anomalies.length) return false;
      if (exact) return (r.modelId ?? r.model) === model;
      return !q || [r.model, r.modelId ?? '', r.source, r.id, ...r.anomalies].some((text) => text.toLowerCase().includes(q));
    }).sort((a, b) => b.ts - a.ts);
  }, [snapshot.requests, session, source, model, exact, anomalies]);

  const totals = useMemo(() => {
    let tokens = 0;
    let cache = 0;
    let input = 0;
    let cost = 0, missing = 0;
    let tpsSum = 0;
    let tpsCount = 0;
    for (const r of filteredRequests) {
      tokens += r.inputTokens + r.cacheReadTokens + r.outputTokens;
      cache += r.cacheReadTokens;
      input += r.inputTokens + r.cacheReadTokens;
      if (r.costKnown === false) missing++;
      else cost += r.costUsd;
      if (r.tps > 0) { tpsSum += r.tps; tpsCount++; }
    }
    return {
      tokens,
      cost, missing,
      cachePct: input > 0 ? (cache / input) * 100 : null,
      avgTps: tpsCount > 0 ? tpsSum / tpsCount : null,
    };
  }, [filteredRequests]);

  const count = filteredRequests.length;
  const pageSize = 20;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const expandedIndex = expandedId ? filteredRequests.findIndex((r) => r.id === expandedId) : -1;
  const visiblePage = expandedIndex < 0 ? Math.min(page, pages - 1) : Math.floor(expandedIndex / pageSize);
  const filter = (patch: Partial<RequestView>) => setView({ ...patch, page: 0, expandedId: null });
  const inspect = (id: string) => {
    const index = filteredRequests.findIndex((r) => r.id === id);
    if (index < 0) return;
    jump.current = true;
    setView({ expandedId: id, page: Math.floor(index / pageSize) });
  };
  useLayoutEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    selected.current?.focus?.({ preventScroll: true });
    selected.current?.scrollIntoView?.({ block: 'center' });
  });

  return (
    <>
      {!session && <TodayUsage snapshot={snapshot} t={t} model={exact ? model : ''} onModel={(key) => {
        filter({ ...defaultRequests, model: key, exact: !!key });
        explorer.current?.scrollIntoView?.({ block: 'start' });
      }} />}
      <section class="oasis-explorer" ref={explorer}>
        <div class="oasis-between">
          <h3>{snapshot.requests.length
            ? t('oasis.studio.recent', undefined, { n: count })
            : t('oasis.dashboard.awaiting')}</h3>
          {(session || source !== 'all' || model || anomalies) &&
            <button class="oasis-btn ghost sm" type="button" onClick={() => setView(defaultRequests)}>{t('oasis.studio.clearFilters')}</button>}
        </div>
        {session && <div class="oasis-scope">
          {currentSession && <button class="oasis-btn sm" type="button" onClick={() => reveal(currentSession.conversationId)}>
            ← {t('oasis.studio.sessionBack')}</button>}
          <span class="oasis-truncate" title={session}>{currentSession?.title || session}</span>
        </div>}
        <div class="oasis-query">
          <div class="oasis-seg" role="group" aria-label={t('oasis.dashboard.sourceFilterAria')}>
            {(['all', 'app', 'cli', 'acp'] as const).map((src) => (
              <button key={src} type="button" aria-pressed={source === src} data-active={String(source === src)}
                onClick={() => filter({ source: src })}>{src === 'all' ? t('oasis.studio.all') : src.toUpperCase()}</button>
            ))}
          </div>
          <input class="oasis-input" type="search" value={model}
            aria-label={t('oasis.dashboard.filterModel')} placeholder={t('oasis.dashboard.filterModel')}
            onInput={(e) => filter({ model: e.currentTarget.value, exact: false })} />
          <button type="button" aria-pressed={anomalies} class={`oasis-btn ${anomalies ? 'primary' : ''}`}
            onClick={() => filter({ anomalies: !anomalies })}>{t('oasis.dashboard.anomalies')}</button>
        </div>
      </section>

      {count > 0 && <>
        <div class="oasis-kpi-grid">
          <div class="oasis-card">
            <span class="oasis-kv-label">{t('oasis.dashboard.totalTokens', 'Total Tokens')}</span>
            <span class="oasis-kv-val">{formatCompactTokens(totals.tokens)}</span>
            <span class="oasis-muted">{filteredRequests.length} {t('oasis.dashboard.reqsUnit', 'reqs')}</span>
          </div>
          <div class="oasis-card">
            <span class="oasis-kv-label">{t('oasis.telemetry.cacheHit', 'Cache Hit')}</span>
            <span class="oasis-kv-val" style={{ color: 'var(--oasis-ok)' }}>{totals.cachePct === null ? '—' : `${totals.cachePct.toFixed(1)}%`}</span>
            <span class="oasis-muted">{t('oasis.dashboard.prefixReuse', 'Prefix reuse')}</span>
          </div>
          <div class="oasis-card">
            <span class="oasis-kv-label">{t('oasis.telemetry.speed', 'Decode TPS')}</span>
            <span class="oasis-kv-val" style={{ color: 'var(--oasis-accent)' }}>{totals.avgTps?.toFixed(1) ?? '—'}</span>
            <span class="oasis-muted">{t('oasis.dashboard.tokensPerSec', 'tokens / sec')}</span>
          </div>
          <div class="oasis-card">
            <span class="oasis-kv-label">{t('oasis.telemetry.cost', 'Est. Cost')}</span>
            <span class="oasis-kv-val">{totals.missing === count ? '—' : (totals.missing ? '≥ ' : '') + formatCurrency(totals.cost, snapshot.currency, snapshot.fxRates)}</span>
            <span class="oasis-muted">{totals.missing ? t('oasis.studio.unpriced', undefined, { n: totals.missing }) : t('oasis.dashboard.apiRef')}</span>
          </div>
        </div>

        <RequestTrends rows={filteredRequests} t={t} inspect={inspect} />
      </>}
      <section class="oasis-card oasis-requests">
        <div class="oasis-card-head">
          <h3>{t('oasis.dashboard.requests')}</h3>
          {pages > 1 && <div class="oasis-row">
            <button class="oasis-btn sm" disabled={!visiblePage} onClick={() => setView({ page: visiblePage - 1, expandedId: null })}>{t('oasis.action.prev')}</button>
            <span class="oasis-muted" aria-live="polite">{visiblePage + 1} / {pages}</span>
            <button class="oasis-btn sm" disabled={visiblePage >= pages - 1} onClick={() => setView({ page: visiblePage + 1, expandedId: null })}>{t('oasis.action.next')}</button>
          </div>}
        </div>
        {!count && <div class="oasis-muted">{t('oasis.dashboard.noMatches')}</div>}
        <div>
          {filteredRequests.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map((r) => {
            const expanded = expandedId === r.id;
            const totalIn = r.inputTokens + r.cacheReadTokens;
            const hit = totalIn ? (100 * r.cacheReadTokens / totalIn).toFixed(1) + '%' : '—';
            return (
              <div class="oasis-request" key={r.id}>
                <button type="button" class="oasis-request-row" aria-expanded={expanded} ref={expanded ? selected : undefined}
                  onClick={() => setView({ page: visiblePage, expandedId: expanded ? null : r.id })}>
                  <span class="oasis-pill">{r.source.toUpperCase()}</span>
                  <span><strong class="oasis-truncate" title={r.model}>{r.model}</strong>
                    <small>{new Date(r.ts).toLocaleTimeString()} · {formatCompactTokens(totalIn + r.outputTokens)} tokens</small></span>
                  <span class="oasis-request-tags">{r.anomalies.map((tag) =>
                    <span key={tag} class={`oasis-pill ${tag === '429-retry' ? 'err' : 'warn'}`}>
                      {tag === 'cache-drop' ? t('oasis.dashboard.cacheDrop') : tag}
                    </span>)}</span>
                  <span>{r.tps > 0 ? r.tps.toFixed(1) : '—'} {t('oasis.time.speedUnit')}<small>{t('oasis.dashboard.cachePrefix')} {hit}</small></span>
                  <span>{r.costKnown === false ? '—' : formatCurrency(r.costUsd, snapshot.currency, snapshot.fxRates)}</span>
                  <span class="oasis-chevron" data-open={String(expanded)} aria-hidden="true">›</span>
                </button>
                {expanded && <div class="oasis-item-detail oasis-col">
                  <div class="oasis-between oasis-mono oasis-muted">
                    <span>{t('oasis.dashboard.idPrefix')} · {r.id}</span>
                    <span>{new Date(r.ts).toLocaleString()}</span>
                  </div>
                  <div class="oasis-between oasis-mono">
                    <span>{t('oasis.dashboard.tokenIn')} {r.inputTokens.toLocaleString()} · {t('oasis.dashboard.tokenCache')} {r.cacheReadTokens.toLocaleString()} · {t('oasis.dashboard.tokenOut')} {r.outputTokens.toLocaleString()}</span>
                    <span>{t('oasis.dashboard.ttftPrefix')} {formatLatencyMs(r.ttftMs > 0 ? r.ttftMs : null)}</span>
                  </div>
                  {r.anomalies.map((tag) => <span key={tag} class="oasis-muted"><strong>{tag}</strong> · {ANOMALY_HINTS[tag]
                    ? t(ANOMALY_HINTS[tag].key, ANOMALY_HINTS[tag].fallback) : t('oasis.dashboard.anomalyDetected')}</span>)}
                </div>}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
