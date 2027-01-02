import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import {
  ColdStartCircuitBreaker,
  DEBUG_FLAG,
  injectDebugArg,
  patchDesktopEntry,
  removeDebugArg,
  unpatchDesktopEntry,
} from './launcher-breaker.js';

export {
  atomicStageAndUpdate, verifySha256,
  type AtomicUpdateOptions, type AtomicUpdateResult, type StagedFileEntry,
} from './atomic-updater.js';
export { ColdStartCircuitBreaker, DEBUG_FLAG, injectDebugArg, patchDesktopEntry, removeDebugArg, unpatchDesktopEntry };

export interface RelaunchArgsOptions {
  proxyUrl?: string; proxyBypassList?: string; disableHttp2?: boolean; extraArgs?: string[];
}

function normalizeChromiumProxyServer(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    const scheme = u.protocol === 'socks5h:' ? 'socks5:' : u.protocol;
    const host = u.hostname.includes(':') && !u.hostname.startsWith('[') ? `[${u.hostname}]` : u.hostname;
    const port = u.port ? `:${u.port}` : '';
    return `${scheme}//${host}${port}`;
  } catch {
    return trimmed.replace(/([a-z][a-z0-9+.-]*:\/\/)[^/?#]+@/i, '$1').replace(/^socks5h:\/\//i, 'socks5://');
  }
}

function normalizeChromiumBypass(raw = ''): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of ['localhost', '127.0.0.1', '::1', ...raw.split(/[,;\s]+/)]) {
    const clean = part.trim();
    if (!clean) continue;
    const mapped = clean === '::1' || clean === '[::1]' ? '[::1]' : clean;
    const key = mapped.toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(mapped); }
  }
  return out.join(';');
}

const PROXY_ENV_KEYS = ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'GRPC_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'grpc_proxy', 'NO_PROXY', 'no_proxy', 'AGY_OASIS_PROXY_SPEC', 'NODE_USE_ENV_PROXY', 'GODEBUG'] as const;
const SIDECAR_INTERNAL_ENV_KEYS = ['PLUGIN_DATA', 'PLUGIN_ROOT', 'ANTIGRAVITY_SOURCE_METADATA', 'ANTIGRAVITY_APP_DATA_DIR', 'ANTIGRAVITY_EXECUTABLE_DATA_DIR', 'AGY_OASIS_VERSION', 'ANTIGRAVITY_SIDECAR_UI_TOKEN', 'ANTIGRAVITY_SIDECAR_WEB_PORT', 'NODE_USE_ENV_PROXY'] as const;

export function maskLauncherProxyUrl(raw = ''): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (!u.username && !u.password) return trimmed;
    const host = u.hostname.includes(':') && !u.hostname.startsWith('[') ? `[${u.hostname}]` : u.hostname;
    return `${u.protocol}//***@${host}${u.port ? `:${u.port}` : ''}`;
  } catch {
    return trimmed.replace(/([a-z][a-z0-9+.-]*:\/\/)[^/?#]+@/i, '$1***@');
  }
}

function appendHttp1Godebug(env: NodeJS.ProcessEnv): void {
  const tokens = String(env.GODEBUG || '').split(',').map((t) => t.trim()).filter(Boolean);
  if (!tokens.includes('http2client=0')) tokens.push('http2client=0');
  env.GODEBUG = tokens.join(',');
}

function buildRelaunchProcessEnv(opts: ScheduleRelaunchOptions): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...(opts.env ?? process.env) };
  for (const k of SIDECAR_INTERNAL_ENV_KEYS) delete env[k];
  const rawUrl = opts.proxyUrl?.trim() ?? '';
  if (!rawUrl) {
    if (opts.clearProxyEnv) {
      const clearLower = new Set(PROXY_ENV_KEYS.map((k) => k.toLowerCase()));
      for (const k of Object.keys(env)) if (clearLower.has(k.toLowerCase())) delete env[k];
    }
    if (opts.disableHttp2) appendHttp1Godebug(env);
    return env;
  }
  const bypass = opts.proxyBypassList?.trim() || 'localhost,127.0.0.1,::1';
  for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'GRPC_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'grpc_proxy'] as const) env[k] = rawUrl;
  env.NO_PROXY = bypass; env.no_proxy = bypass;
  env.NODE_USE_ENV_PROXY = '1';
  env.AGY_OASIS_PROXY_SPEC = `${maskLauncherProxyUrl(rawUrl)}|${bypass}|${opts.disableHttp2 ? 'h1' : 'auto'}`;
  if (opts.disableHttp2) appendHttp1Godebug(env);
  return env;
}

// macOS `open -n` inherits `childEnv` automatically; bare `--env KEY` sets KEY="" (null string).
// Therefore ONLY pass bare `--env` for keys we explicitly want cleared/neutralized — never for active proxy vars!
export function buildMacosOpenEnvArgs(opts: ScheduleRelaunchOptions): string[] {
  const clearSidecar = SIDECAR_INTERNAL_ENV_KEYS.filter((k) => k !== 'NODE_USE_ENV_PROXY').flatMap((k) => ['--env', k]);
  const rawUrl = opts.proxyUrl?.trim() ?? '';
  if (!rawUrl) {
    if (opts.clearProxyEnv) return [...clearSidecar, ...PROXY_ENV_KEYS.flatMap((k) => ['--env', k])];
    return [...clearSidecar, '--env', 'NODE_USE_ENV_PROXY'];
  }
  return clearSidecar;
}

// Note: BSD pgrep/pkill on macOS explicitly skips ancestor processes of the caller
// (and Sidecar is a grandchild of Antigravity), so use `ps` + `kill -TERM` + `kill -0`.
const MACOS_RESTART_SH = [
  'sleep 0.25',
  'PIDS=$(/bin/ps -ww -U "$(id -u)" -o pid=,comm= | /usr/bin/awk \'/\\/Contents\\/MacOS\\/Antigravity$/ && $0 !~ /\\/Contents\\/Frameworks\\// {print $1}\')',
  'if [ -n "$PIDS" ]; then',
  '  /usr/bin/osascript -e \'tell application id "com.google.antigravity" to quit\' >/dev/null 2>&1 || true;',
  '  g=0; while [ "$g" -lt 12 ]; do alive=0; for p in $PIDS; do kill -0 "$p" 2>/dev/null && alive=1; done; [ "$alive" -eq 0 ] && break; sleep 0.2; g=$((g+1)); done;',
  '  for p in $PIDS; do kill -0 "$p" 2>/dev/null && kill -TERM "$p" 2>/dev/null || true; done;',
  '  i=0; while [ "$i" -lt 45 ]; do alive=0; for p in $PIDS; do kill -0 "$p" 2>/dev/null && alive=1; done; [ "$alive" -eq 0 ] && break; sleep 0.2; i=$((i+1)); done;',
  '  for p in $PIDS; do kill -0 "$p" 2>/dev/null && kill -KILL "$p" 2>/dev/null || true; done;',
  '  sleep 0.5;',
  'fi',
  'exec /usr/bin/open "$@"',
].join('\n');

const LINUX_RESTART_SH = [
  'sleep 0.25',
  'BIN="$1"; shift',
  'PIDS=$(ps -ww -u "$(id -u)" -o pid=,args= 2>/dev/null | awk \'tolower($2) ~ /(^|\\/)antigravity$/ && $0 !~ /--type=/ {print $1}\')',
  'if [ -n "$PIDS" ]; then kill -TERM $PIDS >/dev/null 2>&1 || true; i=0; while [ "$i" -lt 35 ]; do alive=0; for p in $PIDS; do kill -0 "$p" 2>/dev/null && alive=1; done; [ "$alive" -eq 0 ] && break; sleep 0.2; i=$((i+1)); done; for p in $PIDS; do kill -0 "$p" 2>/dev/null && kill -KILL "$p" 2>/dev/null || true; done; sleep 0.4; fi',
  'exec "$BIN" "$@"',
].join('\n');

const WIN32_RESTART_PS = [
  'Start-Sleep -Milliseconds 250;',
  '$e=$env:AGY_OASIS_RELAUNCH_EXE; $j=$env:AGY_OASIS_RELAUNCH_ARGS_JSON;',
  'Remove-Item Env:AGY_OASIS_RELAUNCH_EXE,Env:AGY_OASIS_RELAUNCH_ARGS_JSON -ErrorAction SilentlyContinue;',
  '$p=Get-Process -Name Antigravity -ErrorAction SilentlyContinue;',
  'if($p){$p|Stop-Process -ErrorAction SilentlyContinue; $p|Wait-Process -Timeout 7 -ErrorAction SilentlyContinue; $p|Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 400};',
  '$a=@(); if($j){$a=@(ConvertFrom-Json $j)}; $q=($a|ForEach-Object{\'"\'+(($_ -replace \'(\\\\*)"\',\'$1$1\\"\') -replace \'(\\\\+)$\',\'$1$1\')+\'"\'})-join \' \'; if($e){if($q){Start-Process -FilePath $e -ArgumentList $q}else{Start-Process -FilePath $e}}',
].join(' ');

export function buildRelaunchArgs(opts: RelaunchArgsOptions = {}): string[] {
  const out: string[] = [DEBUG_FLAG];
  if (opts.proxyUrl?.trim()) {
    out.push(`--proxy-server=${normalizeChromiumProxyServer(opts.proxyUrl)}`, '--disable-quic');
    if (opts.proxyBypassList?.trim()) out.push(`--proxy-bypass-list=${normalizeChromiumBypass(opts.proxyBypassList)}`);
  }
  if (opts.disableHttp2) out.push('--disable-http2');
  if (Array.isArray(opts.extraArgs)) {
    for (const arg of opts.extraArgs) {
      if (typeof arg === 'string' && arg.trim() && !out.includes(arg.trim())) out.push(arg.trim());
    }
  }
  return out;
}

export function isRemoteSshEnvironment(
  env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform,
): boolean {
  if (platform === 'win32' || env.WSL_DISTRO_NAME || env.WSL_INTEROP || env.DISPLAY || env.WAYLAND_DISPLAY) return false;
  return Boolean(env.ANTIGRAVITY_VSCODE_HOST === '1' || env.SSH_CONNECTION || env.SSH_CLIENT || env.SSH_TTY);
}

function quotePosixArg(arg: string): string {
  return /^[A-Za-z0-9_./:=+-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, "'\\''")}'`;
}

function quoteWin32Arg(arg: string): string {
  if (/^[A-Za-z0-9_./:=+-]+$/.test(arg)) return arg;
  const escaped = arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1').replace(/%/g, '%%');
  return `"${escaped}"`;
}

export function manualLaunchCommand(opts: {
  platform?: NodeJS.Platform; appPath?: string; proxyUrl?: string; proxyBypassList?: string; disableHttp2?: boolean;
} = {}): string {
  const platform = opts.platform ?? process.platform;
  const rawArgs = buildRelaunchArgs(opts);
  const rawProxy = opts.proxyUrl?.trim() ?? '';
  const maskedProxy = rawProxy ? maskLauncherProxyUrl(rawProxy) : '';
  const bypass = opts.proxyBypassList?.trim() || 'localhost,127.0.0.1,::1';
  if (platform === 'win32') {
    const exe = opts.appPath ?? '%LOCALAPPDATA%\\Programs\\Antigravity\\Antigravity.exe';
    const quotedExe = opts.appPath ? quoteWin32Arg(exe) : `"${exe}"`;
    return `${quotedExe} ${rawArgs.map(quoteWin32Arg).join(' ')}`;
  }
  const args = rawArgs.map(quotePosixArg).join(' ');
  if (platform === 'darwin') {
    const envPairs = maskedProxy
      ? [
          `HTTP_PROXY=${maskedProxy}`, `HTTPS_PROXY=${maskedProxy}`, `ALL_PROXY=${maskedProxy}`, `GRPC_PROXY=${maskedProxy}`,
          `NO_PROXY=${bypass}`, 'NODE_USE_ENV_PROXY=1', `AGY_OASIS_PROXY_SPEC=${maskedProxy}|${bypass}|${opts.disableHttp2 ? 'h1' : 'auto'}`,
          ...(opts.disableHttp2 ? ['GODEBUG=http2client=0'] : []),
        ].map((pair) => `--env ${quotePosixArg(pair)}`).join(' ') + ' '
      : (opts.disableHttp2 ? '--env GODEBUG=http2client=0 ' : '');
    const appArg = `'${(opts.appPath ?? '/Applications/Antigravity.app').replace(/'/g, "'\\''")}'`;
    return `open ${envPairs}-na ${appArg} --args ${args}`;
  }
  return `${quotePosixArg(opts.appPath ?? 'antigravity')} ${args}`;
}

export interface ScheduleRelaunchOptions extends RelaunchArgsOptions {
  dataDir: string; platform?: NodeJS.Platform; appPath?: string; env?: NodeJS.ProcessEnv;
  restartExisting?: boolean; clearProxyEnv?: boolean; bypassBreaker?: boolean; dryRun?: boolean;
  spawnFn?: typeof spawn;
}

export function scheduleRelaunch(opts: ScheduleRelaunchOptions): { scheduled: boolean; reason: string; command: string } {
  const platform = opts.platform ?? process.platform;
  const command = manualLaunchCommand({
    platform, appPath: opts.appPath, proxyUrl: opts.proxyUrl, proxyBypassList: opts.proxyBypassList, disableHttp2: opts.disableHttp2,
  });
  const breaker = new ColdStartCircuitBreaker(opts.dataDir);
  if (!opts.bypassBreaker) {
    const check = breaker.canAttempt();
    if (!check.allowed) return { scheduled: false, reason: check.reason ?? 'blocked', command };
  }
  if (opts.dryRun) return { scheduled: true, reason: 'dry-run', command };

  const args = buildRelaunchArgs(opts);
  const childEnv = buildRelaunchProcessEnv(opts);
  const spawnFn = opts.spawnFn ?? spawn;

  const spawnDetached = (cmd: string, spawnArgs: string[], extra: Record<string, unknown> = {}) => {
    const child = spawnFn(cmd, spawnArgs, { detached: true, stdio: 'ignore', env: childEnv, ...extra });
    child.on?.('error', () => {});
    child.unref?.();
  };

  try {
    if (platform === 'darwin') {
      const app = opts.appPath ?? '/Applications/Antigravity.app';
      const openArgs = [...buildMacosOpenEnvArgs(opts), '-n', '-a', app, '--args', ...args];
      if (opts.restartExisting) {
        spawnDetached('/bin/sh', ['-c', MACOS_RESTART_SH, '--', ...openArgs]);
        if (!opts.bypassBreaker) breaker.recordAttempt();
        return { scheduled: true, reason: 'restarted-macos', command };
      }
      spawnDetached('/usr/bin/open', openArgs);
      if (!opts.bypassBreaker) breaker.recordAttempt();
      return { scheduled: true, reason: 'launched-macos', command };
    }
    if (platform === 'win32') {
      const srcEnv = opts.env ?? process.env;
      const localExe = join(srcEnv.LOCALAPPDATA ?? '', 'Programs', 'Antigravity', 'Antigravity.exe');
      const progExe = join(srcEnv.ProgramFiles ?? '', 'Antigravity', 'Antigravity.exe');
      const exe = opts.appPath ?? (existsSync(localExe) || !srcEnv.ProgramFiles || !existsSync(progExe) ? localExe : progExe);
      if (opts.restartExisting) {
        const psBin = srcEnv.SystemRoot
          ? join(srcEnv.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
          : 'powershell.exe';
        const psEnv = { ...childEnv, AGY_OASIS_RELAUNCH_EXE: exe, AGY_OASIS_RELAUNCH_ARGS_JSON: JSON.stringify(args) };
        const child = spawnFn(psBin, ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', WIN32_RESTART_PS], {
          detached: true, stdio: 'ignore', env: psEnv, windowsHide: true,
        });
        child.on?.('error', () => {}); child.unref?.();
        if (!opts.bypassBreaker) breaker.recordAttempt();
        return { scheduled: true, reason: 'restarted-win32', command };
      }
      spawnDetached(exe, args, { windowsHide: true });
      if (!opts.bypassBreaker) breaker.recordAttempt();
      return { scheduled: true, reason: 'launched-win32', command };
    }
    const bin = opts.appPath ?? 'antigravity';
    if (opts.restartExisting) {
      spawnDetached('/bin/sh', ['-c', LINUX_RESTART_SH, '--', bin, ...args]);
      if (!opts.bypassBreaker) breaker.recordAttempt();
      return { scheduled: true, reason: 'restarted-linux', command };
    }
    spawnDetached(bin, args);
    if (!opts.bypassBreaker) breaker.recordAttempt();
    return { scheduled: true, reason: 'launched-linux', command };
  } catch {
    return { scheduled: false, reason: 'spawn-failed', command };
  }
}
