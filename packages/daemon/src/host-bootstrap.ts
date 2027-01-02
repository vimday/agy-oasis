import { execFile, execFileSync } from 'node:child_process';
import { win32 as win32Path } from 'node:path';
import { promisify } from 'node:util';
import {
  ColdStartCircuitBreaker,
  isRemoteSshEnvironment,
  scheduleRelaunch,
  type TargetManager,
} from '@agy-oasis/host-bridge';
import type { OasisPaths } from '@agy-oasis/protocol';
import { doesEnvMatchProxySpec, type PowerServices } from '@agy-oasis/power-services';
import type { SettingsStore } from '@agy-oasis/store';
import type { DiagnosticsRing } from './diagnostics-ring.js';
import { buildAuthenticatedProxyUrl, getCachedProxyPassword, isProxyConfigured, loadVaultProxyPassword } from './rpc/proxy-helper.js';

const COLD_START_MAX_HOST_AGE_SEC = 300;
const BOOTSTRAP_GRACE_MS = 4000;
const READY_CLOCK_SKEW_MS = 5000;
const HAS_DEBUG_PORT_ARG_RE = /(?:^|\s)--remote-debugging-port(?:=|\s|$)/;
const MACOS_MAIN_BIN_SUFFIX = '/Contents/MacOS/Antigravity';

export interface HostProcessInfo {
  appPath?: string;
  ageSec: number | null;
  hasDebugArg?: boolean;
}

export interface MacosHostCandidate {
  pid: string;
  appPath: string;
  ageSec: number;
}

export function selectMacosHostCandidates(psCommOutput: string): MacosHostCandidate[] {
  const candidates: MacosHostCandidate[] = [];
  for (const line of psCommOutput.split(/\r?\n/)) {
    const m = line.trim().match(/^(\d+)\s+(\S+)\s+(.+?)\s*$/);
    if (!m) continue;
    const [, pid, etime, comm] = m;
    if (!comm!.endsWith(MACOS_MAIN_BIN_SUFFIX) || comm!.includes('/Contents/Frameworks/')) continue;
    const ageSec = parsePosixEtimeSec(etime!);
    if (ageSec === null) continue;
    candidates.push({ pid: pid!, appPath: comm!.slice(0, -MACOS_MAIN_BIN_SUFFIX.length), ageSec });
  }
  return candidates.sort((a, b) => a.ageSec - b.ageSec);
}

// A freshly started editor can already contain restored or unsaved work, so
// auto-relaunch is opt-in (env var or persisted settings) and always vetoable.
export function hostAutoRelaunchEnabled(env: NodeJS.ProcessEnv, persisted = false): boolean {
  if (env.AGY_OASIS_NO_AUTO_RELAUNCH === '1') return false;
  return env.AGY_OASIS_AUTO_RELAUNCH === '1' || Boolean(persisted);
}

export function parsePosixEtimeSec(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  let days = 0;
  let rest = s;
  const dash = rest.indexOf('-');
  if (dash !== -1) {
    days = Number.parseInt(rest.slice(0, dash), 10);
    if (!Number.isFinite(days) || days < 0) return null;
    rest = rest.slice(dash + 1);
  }
  const parts = rest.split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return days * 86400 + parts[0]! * 60 + parts[1]!;
  if (parts.length === 3) return days * 86400 + parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  return null;
}

export function detectHostProcessInfo(
  platform: NodeJS.Platform = process.platform,
  execFn: (file: string, args: readonly string[], options: { encoding: 'utf8'; timeout: number; windowsHide?: boolean }) => string = (f, a, o) => execFileSync(f, a, o),
): HostProcessInfo {
  try {
    if (platform === 'darwin') {
      const out = execFn('/bin/ps', ['-axww', '-o', 'pid=,etime=,comm='], { encoding: 'utf8', timeout: 1500 });
      for (const cand of selectMacosHostCandidates(out)) {
        let args = '';
        try {
          args = execFn('/bin/ps', ['-ww', '-p', cand.pid, '-o', 'args='], { encoding: 'utf8', timeout: 1500 });
        } catch {
          continue;
        }
        if (args.includes('--type=')) continue;
        return {
          appPath: cand.appPath,
          ageSec: cand.ageSec,
          hasDebugArg: HAS_DEBUG_PORT_ARG_RE.test(args),
        };
      }
      return { ageSec: null };
    }
    if (platform === 'linux') {
      const out = execFn('ps', ['-eww', '-o', 'etime=,args='], { encoding: 'utf8', timeout: 1500 });
      let best: HostProcessInfo | null = null;
      for (const line of out.split(/\r?\n/)) {
        const m = line.trim().match(/^(\S+)\s+(\S+)(?:\s+(.*))?$/);
        if (!m || !/(?:^|\/)antigravity$/i.test(m[2]!) || (m[3] ?? '').includes('--type=')) continue;
        const ageSec = parsePosixEtimeSec(m[1]!);
        if (ageSec === null) continue;
        if (!best || best.ageSec === null || ageSec < best.ageSec) {
          best = { appPath: m[2]!, ageSec, hasDebugArg: HAS_DEBUG_PORT_ARG_RE.test(m[3] ?? '') };
        }
      }
      return best ?? { ageSec: null };
    }
    if (platform === 'win32') {
      const psExe = win32Path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const script = "Get-CimInstance Win32_Process -Filter \"Name='Antigravity.exe'\" | Where-Object { $_.CommandLine -notmatch '--type=' } | Sort-Object CreationDate -Descending | Select-Object -First 1 | ForEach-Object { $age=[int]((Get-Date)-$_.CreationDate).TotalSeconds; \"$age|$($_.ExecutablePath)|$($_.CommandLine)\" }";
      const out = execFn(psExe, ['-NoProfile', '-Command', script], {
        encoding: 'utf8', timeout: 2500, windowsHide: true,
      }).trim();
      if (!out) return { ageSec: null };
      const [rawAge, rawExe, ...rest] = out.split('|');
      const age = Number.parseInt(rawAge ?? '', 10);
      return {
        appPath: rawExe?.trim() || undefined,
        ageSec: Number.isFinite(age) && age >= 0 ? age : null,
        hasDebugArg: HAS_DEBUG_PORT_ARG_RE.test(rest.join('|')),
      };
    }
  } catch {}
  return { ageSec: null };
}

const execFileAsync = promisify(execFile);

export async function detectHostProcessInfoAsync(
  platform: NodeJS.Platform = process.platform,
): Promise<HostProcessInfo> {
  const run = async (file: string, args: readonly string[], timeout: number, windowsHide = false): Promise<string> => {
    const { stdout } = await execFileAsync(file, [...args], { encoding: 'utf8', timeout, windowsHide });
    return stdout;
  };
  try {
    if (platform === 'darwin') {
      const out = await run('/bin/ps', ['-axww', '-o', 'pid=,etime=,comm='], 1500);
      for (const cand of selectMacosHostCandidates(out)) {
        let args = '';
        try { args = await run('/bin/ps', ['-ww', '-p', cand.pid, '-o', 'args='], 1500); } catch { continue; }
        if (args.includes('--type=')) continue;
        return { appPath: cand.appPath, ageSec: cand.ageSec, hasDebugArg: HAS_DEBUG_PORT_ARG_RE.test(args) };
      }
      return { ageSec: null };
    }
    if (platform === 'linux') {
      const out = await run('ps', ['-eww', '-o', 'etime=,args='], 1500);
      let best: HostProcessInfo | null = null;
      for (const line of out.split(/\r?\n/)) {
        const m = line.trim().match(/^(\S+)\s+(\S+)(?:\s+(.*))?$/);
        if (!m || !/(?:^|\/)antigravity$/i.test(m[2]!) || (m[3] ?? '').includes('--type=')) continue;
        const ageSec = parsePosixEtimeSec(m[1]!);
        if (ageSec === null) continue;
        if (!best || best.ageSec === null || ageSec < best.ageSec) {
          best = { appPath: m[2]!, ageSec, hasDebugArg: HAS_DEBUG_PORT_ARG_RE.test(m[3] ?? '') };
        }
      }
      return best ?? { ageSec: null };
    }
    if (platform === 'win32') {
      const psExe = win32Path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const script = "Get-CimInstance Win32_Process -Filter \"Name='Antigravity.exe'\" | Where-Object { $_.CommandLine -notmatch '--type=' } | Sort-Object CreationDate -Descending | Select-Object -First 1 | ForEach-Object { $age=[int]((Get-Date)-$_.CreationDate).TotalSeconds; \"$age|$($_.ExecutablePath)|$($_.CommandLine)\" }";
      const out = (await run(psExe, ['-NoProfile', '-Command', script], 2500, true)).trim();
      if (!out) return { ageSec: null };
      const [rawAge, rawExe, ...rest] = out.split('|');
      const age = Number.parseInt(rawAge ?? '', 10);
      return { appPath: rawExe?.trim() || undefined, ageSec: Number.isFinite(age) && age >= 0 ? age : null, hasDebugArg: HAS_DEBUG_PORT_ARG_RE.test(rest.join('|')) };
    }
  } catch {}
  return { ageSec: null };
}

export function detectMacosHostProcessInfo(): HostProcessInfo {
  return process.platform === 'darwin' ? detectHostProcessInfo('darwin') : { ageSec: null };
}

export function markHostBootstrapReady(opts: {
  paths: OasisPaths;
  settings: SettingsStore;
  env: NodeJS.ProcessEnv;
  cdpReady: boolean;
}): void {
  if (!opts.cdpReady) return;
  const proxy = opts.settings.getConfig().proxy;
  const proxyReady = !isProxyConfigured(proxy) || doesEnvMatchProxySpec(opts.env, proxy);
  if (!proxyReady) return;
  try {
    new ColdStartCircuitBreaker(opts.paths.pluginDataDir).recordReady();
  } catch {}
}

/**
 * Explicitly requested cold-start bootstrap. The desktop entry point checks
 * opt-in before scheduling this work. A veto or an older host skips relaunch.
 */
export function scheduleHostColdStartBootstrap(opts: {
  paths: OasisPaths;
  settings: SettingsStore;
  power: PowerServices;
  env: NodeJS.ProcessEnv;
  getTargetManager: () => TargetManager | null;
  diagnostics: DiagnosticsRing;
  isClosing: () => boolean;
  delayMs?: number;
  detectHostFn?: () => HostProcessInfo | Promise<HostProcessInfo>;
  relaunchFn?: typeof scheduleRelaunch;
}): ReturnType<typeof setTimeout> | null {
  if (opts.env.AGY_OASIS_NO_AUTO_RELAUNCH === '1' || isRemoteSshEnvironment(opts.env)) return null;
  if (process.platform !== 'darwin' && process.platform !== 'linux' && process.platform !== 'win32') return null;

  const timer = setTimeout(() => {
    void (async () => {
      if (opts.isClosing()) return;
      const cfg = opts.settings.getConfig();
      const cdpReady = Boolean(opts.getTargetManager()?.getHealth().debugPortReached);
      const proxyConfigured = isProxyConfigured(cfg.proxy);
      const proxyReady = !proxyConfigured || doesEnvMatchProxySpec(opts.env, cfg.proxy);

      if (cdpReady && proxyReady) {
        markHostBootstrapReady({ paths: opts.paths, settings: opts.settings, env: opts.env, cdpReady: true });
        return;
      }

      const hostInfo = opts.detectHostFn ? await opts.detectHostFn() : await detectHostProcessInfoAsync();
      if (opts.isClosing()) return;
      if (hostInfo.hasDebugArg && proxyReady) {
        opts.diagnostics.record('info', 'daemon', 'HOST_CDP_PENDING', 'Host already launched with CDP flag; waiting for DevTools attach');
        return;
      }
      const lastReadyAt = new ColdStartCircuitBreaker(opts.paths.pluginDataDir).getLastReadyAt();
      const hostStartedAtMs = hostInfo.ageSec !== null ? Date.now() - hostInfo.ageSec * 1000 : null;
      const alreadyVerifiedSession = hostStartedAtMs !== null && lastReadyAt > 0 && hostStartedAtMs < lastReadyAt - READY_CLOCK_SKEW_MS;
      if (hostInfo.ageSec === null || hostInfo.ageSec > COLD_START_MAX_HOST_AGE_SEC || alreadyVerifiedSession) {
        const hostLabel = hostInfo.appPath ? ` (${hostInfo.appPath})` : '';
        opts.diagnostics.record(
          'info',
          'daemon',
          'HOST_RELAUNCH_NEEDED',
          `Host active (${hostInfo.ageSec ?? '?'}s)${hostLabel}; manual relaunch available for ${!cdpReady ? 'CDP' : 'proxy'}`,
        );
        return;
      }

      const pw = proxyConfigured ? (getCachedProxyPassword(opts.power) || await loadVaultProxyPassword(opts.power)) : '';
      if (opts.isClosing()) return;
      const proxyUrl = proxyConfigured ? (buildAuthenticatedProxyUrl(cfg.proxy, pw) || undefined) : undefined;
      const res = (opts.relaunchFn ?? scheduleRelaunch)({
        dataDir: opts.paths.pluginDataDir,
        appPath: hostInfo.appPath,
        proxyUrl,
        proxyBypassList: cfg.proxy.bypassList,
        disableHttp2: cfg.proxy.disableHttp2,
        restartExisting: true,
        clearProxyEnv: !proxyUrl,
      });
      opts.diagnostics.record(
        res.scheduled ? 'info' : 'warn',
        'daemon',
        'HOST_AUTO_BOOTSTRAP',
        res.scheduled
          ? `Promoted cold-start host (${hostInfo.ageSec}s) with CDP${proxyUrl ? ' + proxy' : ''}`
          : `Auto-bootstrap skipped: ${res.reason}`,
      );
    })().catch((err) => {
      if (!opts.isClosing()) {
        opts.diagnostics.record('warn', 'daemon', 'HOST_BOOTSTRAP_FAILED', err instanceof Error ? err.message : 'Automatic relaunch unavailable');
      }
    });
  }, opts.delayMs ?? BOOTSTRAP_GRACE_MS);
  timer.unref?.();
  return timer;
}
