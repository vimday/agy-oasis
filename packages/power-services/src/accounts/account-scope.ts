import { createHash } from 'node:crypto';
import { createCodedError } from '../shared/security.js';
import type { AccountRecord, AccountScope, PublicAccountRecord } from './types.js';
import { ACTIVE_SERVICE, ACTIVE_USERNAME, SSH_VAULT_SERVICE, VAULT_SERVICE } from './vault-platform.js';

export const ACCOUNT_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
export const SSH_HOST_RE = /^[a-zA-Z0-9_][a-zA-Z0-9._-]{0,63}$/;

export interface AccountPersistenceAdapter {
  load(scopeKey: string): AccountStoreSnapshot | null;
  save(scopeKey: string, snapshot: AccountStoreSnapshot): void;
}

export interface AccountStoreSnapshot {
  scopeKey: string;
  activeId: string;
  lastSwitchAtMs: number;
  quarantinedRefreshHashes: string[];
  accounts: AccountRecord[];
}

export interface SwitchExecutionHooks {
  onBeforeApply?: (target: PublicAccountRecord, scope: AccountScope) => Promise<void> | void;
  onAfterApply?: (target: PublicAccountRecord, scope: AccountScope) => Promise<void> | void;
}

export interface CaptureCurrentAccountOptions {
  label?: string;
  email?: string;
  name?: string;
  alias?: string;
  tier?: AccountRecord['tier'];
  groups?: AccountRecord['groups'];
  availableModels?: string[];
}

export class InMemoryAccountPersistence implements AccountPersistenceAdapter {
  private readonly snapshots = new Map<string, AccountStoreSnapshot>();
  load(scopeKey: string): AccountStoreSnapshot | null {
    const snap = this.snapshots.get(scopeKey);
    return snap ? structuredClone(snap) : null;
  }
  save(scopeKey: string, snapshot: AccountStoreSnapshot): void {
    this.snapshots.set(scopeKey, structuredClone(snapshot));
  }
}

export function scopeKeyFor(scope: AccountScope): string {
  if (scope === 'local') return 'local';
  const host = scope.sshHost.trim();
  if (!SSH_HOST_RE.test(host)) {
    throw createCodedError('INVALID_SSH_HOST', 'Invalid SSH host scope identifier');
  }
  const suffix = scope.configFile
    ? `:${createHash('sha256').update(scope.configFile).digest('hex').slice(0, 8)}`
    : '';
  return `ssh:${host}${suffix}`;
}

export function parseScopeKey(raw: string | AccountScope | undefined | null): AccountScope {
  if (!raw || raw === 'local') return 'local';
  if (typeof raw === 'object') {
    const host = raw.sshHost.trim();
    if (!SSH_HOST_RE.test(host)) throw createCodedError('INVALID_SSH_HOST', 'Invalid SSH host scope identifier');
    return raw.configFile ? { sshHost: host, configFile: raw.configFile } : { sshHost: host };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'local') return 'local';
  if (trimmed.startsWith('ssh:')) {
    const host = trimmed.slice(4).split(':')[0]?.trim() ?? '';
    if (!SSH_HOST_RE.test(host)) {
      throw createCodedError('INVALID_SSH_HOST', `Invalid SSH host in scope key: ${trimmed}`);
    }
    return { sshHost: host };
  }
  throw createCodedError('INVALID_SCOPE', `Unsupported account scope key: ${trimmed}`);
}

export function vaultTargetForAccount(scope: AccountScope, accountId: string): string {
  if (!ACCOUNT_ID_RE.test(accountId)) {
    throw createCodedError('INVALID_ACCOUNT_ID', 'Invalid account identifier');
  }
  if (scope === 'local') return `${VAULT_SERVICE}:${accountId}`;
  const key = scopeKeyFor(scope).replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${SSH_VAULT_SERVICE}:${key}_${accountId}`;
}

export function activeTargetForScope(scope: AccountScope): string {
  if (scope === 'local') return `${ACTIVE_SERVICE}:${ACTIVE_USERNAME}`;
  return `${SSH_VAULT_SERVICE}:active_${scopeKeyFor(scope).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
}

export function toPublicAccount(record: AccountRecord): PublicAccountRecord {
  const { credHash: _c, refreshHash: _r, invalidCredHash: _ic, invalidRefreshHash: _ir, ...pub } = record;
  return { ...pub, tags: [...pub.tags], groups: structuredClone(pub.groups), availableModels: [...pub.availableModels] };
}
