import { useState } from 'preact/hooks';
import { resolveEffectiveLocale } from '@agy-oasis/i18n';
import { formatUptimeSeconds } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { DiagnosticsPanel } from './DiagnosticsPanel.js';
import { getPowerDiagLabels } from './power-labels.js';

interface PowerHealthSectionProps {
  snapshot: StudioSnapshot;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function PowerHealthSection({ snapshot, onStatus, t }: PowerHealthSectionProps) {
  const studioApi = useStudioApi();
  const [relaunching, setRelaunching] = useState(false);
  const hostLang = snapshot.hostAppearance?.lang ?? null;
  const diag = getPowerDiagLabels(resolveEffectiveLocale(snapshot.language, hostLang));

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
        <span class="oasis-pill ok">v{snapshot.health.version}</span>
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
