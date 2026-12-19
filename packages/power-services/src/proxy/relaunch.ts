import { spawn } from 'node:child_process';
import { join } from 'node:path';
import {
  buildProxyProcessEnv,
  chromiumProxyArgs,
  DEFAULT_PROXY_BYPASS,
  proxySpecFromSettings,
} from './proxy-url.js';

export interface ProxyRelaunchArgsOptions {
  remoteDebuggingPort?: number;
  proxyUrl?: string;
  proxyBypassList?: string;
  disableHttp2?: boolean;
  extraArgs?: string[];
}

export interface ScheduleProxyRelaunchOptions extends ProxyRelaunchArgsOptions {
  platform?: NodeJS.Platform;
  appPath?: string;
  env?: NodeJS.ProcessEnv;
  dryRun?: boolean;
  spawnFn?: typeof spawn;
}

export interface ScheduleProxyRelaunchResult {
  scheduled: boolean;
  reason: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  pid?: number;
}

export function buildProxyRelaunchArgs(opts: ProxyRelaunchArgsOptions = {}): string[] {
  const port = Number.isInteger(opts.remoteDebuggingPort) && opts.remoteDebuggingPort! >= 0
    ? opts.remoteDebuggingPort!
    : 0;
  const args: string[] = [`--remote-debugging-port=${port}`];
  const spec = proxySpecFromSettings({
    proxyEnabled: Boolean(opts.proxyUrl?.trim()),
    proxyUrl: opts.proxyUrl ?? '',
    proxyBypass: opts.proxyBypassList ?? DEFAULT_PROXY_BYPASS,
    proxyForceHttp1: Boolean(opts.disableHttp2),
  });
  args.push(...chromiumProxyArgs(spec));
  if (opts.disableHttp2 && !args.includes('--disable-http2')) {
    args.push('--disable-http2');
  }
  if (Array.isArray(opts.extraArgs)) {
    for (const extra of opts.extraArgs) {
      if (typeof extra === 'string' && extra.trim() && !/[\x00-\x1f\x7f]/.test(extra)) {
        args.push(extra.trim());
      }
    }
  }
  return args;
}

export function scheduleProxyRelaunch(opts: ScheduleProxyRelaunchOptions = {}): ScheduleProxyRelaunchResult {
  const platform = opts.platform ?? process.platform;
  const baseEnv = opts.env ?? process.env;
  const spec = proxySpecFromSettings({
    proxyEnabled: Boolean(opts.proxyUrl?.trim()),
    proxyUrl: opts.proxyUrl ?? '',
    proxyBypass: opts.proxyBypassList ?? DEFAULT_PROXY_BYPASS,
    proxyForceHttp1: Boolean(opts.disableHttp2),
  });
  const args = buildProxyRelaunchArgs(opts);
  const childEnv = buildProxyProcessEnv(spec, baseEnv);
  if (opts.disableHttp2) {
    const tokens = String(childEnv.GODEBUG || '').split(',').map((t) => t.trim()).filter(Boolean);
    if (!tokens.includes('http2client=0')) tokens.push('http2client=0');
    childEnv.GODEBUG = tokens.join(',');
  }
  if (opts.dryRun) {
    return { scheduled: true, reason: 'dry-run', args, env: childEnv };
  }

  const spawnFn = opts.spawnFn ?? spawn;
  if (platform === 'darwin') {
    const app = opts.appPath ?? '/Applications/Antigravity.app';
    const child = spawnFn('/usr/bin/open', ['-na', app, '--args', ...args], {
      detached: true,
      stdio: 'ignore',
      env: childEnv,
    });
    child.unref();
    return { scheduled: true, reason: 'launched-macos', args, env: childEnv, pid: child.pid };
  }
  if (platform === 'win32') {
    const exe = opts.appPath ?? join(baseEnv.LOCALAPPDATA ?? '', 'Programs', 'Antigravity', 'Antigravity.exe');
    const child = spawnFn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true, env: childEnv });
    child.unref();
    return { scheduled: true, reason: 'launched-win32', args, env: childEnv, pid: child.pid };
  }
  const child = spawnFn(opts.appPath ?? 'antigravity', args, { detached: true, stdio: 'ignore', env: childEnv });
  child.unref();
  return { scheduled: true, reason: 'launched-linux', args, env: childEnv, pid: child.pid };
}
