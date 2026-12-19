import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';

export {
  atomicStageAndUpdate,
  verifySha256,
  type AtomicUpdateOptions,
  type AtomicUpdateResult,
  type StagedFileEntry,
} from './atomic-updater.js';

export const DEBUG_FLAG = '--remote-debugging-port=0';
const HAS_DEBUG_RE = /(?:^|\s)--remote-debugging-port(?:=\S+|\s+\d+|\b)/;
const STRIP_DEBUG_RE = /(?:^|\s+)--remote-debugging-port=0(?=\s|$)/g;

export interface RelaunchArgsOptions {
  proxyUrl?: string;
  proxyBypassList?: string;
  disableHttp2?: boolean;
  extraArgs?: string[];
}

export function injectDebugArg(args = ''): string {
  const trimmed = args.trim();
  if (HAS_DEBUG_RE.test(trimmed)) return trimmed;
  return trimmed ? `${trimmed} ${DEBUG_FLAG}` : DEBUG_FLAG;
}

export function removeDebugArg(args = ''): string {
  return args.replace(STRIP_DEBUG_RE, ' ').replace(/\s{2,}/g, ' ').trim();
}

export function buildRelaunchArgs(opts: RelaunchArgsOptions = {}): string[] {
  const out: string[] = [DEBUG_FLAG];
  if (opts.proxyUrl?.trim()) {
    out.push(`--proxy-server=${opts.proxyUrl.trim()}`);
    if (opts.proxyBypassList?.trim()) {
      out.push(`--proxy-bypass-list=${opts.proxyBypassList.trim()}`);
    }
  }
  if (opts.disableHttp2) {
    out.push('--disable-http2');
  }
  if (Array.isArray(opts.extraArgs)) {
    for (const arg of opts.extraArgs) {
      if (typeof arg === 'string' && arg.trim() && !out.includes(arg.trim())) {
        out.push(arg.trim());
      }
    }
  }
  return out;
}

export function isRemoteSshEnvironment(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): boolean {
  if (platform === 'win32') return false;
  if (env.WSL_DISTRO_NAME || env.WSL_INTEROP) return false;
  if (env.DISPLAY || env.WAYLAND_DISPLAY) return false;
  return Boolean(env.ANTIGRAVITY_VSCODE_HOST === '1' || env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY);
}

export function manualLaunchCommand(opts: {
  platform?: NodeJS.Platform;
  appPath?: string;
  proxyUrl?: string;
  proxyBypassList?: string;
  disableHttp2?: boolean;
} = {}): string {
  const platform = opts.platform ?? process.platform;
  const args = buildRelaunchArgs({
    proxyUrl: opts.proxyUrl,
    proxyBypassList: opts.proxyBypassList,
    disableHttp2: opts.disableHttp2,
  }).join(' ');
  if (platform === 'darwin') {
    const app = opts.appPath ?? '/Applications/Antigravity.app';
    return `open -na ${JSON.stringify(app)} --args ${args}`;
  }
  if (platform === 'win32') {
    const exe = opts.appPath ?? '%LOCALAPPDATA%\\Programs\\Antigravity\\Antigravity.exe';
    return `"${exe}" ${args}`;
  }
  return `${opts.appPath ?? 'antigravity'} ${args}`;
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
    writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
    renameSync(tmp, this.statePath);
    if (process.platform !== 'win32') {
      try {
        chmodSync(this.statePath, 0o600);
      } catch {}
    }
  }

  canAttempt(now = Date.now()): { allowed: boolean; reason?: string; remainingMs?: number } {
    const state = this.readState();
    const recent = state.attempts.filter((ts) => now - ts < this.windowMs);
    if (recent.length >= this.maxAttempts) return { allowed: false, reason: 'circuit-open' };
    const last = recent[recent.length - 1];
    if (last !== undefined && now - last < this.cooldownMs) {
      return { allowed: false, reason: 'cooldown', remainingMs: this.cooldownMs - (now - last) };
    }
    return { allowed: true };
  }

  recordAttempt(now = Date.now()): void {
    const state = this.readState();
    const recent = state.attempts.filter((ts) => now - ts < this.windowMs);
    recent.push(now);
    this.writeState({ ...state, attempts: recent });
  }

  recordReady(now = Date.now()): void {
    this.writeState({ attempts: [], lastReadyAt: now });
  }
}

export interface ScheduleRelaunchOptions extends RelaunchArgsOptions {
  dataDir: string;
  platform?: NodeJS.Platform;
  appPath?: string;
  dryRun?: boolean;
}

export function scheduleRelaunch(opts: ScheduleRelaunchOptions): {
  scheduled: boolean;
  reason: string;
  command: string;
} {
  const platform = opts.platform ?? process.platform;
  const command = manualLaunchCommand({
    platform,
    appPath: opts.appPath,
    proxyUrl: opts.proxyUrl,
    proxyBypassList: opts.proxyBypassList,
    disableHttp2: opts.disableHttp2,
  });
  const breaker = new ColdStartCircuitBreaker(opts.dataDir);
  const check = breaker.canAttempt();
  if (!check.allowed) return { scheduled: false, reason: check.reason ?? 'blocked', command };
  if (opts.dryRun) return { scheduled: true, reason: 'dry-run', command };

  const args = buildRelaunchArgs(opts);
  breaker.recordAttempt();

  if (platform === 'darwin') {
    const app = opts.appPath ?? '/Applications/Antigravity.app';
    spawn('/usr/bin/open', ['-na', app, '--args', ...args], { detached: true, stdio: 'ignore' }).unref();
    return { scheduled: true, reason: 'launched-macos', command };
  }
  if (platform === 'win32') {
    const exe = opts.appPath ?? join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Antigravity', 'Antigravity.exe');
    spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return { scheduled: true, reason: 'launched-win32', command };
  }
  spawn(opts.appPath ?? 'antigravity', args, { detached: true, stdio: 'ignore' }).unref();
  return { scheduled: true, reason: 'launched-linux', command };
}
