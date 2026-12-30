import type { DataSourceKind } from '@agy-oasis/protocol';
import type { StoredRequestEvent } from '@agy-oasis/store';
import type { DecodedConversationDb } from './ro-sqlite.js';

const AMBIGUOUS_DISPLAY_MODEL_ENUMS = new Set([1525, 1528, 1530, 1531]);

export function isBufferedTailFlush(
  outputTokens: number,
  streamingMs: number | null | undefined,
  durationMs: number | null | undefined,
  ttftMs?: number | null,
): boolean {
  if (streamingMs == null || !(streamingMs > 0)) return false;
  if (
    durationMs != null &&
    durationMs > 0 &&
    streamingMs < 1500 &&
    streamingMs / durationMs < 0.06 &&
    outputTokens >= 500
  ) {
    return true;
  }
  // Single-chunk buffered reply flush after a long wait (e.g. >=2s TTFT, <300ms burst, >=30 tokens).
  if (
    streamingMs < 300 &&
    outputTokens >= 30 &&
    ttftMs != null &&
    ttftMs >= 2000 &&
    ttftMs / streamingMs >= 15
  ) {
    return true;
  }
  return false;
}

export function requestDuration(r: Pick<StoredRequestEvent, 'durationMs' | 'ttftMs' | 'streamingMs'>): number | null {
  if (r.durationMs != null && Number.isFinite(r.durationMs) && r.durationMs > 0) return r.durationMs;
  if (r.ttftMs == null || r.streamingMs == null || r.ttftMs < 0 || r.streamingMs < 0) return null;
  const duration = r.ttftMs + r.streamingMs;
  return Number.isFinite(duration) && duration > 0 ? duration : null;
}

export function resolveRequestSpeed(params: {
  outputTokens?: number;
  ttftMs?: number | null;
  streamingMs?: number | null;
  durationMs?: number | null;
}): {
  durationMs: number | null;
  tpsDurationMs: number | null;
  tps: number | null;
  wholeTps: number | null;
  tpsMode: 'stream' | 'whole' | null;
  isStreamed: boolean;
} {
  const outTok = Number.isFinite(params.outputTokens) ? (params.outputTokens as number) : 0;
  const resolvedDurationMs = requestDuration(params);
  const bufferedTail = isBufferedTailFlush(outTok, params.streamingMs, resolvedDurationMs, params.ttftMs);
  const isStreamed = Boolean(params.streamingMs != null && Number.isFinite(params.streamingMs) && params.streamingMs >= 500 && outTok >= 20 && !bufferedTail);
  const tpsDurationMs = isStreamed ? (params.streamingMs ?? null) : resolvedDurationMs;
  const tps = outTok > 0 && tpsDurationMs != null && tpsDurationMs > 0 ? Number(((outTok * 1000) / tpsDurationMs).toFixed(1)) : null;
  const wholeTps =
    outTok > 0 && resolvedDurationMs != null && resolvedDurationMs > 0
      ? Number(((outTok * 1000) / resolvedDurationMs).toFixed(1))
      : null;
  return { durationMs: resolvedDurationMs, tpsDurationMs, tps, wholeTps, tpsMode: tps == null ? null : isStreamed ? 'stream' : 'whole', isStreamed };
}

export function extractRequestEvents(
  database: DecodedConversationDb,
  conversationId: string,
  meta: { source?: DataSourceKind; sourceId?: string; sourceLabel?: string; accountEmail?: string; fallbackTimestampMs?: number } = {},
): StoredRequestEvent[] {
  const source = meta.source ?? 'app';
  const projectName = database.workspace?.name || (source === 'orca' ? 'Orca (agy)' : meta.sourceLabel || '');
  const projectPath = database.workspace?.path || '';
  const gens = database.generations.filter(
    (g) => g.modelName || g.error || g.outputTokens > 0 || g.inputTokens > 0 || g.cacheReadTokens > 0,
  );
  const knownExecEnum = gens.find((g) => g.executionModelEnum)?.executionModelEnum ?? null;

  const events: StoredRequestEvent[] = gens.map((g) => {
    const times = g.stepIndices.map((idx) => database.times.get(idx)).filter((t): t is NonNullable<typeof t> => Boolean(t));
    const created = times.map((t) => t.createdMs).filter((n): n is number => n != null && Number.isFinite(n));
    const timestampMs = created.length ? Math.min(...created) : (meta.fallbackTimestampMs ?? Date.now());
    const role = g.role || (knownExecEnum && g.modelEnum ? (g.modelEnum === knownExecEnum ? 'execution' : 'planner') : '');
    const timing = g.stepIndices.length === 1 && (g.ttftMs == null || g.streamingMs == null) ? times[0] : null;
    const posDiff = (a: number | null | undefined, b: number | null | undefined): number | null =>
      a != null && b != null && Number.isFinite(a) && Number.isFinite(b) && b > a ? b - a : null;
    const start = timing?.createdMs ?? timing?.startedMs;
    const end = timing?.finishedMs ?? timing?.completedMs;
    const ttftMs = g.ttftMs ?? posDiff(start, timing?.viewableMs);
    const streamingMs = g.streamingMs ?? posDiff(timing?.viewableMs, end);
    const stepDurationMs = posDiff(start, end);
    const { isStreamed: _ignored, ...speed } = resolveRequestSpeed({
      outputTokens: g.outputTokens,
      ttftMs,
      streamingMs,
      durationMs: stepDurationMs,
    });
    const stepIndex = g.stepIndices.length ? Math.min(...g.stepIndices) : null;
    return {
      id: g.requestId || `${source}:${conversationId}:${g.executionId}:${g.index ?? 0}:${timestampMs}:${g.modelName}`,
      conversationId, source, sourceId: meta.sourceId ?? source, sourceLabel: meta.sourceLabel ?? '',
      accountEmail: meta.accountEmail ?? '', projectName, projectPath,
      model: g.modelName, responseModel: g.responseModel, responseModelFull: g.responseModelFull,
      requestedModel: g.requestedModel, modelEnumName: g.modelEnumName,
      modelEnum: g.modelEnum && AMBIGUOUS_DISPLAY_MODEL_ENUMS.has(g.modelEnum) ? g.modelEnum : g.modelEnum,
      apiProvider: g.apiProvider && g.apiProvider !== 24 ? g.apiProvider : null,
      serviceTier: g.serviceTier, role, kind: '', stepIndex, timestampMs,
      inputTokens: g.inputTokens, cacheReadTokens: g.cacheReadTokens, outputTokens: g.outputTokens,
      thinkingTokens: g.thinkingTokens, responseTokens: g.responseTokens, ttftMs, streamingMs, ...speed,
      status: g.error ? 'error' : g.outputTokens > 0 ? 'success' : 'recorded',
      error: g.error || '', retries: g.retries, retryErrors: g.retryErrors,
    };
  });

  for (const cp of database.checkpointRequests) {
    const speed = resolveRequestSpeed({ outputTokens: cp.outputTokens, durationMs: cp.durationMs });
    events.push({
      id: cp.requestId || `checkpoint:${source}:${conversationId}:${cp.stepIndex}:${cp.timestampMs ?? 0}`,
      conversationId, source, sourceId: meta.sourceId ?? source, sourceLabel: meta.sourceLabel ?? '',
      accountEmail: meta.accountEmail ?? '', projectName, projectPath, model: cp.modelName,
      role: cp.isCompaction ? 'compaction' : 'checkpoint', kind: cp.isCompaction ? 'compaction' : 'checkpoint',
      stepIndex: cp.stepIndex, timestampMs: cp.timestampMs ?? meta.fallbackTimestampMs ?? Date.now(),
      inputTokens: cp.inputTokens, cacheReadTokens: cp.cacheReadTokens, outputTokens: cp.outputTokens,
      thinkingTokens: cp.thinkingTokens, responseTokens: cp.responseTokens, ttftMs: null, streamingMs: null,
      durationMs: speed.durationMs, tpsDurationMs: speed.tpsDurationMs, tps: speed.tps, wholeTps: speed.wholeTps,
      tpsMode: speed.tpsMode, status: cp.outputTokens > 0 ? 'success' : 'recorded', error: '', retries: 0, retryErrors: [],
    });
  }

  return events.sort((a, b) => a.timestampMs - b.timestampMs || (a.stepIndex ?? 0) - (b.stepIndex ?? 0));
}
