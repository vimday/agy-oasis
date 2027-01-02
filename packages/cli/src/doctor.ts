import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, win32 as win32Path } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatLatencyMs,
  formatUptimeSeconds,
  getOasisPaths,
  OASIS_PROTOCOL_VERSION,
  type DiagnosticsSnapshot,
  type OasisPathEnv,
  type ServerInfo,
} from '@agy-oasis/protocol';
import { OasisDb, PackManager, SettingsStore } from '@agy-oasis/store';
import { readActiveDebugPort, resolveDevToolsPortFile } from '@agy-oasis/host-bridge';
import { OfficialQuotaService, resolveAgyBinaryPath, resolveLanguageServerEndpoint } from '@agy-oasis/telemetry';
import { hostAutoRelaunchEnabled, OasisUpdateService, readLiveServerInfo, resolvePluginDir } from '@agy-oasis/daemon';
import type { CliIo } from './commands.js';

function probeFirstBinary(candidates: string[], args: string[]): { ok: boolean; path: string | null; output?: string } {
  for (const binPath of candidates) {
    if (!binPath || !existsSync(binPath)) continue;
    try {
      const out = execFileSync(binPath, args, { encoding: 'utf8', timeout: 2000 }).trim();
      if (out.includes('"ok":true')) {
        return { ok: true, path: binPath, output: out };
      }
    } catch {
      // Try next candidate
    }
  }
  return { ok: false, path: null };
}

async function fetchLiveDiagnostics(live: ServerInfo | null): Promise<DiagnosticsSnapshot | null> {
  if (!live) return null;
  try {
    const res = await fetch(`http://${live.host}:${live.port}/api/diagnostics?limit=25`, {
      headers: { 'X-Sidecar-Token': live.token },
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    return (await res.json()) as DiagnosticsSnapshot;
  } catch {
    return null;
  }
}

export async function cmdDoctor(flags: Set<string>, io: CliIo): Promise<number> {
  const env = (io.env ?? process.env) as OasisPathEnv & NodeJS.ProcessEnv;
  const paths = getOasisPaths(env, 'cli');
  const [major, minor] = process.versions.node.split('.').map(Number);
  const nodeOk = major > 22 || (major === 22 && minor >= 14);
  let db: OasisDb | null = null;
  let settings: SettingsStore | null = null;
  try {
    db = new OasisDb({ dbPath: paths.dbPath });
    settings = new SettingsStore({ db, configPath: paths.configPath });
  } catch {
    try { db?.close(); } catch {}
    db = null;
    settings = null;
  }
  const packs = new PackManager({ packsDir: paths.packsDir });
  try {
    const live = readLiveServerInfo(env);
    const portFile = resolveDevToolsPortFile({ env });
    const cdpPort = readActiveDebugPort(portFile);
    const here = dirname(fileURLToPath(import.meta.url));
    const userHome = env.HOME || env.USERPROFILE || homedir();
    const installedPluginDir = resolvePluginDir(env);
    const installedPluginBin = join(installedPluginDir, 'bin');
    const pluginInstalled = existsSync(join(installedPluginDir, 'plugin.json'));
    const dbVersion = db ? db.getMigrationVersion() : 0;
    const dbOk = dbVersion >= 1;
    const localBinDir = env.AGY_OASIS_BIN_DIR || join(userHome, '.local', 'bin');
    const rawPath = process.platform === 'win32' ? (env.PATH ?? env.Path ?? env.path ?? '') : (env.PATH || '');
    const pathEntries = rawPath.split(process.platform === 'win32' ? ';' : ':').filter(Boolean);
    const normPath = (p: string) => (process.platform === 'win32' ? p.trim().replace(/^"+|"+$/g, '').replace(/[\\/]+$/, '').toLowerCase() : p.replace(/\/+$/, ''));
    const inPath = pathEntries.some((entry) => normPath(entry) === normPath(localBinDir));
    const pathHint = inPath
      ? null
      : process.platform === 'win32'
        ? `Add ${localBinDir} to PATH (PowerShell: [Environment]::SetEnvironmentVariable('PATH', [Environment]::GetEnvironmentVariable('PATH','User') + ';${localBinDir}', 'User'))`
        : `Add ${localBinDir} to PATH (export PATH="$HOME/.local/bin:$PATH")`;
    const hookName = process.platform === 'win32' ? 'agy-oasis-hook.exe' : 'agy-oasis-hook';

    const nativeHook = probeFirstBinary(
      [
        join(installedPluginBin, hookName),
        join(here, '../bin', hookName),
        join(here, '../../bin', hookName),
        join(here, '../../plugin/bin', hookName),
        join(here, '../../native/hook-probe/dist', hookName),
        join(process.cwd(), 'dist/plugin/bin', hookName),
        join(process.cwd(), 'native/hook-probe/dist', hookName),
      ],
      ['--probe'],
    );
    const audioComp = process.platform === 'darwin'
      ? probeFirstBinary(
          [
            join(installedPluginBin, 'OasisAudioCompanion'),
            join(here, '../bin', 'OasisAudioCompanion'),
            join(here, '../../bin', 'OasisAudioCompanion'),
            join(here, '../../native/audio-macos/dist', 'OasisAudioCompanion'),
            join(process.cwd(), 'dist/plugin/bin', 'OasisAudioCompanion'),
            join(process.cwd(), 'native/audio-macos/dist', 'OasisAudioCompanion'),
          ],
          ['--probe'],
        )
      : { ok: false, path: null };

    const verbose = flags.has('--verbose') || flags.has('-V') || flags.has('-v');
    const diagnostics = verbose || flags.has('--json') ? await fetchLiveDiagnostics(live) : null;
    const agyCliPath = resolveAgyBinaryPath(undefined, env);
    const lsEndpoint = resolveLanguageServerEndpoint(env);
    const rawQuota = db ? new OfficialQuotaService({ db, env, binaryPath: null, lsQuotaFetcher: null }).getLatest() : null;
    const nowMs = Date.now();
    const bucketLive = (b?: { resetTime?: string | null }) => !b?.resetTime || Number.isNaN(Date.parse(b.resetTime)) || Date.parse(b.resetTime) > nowMs;
    const hasLiveBucket = Boolean(
      (rawQuota?.primary5h && bucketLive(rawQuota.primary5h)) || (rawQuota?.primary7d && bucketLive(rawQuota.primary7d)),
    );
    const cachedQuota = rawQuota && hasLiveBucket ? rawQuota : null;
    const hooksSockReady = Boolean(live && (process.platform === 'win32'
      ? existsSync(paths.pipeEndpointPath)
      : existsSync(live.udsPath || paths.hooksSockPath)));
    const updateState = db
      ? new OasisUpdateService({ db, env }).getState()
      : { channel: 'stable' as const, latestVersion: null, updateAvailable: false };
    const autoRelaunchPersisted = settings ? settings.getConfig().updates.autoRelaunchHost : false;
    const autoRelaunchVetoed = env.AGY_OASIS_NO_AUTO_RELAUNCH === '1';
    const autoRelaunchEffective = hostAutoRelaunchEnabled(env, autoRelaunchPersisted);
    const autoRelaunchSource = autoRelaunchVetoed
      ? 'vetoed'
      : env.AGY_OASIS_AUTO_RELAUNCH === '1'
        ? 'env'
        : autoRelaunchPersisted
          ? 'config'
          : 'off';
    const recoveryHint = cdpPort
      ? null
      : 'Antigravity restarted without CDP (common after app updates). Run "agy-oasis relaunch" or click Relaunch in Oasis -> Health / Diagnostics.';
    let spoolBytes = 0;
    try { spoolBytes = existsSync(paths.spoolPath) ? statSync(paths.spoolPath).size : 0; } catch {}

    const report = {
      ok: nodeOk && dbOk,
      version: OASIS_PROTOCOL_VERSION,
      nodeVersion: process.versions.node,
      nodeSupported: nodeOk,
      oasisHome: paths.oasisHome,
      dbMigrationVersion: dbVersion,
      dbOk,
      pluginInstalled,
      daemonAlive: Boolean(live),
      daemonPort: live?.port ?? null,
      hooksSockReady,
      spoolBytes,
      cdpDebugPort: cdpPort,
      stageYielded: diagnostics ? Boolean(diagnostics.gauges.stageYielded) : null,
      autoRelaunchHost: autoRelaunchEffective,
      autoRelaunchSource,
      recoveryHint,
      agyCliAvailable: Boolean(agyCliPath),
      agyCliPath,
      lsQuotaAvailable: Boolean(lsEndpoint),
      quotaSource: cachedQuota?.source ?? 'unavailable',
      quota5hPct: cachedQuota?.primary5h && bucketLive(cachedQuota.primary5h) ? Math.round(cachedQuota.primary5h.remainingFraction * 100) : null,
      quota7dPct: cachedQuota?.primary7d && bucketLive(cachedQuota.primary7d) ? Math.round(cachedQuota.primary7d.remainingFraction * 100) : null,
      nativeHookAvailable: nativeHook.ok,
      nativeHookPath: nativeHook.path,
      audioCompanionAvailable: audioComp.ok,
      audioCompanionPath: audioComp.path,
      packsCount: packs.listSummaries().length,
      updateChannel: updateState.channel,
      latestVersion: updateState.latestVersion,
      updateAvailable: updateState.updateAvailable,
      pathHint,
      ...(diagnostics ? { diagnostics } : {}),
    };

    if (flags.has('--json')) {
      io.stdout(JSON.stringify(report, null, 2) + '\n');
    } else {
      io.stdout(`Oasis Doctor v${report.version}\n`);
      io.stdout(`  Node.js        : v${report.nodeVersion} (${nodeOk ? 'OK' : 'UPGRADE >=22.14'})\n`);
      io.stdout(`  Oasis Home     : ${report.oasisHome}\n`);
      io.stdout(`  SQLite Schema  : v${report.dbMigrationVersion} (${dbOk ? 'OK' : 'ERROR'})\n`);
      io.stdout(`  Plugin Install : ${pluginInstalled ? `installed [${installedPluginDir}]` : 'not installed (run agy-oasis install)'}\n`);
      io.stdout(`  Sidecar Daemon : ${live ? `LIVE on 127.0.0.1:${live.port} (pid ${live.pid})` : 'offline (CLI headless ready)'}\n`);
      const ipcLabel = process.platform === 'win32'
        ? (hooksSockReady ? 'named pipe ready' : 'named pipe offline')
        : (hooksSockReady ? 'hooks.sock ready' : 'hooks.sock absent');
      io.stdout(`  Hooks IPC      : ${ipcLabel} · spool.jsonl ${spoolBytes} B\n`);
      io.stdout(`  CDP Debug Port : ${cdpPort ? `127.0.0.1:${cdpPort}` : 'unavailable (Sidecar-only mode)'}\n`);
      if (report.stageYielded !== null) io.stdout(`  Stage Yielded  : ${report.stageYielded ? 'yes (composer top overlay active)' : 'no (stage visible)'}\n`);
      io.stdout(`  Auto-Relaunch  : ${autoRelaunchSource === 'vetoed' ? 'disabled (AGY_OASIS_NO_AUTO_RELAUNCH=1)' : autoRelaunchEffective ? `enabled (${autoRelaunchSource})` : 'disabled (opt-in — run "agy-oasis relaunch auto-on" to enable)'}\n`);
      if (recoveryHint) io.stdout(`  Recovery Hint  : ${recoveryHint}\n`);
      io.stdout(`  Quota Feed     : ${cachedQuota ? `${cachedQuota.source} (5h ${report.quota5hPct ?? '—'}% · 7d ${report.quota7dPct ?? '—'}%)` : lsEndpoint ? 'language-server ready (awaiting refresh)' : agyCliPath ? `agy CLI ready [${agyCliPath}]` : 'no cached snapshot (Sidecar LS or agy CLI needed)'}\n`);
      io.stdout(`  agy CLI        : ${agyCliPath ? `found [${agyCliPath}]` : 'not installed (Desktop LS quota active when Sidecar runs)'}\n`);
      io.stdout(`  Native C Hook  : ${nativeHook.ok ? `ready [${nativeHook.path}]` : 'JS fallback active'}\n`);
      io.stdout(`  Audio Helper   : ${audioComp.ok ? `CoreAudio ready [${audioComp.path}]` : 'WebAudio fallback'}\n`);
      if (updateState.updateAvailable && updateState.latestVersion) {
        io.stdout(`  Update         : v${report.version} -> v${updateState.latestVersion} (run agy-oasis update)\n`);
      }
      if (pathHint) io.stdout(`  PATH Hint      : ${pathHint}\n`);
      if (verbose) {
        if (!diagnostics) {
          io.stdout('  Diagnostics    : unavailable (daemon offline)\n');
        } else {
          const gaugeText = Object.entries(diagnostics.gauges).map(([k, v]) => `${k}=${v}`).join(' ');
          io.stdout(`  Diagnostics    : uptime ${formatUptimeSeconds(diagnostics.uptimeSec)} · ${diagnostics.events.length}/${diagnostics.capacity} events (total ${diagnostics.totalRecorded})\n`);
          if (gaugeText) io.stdout(`  Live Gauges    : ${gaugeText}\n`);
          for (const ev of diagnostics.events.slice(-12)) {
            const dur = ev.durationMs !== undefined ? ` (${formatLatencyMs(ev.durationMs)})` : '';
            io.stdout(`    [${ev.level.toUpperCase()}][${ev.category}] ${ev.code}${dur} — ${ev.message}\n`);
          }
        }
      }
    }
    return report.ok ? 0 : 1;
  } finally {
    db?.close();
  }
}

export async function cmdValidate(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const targetDir = resolve(args[0] ?? './dist/plugin');
  const manifestPath = join(targetDir, 'plugin.json');
  const checks: Array<{ name: string; ok: boolean; detail?: string }> = [];

  if (!existsSync(manifestPath)) {
    checks.push({ name: 'plugin.json', ok: false, detail: `Missing at ${manifestPath}` });
  } else {
    try {
      const m = JSON.parse(readFileSync(manifestPath, 'utf8')) as { name?: string; version?: string };
      checks.push({ name: 'plugin.json', ok: m.name === 'agy-oasis' && Boolean(m.version), detail: `${m.name}@${m.version}` });
    } catch (err) {
      checks.push({ name: 'plugin.json', ok: false, detail: String(err) });
    }
  }

  try {
    const cmdEnv = io.env ?? process.env;
    const agyBin = resolveAgyBinaryPath(undefined, cmdEnv) ?? 'agy';
    const cmdArgs = ['plugin', 'validate', targetDir, '--strict', '--json'];
    const execOpts = { encoding: 'utf8' as const, timeout: 10_000, env: cmdEnv };
    let agyOut: string;
    if (process.platform === 'win32' && /\.ps1$/i.test(agyBin)) {
      const psExe = win32Path.join(cmdEnv.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      agyOut = execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-File', agyBin, ...cmdArgs], execOpts);
    } else if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(agyBin)) {
      if ([agyBin, ...cmdArgs].some((a) => /[&|<>^%!\r\n"]/.test(a))) throw new Error('Unsafe cmd.exe metacharacter in validate path');
      const q = (s: string) => (/[\s,;=()]/.test(s) ? `"${s}"` : s);
      const cmdLine = `"${q(agyBin)} ${cmdArgs.map(q).join(' ')}"`;
      const res = spawnSync(cmdEnv.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmdLine], { ...execOpts, windowsVerbatimArguments: true });
      if (res.error) throw res.error;
      if (res.status !== 0) throw new Error((res.stderr || res.stdout || `cmd.exe exited with code ${res.status}`).trim());
      agyOut = res.stdout ?? '';
    } else {
      agyOut = execFileSync(agyBin, cmdArgs, execOpts);
    }
    checks.push({ name: 'agy-plugin-validate', ok: true, detail: agyOut.trim().slice(0, 200) });
  } catch (err) {
    checks.push({ name: 'agy-plugin-validate', ok: false, detail: err instanceof Error ? err.message : String(err) });
  }

  const allOk = checks.every((c) => c.ok);
  if (flags.has('--json')) {
    io.stdout(JSON.stringify({ ok: allOk, targetDir, checks }, null, 2) + '\n');
  } else {
    for (const c of checks) {
      io.stdout(`${c.ok ? '✓' : '✗'} ${c.name}: ${c.detail ?? ''}\n`);
    }
  }
  return allOk ? 0 : 1;
}

export function resolveInstallScriptPath(
  mode: 'install' | 'uninstall',
  opts: { here?: string; cwd?: string; platform?: NodeJS.Platform } = {},
): string | null {
  const here = opts.here ?? dirname(fileURLToPath(import.meta.url));
  const cwd = opts.cwd ?? process.cwd();
  const platform = opts.platform ?? process.platform;
  const ext = platform === 'win32' ? 'ps1' : 'sh';
  const rel = `scripts/${mode}.${ext}`;
  const isSourceRepo = (scriptPath: string): boolean => {
    const root = resolve(dirname(scriptPath), '..');
    return existsSync(join(root, 'package.json')) && existsSync(join(root, 'scripts', 'build.mjs'));
  };

  if (mode === 'install') {
    const repoCandidates = [
      join(cwd, rel),
      join(here, `../../${rel}`),
      join(here, `../../../${rel}`),
      join(here, `../${rel}`),
    ];
    return repoCandidates.find((p) => existsSync(p) && isSourceRepo(p)) ?? null;
  }

  const uninstallCandidates = [
    join(cwd, rel),
    join(here, `../${rel}`),
    join(here, `../../${rel}`),
    join(here, `../../../${rel}`),
  ];
  return uninstallCandidates.find((p) => existsSync(p)) ?? null;
}

export function cmdInstallScript(mode: 'install' | 'uninstall', args: string[], io: CliIo): number {
  const script = resolveInstallScriptPath(mode);
  if (!script) {
    io.stderr(`Could not locate ${mode} script. Run from agy-oasis repository root.\n`);
    return 1;
  }
  const psExe = win32Path.join((io.env ?? process.env).SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const cmd = process.platform === 'win32' ? psExe : 'bash';
  const cmdArgs = process.platform === 'win32'
    ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args]
    : [script, ...args];
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', env: io.env ?? process.env });
  if (res.error) {
    io.stderr(`Failed to run ${mode} script: ${res.error.message}\n`);
    return 1;
  }
  return res.status ?? 1;
}
