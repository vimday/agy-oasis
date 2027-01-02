import { resolve } from 'node:path';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import { OASIS_PROTOCOL_VERSION, type TelemetryConfig } from '@agy-oasis/protocol';
import type { OasisDb, SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import { dateRange } from '@agy-oasis/telemetry';
import type {
  ExchangeRateCache, FocusChronometer, OfficialQuotaService, SafetyMonitor, TelemetryAggregator,
} from '@agy-oasis/telemetry';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import type { MarketBridge } from './market-bridge.js';
import type { OasisUpdateService } from './update-checker.js';
import { readInstalledPluginVersion } from './update-installer.js';
import { readPluginManifestVersion } from './update-rollback.js';

export interface BackgroundLoopDeps {
  settings: SettingsStore;
  power?: PowerServices;
  aggregator: TelemetryAggregator;
  focusChronometer: FocusChronometer;
  quotaService: OfficialQuotaService;
  fxCache?: ExchangeRateCache;
  marketBridge?: MarketBridge;
  safetyMonitor: SafetyMonitor;
  audioBridge: NativeAudioCompanionBridge;
  diagnostics?: DiagnosticsRing;
  checkStillOwner?: () => boolean;
  onPetTick?: () => void;
  onTick: () => void;
  onStageOnly: () => void;
  onMirrorChange?: (mirrored: boolean) => void;
  onUsageSync?: () => boolean | void;
  hasExpiredUsage?: (range: { startMs: number; endMs: number; includeCli: boolean; includeAcp: boolean }) => boolean;
  isClosing?: () => boolean;
}

function usageScope(cfg?: TelemetryConfig): string {
  return cfg?.enabled ? [cfg.includeCli, cfg.includeAcp, cfg.focusChronometer].join(':') : '';
}

function readPendingSwitchAccountId(repo: object): string | null {
  if ('getPendingSwitchAccountId' in repo) {
    const fn = (repo as { getPendingSwitchAccountId?: () => string | null }).getPendingSwitchAccountId;
    if (typeof fn === 'function') return fn.call(repo) ?? null;
  }
  if ('getDeferredSwitch' in repo) {
    const fn = (repo as { getDeferredSwitch?: () => { pending?: boolean; targetAccountId?: string } | null }).getDeferredSwitch;
    if (typeof fn === 'function') {
      const ds = fn.call(repo);
      if (ds?.pending && ds.targetAccountId) return ds.targetAccountId;
    }
  }
  return null;
}

export function startDaemonBackgroundLoops(deps: BackgroundLoopDeps): ReturnType<typeof setInterval> {
  let lastMirrored = deps.audioBridge.isScreenMirrored();
  let lastAutoSwitchAtMs: number | undefined;
  let lastUsageSyncAtMs = 0;
  let lastMidnight = new Date().setHours(0, 0, 0, 0);
  let lastWeeklyStart = dateRange('7d').start;
  let lastScope = usageScope(deps.settings.getConfig().telemetry);
  let scanFailed = false;
  let lastCircadianTickAtMs = Date.now();
  let quotaInFlight = false;
  let marketInFlight = false;
  let mirrorInFlight = false;

  if (deps.audioBridge.isAvailable()) {
    void deps.audioBridge
      .probe()
      .then((p) => {
        if (deps.isClosing?.() || !p.ok) return;
        // The voice picker opts into native audio. Probing only updates availability.
        const mirrored = deps.audioBridge.isScreenMirrored();
        if (mirrored !== lastMirrored) {
          lastMirrored = mirrored;
          deps.onMirrorChange?.(mirrored);
        }
        const cur = deps.settings.getConfig();
        const audioNeedsMirror = Boolean(cur?.sensory?.autoMuteOnMirror && !cur.sensory.muted && cur.sensory.acousticEngine !== 'off' && cur.sensory.volume > 0);
        if (!deps.audioBridge.isEnabled?.() && !cur?.desktopPet?.enabled && !audioNeedsMirror) {
          deps.audioBridge.close?.();
        }
        deps.onTick();
      })
      .catch((err) => {
        deps.diagnostics?.record('warn', 'audio', 'AUDIO_PROBE_ERROR', err instanceof Error ? err.message : String(err));
      });
  }

  const timer = setInterval(() => {
    if (deps.isClosing?.() || deps.checkStillOwner?.() === false) return;
    const { telemetry, accounts, sync: syncCfg, sensory, desktopPet, theme } = deps.settings.getConfig();
    const now = new Date();
    const weeklyStart = dateRange('7d', +now).start;
    const midnight = now.setHours(0, 0, 0, 0);
    const scope = usageScope(telemetry);
    let usageChanged = scope !== lastScope || (telemetry.enabled && (midnight !== lastMidnight || weeklyStart < lastWeeklyStart));
    let expired = false;
    if (telemetry.enabled) {
      try {
        const stats = deps.aggregator.scanIncremental({ sources: telemetry });
        usageChanged ||= scanFailed || !stats || stats.databasesReparsed > 0 || stats.eventsPersisted > 0 || stats.summariesChanged === true;
        // Unlike today and 30d, the weekly window rolls continuously. Check only
        // the elapsed slice, excluding the new lower bound (still in the window).
        if (!usageChanged && weeklyStart > lastWeeklyStart && deps.hasExpiredUsage) {
          expired = deps.hasExpiredUsage({ startMs: lastWeeklyStart, endMs: weeklyStart - 1,
            includeCli: telemetry.includeCli, includeAcp: telemetry.includeAcp });
        }
        scanFailed = false;
      } catch (err) {
        scanFailed = true;
        deps.diagnostics?.record('warn', 'daemon', 'TELEMETRY_SCAN_ERROR', err instanceof Error ? err.message : String(err));
      }
    }
    lastMidnight = midnight;
    lastWeeklyStart = weeklyStart;
    lastScope = scope;
    if (theme?.enabled && theme.params?.circadianWarmth && Date.now() - lastCircadianTickAtMs >= 900_000) {
      lastCircadianTickAtMs = Date.now();
      deps.onStageOnly();
    }

    const refreshQuota = telemetry.enabled || accounts.autoSwitchEnabled;
    const previousQuotaTime = refreshQuota ? deps.quotaService.getLatest()?.fetchedAt : undefined;
    if (refreshQuota && !quotaInFlight) {
      quotaInFlight = true;
      void deps.quotaService
        .refreshIfNeeded()
        .then((snap) => {
          if (deps.isClosing?.()) return;
          if (snap?.fetchedAt !== previousQuotaTime) deps.onTick();
          const acctCfg = deps.settings.getConfig().accounts;
          const frac = snap?.primary5h?.remainingFraction;
          if (
            deps.power &&
            acctCfg.autoSwitchEnabled &&
            typeof frac === 'number' &&
            frac * 100 <= acctCfg.autoSwitchThresholdPct
          ) {
            const repo = deps.power.getAccountRepository('local');
            if (readPendingSwitchAccountId(repo)) return;
            const cand = repo.chooseAutoSwitchCandidate('', {
              cooldownMs: acctCfg.cooldownSec * 1000,
              lastSwitchAtMs: lastAutoSwitchAtMs,
            });
            if (cand) {
              lastAutoSwitchAtMs = Date.now();
              repo.requestDeferredSwitch(cand.id, 'auto-quota');
              deps.diagnostics?.record(
                'info',
                'daemon',
                'ACCOUNT_AUTO_SWITCH_QUEUED',
                `Queued auto-switch to ${cand.alias || cand.email || cand.id} at ${Math.round(frac * 100)}% 5h quota`,
              );
              deps.onTick();
            }
          }
        })
        .catch((err) => {
          deps.diagnostics?.record('warn', 'daemon', 'QUOTA_REFRESH_ERROR', err instanceof Error ? err.message : String(err));
        })
        .finally(() => { quotaInFlight = false; });
    }

    if (telemetry.enabled && telemetry.trackSafetyLogs) {
      void deps.safetyMonitor.readStats({ includeCli: telemetry.includeCli }).catch(() => {});
    }
    if (telemetry.enabled && deps.fxCache?.isStale()) {
      const cache = deps.fxCache;
      void cache.refresh().then(() => {
        if (!deps.isClosing?.() && !cache.isStale()) deps.onTick();
      }).catch(() => {});
    }
    const needMarket = (telemetry.enabled && telemetry.marketTickerEnabled) || Boolean(desktopPet?.showMarketTicker);
    if (needMarket && deps.marketBridge && !marketInFlight) {
      marketInFlight = true;
      const prevMarketAt = deps.marketBridge.getLatest(telemetry, desktopPet).updatedAt;
      void deps.marketBridge
        .refreshIfNeeded(false, telemetry, desktopPet)
        .then((m) => { if (!deps.isClosing?.() && m.updatedAt !== prevMarketAt) deps.onTick(); })
        .catch((err) => {
          deps.diagnostics?.record('warn', 'daemon', 'MARKET_REFRESH_ERROR', err instanceof Error ? err.message : String(err));
        })
        .finally(() => { marketInFlight = false; });
    }
    if (telemetry.enabled && deps.onUsageSync && syncCfg.usageSyncEnabled && syncCfg.usageSyncTarget && Date.now() - lastUsageSyncAtMs >= 300_000) {
      try {
        if (deps.onUsageSync()) usageChanged = true;
        lastUsageSyncAtMs = Date.now();
      } catch (err) {
        deps.diagnostics?.record('warn', 'daemon', 'USAGE_SYNC_ERROR', err instanceof Error ? err.message : String(err));
      }
    }
    const audioNeedsMirror = Boolean(sensory?.autoMuteOnMirror && !sensory.muted && sensory.acousticEngine !== 'off' && sensory.volume > 0);
    const petNeedsMirror = Boolean(desktopPet?.enabled && desktopPet?.autoHideOnMirror);
    if (deps.audioBridge.isAvailable() && (audioNeedsMirror || petNeedsMirror) && !mirrorInFlight) {
      mirrorInFlight = true;
      void deps.audioBridge
        .queryScreenMirrorStatus()
        .then(() => {
          const mirrored = deps.audioBridge.isScreenMirrored();
          if (mirrored !== lastMirrored && !deps.isClosing?.()) {
            lastMirrored = mirrored;
            deps.onMirrorChange?.(mirrored);
            deps.onTick();
          }
        })
        .catch((err) => {
          deps.diagnostics?.record('warn', 'audio', 'MIRROR_CHECK_ERROR', err instanceof Error ? err.message : String(err));
        })
        .finally(() => { mirrorInFlight = false; });
    }
    if (usageChanged && telemetry.enabled && telemetry.focusChronometer) {
      try { deps.focusChronometer.seedFromDatabase(telemetry); }
      catch (err) { deps.diagnostics?.record('warn', 'daemon', 'FOCUS_SEED_ERROR', err instanceof Error ? err.message : String(err)); }
    }
    // Keep timed pet behavior independent of data arrival and Studio subscribers.
    if (desktopPet?.enabled) {
      try { deps.onPetTick?.(); }
      catch (err) { deps.diagnostics?.record('warn', 'daemon', 'PET_TICK_ERROR', err instanceof Error ? err.message : String(err)); }
    }
    if (usageChanged || expired) deps.onTick();
  }, 15_000);
  timer.unref?.();
  return timer;
}

export function scheduleInitialTelemetryScan(deps: {
  settings: SettingsStore; aggregator: TelemetryAggregator; focusChronometer: FocusChronometer;
  quotaService: OfficialQuotaService; fxCache: ExchangeRateCache; marketBridge: MarketBridge;
  diagnostics: DiagnosticsRing; isClosing: () => boolean; onDiff: () => void; onStage: () => void;
}): ReturnType<typeof setTimeout> {
  const timer = setTimeout(() => {
    const cfg = deps.settings.getConfig();
    const { telemetry, desktopPet } = cfg;
    if (deps.isClosing()) return;
    if (telemetry.enabled) {
      try {
        deps.aggregator.scanIncremental({ sources: telemetry });
        if (telemetry.focusChronometer) deps.focusChronometer.seedFromDatabase(telemetry);
      } catch (err) {
        deps.diagnostics.record('warn', 'daemon', 'TELEMETRY_SCAN_ERROR', err instanceof Error ? err.message : String(err));
      }
      void deps.quotaService.refreshIfNeeded().then(() => { if (!deps.isClosing()) { deps.onDiff(); deps.onStage(); } }).catch(() => {});
      if (deps.fxCache.isStale()) void deps.fxCache.refresh().then(() => { if (!deps.isClosing()) deps.onDiff(); }).catch(() => {});
    }
    if ((telemetry.enabled && telemetry.marketTickerEnabled) || desktopPet.showMarketTicker) {
      void deps.marketBridge.refreshIfNeeded(false, telemetry, desktopPet).then(() => { if (!deps.isClosing()) { deps.onDiff(); deps.onStage(); } }).catch(() => {});
    }
    deps.onDiff();
    deps.onStage();
  }, 250);
  timer.unref?.();
  return timer;
}

const ACTIVE_UPDATE_PHASES = new Set(['downloading', 'verifying', 'installing', 'restarting']);

export function startDaemonMaintenanceLoop(deps: {
  db: OasisDb; env: NodeJS.ProcessEnv; baseDir?: string; settings: SettingsStore; updateService: OasisUpdateService;
  diagnostics: DiagnosticsRing; isClosing: () => boolean; onRestartForUpgrade: () => void;
}): ReturnType<typeof setInterval> {
  const prune = () => {
    try { deps.db.pruneRetention(); deps.db.incrementalVacuum(256); deps.db.checkpoint('TRUNCATE'); } catch (err) {
      deps.diagnostics.record('warn', 'daemon', 'DB_MAINTENANCE_ERROR', err instanceof Error ? err.message : String(err));
    }
  };
  const bootPrune = setTimeout(() => { if (!deps.isClosing()) prune(); }, 15_000);
  bootPrune.unref?.();
  const timer = setInterval(() => {
    if (deps.isClosing()) return;
    prune();
    const diskVer = (deps.baseDir ? readPluginManifestVersion(resolve(deps.baseDir, '../..')) : null) ?? readInstalledPluginVersion(deps.env);
    const updateStatus = deps.updateService.getState().updateStatus ?? 'idle';
    if (diskVer && diskVer !== OASIS_PROTOCOL_VERSION && !ACTIVE_UPDATE_PHASES.has(updateStatus)) {
      deps.diagnostics.record('info', 'daemon', 'VERSION_CHANGED_ON_DISK', `Installed version changed to v${diskVer}; restarting sidecar`);
      deps.onRestartForUpgrade();
      return;
    }
    const cfg = deps.settings.getConfig();
    if (cfg.updates.autoCheck) {
      const lang = resolveEffectiveLocale(cfg.locale.locale, deps.env.LC_ALL || deps.env.LANG || 'en');
      void deps.updateService.check({ force: false, channel: cfg.updates.channel, language: lang }).catch(() => {});
    }
  }, 10 * 60_000);
  timer.unref?.();
  return timer;
}
