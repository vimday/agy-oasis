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
          const st = statSync(full);
          if (st.size > 0 && st.size <= MAX_READ_BYTES) {
            const raw = readFileSync(full, 'utf8');
            if (raw.trim()) appendFileSync(this.spoolPath, raw.endsWith('\n') ? raw : `${raw}\n`, { mode: 0o600 });
          }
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
      const bounded = payload.byteLength > MAX_DEAD_LETTER_BYTES
        ? payload.subarray(payload.byteLength - MAX_DEAD_LETTER_BYTES)
        : payload;
      appendFileSync(this.deadLetterPath, bounded, { mode: 0o600 });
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

  drain(): number {
    if (this.draining) return 0;
    if (this.consecutiveFailures > 0 && this.now() < this.nextAllowedDrainAtMs) {
      return 0;
    }
    if (!existsSync(this.spoolPath)) {
      this.pendingLines = 0;
      return 0;
    }

    const drainingPath = `${this.spoolPath}.draining.${process.pid}.${this.now()}.${this.seq++}`;
    try {
      renameSync(this.spoolPath, drainingPath);
    } catch {
      // File disappeared or another process claimed it first
      return 0;
    }

    this.draining = true;
    try {
      let st;
      try {
        st = statSync(drainingPath);
      } catch {
        return 0;
      }
      if (st.size <= 0) return 0;

      const truncated = st.size > MAX_READ_BYTES;
      const toRead = truncated ? MAX_READ_BYTES : st.size;
      const startPos = truncated ? st.size - MAX_READ_BYTES : 0;
      const buffer = Buffer.allocUnsafe(toRead);
      const fd = openSync(drainingPath, 'r');
      let bytesRead = 0;
      try {
        bytesRead = readSync(fd, buffer, 0, toRead, startPos);
      } finally {
        closeSync(fd);
      }
      if (bytesRead <= 0) return 0;

      const boundedSlice = buffer.subarray(0, bytesRead);
      let text = boundedSlice.toString('utf8');
      if (truncated) {
        const firstNl = text.indexOf('\n');
        text = firstNl >= 0 ? text.slice(firstNl + 1) : '';
      }
      const lines = text
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (lines.length === 0) return 0;

      this.pendingLines = lines.length;
      try {
        const count = this.onBatch(lines);
        this.consecutiveFailures = 0;
        this.nextAllowedDrainAtMs = 0;
        return count;
      } catch {
        this.consecutiveFailures += 1;
        // Re-queue strictly clean, line-aligned JSONL (never partial truncated prefix), or quarantine after N failures.
        const payload = Buffer.from(`${lines.join('\n')}\n`, 'utf8');
        if (this.consecutiveFailures >= this.maxConsecutiveFailures) {
          this.appendDeadLetter(payload);
          this.consecutiveFailures = 0;
          this.nextAllowedDrainAtMs = 0;
        } else {
          try {
            appendFileSync(this.spoolPath, payload, { mode: 0o600 });
          } catch {}
          const delayMs = Math.min(this.maxBackoffMs, this.baseBackoffMs * 2 ** (this.consecutiveFailures - 1));
          this.nextAllowedDrainAtMs = this.now() + delayMs;
        }
        return 0;
      }
    } finally {
      try {
        unlinkSync(drainingPath);
      } catch {}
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
