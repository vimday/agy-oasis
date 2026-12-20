import {
  inferHookSourceProduct, normalizeHookError,
  type ConversationMetrics, type HookEventEnvelope, type OasisPaths, type OverviewSubagent, type ProgressOrbMode,
} from '@agy-oasis/protocol';
import type { ConversationSummaryRow, TelemetryAggregator } from '@agy-oasis/telemetry';
import type { LiveSessionTrack } from './hook-receiver.js';

export const SESSION_ACTIVE_WINDOW_MS = 5 * 60_000;

type SessionSources = { includeCli?: boolean; includeAcp?: boolean };

export function sessionVisible(source: string, cfg: SessionSources): boolean {
  return source === 'app' || (source === 'cli' ? cfg.includeCli !== false : cfg.includeAcp !== false);
}

export function hookSessionSource(env: Pick<HookEventEnvelope, 'source' | 'transcriptPath' | 'artifactDirectoryPath'>): LiveSessionTrack['source'] {
  if (inferHookSourceProduct(env) === 'cli') return 'cli';
  // The hook protocol has no ACP enum. T3 and Orca use a distinct directory component.
  const acp = /(?:^|[\\/])antigravity-acp(?:[\\/]|$)/i;
  return acp.test(env.transcriptPath ?? '') || acp.test(env.artifactDirectoryPath ?? '') ? 'acp' : 'app';
}

export function sessionDataDirs(
  paths: OasisPaths,
  aggregator: TelemetryAggregator | undefined,
  { includeCli = true, includeAcp = true }: SessionSources,
): string[] {
  const dirs = [paths.appDataDir];
  if (includeCli) dirs.push(paths.cliDataDir);
  if (includeAcp) dirs.push(...(aggregator?.getAcpDataDirs?.() ?? []));
  return dirs.filter(Boolean);
}

export function liveChildStates(liveSessions: readonly LiveSessionTrack[]) {
  const states = new Map<string, { updatedAt: number; status: OverviewSubagent['status'] }>();
  for (const { conversationId, orbMode, updatedAt } of liveSessions) {
    const status = orbMode === 'breathing' ? 'waiting' : orbMode === 'error' ? 'error' :
      isSessionActive(orbMode) ? 'running' : 'done';
    states.set(conversationId, { updatedAt, status });
  }
  return states;
}

export function workerStatus(status: string): OverviewSubagent['status'] {
  if (status === 'running') return 'running';
  if (status === 'failed' || status === 'timeout' || status === 'stale') return 'error';
  return 'done';
}

export function isSessionActive(mode: ProgressOrbMode): boolean {
  return mode !== 'idle' && mode !== 'done' && mode !== 'error';
}

// A live hook wins ties. File mtime only estimates activity, so prefer an explicit native status.
export function sessionState(
  live: LiveSessionTrack | undefined,
  metric: ConversationMetrics | undefined,
  summary: ConversationSummaryRow | undefined,
  now: number,
): Pick<ConversationMetrics, 'orbMode' | 'isActive' | 'isWaitingUser' | 'updatedAt'> {
  const modified = summary?.lastModifiedTimeMs ?? 0;
  const updatedAt = Math.max(live?.updatedAt ?? 0, metric?.updatedAt ?? 0, modified);
  let orbMode = live?.orbMode ?? (metric?.isWaitingUser ? 'breathing' : metric?.orbMode ?? 'idle');
  const stale = now - modified > SESSION_ACTIVE_WINDOW_MS;
  if (summary && modified > (live?.updatedAt ?? 0) && (!stale || modified >= updatedAt)) {
    const status = summary.status.toUpperCase().replace(/^CASCADE_RUN_STATUS_/, '');
    if (summary.killed || ['IDLE', 'DONE', 'COMPLETED'].includes(status)) orbMode = 'idle';
    else if (status === 'ERROR' || status === 'FAILED') orbMode = 'error';
    else if (status === 'WAITING_FOR_USER' || status === 'WAITING') orbMode = stale ? 'idle' : 'breathing';
    else if (status === 'RUNNING' || status === 'IN_PROGRESS') {
      if (stale) orbMode = 'idle';
      else if (!isSessionActive(orbMode) || orbMode === 'breathing') orbMode = 'working';
    }
  }
  return { updatedAt, orbMode, isActive: isSessionActive(orbMode), isWaitingUser: orbMode === 'breathing' };
}

export function orbModeForHook(envelope: HookEventEnvelope): ProgressOrbMode {
  if (normalizeHookError(envelope.error)) return 'error';
  switch (envelope.hookEventName) {
    case 'SessionStart': return 'connecting';
    case 'PreInvocation': return 'solving';
    case 'PreToolUse': {
      const tool = (envelope.toolCall?.name ?? envelope.toolName ?? '').toLowerCase();
      if (tool.includes('search') || tool.includes('read') || tool.includes('grep')) return 'searching';
      if (tool.includes('write') || tool.includes('edit')) return 'composing';
      return 'working';
    }
    case 'PostToolUse': return 'working';
    case 'PostInvocation': return 'composing';
    case 'Stop':
      if (envelope.terminationReason === 'ERROR') return 'error';
      if (envelope.fullyIdle || envelope.terminationReason === 'USER_CANCELED') return 'idle';
      if (envelope.continuationActive) return 'working';
      return envelope.fullyIdle === false ? 'breathing' : 'idle';
  }
}
