import {
  getOasisPaths, HookEventNameSchema, inferHookSourceProduct, OASIS_HOOK_SCHEMA_VERSION,
  type HookSourceProduct, type OasisPathEnv, type QuotaSnapshot, type RulesPack,
  isAudioSuppressed, type ServerInfo, type TelemetryConfig,
} from '@agy-oasis/protocol';
import { OasisDb, PackManager, RulesEngine, SettingsStore, TELEMETRY_RETENTION_DAYS } from '@agy-oasis/store';
import {
  FocusChronometer, hasExpiredResetWindow, OfficialQuotaService, TelemetryAggregator,
} from '@agy-oasis/telemetry';
import { HookReceiver, isSessionActive, orbModeForHook, readLiveServerInfo, type buildStudioSnapshot } from '@agy-oasis/daemon';
import type { TuiState } from './tui.js';

type Env = OasisPathEnv & NodeJS.ProcessEnv;
type StudioSnapshot = ReturnType<typeof buildStudioSnapshot>;

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env?: Env;
  terminal?: NodeJS.WriteStream;
}

const TERRARIUM_TIERS = ['seed', 'sprout', 'grove', 'canopy', 'sanctuary'] as const;

export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Settings commands should neither ingest hook events nor initialize telemetry.
export function openSettingsContext(env: Env) {
  const paths = getOasisPaths(env, 'cli');
  const db = new OasisDb({ dbPath: paths.dbPath, retentionDays: TELEMETRY_RETENTION_DAYS });
  const settings = new SettingsStore({ db, configPath: paths.configPath });
  return { paths, db, settings };
}

export function openCliContext(env: Env) {
  const { paths, db, settings } = openSettingsContext(env);
  try {
    const packs = new PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
    const rulesEngine = new RulesEngine();
    rulesEngine.setPacks(packs.getValidPacks<RulesPack>('rules'));
    const receiver = new HookReceiver({ paths, db, settings, rulesEngine, enableSocket: false });
    const { telemetry } = settings.getConfig();
    if (telemetry.enabled && !readLiveServerInfo(env)) receiver.drainSpool();
    let aggregator: TelemetryAggregator | undefined;
    const quotaService = new OfficialQuotaService({ db, timeoutMs: 1500 });
    const chronometer = new FocusChronometer({ db, dailyGoalMinutes: settings.getConfig().telemetry.dailyGoalMinutes });
    return {
      db, settings, packs, receiver, quotaService, chronometer, lastScanMs: 0,
      // A connected monitor already has a snapshot. Avoid hydrating all local scan watermarks.
      get aggregator() {
        const { includeCli, includeAcp, extraAcpDirs } = settings.getConfig().telemetry;
        return aggregator ??= new TelemetryAggregator({ db, env, includeCli, includeAcp, extraAcpDirs });
      },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}

type CliContext = ReturnType<typeof openCliContext>;

export function syncTelemetryAndFocus(ctx: CliContext): void {
  const { telemetry } = ctx.settings.getConfig();
  if (!telemetry.enabled) return;
  try {
    ctx.aggregator.scanIncremental({ sources: telemetry });
    if (telemetry.focusChronometer) ctx.chronometer.seedFromDatabase(telemetry);
  } catch {
    // A busy host database should not prevent displaying existing local data.
  }
  ctx.lastScanMs = Date.now();
}

export async function notifySettingsChange(
  io: Partial<CliIo>, legacyPath: string, legacyBody: Record<string, unknown>,
): Promise<void> {
  const live = readLiveServerInfo(io.env ?? process.env);
  if (!live) return;
  const post = (path: string, body?: Record<string, unknown>) => fetch(`http://${live.host}:${live.port}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': live.token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(1500),
    redirect: 'error',
  });
  try {
    // The CLI has already persisted this change. Only old sidecars need the patch replayed.
    const res = await post('/api/settings/reload');
    await res.body?.cancel();
    if (res.ok) return;
    if (res.status === 404) {
      const legacy = await post(legacyPath, legacyBody);
      await legacy.body?.cancel();
      if (legacy.ok) return;
    }
  } catch {
    // Keep the successful local write even when the live sidecar is unavailable.
  }
  io.stderr?.('Saved locally. The sidecar did not confirm the change. Run "agy-oasis doctor".\n');
}

export async function setMuted(settings: SettingsStore, io: Partial<CliIo>, muted?: boolean) {
  const current = settings.getConfig().sensory;
  const nextMuted = muted ?? (!current.muted && current.acousticEngine !== 'off');
  const enableVoice = !nextMuted && current.acousticEngine === 'off';
  const next = settings.updateConfig({
    sensory: { muted: nextMuted, ...(enableVoice ? { acousticEngine: 'felt' } : {}) },
  });
  await notifySettingsChange(io, '/api/settings', { muted: nextMuted, ...(enableVoice ? { voice: 'felt' } : {}) });
  return next.sensory;
}

async function fetchSnapshot(live: ServerInfo | null): Promise<StudioSnapshot | null> {
  if (!live) return null;
  try {
    const res = await fetch(`http://${live.host}:${live.port}/api/snapshot`, {
      headers: { 'X-Sidecar-Token': live.token },
      signal: AbortSignal.timeout(3500),
      redirect: 'error',
    });
    if (!res.ok) return null;
    const data = await res.json() as StudioSnapshot;
    return Array.isArray(data?.sessions) && data.quota && data.chronometer ? data : null;
  } catch {
    return null;
  }
}

export async function resolveQuotaSnapshot(quotaService: OfficialQuotaService, env: Env): Promise<QuotaSnapshot | null> {
  const latest = env.AGY_OASIS_SKIP_QUOTA_EXEC === '1'
    ? quotaService.getLatest()
    : await quotaService.refreshIfNeeded().catch(() => null);
  return hasExpiredResetWindow(latest) ? null : latest;
}

function percentage(fraction: number | null | undefined) {
  return fraction != null && Number.isFinite(fraction) ? Math.round(fraction * 100) : null;
}

export function visibleSource(source: string, cfg: TelemetryConfig): boolean {
  return cfg.enabled && (source === 'app' || (source === 'cli' ? cfg.includeCli : cfg.includeAcp));
}

interface MonitorSession {
  conversationId: string;
  ctxPercent: number | null;
  orbState: string;
  updatedAt: number;
}

function currentActivity(
  sessions: MonitorSession[], hooks: ReturnType<OasisDb['listHookEvents']>, nowMs: number,
) {
  const recent = nowMs - 5 * 60_000;
  const ordered = new Map(sessions.map((s) => [s.conversationId, s]));
  // Newest per conversation wins. Equal timestamps use insertion order.
  for (const hook of hooks) {
    const id = hook.conversationId;
    if (!id || hook.tsMs < recent || hook.tsMs > nowMs) continue;
    const prev = ordered.get(id);
    if (prev && prev.updatedAt >= hook.tsMs) continue;
    const event = HookEventNameSchema.safeParse(hook.eventName);
    if (!event.success) continue;
    const mode = orbModeForHook({
      v: OASIS_HOOK_SCHEMA_VERSION, hookEventName: event.data, tsMs: hook.tsMs,
      toolName: hook.toolName, error: hook.errorText, terminationReason: hook.terminationReason,
      continuationActive: hook.continuationActive ?? undefined, fullyIdle: hook.fullyIdle ?? undefined,
    });
    ordered.set(id, {
      conversationId: id, updatedAt: hook.tsMs, ctxPercent: prev?.ctxPercent ?? null,
      orbState: !isSessionActive(mode) ? 'idle' : mode === 'breathing' ? 'waiting' : mode,
    });
  }
  const active = [...ordered.values()].filter((s) =>
    s.orbState !== 'idle' && s.updatedAt >= recent && s.updatedAt <= nowMs,
  ).sort((a, b) => b.updatedAt - a.updatedAt);
  const current = active[0] ?? sessions[0];
  return {
    activeSessions: active.length, orbState: active[0]?.orbState ?? 'idle',
    ctxPct: current?.ctxPercent ?? null,
  };
}

export async function readMonitor(ctx: CliContext, env: Env, interactive = false) {
  const live = readLiveServerInfo(env);
  const snapshot = await fetchSnapshot(live);
  const cfg = ctx.settings.getConfig();
  const telemetryEnabled = cfg.telemetry.enabled && snapshot?.telemetryEnabled !== false;
  const focusEnabled = telemetryEnabled && cfg.telemetry.focusChronometer && snapshot?.focusEnabled !== false;
  if (!snapshot && telemetryEnabled) {
    const drained = ctx.receiver.drainSpool();
    if (drained || Date.now() - ctx.lastScanMs >= 15_000) syncTelemetryAndFocus(ctx);
  }
  const quota = snapshot || !telemetryEnabled ? null : await resolveQuotaSnapshot(ctx.quotaService, env);
  const now = new Date();
  const today = localDateKey(now);
  const focus = focusEnabled ? snapshot?.chronometer : null;
  // The live TUI only displays today's progress. Streak history is needed for status only.
  const journal = focusEnabled && !focus
    ? ctx.chronometer.getJournalStats(today, now, interactive ? ctx.db.listFocusDaily(today) : undefined)
    : undefined;
  const hooks = telemetryEnabled ? ctx.db.listHookEvents(snapshot ? 32 : 128)
    .filter((h) => h.tsMs <= +now && (cfg.telemetry.includeCli || inferHookSourceProduct({
      source: typeof h.raw?.source === 'string' ? (h.raw.source as HookSourceProduct) : undefined,
      transcriptPath: h.transcriptPath || (typeof h.raw?.transcriptPath === 'string' ? h.raw.transcriptPath : undefined),
      artifactDirectoryPath: typeof h.raw?.artifactDirectoryPath === 'string' ? h.raw.artifactDirectoryPath : undefined,
    }) !== 'cli'))
    .sort((a, b) => b.tsMs - a.tsMs || (b.id ?? 0) - (a.id ?? 0))
    .slice(0, snapshot ? 6 : 64) : [];
  const sessions: MonitorSession[] = !telemetryEnabled ? [] : snapshot
    ? snapshot.sessions.filter((s) => visibleSource(s.source, cfg.telemetry)).map((s) => ({
      ...s, ctxPercent: s.contextKnown === false ? null : s.ctxPercent,
    }))
    : ctx.aggregator.toConversationMetricsList().filter((s) => visibleSource(s.source, cfg.telemetry)).map((s) => ({
      ctxPercent: s.context.totalTokens ? s.context.usagePct : null, conversationId: s.conversationId,
      orbState: isSessionActive(s.orbMode) ? s.orbMode : 'idle', updatedAt: s.updatedAt,
    }));
  const terrariumTier = TERRARIUM_TIERS[(focus?.terrariumStage ?? 0) - 1] ?? journal?.terrariumTier ?? 'seed';
  const state: TuiState = {
    scene: cfg.scene, muted: isAudioSuppressed(cfg.sensory, snapshot?.sensory?.screenMirrored), daemonAlive: Boolean(snapshot),
    telemetryEnabled, focusEnabled,
    ...currentActivity(sessions, snapshot ? [] : hooks, +now),
    quota5hPct: telemetryEnabled ? percentage(snapshot ? snapshot.quota.fiveHourRemaining : quota?.primary5h?.remainingFraction) : null,
    quota7dPct: telemetryEnabled ? percentage(snapshot ? snapshot.quota.sevenDayRemaining : quota?.primary7d?.remainingFraction) : null,
    focusMinutes: focus?.todayMinutes ?? Math.round(journal?.activeMinutes ?? 0),
    dailyGoalMinutes: focus?.dailyGoalMinutes ?? cfg.telemetry.dailyGoalMinutes,
    terrariumStage: TERRARIUM_TIERS.indexOf(terrariumTier) + 1,
    recentEvents: hooks.slice(0, 6).map((h) => ({ event: h.eventName, tool: h.toolName || undefined, ts: h.tsMs })),
  };
  return {
    state, muted: cfg.sensory.muted, daemonPort: snapshot ? live?.port ?? null : null,
    streakDays: focus?.streakDays ?? journal?.streakDays ?? 0, terrariumTier,
  };
}
