import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const DEBUG_FLAG = '--remote-debugging-port=0';
const HAS_DEBUG_RE = /(?:^|\s)--remote-debugging-port(?:=\S+|\s+\d+|\b)/;
const STRIP_DEBUG_RE = /(?:^|\s+)--remote-debugging-port=0(?=\s|$)/g;

export function injectDebugArg(args = ''): string {
  const trimmed = args.trim();
  if (HAS_DEBUG_RE.test(trimmed)) return trimmed;
  return trimmed ? `${trimmed} ${DEBUG_FLAG}` : DEBUG_FLAG;
}

export function removeDebugArg(args = ''): string {
  return args.replace(STRIP_DEBUG_RE, ' ').replace(/\s{2,}/g, ' ').trim();
}

export function patchDesktopEntry(content: string): { content: string; changed: boolean } {
  let changed = false;
  const lines = content.split(/\r?\n/).map((line) => {
    if (!/^Exec\s*=/.test(line) || HAS_DEBUG_RE.test(line)) return line;
    const eq = line.indexOf('=');
    const prefix = line.slice(0, eq + 1);
    const cmd = line.slice(eq + 1).trim();
    if (!/antigravity/i.test(cmd)) return line;
    const match = cmd.match(/^("[^"]+"|\S+)([\s\S]*)$/);
    if (!match) return line;
    changed = true;
    const rest = match[2].trim();
    return `${prefix}${match[1]} ${DEBUG_FLAG}${rest ? ` ${rest}` : ''}`;
  });
  return { content: lines.join('\n'), changed };
}

export function unpatchDesktopEntry(content: string): { content: string; changed: boolean } {
  let changed = false;
  const lines = content.split(/\r?\n/).map((line) => {
    if (!/^Exec\s*=/.test(line) || !line.includes(DEBUG_FLAG)) return line;
    const next = line.replace(STRIP_DEBUG_RE, ' ').replace(/\s{2,}/g, ' ').trimEnd();
    if (next !== line) changed = true;
    return next;
  });
  return { content: lines.join('\n'), changed };
}

interface BreakerState {
  attempts: number[];
  lastReadyAt: number;
}

/**
 * Cold-start relaunch circuit breaker preventing infinite restart loops.
 */
export class ColdStartCircuitBreaker {
  private readonly statePath: string;
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly cooldownMs: number;

  constructor(dataDir: string, opts: { maxAttempts?: number; windowMs?: number; cooldownMs?: number } = {}) {
    this.statePath = join(dataDir, 'relaunch-breaker.json');
    this.maxAttempts = opts.maxAttempts ?? 3;
    this.windowMs = opts.windowMs ?? 10 * 60 * 1000;
    this.cooldownMs = opts.cooldownMs ?? 30 * 1000;
  }

  private readState(): BreakerState {
    try {
      const parsed = JSON.parse(readFileSync(this.statePath, 'utf8')) as Partial<BreakerState>;
      return {
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts.filter((n) => typeof n === 'number') : [],
        lastReadyAt: typeof parsed.lastReadyAt === 'number' ? parsed.lastReadyAt : 0,
      };
    } catch {
      return { attempts: [], lastReadyAt: 0 };
    }
  }

  private writeState(state: BreakerState): void {
    mkdirSync(dirname(this.statePath), { recursive: true });
    const tmp = `${this.statePath}.${randomUUID()}.tmp`;
    let moved = false;
    try { writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 }); renameSync(tmp, this.statePath); moved = true; }
    finally { if (!moved) { try { unlinkSync(tmp); } catch {} } }
    if (process.platform !== 'win32') { try { chmodSync(this.statePath, 0o600); } catch {} }
  }

  canAttempt(now = Date.now()): { allowed: boolean; reason?: string; remainingMs?: number } {
    const recent = this.readState().attempts.filter((ts) => now - ts < this.windowMs);
    if (recent.length >= this.maxAttempts) return { allowed: false, reason: 'circuit-open' };
    const last = recent[recent.length - 1];
    if (last !== undefined && now - last < this.cooldownMs) return { allowed: false, reason: 'cooldown', remainingMs: this.cooldownMs - (now - last) };
    return { allowed: true };
  }

  recordAttempt(now = Date.now()): void {
    const state = this.readState();
    this.writeState({ ...state, attempts: [...state.attempts.filter((ts) => now - ts < this.windowMs), now] });
  }

  getLastReadyAt(): number { return this.readState().lastReadyAt; }

  recordReady(now = Date.now()): void { this.writeState({ attempts: [], lastReadyAt: now }); }
}
