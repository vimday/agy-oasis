import { execFileSync } from 'node:child_process';
import {
  ColdStartCircuitBreaker,
  isRemoteSshEnvironment,
  scheduleRelaunch,
  type TargetManager,
} from '@agy-oasis/host-bridge';
import type { OasisPaths } from '@agy-oasis/protocol';
import { doesEnvMatchProxySpec, type PowerServices } from '@agy-oasis/power-services';
import type { SettingsStore } from '@agy-oasis/store';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import { buildAuthenticatedProxyUrl, getCachedProxyPassword, isProxyConfigured, loadVaultProxyPassword } from './rpc/proxy-helper.js';

const COLD_START_MAX_HOST_AGE_SEC = 45;
const BOOTSTRAP_GRACE_MS = 3200;

// A freshly started editor can already contain restored or unsaved work.
export function hostAutoRelaunchEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.AGY_OASIS_AUTO_RELAUNCH === '1' && env.AGY_OASIS_NO_AUTO_RELAUNCH !== '1';
}

export function parsePosixEtimeSec(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  let days = 0;
  let rest = s;
  const dash = rest.indexOf('-');
  if (dash !== -1) {
    days = Number.parseInt(rest.slice(0, dash), 10);
    if (!Number.isFinite(days) || days < 0) return null;
    rest = rest.slice(dash + 1);
  }
  const parts = rest.split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return days * 86400 + parts[0]! * 60 + parts[1]!;
  if (parts.length === 3) return days * 86400 + parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  return null;
}

export function detectMacosHostProcessInfo(): { appPath?: string; ageSec: number | null } {
  if (process.platform !== 'darwin') return { ageSec: null };
  try {
    const out = execFileSync('/bin/ps', ['-ax', '-o', 'etime=,comm='], { encoding: 'utf8', timeout: 1500 });
    for (const line of out.split(/\r?\n/)) {
      const m = line.trim().match(/^(\S+)\s+(.+\/Contents\/MacOS\/Antigravity)$/);
      if (!m) continue;
      const ageSec = parsePosixEtimeSec(m[1]!);
      const appPath = m[2]!.replace(/\/Contents\/MacOS\/Antigravity$/, '');
      return { appPath, ageSec };
    }
  } catch {}
  return { ageSec: null };
}

export function markHostBootstrapReady(opts: {
  paths: OasisPaths;
  settings: SettingsStore;
  env: NodeJS.ProcessEnv;
  cdpReady: boolean;
}): void {
  if (!opts.cdpReady) return;
  const proxy = opts.settings.getConfig().proxy;
  const proxyReady = !isProxyConfigured(proxy) || doesEnvMatchProxySpec(opts.env, proxy);
  if (!proxyReady) return;
  try {
    new ColdStartCircuitBreaker(opts.paths.pluginDataDir).recordReady();
  } catch {}
}

/**
 * Explicitly requested cold-start bootstrap. The desktop entry point checks
 * opt-in before scheduling this work. A veto or an older host skips relaunch.
 */
export function scheduleHostColdStartBootstrap(opts: {
  paths: OasisPaths;
  settings: SettingsStore;
  power: PowerServices;
  env: NodeJS.ProcessEnv;
  getTargetManager: () => TargetManager | null;
  diagnostics: DiagnosticsRing;
  isClosing: () => boolean;
  delayMs?: number;
  detectHostFn?: () => { appPath?: string; ageSec: number | null };
  relaunchFn?: typeof scheduleRelaunch;
}): ReturnType<typeof setTimeout> | null {
  if (opts.env.AGY_OASIS_NO_AUTO_RELAUNCH === '1' || isRemoteSshEnvironment(opts.env)) return null;
  if (process.platform !== 'darwin' && process.platform !== 'linux' && process.platform !== 'win32') return null;

  const timer = setTimeout(() => {
    void (async () => {
      if (opts.isClosing()) return;
      const cfg = opts.settings.getConfig();
      const cdpReady = Boolean(opts.getTargetManager()?.getHealth().debugPortReached);
      const proxyConfigured = isProxyConfigured(cfg.proxy);
      const proxyReady = !proxyConfigured || doesEnvMatchProxySpec(opts.env, cfg.proxy);

      if (cdpReady && proxyReady) {
        markHostBootstrapReady({ paths: opts.paths, settings: opts.settings, env: opts.env, cdpReady: true });
        return;
      }

      const hostInfo = (opts.detectHostFn ?? detectMacosHostProcessInfo)();
      if (hostInfo.ageSec === null || hostInfo.ageSec > COLD_START_MAX_HOST_AGE_SEC) {
        opts.diagnostics.record(
          'info',
          'daemon',
          'HOST_RELAUNCH_NEEDED',
          `Host active (${hostInfo.ageSec ?? '?'}s); manual relaunch available for ${!cdpReady ? 'CDP' : 'proxy'}`,
        );
        return;
      }

      const pw = proxyConfigured ? (getCachedProxyPassword(opts.power) || await loadVaultProxyPassword(opts.power)) : '';
      if (opts.isClosing()) return;
      const proxyUrl = proxyConfigured ? (buildAuthenticatedProxyUrl(cfg.proxy, pw) || undefined) : undefined;
      const res = (opts.relaunchFn ?? scheduleRelaunch)({
        dataDir: opts.paths.pluginDataDir,
        appPath: hostInfo.appPath,
        proxyUrl,
        proxyBypassList: cfg.proxy.bypassList,
        disableHttp2: cfg.proxy.disableHttp2,
        restartExisting: true,
        clearProxyEnv: !proxyUrl,
      });
      opts.diagnostics.record(
        res.scheduled ? 'info' : 'warn',
        'daemon',
        'HOST_AUTO_BOOTSTRAP',
        res.scheduled
          ? `Promoted cold-start host (${hostInfo.ageSec}s) with CDP${proxyUrl ? ' + proxy' : ''}`
          : `Auto-bootstrap skipped: ${res.reason}`,
      );
    })().catch(() => {
      if (!opts.isClosing()) opts.diagnostics.record('warn', 'daemon', 'HOST_BOOTSTRAP_FAILED', 'Automatic relaunch unavailable');
    });
  }, opts.delayMs ?? BOOTSTRAP_GRACE_MS);
  timer.unref?.();
  return timer;
}
