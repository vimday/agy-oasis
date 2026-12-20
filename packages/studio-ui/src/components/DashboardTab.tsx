import { useMemo, useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  formatCompactTokens,
  formatCurrency,
  formatDurationMinutes,
  formatLatencyMs,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioSnapshot } from '../types.js';
import { AreaSparkline } from './AreaSparkline.js';
import { FocusRecapCard } from './FocusRecapCard.js';

interface DashboardTabProps {
  snapshot: StudioSnapshot;
  t: TranslatorFn;
}

const ANOMALY_HINTS: Record<string, { key: OasisMessageKey; fallback: string }> = {
  'cache-drop': { key: 'oasis.dashboard.anomalyCacheDrop', fallback: 'Prompt cache hit rate fell sharply versus the prior turn.' },
  'model-switch': { key: 'oasis.dashboard.anomalyModelSwitch', fallback: 'Model changed mid-conversation, invalidating warm prefix cache.' },
  compaction: { key: 'oasis.dashboard.anomalyCompaction', fallback: 'Context window compaction occurred on this turn.' },
  '429-retry': { key: 'oasis.dashboard.anomalyRateLimit', fallback: 'Rate limit (HTTP 429) or retry loop detected.' },
};

export function DashboardTab({ snapshot, t }: DashboardTabProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'app' | 'cli' | 'acp'>('all');
  const [query, setQuery] = useState('');
  const [onlyAnomalies, setOnlyAnomalies] = useState(false);
  const [expandedReqId, setExpandedReqId] = useState<string | null>(null);

  const [page, setPage] = useState(0);
  const filteredRequests = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.requests.filter((r) => {
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (onlyAnomalies && r.anomalies.length === 0) return false;
      if (q && !r.model.toLowerCase().includes(q) && !r.source.includes(q) && !r.anomalies.some((a) => a.includes(q))) {
        return false;
      }
      return true;
    }).sort((a, b) => b.ts - a.ts);
  }, [snapshot.requests, sourceFilter, query, onlyAnomalies]);

  const totals = useMemo(() => {
    let tokens = 0;
    let cache = 0;
    let input = 0;
    let cost = 0;
    let tpsSum = 0;
    let tpsCount = 0;
    for (const r of filteredRequests) {
      tokens += r.inputTokens + r.cacheReadTokens + r.outputTokens;
      cache += r.cacheReadTokens;
      input += r.inputTokens + r.cacheReadTokens;
      cost += r.costUsd;
      if (r.tps > 0) { tpsSum += r.tps; tpsCount++; }
    }
    return {
      tokens,
      cost,
      cachePct: input > 0 ? (cache / input) * 100 : null,
      avgTps: tpsCount > 0 ? tpsSum / tpsCount : null,
    };
  }, [filteredRequests]);

  const orderedReqs = useMemo(() => filteredRequests.slice(0, 32).reverse(), [filteredRequests]);
  const cacheCurve = orderedReqs.filter((r) => r.inputTokens + r.cacheReadTokens > 0).map((r) => {
    const den = r.inputTokens + r.cacheReadTokens;
    return den > 0 ? (r.cacheReadTokens / den) * 100 : 0;
  });
  const tpsCurve = orderedReqs.map((r) => r.tps).filter((tps) => tps > 0);

  const count = filteredRequests.length;
  const pageSize = 20;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const visiblePage = Math.min(page, pages - 1);
  const reset = () => { setPage(0); setExpandedReqId(null); };

  return (
    <>
      <FocusRecapCard snapshot={snapshot} t={t} />
      {snapshot.heatmap.length > 0 && (
        <section class="oasis-card">
          <div class="oasis-card-head">
            <h3>{t('oasis.dashboard.heatmap')}</h3>
            <span class="oasis-muted">{snapshot.heatmap[0].date} – {snapshot.heatmap.at(-1)?.date}</span>
          </div>
          <div class="oasis-heatmap">
            {snapshot.heatmap.map((d) => (
              <div key={d.date} class="oasis-heat-cell" data-level={d.level} role="img"
                aria-label={`${d.date} · ${d.turns} ${t('oasis.time.turnsUnit')} · ${formatDurationMinutes(d.focusMinutes)}`}
                title={`${d.date} · ${d.turns} ${t('oasis.time.turnsUnit')} · ${formatDurationMinutes(d.focusMinutes)}`} />
            ))}
          </div>
          <div class="oasis-heat-legend">
            {t('oasis.dashboard.less')}
            {[0, 1, 2, 3, 4].map((n) => <i key={n} class="oasis-heat-cell" data-level={n} />)}
            {t('oasis.dashboard.more')}
          </div>
        </section>
      )}
      <div class="oasis-between">
        <strong>{snapshot.requests.length
          ? t('oasis.studio.recent', undefined, { n: snapshot.requests.length })
          : t('oasis.dashboard.awaiting')}</strong>
        <div class="oasis-seg" role="group" aria-label={t('oasis.dashboard.sourceFilterAria')}>
          {(['all', 'app', 'cli', 'acp'] as const).map((src) => (
            <button key={src} type="button" aria-pressed={sourceFilter === src} data-active={String(sourceFilter === src)}
              onClick={() => { setSourceFilter(src); reset(); }}>
              {src === 'all' ? t('oasis.studio.all') : src.toUpperCase()}
            </button>
          ))}
        </div>
        <div class="oasis-row">
          <input class="oasis-input" type="search" style={{ width: '156px' }}
            aria-label={t('oasis.dashboard.filterModel')} placeholder={t('oasis.dashboard.filterModel')} value={query}
            onInput={(e) => { setQuery(e.currentTarget.value); reset(); }} />
          <button type="button" aria-pressed={onlyAnomalies} class={`oasis-btn ${onlyAnomalies ? 'primary' : ''}`}
            onClick={() => { setOnlyAnomalies(!onlyAnomalies); reset(); }}>{t('oasis.dashboard.anomalies')}</button>
        </div>
      </div>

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
            <span class="oasis-kv-val">{formatCurrency(totals.cost, snapshot.currency, snapshot.fxRates)}</span>
            <span class="oasis-muted">{t('oasis.dashboard.apiRef', 'API reference')}</span>
          </div>
        </div>

        <div class="oasis-grid">
          <section class="oasis-card">
            <h3>{t('oasis.dashboard.cacheCurve', 'Cache-Hit Curve')}</h3>
            <AreaSparkline id="cache" values={cacheCurve} color="var(--oasis-ok)" unit="%" maxHint={100} emptyLabel={t('oasis.dashboard.awaiting', 'Awaiting telemetry points…')} latestLabel={t('oasis.dashboard.latest', 'Latest')} />
          </section>
          <section class="oasis-card">
            <h3>{t('oasis.dashboard.speedCurve', 'Decode Speed (TPS)')}</h3>
            <AreaSparkline id="tps" values={tpsCurve} color="var(--oasis-accent)" unit={` ${t('oasis.time.speedUnit', 't/s')}`} emptyLabel={t('oasis.dashboard.awaiting', 'Awaiting telemetry points…')} latestLabel={t('oasis.dashboard.latest', 'Latest')} />
          </section>
        </div>
      </>}
      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.dashboard.requests')}</h3>
          {pages > 1 && <div class="oasis-row">
            <button class="oasis-btn sm" disabled={!visiblePage} onClick={() => setPage(visiblePage - 1)}>{t('oasis.action.prev')}</button>
            <span class="oasis-muted" aria-live="polite">{visiblePage + 1} / {pages}</span>
            <button class="oasis-btn sm" disabled={visiblePage >= pages - 1} onClick={() => setPage(visiblePage + 1)}>{t('oasis.action.next')}</button>
          </div>}
        </div>
        {filteredRequests.length === 0 ? (
          <div class="oasis-muted">{t('oasis.dashboard.noMatches', 'No matching telemetry requests.')}</div>
        ) : (
          <div class="oasis-col" style={{ gap: '2px' }}>
            {filteredRequests.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map((r) => {
              const expanded = expandedReqId === r.id;
              const totalIn = r.inputTokens + r.cacheReadTokens;
              const hitPct = totalIn > 0 ? `${((r.cacheReadTokens / totalIn) * 100).toFixed(1)}%` : '—';
              return (
                <div
                  key={r.id}
                  class="oasis-item interactive"
                  role="button"
                  tabIndex={0}
                  aria-expanded={expanded}
                  onClick={() => setExpandedReqId(expanded ? null : r.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedReqId(expanded ? null : r.id);
                    }
                  }}
                >
                  <div class="oasis-between">
                    <div class="oasis-row" style={{ gap: '5px' }}>
                      <span class="oasis-chevron" data-open={String(expanded)} aria-hidden="true">›</span>
                      <span class="oasis-pill">{r.source.toUpperCase()}</span>
                      <strong class="oasis-mono oasis-truncate" style={{ fontSize: '11.5px' }}>{r.model}</strong>
                      {r.anomalies.map((tag) => (
                        <span key={tag} class={`oasis-pill ${tag === '429-retry' ? 'err' : 'warn'}`}>
                          {tag === 'cache-drop' ? t('oasis.dashboard.cacheDrop', 'cache-drop') : tag}
                        </span>
                      ))}
                    </div>
                    <span class="oasis-mono oasis-muted" style={{ fontSize: '10.5px' }}>
                      {r.tps > 0 ? r.tps.toFixed(1) : '—'} {t('oasis.time.speedUnit', 't/s')} · {formatLatencyMs(r.ttftMs > 0 ? r.ttftMs : null)} · {formatCurrency(r.costUsd, snapshot.currency, snapshot.fxRates)}
                    </span>
                  </div>
                  <div class="oasis-muted oasis-mono" style={{ fontSize: '10.5px', paddingLeft: '12px' }}>
                    {t('oasis.dashboard.tokenIn', 'in')} {r.inputTokens.toLocaleString()} · {t('oasis.dashboard.tokenCache', 'cache')} {r.cacheReadTokens.toLocaleString()} ({hitPct}) · {t('oasis.dashboard.tokenOut', 'out')} {r.outputTokens.toLocaleString()} · {new Date(r.ts).toLocaleTimeString()}
                  </div>
                  {expanded && (
                    <div class="oasis-item-detail oasis-col">
                      <div class="oasis-between oasis-mono oasis-muted">
                        <span>{t('oasis.dashboard.idPrefix', 'ID')}: {r.id.slice(0, 24)}</span>
                        <span>{new Date(r.ts).toLocaleString()}</span>
                      </div>
                      <div class="oasis-between oasis-mono">
                        <span>{t('oasis.dashboard.cachePrefix', 'Cache')}: {hitPct} ({r.cacheReadTokens.toLocaleString()}/{totalIn.toLocaleString()})</span>
                        <span>{t('oasis.dashboard.ttftPrefix', 'TTFT')}: {formatLatencyMs(r.ttftMs > 0 ? r.ttftMs : null)} · {r.tps > 0 ? r.tps.toFixed(1) : '—'} {t('oasis.time.speedUnit', 't/s')}</span>
                      </div>
                      {r.anomalies.length > 0 && (
                        <div class="oasis-col" style={{ gap: '2px' }}>
                          {r.anomalies.map((tag) => (
                            <span key={tag} class="oasis-muted">• <strong>{tag}</strong>: {ANOMALY_HINTS[tag] ? t(ANOMALY_HINTS[tag].key, ANOMALY_HINTS[tag].fallback) : t('oasis.dashboard.anomalyDetected', 'Detected anomaly.')}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
