import type { OasisPaths } from '@agy-oasis/protocol';
import type { OasisDb, SettingsStore } from '@agy-oasis/store';
import { createPowerServices, type PowerServices } from '@agy-oasis/power-services';
import { scheduleRelaunch } from '@agy-oasis/host-bridge';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import { detectHostProcessInfo } from './host-bootstrap.js';
import {
  buildAuthenticatedProxyUrl,
  createProxyUpdateFetch,
  getCachedProxyPassword,
  loadVaultProxyPassword,
  syncPowerProxyWithPassword,
} from './rpc/proxy-helper.js';
import type { UpdateFetchFn } from './update-checker.js';

export interface HostRelaunchDeps {
  paths: OasisPaths;
  settings: SettingsStore;
  power: PowerServices;
  diagnostics?: DiagnosticsRing;
}

export async function executeHostRelaunch(
  deps: HostRelaunchDeps,
  opts: { withProxy?: boolean; dryRun?: boolean; env?: NodeJS.ProcessEnv } = {},
): Promise<{ result: ReturnType<typeof scheduleRelaunch>; proxyUrl?: string }> {
  if (!opts.dryRun) {
    const switched = await deps.power.getAccountRepository('local').executeDeferredSwitch().catch(() => null);
    if (switched?.switched && switched.active) {
      deps.settings.updateConfig({ accounts: { activeAccountId: switched.active.id } });
    }
  }
  const cfg = deps.settings.getConfig();
  const useProxy = opts.withProxy !== false && cfg.proxy.mode !== 'direct' && cfg.proxy.mode !== 'system';
  const pw = useProxy && !opts.dryRun ? (getCachedProxyPassword(deps.power) || await loadVaultProxyPassword(deps.power)) : '';
  const proxyUrl = useProxy ? (buildAuthenticatedProxyUrl(cfg.proxy, pw) || undefined) : undefined;
  const result = scheduleRelaunch({
    dataDir: deps.paths.pluginDataDir,
    appPath: detectHostProcessInfo().appPath,
    proxyUrl,
    proxyBypassList: cfg.proxy.bypassList,
    disableHttp2: cfg.proxy.disableHttp2,
    restartExisting: true,
    clearProxyEnv: !proxyUrl,
    bypassBreaker: true,
    dryRun: opts.dryRun,
    env: opts.env,
  });
  deps.diagnostics?.record(
    result.scheduled ? 'info' : 'warn',
    'daemon',
    'HOST_RELAUNCH',
    result.scheduled
      ? `Scheduled host relaunch (${result.reason})${proxyUrl ? ' with proxy' : ''}`
      : `Relaunch blocked: ${result.reason}`,
  );
  return { result, proxyUrl };
}

export async function executeOfflineHostRelaunch(opts: {
  db: OasisDb;
  paths: OasisPaths;
  settings: SettingsStore;
  dryRun?: boolean;
  env?: NodeJS.ProcessEnv;
}): Promise<{ result: ReturnType<typeof scheduleRelaunch>; proxyUrl?: string }> {
  const power = createPowerServices({ db: opts.db, paths: opts.paths, env: opts.env, discoverCompanionMods: false });
  try {
    return await executeHostRelaunch({ paths: opts.paths, settings: opts.settings, power }, { dryRun: opts.dryRun, env: opts.env });
  } finally {
    await power.dispose().catch(() => {});
  }
}

export async function createOfflineProxyUpdateFetch(opts: {
  db: OasisDb;
  paths: OasisPaths;
  settings: SettingsStore;
  env?: NodeJS.ProcessEnv;
}): Promise<{ fetchFn: UpdateFetchFn; close: () => Promise<void> }> {
  const power = createPowerServices({ db: opts.db, paths: opts.paths, env: opts.env, discoverCompanionMods: false });
  const pw = await loadVaultProxyPassword(power).catch(() => '');
  syncPowerProxyWithPassword(power, opts.settings, pw);
  return {
    fetchFn: createProxyUpdateFetch(power),
    close: () => power.dispose().catch(() => {}),
  };
}
