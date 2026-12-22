import { randomBytes } from 'node:crypto';
import { createCodedError, zeroBuffer } from '../shared/security.js';
import {
  ACCOUNT_ID_RE,
  activeTargetForScope,
  InMemoryAccountPersistence,
  scopeKeyFor,
  toPublicAccount,
  vaultTargetForAccount,
  type AccountPersistenceAdapter,
  type AccountStoreSnapshot,
  type CaptureCurrentAccountOptions,
  type SwitchExecutionHooks,
} from './account-scope.js';
import { AUTO_SWITCH_COOLDOWN_MS, selectAutoSwitchCandidate } from './auto-switch.js';
import type {
  AccountRecord,
  AccountScope,
  AutoSwitchOptions,
  CredentialVault,
  DeferredSwitchState,
  PublicAccountRecord,
} from './types.js';
import { extractCredentialMeta, normalizeEmail } from './vault-platform.js';

export * from './account-scope.js';

export class AccountRepository<Scope extends AccountScope = AccountScope> {
  readonly scope: Scope;
  readonly scopeKey: string;
  private readonly vault: CredentialVault;
  private readonly persistence: AccountPersistenceAdapter;
  private readonly now: () => number;
  private snapshot: AccountStoreSnapshot;
  private deferredSwitch: DeferredSwitchState | null = null;
  private switching = false;

  constructor(options: {
    scope: Scope;
    vault: CredentialVault;
    persistence?: AccountPersistenceAdapter;
    now?: () => number;
  }) {
    this.scope = options.scope;
    this.scopeKey = scopeKeyFor(options.scope);
    this.vault = options.vault;
    this.persistence = options.persistence ?? new InMemoryAccountPersistence();
    this.now = options.now ?? (() => Date.now());
    this.snapshot = this.persistence.load(this.scopeKey) ?? {
      scopeKey: this.scopeKey,
      activeId: '',
      lastSwitchAtMs: 0,
      quarantinedRefreshHashes: [],
      accounts: [],
    };
  }

  private persist(): void {
    this.persistence.save(this.scopeKey, this.snapshot);
  }

  listPublic(): PublicAccountRecord[] {
    return this.snapshot.accounts.map(toPublicAccount);
  }

  getActive(): PublicAccountRecord | null {
    const found = this.snapshot.accounts.find((a) => a.id === this.snapshot.activeId);
    return found ? toPublicAccount(found) : null;
  }

  getDeferredSwitch(): DeferredSwitchState | null {
    return this.deferredSwitch ? { ...this.deferredSwitch } : null;
  }

  upsertAccount(input: {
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
  }): PublicAccountRecord {
    const email = normalizeEmail(input.email);
    if (!email) throw createCodedError('INVALID_EMAIL', 'Valid account email is required');
    const ts = this.now();
    const existing = input.id
      ? this.snapshot.accounts.find((a) => a.id === input.id)
      : this.snapshot.accounts.find((a) => a.email === email);

    if (existing) {
      existing.email = email;
      if (input.name !== undefined) existing.name = input.name.slice(0, 80);
      if (input.alias !== undefined) existing.alias = input.alias.slice(0, 40);
      if (input.note !== undefined) existing.note = input.note.slice(0, 2000);
      if (input.group !== undefined) existing.group = input.group.slice(0, 80);
      if (input.tags !== undefined) existing.tags = input.tags.slice(0, 32).map((t) => t.slice(0, 80));
      if (input.tier !== undefined) existing.tier = input.tier;
      if (input.groups !== undefined) {
        existing.groups = structuredClone(input.groups);
        existing.syncedAtMs = ts;
      }
      if (input.availableModels !== undefined) existing.availableModels = [...input.availableModels];
      if (input.disabled !== undefined) existing.disabled = input.disabled;
      existing.updatedAtMs = ts;
      this.persist();
      return toPublicAccount(existing);
    }

    const id = input.id && ACCOUNT_ID_RE.test(input.id) ? input.id : `acc_${randomBytes(6).toString('hex')}`;
    const created: AccountRecord = {
      id,
      email,
      name: (input.name || email.split('@')[0] || 'Account').slice(0, 80),
      alias: (input.alias || '').slice(0, 40),
      note: (input.note || '').slice(0, 2000),
      group: (input.group || '').slice(0, 80),
      tags: (input.tags || []).slice(0, 32).map((t) => t.slice(0, 80)),
      tier: input.tier,
      groups: structuredClone(input.groups || []),
      availableModels: [...(input.availableModels || [])],
      hasCredential: false,
      disabled: Boolean(input.disabled),
      quarantined: false,
      credHash: '',
      refreshHash: '',
      syncedAtMs: input.groups?.length ? ts : null,
      lastUsedAtMs: 0,
      createdAtMs: ts,
      updatedAtMs: ts,
    };
    this.snapshot.accounts.push(created);
    this.persist();
    return toPublicAccount(created);
  }

  async storeCredential(accountId: string, credentialPayload: Buffer | string): Promise<{ ok: boolean; error?: string }> {
    const account = this.snapshot.accounts.find((a) => a.id === accountId);
    if (!account) throw createCodedError('ACCOUNT_NOT_FOUND', 'Account not found');
    const target = vaultTargetForAccount(this.scope, accountId);
    const writeRes = await this.vault.write(target, credentialPayload);
    if (!writeRes.ok) return { ok: false, error: writeRes.error || 'Vault write failed' };

    const meta = await this.vault.inspect(target);
    if (meta.emailConflict || (meta.email && account.email && meta.email !== account.email)) {
      this.quarantineAccount(account.id, 'chimera-credential', meta.hash, meta.refreshHash);
      return { ok: false, error: 'Credential email does not match account slot; quarantined' };
    }
    account.hasCredential = true;
    account.credHash = meta.hash;
    account.refreshHash = meta.refreshHash;
    account.quarantined = false;
    account.quarantineReason = undefined;
    account.invalidCredHash = undefined;
    account.invalidRefreshHash = undefined;
    account.updatedAtMs = this.now();
    this.persist();
    return { ok: true };
  }

  /**
   * Safely snapshots the active OS vault credential into a managed vault slot without logging secrets.
   */
  async captureCurrentAccount(
    labelOrOptions?: string | CaptureCurrentAccountOptions,
  ): Promise<{ ok: boolean; account?: PublicAccountRecord; error?: string }> {
    const opts: CaptureCurrentAccountOptions = typeof labelOrOptions === 'string'
      ? { label: labelOrOptions }
      : (labelOrOptions ?? {});
    const activeTarget = activeTargetForScope(this.scope);
    const activeSecret = await this.vault.read(activeTarget);
    if (!activeSecret || activeSecret.byteLength === 0) {
      return { ok: false, error: 'No active credential found in OS vault for this scope' };
    }
    try {
      const meta = extractCredentialMeta(activeSecret);
      if (meta.emailConflict) {
        return { ok: false, error: 'Active OS credential contains conflicting email claims' };
      }
      const email = meta.email || normalizeEmail(opts.email);
      if (!email) {
        return { ok: false, error: 'Unable to detect email from active OS credential; provide an explicit email' };
      }
      const alias = (opts.label ?? opts.alias)?.trim();
      const pub = this.upsertAccount({
        email,
        name: opts.name,
        ...(alias ? { alias } : {}),
        tier: opts.tier,
        groups: opts.groups,
        availableModels: opts.availableModels,
      });
      const stored = await this.storeCredential(pub.id, activeSecret);
      if (!stored.ok) return { ok: false, error: stored.error };
      const record = this.snapshot.accounts.find((a) => a.id === pub.id);
      if (record) {
        const ts = this.now();
        this.snapshot.activeId = record.id;
        record.lastUsedAtMs = ts;
        record.updatedAtMs = ts;
        this.persist();
        return { ok: true, account: toPublicAccount(record) };
      }
      return { ok: true, account: pub };
    } finally {
      zeroBuffer(activeSecret);
    }
  }

  quarantineAccount(accountId: string, reason: string, credHash = '', refreshHash = ''): void {
    const account = this.snapshot.accounts.find((a) => a.id === accountId);
    if (!account) return;
    account.quarantined = true;
    account.quarantineReason = reason;
    if (credHash) account.invalidCredHash = credHash;
    const effectiveRefresh = refreshHash || account.refreshHash;
    if (effectiveRefresh) {
      account.invalidRefreshHash = effectiveRefresh;
      if (!this.snapshot.quarantinedRefreshHashes.includes(effectiveRefresh)) {
        this.snapshot.quarantinedRefreshHashes.push(effectiveRefresh);
      }
    }
    account.updatedAtMs = this.now();
    this.persist();
  }

  async removeAccount(accountId: string): Promise<boolean> {
    const idx = this.snapshot.accounts.findIndex((a) => a.id === accountId);
    if (idx < 0) return false;
    await this.vault.remove(vaultTargetForAccount(this.scope, accountId));
    this.snapshot.accounts.splice(idx, 1);
    if (this.snapshot.activeId === accountId) this.snapshot.activeId = '';
    if (this.deferredSwitch?.targetAccountId === accountId) this.deferredSwitch = null;
    this.persist();
    return true;
  }

  requestDeferredSwitch(targetAccountId: string, reason = 'manual'): DeferredSwitchState {
    const target = this.snapshot.accounts.find((a) => a.id === targetAccountId);
    if (!target) throw createCodedError('ACCOUNT_NOT_FOUND', 'Target account not found');
    if (target.disabled || target.quarantined || !target.hasCredential) {
      throw createCodedError('ACCOUNT_UNAVAILABLE', 'Target account is disabled, quarantined, or missing credentials');
    }
    this.deferredSwitch = {
      pending: true,
      targetAccountId: target.id,
      scopeKey: this.scopeKey,
      requestedAtMs: this.now(),
      reason,
      expectedHash: target.credHash || undefined,
    };
    return { ...this.deferredSwitch };
  }

  cancelDeferredSwitch(): boolean {
    if (!this.deferredSwitch) return false;
    this.deferredSwitch = null;
    return true;
  }

  async executeDeferredSwitch(hooks: SwitchExecutionHooks = {}): Promise<{ switched: boolean; active: PublicAccountRecord | null; error?: string }> {
    if (!this.deferredSwitch || !this.deferredSwitch.pending) {
      return { switched: false, active: this.getActive() };
    }
    if (this.switching) {
      throw createCodedError('SWITCH_IN_PROGRESS', 'Another account switch is already running');
    }
    const plan = this.deferredSwitch;
    const target = this.snapshot.accounts.find((a) => a.id === plan.targetAccountId);
    if (!target || target.quarantined || target.disabled || !target.hasCredential) {
      this.deferredSwitch = null;
      return { switched: false, active: this.getActive(), error: 'Target account no longer eligible' };
    }

    this.switching = true;
    const activeTarget = activeTargetForScope(this.scope);
    const slotTarget = vaultTargetForAccount(this.scope, target.id);
    let previousActiveSecret: Buffer | null = null;
    let targetSecret: Buffer | null = null;
    const prevActiveId = this.snapshot.activeId;
    const prevLastSwitch = this.snapshot.lastSwitchAtMs;
    let mutatedState = false;

    try {
      previousActiveSecret = await this.vault.read(activeTarget);
      targetSecret = await this.vault.read(slotTarget);
      if (!targetSecret) {
        this.quarantineAccount(target.id, 'missing-vault-secret', target.credHash, target.refreshHash);
        this.deferredSwitch = null;
        return { switched: false, active: this.getActive(), error: 'Stored credential missing from vault' };
      }
      const meta = await this.vault.inspect(slotTarget);
      if (meta.emailConflict || (meta.email && target.email && meta.email !== target.email)) {
        this.quarantineAccount(target.id, 'email-mismatch', meta.hash, meta.refreshHash);
        this.deferredSwitch = null;
        return { switched: false, active: this.getActive(), error: 'Credential verification failed; slot quarantined' };
      }

      const pub = toPublicAccount(target);
      await hooks.onBeforeApply?.(pub, this.scope);
      const writeRes = await this.vault.write(activeTarget, targetSecret);
      if (!writeRes.ok) {
        return { switched: false, active: this.getActive(), error: writeRes.error || 'Failed to apply active credential' };
      }

      const ts = this.now();
      this.snapshot.activeId = target.id; this.snapshot.lastSwitchAtMs = ts;
      target.lastUsedAtMs = ts; target.updatedAtMs = ts;
      this.deferredSwitch = null; mutatedState = true;
      this.persist();
      await hooks.onAfterApply?.(pub, this.scope);
      return { switched: true, active: toPublicAccount(target) };
    } catch (err) {
      if (previousActiveSecret) await this.vault.write(activeTarget, previousActiveSecret).catch(() => {});
      if (mutatedState) { this.snapshot.activeId = prevActiveId; this.snapshot.lastSwitchAtMs = prevLastSwitch; this.persist(); }
      throw err;
    } finally {
      zeroBuffer(previousActiveSecret);
      zeroBuffer(targetSecret);
      this.switching = false;
    }
  }

  chooseAutoSwitchCandidate(depletedGroupKey = '', options: AutoSwitchOptions = {}): PublicAccountRecord | null {
    const quarantinedSet = new Set<string>([
      ...this.snapshot.quarantinedRefreshHashes,
      ...(options.quarantinedRefreshHashes ?? []),
    ]);
    const candidate = selectAutoSwitchCandidate(
      this.snapshot.accounts,
      this.snapshot.activeId,
      depletedGroupKey,
      this.now(),
      {
        ...options,
        cooldownMs: options.cooldownMs ?? AUTO_SWITCH_COOLDOWN_MS,
        lastSwitchAtMs: options.lastSwitchAtMs ?? this.snapshot.lastSwitchAtMs,
        quarantinedRefreshHashes: quarantinedSet,
      },
    );
    return candidate ? toPublicAccount(candidate) : null;
  }
}
