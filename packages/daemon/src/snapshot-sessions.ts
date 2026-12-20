import type { ConversationMetrics, OasisPaths, OverviewSubagent, ProgressOrbMode } from '@agy-oasis/protocol';
import type { StoredExternalWorker } from '@agy-oasis/store';
import { groupChildSubagents, readConversationSummaries, type TelemetryAggregator } from '@agy-oasis/telemetry';
import type { OrbState, StudioSnapshot, SubagentNode } from '@agy-oasis/studio-ui';
import type { LiveSessionTrack } from './hook-receiver.js';

export function mapOrbState(mode: ProgressOrbMode): OrbState {
  if (mode === 'breathing') return 'waiting';
  if (mode === 'done' || mode === 'error') return 'idle';
  return mode;
}

function mergeSessionSubagents(
  conversationId: string,
  children: readonly OverviewSubagent[],
  allWorkers: readonly StoredExternalWorker[],
): SubagentNode[] {
  const nodes: SubagentNode[] = [];
  const seen = new Set<string>();
  for (const child of children) {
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
  includeCli?: boolean;
  includeAcp?: boolean;
}): { primaryMode: ProgressOrbMode; sessions: StudioSnapshot['sessions'] } {
  const { paths, liveSessions, metricsList, allWorkers, aggregator } = opts;
  const dataDirs = opts.includeCli === false ? [paths.appDataDir] : [paths.appDataDir, paths.cliDataDir].filter(Boolean);
  const visible = (source: string) => source === 'app' || (source === 'cli' ? opts.includeCli !== false : opts.includeAcp !== false);
  const indexed = new Map<string, ConversationMetrics>();
  for (const row of metricsList) {
    if (!visible(row.source)) continue;
    const previous = indexed.get(row.conversationId);
    if (!previous || row.updatedAt > previous.updatedAt) indexed.set(row.conversationId, row);
  }
  const live = new Map(liveSessions.filter((s) => visible(s.source) && (indexed.has(s.conversationId) || !aggregator?.isSubagent(s.conversationId)))
    .map((s) => [s.conversationId, s]));
  const ids = new Set([...live.keys(), ...indexed.keys()]);
  const updated = (id: string) => Math.max(live.get(id)?.updatedAt ?? 0, indexed.get(id)?.updatedAt ?? 0);
  const recent = [...ids].sort((a, b) => updated(b) - updated(a)).slice(0, 20);
  if (!recent.length) return { primaryMode: 'idle', sessions: [] };
  const children = groupChildSubagents(readConversationSummaries(dataDirs), {}, new Set(recent));
  const sessions = recent.map((conversationId): StudioSnapshot['sessions'][number] => {
    const s = live.get(conversationId);
    const m = indexed.get(conversationId);
    const source = m?.source ?? s?.source;
    return {
      conversationId,
      title: m?.title || conversationId.slice(0, 32),
      source: source === 'app' || source === 'cli' ? source : 'acp',
      model: s?.model && s.model !== 'antigravity' ? s.model : m?.model || 'antigravity',
      orbState: mapOrbState(s?.orbMode ?? m?.orbMode ?? 'idle'),
      stepCount: Math.max(s?.stepCount ?? 0, m?.turnCount ?? 0),
      ctxPercent: m?.context.usagePct ?? 0,
      contextKnown: Boolean(m && m.context.totalTokens > 0),
      tokensTotal: m ? m.totalInputTokens + m.totalCacheReadTokens + m.totalOutputTokens : 0,
      costUsd: m?.estimatedCostUsd ?? 0,
      costStatus: !m || (m.unpricedRequests ?? 0) >= m.turnCount ? 'unknown' : m.unpricedRequests ? 'partial' : 'known',
      updatedAt: updated(conversationId),
      subagents: mergeSessionSubagents(conversationId, children.get(conversationId) ?? [], allWorkers),
    };
  });
  const primary = sessions.find((s) => s.orbState !== 'idle');
  return { primaryMode: primary?.orbState === 'waiting' ? 'breathing' : primary?.orbState ?? 'idle', sessions };
}
