import { detectHostProcessInfo, hostAutoRelaunchEnabled, readLiveServerInfo } from '@agy-oasis/daemon';
import { scheduleRelaunch } from '@agy-oasis/host-bridge';
import type { OasisPathEnv } from '@agy-oasis/protocol';
import { notifySettingsChange, openSettingsContext, type CliIo } from './cli-context.js';

function buildLocalProxyUrl(proxy: { mode: string; host: string; port: number; username?: string }, password = ''): string | undefined {
  if (proxy.mode !== 'http' && proxy.mode !== 'https' && proxy.mode !== 'socks5' && proxy.mode !== 'socks5h') return undefined;
  const rawHost = proxy.host.trim();
  if (!rawHost || proxy.port <= 0) return undefined;
  const host = rawHost.includes(':') && !rawHost.startsWith('[') ? `[${rawHost}]` : rawHost;
  const user = proxy.username?.trim() ?? '';
  const auth = user ? `${encodeURIComponent(user)}${password ? `:${encodeURIComponent(password)}` : ''}@` : '';
  return `${proxy.mode}://${auth}${host}:${proxy.port}`;
}

export async function cmdRelaunch(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = (io.env ?? process.env) as OasisPathEnv & NodeJS.ProcessEnv;
  const mode = args[0];

  if (mode === 'auto-on' || mode === 'auto-off') {
    const enabled = mode === 'auto-on';
    const { db, settings } = openSettingsContext(env);
    try {
      settings.updateConfig({ updates: { autoRelaunchHost: enabled } });
    } finally {
      db.close();
    }
    await notifySettingsChange(io, '/api/settings', { autoRelaunchHost: enabled });
    const vetoed = env.AGY_OASIS_NO_AUTO_RELAUNCH === '1';
    const effective = hostAutoRelaunchEnabled(env, enabled);
    if (flags.has('--json')) {
      io.stdout(JSON.stringify({ ok: true, autoRelaunchHost: enabled, effective, vetoed }, null, 2) + '\n');
    } else if (enabled) {
      io.stdout(
        vetoed
          ? 'Saved auto-relaunch on (currently overridden by AGY_OASIS_NO_AUTO_RELAUNCH=1).\n'
          : 'Auto-relaunch enabled: freshly started Antigravity windows (<=5 min) missing CDP or proxy will recover automatically.\n',
      );
    } else {
      io.stdout('Auto-relaunch disabled (manual relaunch remains available via "agy-oasis relaunch" or Oasis -> Diagnostics).\n');
    }
    return 0;
  }

  const dryRun = flags.has('--dry-run');
  const live = dryRun ? null : readLiveServerInfo(env);
  if (live) {
    try {
      const res = await fetch(`http://${live.host}:${live.port}/api/relaunch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': live.token },
        body: '{}',
        signal: AbortSignal.timeout(3000),
        redirect: 'error',
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; scheduled?: boolean; reason?: string; command?: string };
        const scheduled = Boolean(data.scheduled ?? data.ok);
        if (flags.has('--json')) {
          io.stdout(JSON.stringify({ ok: scheduled, via: 'sidecar', ...data }, null, 2) + '\n');
        } else if (scheduled) {
          io.stdout(`Relaunch scheduled via Sidecar (${data.reason ?? 'ok'}).\n`);
        } else {
          io.stderr(`Relaunch blocked: ${data.reason ?? 'unknown'}\n`);
        }
        return scheduled ? 0 : 1;
      }
      await res.body?.cancel();
    } catch {
      // Fall through to local relaunch helper when sidecar is unreachable.
    }
  }

  const { paths, db, settings } = openSettingsContext(env);
  let cfg;
  try {
    cfg = settings.getConfig();
  } finally {
    db.close();
  }
  const proxyUrl = buildLocalProxyUrl(cfg.proxy);
  const hostInfo = detectHostProcessInfo();
  const res = scheduleRelaunch({
    dataDir: paths.pluginDataDir,
    appPath: hostInfo.appPath,
    proxyUrl,
    proxyBypassList: cfg.proxy.bypassList,
    disableHttp2: cfg.proxy.disableHttp2,
    restartExisting: true,
    clearProxyEnv: !proxyUrl,
    bypassBreaker: true,
    dryRun,
    env,
  });

  if (flags.has('--json')) {
    io.stdout(JSON.stringify({ ok: res.scheduled, via: 'local', ...res }, null, 2) + '\n');
  } else if (dryRun) {
    io.stdout(`${res.command}\n`);
  } else if (res.scheduled) {
    io.stdout(`Relaunch scheduled (${res.reason}).\n`);
  } else {
    io.stderr(`Relaunch blocked: ${res.reason}\n`);
  }
  return res.scheduled ? 0 : 1;
}
