import type { OasisPaths } from '@agy-oasis/protocol';
import type { SettingsStore } from '@agy-oasis/store';
import type { PowerServices } from '@agy-oasis/power-services';
import { scheduleRelaunch } from '@agy-oasis/host-bridge';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import { detectHostProcessInfo } from './host-bootstrap.js';
import { buildAuthenticatedProxyUrl, getCachedProxyPassword, loadVaultProxyPassword } from './rpc/proxy-helper.js';

export interface HostRelaunchDeps {
  paths: OasisPaths;
  settings: SettingsStore;
  power: PowerServices;
  diagnostics?: DiagnosticsRing;
}

export async function executeHostRelaunch(
  deps: HostRelaunchDeps,
  opts: { withProxy?: boolean } = {},
): Promise<{ result: ReturnType<typeof scheduleRelaunch>; proxyUrl?: string }> {
  const switched = await deps.power.getAccountRepository('local').executeDeferredSwitch().catch(() => null);
  if (switched?.switched && switched.active) {
    deps.settings.updateConfig({ accounts: { activeAccountId: switched.active.id } });
  }
  const cfg = deps.settings.getConfig();
  const useProxy = opts.withProxy !== false && cfg.proxy.mode !== 'direct' && cfg.proxy.mode !== 'system';
  const pw = useProxy ? (getCachedProxyPassword(deps.power) || await loadVaultProxyPassword(deps.power)) : '';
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
