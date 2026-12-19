import { useMemo, useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import {
  formatCompactTokens,
  formatCurrency,
  formatDurationMinutes,
  formatLatencyMs,
} from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { CURRENCIES, studioApi } from '../api-client.js';
import type { StudioSnapshot } from '../types.js';
import { AreaSparkline } from './AreaSparkline.js';
import { FocusRecapCard } from './FocusRecapCard.js';

interface DashboardTabProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  t: TranslatorFn;
}

const ANOMALY_HINTS: Record<string, { key: OasisMessageKey; fallback: string }> = {
  'cache-drop': { key: 'oasis.dashboard.anomalyCacheDrop', fallback: 'Prompt cache hit rate fell sharply versus the prior turn.' },
  'model-switch': { key: 'oasis.dashboard.anomalyModelSwitch', fallback: 'Model changed mid-conversation, invalidating warm prefix cache.' },
  compaction: { key: 'oasis.dashboard.anomalyCompaction', fallback: 'Context window compaction occurred on this turn.' },
  '429-retry': { key: 'oasis.dashboard.anomalyRateLimit', fallback: 'Rate limit (HTTP 429) or retry loop detected.' },
};

export function DashboardTab({ snapshot, onLocalPatch, t }: DashboardTabProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'app' | 'cli' | 'acp'>('all');
  const [query, setQuery] = useState('');
  const [onlyAnomalies, setOnlyAnomalies] = useState(false);
  const [expandedReqId, setExpandedReqId] = useState<string | null>(null);

  const filteredRequests = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.requests.filter((r) => {
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (onlyAnomalies && r.anomalies.length === 0) return false;
      if (q && !r.model.toLowerCase().includes(q) && !r.source.includes(q) && !r.anomalies.some((a) => a.includes(q))) {
        return false;
      }
      return true;
    });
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
      cachePct: input > 0 ? (cache / input) * 100 : 0,
      avgTps: tpsCount > 0 ? tpsSum / tpsCount : 0,
    };
  }, [filteredRequests]);

  const orderedReqs = useMemo(() => [...filteredRequests].reverse().slice(-32), [filteredRequests]);
  const cacheCurve = orderedReqs.map((r) => {
    const den = r.inputTokens + r.cacheReadTokens;
    return den > 0 ? (r.cacheReadTokens / den) * 100 : 0;
  });
  const tpsCurve = orderedReqs.map((r) => r.tps);

  const handleCurrency = async (currency: string) => {
    onLocalPatch({ currency });
    try { await studioApi.setCurrency(currency); } catch {}
  };

  return (
    <div class="oasis-col" style={{ gap: '10px' }}>
      <div class="oasis-between">
        <div class="oasis-seg" role="group" aria-label={t('oasis.dashboard.sourceFilterAria', 'Source filter')}>
          {(['all', 'app', 'cli', 'acp'] as const).map((src) => (
            <button key={src} type="button" data-active={String(sourceFilter === src)} onClick={() => setSourceFilter(src)}>
              {src.toUpperCase()}
            </button>
          ))}
        </div>
        <div class="oasis-row">
          <span class="oasis-muted">{t('oasis.dashboard.currency', 'Currency')}</span>
          <select
            class="oasis-select"
            aria-label={t('oasis.dashboard.currency', 'Currency')}
            style={{ width: '88px' }}
            value={snapshot.currency}
            onChange={(e) => void handleCurrency((e.target as HTMLSelectElement).value)}
          >
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div class="oasis-kpi-grid">
        <div class="oasis-card">
          <span class="oasis-kv-label">{t('oasis.dashboard.totalTokens', 'Total Tokens')}</span>
          <span class="oasis-kv-val">{formatCompactTokens(totals.tokens)}</span>
          <span class="oasis-muted">{filteredRequests.length} {t('oasis.dashboard.reqsUnit', 'reqs')}</span>
        </div>
        <div class="oasis-card">
          <span class="oasis-kv-label">{t('oasis.telemetry.cacheHit', 'Cache Hit')}</span>
          <span class="oasis-kv-val" style={{ color: 'var(--oasis-ok)' }}>{totals.cachePct.toFixed(1)}%</span>
          <span class="oasis-muted">{t('oasis.dashboard.prefixReuse', 'Prefix reuse')}</span>
        </div>
        <div class="oasis-card">
          <span class="oasis-kv-label">{t('oasis.telemetry.speed', 'Decode TPS')}</span>
          <span class="oasis-kv-val" style={{ color: 'var(--oasis-accent)' }}>{totals.avgTps.toFixed(1)}</span>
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

      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.dashboard.heatmap', 'Activity Heatmap')}</h3>
          <span class="oasis-muted oasis-mono">{snapshot.heatmap.length}d · {snapshot.chronometer.streakDays}{t('oasis.companion.streakSuffix', 'd streak')}</span>
        </div>
        <div class="oasis-heatmap">
          {(snapshot.heatmap.length > 0
            ? snapshot.heatmap
            : Array.from({ length: 28 }, (_, i) => ({ date: `#${i + 1}`, turns: 0, focusMinutes: 0, level: 0 as const }))
          ).map((d) => (
            <div
              key={d.date}
              class="oasis-heat-cell"
              data-level={d.level}
              title={`${d.date}: ${d.turns} ${t('oasis.time.turnsUnit', 'turns')} · ${formatDurationMinutes(d.focusMinutes)}`}
            />
          ))}
        </div>
        <div class="oasis-heat-legend">
          <span>{t('oasis.dashboard.less', 'Less')}</span>
          <i class="oasis-heat-cell" data-level="0" />
          <i class="oasis-heat-cell" data-level="1" />
          <i class="oasis-heat-cell" data-level="2" />
          <i class="oasis-heat-cell" data-level="3" />
          <i class="oasis-heat-cell" data-level="4" />
          <span>{t('oasis.dashboard.more', 'More')}</span>
        </div>
      </section>

      <FocusRecapCard snapshot={snapshot} t={t} />

      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{t('oasis.dashboard.requests', 'Request Explorer')}</h3>
          <div class="oasis-row">
            <input
              class="oasis-input"
              style={{ width: '150px', padding: '4px 7px' }}
              placeholder={t('oasis.dashboard.filterModel', 'Filter model…')}
              value={query}
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            />
            <button
              type="button"
              class={`oasis-btn sm ${onlyAnomalies ? 'primary' : ''}`}
              onClick={() => setOnlyAnomalies((v) => !v)}
            >
              {t('oasis.dashboard.anomalies', 'Anomalies')}
            </button>
          </div>
        </div>
        {filteredRequests.length === 0 ? (
          <div class="oasis-muted">{t('oasis.dashboard.noMatches', 'No matching telemetry requests.')}</div>
        ) : (
          <div class="oasis-col" style={{ gap: '2px' }}>
            {filteredRequests.slice(0, 20).map((r) => {
              const expanded = expandedReqId === r.id;
              const totalIn = r.inputTokens + r.cacheReadTokens;
              const hitPct = totalIn > 0 ? ((r.cacheReadTokens / totalIn) * 100).toFixed(1) : '0.0';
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
                      {r.tps.toFixed(1)} {t('oasis.time.speedUnit', 't/s')} · {formatLatencyMs(r.ttftMs > 0 ? r.ttftMs : null)} · {formatCurrency(r.costUsd, snapshot.currency, snapshot.fxRates)}
                    </span>
                  </div>
                  <div class="oasis-muted oasis-mono" style={{ fontSize: '10.5px', paddingLeft: '12px' }}>
                    {t('oasis.dashboard.tokenIn', 'in')} {r.inputTokens.toLocaleString()} · {t('oasis.dashboard.tokenCache', 'cache')} {r.cacheReadTokens.toLocaleString()} ({hitPct}%) · {t('oasis.dashboard.tokenOut', 'out')} {r.outputTokens.toLocaleString()} · {new Date(r.ts).toLocaleTimeString()}
                  </div>
                  {expanded && (
                    <div class="oasis-item-detail oasis-col">
                      <div class="oasis-between oasis-mono oasis-muted">
                        <span>{t('oasis.dashboard.idPrefix', 'ID')}: {r.id.slice(0, 24)}</span>
                        <span>{new Date(r.ts).toLocaleString()}</span>
                      </div>
                      <div class="oasis-between oasis-mono">
                        <span>{t('oasis.dashboard.cachePrefix', 'Cache')}: {hitPct}% ({r.cacheReadTokens.toLocaleString()}/{totalIn.toLocaleString()})</span>
                        <span>{t('oasis.dashboard.ttftPrefix', 'TTFT')}: {formatLatencyMs(r.ttftMs > 0 ? r.ttftMs : null)} · {r.tps.toFixed(1)} {t('oasis.time.speedUnit', 't/s')}</span>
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
    </div>
  );
}
