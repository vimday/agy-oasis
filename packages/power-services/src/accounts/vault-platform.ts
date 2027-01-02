import { spawn, spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { atomicWriteFileSync, createCodedError, hashSecretShort, readFileNoFollowBounded, zeroBuffer } from '../shared/security.js';
import type { CredentialMeta } from './types.js';

export const ACTIVE_SERVICE = 'gemini';
export const ACTIVE_USERNAME = 'antigravity';
export const VAULT_SERVICE = 'agy-oasis-account';
export const SSH_VAULT_SERVICE = 'agy-oasis-ssh-account';
export const SECRET_SERVICE = 'agy-oasis-secret';
export const MAX_SSH_ENVELOPE_BYTES = 256 * 1024;

const CRED_EMAIL_RE = /^[^\s@"\\]+@[^\s@"\\]+\.[^\s@"\\]+$/;
const GO_KEYRING_B64_PREFIX = 'go-keyring-base64:';
const BASE64_BODY_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const MAX_UNWRAP_DEPTH = 2;

export function normalizeEmail(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return CRED_EMAIL_RE.test(val) ? val : '';
}

export function extractJwtEmail(jwt: unknown): string {
  if (typeof jwt !== 'string') return '';
  const parts = jwt.split('.');
  if (parts.length < 2) return '';
  try {
    const payload = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const obj = JSON.parse(payload) as Record<string, unknown>;
    return normalizeEmail(obj.email);
  } catch {
    return '';
  }
}

function decodeStrictBase64(encoded: string): Buffer | null {
  const compact = encoded.replace(/\s+/g, '');
  if (!compact || !BASE64_BODY_RE.test(compact)) return null;
  const decoded = Buffer.from(compact, 'base64');
  return decoded.length ? decoded : null;
}

export function extractCredentialMeta(raw: Buffer | string | null | undefined, depth = 0, outerEmail = ''): CredentialMeta {
  if (!raw || depth > MAX_UNWRAP_DEPTH) {
    return { exists: false, hash: '', email: '', refreshHash: '' };
  }
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'utf8');
  const hash = createHash('sha256').update(buf).digest('hex');
  try {
    const trimmed = buf.toString('utf8').trim();
    if (trimmed.startsWith(GO_KEYRING_B64_PREFIX)) {
      if (depth >= MAX_UNWRAP_DEPTH) return { exists: true, hash, email: '', refreshHash: '' };
      const decoded = decodeStrictBase64(trimmed.slice(GO_KEYRING_B64_PREFIX.length));
      if (!decoded) return { exists: true, hash, email: '', refreshHash: '' };
      try {
        const inner = extractCredentialMeta(decoded, depth + 1, outerEmail);
        return { ...inner, exists: true, hash };
      } finally {
        zeroBuffer(decoded);
      }
    }
    if (!trimmed.startsWith('{')) return { exists: true, hash, email: '', refreshHash: '' };
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const tokenObj = parsed.token && typeof parsed.token === 'object' ? (parsed.token as Record<string, unknown>) : null;
    const direct = normalizeEmail(parsed.id_token_email);
    const jwtEmail = extractJwtEmail(parsed.id_token);
    const tokenJwtEmail = extractJwtEmail(tokenObj?.id_token);
    let emailConflict = [jwtEmail, tokenJwtEmail].some(
      (claim) => Boolean(claim) && ((Boolean(direct) && claim !== direct) || (Boolean(outerEmail) && claim !== outerEmail)),
    ) || Boolean(jwtEmail && tokenJwtEmail && jwtEmail !== tokenJwtEmail) || Boolean(direct && outerEmail && direct !== outerEmail);
    let email = direct;
    let emailSource: 'direct' | 'unverified-jwt' | undefined = direct ? 'direct' : undefined;
    if (!email) {
      const candidate = parsed.id_token == null ? tokenJwtEmail : jwtEmail;
      if (candidate) {
        email = candidate;
        emailSource = 'unverified-jwt';
      }
    }
    let refreshHash = hashSecretShort(
      String(tokenObj?.refresh_token ?? parsed.refresh_token ?? ''),
    );
    if (typeof parsed.token === 'string' && parsed.token && depth < MAX_UNWRAP_DEPTH) {
      const innerBuf = decodeStrictBase64(parsed.token);
      if (innerBuf) {
        try {
          const nested = extractCredentialMeta(innerBuf, depth + 1, outerEmail || email);
          emailConflict = emailConflict || nested.emailConflict === true || Boolean(email && nested.email && email !== nested.email);
          if (!email && nested.email) {
            email = nested.email;
            emailSource = nested.emailSource;
          }
          if (!refreshHash && nested.refreshHash) refreshHash = nested.refreshHash;
        } finally {
          zeroBuffer(innerBuf);
        }
      }
    }
    return {
      exists: true,
      hash,
      email: emailConflict ? '' : email,
      ...(emailSource && !emailConflict ? { emailSource } : {}),
      ...(emailConflict ? { emailConflict: true } : {}),
      refreshHash,
    };
  } catch {
    return { exists: true, hash, email: '', refreshHash: '' };
  }
}

export function splitPosixTarget(target: string): { service: string; account: string } {
  const idx = target.indexOf(':');
  if (idx <= 0 || idx === target.length - 1) {
    throw createCodedError('INVALID_TARGET', 'Vault target must be formatted as service:account');
  }
  const service = target.slice(0, idx);
  const account = target.slice(idx + 1);
  if (/[\x00-\x1f\x7f]/.test(service) || /[\x00-\x1f\x7f]/.test(account)) {
    throw createCodedError('INVALID_TARGET', 'Vault target contains control characters');
  }
  return { service, account };
}

export function buildMacKeychainReadScript(service: string, account: string): string {
  return [
    "ObjC.import('Foundation'); ObjC.import('Security'); ObjC.import('stdlib');",
    'try {',
    "  if (typeof ObjC.bindFunction === 'function') { ObjC.bindFunction('SecItemCopyMatching', ['int', ['id', 'void**']]); }",
    "  const toObj = v => (Boolean(v) && String(v) === '[object Ref]' && typeof ObjC.castRefToObject === 'function' ? ObjC.castRefToObject(v) : v);",
    `  const q = $.NSMutableDictionary.alloc.init;`,
    "  q.setObjectForKey(toObj($.kSecClassGenericPassword) || $('genp'), toObj($.kSecClass) || $('class'));",
    `  q.setObjectForKey($(${JSON.stringify(service)}), toObj($.kSecAttrService) || $('svce'));`,
    `  q.setObjectForKey($(${JSON.stringify(account)}), toObj($.kSecAttrAccount) || $('acct'));`,
    "  q.setObjectForKey(toObj($.kSecMatchLimitOne) || $('m_LimitOne'), toObj($.kSecMatchLimit) || $('m_Limit'));",
    "  q.setObjectForKey(toObj($.kCFBooleanTrue) || $(true), toObj($.kSecReturnData) || $('r_Data'));",
    '  const out = Ref(); const st = $.SecItemCopyMatching(q, out);',
    '  if (st === -25300) { $.exit(44); } if (st !== 0) { $.exit(1); }',
    '  const data = ObjC.castRefToObject(out[0]); if (!data || data.isNil()) { $.exit(44); }',
    '  $.NSFileHandle.fileHandleWithStandardOutput.writeData(data.base64EncodedDataWithOptions(0));',
    '} catch { $.exit(1); }',
  ].join('\n') + '\n';
}

export function buildMacKeychainWriteScript(service: string, account: string, dataBase64: string): string {
  return [
    "ObjC.import('Foundation');",
    "ObjC.import('Security');",
    "ObjC.import('stdlib');",
    'try {',
    "  if (typeof ObjC.bindFunction === 'function') {",
    "    ObjC.bindFunction('SecItemUpdate', ['int', ['id', 'id']]);",
    "    ObjC.bindFunction('SecItemAdd', ['int', ['id', 'void*']]);",
    '  }',
    "  const isRef = v => Boolean(v) && String(v) === '[object Ref]';",
    "  const toObj = v => (isRef(v) && typeof ObjC.castRefToObject === 'function' ? ObjC.castRefToObject(v) : v);",
    `  const service = $(${JSON.stringify(service)});`,
    `  const account = $(${JSON.stringify(account)});`,
    `  const data = $.NSData.alloc.initWithBase64EncodedStringOptions($(${JSON.stringify(dataBase64)}), 0);`,
    '  if (!data || data.isNil()) { $.exit(1); }',
    "  const kClass = toObj($.kSecClass) || $('class');",
    "  const kGenp = toObj($.kSecClassGenericPassword) || $('genp');",
    "  const kSvc = toObj($.kSecAttrService) || $('svce');",
    "  const kAcct = toObj($.kSecAttrAccount) || $('acct');",
    "  const kVal = toObj($.kSecValueData) || $('v_Data');",
    '  const query = $.NSMutableDictionary.alloc.init;',
    '  query.setObjectForKey(kGenp, kClass);',
    '  query.setObjectForKey(service, kSvc);',
    '  query.setObjectForKey(account, kAcct);',
    '  const attrs = $.NSMutableDictionary.alloc.init;',
    '  attrs.setObjectForKey(data, kVal);',
    '  let status = $.SecItemUpdate(query, attrs);',
    '  if (status === -25300) {',
    '    const addQuery = query.mutableCopy;',
    '    addQuery.setObjectForKey(data, kVal);',
    '    status = $.SecItemAdd(addQuery, null);',
    '    if (status === -25299) { status = $.SecItemUpdate(query, attrs); }',
    '  }',
    '  if (status !== 0) { $.exit(1); }',
    '} catch { $.exit(1); }',
  ].join('\n') + '\n';
}

/**
 * Builds a static, zero-interpolation PowerShell DPAPI vault script.
 * Target name and base64 payload are supplied line-by-line over stdin (`[Console]::In.ReadLine()`),
 * avoiding both shell/Unicode quote injection and process-environment / WSLENV secret exposure.
 */
export function buildWindowsCredmanScript(action: 'read' | 'write' | 'delete'): string {
  return [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Security',
    '$target = [Console]::In.ReadLine()',
    'if ([string]::IsNullOrEmpty($target)) { exit 2 }',
    '$dir = Join-Path $env:LOCALAPPDATA "agy-oasis\\vault"',
    '$sha = [System.Security.Cryptography.SHA256]::Create()',
    '$name = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($target))).Replace("-","").ToLowerInvariant() + ".dpapi"',
    '$entropy = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes("agy-oasis:dpapi:v1:" + $target))',
    '$file = Join-Path $dir $name',
    action === 'read'
      ? 'if (-not (Test-Path -LiteralPath $file)) { exit 3 }; $enc = [IO.File]::ReadAllBytes($file); try { $raw = [Security.Cryptography.ProtectedData]::Unprotect($enc, $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser) } catch { $raw = [Security.Cryptography.ProtectedData]::Unprotect($enc, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser); try { $upgraded = [Security.Cryptography.ProtectedData]::Protect($raw, $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser); $tmp = "$file.tmp.$PID"; try { [IO.File]::WriteAllBytes($tmp, $upgraded); Move-Item -Force -LiteralPath $tmp -Destination $file } finally { if (Test-Path -LiteralPath $tmp) { Remove-Item -Force -LiteralPath $tmp -ErrorAction SilentlyContinue } } } catch {} }; [Console]::Out.Write([Convert]::ToBase64String($raw))'
      : action === 'write'
        ? '$secretB64 = [Console]::In.ReadLine(); if ([string]::IsNullOrEmpty($secretB64)) { exit 2 }; New-Item -ItemType Directory -Force -Path $dir | Out-Null; $raw = [Convert]::FromBase64String($secretB64); $enc = [Security.Cryptography.ProtectedData]::Protect($raw, $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser); $tmp = "$file.tmp.$PID"; try { [IO.File]::WriteAllBytes($tmp, $enc); Move-Item -Force -LiteralPath $tmp -Destination $file } finally { if (Test-Path -LiteralPath $tmp) { Remove-Item -Force -LiteralPath $tmp -ErrorAction SilentlyContinue } }'
        : 'if (Test-Path -LiteralPath $file) { Remove-Item -Force -LiteralPath $file }',
  ].join('\n');
}

export interface SpawnShellResult {
  status: number | null;
  stdout: Buffer;
  stderr: string;
  error?: Error;
}

export function runVaultCommand(
  command: string,
  args: string[],
  options: { input?: string | Buffer; timeout?: number; env?: NodeJS.ProcessEnv } = {},
): Promise<SpawnShellResult> {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, {
      env: options.env ?? process.env,
      windowsHide: true,
      stdio: [options.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
    const outChunks: Buffer[] = [];
    let outLen = 0, overflowed = false, timedOut = false, stderr = '';
    const maxBytes = 1024 * 1024;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;
    const killHard = () => {
      try { child.kill(); } catch { /* ignore */ }
      if (!hardTimer) {
        hardTimer = setTimeout(() => {
          if (child.exitCode === null && child.signalCode === null) { try { child.kill('SIGKILL'); } catch { /* ignore */ } }
        }, 1000);
        hardTimer.unref?.();
      }
    };
    const timer = setTimeout(() => { timedOut = true; killHard(); }, options.timeout ?? 8000);
    timer.unref?.();

    child.stdout?.on('data', (chunk: Buffer) => {
      if (overflowed || outLen + chunk.length > maxBytes) {
        overflowed = true;
        outChunks.length = 0;
        killHard();
        return;
      }
      outChunks.push(chunk);
      outLen += chunk.length;
    });
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      if (stderr.length < 16384) stderr += chunk;
    });
    child.once('error', (error) => {
      clearTimeout(timer);
      if (hardTimer) clearTimeout(hardTimer);
      resolvePromise({ status: null, stdout: Buffer.alloc(0), stderr, error });
    });
    child.once('close', (status) => {
      clearTimeout(timer);
      if (hardTimer) clearTimeout(hardTimer);
      if (overflowed) {
        resolvePromise({ status: null, stdout: Buffer.alloc(0), stderr, error: createCodedError('VAULT_OUTPUT_TOO_LARGE', 'Vault command stdout exceeded 1 MiB cap') });
        return;
      }
      if (timedOut) {
        resolvePromise({ status: null, stdout: Buffer.alloc(0), stderr, error: createCodedError('VAULT_TIMEOUT', 'Vault command timed out') });
        return;
      }
      resolvePromise({ status, stdout: Buffer.concat(outChunks), stderr });
    });
    if (child.stdin && options.input !== undefined) {
      child.stdin.on('error', () => {});
      child.stdin.end(options.input);
    }
  });
}

export function hasBinarySync(command: string, args: string[] = ['--version'], opts: SpawnSyncOptions = {}): boolean {
  try {
    const res = spawnSync(command, args, { stdio: 'ignore', timeout: 2500, windowsHide: true, ...opts });
    return !res.error;
  } catch {
    return false;
  }
}

export function readSshEnvelopeFile(envelopeDir: string, target: string): Buffer | null {
  const file = join(envelopeDir, `${createHash('sha256').update(target).digest('hex')}.env`);
  try {
    return readFileNoFollowBounded(file, MAX_SSH_ENVELOPE_BYTES);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'ENOENT') return null;
    if (code === 'FILE_TOO_LARGE') throw createCodedError('ENVELOPE_TOO_LARGE', 'SSH credential envelope exceeds 256 KiB cap');
    throw err;
  }
}

export function writeSshEnvelopeFile(envelopeDir: string, target: string, payload: Buffer): void {
  if (payload.byteLength > MAX_SSH_ENVELOPE_BYTES) {
    throw createCodedError('ENVELOPE_TOO_LARGE', 'SSH credential envelope exceeds 256 KiB cap');
  }
  mkdirSync(envelopeDir, { recursive: true, mode: 0o700 });
  const file = join(envelopeDir, `${createHash('sha256').update(target).digest('hex')}.env`);
  atomicWriteFileSync(file, payload, { mode: 0o600, dirMode: 0o700 });
}

export function removeSshEnvelopeFile(envelopeDir: string, target: string): boolean {
  const file = join(envelopeDir, `${createHash('sha256').update(target).digest('hex')}.env`);
  if (!existsSync(file)) return false;
  rmSync(file, { force: true });
  return true;
}
