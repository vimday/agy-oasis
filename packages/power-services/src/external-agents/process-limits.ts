import { execFile, type ChildProcess } from 'node:child_process';
import path from 'node:path';

export const MAX_WORKER_STDOUT_BYTES = 4 * 1024 * 1024;
export const MAX_WORKER_STDERR_BYTES = 4 * 1024 * 1024;
export const DEFAULT_WORKER_STDERR_BYTES = 64 * 1024;
export const WORKER_SIGKILL_GRACE_MS = 2_000;

export function truncateUtf8Bytes(input: string, maxBytes: number): string {
  if (maxBytes <= 0 || !input) return '';
  if (Buffer.byteLength(input, 'utf8') <= maxBytes) return input;
  const buf = Buffer.from(input, 'utf8');
  let end = maxBytes;
  while (end > 0 && (buf[end]! & 0xc0) === 0x80) end -= 1;
  return buf.subarray(0, Math.max(0, end)).toString('utf8');
}

export class BoundedTextCollector {
  private readonly maxBytes: number;
  private readonly parts: string[] = [];
  private byteCount = 0;
  private didTruncate = false;

  constructor(maxBytes = MAX_WORKER_STDOUT_BYTES) {
    this.maxBytes = Math.max(0, Math.floor(maxBytes));
  }

  get bytes(): number {
    return this.byteCount;
  }

  get truncated(): boolean {
    return this.didTruncate;
  }

  append(text: string, separator = ''): boolean {
    if (!text) return true;
    if (this.didTruncate) return false;
    const prefix = this.parts.length > 0 ? separator : '';
    const combined = prefix ? `${prefix}${text}` : text;
    const needed = Buffer.byteLength(combined, 'utf8');
    const remaining = this.maxBytes - this.byteCount;
    if (remaining <= 0) {
      this.didTruncate = true;
      return false;
    }
    if (needed <= remaining) {
      this.parts.push(combined);
      this.byteCount += needed;
      return true;
    }
    const clipped = truncateUtf8Bytes(combined, remaining);
    if (clipped) {
      this.parts.push(clipped);
      this.byteCount += Buffer.byteLength(clipped, 'utf8');
    }
    this.didTruncate = true;
    return false;
  }

  replace(text: string): void {
    this.parts.length = 0;
    const clipped = truncateUtf8Bytes(text, this.maxBytes);
    this.didTruncate = clipped.length < text.length;
    if (clipped) this.parts.push(clipped);
    this.byteCount = Buffer.byteLength(clipped, 'utf8');
  }

  toString(): string {
    return this.parts.join('');
  }
}

export class BoundedLineReader {
  private readonly maxLineBytes: number;
  private readonly onLine: (line: string) => void;
  private buf = '';
  private droppingOversized = false;

  constructor(onLine: (line: string) => void, maxLineBytes = MAX_WORKER_STDOUT_BYTES) {
    this.onLine = onLine;
    this.maxLineBytes = Math.max(1024, Math.floor(maxLineBytes));
  }

  push(chunk: string): void {
    if (!chunk) return;
    let data = chunk;
    if (this.droppingOversized) {
      const nl = data.indexOf('\n');
      if (nl < 0) return;
      this.droppingOversized = false;
      data = data.slice(nl + 1);
    }
    let start = 0;
    while (start < data.length) {
      const nl = data.indexOf('\n', start);
      if (nl < 0) {
        const tail = data.slice(start);
        if (Buffer.byteLength(this.buf, 'utf8') + Buffer.byteLength(tail, 'utf8') > this.maxLineBytes) {
          this.buf = '';
          this.droppingOversized = true;
        } else {
          this.buf += tail;
        }
        return;
      }
      const segment = data.slice(start, nl);
      start = nl + 1;
      if (Buffer.byteLength(this.buf, 'utf8') + Buffer.byteLength(segment, 'utf8') > this.maxLineBytes) {
        this.buf = '';
        continue;
      }
      const line = (this.buf + segment).trim();
      this.buf = '';
      if (line) this.onLine(line);
    }
  }

  flush(): void {
    const remaining = this.buf.trim();
    this.buf = '';
    this.droppingOversized = false;
    if (remaining) this.onLine(remaining);
  }
}

type TerminableChild = Pick<ChildProcess, 'kill' | 'once' | 'off' | 'exitCode'> & { pid?: number; signalCode?: NodeJS.Signals | null };

function isChildExited(child: Pick<TerminableChild, 'exitCode' | 'signalCode'>): boolean {
  return typeof child.exitCode === 'number' || Boolean(child.signalCode);
}

function terminateChildProcessWithStatus(child: TerminableChild, graceMs = WORKER_SIGKILL_GRACE_MS): { cancel: () => void; alreadyDead: boolean } {
  if (isChildExited(child)) return { cancel: () => {}, alreadyDead: true };
  if (process.platform === 'win32' && typeof child.pid === 'number' && Number.isSafeInteger(child.pid) && child.pid > 0) {
    try {
      const taskkillBin = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
      const tk = execFile(taskkillBin, ['/PID', String(child.pid), '/T', '/F'], { timeout: 2000, windowsHide: true }, (err) => {
        if (err && !isChildExited(child)) { try { child.kill(); } catch {} }
      });
      tk.unref?.();
      return { cancel: () => {}, alreadyDead: false };
    } catch { /* fall through to direct kill */ }
  }
  try {
    if (child.kill('SIGTERM') === false) return { cancel: () => {}, alreadyDead: true };
  } catch {
    return { cancel: () => {}, alreadyDead: true };
  }
  let settled = false;
  const clear = () => {
    if (settled) return;
    settled = true;
    clearTimeout(killTimer);
    child.off?.('exit', clear);
    child.off?.('close', clear);
  };
  const killTimer = setTimeout(() => {
    if (settled || isChildExited(child)) return;
    settled = true;
    child.off?.('exit', clear);
    child.off?.('close', clear);
    try { child.kill('SIGKILL'); } catch { /* already exited */ }
  }, Math.max(10, graceMs));
  killTimer.unref?.();
  child.once?.('exit', clear);
  child.once?.('close', clear);
  return { cancel: clear, alreadyDead: false };
}

export function terminateChildProcess(child: TerminableChild, graceMs = WORKER_SIGKILL_GRACE_MS): () => void {
  return terminateChildProcessWithStatus(child, graceMs).cancel;
}

export function awaitChildTermination(child: TerminableChild, graceMs = WORKER_SIGKILL_GRACE_MS): Promise<void> {
  if (isChildExited(child)) return Promise.resolve();
  return new Promise<void>((resolve) => {
    let done = false;
    const { cancel, alreadyDead } = terminateChildProcessWithStatus(child, graceMs);
    if (alreadyDead || isChildExited(child)) { cancel(); resolve(); return; }
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(cap);
      cancel();
      child.off?.('exit', finish);
      child.off?.('close', finish);
      resolve();
    };
    const cap = setTimeout(finish, Math.max(50, graceMs) + 350);
    cap.unref?.();
    child.once?.('exit', finish);
    child.once?.('close', finish);
  });
}
