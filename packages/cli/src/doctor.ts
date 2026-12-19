import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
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
import { OasisDb, PackManager } from '@agy-oasis/store';
import { readActiveDebugPort, resolveDevToolsPortFile } from '@agy-oasis/host-bridge';
import { readLiveServerInfo } from '@agy-oasis/daemon';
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
  const db = new OasisDb({ dbPath: paths.dbPath });
  const packs = new PackManager({ packsDir: paths.packsDir });
  try {
    const [major, minor] = process.versions.node.split('.').map(Number);
    const nodeOk = major > 22 || (major === 22 && minor >= 13);
    const live = readLiveServerInfo(env);
    const portFile = resolveDevToolsPortFile({ env });
    const cdpPort = readActiveDebugPort(portFile);
    const here = dirname(fileURLToPath(import.meta.url));
    const userHome = env.HOME || env.USERPROFILE || homedir();
    const installedPluginDir = join(userHome, '.gemini', 'config', 'plugins', 'agy-oasis');
    const installedPluginBin = join(installedPluginDir, 'bin');
    const pluginInstalled = existsSync(join(installedPluginDir, 'plugin.json'));
    const dbVersion = db.getMigrationVersion();
    const dbOk = dbVersion >= 1;
    const localBinDir = join(userHome, '.local', 'bin');
    const pathEntries = (env.PATH || '').split(process.platform === 'win32' ? ';' : ':');
    const inPath = process.platform === 'win32' || pathEntries.includes(localBinDir);
    const pathHint = inPath ? null : `Add ${localBinDir} to PATH (export PATH="$HOME/.local/bin:$PATH")`;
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
    const audioComp = probeFirstBinary(
      [
        join(installedPluginBin, 'OasisAudioCompanion'),
        join(here, '../bin', 'OasisAudioCompanion'),
        join(here, '../../bin', 'OasisAudioCompanion'),
        join(here, '../../native/audio-macos/dist', 'OasisAudioCompanion'),
        join(process.cwd(), 'dist/plugin/bin', 'OasisAudioCompanion'),
        join(process.cwd(), 'native/audio-macos/dist', 'OasisAudioCompanion'),
      ],
      ['--probe'],
    );

    const verbose = flags.has('--verbose') || flags.has('-V') || flags.has('-v');
    const diagnostics = verbose || flags.has('--json') ? await fetchLiveDiagnostics(live) : null;
    const hooksSockReady = Boolean(live?.udsPath) || existsSync(paths.hooksSockPath);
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
      nativeHookAvailable: nativeHook.ok,
      nativeHookPath: nativeHook.path,
      audioCompanionAvailable: audioComp.ok,
      audioCompanionPath: audioComp.path,
      packsCount: packs.listSummaries().length,
      pathHint,
      ...(diagnostics ? { diagnostics } : {}),
    };

    if (flags.has('--json')) {
      io.stdout(JSON.stringify(report, null, 2) + '\n');
    } else {
      io.stdout(`Oasis Doctor v${report.version}\n`);
      io.stdout(`  Node.js        : v${report.nodeVersion} (${nodeOk ? 'OK' : 'UPGRADE >=22.13'})\n`);
      io.stdout(`  Oasis Home     : ${report.oasisHome}\n`);
      io.stdout(`  SQLite Schema  : v${report.dbMigrationVersion} (${dbOk ? 'OK' : 'ERROR'})\n`);
      io.stdout(`  Plugin Install : ${pluginInstalled ? `installed [${installedPluginDir}]` : 'not installed (run agy-oasis install)'}\n`);
      io.stdout(`  Sidecar Daemon : ${live ? `LIVE on 127.0.0.1:${live.port} (pid ${live.pid})` : 'offline (CLI headless ready)'}\n`);
      io.stdout(`  Hooks IPC      : ${hooksSockReady ? 'hooks.sock ready' : 'hooks.sock absent'} · spool.jsonl ${spoolBytes} B\n`);
      io.stdout(`  CDP Debug Port : ${cdpPort ? `127.0.0.1:${cdpPort}` : 'unavailable (Sidecar-only mode)'}\n`);
      io.stdout(`  Native C Hook  : ${nativeHook.ok ? `ready (<0.3ms) [${nativeHook.path}]` : 'JS fallback active'}\n`);
      io.stdout(`  Audio Helper   : ${audioComp.ok ? `CoreAudio ready [${audioComp.path}]` : 'WebAudio fallback'}\n`);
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
    db.close();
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
    const agyOut = execFileSync('agy', ['plugin', 'validate', targetDir, '--strict', '--json'], {
      encoding: 'utf8',
      timeout: 10_000,
    });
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

export function cmdInstallScript(mode: 'install' | 'uninstall', args: string[], io: CliIo): number {
  const here = dirname(fileURLToPath(import.meta.url));
  const ext = process.platform === 'win32' ? 'ps1' : 'sh';
  const candidates = [
    join(here, `../scripts/${mode}.${ext}`),
    join(here, `../../scripts/${mode}.${ext}`),
    join(here, `../../../scripts/${mode}.${ext}`),
    join(process.cwd(), `scripts/${mode}.${ext}`),
  ];
  const script = candidates.find((p) => existsSync(p));
  if (!script) {
    io.stderr(`Could not locate ${mode} script. Run from agy-oasis repository root.\n`);
    return 1;
  }
  const cmd = process.platform === 'win32' ? 'powershell.exe' : 'bash';
  const cmdArgs = process.platform === 'win32' ? ['-NoProfile', '-File', script, ...args] : [script, ...args];
  execFileSync(cmd, cmdArgs, { stdio: 'inherit' });
  return 0;
}
