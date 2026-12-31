import type { AnomalyTag } from '@agy-oasis/protocol';
import type { StoredRequestEvent } from '@agy-oasis/store';
import { normalizeModelName } from './protobuf.js';

export interface ModelIdentity {
  id: string;
  effort: string;
}

const modelIdentityCache = new Map<string, ModelIdentity>();

export function modelIdentity(label = ''): ModelIdentity {
  const raw = normalizeModelName(label);
  const hit = modelIdentityCache.get(raw);
  if (hit) return { ...hit };

  const effortMatch = raw.match(/\((low|medium|high|xhigh|extra\s+high|max|minimal|thinking)\)|[-_\s](low|medium|high|xhigh|extra\s+high|max|minimal)$/i);
  const effort = (effortMatch?.[1] || effortMatch?.[2] || '').toLowerCase().replace(/^extra\s+high$/, 'xhigh');
  const orch = raw.match(/^orchestrator(?:\s*\(([^)]+)\)|\s+(.+))?$/i);
  let computed: ModelIdentity;
  if (orch) {
    const tail = (orch[1] || orch[2] || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\s+(low|medium|high|xhigh|extra\s+high|max|minimal|thinking)$/i, '')
      .trim()
      .toLowerCase();
    if (/claude/i.test(tail)) {
      const norm = tail.replace(/\s+/g, '-').replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/, '$1-$2');
      computed = { id: `orchestrator-${norm}`, effort };
    } else {
      const g4 = tail.match(/(?:gemini[\s-]*4[\s-]*)?(neon|carbon|argon|hydrogen)$/);
      const variant = g4 ? g4[1] : tail.replace(/\s+/g, '-');
      computed = { id: !variant || variant === 'carbon' ? 'gemini-pro-orchestrator' : `gemini-pro-orchestrator-${variant}`, effort };
    }
  } else {
    let id = raw
      .toLowerCase()
      .replace(/\([^)]*\)/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-(low|medium|high|xhigh|extra-high|max|minimal)$/, '');
    id = id.replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/, '$1-$2');
    computed = { id, effort };
  }

  if (modelIdentityCache.size >= 512) {
    const firstKey = modelIdentityCache.keys().next().value;
    if (firstKey !== undefined) modelIdentityCache.delete(firstKey);
  }
  modelIdentityCache.set(raw, computed);
  return { ...computed };
}

export function isAuxiliaryRequest(r: StoredRequestEvent): boolean {
  return r.kind === 'compaction' || r.role === 'compaction' || r.kind === 'checkpoint' || r.role === 'checkpoint';
}

export interface CacheAnomaly {
  kind: 'cleared' | 'dropped' | 'missed';
  gapMs: number;
  prevHit: number;
  curHit: number;
  prevCache: number;
  curCache: number;
}

export function annotateCacheAnomalies(
  requests: readonly StoredRequestEvent[],
  options: { maxGapMs?: number; minPrevCache?: number; minPrevHit?: number; minCurInput?: number; minMissedInput?: number; minKeepRatio?: number } = {},
): Map<string, CacheAnomaly> {
  const { maxGapMs = 180_000, minPrevCache = 4000, minPrevHit = 50, minCurInput = 4000, minMissedInput = 16_000, minKeepRatio = 0.6 } = options;
  const anomalies = new Map<string, CacheAnomaly>();
  const cachedTiers = new Set<string>();
  const byConv = new Map<string, StoredRequestEvent[]>();

  const tierOf = (model: string): string => {
    const id = modelIdentity(model);
    return `${id.id}::${id.effort}`;
  };

  for (const r of requests) {
    if (!r.conversationId || !Number.isFinite(r.timestampMs) || r.status === 'error') continue;
    if (r.cacheReadTokens > 0) cachedTiers.add(tierOf(r.model));
    let list = byConv.get(r.conversationId);
    if (!list) { list = []; byConv.set(r.conversationId, list); }
    list.push(r);
  }

  for (const rows of byConv.values()) {
    if (rows.length < 2) continue;
    rows.sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));
    const lastByTier = new Map<string, { timestampMs: number; cache: number; hit: number; totalIn: number; anomalous: boolean }>();
    for (const r of rows) {
      if (r.kind === 'compaction' || r.role === 'compaction') { lastByTier.clear(); continue; }
      if (r.kind === 'checkpoint' || r.role === 'checkpoint') continue;
      const tier = tierOf(r.model);
      const totalIn = r.inputTokens + r.cacheReadTokens;
      const curHit = totalIn > 0 ? Number(((r.cacheReadTokens / totalIn) * 100).toFixed(1)) : null;
      const prev = lastByTier.get(tier);
      let anomalous = false;
      if (prev && curHit != null && totalIn >= minCurInput && totalIn >= prev.totalIn * minKeepRatio) {
        const gapMs = r.timestampMs - prev.timestampMs;
        if (gapMs >= 0 && gapMs <= maxGapMs) {
          if (prev.cache >= minPrevCache && prev.hit >= minPrevHit) {
            if (r.cacheReadTokens === 0) {
              anomalies.set(r.id, { kind: 'cleared', gapMs, prevHit: prev.hit, curHit: 0, prevCache: prev.cache, curCache: 0 });
              anomalous = true;
            } else if (prev.hit - curHit >= 40 && curHit < 20 && r.cacheReadTokens < prev.cache * 0.5) {
              anomalies.set(r.id, { kind: 'dropped', gapMs, prevHit: prev.hit, curHit, prevCache: prev.cache, curCache: r.cacheReadTokens });
              anomalous = true;
            }
          } else if (r.cacheReadTokens === 0 && cachedTiers.has(tier) && (prev.anomalous || prev.totalIn >= minMissedInput)) {
            anomalies.set(r.id, { kind: 'missed', gapMs, prevHit: prev.hit, curHit: 0, prevCache: prev.cache, curCache: 0 });
            anomalous = true;
          }
        }
      }
      if (totalIn >= 2000 && curHit != null) {
        lastByTier.set(tier, { timestampMs: r.timestampMs, cache: r.cacheReadTokens, hit: curHit, totalIn, anomalous });
      }
    }
  }
  return anomalies;
}

export interface ModelRoutingSwitch {
  from: string;
  to: string;
  nearAccountSwitch: boolean;
}

export function annotateModelRoutingSwitches(
  requests: readonly StoredRequestEvent[],
  accountSwitchTimesMs: readonly number[] = [],
  toleranceMs = 15_000,
): Map<string, ModelRoutingSwitch> {
  const switches = new Map<string, ModelRoutingSwitch>();
  const buckets = new Map<string, StoredRequestEvent[]>();
  const respOf = (r: StoredRequestEvent) => r.responseModelFull?.trim() || r.responseModel?.trim() || '';
  for (const r of requests) {
    if (!r.id || isAuxiliaryRequest(r) || !respOf(r) || !r.conversationId) continue;
    const key = `${r.conversationId}::${modelIdentity(r.model).id}`;
    let list = buckets.get(key);
    if (!list) { list = []; buckets.set(key, list); }
    list.push(r);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) =>
      a.timestampMs - b.timestampMs || (a.stepIndex ?? 0) - (b.stepIndex ?? 0) || a.id.localeCompare(b.id),
    );
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1];
      const cur = list[i];
      const prevResp = respOf(prev);
      const curResp = respOf(cur);
      if (prevResp !== curResp && normalizeModelName(prevResp) !== normalizeModelName(curResp)) {
        const nearAccountSwitch =
          Boolean(prev.accountEmail && cur.accountEmail && prev.accountEmail !== cur.accountEmail) ||
          accountSwitchTimesMs.some((ts) => ts >= prev.timestampMs - toleranceMs && ts <= cur.timestampMs + toleranceMs);
        switches.set(cur.id, { from: prevResp, to: curResp, nearAccountSwitch });
      }
    }
  }
  return switches;
}

export function classifyRequestAnomalies(
  requests: readonly StoredRequestEvent[],
  accountSwitchTimesMs: readonly number[] = [],
): Map<string, AnomalyTag[]> {
  const cacheAnomalies = annotateCacheAnomalies(requests);
  const routingSwitches = annotateModelRoutingSwitches(requests, accountSwitchTimesMs);
  const tagsById = new Map<string, AnomalyTag[]>();

  for (const r of requests) {
    const tags: AnomalyTag[] = [];
    if (cacheAnomalies.has(r.id)) tags.push('cache_drop');
    if (routingSwitches.has(r.id)) tags.push('model_switch');
    if (r.kind === 'compaction' || r.role === 'compaction') tags.push('compaction');
    if (/\b429\b|resource_exhausted|rate.?limit/i.test(r.error ?? '')) tags.push('rate_limit');
    if ((r.retries ?? 0) >= 2) tags.push('retry_loop');
    if (r.status === 'error' && !tags.includes('rate_limit')) tags.push('tool_error');
    if (tags.length > 0) tagsById.set(r.id, tags);
  }
  return tagsById;
}
