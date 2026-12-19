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
  const usage = live?.usage ?? (live?.snapshot?.usage as UsageSummary | undefined) ?? state.telemetry?.usage ?? null;
  const focus = state.focus ?? (live?.snapshot?.focus as FocusJournalStats | undefined) ?? state.telemetry?.focus ?? null;
  const quota = state.quota ?? (live?.snapshot?.quota as QuotaSnapshot | undefined) ?? state.telemetry?.quota ?? null;
  const rawConvs = (live?.snapshot?.conversations as ConversationMetrics[] | undefined) ?? state.telemetry?.conversations ?? [];
  const activeSessions = rawConvs.filter((c) => isRealSessionTitle(c.title)).slice(0, 6).map((c) => ({
    title: c.title.trim(), source: c.source, model: c.model, ctxPct: c.context?.usagePct,
  }));
  const topModels = (usage?.byModel ?? []).slice(0, 5).map((m) => ({
    model: m.key, requests: m.requests, tokens: (m.inputTokens ?? 0) + (m.outputTokens ?? 0) + (m.cacheReadTokens ?? 0), costUsd: m.costUsd,
  }));
  return formatDailyFocusRecapMarkdown({
    date: focus?.date || new Date().toISOString().slice(0, 10),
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
  const md = buildStageRecapMarkdown(state, live);
  const ok = await copyToClipboard(md, ctx.doc, ctx.win);
  ctx.toast(ok ? ctx.t('oasis.global.recapCopied') : ctx.t('Failed'), ok ? 'success' : 'error');
  return ok;
}
