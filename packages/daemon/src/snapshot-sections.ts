import { existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { OASIS_PROTOCOL_VERSION, type EntityPack, type OasisConfig, type OasisPaths, type QuotaSnapshot } from '@agy-oasis/protocol';
import { readFileNoFollow, type PackManager, type SettingsStore, type StoredExternalWorker, type StoredRequestEvent } from '@agy-oasis/store';
import { estimateCost, modelIdentity } from '@agy-oasis/telemetry';
import { doesEnvMatchProxySpec, formatProxyLaunchCommand } from '@agy-oasis/power-services';
import type { TargetManager } from '@agy-oasis/host-bridge';
import type { StudioSnapshot } from '@agy-oasis/studio-ui';
import type { HookReceiver } from './hook-receiver.js';
import type { UpdateServiceState } from './update-checker.js';

const PREVIEW_MIME: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const previewDataUriCache = new Map<string, { mtimeMs: number; dataUri: string }>();

function resolvePackPreviewDataUri(packs: PackManager, rootDir: string, relPath: string): string | null {
  try {
    const filePath = packs.resolveAssetInRoot(rootDir, relPath);
    if (!filePath) return null;
    const mime = PREVIEW_MIME[extname(filePath).toLowerCase()];
    if (!mime) return null;
    const st = statSync(filePath);
    if (!st.isFile() || st.size <= 0 || st.size > 65_536) return null;
    const cached = previewDataUriCache.get(filePath);
    if (cached && cached.mtimeMs === st.mtimeMs) return cached.dataUri;
    const bytes = readFileNoFollow(filePath, { maxBytes: 65_536 });
    const dataUri = `data:${mime};base64,${bytes.toString('base64')}`;
    if (previewDataUriCache.size >= 64) {
      const oldest = previewDataUriCache.keys().next().value;
      if (oldest) previewDataUriCache.delete(oldest);
    }
    previewDataUriCache.set(filePath, { mtimeMs: st.mtimeMs, dataUri });
    return dataUri;
  } catch {
    return null;
  }
}

export function buildDaemonHealth(
  deps: {
    paths: OasisPaths;
    hookReceiver: HookReceiver;
    getTargetManager: () => TargetManager | null;
    startedAtMs: number;
    baseDir: string;
    getUpdateState?: () => UpdateServiceState | null;
    settings?: SettingsStore;
  },
  cfgOverride?: OasisConfig,
): StudioSnapshot['health'] {
  const cdpHealth = deps.getTargetManager()?.getHealth();
  let dbSizeKb = 0;
  try { dbSizeKb = Math.round(statSync(deps.paths.dbPath).size / 1024); } catch {}
  const upd = deps.getUpdateState?.();
  const updatesCfg = (cfgOverride ?? deps.settings?.getConfig())?.updates;
  return {
    version: OASIS_PROTOCOL_VERSION,
    daemonPid: process.pid,
    uptimeSec: Math.round((Date.now() - deps.startedAtMs) / 1000),
    cdpConnected: Boolean(cdpHealth?.connectedHubs),
    cdpHubs: cdpHealth?.connectedHubs ?? 0,
    scopeMode: cdpHealth?.scopeMode ?? 'degraded-sidecar-only',
    nativeHookAvailable: existsSync(join(deps.baseDir, '../../bin', process.platform === 'win32' ? 'agy-oasis-hook.exe' : 'agy-oasis-hook')),
    dbSizeKb,
    spoolPending: deps.hookReceiver.getSpoolPendingCount(),
    autoRelaunchHost: Boolean(updatesCfg?.autoRelaunchHost),
    updateChannel: updatesCfg?.channel ?? upd?.channel ?? 'stable',
    ...(upd?.updateAvailable && upd.latestVersion ? { updateAvailable: upd.latestVersion } : {}),
    ...(upd ? {
      updateStatus: upd.updateStatus,
      canAutoUpdate: upd.canAutoUpdate,
      releaseUrl: upd.releaseUrl,
      ...(upd.releaseNotes ? { releaseNotes: upd.releaseNotes } : {}),
      ...((upd.updateError || upd.error) ? { updateError: upd.updateError || upd.error } : {}),
      ...(upd.checkedAt ? { updateCheckedAt: upd.checkedAt } : {}),
    } : {}),
  };
}

function mapAnomalyTag(tag: string): 'cache-drop' | 'model-switch' | 'compaction' | '429-retry' | null {
  if (tag === 'cache_drop') return 'cache-drop';
  if (tag === 'model_switch') return 'model-switch';
  if (tag === 'compaction') return 'compaction';
  if (tag === 'rate_limit' || tag === 'retry_loop') return '429-retry';
  return null;
}

export function buildSnapshotQuota(
  cfg: OasisConfig,
  telemetryEnabled: boolean,
  quotaSnap: QuotaSnapshot | null,
): StudioSnapshot['quota'] {
  const pickBurn = (b?: { burnPctPerHour?: number | null; etaMinutes?: number | null; willLastUntilReset?: boolean | null } | null) =>
    typeof b?.burnPctPerHour === 'number' && Number.isFinite(b.burnPctPerHour)
      ? { burnPctPerHour: b.burnPctPerHour, etaMinutes: b.etaMinutes ?? null, willLastUntilReset: b.willLastUntilReset !== false }
      : null;
  return {
    accountLabel:
      (telemetryEnabled && cfg.accounts.activeAccountId) ||
      (quotaSnap?.accountPlan && quotaSnap.accountPlan !== 'unknown' ? quotaSnap.accountPlan : null) ||
      (quotaSnap?.isInformational ? 'Team Plan' : quotaSnap?.groups[0]?.label ? `${quotaSnap.groups[0].label} Plan` : 'unknown'),
    planKind: !quotaSnap || quotaSnap.source === 'unavailable' ? 'unknown' : quotaSnap.isInformational ? 'team' : 'consumer',
    fiveHourRemaining: quotaSnap?.primary5h?.remainingFraction ?? null,
    sevenDayRemaining: quotaSnap?.primary7d?.remainingFraction ?? null,
    sevenDayPaceExpected: quotaSnap?.primary7d?.paceExpectedFraction ?? null,
    fiveHourBurn: pickBurn(quotaSnap?.primary5h),
    sevenDayBurn: pickBurn(quotaSnap?.primary7d),
    buckets:
      quotaSnap?.groups.flatMap((g) =>
        g.buckets.map((b) => ({
          id: b.id,
          group: g.label,
          window: b.window === 'weekly' ? '7d' : b.window,
          remainingFraction: b.remainingFraction,
          resetTime: b.resetTime ?? undefined,
          ...(typeof b.burnPctPerHour === 'number' ? { burnPctPerHour: b.burnPctPerHour, etaMinutes: b.etaMinutes ?? null, willLastUntilReset: b.willLastUntilReset ?? null } : {}),
        })),
      ) ?? [],
    updatedAt: quotaSnap?.source === 'unavailable' ? 0 : quotaSnap?.fetchedAt ?? 0,
  };
}

export function buildSnapshotRequests(
  rawReqs: readonly StoredRequestEvent[],
  anomalyMap: ReadonlyMap<string, readonly string[]>,
): StudioSnapshot['requests'] {
  return rawReqs.map((r) => {
    const cost = r.costUsd ?? estimateCost(r);
    const requestedModel = r.requestedModel || (typeof r.extra?.requestedModel === 'string' ? r.extra.requestedModel : '');
    const modelEnumName = r.modelEnumName || (typeof r.extra?.modelEnumName === 'string' ? r.extra.modelEnumName : '');
    return {
      id: r.id,
      conversationId: r.conversationId,
      ts: r.timestampMs,
      source: r.source === 'cli' ? 'cli' : r.source === 'app' ? 'app' : 'acp',
      model: r.model || 'unknown',
      modelId: modelIdentity(r.model).id || 'unknown',
      ...(r.responseModel ? { responseModel: r.responseModel } : {}),
      ...(r.responseModelFull ? { responseModelFull: r.responseModelFull } : {}),
      ...(requestedModel ? { requestedModel } : {}),
      ...(r.modelEnum != null ? { modelEnum: r.modelEnum } : {}),
      ...(modelEnumName ? { modelEnumName } : {}),
      ...(r.serviceTier ? { serviceTier: r.serviceTier } : {}),
      ...(r.role ? { role: r.role } : {}),
      ...(r.projectName ? { projectName: r.projectName } : {}),
      inputTokens: r.inputTokens,
      cacheReadTokens: r.cacheReadTokens,
      outputTokens: r.outputTokens,
      ...(r.thinkingTokens > 0 ? { thinkingTokens: r.thinkingTokens } : {}),
      ...(r.responseTokens > 0 ? { responseTokens: r.responseTokens } : {}),
      tps: r.tps ?? 0,
      ...(r.wholeTps && r.wholeTps > 0 ? { wholeTps: r.wholeTps } : {}),
      ttftMs: r.ttftMs ?? 0,
      ...(r.streamingMs && r.streamingMs > 0 ? { streamingMs: r.streamingMs } : {}),
      ...(r.durationMs && r.durationMs > 0 ? { durationMs: r.durationMs } : {}),
      costUsd: cost ?? 0,
      costKnown: cost !== null,
      ...(r.retries && r.retries > 0 ? { retries: r.retries } : {}),
      anomalies: [...new Set((anomalyMap.get(r.id) ?? [])
        .map(mapAnomalyTag)
        .filter((t): t is 'cache-drop' | 'model-switch' | 'compaction' | '429-retry' => t !== null))],
    };
  });
}

export function buildSnapshotPacks(packs: PackManager): StudioSnapshot['packs'] {
  return packs.listLoadedEntries().map(({ summary: p, pack, rootDir }) => {
    let previewAssetUrl: string | undefined;
    let description: string | undefined;
    if (p.kind === 'entity' && pack) {
      const ep = pack as EntityPack;
      description = ep.meta.description;
      const sprite = ep.states?.idle?.sprite ?? Object.values(ep.states ?? {})[0]?.sprite;
      if (sprite) {
        previewAssetUrl =
          resolvePackPreviewDataUri(packs, rootDir, sprite) ??
          `/api/packs/assets/${encodeURIComponent(p.id)}/${sprite}`;
      }
    }
    return {
      id: p.id,
      kind: p.kind,
      name: p.name,
      version: p.version,
      enabled: packs.isPackEnabled(p.id),
      ...(description ? { description } : {}),
      ...(previewAssetUrl ? { previewAssetUrl } : {}),
    };
  });
}

export function buildSnapshotProxy(
  cfg: OasisConfig,
  env: NodeJS.ProcessEnv,
  getHasProxyPassword?: () => boolean,
  getProxyPendingRelaunch?: (cfg?: OasisConfig) => boolean,
): StudioSnapshot['proxy'] {
  const proxyConfigured = cfg.proxy.mode !== 'direct' && cfg.proxy.mode !== 'system' && Boolean(cfg.proxy.host && cfg.proxy.port);
  const hostEnvApplied = proxyConfigured && doesEnvMatchProxySpec(env, cfg.proxy);
  const url = proxyConfigured ? `${cfg.proxy.mode}://${cfg.proxy.host}:${cfg.proxy.port}` : '';
  return {
    enabled: proxyConfigured,
    mode: cfg.proxy.mode,
    host: cfg.proxy.host,
    port: cfg.proxy.port,
    username: cfg.proxy.username || undefined,
    hasPassword: Boolean(getHasProxyPassword?.()),
    url,
    bypassList: cfg.proxy.bypassList,
    disableHttp2: cfg.proxy.disableHttp2,
    chromiumArgsEnabled: cfg.proxy.chromiumArgsEnabled,
    daemonProxyActive: proxyConfigured,
    hostEnvApplied,
    relaunchCommand: proxyConfigured
      ? formatProxyLaunchCommand({ proxyUrl: url, proxyBypassList: cfg.proxy.bypassList, disableHttp2: cfg.proxy.disableHttp2 })
      : undefined,
    runtimeStatus: !proxyConfigured ? 'direct' : getProxyPendingRelaunch?.(cfg) || !hostEnvApplied ? 'pending-relaunch' : 'active',
  };
}

export function buildSnapshotWorkers(allWorkers: readonly StoredExternalWorker[]): StudioSnapshot['externalWorkers'] {
  return allWorkers.slice(0, 12).map((w) => {
    const meta = w.meta && typeof w.meta === 'object' ? (w.meta as { summary?: unknown; error?: unknown }) : undefined;
    const summary = typeof w.result === 'string'
      ? w.result
      : w.result && typeof w.result === 'object' && 'summary' in w.result && (w.result as { summary?: unknown }).summary
        ? String((w.result as { summary?: unknown }).summary)
        : typeof meta?.summary === 'string' && meta.summary
          ? meta.summary
          : undefined;
    const error = w.result && typeof w.result === 'object' && 'error' in w.result && (w.result as { error?: unknown }).error
      ? String((w.result as { error?: unknown }).error)
      : typeof meta?.error === 'string' && meta.error
        ? meta.error
        : undefined;
    return {
      id: w.workerId,
      target: w.label || w.backend,
      kind: w.backend === 'codex' || w.backend === 'claude' || w.backend === 'companion' ? w.backend : 'api',
      available: true,
      activeCount: w.status === 'running' ? 1 : 0,
      status: w.status,
      summary,
      error,
    };
  });
}
