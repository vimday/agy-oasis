import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { createCodedError, zeroBuffer } from '../shared/security.js';
import type { CredentialMeta, CredentialVault, VaultAdapterKind, VaultCapability, VaultWriteResult } from './types.js';
import { extractCredentialMeta, readSshEnvelopeFile, removeSshEnvelopeFile, writeSshEnvelopeFile } from './vault-platform.js';

function hashBuf(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

export class MemoryCredentialVault implements CredentialVault {
  readonly kind: VaultAdapterKind = 'memory';
  private readonly store = new Map<string, Buffer>();

  capability(): VaultCapability {
    return { adapter: this.kind, supported: true, available: true };
  }

  async read(target: string): Promise<Buffer | null> {
    const val = this.store.get(target);
    return val ? Buffer.from(val) : null;
  }

  async write(target: string, secret: Buffer | string): Promise<VaultWriteResult> {
    const buf = Buffer.isBuffer(secret) ? Buffer.from(secret) : Buffer.from(secret, 'utf8');
    const hash = hashBuf(buf);
    const prev = this.store.get(target);
    if (prev) zeroBuffer(prev);
    this.store.set(target, buf);
    return { ok: true, unavailable: false, hash };
  }

  async remove(target: string): Promise<boolean> {
    const prev = this.store.get(target);
    if (!prev) return false;
    zeroBuffer(prev);
    return this.store.delete(target);
  }

  async inspect(target: string): Promise<CredentialMeta> {
    const buf = this.store.get(target);
    if (!buf) return { exists: false, hash: '', email: '', refreshHash: '' };
    return extractCredentialMeta(buf);
  }

  clear(): void {
    for (const buf of this.store.values()) zeroBuffer(buf);
    this.store.clear();
  }
}

export class SshRemoteEnvelopeVault implements CredentialVault {
  readonly kind: VaultAdapterKind = 'ssh-remote-envelope';
  private readonly envelopeDir: string;
  private readonly backing: CredentialVault;
  private readonly keyTarget: string;
  private keyMutex: Promise<void> = Promise.resolve();

  constructor(envelopeDir: string, backingVault: CredentialVault, keyTarget = 'agy-oasis-secret:ssh-envelope-master') {
    this.envelopeDir = envelopeDir;
    this.backing = backingVault;
    this.keyTarget = keyTarget;
  }

  capability(): VaultCapability {
    const cap = this.backing.capability();
    return { adapter: this.kind, supported: cap.supported, available: cap.available, reason: cap.reason };
  }

  private async readKey(): Promise<Buffer | null> {
    const existing = await this.backing.read(this.keyTarget);
    if (!existing) return null;
    if (existing.length === 32) return existing;
    const parsed = Buffer.from(existing.toString('utf8').trim(), 'hex');
    zeroBuffer(existing);
    if (parsed.length === 32) return parsed;
    zeroBuffer(parsed);
    return null;
  }

  private async ensureKey(): Promise<Buffer> {
    const prev = this.keyMutex;
    let release!: () => void;
    this.keyMutex = new Promise<void>((r) => { release = r; });
    await prev;
    try {
      const existing = await this.readKey();
      if (existing) return existing;
      try {
        if (readdirSync(this.envelopeDir).some((name) => name.endsWith('.env'))) {
          throw createCodedError('VAULT_MASTER_KEY_MISSING', 'Refusing to overwrite SSH envelope master key while encrypted envelopes exist');
        }
      } catch (err) {
        if ((err as NodeJS.ErrnoException | null)?.code !== 'ENOENT') throw err;
      }
      const key = randomBytes(32);
      const writeRes = await this.backing.write(this.keyTarget, key.toString('hex'));
      if (!writeRes.ok) {
        zeroBuffer(key);
        throw new Error(writeRes.error || 'Unable to persist SSH envelope master key');
      }
      return key;
    } finally {
      release();
    }
  }

  private static readonly V2_MAGIC = Buffer.from('OEV2', 'ascii');

  private encryptV2(key: Buffer, target: string, plain: Buffer): Buffer {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(target, 'utf8'));
    const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([SshRemoteEnvelopeVault.V2_MAGIC, iv, cipher.getAuthTag(), enc]);
  }

  async read(target: string): Promise<Buffer | null> {
    const raw = readSshEnvelopeFile(this.envelopeDir, target);
    if (!raw || raw.length < 28) return null;
    const key = await this.readKey();
    if (!key) return null;
    const isV2 = raw.length >= 32 && raw.subarray(0, 4).equals(SshRemoteEnvelopeVault.V2_MAGIC);
    const offset = isV2 ? 4 : 0;
    const iv = raw.subarray(offset, offset + 12);
    const tag = raw.subarray(offset + 12, offset + 28);
    const ciphertext = raw.subarray(offset + 28);
    const decrypt = (withAad: boolean) => {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      if (withAad) decipher.setAAD(Buffer.from(target, 'utf8'));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    };
    try {
      if (isV2) return decrypt(true);
      let plain: Buffer;
      try { plain = decrypt(true); }
      catch { plain = decrypt(false); }
      // Auto-upgrade legacy unversioned blob to strict AAD-bound v2 format only if unmodified since initial read.
      try {
        const latest = readSshEnvelopeFile(this.envelopeDir, target);
        if (latest && latest.equals(raw)) writeSshEnvelopeFile(this.envelopeDir, target, this.encryptV2(key, target, plain));
      } catch {}
      return plain;
    } catch {
      return null;
    } finally {
      zeroBuffer(key);
    }
  }

  async write(target: string, secret: Buffer | string): Promise<VaultWriteResult> {
    const plain = Buffer.isBuffer(secret) ? Buffer.from(secret) : Buffer.from(secret, 'utf8');
    const hash = hashBuf(plain);
    const key = await this.ensureKey();
    try {
      writeSshEnvelopeFile(this.envelopeDir, target, this.encryptV2(key, target, plain));
      return { ok: true, unavailable: false, hash };
    } catch (err) {
      return { ok: false, unavailable: false, error: err instanceof Error ? err.message : 'SSH envelope write failed' };
    } finally {
      zeroBuffer(plain);
      zeroBuffer(key);
    }
  }

  async remove(target: string): Promise<boolean> {
    return removeSshEnvelopeFile(this.envelopeDir, target);
  }

  async inspect(target: string): Promise<CredentialMeta> {
    const buf = await this.read(target);
    if (!buf) return { exists: false, hash: '', email: '', refreshHash: '' };
    try {
      return extractCredentialMeta(buf);
    } finally {
      zeroBuffer(buf);
    }
  }
}
