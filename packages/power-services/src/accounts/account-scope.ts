import { createHash, randomBytes } from 'node:crypto';
import { createCodedError } from '../shared/security.js';
import type { AccountRecord, AccountScope, DeferredSwitchState, PublicAccountRecord } from './types.js';
import { ACTIVE_SERVICE, ACTIVE_USERNAME, SSH_VAULT_SERVICE, VAULT_SERVICE } from './vault-platform.js';
import { normalizeEmail } from './vault-platform.js';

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
  deferredSwitch?: DeferredSwitchState | null;
}

export interface SwitchExecutionHooks {
  onBeforeApply?: (target: PublicAccountRecord, scope: AccountScope) => Promise<void> | void;
  onCommitActiveAccountId?: (accountId: string, scope: AccountScope) => Promise<void> | void;
  onAfterApply?: (target: PublicAccountRecord, scope: AccountScope) => Promise<void> | void;
}

export interface AccountUpsertInput {
  id?: string;
  email: string;
  name?: string;
  alias?: string;
  note?: string;
  group?: string;
  tags?: string[];
  tier?: AccountRecord['tier'];
  groups?: AccountRecord['groups'];
  availableModels?: string[];
  disabled?: boolean;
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

export function normalizeDeferredSwitch(
  raw: DeferredSwitchState | null | undefined,
  scopeKey: string,
  accounts: ReadonlyArray<AccountRecord>,
): DeferredSwitchState | null {
  if (!raw || raw.pending !== true || typeof raw.targetAccountId !== 'string' || !raw.targetAccountId) return null;
  if (!accounts.some((a) => a.id === raw.targetAccountId)) return null;
  return {
    pending: true,
    targetAccountId: raw.targetAccountId,
    scopeKey: typeof raw.scopeKey === 'string' && raw.scopeKey ? raw.scopeKey : scopeKey,
    requestedAtMs: typeof raw.requestedAtMs === 'number' && Number.isFinite(raw.requestedAtMs) ? raw.requestedAtMs : 0,
    reason: typeof raw.reason === 'string' && raw.reason ? raw.reason : 'manual',
    ...(typeof raw.expectedHash === 'string' && raw.expectedHash ? { expectedHash: raw.expectedHash } : {}),
  };
}

export function applyAccountUpsert(accounts: AccountRecord[], input: AccountUpsertInput, ts: number): AccountRecord {
  const email = normalizeEmail(input.email);
  if (!email) throw createCodedError('INVALID_EMAIL', 'Valid account email is required');
  const existing = input.id
    ? accounts.find((a) => a.id === input.id)
    : accounts.find((a) => a.email === email);
  if (existing) {
    existing.email = email;
    if (input.name !== undefined) existing.name = input.name.slice(0, 80);
    if (input.alias !== undefined) existing.alias = input.alias.slice(0, 40);
    if (input.note !== undefined) existing.note = input.note.slice(0, 2000);
    if (input.group !== undefined) existing.group = input.group.slice(0, 80);
    if (input.tags !== undefined) existing.tags = input.tags.slice(0, 32).map((t) => t.slice(0, 80));
    if (input.tier !== undefined) existing.tier = input.tier;
    if (input.groups !== undefined) { existing.groups = structuredClone(input.groups); existing.syncedAtMs = ts; }
    if (input.availableModels !== undefined) existing.availableModels = [...input.availableModels];
    if (input.disabled !== undefined) existing.disabled = input.disabled;
    existing.updatedAtMs = ts;
    return existing;
  }
  const id = input.id && ACCOUNT_ID_RE.test(input.id) ? input.id : `acc_${randomBytes(6).toString('hex')}`;
  const created: AccountRecord = {
    id, email,
    name: (input.name || email.split('@')[0] || 'Account').slice(0, 80),
    alias: (input.alias || '').slice(0, 40),
    note: (input.note || '').slice(0, 2000),
    group: (input.group || '').slice(0, 80),
    tags: (input.tags || []).slice(0, 32).map((t) => t.slice(0, 80)),
    tier: input.tier,
    groups: structuredClone(input.groups || []),
    availableModels: [...(input.availableModels || [])],
    hasCredential: false, disabled: Boolean(input.disabled), quarantined: false,
    credHash: '', refreshHash: '',
    syncedAtMs: input.groups?.length ? ts : null,
    lastUsedAtMs: 0, createdAtMs: ts, updatedAtMs: ts,
  };
  accounts.push(created);
  return created;
}
