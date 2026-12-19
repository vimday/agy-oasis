import { createOasisI18n, LANGUAGE_LABELS, resolveEffectiveLocale, SUPPORTED_LOCALES } from '@agy-oasis/i18n';
import { formatUptimeSeconds } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { StudioSnapshot } from '../types.js';
import { DiagnosticsPanel } from './DiagnosticsPanel.js';
import { getPowerDiagLabels } from './power-labels.js';

interface PowerHealthSectionProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function PowerHealthSection({ snapshot, onLocalPatch, onStatus, t }: PowerHealthSectionProps) {
  const hostLang = snapshot.hostAppearance?.lang ?? null;
  const resolvedHostLang = resolveEffectiveLocale('auto', hostLang);
  const diag = getPowerDiagLabels(resolveEffectiveLocale(snapshot.language, hostLang));

  const handleLanguage = async (lang: string, translateHost?: boolean) => {
    const prevLang = snapshot.language;
    const prevTranslate = snapshot.translateHostUi ?? false;
    const nextTranslate = translateHost ?? prevTranslate;
    onLocalPatch({ language: lang, translateHostUi: nextTranslate });
    const eff = resolveEffectiveLocale(lang, hostLang);
    const targetI18n = createOasisI18n(eff);
    try {
      await studioApi.setLanguage(lang, nextTranslate);
      const label = lang === 'auto'
        ? `${targetI18n.tOasis('oasis.i18n.followApp')} (${LANGUAGE_LABELS[resolvedHostLang] ?? resolvedHostLang})`
        : (LANGUAGE_LABELS[lang as keyof typeof LANGUAGE_LABELS] ?? lang);
      onStatus(`${targetI18n.tOasis('oasis.settings.language')}: ${label}`);
    } catch (err) {
      onLocalPatch({ language: prevLang, translateHostUi: prevTranslate });
      onStatus(err instanceof Error ? err.message : t('oasis.health.languageUpdateFailed', 'Language update failed'));
    }
  };

  const handleHudExportMd = async (show: boolean) => {
    const prev = snapshot.hudShowExportMd ?? false;
    onLocalPatch({ hudShowExportMd: show });
    try { await studioApi.setHudShowExportMd(show); }
    catch (err) {
      onLocalPatch({ hudShowExportMd: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    }
  };

  const handleHudCompact = async (show: boolean) => {
    const prev = snapshot.hudShowCompactButton ?? false;
    onLocalPatch({ hudShowCompactButton: show });
    try { await studioApi.setHudShowCompactButton(show); }
    catch (err) {
      onLocalPatch({ hudShowCompactButton: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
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

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.power.systemHealth', 'System Health')}</h3>
        <span class="oasis-pill ok">v{snapshot.health.version}</span>
      </div>

      <div class="oasis-item box">
        <div class="oasis-col" style={{ gap: '8px' }}>
          <div class="oasis-between">
            <span class="oasis-muted">{t('oasis.settings.language', 'Language')}</span>
            <select
              class="oasis-select"
              aria-label={t('oasis.settings.language', 'Language')}
              style={{ width: '210px' }}
              value={snapshot.language || 'auto'}
              onChange={(e) => void handleLanguage((e.target as HTMLSelectElement).value)}
            >
              <option value="auto">{t('oasis.i18n.followApp', 'Follow App Language')} ({LANGUAGE_LABELS[resolvedHostLang] ?? resolvedHostLang})</option>
              {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{LANGUAGE_LABELS[loc] ?? loc} ({loc})</option>)}
            </select>
          </div>
          <label class="oasis-row" style={{ cursor: 'pointer', fontSize: '11.5px' }}>
            <input type="checkbox" checked={Boolean(snapshot.translateHostUi)} onChange={(e) => void handleLanguage(snapshot.language || 'auto', (e.target as HTMLInputElement).checked)} style={{ accentColor: 'var(--oasis-accent)' }} />
            <span>{t('oasis.i18n.translateHost', 'Translate Host App UI')}</span>
          </label>
          <label class="oasis-row" style={{ cursor: 'pointer', fontSize: '11.5px' }}>
            <input type="checkbox" checked={Boolean(snapshot.hudShowExportMd)} onChange={(e) => void handleHudExportMd((e.target as HTMLInputElement).checked)} style={{ accentColor: 'var(--oasis-accent)' }} />
            <span>{t('oasis.hud.exportToggle', 'Show Export Button in Footer')}</span>
          </label>
          <label class="oasis-row" style={{ cursor: 'pointer', fontSize: '11.5px' }}>
            <input type="checkbox" checked={Boolean(snapshot.hudShowCompactButton)} onChange={(e) => void handleHudCompact((e.target as HTMLInputElement).checked)} style={{ accentColor: 'var(--oasis-accent)' }} />
            <span>{t('oasis.hud.compactToggle', 'Show /compact Button in Footer')}</span>
          </label>
        </div>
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
          class="oasis-btn sm"
          onClick={() => {
            void studioApi.relaunch()
              .then((r) => onStatus(r.scheduled ? t('oasis.power.relaunchScheduled', 'Relaunch scheduled') : r.reason ?? t('oasis.power.relaunchBlocked', 'Blocked')))
              .catch((err) => onStatus(err instanceof Error ? err.message : t('oasis.power.relaunchFailed', 'Relaunch failed')));
          }}
        >
          {diag.relaunchCdp}
        </button>
      </div>

      <DiagnosticsPanel t={t} />
    </section>
  );
}
