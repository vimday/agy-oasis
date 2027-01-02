import { useEffect, useRef, useState } from 'preact/hooks';
import { formatCompactTokens, formatCurrency } from '@agy-oasis/protocol/browser';
import { useStudioApi } from '../studio-context.js';
import type { StudioHostActions } from '../transport.js';
import type { StudioSnapshot } from '../types.js';
import { getV24Copy } from './v24-labels.js';

export interface SessionEfficiencyAdvisory {
  readonly conversationId: string;
  readonly title: string;
  readonly source: 'app' | 'cli' | 'acp';
  readonly severity: 'warn' | 'critical';
  readonly ctxPercent: number | null;
  readonly cacheDrops: number;
  readonly compactions: number;
  readonly modelSwitches: number;
  readonly actionHint: '/compact' | 'branch-session';
}

export interface TopSessionItem {
  readonly conversationId: string;
  readonly title: string;
  readonly source: 'app' | 'cli' | 'acp';
  readonly tokens: number;
  readonly costUsd: number;
  readonly costKnown: boolean;
}

export interface WorkspaceEfficiencyAnalysis {
  readonly advisories: SessionEfficiencyAdvisory[];
  readonly topSessions: TopSessionItem[];
}

export function analyzeWorkspaceEfficiency(snapshot: StudioSnapshot): WorkspaceEfficiencyAnalysis {
  const byConv = new Map<string, {
    cacheDrops: number;
    compactions: number;
    modelSwitches: number;
    tokens: number;
    costUsd: number;
    costKnown: boolean;
    source: 'app' | 'cli' | 'acp';
  }>();

  for (const r of snapshot.requests) {
    const cid = r.conversationId;
    if (!cid) continue;
    let cur = byConv.get(cid);
    if (!cur) {
      cur = { cacheDrops: 0, compactions: 0, modelSwitches: 0, tokens: 0, costUsd: 0, costKnown: false, source: r.source };
      byConv.set(cid, cur);
    }
    cur.tokens += r.inputTokens + r.outputTokens + r.cacheReadTokens;
    if (r.costKnown !== false && Number.isFinite(r.costUsd)) {
      cur.costUsd += r.costUsd;
      cur.costKnown = true;
    }
    for (const tag of r.anomalies) {
      if (tag === 'cache-drop') cur.cacheDrops += 1;
      else if (tag === 'compaction') cur.compactions += 1;
      else if (tag === 'model-switch') cur.modelSwitches += 1;
    }
  }

  const sessionMap = new Map(snapshot.sessions.map((s) => [s.conversationId, s]));
  const advisories: SessionEfficiencyAdvisory[] = [];
  const seen = new Set<string>();

  for (const s of snapshot.sessions) {
    seen.add(s.conversationId);
    const stats = byConv.get(s.conversationId);
    const ctxKnown = s.contextKnown !== false && Number.isFinite(s.ctxPercent);
    const ctxPct = ctxKnown ? Math.round(s.ctxPercent) : null;
    const cacheDrops = stats?.cacheDrops ?? 0;
    const compactions = stats?.compactions ?? 0;
    const modelSwitches = stats?.modelSwitches ?? 0;
    const churnCount = cacheDrops + compactions + modelSwitches;
    if ((ctxPct !== null && ctxPct >= 78) || churnCount >= 2) {
      const severity: 'warn' | 'critical' = (ctxPct !== null && ctxPct >= 90) || churnCount >= 4 ? 'critical' : 'warn';
      const actionHint: '/compact' | 'branch-session' =
        ctxPct !== null && ctxPct >= 82 ? '/compact' : (cacheDrops + modelSwitches >= 2 ? 'branch-session' : '/compact');
      advisories.push({
        conversationId: s.conversationId,
        title: s.title || s.conversationId.slice(0, 14),
        source: s.source,
        severity,
        ctxPercent: ctxPct,
        cacheDrops,
        compactions,
        modelSwitches,
        actionHint,
      });
    }
  }

  for (const [cid, stats] of byConv) {
    if (seen.has(cid)) continue;
    const churnCount = stats.cacheDrops + stats.compactions + stats.modelSwitches;
    if (churnCount >= 2) {
      advisories.push({
        conversationId: cid,
        title: cid.slice(0, 14),
        source: stats.source,
        severity: churnCount >= 4 ? 'critical' : 'warn',
        ctxPercent: null,
        cacheDrops: stats.cacheDrops,
        compactions: stats.compactions,
        modelSwitches: stats.modelSwitches,
        actionHint: stats.cacheDrops + stats.modelSwitches >= 2 ? 'branch-session' : '/compact',
      });
    }
  }

  advisories.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
    const scoreA = (a.ctxPercent ?? 0) + (a.cacheDrops + a.compactions + a.modelSwitches) * 18;
    const scoreB = (b.ctxPercent ?? 0) + (b.cacheDrops + b.compactions + b.modelSwitches) * 18;
    return scoreB - scoreA;
  });

  const topMap = new Map<string, TopSessionItem>();
  for (const s of snapshot.sessions) {
    if (s.tokensTotal <= 0 && s.costUsd <= 0) continue;
    topMap.set(s.conversationId, {
      conversationId: s.conversationId,
      title: s.title || s.conversationId.slice(0, 14),
      source: s.source,
      tokens: s.tokensTotal,
      costUsd: s.costUsd,
      costKnown: s.costStatus !== 'unknown',
    });
  }
  for (const [cid, stats] of byConv) {
    if (topMap.has(cid) || stats.tokens <= 0) continue;
    const s = sessionMap.get(cid);
    topMap.set(cid, {
      conversationId: cid,
      title: s?.title || cid.slice(0, 14),
      source: stats.source,
      tokens: stats.tokens,
      costUsd: stats.costUsd,
      costKnown: stats.costKnown,
    });
  }

  const topSessions = [...topMap.values()]
    .sort((a, b) => (b.costUsd - a.costUsd) || (b.tokens - a.tokens))
    .slice(0, 3);

  return { advisories, topSessions };
}

function useAdvisorActions(
  isZh: boolean,
  tx: (zh: string, en: string) => string,
  onStatus?: (msg: string) => void,
) {
  const api = useStudioApi();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);
  const runCompact = async (cid: string) => {
    const key = `compact:${cid}`;
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyKey(key);
    try {
      const res = (await api.compact(cid)) as { ok?: boolean } | null | undefined;
      if (mountedRef.current) onStatus?.(res?.ok === false
        ? tx('请先在 Antigravity 窗口中打开该会话再触发 /compact', 'Open this session in Antigravity first before triggering /compact')
        : tx('已为会话发送 /compact 指令', 'Triggered /compact for session'));
    } catch (err) {
      if (mountedRef.current) onStatus?.(err instanceof Error ? err.message : tx('触发 /compact 失败', 'Compact failed'));
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusyKey(null);
    }
  };
  const runFork = async (cid: string) => {
    const key = `fork:${cid}`;
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyKey(key);
    try {
      const res = await api.callRpc<{ ok?: boolean; newConversationId?: string; error?: string }>('session.fork', { conversationId: cid });
      const ok = Boolean(res.ok && res.data?.ok !== false);
      if (mountedRef.current) onStatus?.(ok
        ? tx('已从该会话创建分支会话', 'Forked clean branch session')
        : (res.data?.error ?? res.error?.message ?? tx('分支会话失败，请确认宿主窗口已连接', 'Fork failed — ensure host window is attached')));
    } catch (err) {
      if (mountedRef.current) onStatus?.(err instanceof Error ? err.message : tx('分支会话失败', 'Fork failed'));
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusyKey(null);
    }
  };
  return { busyKey, runCompact, runFork };
}

export function CacheAdvisorBanner({ snapshot, onInspect, onStatus }: {
  snapshot: StudioSnapshot;
  onInspect: (conversationId: string) => void;
  onStatus?: (msg: string) => void;
}) {
  const { advisories } = analyzeWorkspaceEfficiency(snapshot);
  const v24 = getV24Copy(snapshot.language, snapshot.hostAppearance?.lang);
  const { busyKey, runCompact, runFork } = useAdvisorActions(v24.isZh, v24.tx, onStatus);
  if (!advisories.length) return null;
  const lead = advisories[0]!;
  const isFork = lead.actionHint === 'branch-session';
  const leadIsApp = lead.source === 'app';
  return (
    <div class="oasis-advisor-banner" data-severity={lead.severity} role="status">
      <span class="oasis-advisor-dot" aria-hidden="true" />
      <span class="oasis-advisor-message">
        <strong class="oasis-advisor-target oasis-truncate" title={lead.title}>{lead.title}</strong>
        {lead.ctxPercent !== null && lead.ctxPercent >= 78
          ? v24.tx(`上下文已用 ${lead.ctxPercent}%，建议整理`, `${lead.ctxPercent}% of context used. Consider shortening it.`)
          : v24.tx('建议检查缓存命中率和模型切换记录', 'Review cache hits and model changes.')}
      </span>
      <div class="oasis-advisor-actions">
        {leadIsApp && (
          <button type="button" class="oasis-btn sm" data-action={lead.actionHint} disabled={Boolean(busyKey)}
            onClick={() => void (isFork ? runFork(lead.conversationId) : runCompact(lead.conversationId))}>
            {isFork ? v24.tx('分支会话', 'Fork') : '/compact'}
          </button>
        )}
        <button type="button" class="oasis-btn sm primary" onClick={() => onInspect(lead.conversationId)}>
          {v24.inspectSession}
        </button>
      </div>
    </div>
  );
}

export function CacheAdvisorCard({ snapshot, onInspectSession, onStatus, hostActions }: {
  snapshot: StudioSnapshot;
  onInspectSession: (conversationId: string) => void;
  onStatus?: (msg: string) => void;
  hostActions?: StudioHostActions;
}) {
  const { advisories, topSessions } = analyzeWorkspaceEfficiency(snapshot);
  const v24 = getV24Copy(snapshot.language, snapshot.hostAppearance?.lang);
  const { busyKey, runCompact, runFork } = useAdvisorActions(v24.isZh, v24.tx, onStatus);
  if (!advisories.length && !topSessions.length) return null;
  const maxTokens = Math.max(1, ...topSessions.map((s) => s.tokens));

  return (
    <div class="oasis-efficiency-grid">
      {advisories.length > 0 && (
        <section class="oasis-card oasis-advisor-card">
          <div class="oasis-card-head">
            <h3>{v24.advisorTitle}</h3>
            <span class="oasis-pill warn">{advisories.length}</span>
          </div>
          <p class="oasis-muted">{v24.advisorSubtitle}</p>
          <div class="oasis-advisor-list">
            {advisories.slice(0, 4).map((item) => {
              const tags: string[] = [];
              if (item.ctxPercent !== null && item.ctxPercent >= 78) tags.push(`CTX ${item.ctxPercent}%`);
              if (item.cacheDrops > 0) tags.push(v24.tx(`缓存骤降 ×${item.cacheDrops}`, `cache-drop ×${item.cacheDrops}`));
              if (item.compactions > 0) tags.push(v24.tx(`压缩 ×${item.compactions}`, `compact ×${item.compactions}`));
              if (item.modelSwitches > 0) tags.push(v24.tx(`切模型 ×${item.modelSwitches}`, `switch ×${item.modelSwitches}`));
              const isAppSession = item.source === 'app';
              const canFocus = Boolean(hostActions?.openConversation && isAppSession);
              return (
                <div key={item.conversationId} class="oasis-advisor-row" data-severity={item.severity}>
                  <button type="button" class="oasis-advisor-main" onClick={() => onInspectSession(item.conversationId)}>
                    <span class="oasis-advisor-meta">
                      <strong class="oasis-truncate">{item.title}</strong>
                      <small class="oasis-mono">{tags.join(' · ')}</small>
                    </span>
                  </button>
                  <div class="oasis-advisor-actions">
                    {isAppSession && (
                      <>
                        <button type="button" class={`oasis-btn sm${item.actionHint === '/compact' ? ' primary' : ''}`}
                          disabled={Boolean(busyKey)} onClick={() => void runCompact(item.conversationId)}>
                          /compact
                        </button>
                        <button type="button" class={`oasis-btn sm${item.actionHint === 'branch-session' ? ' primary' : ''}`}
                          disabled={Boolean(busyKey)} onClick={() => void runFork(item.conversationId)}>
                          {v24.tx('分支', 'Fork')}
                        </button>
                      </>
                    )}
                    {canFocus && (
                      <button type="button" class="oasis-btn sm ghost"
                        onClick={() => void hostActions?.openConversation?.(item.conversationId)}>
                        {v24.tx('定位', 'Focus')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {topSessions.length > 0 && (
        <section class="oasis-card oasis-top-sessions">
          <div class="oasis-card-head">
            <h3>{v24.topSessionsTitle}</h3>
            <span class="oasis-muted oasis-mono">{topSessions.length}</span>
          </div>
          <div class="oasis-top-list">
            {topSessions.map((item, idx) => {
              const pct = Math.max(6, Math.round((item.tokens / maxTokens) * 100));
              const color = ['var(--oasis-accent)', 'var(--oasis-week)', 'var(--oasis-warn)'][Math.min(idx, 2)];
              return (
                <button key={item.conversationId} type="button" class="oasis-top-row"
                  onClick={() => onInspectSession(item.conversationId)}>
                  <span class="oasis-top-head">
                    <span class="oasis-pill">{item.source.toUpperCase()}</span>
                    <strong class="oasis-truncate">{item.title}</strong>
                    <span class="oasis-mono">{formatCompactTokens(item.tokens)}</span>
                    <span class="oasis-mono oasis-muted">
                      {item.costKnown ? formatCurrency(item.costUsd, snapshot.currency, snapshot.fxRates) : '—'}
                    </span>
                  </span>
                  <span class="oasis-bar"><span style={{ width: `${pct}%`, background: color }} /></span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
