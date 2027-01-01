import {
  AmbientWashSchema,
  GlassMaterialSchema,
  OASIS_PROTOCOL_VERSION,
  ProseAccentSchema,
  SurfaceStyleSchema,
  ThemePresetIdSchema,
  UserBubbleStyleSchema,
  type FocusJournalStats,
  type OasisConfig,
  type OasisPaths,
  type QuotaSnapshot,
} from '@agy-oasis/protocol';
import { z } from 'zod';
import type { OasisDb, PackManager, SettingsStore } from '@agy-oasis/store';
import { buildUsageSummary, ExchangeRateCache, FocusChronometer, OfficialQuotaService } from '@agy-oasis/telemetry';
import { buildThemeConfigPatch, getPresetMeta } from '@agy-oasis/theme-engine';
import { refreshExportedTheme } from './cli-theme.js';
import type { LiveSessionTrack } from './hook-receiver.js';
import { formatLocalDateKey } from './mcp-focus-recap.js';
import type { ExternalAgentAdapter, McpToolCallResult } from './mcp-tool-defs.js';

export interface McpAppHandlerDeps {
  db: OasisDb;
  settings: SettingsStore;
  packs: PackManager;
  paths?: OasisPaths;
  fxCache?: ExchangeRateCache;
  getLiveSessionCount?: () => number;
  getLiveSessions?: () => LiveSessionTrack[];
  getOwnerMode?: () => 'sidecar' | 'cli';
  getQuotaSnapshot?: () => QuotaSnapshot | null;
  getFocusStats?: () => FocusJournalStats;
  onConfigChanged?: () => void;
  externalAdapter?: ExternalAgentAdapter;
}

const ATELIER_APPLY_SCHEMA = z.object({
  preset: ThemePresetIdSchema.optional(),
  mode: z.enum(['auto', 'light', 'dark']).optional(),
  applyToHost: z.boolean().optional(),
  applyTypographyToHost: z.boolean().optional(),
  surfaceStyle: SurfaceStyleSchema.optional(),
  flatBorderless: z.boolean().optional(),
  glassMaterial: GlassMaterialSchema.optional(),
  ambientWash: AmbientWashSchema.optional(),
  proseAccent: ProseAccentSchema.optional(),
  userBubbleStyle: UserBubbleStyleSchema.optional(),
  surfaceGrain: z.boolean().optional(),
  editorialHeadings: z.boolean().optional(),
  italicComments: z.boolean().optional(),
  fontThicken: z.boolean().optional(),
}).strict();

function ok(text: string, structuredContent: Record<string, unknown>): McpToolCallResult {
  return { content: [{ type: 'text', text }], structuredContent };
}

function extractThemeState(cfg: OasisConfig) {
  const flatBorderless = Boolean(cfg.theme.params.flatBorderless);
  return {
    preset: cfg.theme.preset,
    enabled: cfg.theme.enabled,
    applyToHost: cfg.theme.applyToHost,
    applyTypographyToHost: cfg.theme.applyTypographyToHost,
    mode: cfg.theme.params.mode,
    surfaceStyle: cfg.theme.params.surfaceStyle ?? (flatBorderless ? 'flat' : 'layered'),
    flatBorderless,
    glassMaterial: cfg.theme.params.glassMaterial,
    ambientWash: cfg.theme.params.ambientWash,
    proseAccent: cfg.theme.params.proseAccent,
    userBubbleStyle: cfg.theme.params.userBubbleStyle,
    surfaceGrain: cfg.theme.params.surfaceGrain,
    editorialHeadings: cfg.theme.params.editorialHeadings,
    italicComments: cfg.theme.params.italicComments,
    fontThicken: cfg.theme.params.fontThicken,
  };
}

function buildCockpitPayload(deps: McpAppHandlerDeps, includeUsageDetails: boolean): Record<string, unknown> {
  const cfg = deps.settings.getConfig();
  const owner = deps.getOwnerMode?.() ?? 'cli';
  const focusEnabled = cfg.telemetry.enabled && cfg.telemetry.focusChronometer;
  const focusStats = focusEnabled
    ? (deps.getFocusStats?.() ?? new FocusChronometer({ db: deps.db, dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes }).getJournalStats())
    : null;
  const terrariumStage = focusStats
    ? { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 }[focusStats.terrariumTier]
    : 1;
  const quota = cfg.telemetry.enabled
    ? (deps.getQuotaSnapshot ? deps.getQuotaSnapshot() : new OfficialQuotaService({ db: deps.db, binaryPath: null }).getLatest())
    : null;
  const quota5hRemainingPct = quota?.primary5h ? Math.round(quota.primary5h.remainingFraction * 100) : null;
  const quota7dRemainingPct = quota?.primary7d ? Math.round(quota.primary7d.remainingFraction * 100) : null;

  const sessions = cfg.telemetry.enabled
    ? (deps.getLiveSessions?.() ?? []).slice(0, 12).map((s) => ({
        conversationId: s.conversationId,
        source: s.source,
        model: s.model,
        orbMode: s.orbMode,
        lastToolName: s.lastToolName,
        stepCount: s.stepCount,
        updatedAt: s.updatedAt,
      }))
    : [];
  const activeSessions = cfg.telemetry.enabled ? (deps.getLiveSessionCount?.() ?? sessions.length) : 0;

  const workers = deps.db.listExternalWorkers().slice(0, 12).map((w) => ({
    workerId: w.workerId,
    backend: w.backend,
    status: w.status,
    model: typeof w.meta?.model === 'string' ? w.meta.model : (w.label ?? undefined),
    updatedAt: w.updatedAtMs,
  }));

  let usage7d: Record<string, unknown> | null = null;
  if (includeUsageDetails && cfg.telemetry.enabled) {
    const startDay = new Date();
    startDay.setHours(0, 0, 0, 0);
    startDay.setDate(startDay.getDate() - 6);
    const reqs = deps.db.queryRequestEvents({
      startMs: startDay.getTime(),
      endMs: Date.now(),
      includeCli: cfg.telemetry.includeCli,
      includeAcp: cfg.telemetry.includeAcp,
    });
    const fxRate = (deps.fxCache ?? new ExchangeRateCache({ db: deps.db })).getRate(cfg.telemetry.currency);
    const u = buildUsageSummary(reqs, { window: 'all', currency: cfg.telemetry.currency, fxRate });
    const totalTokens = u.totalInputTokens + u.totalOutputTokens + u.totalCacheReadTokens;
    usage7d = {
      sinceDate: formatLocalDateKey(startDay),
      totalRequests: u.totalRequests,
      unpricedRequests: u.unpricedRequests,
      totalTokens,
      cacheHitPct: Number((u.cacheHitRate * 100).toFixed(1)),
      totalCostUsd: Number(u.totalCostUsd.toFixed(4)),
      currency: cfg.telemetry.currency,
      topModels: u.byModel.slice(0, 5).map((m) => ({
        model: m.key,
        requests: m.requests,
        tokens: m.inputTokens + m.cacheReadTokens + m.outputTokens,
        costUsd: Number(m.costUsd.toFixed(4)),
      })),
    };
  }

  return {
    title: 'Oasis Cockpit',
    version: OASIS_PROTOCOL_VERSION,
    owner,
    scene: cfg.scene,
    muted: cfg.sensory.muted,
    locale: cfg.locale.locale,
    themePreset: cfg.theme.preset,
    activeSessions,
    sessions,
    packCount: deps.packs.listSummaries().length,
    quota: {
      quota5hRemainingPct,
      quota7dRemainingPct,
      summaryText: quota?.summaryText ?? null,
    },
    focus: {
      enabled: focusEnabled,
      todayMinutes: focusStats ? Math.round(focusStats.activeMinutes) : 0,
      dailyGoalMinutes: cfg.telemetry.dailyGoalMinutes,
      streakDays: focusStats?.streakDays ?? 0,
      turnsToday: focusStats?.turnsCompleted ?? 0,
      terrariumStage,
    },
    usage7d,
    externalWorkers: {
      enabled: cfg.externalAgents.enabled,
      runningCount: workers.filter((w) => w.status === 'running').length,
      items: workers,
    },
  };
}

export function handleOpenCockpit(deps: McpAppHandlerDeps): McpToolCallResult {
  const payload = buildCockpitPayload(deps, true);
  const q = payload.quota as { quota5hRemainingPct: number | null; quota7dRemainingPct: number | null };
  const f = payload.focus as { enabled: boolean; todayMinutes: number; dailyGoalMinutes: number };
  const qStr = [
    q.quota5hRemainingPct != null ? `5h ${q.quota5hRemainingPct}%` : '',
    q.quota7dRemainingPct != null ? `7d ${q.quota7dRemainingPct}%` : '',
  ].filter(Boolean).join(' / ');
  const summary = `Oasis Cockpit (${payload.scene}, ${payload.owner}): ${payload.activeSessions} active session(s)${f.enabled ? ` · ${f.todayMinutes}/${f.dailyGoalMinutes}m focus` : ''}${qStr ? ` · quota ${qStr}` : ''}.`;
  return ok(summary, { ...payload, summary });
}

export function handleAppSnapshot(deps: McpAppHandlerDeps): McpToolCallResult {
  const payload = buildCockpitPayload(deps, true);
  return ok('Oasis Cockpit snapshot refreshed.', payload);
}

export function handleOpenAtelier(deps: McpAppHandlerDeps): McpToolCallResult {
  const cfg = deps.settings.getConfig();
  const theme = extractThemeState(cfg);
  const summary = `Oasis Atelier: preset "${theme.preset}" (${theme.mode}, ${theme.surfaceStyle}, bubble: ${theme.userBubbleStyle}, prose: ${theme.proseAccent}).`;
  return ok(summary, {
    title: 'Oasis Atelier',
    version: OASIS_PROTOCOL_VERSION,
    locale: cfg.locale.locale,
    scene: cfg.scene,
    theme,
    presetCount: getPresetMeta().length,
    summary,
  });
}

export function handleAppThemeCatalog(deps: McpAppHandlerDeps): McpToolCallResult {
  const cfg = deps.settings.getConfig();
  const presets = getPresetMeta().map((meta) => ({
    id: meta.id,
    name: meta.name,
    zhName: meta.zhName,
    description: meta.description,
    school: meta.school ?? 'classicDark',
    mode: meta.mode,
    adaptive: Boolean(meta.adaptive),
    flat: Boolean(meta.flat),
    preview: {
      s0: meta.preview.s0,
      s2: meta.preview.s2,
      fg: meta.preview.foreground,
      accent: meta.preview.primary,
      border: meta.preview.border,
    },
    ...(meta.previewDark ? {
      previewDark: {
        s0: meta.previewDark.s0,
        s2: meta.previewDark.s2,
        fg: meta.previewDark.foreground,
        accent: meta.previewDark.primary,
        border: meta.previewDark.border,
      },
    } : {}),
  }));
  return ok(`Loaded ${presets.length} Oasis OKLCH theme families.`, {
    locale: cfg.locale.locale,
    theme: extractThemeState(cfg),
    presets,
  });
}

export function handleAppApplyAtelier(deps: McpAppHandlerDeps, args: Record<string, unknown>): McpToolCallResult {
  const parsed = ATELIER_APPLY_SCHEMA.safeParse(args);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join('.') || 'args'}: ${i.message}`).join('; ');
    return { content: [{ type: 'text', text: `Invalid Atelier settings: ${detail}` }], isError: true };
  }
  const current = deps.settings.getConfig();
  const patch = buildThemeConfigPatch(parsed.data as Record<string, unknown>, current.theme.preset);
  const updated = deps.settings.updateConfig(patch);
  if (deps.paths) {
    try { refreshExportedTheme(deps.paths.cliDataDir, updated.theme); } catch {}
  }
  deps.onConfigChanged?.();
  const theme = extractThemeState(updated);
  return ok(`Applied Oasis Atelier theme "${theme.preset}" (${theme.mode}, ${theme.surfaceStyle}).`, {
    ok: true,
    locale: updated.locale.locale,
    theme,
  });
}
