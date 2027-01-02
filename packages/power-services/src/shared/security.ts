import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';

export function resolveEffectiveHome(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = (env.HOME || env.USERPROFILE || '').trim();
  return fromEnv ? resolve(fromEnv) : homedir();
}

export function resolveEffectiveOasisHome(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = (env.AGY_OASIS_HOME || '').trim();
  return explicit ? resolve(explicit) : join(resolveEffectiveHome(env), '.gemini', 'oasis');
}

export interface CodedError extends Error {
  code: string;
  status?: number;
  providerCode?: string;
  providerParam?: string;
  retryAfterMs?: number;
  details?: Record<string, unknown>;
}

export function createCodedError(
  code: string,
  message: string,
  extra: Partial<Omit<CodedError, 'name' | 'message' | 'code'>> = {},
): CodedError {
  const err = new Error(message) as CodedError;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

export function createAbortError(reason?: unknown): CodedError {
  if (reason instanceof Error && ((reason as CodedError).code === 'ABORT_ERR' || (reason as CodedError).code === 'TIMEOUT')) {
    return reason as CodedError;
  }
  const msg = reason instanceof Error ? reason.message : typeof reason === 'string' && reason ? reason : 'Operation aborted';
  const err = createCodedError('ABORT_ERR', msg);
  err.name = 'AbortError';
  return err;
}

const PRIVATE_KEY_RE = /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)/gi;
const BEARER_RE = /\bBearer[ \t]+[A-Za-z0-9._~+/=-]+/gi;
const BASIC_AUTH_RE = /(\bAuthorization["']?[ \t]*[:=][ \t]*["']?Basic[ \t]+)[A-Za-z0-9+/=]+/gi;
const JWT_RE = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const TOKEN_RE = /(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[A-Za-z0-9_-]{30,}|xox[baprs]-[A-Za-z0-9-]{16,}|(?:AKIA|ASIA)[0-9A-Z]{16})/g;
const CREDENTIAL_URL_RE = /(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi;
const CREDENTIAL_VALUE_RE = /((?:\b|(?<=_))(?:api[_-]?key|(?:access|refresh|auth|id)[_-]?token|client[_-]?secret|secret[_-]?(?:access[_-]?)?key|private[_-]?key|password|passwd|token|secret)["']?[ \t]*[:=][ \t]*)(?:Bearer[ \t]+)?("(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|[^\s"'`,;\[\]{}<>]+)/gi;

export function redactSensitiveText(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return '';
  return raw
    .replace(PRIVATE_KEY_RE, '[REDACTED_PRIVATE_KEY]')
    .replace(CREDENTIAL_VALUE_RE, '$1[REDACTED]')
    .replace(CREDENTIAL_URL_RE, '$1[REDACTED]@')
    .replace(BEARER_RE, 'Bearer [REDACTED]')
    .replace(BASIC_AUTH_RE, '$1[REDACTED]')
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(TOKEN_RE, '[REDACTED_SECRET]');
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

export function hashSecretShort(secret: string, len = 12): string {
  const clean = secret.trim();
  if (!clean) return '';
  const buf = Buffer.from(clean, 'utf8');
  try {
    return createHash('sha256').update(buf).digest('hex').slice(0, len).toLowerCase();
  } finally {
    buf.fill(0);
  }
}

export function zeroBuffer(buf: Buffer | Uint8Array | null | undefined): void {
  if (buf && buf.byteLength > 0) buf.fill(0);
}

export function isInsideRoot(realRoot: string, realTarget: string, platform = process.platform): boolean {
  const rootCmp = platform === 'win32' ? realRoot.toLowerCase() : realRoot;
  const targetCmp = platform === 'win32' ? realTarget.toLowerCase() : realTarget;
  if (rootCmp === targetCmp) return false;
  const rel = relative(rootCmp, targetCmp);
  return Boolean(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

export function sameFileIdentity(
  a: { dev: bigint | number; ino: bigint | number },
  b: { dev: bigint | number; ino: bigint | number },
): boolean {
  return a.dev === b.dev && a.ino === b.ino;
}

export function readFileNoFollowBounded(filePath: string, maxBytes: number): Buffer {
  const before = lstatSync(filePath, { bigint: true });
  if (!before.isFile()) {
    throw createCodedError('NOT_A_FILE', 'Target is not a regular file');
  }
  if (before.size > BigInt(maxBytes)) {
    throw createCodedError('FILE_TOO_LARGE', `File exceeds ${maxBytes} byte limit`);
  }
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
  const fd = openSync(filePath, flags);
  try {
    const opened = fstatSync(fd, { bigint: true });
    const current = lstatSync(filePath, { bigint: true });
    if (!opened.isFile() || !current.isFile() || !sameFileIdentity(before, opened) || !sameFileIdentity(current, opened)) {
      throw createCodedError('TOCTOU_CHANGED', 'File identity changed during open');
    }
    if (opened.size > BigInt(maxBytes)) {
      throw createCodedError('FILE_TOO_LARGE', `File exceeds ${maxBytes} byte limit`);
    }
    const size = Number(opened.size);
    const out = Buffer.alloc(size);
    let offset = 0;
    while (offset < size) {
      const read = readSync(fd, out, offset, size - offset, offset);
      if (read <= 0) break;
      offset += read;
    }
    const after = fstatSync(fd, { bigint: true });
    if (after.size > BigInt(maxBytes)) {
      throw createCodedError('FILE_TOO_LARGE', `File grew past ${maxBytes} byte limit`);
    }
    return offset === size ? out : out.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

export function atomicWriteFileSync(
  filePath: string,
  data: string | Uint8Array,
  options: { mode?: number; dirMode?: number } = {},
): void {
  const mode = options.mode ?? 0o600;
  const dirMode = options.dirMode ?? 0o700;
  const parent = dirname(filePath);
  mkdirSync(parent, { recursive: true, mode: dirMode });
  const tmpPath = join(parent, `.tmp-${process.pid}-${randomBytes(6).toString('hex')}`);
  try {
    writeFileSync(tmpPath, data, { mode });
    let lastErr: unknown = null;
    const maxTries = process.platform === 'win32' ? 5 : 1;
    for (let i = 0; i < maxTries; i++) {
      try { renameSync(tmpPath, filePath); lastErr = null; break; } catch (e) {
        const code = (e as NodeJS.ErrnoException | undefined)?.code;
        if (process.platform !== 'win32' || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') || i + 1 >= maxTries) throw e;
        lastErr = e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10 * (i + 1));
      }
    }
    if (lastErr) throw lastErr;
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup errors.
    }
    throw err;
  }
}

export function assertNoSymlinkAncestors(
  targetPath: string,
  options: { allowRootLinkPath?: string; platform?: NodeJS.Platform } = {},
): void {
  const platform = options.platform ?? process.platform;
  const normalized = resolve(targetPath);
  const rootPrefix = parse(normalized).root;
  if (!rootPrefix) {
    throw createCodedError('INVALID_PATH', 'Target path must be absolute');
  }
  const rest = normalized.slice(rootPrefix.length).replace(/^[\\/]+/, '');
  const parts = rest ? rest.split(/[\\/]+/).filter(Boolean) : [];
  if (parts.includes('..')) {
    throw createCodedError('PATH_TRAVERSAL', 'Path cannot contain parent traversal');
  }
  const allowedNorm = options.allowRootLinkPath ? resolve(options.allowRootLinkPath) : '';
  let cur = rootPrefix;
  for (const part of parts) {
    cur = join(cur, part);
    let st;
    try {
      st = lstatSync(cur);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT' || code === 'ENOTDIR') break;
      throw err;
    }
    if (st.isSymbolicLink()) {
      if (platform === 'darwin' && (cur === '/tmp' || cur === '/var' || cur === '/etc')) {
        continue;
      }
      if (allowedNorm && resolve(cur) === allowedNorm) {
        const real = realpathSync.native(cur);
        if (!statSync(real).isDirectory()) {
          throw createCodedError('SYMLINK_REJECTED', 'Allowed root link must point to a directory');
        }
        continue;
      }
      throw createCodedError('SYMLINK_REJECTED', `Path traverses symbolic link: ${part}`);
    }
  }
}

export function createScopedSignal(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number,
  timeoutMessage = 'Operation timed out',
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let onParentAbort: (() => void) | null = null;

  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort(createAbortError(parentSignal.reason));
    } else {
      onParentAbort = () => controller.abort(createAbortError(parentSignal.reason));
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  if (Number.isFinite(timeoutMs) && timeoutMs > 0 && !controller.signal.aborted) {
    timer = setTimeout(() => {
      const err = createCodedError('TIMEOUT', timeoutMessage);
      err.name = 'TimeoutError';
      controller.abort(err);
    }, timeoutMs);
    timer.unref?.();
  }

  return {
    signal: controller.signal,
    cleanup(): void {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (parentSignal && onParentAbort) {
        parentSignal.removeEventListener('abort', onParentAbort);
        onParentAbort = null;
      }
    },
  };
}
