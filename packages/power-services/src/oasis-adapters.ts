import type { AccountSummary, AiProviderProfile, ExternalWorkerInfo, ProxyConfig } from '@agy-oasis/protocol';
import type { OasisDb, StoredAccountMeta, StoredExternalWorker } from '@agy-oasis/store';
import type {
  AccountPersistenceAdapter,
  AccountRecord,
  AccountScope,
  AccountStoreSnapshot,
  DeferredSwitchState,
  PublicAccountRecord,
} from './accounts/index.js';
import { normalizeDeferredSwitch, summarizeAccountQuota } from './accounts/index.js';
import type { AiTaskCacheStore, LlmProviderConfig } from './ai-assist/index.js';
import type { ExternalWorkerRecord, ExternalWorkerStatus, WakeupStoreAdapter } from './external-agents/index.js';
import { DEFAULT_PROXY_BYPASS, proxySpecFromSettings, type ProxySpec } from './proxy/index.js';

export function createOasisAccountPersistence(db: OasisDb): AccountPersistenceAdapter {
  return {
    load(scopeKey: string): AccountStoreSnapshot | null {
      const rows = db.listAccountsMeta(scopeKey);
      if (rows.length === 0) return null;
      let activeId = '';
      let lastSwitchAtMs = 0;
      let rawDeferred: DeferredSwitchState | null = null;
      const quarantinedHashes = new Set<string>();
      const accounts: AccountRecord[] = [];

      for (const row of rows) {
        const extra = (row.extra ?? {}) as Record<string, unknown>;
        if (extra.isActive === true) activeId = row.id;
        if (typeof extra.lastSwitchAtMs === 'number' && extra.lastSwitchAtMs > lastSwitchAtMs) {
          lastSwitchAtMs = extra.lastSwitchAtMs;
        }
        if (!rawDeferred && extra.deferredSwitch && typeof extra.deferredSwitch === 'object') {
          rawDeferred = extra.deferredSwitch as DeferredSwitchState;
        }
        if (Array.isArray(extra.quarantinedRefreshHashes)) {
          for (const h of extra.quarantinedRefreshHashes) {
            if (typeof h === 'string' && h) quarantinedHashes.add(h);
          }
        }
        accounts.push({
          id: row.id,
          email: row.email,
          name: row.name || row.email.split('@')[0] || 'Account',
          alias: row.alias || '',
          note: typeof extra.note === 'string' ? extra.note : '',
          group: typeof extra.group === 'string' ? extra.group : '',
          tags: Array.isArray(extra.tags) ? extra.tags.filter((t): t is string => typeof t === 'string') : [],
          avatarUrl: row.avatarUrl || undefined,
          tier: row.tier && typeof row.tier.id === 'string'
            ? {
                id: String(row.tier.id),
                name: String(row.tier.name ?? ''),
                ...(typeof row.tier.description === 'string' ? { description: row.tier.description } : {}),
                ...(typeof row.tier.multiplier === 'number' ? { multiplier: row.tier.multiplier } : {}),
              }
            : undefined,
          groups: Array.isArray(extra.groups) ? (extra.groups as AccountRecord['groups']) : [],
          availableModels: row.availableModels ?? [],
          hasCredential: extra.hasCredential === true,
          disabled: Boolean(row.disabled),
          quarantined: extra.quarantined === true,
          quarantineReason: typeof extra.quarantineReason === 'string' ? extra.quarantineReason : undefined,
          credHash: typeof extra.credHash === 'string' ? extra.credHash : '',
          refreshHash: typeof extra.refreshHash === 'string' ? extra.refreshHash : '',
          invalidCredHash: typeof extra.invalidCredHash === 'string' ? extra.invalidCredHash : undefined,
          invalidRefreshHash: typeof extra.invalidRefreshHash === 'string' ? extra.invalidRefreshHash : undefined,
          syncedAtMs: row.syncedAtMs ?? null,
          lastUsedAtMs: row.lastUsedAtMs ?? 0,
          createdAtMs: typeof extra.createdAtMs === 'number' ? extra.createdAtMs : row.updatedAtMs,
          updatedAtMs: row.updatedAtMs,
        });
      }
      return {
        scopeKey,
        activeId,
        lastSwitchAtMs,
        quarantinedRefreshHashes: [...quarantinedHashes],
        accounts,
        deferredSwitch: normalizeDeferredSwitch(rawDeferred, scopeKey, accounts),
      };
    },

    save(scopeKey: string, snapshot: AccountStoreSnapshot): void {
      db.transaction(() => {
        const existingIds = new Set<string>(db.listAccountsMeta(scopeKey).map((r: StoredAccountMeta) => r.id));
        const nextIds = new Set<string>();
        for (const acct of snapshot.accounts) {
          nextIds.add(acct.id);
          const meta: StoredAccountMeta = {
            id: acct.id,
            scope: scopeKey,
            email: acct.email,
            name: acct.name,
            alias: acct.alias,
            avatarUrl: acct.avatarUrl,
            tier: acct.tier ? { ...acct.tier } : {},
            availableModels: acct.availableModels,
            disabled: acct.disabled,
            lastUsedAtMs: acct.lastUsedAtMs || null,
            syncedAtMs: acct.syncedAtMs,
            extra: {
              isActive: snapshot.activeId === acct.id,
              lastSwitchAtMs: snapshot.lastSwitchAtMs,
              quarantinedRefreshHashes: snapshot.quarantinedRefreshHashes,
              deferredSwitch: snapshot.deferredSwitch ?? null,
              note: acct.note,
              group: acct.group,
              tags: acct.tags,
              groups: acct.groups,
              hasCredential: acct.hasCredential,
              quarantined: acct.quarantined,
              quarantineReason: acct.quarantineReason,
              credHash: acct.credHash,
              refreshHash: acct.refreshHash,
              invalidCredHash: acct.invalidCredHash,
              invalidRefreshHash: acct.invalidRefreshHash,
              createdAtMs: acct.createdAtMs,
            },
            updatedAtMs: acct.updatedAtMs,
          };
          db.upsertAccountMeta(meta);
        }
        for (const oldId of existingIds) {
          if (!nextIds.has(oldId)) db.deleteAccountMeta(oldId);
        }
      });
    },
  };
}

function fromStoredWorker(w: StoredExternalWorker): ExternalWorkerRecord {
  const meta = (w.meta ?? {}) as Record<string, unknown>;
  const allowed: ExternalWorkerStatus[] = ['running', 'completed', 'failed', 'aborted', 'timeout', 'stale'];
  const status = allowed.includes(w.status as ExternalWorkerStatus) ? (w.status as ExternalWorkerStatus) : 'stale';
  return {
    workerId: w.workerId,
    ownerConversationId: w.ownerConversationId || '',
    backendId: w.backend,
    role: w.label || 'External Worker',
    pid: w.pid ?? undefined,
    status,
    summary: typeof meta.summary === 'string' ? meta.summary : undefined,
    error: typeof meta.error === 'string' ? meta.error : undefined,
    wokeOwnerAtMs: typeof meta.wokeOwnerAtMs === 'number' ? meta.wokeOwnerAtMs : undefined,
    createdAtMs: w.createdAtMs,
    updatedAtMs: w.updatedAtMs,
  };
}

export function createOasisWakeupStore(db: OasisDb): WakeupStoreAdapter {
  return {
    upsertWorker(record: ExternalWorkerRecord): void {
      db.upsertExternalWorker({
        workerId: record.workerId,
        backend: record.backendId,
        ownerConversationId: record.ownerConversationId,
        status: record.status,
        label: record.role,
        pid: record.pid ?? null,
        createdAtMs: record.createdAtMs,
        updatedAtMs: record.updatedAtMs,
        finishedAtMs: record.status === 'running' ? null : record.updatedAtMs,
        meta: {
          summary: record.summary,
          error: record.error,
          wokeOwnerAtMs: record.wokeOwnerAtMs,
        },
      });
    },
    getWorker(workerId: string): ExternalWorkerRecord | null {
      const found = db.getExternalWorker(workerId);
      return found ? fromStoredWorker(found) : null;
    },
    listWorkers(filter?: { ownerConversationId?: string; status?: ExternalWorkerStatus }): ExternalWorkerRecord[] {
      const rows: StoredExternalWorker[] = db.listExternalWorkers(filter?.ownerConversationId, filter?.status);
      return rows
        .map(fromStoredWorker)
        .filter((w: ExternalWorkerRecord) => (!filter?.status ? true : w.status === filter.status));
    },
  };
}

export function createOasisTranslationCache(db: OasisDb): AiTaskCacheStore<string> {
  return {
    get(key: string): string | undefined {
      return db.getTranslation(key)?.translatedText;
    },
    set(key: string, value: string): void {
      const now = Date.now();
      db.putTranslation({
        cacheKey: key,
        sourceLang: 'auto',
        targetLang: 'auto',
        provider: 'oasis',
        translatedText: value,
        createdAtMs: now,
        lastUsedAtMs: now,
      });
    },
  };
}

export function createOasisTitleCache(db: OasisDb): AiTaskCacheStore<string> {
  return {
    get(key: string): string | undefined {
      return db.getTitleCache(key)?.translatedTitle;
    },
    set(key: string, value: string): void {
      db.putTitleCache({
        conversationId: key,
        sourceTitle: '',
        targetLang: 'auto',
        translatedTitle: value,
        updatedAtMs: Date.now(),
      });
    },
  };
}

export function toProtocolAccountSummary(
  account: PublicAccountRecord,
  scope: AccountScope,
  activeId: string,
  now = Date.now(),
): AccountSummary {
  const summary = summarizeAccountQuota(account, now, { isActive: account.id === activeId });
  const all = summary.groups.flatMap((g) => g.buckets);
  const b5 = all.find((b) => b.window === '5h');
  const b7 = all.find((b) => b.window === 'weekly');
  return {
    id: account.id,
    email: account.email,
    label: account.alias || account.name || account.email,
    scope: scope === 'local' ? 'local' : { sshHost: scope.sshHost },
    isActive: account.id === activeId,
    remaining5hPct: b5?.effectiveFraction != null ? Math.round(b5.effectiveFraction * 100) : null,
    remaining7dPct: b7?.effectiveFraction != null ? Math.round(b7.effectiveFraction * 100) : null,
    quarantinedUntilMs: account.quarantined ? now + 3_600_000 : null,
  };
}

export function toProtocolExternalWorkerInfo(record: ExternalWorkerRecord): ExternalWorkerInfo {
  const backendMap: Record<string, ExternalWorkerInfo['backend']> = {
    codex: 'codex',
    claude: 'claude',
  };
  const statusMap: Record<ExternalWorkerStatus, ExternalWorkerInfo['status']> = {
    running: 'running',
    completed: 'completed',
    failed: 'failed',
    aborted: 'canceled',
    timeout: 'failed',
    stale: 'failed',
  };
  return {
    id: record.workerId,
    backend: backendMap[record.backendId] ?? (record.backendId.startsWith('api-') ? 'custom-api' : 'companion'),
    status: statusMap[record.status],
    ownerConversationId: record.ownerConversationId || null,
    cwd: '',
    startedAt: record.createdAtMs,
    finishedAt: record.status === 'running' ? null : record.updatedAtMs,
    summary: record.summary ?? record.error,
  };
}

export function proxySpecFromProtocolConfig(config: ProxyConfig): ProxySpec {
  if (config.mode === 'direct' || config.mode === 'system' || !config.host || !config.port) {
    return proxySpecFromSettings({ proxyEnabled: false, proxyBypass: config.bypassList || DEFAULT_PROXY_BYPASS, proxyForceHttp1: config.disableHttp2 });
  }
  const scheme = config.mode === 'socks5h'
    ? 'socks5h:'
    : config.mode === 'socks5'
      ? 'socks5:'
      : config.mode === 'https'
        ? 'https:'
        : 'http:';
  const auth = config.username ? `${encodeURIComponent(config.username).replace(/'/g, '%27')}@` : '';
  const host = config.host.includes(':') && !config.host.startsWith('[') ? `[${config.host}]` : config.host;
  return proxySpecFromSettings({
    proxyEnabled: true,
    proxyUrl: `${scheme}//${auth}${host}:${config.port}`,
    proxyBypass: config.bypassList || DEFAULT_PROXY_BYPASS,
    proxyForceHttp1: config.disableHttp2,
  });
}

export function llmConfigFromProtocolProfile(profile: AiProviderProfile): LlmProviderConfig {
  return {
    id: profile.id,
    protocol: profile.protocol,
    baseUrl: profile.baseUrl,
    model: profile.model,
    reasoningEffort: profile.reasoningEffort,
  };
}
