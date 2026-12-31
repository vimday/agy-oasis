import { spawn } from 'node:child_process';
import { join, win32 as win32Path } from 'node:path';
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
  'PIDS=$(/bin/ps -U "$(/usr/bin/id -u)" -o pid=,comm= | /usr/bin/awk \'/\\/Contents\\/MacOS\\/Antigravity$/ && $0 !~ /\\/Contents\\/Frameworks\\// {print $1}\')',
  'if [ -n "$PIDS" ]; then',
  '  /usr/bin/osascript -e \'tell application id "com.google.antigravity" to quit\' >/dev/null 2>&1 || true;',
  '  i=0; while [ "$i" -lt 15 ]; do alive=0; for p in $PIDS; do kill -0 "$p" 2>/dev/null && alive=1; done; [ "$alive" -eq 0 ] && break; sleep 0.2; i=$((i+1)); done;',
  '  for p in $PIDS; do kill -0 "$p" 2>/dev/null && kill -TERM "$p" 2>/dev/null || true; done;',
  '  i=0; while [ "$i" -lt 30 ]; do alive=0; for p in $PIDS; do kill -0 "$p" 2>/dev/null && alive=1; done; [ "$alive" -eq 0 ] && break; sleep 0.2; i=$((i+1)); done;',
  '  for p in $PIDS; do kill -0 "$p" 2>/dev/null && kill -KILL "$p" 2>/dev/null || true; done;',
  '  sleep 0.5;',
  'fi',
  'exec /usr/bin/open "$@"',
].join('\n');

const LINUX_GRACEFUL_RELAUNCH_SH = [
  'sleep 0.25',
  'PIDS=$(ps -u "$(id -u)" -o pid=,args= | awk \'tolower($2) ~ /(^|\\/)antigravity$/ && $0 !~ /--type=/ {print $1}\')',
  'if [ -n "$PIDS" ]; then',
  '  for p in $PIDS; do kill -TERM "$p" 2>/dev/null || true; done;',
  '  i=0; while [ "$i" -lt 35 ]; do alive=0; for p in $PIDS; do kill -0 "$p" 2>/dev/null && alive=1; done; [ "$alive" -eq 0 ] && break; sleep 0.2; i=$((i+1)); done;',
  '  for p in $PIDS; do kill -0 "$p" 2>/dev/null && kill -KILL "$p" 2>/dev/null || true; done;',
  '  sleep 0.4;',
  'fi',
  'exec "$@"',
].join('\n');

const WIN32_RESTART_PS = [
  'Start-Sleep -Milliseconds 300',
  '$exe = $env:OASIS_RELAUNCH_EXE; $argsJson = $env:OASIS_RELAUNCH_ARGS',
  'Remove-Item Env:OASIS_RELAUNCH_EXE, Env:OASIS_RELAUNCH_ARGS -ErrorAction SilentlyContinue',
  '$argList = if ($argsJson) { @(ConvertFrom-Json $argsJson) } else { @() }',
  '$quoted = @($argList | ForEach-Object { $a = [string]$_; if ($a -eq \'\' -or $a -match \'[\\s"]\') { \'"\' + (($a -replace \'(\\\\*)"\',\'$1$1\\"\') -replace \'(\\\\+)$\',\'$1$1\') + \'"\' } else { $a } })',
  'Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue | ForEach-Object { try { [void]$_.CloseMainWindow() } catch {} }',
  'for ($i = 0; $i -lt 35; $i++) { if (-not (Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue)) { break }; Start-Sleep -Milliseconds 200 }',
  'Get-Process -Name "Antigravity" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue',
  'Start-Sleep -Milliseconds 400',
  'if ($quoted.Count -gt 0) { Start-Process -FilePath $exe -ArgumentList ($quoted -join " ") } else { Start-Process -FilePath $exe }',
].join('; ');

function shellQuotePosix(arg: string): string {
  return /^[A-Za-z0-9_./:=+-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, "'\\''")}'`;
}

function detachSpawned<T extends { on?: (ev: string, fn: () => void) => unknown; unref?: () => void }>(child: T): T {
  child.on?.('error', () => {});
  child.unref?.();
  return child;
}

const MACOS_PROXY_ENV_KEYS = [
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'GRPC_PROXY',
  'http_proxy', 'https_proxy', 'all_proxy', 'grpc_proxy',
  'NO_PROXY', 'no_proxy', 'NODE_USE_ENV_PROXY', 'AGY_OASIS_PROXY_SPEC',
] as const;

// macOS `open -n` inherits `childEnv` directly; bare `--env KEY` overwrites KEY to "".
// Only emit bare `--env` to clear disabled proxy vars (never for active proxy/GODEBUG vars).
export function buildMacosOpenEnvFlags(spec: ReturnType<typeof proxySpecFromSettings>, clearWhenDisabled: boolean): string[] {
  if (!spec.enabled && clearWhenDisabled) {
    return [...MACOS_PROXY_ENV_KEYS, ...(spec.forceHttp1 ? [] : ['GODEBUG'])].flatMap((k) => ['--env', k]);
  }
  return [];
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
    if (opts.restartExisting) {
      const psExe = win32Path.join(baseEnv.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const enc = Buffer.from(WIN32_RESTART_PS, 'utf16le').toString('base64');
      const child = detachSpawned(spawnFn(psExe, ['-NoProfile', '-NonInteractive', '-EncodedCommand', enc], {
        detached: true, stdio: 'ignore', windowsHide: true,
        env: { ...childEnv, OASIS_RELAUNCH_EXE: exe, OASIS_RELAUNCH_ARGS: JSON.stringify(args) },
      }));
      return { scheduled: true, reason: 'restarted-win32', args, env: childEnv, pid: child.pid, command };
    }
    const child = detachSpawned(spawnFn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true, env: childEnv }));
    return { scheduled: true, reason: 'launched-win32', args, env: childEnv, pid: child.pid, command };
  }
  const bin = opts.appPath ?? 'antigravity';
  if (opts.restartExisting) {
    const child = detachSpawned(spawnFn('/bin/sh', ['-c', LINUX_GRACEFUL_RELAUNCH_SH, '--', bin, ...args], {
      detached: true, stdio: 'ignore', env: childEnv,
    }));
    return { scheduled: true, reason: 'restarted-linux', args, env: childEnv, pid: child.pid, command };
  }
  const child = detachSpawned(spawnFn(bin, args, { detached: true, stdio: 'ignore', env: childEnv }));
  return { scheduled: true, reason: 'launched-linux', args, env: childEnv, pid: child.pid, command };
}
