import { createCodedError, zeroBuffer } from '../shared/security.js';
import {
  activeTargetForScope,
  applyAccountUpsert,
  InMemoryAccountPersistence,
  normalizeDeferredSwitch,
  scopeKeyFor,
  toPublicAccount,
  vaultTargetForAccount,
  type AccountPersistenceAdapter,
  type AccountStoreSnapshot,
  type AccountUpsertInput,
  type CaptureCurrentAccountOptions,
  type SwitchExecutionHooks,
} from './account-scope.js';
import { AUTO_SWITCH_COOLDOWN_MS, selectAutoSwitchCandidate } from './auto-switch.js';
import type {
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
    const loaded = this.persistence.load(this.scopeKey);
    this.snapshot = loaded
      ? {
          ...loaded,
          deferredSwitch: normalizeDeferredSwitch(loaded.deferredSwitch, this.scopeKey, loaded.accounts),
        }
      : {
          scopeKey: this.scopeKey,
          activeId: '',
          lastSwitchAtMs: 0,
          quarantinedRefreshHashes: [],
          accounts: [],
          deferredSwitch: null,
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
    return this.snapshot.deferredSwitch ? { ...this.snapshot.deferredSwitch } : null;
  }

  getPendingSwitchAccountId(): string | null {
    const ds = this.snapshot.deferredSwitch;
    return ds?.pending ? ds.targetAccountId : null;
  }

  upsertAccount(input: AccountUpsertInput): PublicAccountRecord {
    const record = applyAccountUpsert(this.snapshot.accounts, input, this.now());
    this.persist();
    return toPublicAccount(record);
  }

  async storeCredential(accountId: string, credentialPayload: Buffer | string): Promise<{ ok: boolean; error?: string }> {
    const account = this.snapshot.accounts.find((a) => a.id === accountId);
    if (!account) throw createCodedError('ACCOUNT_NOT_FOUND', 'Account not found');
    const preMeta = extractCredentialMeta(credentialPayload);
    if (preMeta.emailConflict || (preMeta.email && account.email && preMeta.email !== account.email)) {
      this.quarantineAccount(account.id, 'chimera-credential', preMeta.hash, preMeta.refreshHash);
      return { ok: false, error: 'Credential email does not match account slot; quarantined' };
    }
    const target = vaultTargetForAccount(this.scope, accountId);
    const writeRes = await this.vault.write(target, credentialPayload);
    if (!writeRes.ok) return { ok: false, error: writeRes.error || 'Vault write failed' };

    const inspected = await this.vault.inspect(target).catch(() => ({ exists: false, hash: '', email: '', refreshHash: '', emailConflict: false }));
    const meta = inspected.exists ? inspected : preMeta;
    if (meta.emailConflict || (meta.email && account.email && meta.email !== account.email)) {
      await this.vault.remove(target).catch(() => {});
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
    let activeSecret: Buffer | null;
    try {
      activeSecret = await this.vault.read(activeTarget);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to read active OS credential' };
    }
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
    if (this.snapshot.deferredSwitch?.targetAccountId === accountId) this.snapshot.deferredSwitch = null;
    this.persist();
    return true;
  }

  requestDeferredSwitch(targetAccountId: string, reason = 'manual'): DeferredSwitchState {
    const target = this.snapshot.accounts.find((a) => a.id === targetAccountId);
    if (!target) throw createCodedError('ACCOUNT_NOT_FOUND', 'Target account not found');
    if (target.disabled || target.quarantined || !target.hasCredential) {
      throw createCodedError('ACCOUNT_UNAVAILABLE', 'Target account is disabled, quarantined, or missing credentials');
    }
    this.snapshot.deferredSwitch = {
      pending: true,
      targetAccountId: target.id,
      scopeKey: this.scopeKey,
      requestedAtMs: this.now(),
      reason,
      expectedHash: target.credHash || undefined,
    };
    this.persist();
    return { ...this.snapshot.deferredSwitch };
  }

  cancelDeferredSwitch(): boolean {
    if (!this.snapshot.deferredSwitch) return false;
    this.snapshot.deferredSwitch = null;
    this.persist();
    return true;
  }

  async executeDeferredSwitch(hooks: SwitchExecutionHooks = {}): Promise<{
    switched: boolean;
    active: PublicAccountRecord | null;
    activeAccountId?: string | null;
    error?: string;
  }> {
    const plan = this.snapshot.deferredSwitch;
    if (!plan || !plan.pending) {
      return { switched: false, active: this.getActive(), activeAccountId: this.snapshot.activeId || null };
    }
    if (this.switching) {
      throw createCodedError('SWITCH_IN_PROGRESS', 'Another account switch is already running');
    }
    const target = this.snapshot.accounts.find((a) => a.id === plan.targetAccountId);
    if (!target || target.quarantined || target.disabled || !target.hasCredential) {
      this.snapshot.deferredSwitch = null;
      this.persist();
      return { switched: false, active: this.getActive(), activeAccountId: this.snapshot.activeId || null, error: 'Target account no longer eligible' };
    }

    this.switching = true;
    const activeTarget = activeTargetForScope(this.scope);
    const slotTarget = vaultTargetForAccount(this.scope, target.id);
    let previousActiveSecret: Buffer | null = null;
    let targetSecret: Buffer | null = null;
    const prevActiveId = this.snapshot.activeId;
    const prevLastSwitch = this.snapshot.lastSwitchAtMs;
    const prevDeferred: DeferredSwitchState = { ...plan };
    let mutatedState = false;

    try {
      previousActiveSecret = await this.vault.read(activeTarget);
      targetSecret = await this.vault.read(slotTarget);
      if (!targetSecret) {
        this.snapshot.deferredSwitch = null;
        this.quarantineAccount(target.id, 'missing-vault-secret', target.credHash, target.refreshHash);
        return { switched: false, active: this.getActive(), activeAccountId: this.snapshot.activeId || null, error: 'Stored credential missing from vault' };
      }
      const meta = extractCredentialMeta(targetSecret);
      if (plan.expectedHash && meta.hash && meta.hash !== plan.expectedHash) {
        this.snapshot.deferredSwitch = null;
        this.quarantineAccount(target.id, 'hash-mismatch', meta.hash, meta.refreshHash);
        return { switched: false, active: this.getActive(), activeAccountId: this.snapshot.activeId || null, error: 'Stored credential hash mismatch; slot quarantined' };
      }
      if (meta.emailConflict || (meta.email && target.email && meta.email !== target.email)) {
        this.snapshot.deferredSwitch = null;
        this.quarantineAccount(target.id, 'email-mismatch', meta.hash, meta.refreshHash);
        return { switched: false, active: this.getActive(), activeAccountId: this.snapshot.activeId || null, error: 'Credential verification failed; slot quarantined' };
      }

      const pub = toPublicAccount(target);
      await hooks.onBeforeApply?.(pub, this.scope);
      const writeRes = await this.vault.write(activeTarget, targetSecret);
      if (!writeRes.ok) {
        return { switched: false, active: this.getActive(), activeAccountId: this.snapshot.activeId || null, error: writeRes.error || 'Failed to apply active credential' };
      }

      const ts = this.now();
      this.snapshot.activeId = target.id;
      this.snapshot.lastSwitchAtMs = ts;
      target.lastUsedAtMs = ts;
      target.updatedAtMs = ts;
      this.snapshot.deferredSwitch = null;
      mutatedState = true;
      this.persist();
      await hooks.onCommitActiveAccountId?.(target.id, this.scope);
      await hooks.onAfterApply?.(pub, this.scope);
      return { switched: true, active: toPublicAccount(target), activeAccountId: target.id };
    } catch (err) {
      if (previousActiveSecret) await this.vault.write(activeTarget, previousActiveSecret).catch(() => {});
      if (mutatedState) {
        this.snapshot.activeId = prevActiveId;
        this.snapshot.lastSwitchAtMs = prevLastSwitch;
        this.snapshot.deferredSwitch = prevDeferred;
        this.persist();
      }
      throw err;
    } finally {
      zeroBuffer(previousActiveSecret);
      zeroBuffer(targetSecret);
      this.switching = false;
    }
  }

  chooseAutoSwitchCandidate(depletedGroupKey = '', options: AutoSwitchOptions = {}): PublicAccountRecord | null {
    if (this.getPendingSwitchAccountId()) return null;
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
