import {
  formatDailyFocusRecapMarkdown,
  type ConversationMetrics,
  type FocusJournalStats,
  type QuotaSnapshot,
  type UsageSummary,
} from '@agy-oasis/protocol';
import { copyToClipboard } from '../native-session-ops.js';
import type { StageRuntimeContext, StageState } from '../types.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RecapLiveSource {
  snapshot?: Record<string, unknown> | null;
  usage?: UsageSummary | null;
}

export function resolveRealSessionTitle(title: string | undefined | null, fallback = 'Untitled Session'): string {
  const clean = (title || '').trim();
  return !clean || UUID_RE.test(clean) ? fallback : clean;
}

export function isRealSessionTitle(title: string | undefined | null): boolean {
  const clean = (title || '').trim();
  return clean.length > 0 && !UUID_RE.test(clean);
}

export function buildStageRecapMarkdown(state: StageState, live?: RecapLiveSource | null): string {
  const sourceUsage = live?.usage ?? (live?.snapshot?.usage as UsageSummary | undefined) ?? state.telemetry?.usage;
  const usage = !sourceUsage?.window || sourceUsage.window === 'today' ? sourceUsage : undefined;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const focus = state.focus ?? (live?.snapshot?.focus as FocusJournalStats | undefined) ?? state.telemetry?.focus ?? null;
  const quota = state.quota ?? (live?.snapshot?.quota as QuotaSnapshot | undefined) ?? state.telemetry?.quota ?? null;
  const rawConvs = (live?.snapshot?.conversations as ConversationMetrics[] | undefined) ?? state.telemetry?.conversations ?? [];
  const activeSessions = rawConvs.filter((c) => c.isActive !== false && isRealSessionTitle(c.title)).slice(0, 6).map((c) => ({
    title: c.title.trim(), source: c.source, model: c.model, ctxPct: c.context?.totalTokens ? c.context.usagePct : undefined,
  }));
  const topModels = (usage?.byModel ?? []).slice(0, 5).map((m) => ({
    model: m.key, requests: m.requests, tokens: (m.inputTokens ?? 0) + (m.outputTokens ?? 0) + (m.cacheReadTokens ?? 0), costUsd: m.costUsd,
    unpricedRequests: m.unpricedRequests,
  }));
  return formatDailyFocusRecapMarkdown({
    date: focus?.date || today,
    scene: state.config.scene,
    focusMinutes: focus?.activeMinutes ?? 0,
    goalMinutes: focus?.goalMinutes ?? state.config.telemetry.dailyGoalMinutes ?? 120,
    streakDays: focus?.streakDays ?? 0,
    terrariumTier: focus?.terrariumTier,
    turnsCompleted: focus?.turnsCompleted ?? 0,
    totalRequests: usage?.totalRequests ?? 0,
    inputTokens: usage?.totalInputTokens ?? 0,
    outputTokens: usage?.totalOutputTokens ?? 0,
    cacheReadTokens: usage?.totalCacheReadTokens ?? 0,
    cacheHitRate: usage?.cacheHitRate ?? 0,
    unpricedRequests: usage?.unpricedRequests,
    costUsd: usage?.totalCostUsd ?? 0,
    costLocal: usage?.totalCostLocal,
    currency: usage?.currency ?? state.config.telemetry.currency,
    quota5hRemainingPct: quota?.primary5h ? quota.primary5h.remainingFraction * 100 : null,
    quota7dRemainingPct: quota?.primary7d ? quota.primary7d.remainingFraction * 100 : null,
    quotaSummary: quota?.summaryText ?? null,
    topModels,
    activeSessions,
  });
}

export async function copyDailyFocusRecap(
  state: StageState, live: RecapLiveSource | null | undefined, ctx: StageRuntimeContext,
): Promise<boolean> {
  const enabled = () => {
    const prefs = ctx.getState().config.telemetry;
    return prefs.enabled && prefs.focusChronometer;
  };
  if (!enabled()) return false;
  const cached = live?.usage ?? state.telemetry?.usage;
  const usage = cached?.window === 'today' ? cached :
    await ctx.bridge.rpc?.<UsageSummary>('telemetry.getUsageSummary', { window: 'today' }).catch(() => null);
  if (!enabled()) return false;
  if (usage?.window !== 'today') {
    ctx.toast(ctx.t('oasis.studio.unavailable'), 'warning');
    return false;
  }
  const md = buildStageRecapMarkdown(state, { ...live, usage });
  const ok = await copyToClipboard(md, ctx.doc, ctx.win);
  ctx.toast(ok ? ctx.t('oasis.global.recapCopied') : ctx.t('Failed'), ok ? 'success' : 'error');
  return ok;
}
