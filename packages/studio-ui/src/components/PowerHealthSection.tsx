import { useEffect, useRef, useState } from 'preact/hooks';
import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import { formatUptimeSeconds } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { DiagnosticsPanel } from './DiagnosticsPanel.js';
import { getPowerDiagLabels } from './power-labels.js';
import { checkResult } from './settings-actions.js';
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
  const [autoRelaunchBusy, setAutoRelaunchBusy] = useState(false);
  const latestHealthRef = useRef(snapshot.health);
  latestHealthRef.current = snapshot.health;
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);
  const autoRelaunch = Boolean(snapshot.health.autoRelaunchHost);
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
    installing ? u.downloading :
    phase === 'completed' ? u.updated : u.installNow;

  const handleCheckUpdates = async (nextChannel?: 'stable' | 'beta') => {
    if (checking) return;
    setChecking(true);
    try {
      const r = await studioApi.checkUpdate({ force: true, channel: nextChannel ?? channel });
      if (!mountedRef.current) return;
      onLocalPatch?.({
        health: {
          ...latestHealthRef.current,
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
      if (mountedRef.current) onStatus(err instanceof Error ? err.message : u.checkFailed);
    } finally {
      if (mountedRef.current) setChecking(false);
    }
  };

  const handleChannelChange = async (next: 'stable' | 'beta') => {
    if (channelBusy || checking || next === channel) return;
    const prevChannel = channel;
    setChannelBusy(true);
    onLocalPatch?.({ health: { ...latestHealthRef.current, updateChannel: next } });
    try {
      checkResult(await studioApi.updateSettings({ updateChannel: next }), u.checkFailed);
      await handleCheckUpdates(next);
    } catch (err) {
      if (!mountedRef.current) return;
      onLocalPatch?.({ health: { ...latestHealthRef.current, updateChannel: prevChannel } });
      onStatus(err instanceof Error ? err.message : u.checkFailed);
    } finally {
      if (mountedRef.current) setChannelBusy(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (phaseBusy || !studioApi.applyUpdate) return;
    setInstalling(true);
    try {
      const r = await studioApi.applyUpdate(latestVer ? { version: latestVer } : undefined);
      if (!mountedRef.current) return;
      if (r.ok) onStatus(u.updated);
      else onStatus(r.error || u.installFailed);
    } catch (err) {
      if (mountedRef.current) onStatus(err instanceof Error ? err.message : u.installFailed);
    } finally {
      if (mountedRef.current) setInstalling(false);
    }
  };

  const handleVersionDiag = async () => {
    try {
      const r = await studioApi.getVersionInfo();
      if (!mountedRef.current) return;
      const parts = [
        `v${r.currentVersion}`,
        r.nodeVersion ? `Node ${r.nodeVersion}` : '',
        typeof r.uptimeSec === 'number' ? `up ${formatUptimeSeconds(r.uptimeSec)}` : '',
        typeof r.diagnosticsErrors === 'number' ? `${r.diagnosticsErrors} error(s)` : '',
      ].filter(Boolean);
      onStatus(parts.join(' · '));
    } catch (err) {
      if (mountedRef.current) onStatus(err instanceof Error ? err.message : t('oasis.health.versionCheckFailed', 'Version check failed'));
    }
  };

  const handleAutoRelaunchToggle = async () => {
    if (autoRelaunchBusy) return;
    const prev = autoRelaunch;
    const next = !prev;
    setAutoRelaunchBusy(true);
    onLocalPatch?.({ health: { ...latestHealthRef.current, autoRelaunchHost: next } });
    try {
      checkResult(await studioApi.updateSettings({ autoRelaunchHost: next }), t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    } catch (err) {
      if (!mountedRef.current) return;
      onLocalPatch?.({ health: { ...latestHealthRef.current, autoRelaunchHost: prev } });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    } finally {
      if (mountedRef.current) setAutoRelaunchBusy(false);
    }
  };

  const handleRelaunch = async () => {
    if (relaunching) return;
    setRelaunching(true);
    try {
      const r = await studioApi.relaunch();
      if (mountedRef.current) {
        onStatus(r.scheduled ? t('oasis.power.relaunchScheduled', 'Relaunch scheduled') : r.reason ?? t('oasis.power.relaunchBlocked', 'Blocked'));
      }
    } catch (err) {
      if (mountedRef.current) onStatus(err instanceof Error ? err.message : t('oasis.power.relaunchFailed', 'Relaunch failed'));
    } finally {
      if (mountedRef.current) setRelaunching(false);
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

      <div class="oasis-subpanel">
        <div class="oasis-between">
          <div class="oasis-pref-meta">
            <strong>{u.versionUpdates}</strong>
            {(latestVer || (snapshot.health.updateCheckedAt && !snapshot.health.updateError)) && (
              <span class="oasis-pref-desc">
                {latestVer
                  ? `${u.updateAvailable}: v${snapshot.health.version} → v${latestVer}`
                  : `${u.upToDate} · v${snapshot.health.version}`}
              </span>
            )}
            {snapshot.health.updateError && (
              <span class="oasis-pref-desc" role="alert" style={{ color: 'var(--oasis-err)' }}>
                {`${phase === 'failed' ? u.installFailed : u.checkFailed}: ${snapshot.health.updateError}`}
              </span>
            )}
          </div>
          <div class="oasis-row">
            <select
              class="oasis-select sm"
              aria-label={u.channel}
              style={{ width: 'auto', minWidth: '96px' }}
              disabled={channelBusy || checking || phaseBusy}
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

        {(latestVer || (snapshot.health.releaseUrl && /^https:\/\//i.test(snapshot.health.releaseUrl))) && (
          <div class="oasis-row" style={{ gap: '6px', justifyContent: 'flex-end' }}>
            {latestVer && snapshot.health.canAutoUpdate !== false && studioApi.applyUpdate && (
              <button type="button" class="oasis-btn sm primary" disabled={phaseBusy} onClick={() => void handleApplyUpdate()}>
                {phaseLabel}
              </button>
            )}
            {snapshot.health.releaseUrl && /^https:\/\//i.test(snapshot.health.releaseUrl) && (
              <a class="oasis-btn sm ghost" href={snapshot.health.releaseUrl} target="_blank" rel="noreferrer">
                {u.openRelease} ↗
              </a>
            )}
          </div>
        )}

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

      <div class="oasis-subpanel">
        <label class="oasis-pref-row">
          <div class="oasis-pref-meta">
            <span class="oasis-pref-title">{diag.autoRelaunchTitle}</span>
            <span class="oasis-pref-desc">{diag.autoRelaunchDesc}</span>
          </div>
          <span class="oasis-switch">
            <input
              type="checkbox"
              role="switch"
              aria-label={diag.autoRelaunchTitle}
              checked={autoRelaunch}
              disabled={autoRelaunchBusy}
              onChange={() => void handleAutoRelaunchToggle()}
            />
            <span class="oasis-switch-track" aria-hidden="true" />
          </span>
        </label>
      </div>

      <div class="oasis-stat-grid oasis-mono">
        <div class="oasis-stat-cell"><span class="oasis-muted">{diag.daemonPid}</span><strong>{snapshot.health.daemonPid}</strong></div>
        <div class="oasis-stat-cell"><span class="oasis-muted">{diag.uptime}</span><strong>{formatUptimeSeconds(snapshot.health.uptimeSec)}</strong></div>
        <div class="oasis-stat-cell"><span class="oasis-muted">{diag.cdpHubs}</span><strong>{snapshot.health.cdpHubs} ({snapshot.health.cdpConnected ? t('oasis.status.live', 'Live') : t('oasis.status.idle', 'idle')})</strong></div>
        <div class="oasis-stat-cell"><span class="oasis-muted">{diag.scopeMode}</span><strong>{snapshot.health.scopeMode}</strong></div>
        <div class="oasis-stat-cell"><span class="oasis-muted">{diag.nativeHook}</span><strong>{snapshot.health.nativeHookAvailable ? diag.cBinary : diag.jsFallback}</strong></div>
        <div class="oasis-stat-cell"><span class="oasis-muted">{diag.sqliteSpool}</span><strong>{snapshot.health.dbSizeKb} KB / {snapshot.health.spoolPending}</strong></div>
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
