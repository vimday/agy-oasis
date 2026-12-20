import type { ConversationMetrics } from '@agy-oasis/protocol';
import { groupChildSubagents, readConversationSummaries } from '@agy-oasis/telemetry';
import { isSessionActive } from '../session-state.js';
import type { DaemonRpcDeps } from './types.js';

type SessionDeps = Pick<DaemonRpcDeps, 'hookReceiver' | 'aggregator' | 'settings'>;

export function buildConversations(deps: SessionDeps, cfg = deps.settings.getConfig().telemetry): ConversationMetrics[] {
  if (!cfg.enabled) return [];
  const visible = (source: string) => source === 'app' || (source === 'cli' ? cfg.includeCli : cfg.includeAcp);
  const liveMap = new Map(deps.hookReceiver.getLiveSessions(cfg).filter((s) => visible(s.source)).map((s) => [s.conversationId, s]));
  const base = deps.aggregator.toConversationMetricsList().filter((c) => visible(c.source));
  const seen = new Set<string>();
  const out: ConversationMetrics[] = base.filter((c) => {
    if (seen.has(c.conversationId)) return false;
    seen.add(c.conversationId);
    return true;
  }).map((c) => {
    const live = liveMap.get(c.conversationId);
    if (!live) return c;
    return {
      ...c,
      model: live.model && live.model !== 'antigravity' ? live.model : c.model,
      updatedAt: Math.max(c.updatedAt, live.updatedAt),
      isActive: isSessionActive(live.orbMode),
      isWaitingUser: live.orbMode === 'breathing',
      orbMode: live.orbMode,
      lastToolName: live.lastToolName ?? c.lastToolName,
      lastError: live.lastError ?? c.lastError,
    };
  });

  for (const live of liveMap.values()) {
    if (seen.has(live.conversationId)) continue;
    if (deps.aggregator.isSubagent(live.conversationId)) continue;
    out.push({
      conversationId: live.conversationId,
      title: live.conversationId.slice(0, 28),
      source: live.source,
      workspacePath: '',
      model: live.model,
      createdAt: live.updatedAt,
      updatedAt: live.updatedAt,
      isActive: isSessionActive(live.orbMode),
      isWaitingUser: live.orbMode === 'breathing',
      orbMode: live.orbMode,
      turnCount: live.stepCount,
      subagentCount: 0,
      unreadCount: 0,
      context: {
        systemTokens: 0, rulesTokens: 0, skillsTokens: 0, historyTokens: 0,
        toolsTokens: 0, attachmentsTokens: 0, totalTokens: 0, maxTokens: 1_000_000,
        usagePct: 0, compactionCount: 0, lastCompactionAt: null, reconciled: false,
      },
      totalInputTokens: 0, totalOutputTokens: 0, totalCacheReadTokens: 0,
      cacheHitRate: 0, avgDecodeTps: 0, avgTtftMs: 0, estimatedCostUsd: 0,
      lastToolName: live.lastToolName, lastError: live.lastError,
    });
  }

  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function countActiveSubagents(deps: DaemonRpcDeps, includeCli: boolean): number {
  const activeIds = new Set<string>();
  for (const w of deps.db.listExternalWorkers()) {
    if (w.status === 'running') activeIds.add(w.workerId);
  }
  const dataDirs = includeCli ? [deps.paths.appDataDir, deps.paths.cliDataDir].filter(Boolean) : [deps.paths.appDataDir];
  const summaries = readConversationSummaries(dataDirs);
  for (const children of groupChildSubagents(summaries).values()) {
    for (const child of children) {
      if (child.status === 'running' || child.status === 'waiting') activeIds.add(child.id);
    }
  }
  for (const live of deps.hookReceiver.getLiveSessions()) {
    if (
      (includeCli || live.source !== 'cli') &&
      isSessionActive(live.orbMode) &&
      !summaries.has(live.conversationId) &&
      deps.aggregator.isSubagent(live.conversationId)
    ) {
      activeIds.add(live.conversationId);
    }
  }
  return activeIds.size;
}
