import {
  getOasisPaths, type OasisPathEnv, type QuotaSnapshot, type RulesPack,
  type SensoryConfig, type ServerInfo,
} from '@agy-oasis/protocol';
import { OasisDb, PackManager, RulesEngine, SettingsStore } from '@agy-oasis/store';
import {
  FocusChronometer, hasExpiredResetWindow, OfficialQuotaService, TelemetryAggregator,
} from '@agy-oasis/telemetry';
import { HookReceiver, readLiveServerInfo, type buildStudioSnapshot } from '@agy-oasis/daemon';
import type { TuiState } from './tui.js';

type Env = OasisPathEnv & NodeJS.ProcessEnv;
type StudioSnapshot = ReturnType<typeof buildStudioSnapshot>;

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env?: Env;
  terminal?: NodeJS.WriteStream;
}

const TERRARIUM_STAGE = { seed: 1, sprout: 2, grove: 3, canopy: 4, sanctuary: 5 };

export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Settings commands should neither ingest hook events nor initialize telemetry.
export function openSettingsContext(env: Env) {
  const paths = getOasisPaths(env, 'cli');
  const db = new OasisDb({ dbPath: paths.dbPath });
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
    if (!readLiveServerInfo(env)) receiver.drainSpool();
    const aggregator = new TelemetryAggregator({ db, env });
    const quotaService = new OfficialQuotaService({ db, timeoutMs: 1500 });
    const chronometer = new FocusChronometer({ db, dailyGoalMinutes: settings.getConfig().telemetry.dailyGoalMinutes });
    return { db, settings, packs, receiver, aggregator, quotaService, chronometer, lastScanMs: 0 };
  } catch (error) {
    db.close();
    throw error;
  }
}

type CliContext = ReturnType<typeof openCliContext>;

export function syncTelemetryAndFocus(ctx: CliContext): void {
  try {
    ctx.aggregator.scanIncremental();
    ctx.chronometer.seedFromDatabase();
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

export function isSilent(sensory: SensoryConfig): boolean {
  return sensory.muted || sensory.acousticEngine === 'off';
}

export async function setMuted(settings: SettingsStore, io: Partial<CliIo>, muted?: boolean) {
  const current = settings.getConfig().sensory;
  const nextMuted = muted ?? !isSilent(current);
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
      signal: AbortSignal.timeout(1200),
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

export async function readMonitor(ctx: CliContext, env: Env) {
  const live = readLiveServerInfo(env);
  const snapshot = await fetchSnapshot(live);
  if (!snapshot) {
    const drained = ctx.receiver.drainSpool();
    if (drained || Date.now() - ctx.lastScanMs >= 15_000) syncTelemetryAndFocus(ctx);
  }
  const cfg = ctx.settings.getConfig();
  const journal = ctx.chronometer.getJournalStats(localDateKey());
  const hooks = ctx.db.listHookEvents(6);
  const quota = snapshot ? null : await resolveQuotaSnapshot(ctx.quotaService, env);
  const sessions = snapshot?.sessions ?? ctx.aggregator.toConversationMetricsList().map((s) => ({
    ctxPercent: s.context.usagePct, orbState: s.orbMode, conversationId: s.conversationId, updatedAt: s.updatedAt,
  }));
  const recent = Date.now() - 5 * 60_000;
  const activeSessions = sessions.filter((s) => s.orbState !== 'idle' && s.updatedAt >= recent);
  const active = new Set(activeSessions.map((s) => s.conversationId));
  if (!snapshot) {
    for (const hook of [...hooks].reverse()) {
      if (!hook.conversationId || hook.tsMs < recent) continue;
      if (hook.eventName === 'Stop') active.delete(hook.conversationId);
      else active.add(hook.conversationId);
    }
  }
  const state: TuiState = {
    scene: cfg.scene, muted: isSilent(cfg.sensory), daemonAlive: Boolean(snapshot),
    orbState: active.size ? (snapshot ? activeSessions[0].orbState : 'working') : 'idle',
    ctxPct: activeSessions[0]?.ctxPercent ?? sessions[0]?.ctxPercent ?? null,
    quota5hPct: percentage(snapshot ? snapshot.quota.fiveHourRemaining : quota?.primary5h?.remainingFraction),
    quota7dPct: percentage(snapshot ? snapshot.quota.sevenDayRemaining : quota?.primary7d?.remainingFraction),
    activeSessions: active.size,
    focusMinutes: snapshot?.chronometer.todayMinutes ?? Math.round(journal.activeMinutes),
    dailyGoalMinutes: snapshot?.chronometer.dailyGoalMinutes ?? cfg.telemetry.dailyGoalMinutes,
    terrariumStage: snapshot?.chronometer.terrariumStage ?? TERRARIUM_STAGE[journal.terrariumTier],
    recentEvents: hooks.map((h) => ({ event: h.eventName, tool: h.toolName || undefined, ts: h.tsMs })),
  };
  return {
    state, muted: cfg.sensory.muted, daemonPort: snapshot ? live?.port ?? null : null,
    streakDays: snapshot?.chronometer.streakDays ?? journal.streakDays, terrariumTier: journal.terrariumTier,
  };
}
