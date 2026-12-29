import { useState, useMemo, useRef, useLayoutEffect } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  formatCompactTokens,
  formatCurrency,
  formatLatencyMs,
  formatUsageCost,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioHostActions } from '../transport.js';
import type { RequestLogItem, StudioSnapshot } from '../types.js';
import { RequestTrends } from './AreaSparkline.js';
import { CacheAdvisorCard } from './CacheAdvisorCard.js';
import { TodayUsage } from './TodayUsage.js';
import { IconDownload } from './Icons.js';
import { downloadRequests, measurement, rankRequests, requestCost, requestTokens } from './usage-data.js';
import { defaultRequests, type RequestSortKey, type RequestView } from './view-state.js';

interface DashboardTabProps {
  snapshot: StudioSnapshot;
  t: TranslatorFn;
  view: RequestView;
  setView: (patch: Partial<RequestView>) => void;
  reveal: (id: string) => void;
  onStatus?: (msg: string) => void;
  hostActions?: StudioHostActions;
}

const ANOMALY_HINTS: Record<string, { key: OasisMessageKey; fallback: string }> = {
  'cache-drop': { key: 'oasis.dashboard.anomalyCacheDrop', fallback: 'Prompt cache hit rate fell sharply versus the prior turn.' },
  'model-switch': { key: 'oasis.dashboard.anomalyModelSwitch', fallback: 'Model changed mid-conversation, invalidating warm prefix cache.' },
  compaction: { key: 'oasis.dashboard.anomalyCompaction', fallback: 'Context window compaction occurred on this turn.' },
  '429-retry': { key: 'oasis.dashboard.anomalyRateLimit', fallback: 'Rate limit (HTTP 429) or retry loop detected.' },
};

function anomalyHint(tag: string, t: TranslatorFn): string {
  const hint = ANOMALY_HINTS[tag];
  return hint ? t(hint.key, hint.fallback) : t('oasis.dashboard.anomalyDetected', 'Detected anomaly.');
}

function anomalyPillLabel(tag: string, t: TranslatorFn): string {
  if (tag === 'cache-drop') return t('oasis.dashboard.cacheDrop', 'cache-drop');
  const text = anomalyHint(tag, t).trim();
  return text.split(/[,;，；。.]/)[0]?.trim() || text;
}

function ExportRequests({ rows, t }: { rows: RequestLogItem[]; t: TranslatorFn }) {
  const details = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(false);
  const dismiss = () => {
    if (details.current) details.current.open = false;
    trigger.current?.focus?.();
  };
  const save = (format: 'csv' | 'json') => {
    try { downloadRequests(rows, format); setFailed(false); }
    catch { setFailed(true); }
    dismiss();
  };
  return <>
    <details ref={details} class="oasis-export" onKeyDown={(e) => {
      if (e.key === 'Escape' && e.currentTarget.open) { e.preventDefault(); e.stopPropagation(); dismiss(); }
    }} onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.open = false;
    }}>
      <summary class="oasis-btn sm" ref={trigger}><IconDownload />{t('oasis.usage.exportCount', undefined, { n: rows.length })}</summary>
      <div onMouseDown={(e) => e.preventDefault()}>
        <button type="button" class="oasis-btn ghost sm" onClick={() => save('csv')}>{t('oasis.usage.exportCsv')}</button>
        <button type="button" class="oasis-btn ghost sm" onClick={() => save('json')}>{t('oasis.usage.exportJson')}</button>
      </div>
    </details>
    {failed && <span role="alert" class="oasis-error">{t('oasis.atelier.exportFailed')}</span>}
  </>;
}

export function DashboardTab({ snapshot, t, view, setView, reveal, onStatus, hostActions }: DashboardTabProps) {
  const { source, model, exact, anomalies, sortBy, session, page, expandedId } = view;
  const explorer = useRef<HTMLElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const jump = useRef(false);
  const currentSession = snapshot.sessions.find((s) => s.conversationId === session);
  const recent = useMemo(() => {
    const q = model.trim().toLowerCase();
    return snapshot.requests.filter((r) => {
      if (session && r.conversationId !== session) return false;
      if (source !== 'all' && r.source !== source) return false;
      if (anomalies && !r.anomalies.length) return false;
      if (exact) return (r.modelId ?? r.model) === model;
      return !q || [r.model, r.modelId ?? '', r.source, r.id, r.conversationId ?? '', ...r.anomalies].some((text) => text.toLowerCase().includes(q));
    }).sort((a, b) => b.ts - a.ts);
  }, [snapshot.requests, session, source, model, exact, anomalies]);
  const filteredRequests = useMemo(() => rankRequests(recent, sortBy), [recent, sortBy]);

  const totals = useMemo(() => {
    let tokens = 0;
    let cache = 0;
    let input = 0;
    let cost = 0, missing = 0;
    let tpsSum = 0;
    let tpsCount = 0;
    for (const r of recent) {
      tokens += requestTokens(r);
      cache += r.cacheReadTokens;
      input += r.inputTokens + r.cacheReadTokens;
      const price = requestCost(r);
      if (price === null) missing++;
      else cost += price;
      if (measurement(r.tps) !== null) { tpsSum += r.tps; tpsCount++; }
    }
    return {
      tokens,
      cost, missing,
      cachePct: input > 0 ? (cache / input) * 100 : null,
      avgTps: tpsCount > 0 ? tpsSum / tpsCount : null,
    };
  }, [recent]);

  const count = filteredRequests.length;
  const hasFilters = !!(session || source !== 'all' || model || anomalies);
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

  const today = !session && <>
    <TodayUsage snapshot={snapshot} t={t} model={exact ? model : ''} onModel={(key) => {
      filter({ model: key, exact: !!key });
      explorer.current?.scrollIntoView?.({ block: 'start' });
    }} />
    <CacheAdvisorCard snapshot={snapshot} onStatus={onStatus} hostActions={hostActions} onInspectSession={(cid) => {
      filter({ session: cid });
      explorer.current?.scrollIntoView?.({ block: 'start' });
    }} />
  </>;
  if (!snapshot.requests.length && !hasFilters) return <>
    {today}
    <div class="oasis-card oasis-empty">{t('oasis.dashboard.awaiting')}</div>
  </>;

  return (
    <>
      {today}
      <section class="oasis-explorer" ref={explorer}>
        <div class="oasis-between">
          <h3 aria-live="polite">{snapshot.requests.length
            ? t('oasis.studio.recent', undefined, { n: hasFilters ? count + ' / ' + snapshot.requests.length : count })
            : t('oasis.dashboard.awaiting')}</h3>
          {hasFilters &&
            <button class="oasis-btn ghost sm" type="button" onClick={() => setView({ ...defaultRequests, sortBy })}>{t('oasis.studio.clearFilters')}</button>}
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
          <button type="button" aria-pressed={anomalies} class="oasis-btn" data-active={String(anomalies)}
            onClick={() => filter({ anomalies: !anomalies })}>{t('oasis.dashboard.anomalies')}</button>
        </div>
      </section>

      {count > 0 && <>
        <div class="oasis-kpi-grid" data-deck="true">
          <div class="oasis-kpi-bay" data-tone="tokens">
            <span class="oasis-kv-label">{t('oasis.dashboard.totalTokens', 'Total Tokens')}</span>
            <span class="oasis-kv-val">{formatCompactTokens(totals.tokens)}</span>
            <span class="oasis-kpi-sub">{filteredRequests.length} {t('oasis.dashboard.reqsUnit', 'reqs')}</span>
          </div>
          <div class="oasis-kpi-bay" data-tone="cache" data-health={totals.cachePct !== null && totals.cachePct < 25 ? 'low' : 'ok'}>
            <span class="oasis-kv-label">{t('oasis.telemetry.cacheHit', 'Cache Hit')}</span>
            <span class="oasis-kv-val">{totals.cachePct === null ? '—' : `${totals.cachePct.toFixed(1)}%`}</span>
            <span class="oasis-kpi-sub">{t('oasis.dashboard.prefixReuse', 'Prefix reuse')}</span>
          </div>
          <div class="oasis-kpi-bay" data-tone="speed">
            <span class="oasis-kv-label">{t('oasis.telemetry.speed', 'Decode TPS')}</span>
            <span class="oasis-kv-val">{totals.avgTps?.toFixed(1) ?? '—'}</span>
            <span class="oasis-kpi-sub">{t('oasis.dashboard.tokensPerSec', 'tokens / sec')}</span>
          </div>
          <div class="oasis-kpi-bay" data-tone="cost">
            <span class="oasis-kv-label">{t('oasis.telemetry.cost', 'Est. Cost')}</span>
            <span class="oasis-kv-val">{formatUsageCost(formatCurrency(totals.cost, snapshot.currency, snapshot.fxRates), count, totals.missing)}</span>
            <span class="oasis-kpi-sub">{totals.missing ? t('oasis.studio.unpriced', undefined, { n: totals.missing }) : t('oasis.dashboard.apiRef')}</span>
          </div>
        </div>

        <RequestTrends rows={recent} t={t} inspect={inspect} />
      </>}
      <section class="oasis-card oasis-requests">
        <div class="oasis-card-head">
          <h3>{t('oasis.dashboard.requests')}</h3>
          {count > 0 && <div class="oasis-row oasis-request-actions">
            <select class="oasis-select oasis-sort-select" value={sortBy} aria-label={t('oasis.usage.sortBy')}
              onChange={(e) => filter({ sortBy: e.currentTarget.value as RequestSortKey })}>
              <option value="newest">{t('oasis.usage.sortNewest')}</option>
              <option value="cost">{t('oasis.usage.sortCost')}</option>
              <option value="tokens">{t('oasis.usage.sortTokens')}</option>
              <option value="ttft">{t('oasis.usage.sortTtft')}</option>
              <option value="tps">{t('oasis.usage.sortTps')}</option>
            </select>
            <ExportRequests rows={filteredRequests} t={t} />
          </div>}
        </div>
        {pages > 1 && <div class="oasis-pagination">
          <button type="button" class="oasis-btn sm" disabled={!visiblePage}
            onClick={() => setView({ page: visiblePage - 1, expandedId: null })}>{t('oasis.action.prev')}</button>
          <span class="oasis-muted" aria-live="polite">{visiblePage + 1} / {pages}</span>
          <button type="button" class="oasis-btn sm" disabled={visiblePage >= pages - 1}
            onClick={() => setView({ page: visiblePage + 1, expandedId: null })}>{t('oasis.action.next')}</button>
        </div>}
        {!count && (
          <div class="oasis-empty-box oasis-col">
            <span>{t('oasis.dashboard.noMatches')}</span>
            {hasFilters && (
              <button type="button" class="oasis-btn sm" onClick={() => setView({ ...defaultRequests, sortBy })}>
                {t('oasis.studio.clearFilters')}
              </button>
            )}
          </div>
        )}
        <div>
          {filteredRequests.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map((r) => {
            const expanded = expandedId === r.id;
            const totalIn = r.inputTokens + r.cacheReadTokens;
            const cost = requestCost(r);
            const latency = formatLatencyMs(measurement(r.ttftMs));
            const speed = (measurement(r.tps)?.toFixed(1) ?? '—') + ' ' + t('oasis.time.speedUnit');
            const hit = totalIn ? (100 * r.cacheReadTokens / totalIn).toFixed(1) + '%' : '—';
            return (
              <div class="oasis-request" key={r.id}>
                <button type="button" class="oasis-request-row" aria-expanded={expanded} ref={expanded ? selected : undefined}
                  onClick={() => setView({ page: visiblePage, expandedId: expanded ? null : r.id })}>
                  <span class="oasis-pill">{r.source.toUpperCase()}</span>
                  <span><strong class="oasis-truncate" title={r.model}>{r.model}</strong>
                    <small>{new Date(r.ts).toLocaleTimeString()} · {formatCompactTokens(requestTokens(r))} {t('oasis.usage.tokensUnit', 'tokens')}</small></span>
                  <span class="oasis-request-tags">{r.anomalies.map((tag) =>
                    <span key={tag} class={`oasis-pill ${tag === '429-retry' ? 'err' : 'warn'}`} title={anomalyHint(tag, t)}>
                      {anomalyPillLabel(tag, t)}
                    </span>)}</span>
                  <span class="oasis-mono">{sortBy === 'ttft' ? t('oasis.dashboard.ttftPrefix') + ' ' + latency : speed}<small>{t('oasis.dashboard.cachePrefix')} {hit}</small></span>
                  <span class="oasis-mono">{cost === null ? '—' : formatCurrency(cost, snapshot.currency, snapshot.fxRates)}</span>
                  <svg class="oasis-chevron" data-open={String(expanded)} width="14" height="14" viewBox="0 0 16 16"
                    fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m6 4 4 4-4 4" />
                  </svg>
                </button>
                {expanded && <div class="oasis-item-detail oasis-col">
                  <div class="oasis-between oasis-mono oasis-muted">
                    <span>{t('oasis.dashboard.idPrefix')} · {r.id}</span>
                    <span>{new Date(r.ts).toLocaleString()}</span>
                  </div>
                  <div class="oasis-between oasis-mono">
                    <span>{t('oasis.dashboard.tokenIn')} {r.inputTokens.toLocaleString()} · {t('oasis.dashboard.tokenCache')} {r.cacheReadTokens.toLocaleString()} · {t('oasis.dashboard.tokenOut')} {r.outputTokens.toLocaleString()}</span>
                    <span>{sortBy === 'ttft' ? speed : t('oasis.dashboard.ttftPrefix') + ' ' + latency}</span>
                  </div>
                  {r.anomalies.map((tag) => <span key={tag} class="oasis-muted">
                    {tag === 'cache-drop' && <><strong>{t('oasis.dashboard.cacheDrop', 'cache-drop')}</strong> · </>}
                    {anomalyHint(tag, t)}
                  </span>)}
                </div>}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
