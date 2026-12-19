import { RpcRegistry } from '@agy-oasis/host-bridge';
import { registerAccountsProxySyncRpcs } from './accounts-proxy-sync-rpc.js';
import { registerAiExternalPreviewSessionRpcs } from './ai-external-preview-session-rpc.js';
import { registerTelemetrySettingsGitRuntimeRpcs } from './telemetry-settings-rpc.js';
import { registerThemeSensoryPacksRpcs } from './theme-sensory-packs-rpc.js';
import type { DaemonRpcDeps } from './types.js';

export type { DaemonRpcDeps, HostAppearanceReport, OfficePreviewHandle } from './types.js';

/**
 * Builds the declarative Zod-validated `RpcRegistry` registering ALL 91 canonical RPCs
 * defined in `@agy-oasis/protocol`'s `RpcSchemaMap`.
 */
export function createFullRpcRegistry(deps: DaemonRpcDeps): RpcRegistry {
  const registry = new RpcRegistry({
    onCall: deps.diagnostics ? (metric) => deps.diagnostics!.recordRpcMetric(metric) : undefined,
  });
  registerTelemetrySettingsGitRuntimeRpcs(registry, deps);
  registerThemeSensoryPacksRpcs(registry, deps);
  registerAccountsProxySyncRpcs(registry, deps);
  registerAiExternalPreviewSessionRpcs(registry, deps);
  return registry;
}
