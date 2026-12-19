export type AccountScope = 'local' | { readonly sshHost: string; readonly configFile?: string };

export type VaultAdapterKind =
  | 'darwin-keychain'
  | 'win32-credman'
  | 'wsl-wincred'
  | 'linux-secret-service'
  | 'ssh-remote-envelope'
  | 'memory';

export interface AccountTier {
  id: string;
  name: string;
  description?: string;
  multiplier?: number;
}

export interface AccountQuotaBucket {
  bucketId: string;
  window?: '5h' | 'weekly';
  remainingFraction: number | null;
  resetTimeMs: number | null;
  description?: string;
  disabled?: boolean;
}

export interface AccountQuotaGroup {
  key?: string;
  displayName: string;
  buckets: AccountQuotaBucket[];
}

export interface AccountRecord {
  id: string;
  email: string;
  name: string;
  alias: string;
  note: string;
  group: string;
  tags: string[];
  avatarUrl?: string;
  tier?: AccountTier;
  groups: AccountQuotaGroup[];
  availableModels: string[];
  hasCredential: boolean;
  disabled: boolean;
  quarantined: boolean;
  quarantineReason?: string;
  credHash: string;
  refreshHash: string;
  invalidCredHash?: string;
  invalidRefreshHash?: string;
  syncedAtMs: number | null;
  lastUsedAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type PublicAccountRecord = Omit<
  AccountRecord,
  'credHash' | 'refreshHash' | 'invalidCredHash' | 'invalidRefreshHash'
>;

export interface CredentialMeta {
  exists: boolean;
  hash: string;
  email: string;
  emailSource?: 'direct' | 'unverified-jwt';
  emailConflict?: boolean;
  refreshHash: string;
  unavailable?: boolean;
  error?: string;
}

export interface VaultWriteResult {
  ok: boolean;
  unavailable: boolean;
  hash?: string;
  error?: string;
}

export interface VaultCapability {
  adapter: VaultAdapterKind;
  supported: boolean;
  available: boolean;
  reason?: string;
}

export interface CredentialVault {
  readonly kind: VaultAdapterKind;
  capability(): VaultCapability;
  read(target: string): Promise<Buffer | null>;
  write(target: string, secret: Buffer | string): Promise<VaultWriteResult>;
  remove(target: string): Promise<boolean>;
  inspect(target: string): Promise<CredentialMeta>;
}

export interface DeferredSwitchState {
  pending: boolean;
  targetAccountId: string;
  scopeKey: string;
  requestedAtMs: number;
  reason: string;
  expectedHash?: string;
}

export type AutoSwitchQuotaGroupMode = 'any' | 'active' | 'gemini' | 'claude';

export interface AutoSwitchCandidateRank {
  account: AccountRecord;
  score5h: number;
  scoreWeekly: number;
  activeWeeklyReady: boolean;
  lastUsedAtMs: number;
}

export interface AutoSwitchOptions {
  activeModel?: string;
  autoSwitchQuotaGroup?: AutoSwitchQuotaGroupMode;
  minFraction?: number;
  cooldownMs?: number;
  lastSwitchAtMs?: number;
  quarantinedRefreshHashes?: ReadonlySet<string>;
}
