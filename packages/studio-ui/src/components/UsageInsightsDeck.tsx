import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { resolveEffectiveLocale, toZhTw } from '@agy-oasis/i18n/studio';
import { formatCompactTokens, formatCurrency, formatLatencyMs, formatUsageCost } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { RequestLogItem, StudioSnapshot } from '../types.js';
import { copyStudioText } from '../clipboard.js';
import { backendKeyOf, measurement, requestCost, requestTokens, returnedModel } from './usage-data.js';

const VARIANT_ID_RE = /(?:^|[-_])(control|treatment|canary|shadow|exp|experiment)(?:$|[-_])/i;

export interface ExactModelIdentity {
  backendId: string; requestedId: string; enumTag: string; enumFull: string; isVariant: boolean; showChip: boolean;
}

export function resolveExactModelId(r: Pick<RequestLogItem, 'model' | 'responseModel' | 'responseModelFull' | 'requestedModel' | 'modelEnum' | 'modelEnumName'>): ExactModelIdentity {
  const backendId = returnedModel(r);
  const requestedId = (r.requestedModel || '').trim();
  const enumName = (r.modelEnumName || '').trim();
  const enumShort = enumName ? enumName.replace(/^MODEL_PLACEHOLDER_/i, '') : '';
  const enumTag = enumShort || (r.modelEnum != null ? `#${r.modelEnum}` : '');
  const enumFull = enumName ? `${enumName}${r.modelEnum != null ? ` (#${r.modelEnum})` : ''}` : (r.modelEnum != null ? `#${r.modelEnum}` : '');
  const isVariant = VARIANT_ID_RE.test(backendId);
  const showChip = Boolean(backendId && backendId.toLowerCase() !== (r.model || '').trim().toLowerCase());
  return { backendId, requestedId, enumTag, enumFull, isVariant, showChip };
}

function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo));
}

export interface UsageTelemetryTotals {
  count: number; tokens: number; cacheRead: number; freshIn: number; output: number; thinking: number; reply: number;
  cachePct: number | null; thinkingPct: number | null; avgTps: number | null; peakTps: number | null;
  p50TtftMs: number | null; p90TtftMs: number | null; cost: number; missing: number;
}

function addSpeedSample(r: RequestLogItem, acc: { tpsSum: number; tpsCount: number; spdOut: number; spdSec: number }): number | null {
  if (r.role === 'compaction' || r.role === 'checkpoint') return null;
  const spd = measurement(r.tps);
  if (spd === null) return null;
  acc.tpsSum += spd; acc.tpsCount += 1;
  if (r.outputTokens > 0 && spd > 0) {
    acc.spdOut += r.outputTokens;
    acc.spdSec += r.outputTokens / spd;
  }
  return spd;
}

export function computeUsageTelemetry(rows: readonly RequestLogItem[]): UsageTelemetryTotals {
  let tokens = 0, cacheRead = 0, freshIn = 0, output = 0, thinking = 0, reply = 0, cost = 0, missing = 0, peakTps: number | null = null;
  const spdAcc = { tpsSum: 0, tpsCount: 0, spdOut: 0, spdSec: 0 };
  const ttfts: number[] = [];
  for (const r of rows) {
    tokens += requestTokens(r); cacheRead += r.cacheReadTokens; freshIn += r.inputTokens; output += r.outputTokens;
    const th = r.thinkingTokens && r.thinkingTokens > 0 ? r.thinkingTokens : 0;
    thinking += th; reply += r.responseTokens && r.responseTokens > 0 ? r.responseTokens : Math.max(0, r.outputTokens - th);
    const price = requestCost(r);
    if (price === null) missing++; else cost += price;
    const spd = addSpeedSample(r, spdAcc);
    if (spd !== null && (peakTps === null || spd > peakTps)) peakTps = spd;
    if (r.role !== 'compaction' && r.role !== 'checkpoint') { const ttft = measurement(r.ttftMs); if (ttft !== null) ttfts.push(ttft); }
  }
  ttfts.sort((a, b) => a - b);
  const totalIn = freshIn + cacheRead;
  return {
    count: rows.length, tokens, cacheRead, freshIn, output, thinking, reply,
    cachePct: totalIn > 0 ? (cacheRead / totalIn) * 100 : null,
    thinkingPct: output > 0 && thinking > 0 ? (thinking / output) * 100 : null,
    avgTps: spdAcc.spdSec > 0 ? spdAcc.spdOut / spdAcc.spdSec : (spdAcc.tpsCount > 0 ? spdAcc.tpsSum / spdAcc.tpsCount : null), peakTps,
    p50TtftMs: percentile(ttfts, 0.5), p90TtftMs: percentile(ttfts, 0.9), cost, missing,
  };
}

export interface ExactModelRow {
  key: string; backendId: string; displayName: string; requestedId: string; enumTag: string; enumFull: string; isVariant: boolean; hasExactMeta: boolean;
  requests: number; totalTokens: number; sharePct: number;
  avgTps: number | null; p50TtftMs: number | null; cachePct: number | null; thinkingPct: number | null;
}

export interface RoutingSwapNotice { displayName: string; backends: string[]; enums: string[]; }

export function summarizeExactModels(rows: readonly RequestLogItem[]): { entries: ExactModelRow[]; swaps: RoutingSwapNotice[] } {
  const byKey = new Map<string, {
    backendId: string; displayCounts: Map<string, number>; requested: Set<string>;
    enumTag: string; enumFull: string; isVariant: boolean; hasExactMeta: boolean;
    requests: number; totalTokens: number; cache: number; totalIn: number; out: number; think: number;
    tpsSum: number; tpsCount: number; spdOut: number; spdSec: number; ttfts: number[];
  }>();
  const byDisplay = new Map<string, { backends: Set<string>; enums: Set<string> }>();
  let grandTotal = 0;

  for (const r of rows) {
    const id = resolveExactModelId(r), key = backendKeyOf(r);
    const exactMeta = Boolean(id.backendId || id.requestedId || id.enumTag);
    let cur = byKey.get(key);
    if (!cur) {
      cur = {
        backendId: id.backendId, displayCounts: new Map(), requested: new Set(), enumTag: id.enumTag, enumFull: id.enumFull, isVariant: id.isVariant, hasExactMeta: exactMeta,
        requests: 0, totalTokens: 0, cache: 0, totalIn: 0, out: 0, think: 0, tpsSum: 0, tpsCount: 0, spdOut: 0, spdSec: 0, ttfts: [],
      };
      byKey.set(key, cur);
    }
    const tok = requestTokens(r);
    grandTotal += tok; cur.requests += 1; cur.totalTokens += tok; cur.cache += r.cacheReadTokens;
    cur.totalIn += r.inputTokens + r.cacheReadTokens; cur.out += r.outputTokens;
    if (r.thinkingTokens && r.thinkingTokens > 0) cur.think += r.thinkingTokens;
    if (id.requestedId) cur.requested.add(id.requestedId);
    if ((r.modelEnumName || '').trim()) { cur.enumTag = id.enumTag; cur.enumFull = id.enumFull; }
    if (id.isVariant) cur.isVariant = true;
    if (exactMeta) cur.hasExactMeta = true;
    cur.displayCounts.set(r.model, (cur.displayCounts.get(r.model) ?? 0) + 1);
    addSpeedSample(r, cur);
    if (r.role !== 'compaction' && r.role !== 'checkpoint') { const ttft = measurement(r.ttftMs); if (ttft !== null) cur.ttfts.push(ttft); }
    if (r.model && (id.backendId || r.modelEnum != null)) {
      let disp = byDisplay.get(r.model);
      if (!disp) { disp = { backends: new Set(), enums: new Set() }; byDisplay.set(r.model, disp); }
      if (id.backendId) disp.backends.add(id.backendId);
      if (r.modelEnum != null) disp.enums.add('#' + r.modelEnum);
    }
  }

  const entries: ExactModelRow[] = [...byKey.entries()].map(([key, g]) => {
    g.ttfts.sort((a, b) => a - b);
    const displayName = [...g.displayCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? g.backendId;
    const requestedId = [...g.requested].filter((x) => x !== g.backendId).join(', ');
    return {
      key, backendId: g.backendId, displayName, requestedId, enumTag: g.enumTag, enumFull: g.enumFull, isVariant: g.isVariant, hasExactMeta: g.hasExactMeta,
      requests: g.requests, totalTokens: g.totalTokens, sharePct: grandTotal > 0 ? (g.totalTokens / grandTotal) * 100 : 0,
      avgTps: g.spdSec > 0 ? g.spdOut / g.spdSec : (g.tpsCount > 0 ? g.tpsSum / g.tpsCount : null), p50TtftMs: percentile(g.ttfts, 0.5),
      cachePct: g.totalIn > 0 ? (g.cache / g.totalIn) * 100 : null, thinkingPct: g.out > 0 && g.think > 0 ? (g.think / g.out) * 100 : null,
    };
  }).sort((a, b) => b.requests - a.requests || b.totalTokens - a.totalTokens);

  const swaps: RoutingSwapNotice[] = [];
  for (const [displayName, info] of byDisplay) {
    if (info.backends.size >= 2 || info.enums.size >= 2) swaps.push({ displayName, backends: [...info.backends], enums: [...info.enums] });
  }
  return { entries, swaps };
}

function copyLocale(snapshot: StudioSnapshot) {
  const loc = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  return (en: string, cn: string) => (loc === 'zh-TW' ? toZhTw(cn) : loc === 'zh-CN' ? cn : en);
}

async function copyText(text: string, t: TranslatorFn, onStatus?: (msg: string) => void) {
  onStatus?.((await copyStudioText(text)) ? `${t('oasis.error.copied')} · ${text}` : t('oasis.studio.copyFailed'));
}

export function UsageKpiDeck({ totals, snapshot, t }: { totals: UsageTelemetryTotals; snapshot: StudioSnapshot; t: TranslatorFn }) {
  const tr = copyLocale(snapshot);
  const cost = (compact = false) => formatUsageCost(
    formatCurrency(totals.cost, snapshot.currency, snapshot.fxRates, compact), totals.count, totals.missing);
  const full = cost();
  const value = (text: string, title = text) =>
    <span class="oasis-kv-val" title={title} style={{ '--digits': text.length }}>{text}</span>;
  return (
    <div class="oasis-kpi-grid">
      <div class="oasis-kpi-bay" data-tone="tokens">
        <span class="oasis-kv-label">{t('oasis.dashboard.totalTokens', 'Total Tokens')}</span>
        {value(formatCompactTokens(totals.tokens))}
        <span class="oasis-kpi-sub">
          {totals.count} {t('oasis.dashboard.reqsUnit', 'reqs')}
          {totals.thinkingPct !== null ? ` · ${totals.thinkingPct.toFixed(0)}% ${tr('think', '思考')}` : ''}
        </span>
      </div>
      <div class="oasis-kpi-bay" data-tone="cache" data-health={totals.cachePct !== null && totals.cachePct < 25 ? 'low' : 'ok'}>
        <span class="oasis-kv-label">{t('oasis.telemetry.cacheHit', 'Cache Hit')}</span>
        {value(totals.cachePct === null ? '—' : `${totals.cachePct.toFixed(1)}%`)}
        <span class="oasis-kpi-sub">
          {totals.cacheRead > 0 ? `${formatCompactTokens(totals.cacheRead)} ${tr('cached', '命中')}` : t('oasis.dashboard.prefixReuse', 'Prefix reuse')}
        </span>
      </div>
      <div class="oasis-kpi-bay" data-tone="speed">
        <span class="oasis-kv-label">{t('oasis.telemetry.speed', 'Decode TPS')}</span>
        {value(totals.avgTps?.toFixed(1) ?? '—')}
        <span class="oasis-kpi-sub">
          {totals.peakTps !== null ? `${tr('Peak', '峰值')} ${totals.peakTps.toFixed(0)} ${t('oasis.time.speedUnit')}` : t('oasis.dashboard.tokensPerSec', 'tokens / sec')}
        </span>
      </div>
      <div class="oasis-kpi-bay" data-tone="ttft" data-health={totals.p50TtftMs !== null && totals.p50TtftMs > 4000 ? 'low' : 'ok'}>
        <span class="oasis-kv-label">{tr('TTFT P50', '首字延迟 P50')}</span>
        {value(formatLatencyMs(totals.p50TtftMs))}
        <span class="oasis-kpi-sub">P90 {formatLatencyMs(totals.p90TtftMs)}</span>
      </div>
      <div class="oasis-kpi-bay" data-tone="cost">
        <span class="oasis-kv-label">{t('oasis.telemetry.cost', 'Est. Cost')}</span>
        {value(full.length > 8 ? cost(true) : full, full)}
        <span class="oasis-kpi-sub">{totals.missing ? t('oasis.studio.unpriced', undefined, { n: totals.missing }) : t('oasis.dashboard.apiRef')}</span>
      </div>
    </div>
  );
}

export function ModelIdentityMatrix({ rows, snapshot, activeKey, onSelectBackend, onStatus, t }: {
  rows: readonly RequestLogItem[]; snapshot: StudioSnapshot; activeKey: string;
  onSelectBackend: (key: string) => void; onStatus?: (msg: string) => void; t: TranslatorFn;
}) {
  const tr = copyLocale(snapshot);
  const [showAll, setShowAll] = useState(false);
  const { entries, swaps } = useMemo(() => summarizeExactModels(rows), [rows]);
  if (!entries.length || (!activeKey && !entries.some((e) => e.hasExactMeta))) return null;
  const visible = showAll ? entries : entries.slice(0, 8);
  return (
    <section class="oasis-card oasis-model-matrix">
      <div class="oasis-card-head">
        <div class="oasis-row" style={{ gap: '8px' }}>
          <h3>{tr('Backend models', '后端模型')}</h3>
          <span class="oasis-pill">{entries.length}</span>
        </div>
        <span class="oasis-muted">{activeKey ? tr('Click again to clear', '再次点击取消筛选') : tr('Select a row to filter', '点击行筛选')}</span>
      </div>
      {swaps.length > 0 && (
        <div class="oasis-routing-alert" role="status">
          <strong>{tr('Backend routing shift detected', '检测到后端灰度 / 路由切换')}</strong>
          {swaps.map((s) => (
            <span key={s.displayName} class="oasis-mono">
              {s.displayName} → {(s.backends.length ? s.backends : s.enums).join(' / ')}{s.backends.length && s.enums.length > 1 ? ` (${s.enums.join(', ')})` : ''}
            </span>
          ))}
        </div>
      )}
      <div class="oasis-matrix-list">
        {visible.map((entry) => {
          const selected = activeKey === entry.key;
          return (
            <div key={entry.key} class="oasis-matrix-item" data-active={String(selected)} data-variant={String(entry.isVariant)}>
              <button type="button" class="oasis-matrix-row" aria-pressed={selected}
                onClick={() => onSelectBackend(selected ? '' : entry.key)}>
                <span class="oasis-matrix-id-col">
                  <span class="oasis-matrix-id-line">
                    <span class={`oasis-exact-chip${entry.isVariant ? ' is-variant' : ''}`}>{selected && '✓ '}{entry.backendId || tr('Unconfirmed', '未确认')}</span>
                    {entry.isVariant && <span class="oasis-pill warn">{tr('Variant', '灰度变体')}</span>}
                  </span>
                  <small title={entry.requestedId || undefined}>
                    {entry.displayName}
                    {entry.enumTag && <span class="oasis-enum-tag" title={entry.enumFull}>{entry.enumTag}</span>}
                    {entry.requestedId && <span class="oasis-matrix-request"> · req: {entry.requestedId}</span>}
                  </small>
                </span>
                <span class="oasis-bar"><span style={{ width: `${Math.max(2, entry.sharePct)}%`, background: entry.isVariant ? 'var(--oasis-warn)' : 'var(--oasis-accent)' }} /></span>
                <span class="oasis-mono oasis-matrix-stat">{entry.requests}<small>{t('oasis.dashboard.reqsUnit', 'reqs')}</small></span>
                <span class="oasis-mono oasis-matrix-stat">{entry.avgTps?.toFixed(0) ?? '—'}<small>{t('oasis.time.speedUnit')}</small></span>
                <span class="oasis-mono oasis-matrix-stat">{formatLatencyMs(entry.p50TtftMs)}<small>P50</small></span>
                <span class="oasis-mono oasis-matrix-stat">{entry.cachePct === null ? '—' : `${entry.cachePct.toFixed(0)}%`}<small>{tr('Cache', '缓存')}</small></span>
              </button>
              {entry.backendId && <button type="button" class="oasis-btn ghost sm oasis-matrix-copy"
                title={`${tr('Copy', '复制')} ${entry.backendId}`}
                aria-label={`${tr('Copy', '复制')} ${entry.backendId}`}
                onClick={() => copyText(entry.backendId, t, onStatus)}>
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                  <rect x="7" y="7" width="10" height="10" rx="2" /><path d="M4.5 13A2 2 0 0 1 3 11V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 1.5" />
                </svg>
              </button>}
            </div>
          );
        })}
      </div>
      {entries.length > 8 && (
        <button type="button" class="oasis-btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setShowAll((v) => !v)}>
          {showAll ? tr('Show fewer', '收起') : tr(`Show all ${entries.length}`, `展开全部 ${entries.length} 项`)}
        </button>
      )}
    </section>
  );
}

export function RequestDetailTelemetry({ r, snapshot, sortBy, latency, speed, anomalyNodes, onStatus, t }: {
  r: RequestLogItem; snapshot: StudioSnapshot; sortBy: string; latency: string; speed: string;
  anomalyNodes: ComponentChildren; onStatus?: (msg: string) => void; t: TranslatorFn;
}) {
  const tr = copyLocale(snapshot);
  const id = resolveExactModelId(r);
  const thinkTok = r.thinkingTokens && r.thinkingTokens > 0 ? r.thinkingTokens : 0;
  const replyTok = r.responseTokens && r.responseTokens > 0 ? r.responseTokens : Math.max(0, r.outputTokens - thinkTok);
  const segSum = Math.max(1, r.cacheReadTokens + r.inputTokens + thinkTok + replyTok);
  const pCache = (r.cacheReadTokens / segSum) * 100, pFresh = (r.inputTokens / segSum) * 100;
  const pThink = (thinkTok / segSum) * 100, pReply = (replyTok / segSum) * 100;
  const ttft = measurement(r.ttftMs) ?? 0, stream = measurement(r.streamingMs ?? 0) ?? 0;
  const totalDur = measurement(r.durationMs ?? 0) ?? (ttft + stream);
  const showWaterfall = totalDur > 0 && (ttft > 0 || stream > 0);
  const ttftPct = showWaterfall ? Math.min(100, (ttft / totalDur) * 100) : 0;
  const streamPct = showWaterfall ? Math.max(0, Math.min(100 - ttftPct, (stream / totalDur) * 100)) : 0;

  return (
    <div class="oasis-item-detail oasis-col">
      <div class="oasis-id-strip">
        {id.backendId && (
          <button type="button" class={`oasis-exact-chip${id.isVariant ? ' is-variant' : ''}`}
            title={tr('Click to copy backend model ID', '点击复制后端模型 ID')}
            onClick={() => copyText(id.backendId, t, onStatus)}>
            {tr('Backend', '后端')}: {id.backendId}
          </button>
        )}
        {!id.backendId && id.requestedId && <span class="oasis-meta-chip">{tr('Backend unconfirmed', '后端未确认')}</span>}
        {id.requestedId && id.requestedId !== id.backendId && (
          <span class="oasis-meta-chip">{tr('Requested', '请求')}: {id.requestedId}</span>
        )}
        {id.enumFull && <span class="oasis-meta-chip">{tr('Enum', '枚举')}: {id.enumFull}</span>}
        {r.serviceTier && <span class="oasis-meta-chip">{tr('Tier', '档位')}: {r.serviceTier}</span>}
        {r.role && <span class="oasis-meta-chip">{r.role}</span>}
        {r.projectName && <span class="oasis-meta-chip">{r.projectName}</span>}
        {r.retries ? <span class="oasis-pill warn">{r.retries} {tr('retries', '次重试')}</span> : null}
      </div>

      <div class="oasis-meter-block">
        <div class="oasis-seg-bar" aria-hidden="true">
          {pCache > 0 && <span class="is-cache" style={{ width: `${pCache}%` }} />}
          {pFresh > 0 && <span class="is-in" style={{ width: `${pFresh}%` }} />}
          {pThink > 0 && <span class="is-think" style={{ width: `${pThink}%` }} />}
          {pReply > 0 && <span class="is-reply" style={{ width: `${pReply}%` }} />}
        </div>
        <div class="oasis-between oasis-mono oasis-meter-legend">
          <span>
            <i class="is-in" />{t('oasis.dashboard.tokenIn')} {r.inputTokens.toLocaleString()}
            {' · '}<i class="is-cache" />{t('oasis.dashboard.tokenCache')} {r.cacheReadTokens.toLocaleString()}
            {' · '}<i class="is-reply" />{t('oasis.dashboard.tokenOut')} {r.outputTokens.toLocaleString()}
            {thinkTok > 0 && <>{' · '}<i class="is-think" />{tr('think', '思考')} {thinkTok.toLocaleString()}</>}
          </span>
          <span>{sortBy === 'ttft' ? speed : `${t('oasis.dashboard.ttftPrefix')} ${latency}`}</span>
        </div>
      </div>

      {showWaterfall && (
        <div class="oasis-meter-block">
          <div class="oasis-seg-bar is-waterfall" aria-hidden="true">
            {ttftPct > 0 && <span class="is-ttft" style={{ width: `${ttftPct}%` }} />}
            {streamPct > 0 && <span class="is-stream" style={{ width: `${streamPct}%` }} />}
          </div>
          <div class="oasis-between oasis-mono oasis-muted">
            <span>{tr('TTFT', '首字')} {formatLatencyMs(ttft || null)}{stream > 0 ? ` · ${tr('Stream', '输出')} ${formatLatencyMs(stream)}` : ''}{` · ${tr('Total', '总耗时')} ${formatLatencyMs(totalDur)}`}</span>
            {r.wholeTps && r.wholeTps > 0 ? <span>{tr('Whole', '全程')} {r.wholeTps.toFixed(1)} {t('oasis.time.speedUnit')}</span> : null}
          </div>
        </div>
      )}

      <div class="oasis-between oasis-mono oasis-muted">
        <span>{t('oasis.dashboard.idPrefix')} · {r.id}</span>
        <span>{new Date(r.ts).toLocaleString()}</span>
      </div>
      {anomalyNodes}
    </div>
  );
}
