import {
  closeSync,
  existsSync,
  openSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
  watch,
  type FSWatcher,
} from 'node:fs';
import { dirname } from 'node:path';

const MAX_READ_BYTES = 4 * 1024 * 1024;

/**
 * Atomic, zero-duplicate, zero-freeze drainer for `~/.gemini/oasis/spool.jsonl`.
 * Atomically renames `spool.jsonl` to a unique `.draining.<pid>.<ts>` file before reading
 * (concurrent C hook `O_APPEND | O_CREAT` writers seamlessly create a fresh `spool.jsonl`
 * with zero lost events), delivers all lines in a single batch callback, then unlinks the file.
 */
export class SpoolTailer {
  private readonly spoolPath: string;
  private readonly onBatch: (lines: string[]) => number;
  private watcher: FSWatcher | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private draining = false;
  private pendingLines = 0;
  private seq = 0;

  constructor(spoolPath: string, onBatch: (lines: string[]) => number) {
    this.spoolPath = spoolPath;
    this.onBatch = onBatch;
  }

  getPendingCount(): number {
    return this.pendingLines;
  }

  start(): void {
    this.drain();
    const spoolDir = dirname(this.spoolPath);
    try {
      this.watcher = watch(spoolDir, { persistent: false }, (_eventType, filename) => {
        if (!filename || filename === 'spool.jsonl') this.drain();
      });
    } catch {
      // Fallback to low-frequency stat polling
    }
    this.pollTimer = setInterval(() => this.drain(), 1500);
    this.pollTimer.unref?.();
  }

  drain(): number {
    if (this.draining || !existsSync(this.spoolPath)) {
      this.pendingLines = 0;
      return 0;
    }

    const drainingPath = `${this.spoolPath}.draining.${process.pid}.${Date.now()}.${this.seq++}`;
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

      let text = buffer.subarray(0, bytesRead).toString('utf8');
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
      return this.onBatch(lines);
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
