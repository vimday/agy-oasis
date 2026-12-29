import { estimateCost } from '@agy-oasis/telemetry';
import { CurrencyCodeSchema, LocalePreferenceSchema, ThemePresetIdSchema } from '@agy-oasis/protocol';
import { getThemePreset, PRESET_SEEDS } from '@agy-oasis/theme-engine';
import { toProtocolAccountSummary } from '@agy-oasis/power-services';
import type { RpcRegistry } from '@agy-oasis/host-bridge';
import { refreshExportedTheme } from '../cli-theme.js';
import { getCachedProxyPassword, runProxyProbe, saveVaultProxyPassword, syncPowerProxyWithPassword } from './proxy-helper.js';
import { registerTypedRpc, type DaemonRpcDeps } from './types.js';

const VALID_PROXY_MODES = new Set(['direct', 'system', 'http', 'https', 'socks5', 'socks5h']);

export function runUsageFolderSync(
  deps: Pick<DaemonRpcDeps, 'db' | 'paths' | 'power' | 'settings'>,
  opts?: { source?: string; target?: string; importOnly?: boolean; exportOnly?: boolean },
): { exportedCount: number; peers: number; records: number } {
  const { telemetry, sync } = deps.settings.getConfig();
  const dest = opts?.target || sync.usageSyncTarget;
  const src = opts?.source || sync.usageSyncTarget;
  const identity = deps.power.remoteSync.ensureDeviceIdentity(deps.paths.oasisHome);
  let exportedCount = 0;
  if (!opts?.importOnly && telemetry.enabled && dest) {
    const events = deps.db
      .queryRequestEvents({ limit: 500, order: 'desc', endMs: Date.now(), includeCli: telemetry.includeCli, includeAcp: telemetry.includeAcp })
      .filter((e) => !e.id.startsWith('sync:') && !e.conversationId.startsWith('sync:'));
    exportedCount = deps.power.remoteSync.exportUsageToSharedFolder({
      syncDir: dest,
      identity,
      records: events.map((e) => {
        const cost = e.costUsd ?? estimateCost(e);
        return {
          id: e.id, timestampMs: e.timestampMs,
          source: e.source === 'cli' ? 'cli' : e.source === 'app' ? 'app' : 'acp',
          model: e.model, inputTokens: e.inputTokens, outputTokens: e.outputTokens,
          cacheReadTokens: e.cacheReadTokens, costUsd: cost ?? 0, costKnown: cost !== null,
        };
      }),
    }).exportedCount;
  }
  let peers = 0, records = 0;
  if (!opts?.exportOnly && src) {
    const imported = deps.power.remoteSync.importUsageFromSharedFolder({ syncDir: src, excludeDeviceId: identity.deviceId });
    const freshRecords = imported.records.filter((r) => !r.id.startsWith('sync:'));
    if (freshRecords.length > 0) {
      deps.db.upsertRequestEvents(freshRecords.map((r) => ({
        id: `sync:${r.id}`, conversationId: `sync:${r.source}`, source: r.source, model: r.model,
        timestampMs: r.timestampMs, inputTokens: r.inputTokens, cacheReadTokens: r.cacheReadTokens,
        outputTokens: r.outputTokens, thinkingTokens: 0, responseTokens: r.outputTokens,
        costUsd: r.costKnown ? r.costUsd : null, status: 'ok',
      })));
    }
    peers = imported.peers.length;
    records = imported.peers.reduce((sum, p) => sum + p.recordCount, 0);
    deps.db.setSetting('sync.lastUsageImport', {
      tsMs: Date.now(), syncDir: src, peerCount: peers, recordCount: records,
      peers: imported.peers.map((p) => ({ deviceId: p.deviceId, label: p.deviceName, records: p.recordCount })),
    });
  }
  return { exportedCount, peers, records };
}

export function syncPowerProxy(deps: Pick<DaemonRpcDeps, 'power' | 'settings'>): void {
  syncPowerProxyWithPassword(deps.power, deps.settings, getCachedProxyPassword(deps.power));
}

function makeWebdavAdapter(deps: DaemonRpcDeps) {
  return {
    async readCurrent() {
      const cfg = deps.settings.getConfig();
      return { settings: { scene: cfg.scene, locale: cfg.locale.locale, currency: cfg.telemetry.currency, preset: cfg.theme.preset } };
    },
    async applySnapshot(content: { settings?: Record<string, string | number | boolean> }) {
      const s = content.settings;
      if (s?.scene === 'zen' || s?.scene === 'studio' || s?.scene === 'stage') {
        deps.settings.applyScenePreset(s.scene);
      }
      const loc = typeof s?.locale === 'string' ? LocalePreferenceSchema.safeParse(s.locale) : null;
      const cur = typeof s?.currency === 'string' ? CurrencyCodeSchema.safeParse(s.currency) : null;
      const pre = typeof s?.preset === 'string' ? ThemePresetIdSchema.safeParse(s.preset) : null;
      if (loc?.success || cur?.success || pre?.success) {
        const curPreset = deps.settings.getConfig().theme.preset;
        const themePatch = pre?.success && pre.data !== curPreset && pre.data in PRESET_SEEDS
          ? (() => {
              const meta = getThemePreset(pre.data), sd = PRESET_SEEDS[pre.data];
              return { preset: pre.data, params: { mode: meta.adaptive ? ('auto' as const) : sd.mode, baseL: sd.baseL, stepDeltaL: sd.stepDeltaL, accentHue: sd.accentHue, accentChroma: sd.accentChroma, surfaceHue: sd.surfaceHue, surfaceChroma: sd.surfaceChroma, warmth: sd.warmth, inkWarmth: sd.inkWarmth ?? 0, contrast: sd.contrast, flatBorderless: Boolean(meta.flat), surfaceStyle: (meta.flat ? 'flat' : 'layered') as 'flat' | 'layered' } };
            })()
          : pre?.success ? { preset: pre.data } : undefined;
        const updated = deps.settings.updateConfig({ ...(loc?.success ? { locale: { locale: loc.data } } : {}), ...(cur?.success ? { telemetry: { currency: cur.data } } : {}), ...(themePatch ? { theme: themePatch } : {}) });
        if (themePatch) refreshExportedTheme(deps.paths.cliDataDir, updated.theme);
      }
      deps.onStateChanged();
      deps.onBroadcastStage();
    },
  };
}

export function registerAccountsProxySyncRpcs(registry: RpcRegistry, deps: DaemonRpcDeps): void {
  // 6. Accounts (6 RPCs)
  registerTypedRpc(registry, 'accounts.list', ({ sshHost }) => {
    const scope = sshHost ? ({ sshHost } as const) : ('local' as const);
    const repo = deps.power.getAccountRepository(scope);
    const activeId = repo.getActive()?.id ?? deps.settings.getConfig().accounts.activeAccountId ?? '';
    return { accounts: repo.listPublic().map((a) => toProtocolAccountSummary(a, scope, activeId)) };
  });

  registerTypedRpc(registry, 'accounts.switch', async ({ accountId, sshHost }) => {
    const scope = sshHost ? ({ sshHost } as const) : ('local' as const);
    const repo = deps.power.getAccountRepository(scope);
    const existing = repo.listPublic().find((a) => a.id === accountId);
    if (!existing) {
      return { ok: false, deferred: false, error: `Unknown account "${accountId}"` };
    }
    if (existing.hasCredential) {
      repo.requestDeferredSwitch(accountId, 'manual');
      deps.onStateChanged();
      return { ok: true, deferred: true, message: 'Switch queued; relaunch required' };
    }
    if (!sshHost) deps.settings.updateConfig({ accounts: { activeAccountId: accountId } });
    deps.onStateChanged();
    return { ok: true, deferred: false, message: 'Active account updated' };
  });

  registerTypedRpc(registry, 'accounts.add', async ({ label, email, secretPayload, sshHost }) => {
    const scope = sshHost ? ({ sshHost } as const) : ('local' as const);
    const repo = deps.power.getAccountRepository(scope);
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const fallbackEmail = `${slug || `acct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`}@local.oasis`;
    const rec = repo.upsertAccount({ email: email?.trim() || fallbackEmail, alias: label });
    const stored = await repo.storeCredential(rec.id, secretPayload);
    if (!stored.ok) {
      await repo.removeAccount(rec.id).catch(() => {});
      throw Object.assign(new Error(stored.error || 'Failed to store credential'), { code: 'VAULT_WRITE_FAILED' });
    }
    const fresh = repo.listPublic().find((a) => a.id === rec.id) ?? { ...rec, hasCredential: true };
    deps.onStateChanged();
    return toProtocolAccountSummary(fresh, scope, '');
  });

  registerTypedRpc(registry, 'accounts.captureCurrent', async ({ label, email, sshHost }) => {
    const scope = sshHost ? ({ sshHost } as const) : ('local' as const);
    const repo = deps.power.getAccountRepository(scope);
    const captured = await repo.captureCurrentAccount({ label, email });
    if (captured.ok && captured.account) {
      if (!sshHost) deps.settings.updateConfig({ accounts: { activeAccountId: captured.account.id } });
      deps.onStateChanged();
      return { ok: true, account: toProtocolAccountSummary(captured.account, scope, captured.account.id) };
    }
    return { ok: false, error: captured.error ?? 'Unable to capture active account' };
  });

  registerTypedRpc(registry, 'accounts.remove', async ({ accountId, sshHost }) => {
    const scope = sshHost ? ({ sshHost } as const) : ('local' as const);
    const ok = await deps.power.getAccountRepository(scope).removeAccount(accountId);
    if (deps.settings.getConfig().accounts.activeAccountId === accountId) {
      deps.settings.updateConfig({ accounts: { activeAccountId: null } });
    }
    deps.onStateChanged();
    return { ok };
  });

  registerTypedRpc(registry, 'accounts.setAutoSwitch', ({ enabled, thresholdPct }) => {
    const cur = deps.settings.getConfig().accounts;
    const clamped = Math.max(1, Math.min(50, Math.round(thresholdPct ?? cur.autoSwitchThresholdPct ?? 10)));
    const next = deps.settings.updateConfig({
      accounts: { autoSwitchEnabled: enabled, autoSwitchThresholdPct: clamped },
    });
    deps.onStateChanged();
    return { ok: true, enabled: next.accounts.autoSwitchEnabled, thresholdPct: next.accounts.autoSwitchThresholdPct };
  });

  // 7. Proxy (4 RPCs)
  registerTypedRpc(registry, 'proxy.getConfig', () => deps.settings.getConfig().proxy);
  registerTypedRpc(registry, 'proxy.setConfig', async (rawPatch) => {
    const { password, clearPassword, ...patch } = rawPatch;
    if (patch.mode && !VALID_PROXY_MODES.has(patch.mode)) {
      throw Object.assign(new Error(`Unsupported proxy mode: ${patch.mode}`), { code: 'INVALID_PARAMS' });
    }
    const cur = deps.settings.getConfig().proxy;
    const mode = patch.mode ?? cur.mode;
    const host = (patch.host ?? cur.host).trim();
    const port = patch.port ?? cur.port;
    if (mode !== 'direct' && mode !== 'system' && (!host || !Number.isInteger(port) || port < 1 || port > 65535)) {
      throw Object.assign(new Error('Active proxy requires a valid host and port (1-65535)'), { code: 'INVALID_PARAMS' });
    }
    if (typeof password === 'string' && password.length > 0) {
      const has = await saveVaultProxyPassword(deps.power, password);
      deps.setHasProxyPassword?.(has);
    } else if (clearPassword === true) {
      const has = await saveVaultProxyPassword(deps.power, '');
      deps.setHasProxyPassword?.(has);
    }
    const next = deps.settings.updateConfig({
      proxy: { ...patch, ...(patch.host !== undefined ? { host: patch.host.trim() } : {}) },
    });
    syncPowerProxy(deps);
    deps.onProxyUpdated?.();
    deps.onStateChanged();
    return next.proxy;
  });
  registerTypedRpc(registry, 'proxy.detectSystem', async () => {
    const found = await deps.power.proxy.detectSystemProxies({ probeLocalPorts: true });
    const toMode = (p: string) =>
      p === 'http' || p === 'https' || p === 'socks5' || p === 'socks5h' ? p : 'http';
    const candidates = found.map((c) => ({
      url: c.url, mode: toMode(c.protocol), host: c.host, port: c.port, source: c.source,
      ...(c.label ? { label: c.label } : {}),
    }));
    const first = found[0];
    if (!first) return { detected: null, source: 'none', candidates: [] };
    return {
      detected: {
        mode: toMode(first.protocol), host: first.host, port: first.port, username: '',
        bypassList: 'localhost,127.0.0.1,::1', disableHttp2: false, chromiumArgsEnabled: false,
      },
      source: first.source,
      candidates,
    };
  });
  registerTypedRpc(registry, 'proxy.probe', async ({ proxyUrl, targetUrl, username, password }) => {
    const res = await runProxyProbe({ power: deps.power, settings: deps.settings, rawUrl: proxyUrl, targetUrl, username, password });
    return {
      ok: res.ok,
      latencyMs: res.latencyMs ?? 0,
      ...('status' in res && res.status !== undefined ? { status: res.status } : {}),
      ...('code' in res && res.code ? { code: res.code } : {}),
      ...('stage' in res && res.stage ? { stage: res.stage } : {}),
      ...('proxyReachable' in res && typeof res.proxyReachable === 'boolean' ? { proxyReachable: res.proxyReachable } : {}),
      ...('targetUrl' in res && res.targetUrl ? { targetUrl: res.targetUrl } : {}),
      ...('http2Supported' in res && typeof res.http2Supported === 'boolean' ? { http2Supported: res.http2Supported } : {}),
      ...('warning' in res && res.warning ? { warning: res.warning } : {}),
      ...(res.error ? { error: res.error } : {}),
    };
  });

  // 8. Sync (10 RPCs)
  function exportUsage(dest: string) {
    if (!deps.settings.getConfig().telemetry.enabled) return null;
    const res = runUsageFolderSync(deps, { target: dest, exportOnly: true });
    return { exportedCount: res.exportedCount };
  }

  registerTypedRpc(registry, 'sync.run', async ({ target }) => {
    const cfg = deps.settings.getConfig().sync;
    if (target === 'webdav') {
      if (!cfg.webdavEnabled || !cfg.webdavUrl) {
        return { ok: false, target, summary: 'WebDAV sync is not configured.' };
      }
      const adapter = makeWebdavAdapter(deps);
      const uploaded = await deps.power.remoteSync.webdav.uploadSnapshot(
        { baseUrl: cfg.webdavUrl, username: cfg.webdavUsername },
        await adapter.readCurrent(),
      );
      deps.db.setSetting('webdav.lastFingerprint', uploaded.fingerprint);
      deps.onStateChanged();
      return { ok: true, target, summary: `WebDAV synced (${uploaded.fingerprint.slice(0, 8)})`, details: uploaded };
    }
    if (target === 'usage') {
      if (!cfg.usageSyncTarget) return { ok: false, target, summary: 'Usage sync target folder is not set.' };
      const res = exportUsage(cfg.usageSyncTarget);
      if (!res) return { ok: false, target, summary: 'Telemetry is off.' };
      return { ok: true, target, summary: `Exported ${res.exportedCount} usage event(s)`, details: res as unknown as Record<string, unknown> };
    }
    const hosts = deps.power.remoteSync.discoverKnownSshHosts();
    deps.settings.updateConfig({ sync: { sshHosts: hosts } });
    deps.onStateChanged();
    return { ok: true, target, summary: `Discovered ${hosts.length} SSH host(s)`, details: { hosts } };
  });

  registerTypedRpc(registry, 'sync.webdavPreview', async (params) => {
    const cfg = deps.settings.getConfig().sync;
    if (!cfg.webdavUrl) return { ok: false, error: 'WebDAV URL not configured' };
    const remoteCfg = { baseUrl: cfg.webdavUrl, username: cfg.webdavUsername };
    const requestedFp = params?.fingerprint?.trim();
    const remoteFp = requestedFp ? null : await deps.power.remoteSync.webdav.discoverLatestFingerprint(remoteCfg);
    const storedFp = requestedFp || remoteFp || deps.db.getSetting<string>('webdav.lastFingerprint');
    if (!storedFp) return { ok: false, error: 'No prior WebDAV snapshot recorded yet; run Sync Now first.' };
    const res = await deps.power.remoteSync.webdav.previewRestore(remoteCfg, storedFp, makeWebdavAdapter(deps));
    deps.db.setSetting('webdav.lastFingerprint', res.preview.fingerprint);
    return { ok: true, previewToken: res.previewToken, fingerprint: res.preview.fingerprint, changedSettings: res.preview.changedSettings, sections: res.preview.sections };
  });

  registerTypedRpc(registry, 'sync.webdavApply', async ({ token }) => {
    const res = await deps.power.remoteSync.webdav.applyRestore(token, makeWebdavAdapter(deps));
    return { ok: res.applied };
  });

  registerTypedRpc(registry, 'sync.webdavPush', async () => {
    const cfg = deps.settings.getConfig().sync;
    if (!cfg.webdavUrl) return { ok: false };
    const adapter = makeWebdavAdapter(deps);
    const uploaded = await deps.power.remoteSync.webdav.uploadSnapshot(
      { baseUrl: cfg.webdavUrl, username: cfg.webdavUsername },
      await adapter.readCurrent(),
    );
    deps.db.setSetting('webdav.lastFingerprint', uploaded.fingerprint);
    deps.onStateChanged();
    return { ok: true };
  });

  registerTypedRpc(registry, 'sync.webdavSetPassword', async ({ password }) => {
    const trimmed = password.trim();
    if (trimmed) await deps.power.remoteSync.webdav.setPassword(trimmed);
    else await deps.power.remoteSync.webdav.clearPassword();
    const hasPassword = await deps.power.remoteSync.webdav.hasPassword();
    deps.setHasWebdavPassword?.(hasPassword);
    deps.onStateChanged();
    return { ok: true, hasPassword };
  });

  registerTypedRpc(registry, 'sync.usageExport', ({ target }) => {
    const dest = target || deps.settings.getConfig().sync.usageSyncTarget;
    return { ok: Boolean(dest && exportUsage(dest)) };
  });

  registerTypedRpc(registry, 'sync.usageImport', ({ source }) => {
    const dir = source || deps.settings.getConfig().sync.usageSyncTarget;
    if (!dir) return { ok: false };
    const { peers, records } = runUsageFolderSync(deps, { source: dir, importOnly: true });
    const { telemetry } = deps.settings.getConfig();
    if (records && telemetry.enabled) {
      if (telemetry.focusChronometer) deps.focusChronometer.seedFromDatabase(telemetry);
      deps.onBroadcastStage();
    }
    deps.onStateChanged();
    return { ok: true, peers, records };
  });

  registerTypedRpc(registry, 'sync.sshDiscover', () => {
    const hosts = deps.power.remoteSync.discoverKnownSshHosts();
    deps.settings.updateConfig({ sync: { sshHosts: hosts } });
    deps.onStateChanged();
    return { hosts };
  });

  registerTypedRpc(registry, 'sync.sshPoll', async ({ host }) => {
    const result = await deps.power.remoteSync.ssh.call(host, 'telemetrySnapshot');
    return (result ?? { ok: false }) as unknown as Record<string, unknown>;
  });

  registerTypedRpc(registry, 'sync.wslStatus', () => ({
    isWsl: deps.power.remoteSync.isWsl(),
    relayActive: Boolean(deps.getTargetManager()?.getHealth().usingWslRelay),
  }));
}
