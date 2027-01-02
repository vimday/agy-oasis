import {
  appendFileSync,
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
  watch,
  type FSWatcher,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { isPidAlive } from './server-info.js';

const MAX_READ_BYTES = 4 * 1024 * 1024;
const MAX_DEAD_LETTER_BYTES = 4 * 1024 * 1024;
const DEFAULT_BASE_BACKOFF_MS = 1000;
const DEFAULT_MAX_BACKOFF_MS = 30_000;
const DEFAULT_MAX_CONSECUTIVE_FAILURES = 5;

export interface SpoolTailerOptions {
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  maxConsecutiveFailures?: number;
  now?: () => number;
}

/**
 * Atomic, zero-duplicate, zero-freeze drainer for `~/.gemini/oasis/spool.jsonl`.
 * Atomically renames `spool.jsonl` to a unique `.draining.<pid>.<ts>` file before reading
 * (concurrent C hook `O_APPEND | O_CREAT` writers seamlessly create a fresh `spool.jsonl`
 * with zero lost events), delivers all lines in a single batch callback, then unlinks the file.
 * On consecutive batch failures, applies exponential backoff (1s -> 30s), bounds re-queued
 * payloads to `MAX_READ_BYTES`, and quarantines poison batches to `spool.dead.jsonl` after 5 failures.
 */
export class SpoolTailer {
  private readonly spoolPath: string;
  private readonly deadLetterPath: string;
  private readonly onBatch: (lines: string[]) => number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly maxConsecutiveFailures: number;
  private readonly now: () => number;
  private watcher: FSWatcher | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private draining = false;
  private pendingLines = 0;
  private seq = 0;
  private consecutiveFailures = 0;
  private nextAllowedDrainAtMs = 0;

  constructor(spoolPath: string, onBatch: (lines: string[]) => number, opts: SpoolTailerOptions = {}) {
    this.spoolPath = spoolPath;
    this.deadLetterPath = join(dirname(spoolPath), 'spool.dead.jsonl');
    this.onBatch = onBatch;
    this.baseBackoffMs = opts.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS;
    this.maxBackoffMs = opts.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
    this.maxConsecutiveFailures = opts.maxConsecutiveFailures ?? DEFAULT_MAX_CONSECUTIVE_FAILURES;
    this.now = opts.now ?? (() => Date.now());
  }

  getPendingCount(): number {
    return this.pendingLines;
  }

  getBackoffState(): { consecutiveFailures: number; nextAllowedDrainAtMs: number; deadLetterPath: string } {
    return {
      consecutiveFailures: this.consecutiveFailures,
      nextAllowedDrainAtMs: this.nextAllowedDrainAtMs,
      deadLetterPath: this.deadLetterPath,
    };
  }

  start(): void {
    if (this.pollTimer) return;
    this.recoverOrphanedDrains();
    this.safeDrain();
    const spoolDir = dirname(this.spoolPath);
    try {
      const name = basename(this.spoolPath);
      const watcher = watch(spoolDir, { persistent: false }, (_eventType, filename) => {
        if (!filename || filename === name) this.safeDrain();
      });
      this.watcher = watcher;
      // On macOS the descriptor limit can be reported after watch() returns.
      // Keep the existing poller alive, even if this event follows a restart.
      watcher.on('error', () => {
        if (this.watcher !== watcher) return;
        this.watcher = null;
        try { watcher.close(); } catch {}
      });
    } catch {
      // Fallback to low-frequency stat polling
    }
    this.pollTimer = setInterval(() => this.safeDrain(), 1500);
    this.pollTimer.unref?.();
  }

  /** Recovers orphaned `.draining.*` files left behind by dead processes without stealing live drains. */
  private recoverOrphanedDrains(): void {
    try {
      const dir = dirname(this.spoolPath);
      const prefix = `${basename(this.spoolPath)}.draining.`;
      if (!existsSync(dir)) return;
      for (const name of readdirSync(dir)) {
        if (!name.startsWith(prefix)) continue;
        const pidMatch = /^(\d+)(?:\.|$)/.exec(name.slice(prefix.length));
        if (pidMatch) {
          const ownerPid = Number.parseInt(pidMatch[1]!, 10);
          if (isPidAlive(ownerPid)) continue;
        }
        const full = join(dir, name);
        try {
          const lines = this.readBoundedLines(full);
          if (lines.length > 0) appendFileSync(`${this.spoolPath}.retry`, `${lines.join('\n')}\n`, { mode: 0o600 });
          unlinkSync(full);
        } catch {}
      }
    } catch {}
  }

  private appendDeadLetter(payload: Buffer): void {
    try {
      const currentSize = existsSync(this.deadLetterPath) ? statSync(this.deadLetterPath).size : 0;
      if (currentSize + payload.byteLength > MAX_DEAD_LETTER_BYTES) {
        const rotatedPath = `${this.deadLetterPath}.1`;
        try { if (existsSync(rotatedPath)) unlinkSync(rotatedPath); } catch {}
        try { if (existsSync(this.deadLetterPath)) renameSync(this.deadLetterPath, rotatedPath); } catch {}
      }
      let bounded = payload;
      if (payload.byteLength > MAX_DEAD_LETTER_BYTES) {
        const tail = payload.subarray(payload.byteLength - MAX_DEAD_LETTER_BYTES);
        const nl = tail.indexOf(0x0a);
        bounded = nl >= 0 ? tail.subarray(nl + 1) : Buffer.alloc(0);
      }
      if (bounded.byteLength > 0) appendFileSync(this.deadLetterPath, bounded, { mode: 0o600 });
    } catch {}
  }

  /** Drains without ever letting fs/watch errors become uncaught exceptions. */
  private safeDrain(): void {
    try {
      this.drain();
    } catch {
      this.draining = false;
    }
  }

  private readBoundedLines(filePath: string): string[] {
    const st = statSync(filePath);
    if (st.size <= 0) return [];
    const truncated = st.size > MAX_READ_BYTES;
    const toRead = truncated ? MAX_READ_BYTES : st.size;
    const startPos = truncated ? st.size - MAX_READ_BYTES : 0;
    const buffer = Buffer.allocUnsafe(toRead);
    const fd = openSync(filePath, 'r');
    let bytesRead = 0;
    try { bytesRead = readSync(fd, buffer, 0, toRead, startPos); } finally { closeSync(fd); }
    if (bytesRead <= 0) return [];
    let text = buffer.subarray(0, bytesRead).toString('utf8');
    if (truncated) {
      const firstNl = text.indexOf('\n');
      text = firstNl >= 0 ? text.slice(firstNl + 1) : '';
    }
    return text.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  }

  drain(): number {
    if (this.draining) return 0;
    if (this.consecutiveFailures > 0 && this.now() < this.nextAllowedDrainAtMs) {
      return 0;
    }
    const retryPath = `${this.spoolPath}.retry`;
    const sourcePath = existsSync(retryPath) ? retryPath : existsSync(this.spoolPath) ? this.spoolPath : null;
    if (!sourcePath) {
      this.pendingLines = 0;
      return 0;
    }

    const drainingPath = `${this.spoolPath}.draining.${process.pid}.${this.now()}.${this.seq++}`;
    try {
      renameSync(sourcePath, drainingPath);
    } catch {
      // File disappeared or another process claimed it first
      return 0;
    }

    this.draining = true;
    let unlinkSafe = false;
    try {
      let lines: string[];
      try { lines = this.readBoundedLines(drainingPath); } catch {
        this.consecutiveFailures += 1;
        this.nextAllowedDrainAtMs = this.now() + Math.min(this.maxBackoffMs, this.baseBackoffMs * 2 ** (this.consecutiveFailures - 1));
        return 0;
      }
      if (lines.length === 0) { unlinkSafe = true; return 0; }

      this.pendingLines = lines.length;
      try {
        const count = this.onBatch(lines);
        this.consecutiveFailures = 0;
        this.nextAllowedDrainAtMs = 0;
        unlinkSafe = true;
        return count;
      } catch {
        this.consecutiveFailures += 1;
        // Re-queue strictly clean, line-aligned JSONL to a priority retry file so older events replay before newer ones.
        const payload = Buffer.from(`${lines.join('\n')}\n`, 'utf8');
        if (this.consecutiveFailures >= this.maxConsecutiveFailures) {
          this.appendDeadLetter(payload);
          this.consecutiveFailures = 0;
          this.nextAllowedDrainAtMs = 0;
          unlinkSafe = true;
        } else {
          try {
            appendFileSync(retryPath, payload, { mode: 0o600 });
            unlinkSafe = true;
          } catch {}
          const delayMs = Math.min(this.maxBackoffMs, this.baseBackoffMs * 2 ** (this.consecutiveFailures - 1));
          this.nextAllowedDrainAtMs = this.now() + delayMs;
        }
        return 0;
      }
    } finally {
      if (unlinkSafe) { try { unlinkSync(drainingPath); } catch {} }
      this.pendingLines = 0;
      this.draining = false;
    }
  }

  close(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    try {
      this.watcher?.close();
    } catch {}
    this.watcher = null;
  }
}
