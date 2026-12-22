import { useState } from 'preact/hooks';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import { formatUptimeSeconds } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { DiagnosticsPanel } from './DiagnosticsPanel.js';
import { getPowerDiagLabels } from './power-labels.js';
import { getUpdateUiLabels } from './update-labels.js';

interface PowerHealthSectionProps {
  snapshot: StudioSnapshot;
  onLocalPatch?: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function PowerHealthSection({ snapshot, onLocalPatch, onStatus, t }: PowerHealthSectionProps) {
  const studioApi = useStudioApi();
  const [relaunching, setRelaunching] = useState(false);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [channelBusy, setChannelBusy] = useState(false);
  const hostLang = snapshot.hostAppearance?.lang ?? null;
  const effLocale = resolveEffectiveLocale(snapshot.language, hostLang);
  const diag = getPowerDiagLabels(effLocale);
  const u = getUpdateUiLabels(effLocale);

  const channel = snapshot.health.updateChannel ?? 'stable';
  const latestVer = snapshot.health.updateAvailable;
  const phase = snapshot.health.updateStatus ?? 'idle';
  const phaseBusy = installing || ['downloading', 'verifying', 'installing', 'restarting'].includes(phase);
  const phaseLabel =
    phase === 'downloading' ? u.downloading :
    phase === 'verifying' ? u.verifying :
    phase === 'installing' ? u.installing :
    phase === 'restarting' ? u.restarting :
    phase === 'completed' ? u.updated : u.installNow;

  const handleCheckUpdates = async (nextChannel?: 'stable' | 'beta') => {
    if (checking) return;
    setChecking(true);
    try {
      const r = await studioApi.checkUpdate({ force: true, channel: nextChannel ?? channel });
      onLocalPatch?.({
        health: {
          ...snapshot.health,
          updateChannel: r.channel ?? nextChannel ?? channel,
          updateAvailable: r.updateAvailable && r.latestVersion ? r.latestVersion : undefined,
          canAutoUpdate: r.canAutoUpdate,
          releaseUrl: r.releaseUrl,
          releaseNotes: r.releaseNotes,
          updateStatus: r.updateStatus ?? 'idle',
          updateError: r.updateError,
          updateCheckedAt: r.checkedAt ?? Date.now(),
        },
      });
      if (r.updateError) onStatus(`${u.checkFailed}: ${r.updateError}`);
      else if (r.updateAvailable && r.latestVersion) onStatus(`${u.updateAvailable}: v${r.currentVersion} → v${r.latestVersion}`);
      else onStatus(`${u.upToDate} · v${r.currentVersion}`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : u.checkFailed);
    } finally {
      setChecking(false);
    }
  };

  const handleChannelChange = async (next: 'stable' | 'beta') => {
    if (channelBusy || next === channel) return;
    setChannelBusy(true);
    onLocalPatch?.({ health: { ...snapshot.health, updateChannel: next } });
    try {
      await studioApi.updateSettings({ updateChannel: next });
      await handleCheckUpdates(next);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : u.checkFailed);
    } finally {
      setChannelBusy(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (phaseBusy || !studioApi.applyUpdate) return;
    setInstalling(true);
    try {
      const r = await studioApi.applyUpdate(latestVer ? { version: latestVer } : undefined);
      if (r.ok) onStatus(u.updated);
      else onStatus(r.error || u.installFailed);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : u.installFailed);
    } finally {
      setInstalling(false);
    }
  };

  const handleVersionDiag = async () => {
    try {
      const r = await studioApi.getVersionInfo();
      const parts = [
        `v${r.currentVersion}`,
        r.nodeVersion ? `Node ${r.nodeVersion}` : '',
        typeof r.uptimeSec === 'number' ? `up ${formatUptimeSeconds(r.uptimeSec)}` : '',
        typeof r.diagnosticsErrors === 'number' ? `${r.diagnosticsErrors} error(s)` : '',
      ].filter(Boolean);
      onStatus(parts.join(' · '));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.health.versionCheckFailed', 'Version check failed'));
    }
  };

  const handleRelaunch = async () => {
    if (relaunching) return;
    setRelaunching(true);
    try {
      const r = await studioApi.relaunch();
      onStatus(r.scheduled ? t('oasis.power.relaunchScheduled', 'Relaunch scheduled') : r.reason ?? t('oasis.power.relaunchBlocked', 'Blocked'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.relaunchFailed', 'Relaunch failed'));
    } finally {
      setRelaunching(false);
    }
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.power.systemHealth', 'System Health')}</h3>
        <div class="oasis-row">
          <span class="oasis-pill ok oasis-mono">v{snapshot.health.version}</span>
          {latestVer && <span class="oasis-pill warn oasis-mono">↑ v{latestVer}</span>}
        </div>
      </div>

      <div class="oasis-item box" style={{ gap: '8px' }}>
        <div class="oasis-between">
          <strong>{u.versionUpdates}</strong>
          <div class="oasis-row" style={{ gap: '6px' }}>
            <select
              class="oasis-select"
              aria-label={u.channel}
              style={{ width: '96px' }}
              disabled={channelBusy || phaseBusy}
              value={channel}
              onChange={(e) => void handleChannelChange(e.currentTarget.value as 'stable' | 'beta')}
            >
              <option value="stable">{u.stable}</option>
              <option value="beta">{u.beta}</option>
            </select>
            <button type="button" class="oasis-btn sm" disabled={checking || phaseBusy} onClick={() => void handleCheckUpdates()}>
              {checking ? u.checking : t('oasis.power.checkUpdates', 'Check for Updates')}
            </button>
          </div>
        </div>

        <div class="oasis-between" style={{ fontSize: '11.5px' }}>
          <span class="oasis-muted">
            {latestVer
              ? `${u.updateAvailable}: v${snapshot.health.version} → v${latestVer}`
              : snapshot.health.updateError
                ? `${u.checkFailed}: ${snapshot.health.updateError}`
                : snapshot.health.updateCheckedAt
                  ? `${u.upToDate} · v${snapshot.health.version}`
                  : `v${snapshot.health.version}`}
          </span>
          <div class="oasis-row" style={{ gap: '6px' }}>
            {latestVer && snapshot.health.canAutoUpdate !== false && studioApi.applyUpdate && (
              <button type="button" class="oasis-btn sm primary" disabled={phaseBusy} onClick={() => void handleApplyUpdate()}>
                {phaseLabel}
              </button>
            )}
            {snapshot.health.releaseUrl && (
              <a class="oasis-btn sm ghost" href={snapshot.health.releaseUrl} target="_blank" rel="noreferrer">
                {u.openRelease} ↗
              </a>
            )}
          </div>
        </div>

        {latestVer && snapshot.health.canAutoUpdate === false && (
          <div class="oasis-muted" style={{ fontSize: '11px' }}>{u.manualHint}</div>
        )}
        {latestVer && snapshot.health.releaseNotes && (
          <details class="oasis-stage-options">
            <summary>{u.releaseNotes}</summary>
            <pre class="oasis-recap-pre" style={{ marginTop: '6px', maxHeight: '180px', overflow: 'auto' }}>
              {snapshot.health.releaseNotes}
            </pre>
          </details>
        )}
      </div>

      <div class="oasis-grid-3x2 oasis-mono" style={{ fontSize: '11px' }}>
        <div class="oasis-item box"><span class="oasis-muted">{diag.daemonPid}</span><strong>{snapshot.health.daemonPid}</strong></div>
        <div class="oasis-item box"><span class="oasis-muted">{diag.uptime}</span><strong>{formatUptimeSeconds(snapshot.health.uptimeSec)}</strong></div>
        <div class="oasis-item box"><span class="oasis-muted">{diag.cdpHubs}</span><strong>{snapshot.health.cdpHubs} ({snapshot.health.cdpConnected ? t('oasis.status.live', 'Live') : t('oasis.status.idle', 'idle')})</strong></div>
        <div class="oasis-item box"><span class="oasis-muted">{diag.scopeMode}</span><strong>{snapshot.health.scopeMode}</strong></div>
        <div class="oasis-item box"><span class="oasis-muted">{diag.nativeHook}</span><strong>{snapshot.health.nativeHookAvailable ? diag.cBinary : diag.jsFallback}</strong></div>
        <div class="oasis-item box"><span class="oasis-muted">{diag.sqliteSpool}</span><strong>{snapshot.health.dbSizeKb} KB / {snapshot.health.spoolPending}</strong></div>
      </div>

      <div class="oasis-row">
        <button type="button" class="oasis-btn sm" onClick={() => void handleVersionDiag()}>
          {t('oasis.power.versionDiag', 'Version & Diagnostics')}
        </button>
        <button
          type="button"
          class={`oasis-btn sm ${!snapshot.health.cdpConnected || (snapshot.proxy.enabled && snapshot.proxy.hostEnvApplied === false) ? 'primary' : ''}`}
          disabled={relaunching}
          onClick={() => void handleRelaunch()}
        >
          {relaunching ? t('oasis.mode.saving', 'Saving…') : snapshot.proxy.enabled ? t('oasis.power.proxyRelaunch', 'Relaunch with Proxy') : diag.relaunchCdp}
        </button>
      </div>

      <DiagnosticsPanel t={t} />
    </section>
  );
}
