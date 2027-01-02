import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, win32 as win32Path } from 'node:path';
import { createCodedError, resolveEffectiveOasisHome, zeroBuffer } from '../shared/security.js';
import { MemoryCredentialVault, SshRemoteEnvelopeVault } from './ssh-envelope-vault.js';
import type { CredentialMeta, CredentialVault, VaultAdapterKind, VaultCapability, VaultWriteResult } from './types.js';
import {
  buildMacKeychainReadScript,
  buildMacKeychainWriteScript,
  buildWindowsCredmanScript,
  extractCredentialMeta,
  hasBinarySync,
  runVaultCommand,
  splitPosixTarget,
  type SpawnShellResult,
} from './vault-platform.js';

export { MemoryCredentialVault, SshRemoteEnvelopeVault } from './ssh-envelope-vault.js';

const MAC_UNAVAILABLE_RE = /-25308|-25293|interaction not allowed|keychain.*locked/i;
const LINUX_UNAVAILABLE_RE = /cannot autolaunch d-bus|org\.freedesktop\.secrets|no such interface|cannot connect to|dbus|keyring.*locked|serviceunknown/i;

export type CommandRunner = (
  command: string,
  args: string[],
  options?: { input?: string | Buffer; timeout?: number; env?: NodeJS.ProcessEnv },
) => Promise<SpawnShellResult>;

export interface CredentialVaultOptions {
  adapter?: VaultAdapterKind;
  platform?: NodeJS.Platform;
  isWsl?: boolean;
  wslPowerShellExe?: string;
  envelopeDir?: string;
  backingVault?: CredentialVault;
  runCommand?: CommandRunner;
  env?: NodeJS.ProcessEnv;
}

function hashBuf(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

export class DarwinKeychainVault implements CredentialVault {
  readonly kind: VaultAdapterKind = 'darwin-keychain';
  private readonly run: CommandRunner;

  constructor(runCommand: CommandRunner = runVaultCommand) {
    this.run = runCommand;
  }

  capability(): VaultCapability {
    const supported = process.platform === 'darwin' || existsSync('/usr/bin/security');
    return { adapter: this.kind, supported, available: supported };
  }

  async read(target: string): Promise<Buffer | null> {
    const { service, account } = splitPosixTarget(target);
    const res = await this.run('/usr/bin/security', ['find-generic-password', '-s', service, '-a', account, '-w']);
    if (res.status === 44 && !res.error) return null;
    if (res.status !== 0 || res.error) {
      throw createCodedError((res.error as { code?: string } | undefined)?.code || 'VAULT_READ_ERROR', res.error?.message || res.stderr.trim() || 'Failed to read macOS Keychain item');
    }
    const raw = res.stdout.toString('utf8').replace(/\r?\n$/, '');
    if (/^[0-9a-fA-F]+$/.test(raw) && raw.length % 2 === 0 && raw.length >= 2) {
      const maybe = Buffer.from(raw, 'hex');
      const decoded = maybe.toString('utf8');
      const hasRawControl = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(decoded);
      const isJsonObj = decoded.trimStart().startsWith('{') && decoded.trimEnd().endsWith('}');
      if (!hasRawControl && Buffer.from(decoded, 'utf8').equals(maybe) && (isJsonObj || /[^\x00-\x7f]|[\r\n\t]/.test(decoded))) {
        return maybe;
      }
      if (hasRawControl && this.run === runVaultCommand && process.platform === 'darwin') {
        const jxa = await this.run('/usr/bin/osascript', ['-l', 'JavaScript'], { input: buildMacKeychainReadScript(service, account), timeout: 4000 });
        if (jxa.status === 0 && !jxa.error) return Buffer.from(jxa.stdout.toString('utf8').trim(), 'base64');
      }
    }
    return Buffer.from(raw, 'utf8');
  }

  async write(target: string, secret: Buffer | string): Promise<VaultWriteResult> {
    const { service, account } = splitPosixTarget(target);
    const buf = Buffer.isBuffer(secret) ? Buffer.from(secret) : Buffer.from(secret, 'utf8');
    const hash = hashBuf(buf);
    const secretText = buf.toString('utf8');
    const cmdPrefix = `add-generic-password -U -s ${JSON.stringify(service)} -a ${JSON.stringify(account)} -X `;
    const hexCmdBytes = Buffer.byteLength(cmdPrefix, 'utf8') + buf.length * 2 + 1;
    const singleQuoteSafe = /^[\x20-\x7e]+$/.test(secretText) && !secretText.includes("'") && !secretText.includes('\\');
    const rawCmd = singleQuoteSafe
      ? `add-generic-password -U -s ${JSON.stringify(service)} -a ${JSON.stringify(account)} -w '${secretText}'\n`
      : '';

    let res: SpawnShellResult;
    if (hexCmdBytes < 3800) {
      const hex = buf.toString('hex');
      zeroBuffer(buf);
      res = await this.run('/usr/bin/security', ['-i'], { input: `${cmdPrefix}${hex}\n`, timeout: 8000 });
    } else if (rawCmd && Buffer.byteLength(rawCmd, 'utf8') < 3800) {
      zeroBuffer(buf);
      res = await this.run('/usr/bin/security', ['-i'], { input: rawCmd, timeout: 8000 });
    } else {
      const b64 = buf.toString('base64');
      zeroBuffer(buf);
      const script = buildMacKeychainWriteScript(service, account, b64);
      res = await this.run('/usr/bin/osascript', ['-l', 'JavaScript'], { input: script, timeout: 8000 });
    }

    if (res.status !== 0) {
      return { ok: false, unavailable: MAC_UNAVAILABLE_RE.test(res.stderr || ''), error: 'Failed to write macOS Keychain item' };
    }
    return { ok: true, unavailable: false, hash };
  }

  async remove(target: string): Promise<boolean> {
    const { service, account } = splitPosixTarget(target);
    const res = await this.run('/usr/bin/security', ['delete-generic-password', '-s', service, '-a', account]);
    return res.status === 0;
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

function resolveWinPowerShellExe(env: NodeJS.ProcessEnv = process.env): string {
  return win32Path.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

export class Win32CredmanVault implements CredentialVault {
  readonly kind: VaultAdapterKind;
  private readonly run: CommandRunner;
  private readonly psExe: string;

  constructor(kind: 'win32-credman' | 'wsl-wincred' = 'win32-credman', psExe = resolveWinPowerShellExe(), runCommand: CommandRunner = runVaultCommand) {
    this.kind = kind;
    this.psExe = psExe;
    this.run = runCommand;
  }

  capability(): VaultCapability {
    const supported = this.kind === 'wsl-wincred' || process.platform === 'win32';
    return { adapter: this.kind, supported, available: supported };
  }

  private encodePs(action: 'read' | 'write' | 'delete'): string {
    return Buffer.from(buildWindowsCredmanScript(action), 'utf16le').toString('base64');
  }

  private assertSafeTarget(target: string): string {
    if (!target || /[\r\n\x00]/.test(target)) {
      throw createCodedError('INVALID_TARGET', 'Vault target cannot be empty or contain control characters');
    }
    return target;
  }

  async read(target: string): Promise<Buffer | null> {
    const safeTarget = this.assertSafeTarget(target);
    const res = await this.run(
      this.psExe,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', this.encodePs('read')],
      { input: `${safeTarget}\n`, timeout: 8000 },
    );
    if (res.status === 3 && !res.error) return null;
    if (res.status !== 0 || res.error) {
      throw createCodedError((res.error as { code?: string } | undefined)?.code || 'VAULT_READ_ERROR', res.error?.message || res.stderr.trim() || 'Failed to read DPAPI credential');
    }
    const b64 = res.stdout.toString('utf8').trim();
    return b64 ? Buffer.from(b64, 'base64') : null;
  }

  async write(target: string, secret: Buffer | string): Promise<VaultWriteResult> {
    const safeTarget = this.assertSafeTarget(target);
    const buf = Buffer.isBuffer(secret) ? Buffer.from(secret) : Buffer.from(secret, 'utf8');
    const hash = hashBuf(buf);
    const b64 = buf.toString('base64');
    zeroBuffer(buf);
    const res = await this.run(
      this.psExe,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', this.encodePs('write')],
      { input: `${safeTarget}\n${b64}\n`, timeout: 8000 },
    );
    if (res.status !== 0) {
      return { ok: false, unavailable: Boolean(res.error), error: 'Failed to store DPAPI credential' };
    }
    return { ok: true, unavailable: false, hash };
  }

  async remove(target: string): Promise<boolean> {
    const safeTarget = this.assertSafeTarget(target);
    const res = await this.run(
      this.psExe,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', this.encodePs('delete')],
      { input: `${safeTarget}\n`, timeout: 8000 },
    );
    return res.status === 0;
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

export class LinuxSecretServiceVault implements CredentialVault {
  readonly kind: VaultAdapterKind = 'linux-secret-service';
  private readonly run: CommandRunner;
  private readonly env: NodeJS.ProcessEnv;

  constructor(runCommand: CommandRunner = runVaultCommand, env: NodeJS.ProcessEnv = process.env) {
    this.run = runCommand;
    this.env = env;
  }

  capability(): VaultCapability {
    const supported = process.platform === 'linux' && hasBinarySync('secret-tool', ['--version']);
    const uid = typeof process.getuid === 'function' ? process.getuid() : -1;
    const xdgBus = this.env.XDG_RUNTIME_DIR ? join(this.env.XDG_RUNTIME_DIR, 'bus') : '';
    const hasBus = Boolean(this.env.DBUS_SESSION_BUS_ADDRESS || (xdgBus && existsSync(xdgBus)) || (uid >= 0 && existsSync(`/run/user/${uid}/bus`)));
    return { adapter: this.kind, supported, available: supported && hasBus };
  }

  async read(target: string): Promise<Buffer | null> {
    const { service, account } = splitPosixTarget(target);
    const res = await this.run('secret-tool', ['lookup', 'service', service, 'username', account]);
    if (res.error || (res.status !== 0 && !(res.status === 1 && !res.stderr.trim()))) {
      throw createCodedError((res.error as { code?: string } | undefined)?.code || 'VAULT_READ_ERROR', res.error?.message || res.stderr.trim() || 'Failed to read secret via secret-tool');
    }
    if (res.stdout.length === 0) return null;
    return Buffer.from(res.stdout);
  }

  async write(target: string, secret: Buffer | string): Promise<VaultWriteResult> {
    const { service, account } = splitPosixTarget(target);
    const buf = Buffer.isBuffer(secret) ? Buffer.from(secret) : Buffer.from(secret, 'utf8');
    const hash = hashBuf(buf);
    const res = await this.run('secret-tool', ['store', `--label=${service}:${account}`, 'service', service, 'username', account], {
      input: buf,
      timeout: 8000,
    });
    zeroBuffer(buf);
    if (res.status !== 0) {
      return { ok: false, unavailable: LINUX_UNAVAILABLE_RE.test(res.stderr || '') || Boolean(res.error), error: 'Failed to store secret via secret-tool' };
    }
    return { ok: true, unavailable: false, hash };
  }

  async remove(target: string): Promise<boolean> {
    const { service, account } = splitPosixTarget(target);
    const res = await this.run('secret-tool', ['clear', 'service', service, 'username', account]);
    return res.status === 0;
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

export function createCredentialVault(options: CredentialVaultOptions = {}): CredentialVault {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const isWsl = options.isWsl ?? Boolean(platform === 'linux' && (env.WSL_DISTRO_NAME || env.WSL_INTEROP));
  const envRequestedMemory = (env.AGY_OASIS_VAULT || '').trim().toLowerCase() === 'memory';
  const adapter = options.adapter
    ?? (envRequestedMemory
      ? 'memory'
      : platform === 'darwin'
        ? 'darwin-keychain'
        : platform === 'win32'
          ? 'win32-credman'
          : isWsl
            ? 'wsl-wincred'
            : 'linux-secret-service');

  switch (adapter) {
    case 'darwin-keychain':
      return new DarwinKeychainVault(options.runCommand);
    case 'win32-credman':
      return new Win32CredmanVault('win32-credman', resolveWinPowerShellExe(env), options.runCommand);
    case 'wsl-wincred': {
      const defaultWslPs = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
      let wslPs = options.wslPowerShellExe || '';
      if (!wslPs) {
        if (existsSync(defaultWslPs)) {
          wslPs = defaultWslPs;
        } else {
          for (const dir of (env.PATH || '').split(':')) {
            const cand = join(dir.trim(), 'powershell.exe');
            if (/^\/(?:mnt\/)?[a-z]\/windows\/system32\/windowspowershell\/v1\.0\/powershell\.exe$/i.test(cand) && existsSync(cand)) {
              wslPs = cand;
              break;
            }
          }
          if (!wslPs) wslPs = defaultWslPs;
        }
      }
      return new Win32CredmanVault('wsl-wincred', wslPs, options.runCommand);
    }
    case 'linux-secret-service':
      return new LinuxSecretServiceVault(options.runCommand, env);
    case 'ssh-remote-envelope': {
      const dir = options.envelopeDir || join(resolveEffectiveOasisHome(env), 'ssh-envelopes');
      const backing = options.backingVault ?? createCredentialVault({ ...options, env, adapter: undefined });
      return new SshRemoteEnvelopeVault(dir, backing);
    }
    case 'memory':
      return new MemoryCredentialVault();
  }
}
