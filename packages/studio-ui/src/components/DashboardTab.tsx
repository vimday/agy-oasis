import { useMemo, useRef, useLayoutEffect } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  formatCompactTokens,
  formatCurrency,
  formatLatencyMs,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { RequestLogItem, StudioSnapshot } from '../types.js';
import { RequestTrends } from './AreaSparkline.js';
import { TodayUsage } from './TodayUsage.js';
import { defaultRequests, type RequestSortKey, type RequestView } from './view-state.js';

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

function anomalyHint(tag: string, t: TranslatorFn): string {
  const hint = ANOMALY_HINTS[tag];
  return hint ? t(hint.key, hint.fallback) : t('oasis.dashboard.anomalyDetected', 'Detected anomaly.');
}

function anomalyPillLabel(tag: string, t: TranslatorFn): string {
  if (tag === 'cache-drop') return t('oasis.dashboard.cacheDrop', 'cache-drop');
  const text = anomalyHint(tag, t).trim();
  return text.split(/[,;，；。.]/)[0]?.trim() || text;
}

function sortMetric(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a - b) * dir;
}

function compareRequests(a: RequestLogItem, b: RequestLogItem, sortBy: RequestSortKey): number {
  switch (sortBy) {
    case 'cost':
      return sortMetric(
        a.costKnown === false || !Number.isFinite(a.costUsd) ? null : a.costUsd,
        b.costKnown === false || !Number.isFinite(b.costUsd) ? null : b.costUsd,
        -1,
      ) || b.ts - a.ts;
    case 'tokens':
      return ((b.inputTokens + b.cacheReadTokens + b.outputTokens) - (a.inputTokens + a.cacheReadTokens + a.outputTokens)) || b.ts - a.ts;
    case 'ttft':
      return sortMetric(a.ttftMs > 0 ? a.ttftMs : null, b.ttftMs > 0 ? b.ttftMs : null, -1) || b.ts - a.ts;
    case 'tps':
      return sortMetric(a.tps > 0 ? a.tps : null, b.tps > 0 ? b.tps : null, 1) || b.ts - a.ts;
    default:
      return b.ts - a.ts;
  }
}

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadRequests(rows: RequestLogItem[], format: 'csv' | 'json') {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
  let content: string;
  let mime: string;
  if (format === 'json') {
    content = JSON.stringify(rows, null, 2);
    mime = 'application/json;charset=utf-8';
  } else {
    const header = ['id', 'timestamp', 'source', 'model', 'modelId', 'conversationId', 'inputTokens', 'cacheReadTokens', 'outputTokens', 'totalTokens', 'ttftMs', 'tps', 'costUsd', 'costKnown', 'anomalies'];
    const lines = [
      header.join(','),
      ...rows.map((r) => [
        r.id,
        new Date(r.ts).toISOString(),
        r.source,
        r.model,
        r.modelId ?? '',
        r.conversationId ?? '',
        r.inputTokens,
        r.cacheReadTokens,
        r.outputTokens,
        r.inputTokens + r.cacheReadTokens + r.outputTokens,
        r.ttftMs > 0 ? r.ttftMs : '',
        r.tps > 0 ? r.tps : '',
        r.costKnown === false ? '' : r.costUsd,
        r.costKnown === false ? 'false' : 'true',
        r.anomalies.join(';'),
      ].map(csvCell).join(',')),
    ];
    content = lines.join('\r\n');
    mime = 'text/csv;charset=utf-8';
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `oasis-usage-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DashboardTab({ snapshot, t, view, setView, reveal }: DashboardTabProps) {
  const { source, model, exact, anomalies, sortBy, session, page, expandedId } = view;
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
    }).sort((a, b) => compareRequests(a, b, sortBy));
  }, [snapshot.requests, session, source, model, exact, anomalies, sortBy]);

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
          {(session || source !== 'all' || model || anomalies || sortBy !== 'newest') &&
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
          <select class="oasis-select oasis-sort-select" value={sortBy} aria-label={t('oasis.usage.sortNewest', 'Newest')}
            onChange={(e) => filter({ sortBy: e.currentTarget.value as RequestSortKey })}>
            <option value="newest">{t('oasis.usage.sortNewest', 'Newest')}</option>
            <option value="cost">{t('oasis.usage.sortCost', 'Cost ↓')}</option>
            <option value="tokens">{t('oasis.usage.sortTokens', 'Tokens ↓')}</option>
            <option value="ttft">{t('oasis.usage.sortTtft', 'TTFT ↓')}</option>
            <option value="tps">{t('oasis.usage.sortTps', 'TPS ↑')}</option>
          </select>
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
          <div class="oasis-row">
            {count > 0 && <>
              <button type="button" class="oasis-btn ghost sm" onClick={() => downloadRequests(filteredRequests, 'csv')}>
                {t('oasis.usage.exportCsv', 'CSV')}
              </button>
              <button type="button" class="oasis-btn ghost sm" onClick={() => downloadRequests(filteredRequests, 'json')}>
                {t('oasis.usage.exportJson', 'JSON')}
              </button>
            </>}
            {pages > 1 && <>
              <button class="oasis-btn sm" disabled={!visiblePage} onClick={() => setView({ page: visiblePage - 1, expandedId: null })}>{t('oasis.action.prev')}</button>
              <span class="oasis-muted" aria-live="polite">{visiblePage + 1} / {pages}</span>
              <button class="oasis-btn sm" disabled={visiblePage >= pages - 1} onClick={() => setView({ page: visiblePage + 1, expandedId: null })}>{t('oasis.action.next')}</button>
            </>}
          </div>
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
                    <small>{new Date(r.ts).toLocaleTimeString()} · {formatCompactTokens(totalIn + r.outputTokens)} {t('oasis.usage.tokensUnit', 'tokens')}</small></span>
                  <span class="oasis-request-tags">{r.anomalies.map((tag) =>
                    <span key={tag} class={`oasis-pill ${tag === '429-retry' ? 'err' : 'warn'}`} title={anomalyHint(tag, t)}>
                      {anomalyPillLabel(tag, t)}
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
