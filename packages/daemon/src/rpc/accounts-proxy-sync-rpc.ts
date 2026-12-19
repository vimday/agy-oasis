import {
  CurrencyCodeSchema,
  LocalePreferenceSchema,
  ThemePresetIdSchema,
} from '@agy-oasis/protocol';
import { toProtocolAccountSummary } from '@agy-oasis/power-services';
import type { RpcRegistry } from '@agy-oasis/host-bridge';
import { registerTypedRpc, type DaemonRpcDeps } from './types.js';

const VALID_PROXY_MODES = new Set(['direct', 'system', 'http', 'https', 'socks5', 'socks5h']);

export function syncPowerProxy(deps: Pick<DaemonRpcDeps, 'power' | 'settings'>): void {
  const cfg = deps.settings.getConfig().proxy;
  const active = cfg.mode !== 'direct' && cfg.mode !== 'system' && Boolean(cfg.host && cfg.port);
  deps.power.proxy.setProxyUrl(active ? `${cfg.mode}://${cfg.host}:${cfg.port}` : '');
  deps.power.proxy.setBypass(cfg.bypassList || 'localhost,127.0.0.1');
}

function makeWebdavAdapter(deps: DaemonRpcDeps) {
  return {
    async readCurrent() {
      const cfg = deps.settings.getConfig();
      return {
        settings: {
          scene: cfg.scene,
          locale: cfg.locale.locale,
          currency: cfg.telemetry.currency,
          preset: cfg.theme.preset,
        },
      };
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
        deps.settings.updateConfig({
          ...(loc?.success ? { locale: { locale: loc.data } } : {}),
          ...(cur?.success ? { telemetry: { currency: cur.data } } : {}),
          ...(pre?.success ? { theme: { preset: pre.data } } : {}),
        });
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
    return {
      accounts: repo.listPublic().map((a) => toProtocolAccountSummary(a, scope, activeId)),
    };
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
      deps.settings.updateConfig({ accounts: { activeAccountId: accountId } });
      deps.onStateChanged();
      return { ok: true, deferred: true, message: 'Switch queued; relaunch required' };
    }
    deps.settings.updateConfig({ accounts: { activeAccountId: accountId } });
    deps.onStateChanged();
    return { ok: true, deferred: false, message: 'Active account updated' };
  });

  registerTypedRpc(registry, 'accounts.add', async ({ label, email, secretPayload, sshHost }) => {
    const scope = sshHost ? ({ sshHost } as const) : ('local' as const);
    const repo = deps.power.getAccountRepository(scope);
    const rec = repo.upsertAccount({ email: email || `${label.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@local.oasis`, alias: label });
    await repo.storeCredential(rec.id, secretPayload);
    deps.onStateChanged();
    return toProtocolAccountSummary(rec, scope, '');
  });

  registerTypedRpc(registry, 'accounts.captureCurrent', async ({ label, email, sshHost }) => {
    const scope = sshHost ? ({ sshHost } as const) : ('local' as const);
    const repo = deps.power.getAccountRepository(scope);
    const captured = await repo.captureCurrentAccount({ label, email });
    if (captured.ok && captured.account) {
      deps.settings.updateConfig({ accounts: { activeAccountId: captured.account.id } });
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
  registerTypedRpc(registry, 'proxy.setConfig', (patch) => {
    if (patch.mode && !VALID_PROXY_MODES.has(patch.mode)) {
      throw Object.assign(new Error(`Unsupported proxy mode: ${patch.mode}`), { code: 'INVALID_PARAMS' });
    }
    const mode = patch.mode ?? deps.settings.getConfig().proxy.mode;
    const host = (patch.host ?? deps.settings.getConfig().proxy.host).trim();
    const port = patch.port ?? deps.settings.getConfig().proxy.port;
    if (mode !== 'direct' && mode !== 'system' && (!host || !Number.isInteger(port) || port < 1 || port > 65535)) {
      throw Object.assign(new Error('Active proxy requires a valid host and port (1-65535)'), { code: 'INVALID_PARAMS' });
    }
    const next = deps.settings.updateConfig({ proxy: patch });
    syncPowerProxy(deps);
    deps.onProxyUpdated?.();
    deps.onStateChanged();
    return next.proxy;
  });
  registerTypedRpc(registry, 'proxy.detectSystem', async () => {
    const found = await deps.power.proxy.detectSystemProxies();
    const first = found[0];
    if (!first) return { detected: null, source: 'none' };
    const mode =
      first.protocol === 'http' || first.protocol === 'https' || first.protocol === 'socks5' || first.protocol === 'socks5h'
        ? first.protocol
        : 'http';
    return {
      detected: {
        mode, host: first.host, port: first.port, username: '',
        bypassList: 'localhost,127.0.0.1,::1', disableHttp2: false, chromiumArgsEnabled: false,
      },
      source: first.source,
    };
  });
  registerTypedRpc(registry, 'proxy.probe', async ({ targetUrl }) => {
    const cfg = deps.settings.getConfig().proxy;
    const proxyUrl = cfg.host && cfg.port ? `${cfg.mode}://${cfg.host}:${cfg.port}` : '';
    if (!proxyUrl) return { ok: false, latencyMs: 0, error: 'No proxy configured' };
    const res = await deps.power.proxy.probeProxyConnectivity(proxyUrl, { verifyUrl: targetUrl });
    return { ok: res.ok, latencyMs: res.latencyMs, error: res.error };
  });

  // 8. Sync (10 RPCs)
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
      const events = deps.db.queryRequestEvents({ limit: 500 });
      const identity = deps.power.remoteSync.ensureDeviceIdentity(deps.paths.oasisHome);
      const res = deps.power.remoteSync.exportUsageToSharedFolder({
        syncDir: cfg.usageSyncTarget,
        identity,
        records: events.map((e) => ({
          id: e.id, timestampMs: e.timestampMs,
          source: e.source === 'cli' ? 'cli' : e.source === 'app' ? 'app' : 'acp',
          model: e.model, inputTokens: e.inputTokens, outputTokens: e.outputTokens,
          cacheReadTokens: e.cacheReadTokens, costUsd: e.costUsd ?? 0,
        })),
      });
      return { ok: true, target, summary: `Exported ${res.exportedCount} usage event(s)`, details: res as unknown as Record<string, unknown> };
    }
    const hosts = deps.power.remoteSync.discoverKnownSshHosts();
    deps.settings.updateConfig({ sync: { sshHosts: hosts } });
    deps.onStateChanged();
    return { ok: true, target, summary: `Discovered ${hosts.length} SSH host(s)`, details: { hosts } };
  });

  registerTypedRpc(registry, 'sync.webdavPreview', async () => {
    const cfg = deps.settings.getConfig().sync;
    if (!cfg.webdavUrl) return { ok: false, error: 'WebDAV URL not configured' };
    const storedFp = deps.db.getSetting<string>('webdav.lastFingerprint');
    if (!storedFp) return { ok: false, error: 'No prior WebDAV snapshot recorded yet; run Sync Now first.' };
    const res = await deps.power.remoteSync.webdav.previewRestore(
      { baseUrl: cfg.webdavUrl, username: cfg.webdavUsername },
      storedFp,
      makeWebdavAdapter(deps),
    );
    return {
      ok: true,
      previewToken: res.previewToken,
      fingerprint: res.preview.fingerprint,
      changedSettings: res.preview.changedSettings,
      sections: res.preview.sections,
    };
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
    if (!dest) return { ok: false };
    const events = deps.db.queryRequestEvents({ limit: 500 });
    const identity = deps.power.remoteSync.ensureDeviceIdentity(deps.paths.oasisHome);
    deps.power.remoteSync.exportUsageToSharedFolder({
      syncDir: dest,
      identity,
      records: events.map((e) => ({
        id: e.id, timestampMs: e.timestampMs,
        source: e.source === 'cli' ? 'cli' : e.source === 'app' ? 'app' : 'acp',
        model: e.model, inputTokens: e.inputTokens, outputTokens: e.outputTokens,
        cacheReadTokens: e.cacheReadTokens, costUsd: e.costUsd ?? 0,
      })),
    });
    return { ok: true };
  });

  registerTypedRpc(registry, 'sync.usageImport', ({ source }) => {
    const dir = source || deps.settings.getConfig().sync.usageSyncTarget;
    if (!dir) return { ok: false };
    const imported = deps.power.remoteSync.importUsageFromSharedFolder({ syncDir: dir });
    const totalRecords = imported.peers.reduce((sum, p) => sum + p.recordCount, 0);
    deps.db.setSetting('sync.lastUsageImport', {
      tsMs: Date.now(),
      syncDir: dir,
      peerCount: imported.peers.length,
      recordCount: totalRecords,
      peers: imported.peers.map((p) => ({ deviceId: p.deviceId, label: p.deviceName, records: p.recordCount })),
    });
    deps.onStateChanged();
    return { ok: true, peers: imported.peers.length, records: totalRecords };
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
