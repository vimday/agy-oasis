import { spawn } from 'node:child_process';
import { join } from 'node:path';
import {
  buildProxyProcessEnv,
  chromiumProxyArgs,
  DEFAULT_PROXY_BYPASS,
  maskProxyUrl,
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
  restartExisting?: boolean;
  clearWhenDisabled?: boolean;
  spawnFn?: typeof spawn;
}

export interface ScheduleProxyRelaunchResult {
  scheduled: boolean;
  reason: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  pid?: number;
  command: string;
}

const MACOS_GRACEFUL_RELAUNCH_SH = [
  'sleep 0.25',
  'PIDS=$(/bin/ps -ax -o pid=,comm= | /usr/bin/awk \'/\\/MacOS\\/Antigravity$/ {print $1}\')',
  'if [ -n "$PIDS" ]; then',
  '  /usr/bin/osascript -e \'tell application id "com.google.antigravity" to quit\' >/dev/null 2>&1 || true;',
  '  kill -TERM $PIDS >/dev/null 2>&1 || true;',
  '  i=0; while [ "$i" -lt 45 ]; do alive=0; for p in $PIDS; do kill -0 "$p" 2>/dev/null && alive=1; done; [ "$alive" -eq 0 ] && break; sleep 0.2; i=$((i+1)); done;',
  '  for p in $PIDS; do kill -0 "$p" 2>/dev/null && kill -KILL "$p" 2>/dev/null || true; done;',
  '  sleep 0.5;',
  'fi',
  'exec /usr/bin/open "$@"',
].join('\n');

function shellQuotePosix(arg: string): string {
  return /^[A-Za-z0-9_./:=+-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, "'\\''")}'`;
}

function detachSpawned<T extends { on?: (ev: string, fn: () => void) => unknown; unref?: () => void }>(child: T): T {
  child.on?.('error', () => {});
  child.unref?.();
  return child;
}

function buildMacosOpenEnvFlags(spec: ReturnType<typeof proxySpecFromSettings>, clearWhenDisabled: boolean): string[] {
  const keys = ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'GRPC_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'grpc_proxy', 'NO_PROXY', 'no_proxy', 'AGY_OASIS_PROXY_SPEC', 'NODE_USE_ENV_PROXY', 'GODEBUG'] as const;
  if (!spec.enabled) {
    if (!clearWhenDisabled) return spec.forceHttp1 ? ['--env', 'GODEBUG=http2client=0'] : [];
    const out = keys.filter((k) => !(spec.forceHttp1 && k === 'GODEBUG')).flatMap((k) => ['--env', k]);
    if (spec.forceHttp1) out.push('--env', 'GODEBUG=http2client=0');
    return out;
  }
  const pairs = [
    `HTTP_PROXY=${spec.url}`, `HTTPS_PROXY=${spec.url}`, `ALL_PROXY=${spec.url}`, `GRPC_PROXY=${spec.url}`,
    `http_proxy=${spec.url}`, `https_proxy=${spec.url}`, `all_proxy=${spec.url}`, `grpc_proxy=${spec.url}`,
    `NO_PROXY=${spec.bypass}`, `no_proxy=${spec.bypass}`, 'NODE_USE_ENV_PROXY=1',
    `AGY_OASIS_PROXY_SPEC=${spec.specKey}`,
    ...(spec.forceHttp1 ? ['GODEBUG=http2client=0'] : []),
  ];
  return pairs.flatMap((pair) => ['--env', pair]);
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

export function formatProxyLaunchCommand(opts: ProxyRelaunchArgsOptions & {
  platform?: NodeJS.Platform;
  appPath?: string;
} = {}): string {
  const platform = opts.platform ?? process.platform;
  const spec = proxySpecFromSettings({
    proxyEnabled: Boolean(opts.proxyUrl?.trim()),
    proxyUrl: opts.proxyUrl ?? '',
    proxyBypass: opts.proxyBypassList ?? DEFAULT_PROXY_BYPASS,
    proxyForceHttp1: Boolean(opts.disableHttp2),
  });
  const args = buildProxyRelaunchArgs(opts);
  const displayUrl = maskProxyUrl(spec.url);
  if (platform === 'win32') {
    const exe = opts.appPath ?? '$env:LOCALAPPDATA\\Programs\\Antigravity\\Antigravity.exe';
    const envPrefix = spec.enabled
      ? `$env:HTTPS_PROXY=${JSON.stringify(displayUrl)}; $env:HTTP_PROXY=${JSON.stringify(displayUrl)}; $env:NO_PROXY=${JSON.stringify(spec.bypass)}; `
      : '';
    const psArgs = args.map((a) => (/^[A-Za-z0-9_./:=+-]+$/.test(a) ? a : `'${a.replace(/'/g, "''")}'`)).join(' ');
    return `${envPrefix}& "${exe}" ${psArgs}`;
  }
  const quotedArgs = args.map(shellQuotePosix).join(' ');
  if (platform === 'darwin') {
    const app = opts.appPath ?? '/Applications/Antigravity.app';
    const macEnvFlags = spec.enabled
      ? [
          `HTTP_PROXY=${displayUrl}`, `HTTPS_PROXY=${displayUrl}`, `ALL_PROXY=${displayUrl}`, `GRPC_PROXY=${displayUrl}`,
          `NO_PROXY=${spec.bypass}`, 'NODE_USE_ENV_PROXY=1', `AGY_OASIS_PROXY_SPEC=${displayUrl}|${spec.bypass}|${spec.forceHttp1 ? 'h1' : 'auto'}`,
          ...(spec.forceHttp1 ? ['GODEBUG=http2client=0'] : []),
        ].map((pair) => `--env ${shellQuotePosix(pair)}`).join(' ') + ' '
      : '';
    return `open ${macEnvFlags}-n -a ${shellQuotePosix(app)} --args ${quotedArgs}`;
  }
  const envParts: string[] = [];
  if (spec.enabled) {
    envParts.push(`HTTP_PROXY=${shellQuotePosix(displayUrl)}`, `HTTPS_PROXY=${shellQuotePosix(displayUrl)}`, `ALL_PROXY=${shellQuotePosix(displayUrl)}`, `NO_PROXY=${shellQuotePosix(spec.bypass)}`);
    if (spec.forceHttp1) envParts.push('GODEBUG=http2client=0');
  }
  const prefix = envParts.length ? `${envParts.join(' ')} ` : '';
  return `${prefix}${shellQuotePosix(opts.appPath ?? 'antigravity')} ${quotedArgs}`;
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
  const command = formatProxyLaunchCommand({ ...opts, platform });
  const childEnv = buildProxyProcessEnv(spec, baseEnv, { clearWhenDisabled: opts.clearWhenDisabled ?? true });
  if (opts.disableHttp2) {
    const tokens = String(childEnv.GODEBUG || '').split(',').map((t) => t.trim()).filter(Boolean);
    if (!tokens.includes('http2client=0')) tokens.push('http2client=0');
    childEnv.GODEBUG = tokens.join(',');
  }
  if (opts.dryRun) {
    return { scheduled: true, reason: 'dry-run', args, env: childEnv, command };
  }

  const spawnFn = opts.spawnFn ?? spawn;
  if (platform === 'darwin') {
    const app = opts.appPath ?? '/Applications/Antigravity.app';
    const openArgs = [...buildMacosOpenEnvFlags(spec, opts.clearWhenDisabled ?? true), '-n', '-a', app, '--args', ...args];
    if (opts.restartExisting) {
      const child = detachSpawned(spawnFn('/bin/sh', ['-c', MACOS_GRACEFUL_RELAUNCH_SH, '--', ...openArgs], {
        detached: true, stdio: 'ignore', env: childEnv,
      }));
      return { scheduled: true, reason: 'restarted-macos', args, env: childEnv, pid: child.pid, command };
    }
    const child = detachSpawned(spawnFn('/usr/bin/open', openArgs, { detached: true, stdio: 'ignore', env: childEnv }));
    return { scheduled: true, reason: 'launched-macos', args, env: childEnv, pid: child.pid, command };
  }
  if (platform === 'win32') {
    const exe = opts.appPath ?? join(baseEnv.LOCALAPPDATA ?? '', 'Programs', 'Antigravity', 'Antigravity.exe');
    const child = detachSpawned(spawnFn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true, env: childEnv }));
    return { scheduled: true, reason: 'launched-win32', args, env: childEnv, pid: child.pid, command };
  }
  const child = detachSpawned(spawnFn(opts.appPath ?? 'antigravity', args, { detached: true, stdio: 'ignore', env: childEnv }));
  return { scheduled: true, reason: 'launched-linux', args, env: childEnv, pid: child.pid, command };
}
