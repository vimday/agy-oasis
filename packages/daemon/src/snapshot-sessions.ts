import type { ConversationMetrics, OasisPaths, OverviewSubagent, ProgressOrbMode } from '@agy-oasis/protocol';
import type { StoredExternalWorker } from '@agy-oasis/store';
import { groupChildSubagents, isSummarySubagent, readConversationSummaries, type TelemetryAggregator } from '@agy-oasis/telemetry';
import type { OrbState, StudioSnapshot, SubagentNode } from '@agy-oasis/studio-ui';
import type { LiveSessionTrack } from './hook-receiver.js';
import { liveChildStates, sessionDataDirs, sessionState, sessionVisible, workerStatus } from './session-state.js';

export function mapOrbState(mode: ProgressOrbMode): OrbState {
  if (mode === 'breathing') return 'waiting';
  if (mode === 'done' || mode === 'error') return 'idle';
  return mode;
}

const MAX_DONE_SUBAGENTS_PER_SESSION = 16;

function mergeSessionSubagents(
  conversationId: string,
  children: readonly OverviewSubagent[],
  allWorkers: readonly StoredExternalWorker[],
): { subagents: SubagentNode[]; doneSubagentCount: number } {
  const active: SubagentNode[] = [];
  const done: SubagentNode[] = [];
  const seen = new Set<string>();
  const push = (node: SubagentNode) => {
    if (node.status === 'done') done.push(node);
    else active.push(node);
  };
  for (const child of children) {
    if (seen.has(child.id)) continue;
    seen.add(child.id);
    push({
      id: child.id,
      label: child.name,
      kind: 'internal',
      status: child.status,
      stepCount: 1,
      ...(child.model ? { model: child.model } : {}),
    });
  }
  for (const w of allWorkers) {
    if (w.ownerConversationId !== conversationId || seen.has(w.workerId)) continue;
    seen.add(w.workerId);
    push({
      id: w.workerId,
      label: w.label || w.backend,
      kind: w.backend === 'codex' || w.backend === 'claude' || w.backend === 'companion' ? w.backend : 'api',
      status: workerStatus(w.status),
      stepCount: 1,
    });
  }
  return {
    subagents: [...active, ...done.slice(0, MAX_DONE_SUBAGENTS_PER_SESSION)],
    doneSubagentCount: done.length,
  };
}

export function buildStudioSessions(opts: {
  paths: OasisPaths;
  liveSessions: readonly LiveSessionTrack[];
  metricsList: readonly ConversationMetrics[];
  allWorkers: readonly StoredExternalWorker[];
  aggregator?: TelemetryAggregator;
  includeCli?: boolean;
  includeAcp?: boolean;
}): { primaryMode: ProgressOrbMode; sessions: StudioSnapshot['sessions'] } {
  const { paths, liveSessions, metricsList, allWorkers, aggregator } = opts;
  if (!liveSessions.length && !metricsList.length) return { primaryMode: 'idle', sessions: [] };
  const summaries = readConversationSummaries(sessionDataDirs(paths, aggregator, opts));
  const indexed = new Map<string, ConversationMetrics>();
  for (const row of metricsList) {
    if (!sessionVisible(row.source, opts) || isSummarySubagent(summaries.get(row.conversationId))) continue;
    const previous = indexed.get(row.conversationId);
    if (!previous || row.updatedAt > previous.updatedAt) indexed.set(row.conversationId, row);
  }
  const visibleLive = liveSessions.filter((s) => sessionVisible(s.source, opts));
  const live = new Map(visibleLive.filter((s) => !isSummarySubagent(summaries.get(s.conversationId)) &&
    (indexed.has(s.conversationId) || !aggregator?.isSubagent(s.conversationId)))
    .map((s) => [s.conversationId, s]));
  const ids = new Set([...live.keys(), ...indexed.keys()]);
  // Rank the whole session by its latest event before applying the page limit.
  const activity = new Map<string, number>();
  const record = (id: string, ts: number) => {
    if (ids.has(id) && ts > (activity.get(id) ?? 0)) activity.set(id, ts);
  };
  for (const row of summaries.values()) record(row.parentConversationId || row.conversationId, row.lastModifiedTimeMs);
  for (const child of visibleLive) {
    const parentId = summaries.get(child.conversationId)?.parentConversationId;
    if (parentId) record(parentId, child.updatedAt);
  }
  for (const worker of allWorkers) if (worker.ownerConversationId) record(worker.ownerConversationId, worker.updatedAtMs);
  const updated = (id: string) => Math.max(live.get(id)?.updatedAt ?? 0, indexed.get(id)?.updatedAt ?? 0, activity.get(id) ?? 0);
  const recent = [...ids].sort((a, b) => updated(b) - updated(a)).slice(0, 20);
  if (!recent.length) return { primaryMode: 'idle', sessions: [] };
  const now = Date.now();
  const children = groupChildSubagents(summaries, { nowMs: now, liveChildren: liveChildStates(visibleLive) }, new Set(recent));
  const sessions = recent.map((conversationId): StudioSnapshot['sessions'][number] => {
    const s = live.get(conversationId);
    const m = indexed.get(conversationId);
    const source = m?.source ?? s?.source;
    return {
      conversationId,
      title: m?.title || conversationId.slice(0, 32),
      source: source === 'app' || source === 'cli' ? source : 'acp',
      model: s?.model && s.model !== 'antigravity' ? s.model : m?.model || 'antigravity',
      orbState: mapOrbState(sessionState(s, m, summaries.get(conversationId), now).orbMode),
      stepCount: Math.max(s?.stepCount ?? 0, m?.turnCount ?? 0),
      ctxPercent: m?.context.usagePct ?? 0,
      contextKnown: Boolean(m && m.context.totalTokens > 0),
      tokensTotal: m ? m.totalInputTokens + m.totalCacheReadTokens + m.totalOutputTokens : 0,
      costUsd: m?.estimatedCostUsd ?? 0,
      costStatus: !m || (m.unpricedRequests ?? 0) >= m.turnCount ? 'unknown' : m.unpricedRequests ? 'partial' : 'known',
      updatedAt: updated(conversationId),
      ...mergeSessionSubagents(conversationId, children.get(conversationId) ?? [], allWorkers),
    };
  });
  const primary = sessions.find((s) => s.orbState !== 'idle');
  return { primaryMode: primary?.orbState === 'waiting' ? 'breathing' : primary?.orbState ?? 'idle', sessions };
}
