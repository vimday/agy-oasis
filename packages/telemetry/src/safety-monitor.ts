import { open, readdir, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { DataSourceKind, OasisPathEnv, SafetyEvent, SafetyStats } from '@agy-oasis/protocol';
import { getAntigravityCliDir } from '@agy-oasis/protocol';
import { consumeSafetyChunk, type LogFileIndex } from './safety-parser.js';

export { consumeSafetyChunk, parseSafetyLine, type LogFileIndex, type ParsedSafetyLogEvent } from './safety-parser.js';

const CHUNK_BYTES = 64 * 1024;
const MAX_CLI_FILES = 16;
const BOUNDARY_BYTES = 64;

export function resolveAntigravityLogsDirs(options: { platform?: NodeJS.Platform; env?: NodeJS.ProcessEnv; home?: string } = {}): string[] {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  if (platform === 'darwin') {
    return [
      join(home, 'Library', 'Logs', 'Antigravity'),
      join(home, 'Library', 'Application Support', 'Antigravity', 'logs'),
    ];
  }
  const userData =
    platform === 'win32'
      ? join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'Antigravity')
      : join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Antigravity');
  return [join(userData, 'logs')];
}

export function resolveAntigravityLogsDir(options: { platform?: NodeJS.Platform; env?: NodeJS.ProcessEnv; home?: string } = {}): string {
  return resolveAntigravityLogsDirs(options)[0];
}

export interface SafetyMonitorOptions {
  appLogsDir?: string;
  cliLogsDir?: string;
  platform?: NodeJS.Platform;
  env?: OasisPathEnv & NodeJS.ProcessEnv;
  home?: string;
}

/**
 * Incremental glog Safety Monitor tailing `language_server.log` + `cli-*.log`
 * with 64-byte boundary verification, `agy_tool_safety` attribution, and 429 counting.
 */
export class SafetyMonitor {
  private readonly appLogsDirs: string[];
  private readonly cliLogsDir: string;
  private readonly cache = new Map<string, LogFileIndex>();
  private readonly inFlightReads = new Map<string, Promise<LogFileIndex | null>>();

  constructor(options: SafetyMonitorOptions = {}) {
    this.appLogsDirs = options.appLogsDir ? [options.appLogsDir] : resolveAntigravityLogsDirs(options);
    this.cliLogsDir = options.cliLogsDir ?? join(getAntigravityCliDir(options.env), 'log');
  }

  private async readLogIncremental(filePath: string, source: DataSourceKind): Promise<{ canonical: string; index: LogFileIndex } | null> {
    let canonical: string;
    try { canonical = await realpath(filePath); } catch { return null; }
    let pending = this.inFlightReads.get(canonical);
    if (!pending) {
      pending = this.readLogIncrementalUnlocked(canonical, source).finally(() => {
        if (this.inFlightReads.get(canonical) === pending) this.inFlightReads.delete(canonical);
      });
      this.inFlightReads.set(canonical, pending);
    }
    const index = await pending;
    return index ? { canonical, index } : null;
  }

  private async readLogIncrementalUnlocked(canonical: string, source: DataSourceKind): Promise<LogFileIndex | null> {
    const fh = await open(canonical, 'r');
    try {
      const st = await fh.stat();
      if (!st.isFile()) return null;
      const cached = this.cache.get(canonical);
      const sameFile = Boolean(cached && cached.ino === st.ino && cached.birthtimeMs === st.birthtimeMs);
      if (sameFile && cached && st.size === cached.size && st.mtimeMs === cached.mtimeMs && st.ctimeMs === cached.ctimeMs) {
        return cached;
      }
      let index: LogFileIndex | null = null;
      if (sameFile && cached && st.size > cached.size && cached.boundary.length > 0) {
        const bBuf = Buffer.alloc(cached.boundary.length);
        const { bytesRead } = await fh.read(bBuf, 0, cached.boundary.length, cached.offset - cached.boundary.length);
        if (bytesRead === cached.boundary.length && bBuf.equals(cached.boundary)) index = cached;
      }
      if (!index) {
        index = {
          ino: st.ino, birthtimeMs: st.birthtimeMs, mtimeMs: NaN, ctimeMs: NaN, size: 0, offset: 0,
          source, boundary: Buffer.alloc(0), partial: Buffer.alloc(0), discardLine: false,
          reference: st.mtimeMs, sequence: 0, states: new Map(), events: [], first: 0,
        };
      }
      const chunk = Buffer.allocUnsafe(CHUNK_BYTES);
      while (index.offset < st.size) {
        const { bytesRead } = await fh.read(chunk, 0, Math.min(CHUNK_BYTES, st.size - index.offset), index.offset);
        if (!bytesRead) break;
        const slice = chunk.subarray(0, bytesRead);
        consumeSafetyChunk(index, slice);
        index.boundary =
          bytesRead >= BOUNDARY_BYTES
            ? Buffer.from(slice.subarray(bytesRead - BOUNDARY_BYTES))
            : Buffer.concat([index.boundary, slice]).subarray(-BOUNDARY_BYTES);
        index.offset += bytesRead;
      }
      index.size = index.offset;
      index.mtimeMs = st.mtimeMs;
      index.ctimeMs = st.ctimeMs;
      this.cache.set(canonical, index);
      return index;
    } finally {
      await fh.close();
    }
  }

  async readStats(options: { includeCli?: boolean; startMs?: number; endMs?: number } = {}): Promise<SafetyStats> {
    const includeCli = options.includeCli !== false;
    const startMs = options.startMs ?? 0;
    const endMs = options.endMs ?? Number.MAX_SAFE_INTEGER;
    const targets: { path: string; source: DataSourceKind }[] = this.appLogsDirs.map((dir) => ({
      path: join(dir, 'language_server.log'),
      source: 'app' as const,
    }));
    if (includeCli) {
      try {
        const entries = await readdir(this.cliLogsDir, { withFileTypes: true });
        for (const name of entries.filter((e) => e.isFile() && /^cli-.+\.log$/.test(e.name)).map((e) => e.name).sort().reverse().slice(0, MAX_CLI_FILES)) {
          targets.push({ path: join(this.cliLogsDir, name), source: 'cli' });
        }
      } catch { /* CLI logs absent */ }
    }

    const recentEvents: SafetyEvent[] = [];
    let totalSafetyBlocks = 0;
    let rateLimit429Count = 0;
    let last429At: number | null = null;
    let lastSafetyBlockAt: number | null = null;

    const seenCanonicals = new Set<string>();
    for (const target of targets) {
      const result = await this.readLogIncremental(target.path, target.source).catch(() => null);
      if (!result || seenCanonicals.has(result.canonical)) continue;
      seenCanonicals.add(result.canonical);
      const idx = result.index;
      for (let i = idx.first; i < idx.events.length; i++) {
        const ev = idx.events[i];
        if (ev.at < startMs || ev.at > endMs) continue;
        if (ev.kind === 'trigger') {
          totalSafetyBlocks++;
          if (lastSafetyBlockAt == null || ev.at > lastSafetyBlockAt) lastSafetyBlockAt = ev.at;
          recentEvents.push({
            tsMs: Math.floor(ev.at), kind: 'tool_safety', source: ev.source,
            toolName: ev.tool ?? null, message: ev.reason ?? 'agy_tool_safety', conversationId: null,
          });
        } else if ((ev.kind === 'stage2' || ev.kind === 'stage3') && ev.rateLimited) {
          rateLimit429Count++;
          if (last429At == null || ev.at > last429At) last429At = ev.at;
          recentEvents.push({
            tsMs: Math.floor(ev.at), kind: 'rate_limit_429', source: ev.source,
            toolName: ev.trigger?.tool ?? null,
            message: `${ev.kind === 'stage2' ? 'sir_flash_lite' : 'severe_internal_risks_agy'} 429 RESOURCE_EXHAUSTED`,
            conversationId: null,
          });
        }
      }
    }
    if (includeCli) {
      for (const [key, idx] of this.cache) {
        if (idx.source === 'cli' && !seenCanonicals.has(key)) this.cache.delete(key);
      }
    }

    recentEvents.sort((a, b) => b.tsMs - a.tsMs);
    return {
      totalSafetyBlocks,
      rateLimit429Count,
      last429At: last429At != null ? Math.floor(last429At) : null,
      lastSafetyBlockAt: lastSafetyBlockAt != null ? Math.floor(lastSafetyBlockAt) : null,
      recentEvents: recentEvents.slice(0, 64),
    };
  }
}
