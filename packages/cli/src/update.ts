import {
  getOasisPaths,
  OASIS_PROTOCOL_VERSION,
  UpdateChannelSchema,
  type OasisPathEnv,
  type ServerInfo,
  type UpdateChannel,
} from '@agy-oasis/protocol';
import { OasisDb, SettingsStore } from '@agy-oasis/store';
import {
  applyPluginUpdate,
  createOfflineProxyUpdateFetch,
  OasisUpdateService,
  readInstalledPluginVersion,
  readLiveServerInfo,
  rollbackPluginUpdate,
  type ApplyUpdateResult,
  type UpdateCheckSnapshot,
} from '@agy-oasis/daemon';
import { notifySettingsChange } from './cli-context.js';
import type { CliIo } from './commands.js';

function readChannelArg(args: string[]): { channel?: UpdateChannel; error?: string } {
  for (let i = 0; i < args.length; i++) {
    const tok = args[i]!;
    let raw: string | undefined;
    if (tok === '--channel') {
      raw = args[i + 1];
      if (!raw || raw.startsWith('-')) return { error: 'Choose --channel stable or --channel beta.' };
    } else if (tok.startsWith('--channel=')) {
      raw = tok.slice('--channel='.length);
    } else {
      continue;
    }
    const parsed = UpdateChannelSchema.safeParse(raw);
    if (!parsed.success) return { error: `Invalid update channel "${raw}". Choose --channel stable or --channel beta.` };
    return { channel: parsed.data };
  }
  return {};
}

async function trySidecarCheck(live: ServerInfo | null, channel: UpdateChannel): Promise<UpdateCheckSnapshot | null> {
  if (!live) return null;
  try {
    const res = await fetch(`http://${live.host}:${live.port}/api/update/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': live.token },
      body: JSON.stringify({ force: true, channel }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<UpdateCheckSnapshot> & { updateError?: string };
    if (typeof data.checkedAt !== 'number') return null;
    return {
      currentVersion: data.currentVersion || OASIS_PROTOCOL_VERSION,
      channel: data.channel === 'beta' ? 'beta' : 'stable',
      latestVersion: data.latestVersion ?? null,
      updateAvailable: Boolean(data.updateAvailable),
      ...(typeof data.upToDate === 'boolean' ? { upToDate: data.upToDate } : {}),
      canAutoUpdate: Boolean(data.canAutoUpdate),
      ...(typeof data.bundleUrl === 'string' ? { bundleUrl: data.bundleUrl } : {}),
      ...(typeof data.sha256Url === 'string' ? { sha256Url: data.sha256Url } : {}),
      ...(typeof data.sigUrl === 'string' ? { sigUrl: data.sigUrl } : {}),
      releaseUrl: data.releaseUrl || 'https://github.com/vimday/agy-oasis/releases',
      releaseNotes: data.releaseNotes,
      publishedAt: data.publishedAt,
      checkedAt: data.checkedAt,
      error: data.error || data.updateError,
    };
  } catch {
    return null;
  }
}

async function trySidecarApply(
  live: ServerInfo | null,
  version?: string | null,
): Promise<{ kind: 'result'; result: ApplyUpdateResult } | { kind: 'fallback' } | { kind: 'dispatched' }> {
  if (!live) return { kind: 'fallback' };
  try {
    const res = await fetch(`http://${live.host}:${live.port}/api/update/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': live.token },
      body: JSON.stringify(version ? { version } : {}),
      signal: AbortSignal.timeout(130_000),
    });
    if (res.status === 404 || res.status === 501) return { kind: 'fallback' };
    if (!res.ok) {
      let errMsg = `Sidecar update failed (HTTP ${res.status})`;
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        if (body?.error || body?.message) errMsg = body.error || body.message || errMsg;
      } catch {}
      return { kind: 'result', result: { ok: false, status: 'failed', targetVersion: version ?? undefined, message: errMsg, error: errMsg } };
    }
    return { kind: 'result', result: (await res.json()) as ApplyUpdateResult };
  } catch (err) {
    const e = err as { name?: string; message?: string; cause?: { code?: string }; code?: string } | null;
    const code = e?.cause?.code ?? e?.code;
    if (code === 'ECONNREFUSED') return { kind: 'fallback' };
    if (code === 'ECONNRESET' || code === 'EPIPE' || code === 'UND_ERR_SOCKET') return { kind: 'dispatched' };
    const msg = e?.name === 'TimeoutError' || e?.name === 'AbortError'
      ? 'Sidecar update timed out before completing'
      : (e?.message || 'Sidecar update request failed');
    return { kind: 'result', result: { ok: false, status: 'failed', targetVersion: version ?? undefined, message: msg, error: msg } };
  }
}

async function shutdownSidecar(live: ServerInfo): Promise<void> {
  try {
    await fetch(`http://${live.host}:${live.port}/api/shutdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': live.token },
      body: JSON.stringify({ restart: true }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Sidecar already restarting or offline
  }
}

function formatNotesPreview(notes?: string): string[] {
  if (!notes) return [];
  return notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((line) => `  ${line}`);
}

export async function cmdUpdate(args: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = (io.env ?? process.env) as OasisPathEnv & NodeJS.ProcessEnv;
  const paths = getOasisPaths(env, 'cli');
  const db = new OasisDb({ dbPath: paths.dbPath });
  const settings = new SettingsStore({ db, configPath: paths.configPath });
  const jsonMode = flags.has('--json');
  const checkOnly = flags.has('--check');
  const rollbackMode = flags.has('--rollback');

  try {
    if (rollbackMode) {
      const live = readLiveServerInfo(env);
      let restartRequested = false;
      const rolled = await rollbackPluginUpdate({
        paths,
        env,
        scheduleRestart: live ? () => { restartRequested = true; } : undefined,
      });
      if (rolled.ok && restartRequested && live) await shutdownSidecar(live);
      if (jsonMode) {
        io.stdout(JSON.stringify({ mode: 'rollback', ...rolled }, null, 2) + '\n');
      } else if (rolled.ok) {
        const from = rolled.fromVersion ? `v${rolled.fromVersion} -> ` : '';
        io.stdout(`Rolled back Oasis ${from}v${rolled.restoredVersion}${live ? ' (Sidecar restarting)' : ''}.\n`);
      } else {
        io.stderr(`Rollback failed: ${rolled.error ?? 'unknown error'}\n`);
      }
      return rolled.ok ? 0 : 1;
    }
    const channelArg = readChannelArg(args);
    if (channelArg.error) {
      if (jsonMode) io.stdout(JSON.stringify({ ok: false, error: channelArg.error }, null, 2) + '\n');
      else io.stderr(`${channelArg.error}\n`);
      return 1;
    }
    const explicitChannel = channelArg.channel;
    const cfg = settings.getConfig();
    const channel: UpdateChannel = explicitChannel ?? cfg.updates.channel;
    if (explicitChannel && explicitChannel !== cfg.updates.channel) {
      settings.updateConfig({ updates: { channel: explicitChannel } });
      await notifySettingsChange(io, '/api/settings', { updateChannel: explicitChannel });
    }

    const live = readLiveServerInfo(env);
    const offlineRef: { proxy: Awaited<ReturnType<typeof createOfflineProxyUpdateFetch>> | null } = { proxy: null };
    let updateServiceCache: OasisUpdateService | null = null;
    const getOfflineService = async (): Promise<OasisUpdateService> => {
      if (updateServiceCache) return updateServiceCache;
      offlineRef.proxy = await createOfflineProxyUpdateFetch({ db, paths, settings, env });
      updateServiceCache = new OasisUpdateService({ db, env, ...(offlineRef.proxy ? { fetchFn: offlineRef.proxy.fetchFn } : {}) });
      return updateServiceCache;
    };
    try {
    const remoteCheck = await trySidecarCheck(live, channel);
    const effectiveLang = cfg.locale.locale === 'auto' ? (env.LC_ALL || env.LANG || 'en') : cfg.locale.locale;
    const checked = remoteCheck ?? (await (await getOfflineService()).check({ force: true, channel, language: effectiveLang }));

    if (checkOnly || !checked.updateAvailable || checked.error) {
      if (jsonMode) {
        io.stdout(JSON.stringify({ ok: !checked.error, mode: 'check', ...checked }, null, 2) + '\n');
      } else if (checked.error) {
        io.stderr(`Update check failed: ${checked.error}\n`);
      } else if (!checked.updateAvailable) {
        const latestSuffix = checked.latestVersion ? ` (latest v${checked.latestVersion})` : '';
        io.stdout(`Oasis v${checked.currentVersion} [${checked.channel}] is up to date${latestSuffix}.\n`);
      } else {
        io.stdout(`Update available: v${checked.currentVersion} -> v${checked.latestVersion} [${checked.channel}]\n`);
        io.stdout(`Release: ${checked.releaseUrl}\n`);
        const preview = formatNotesPreview(checked.releaseNotes);
        if (preview.length > 0) io.stdout(`\n${preview.join('\n')}\n`);
        io.stdout(
          checked.canAutoUpdate
            ? '\nRun agy-oasis update to install.\n'
            : `\nAuto-update bundle unavailable for this release. Download from ${checked.releaseUrl}\n`,
        );
      }
      return checked.error ? 1 : 0;
    }

    if (!checked.canAutoUpdate) {
      const errMsg = `Release v${checked.latestVersion} has no auto-update bundle. Update manually from ${checked.releaseUrl}`;
      if (jsonMode) {
        io.stdout(JSON.stringify({ ok: false, mode: 'apply', ...checked, error: errMsg }, null, 2) + '\n');
      } else {
        io.stderr(`${errMsg}\n`);
      }
      return 1;
    }

    let restartRequested = false;
    const sidecarOutcome = remoteCheck ? await trySidecarApply(live, checked.latestVersion) : { kind: 'fallback' as const };
    const dispatchedConfirmed = sidecarOutcome.kind === 'dispatched'
      && (!checked.latestVersion || readInstalledPluginVersion(env) === checked.latestVersion);
    const applied: ApplyUpdateResult = sidecarOutcome.kind === 'result'
      ? sidecarOutcome.result
      : dispatchedConfirmed
        ? { ok: true, status: 'restarting', targetVersion: checked.latestVersion ?? checked.currentVersion, message: 'Update dispatched to Sidecar; Sidecar is restarting.' }
        : await (async () => {
            const updateService = await getOfflineService();
            return applyPluginUpdate({
              paths,
              env,
              updateService,
              ...(offlineRef.proxy ? { fetchFn: offlineRef.proxy.fetchFn } : {}),
              channel,
              expectedVersion: checked.latestVersion ?? undefined,
              bundleUrl: checked.bundleUrl,
              sha256Url: checked.sha256Url,
              sigUrl: checked.sigUrl,
              scheduleRestart: live ? () => { restartRequested = true; } : undefined,
            });
          })();
    if (applied.ok && restartRequested && live) {
      await shutdownSidecar(live);
    }

    if (jsonMode) {
      io.stdout(
        JSON.stringify(
          { mode: 'apply', fromVersion: checked.currentVersion, releaseUrl: checked.releaseUrl, ...applied },
          null,
          2,
        ) + '\n',
      );
    } else if (applied.ok) {
      const target = applied.targetVersion ?? checked.latestVersion ?? 'latest';
      io.stdout(`Updated Oasis v${checked.currentVersion} -> v${target}${live ? ' (Sidecar restarting)' : ''}.\n`);
    } else {
      io.stderr(`Update failed: ${applied.error ?? 'unknown error'}\n`);
    }
    return applied.ok ? 0 : 1;
    } finally {
      await offlineRef.proxy?.close();
    }
  } finally {
    db.close();
  }
}
