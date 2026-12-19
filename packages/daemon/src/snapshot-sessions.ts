import type { ConversationMetrics, OasisPaths, ProgressOrbMode } from '@agy-oasis/protocol';
import type { StoredExternalWorker } from '@agy-oasis/store';
import { readChildSubagentsForParent, type TelemetryAggregator } from '@agy-oasis/telemetry';
import type { OrbState, StudioSnapshot, SubagentNode } from '@agy-oasis/studio-ui';
import type { LiveSessionTrack } from './hook-receiver.js';

export function mapOrbState(mode: ProgressOrbMode): OrbState {
  if (mode === 'breathing') return 'waiting';
  if (mode === 'done' || mode === 'error') return 'idle';
  return mode;
}

function mergeSessionSubagents(
  conversationId: string,
  dataDirs: readonly string[],
  allWorkers: readonly StoredExternalWorker[],
): SubagentNode[] {
  const nodes: SubagentNode[] = [];
  const seen = new Set<string>();
  for (const child of readChildSubagentsForParent(dataDirs, conversationId)) {
    if (seen.has(child.id)) continue;
    seen.add(child.id);
    nodes.push({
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
    nodes.push({
      id: w.workerId,
      label: w.label || w.backend,
      kind: w.backend === 'codex' || w.backend === 'claude' || w.backend === 'companion' ? w.backend : 'api',
      status: w.status === 'running' ? 'running' : w.status === 'failed' ? 'error' : 'done',
      stepCount: 1,
    });
  }
  return nodes;
}

export function buildStudioSessions(opts: {
  paths: OasisPaths;
  liveSessions: readonly LiveSessionTrack[];
  metricsList: readonly ConversationMetrics[];
  allWorkers: readonly StoredExternalWorker[];
  aggregator?: TelemetryAggregator;
}): { primaryMode: ProgressOrbMode; sessions: StudioSnapshot['sessions'] } {
  const { paths, liveSessions, metricsList, allWorkers, aggregator } = opts;
  const dataDirs = [paths.appDataDir, paths.cliDataDir].filter(Boolean);
  const metricById = new Map(metricsList.map((m) => [m.conversationId, m]));
  const primaryLive = liveSessions.filter((s) => !aggregator?.isSubagent(s.conversationId));
  const primaryMode = primaryLive[0]?.orbMode ?? 'idle';

  const sessionIds = new Set<string>();
  const sessions: StudioSnapshot['sessions'] = [];

  for (const s of primaryLive) {
    sessionIds.add(s.conversationId);
    const m = metricById.get(s.conversationId);
    sessions.push({
      conversationId: s.conversationId,
      title: m?.title || s.conversationId.slice(0, 32),
      source: s.source,
      model: s.model || m?.model || 'antigravity',
      orbState: mapOrbState(s.orbMode),
      stepCount: Math.max(s.stepCount, m?.turnCount ?? 0),
      ctxPercent: m?.context.usagePct ?? 0,
      tokensTotal: m ? m.totalInputTokens + m.totalCacheReadTokens + m.totalOutputTokens : 0,
      costUsd: m?.estimatedCostUsd ?? 0,
      updatedAt: Math.max(s.updatedAt, m?.updatedAt ?? 0),
      subagents: mergeSessionSubagents(s.conversationId, dataDirs, allWorkers),
    });
  }

  for (const m of metricsList.slice(0, 18)) {
    if (sessionIds.has(m.conversationId)) continue;
    sessions.push({
      conversationId: m.conversationId,
      title: m.title,
      source: m.source === 'cli' ? 'cli' : m.source === 'app' ? 'app' : 'acp',
      model: m.model || 'antigravity',
      orbState: mapOrbState(m.orbMode),
      stepCount: m.turnCount,
      ctxPercent: m.context.usagePct,
      tokensTotal: m.totalInputTokens + m.totalCacheReadTokens + m.totalOutputTokens,
      costUsd: m.estimatedCostUsd,
      updatedAt: m.updatedAt,
      subagents: mergeSessionSubagents(m.conversationId, dataDirs, allWorkers),
    });
  }

  return {
    primaryMode,
    sessions: sessions.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20),
  };
}
