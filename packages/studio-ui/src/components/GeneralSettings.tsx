import { useState } from 'preact/hooks';
import { createStudioI18n, LANGUAGE_LABELS, resolveEffectiveLocale, SUPPORTED_LOCALES } from '@agy-oasis/i18n/studio';
import type { TranslatorFn } from '../App.js';
import { CURRENCIES } from '../default-snapshot.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { IconDownload, IconUpload } from './Icons.js';
import { getGeneralUiLabels } from './general-labels.js';
import { checkResult, usePendingAction } from './settings-actions.js';
import { downloadBlob } from './usage-data.js';

interface Props {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function GeneralSettings({ snapshot, onLocalPatch, onStatus, t }: Props) {
  const studioApi = useStudioApi();
  const settingsIo = usePendingAction();
  const [sceneJson, setSceneJson] = useState('');
  const [showImport, setShowImport] = useState(false);
  const hostLang = snapshot.hostAppearance?.lang ?? null;
  const resolvedHostLang = resolveEffectiveLocale('auto', hostLang);
  const effLocale = resolveEffectiveLocale(snapshot.language, hostLang);
  const g = getGeneralUiLabels(effLocale);
  const marketOn = snapshot.marketTickerEnabled !== false;
  const handleLanguage = async (lang: string, translateHost?: boolean) => {
    const prevLang = snapshot.language;
    const prevTranslate = snapshot.translateHostUi ?? false;
    const nextTranslate = translateHost ?? prevTranslate;
    onLocalPatch({ language: lang, translateHostUi: nextTranslate });
    const eff = resolveEffectiveLocale(lang, hostLang);
    const targetI18n = createStudioI18n(eff);
    try {
      checkResult(await studioApi.setLanguage(lang, nextTranslate), t('oasis.health.languageUpdateFailed', 'Language update failed'));
      const label = lang === 'auto'
        ? `${targetI18n.tOasis('oasis.i18n.followApp')} (${LANGUAGE_LABELS[resolvedHostLang] ?? resolvedHostLang})`
        : (LANGUAGE_LABELS[lang as keyof typeof LANGUAGE_LABELS] ?? lang);
      onStatus(`${targetI18n.tOasis('oasis.settings.language')}: ${label}`);
    } catch (err) {
      onLocalPatch({ language: prevLang, translateHostUi: prevTranslate });
      onStatus(err instanceof Error ? err.message : t('oasis.health.languageUpdateFailed', 'Language update failed'));
    }
  };

  const handleHudCache = async (show: boolean) => {
    const prev = snapshot.hudShowCache ?? true;
    onLocalPatch({ hudShowCache: show });
    try { checkResult(await studioApi.setHudShowCache(show), t('oasis.health.settingUpdateFailed', 'Setting update failed')); }
    catch (err) {
      onLocalPatch({ hudShowCache: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    }
  };

  const handleHudExportMd = async (show: boolean) => {
    const prev = snapshot.hudShowExportMd ?? false;
    onLocalPatch({ hudShowExportMd: show });
    try { checkResult(await studioApi.setHudShowExportMd(show), t('oasis.health.settingUpdateFailed', 'Setting update failed')); }
    catch (err) {
      onLocalPatch({ hudShowExportMd: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    }
  };

  const handleHudCompact = async (show: boolean) => {
    const prev = snapshot.hudShowCompactButton ?? false;
    onLocalPatch({ hudShowCompactButton: show });
    try { checkResult(await studioApi.setHudShowCompactButton(show), t('oasis.health.settingUpdateFailed', 'Setting update failed')); }
    catch (err) {
      onLocalPatch({ hudShowCompactButton: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    }
  };

  const handleAutoAllowGuard = async (enabled: boolean) => {
    const prev = snapshot.autoAllowGuard !== false;
    onLocalPatch({ autoAllowGuard: enabled });
    try { checkResult(await studioApi.updateSettings({ autoAllowGuard: enabled }), t('oasis.health.settingUpdateFailed', 'Setting update failed')); }
    catch (err) {
      onLocalPatch({ autoAllowGuard: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    }
  };

  const handleMarketToggle = async (field: 'marketTickerEnabled' | 'hudShowMarketTicker', enabled: boolean) => {
    const prev = snapshot[field] ?? true;
    onLocalPatch({ [field]: enabled });
    try { checkResult(await studioApi.updateSettings({ [field]: enabled }), t('oasis.health.settingUpdateFailed', 'Setting update failed')); }
    catch (err) {
      onLocalPatch({ [field]: prev });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed', 'Setting update failed'));
    }
  };

  const exportScene = async () => {
    onStatus(t('oasis.atelier.exportingSettings', 'Exporting settings JSON…'));
    try {
      const res = await studioApi.callRpc<{ json: string }>('settings.export', {});
      if (!res.ok || !res.data?.json) throw new Error();
      downloadBlob(new Blob([res.data.json], { type: 'application/json' }), `oasis-settings-${snapshot.scene}.json`);
      onStatus(t('oasis.atelier.exportedSettings', 'Exported settings JSON'));
    } catch {
      onStatus(t('oasis.atelier.exportFailed', 'Export failed'));
    }
  };

  const importScene = async () => {
    if (!sceneJson.trim()) return;
    try {
      const res = await studioApi.callRpc('settings.import', { json: sceneJson });
      onStatus(res.ok
        ? t('oasis.atelier.importedSettings', 'Imported settings configuration')
        : res.error?.message ?? t('oasis.atelier.invalidSettingsJson', 'Invalid settings JSON'));
      if (res.ok) {
        setShowImport(false);
        setSceneJson('');
        try { onLocalPatch(await studioApi.getSnapshot()); } catch {}
      }
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.atelier.importFailed', 'Import failed'));
    }
  };

  const setCurrency = async (currency: string) => {
    try {
      checkResult(await studioApi.setCurrency(currency), t('oasis.health.settingUpdateFailed'));
      onLocalPatch({ currency });
    } catch (err) {
      onLocalPatch({ currency: snapshot.currency });
      onStatus(err instanceof Error ? err.message : t('oasis.health.settingUpdateFailed'));
    }
  };

  return (
    <>
      <section class="oasis-card oasis-preferences">
        <div class="oasis-card-head">
          <h3>{g.languageRegion}</h3>
        </div>
        <div class="oasis-pref-rows">
          <div class="oasis-pref-row" data-stack="narrow">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.settings.language', 'Language')}</span>
              <span class="oasis-pref-desc">{g.languageDesc}</span>
            </div>
            <select
              class="oasis-select"
              aria-label={t('oasis.settings.language', 'Language')}
              value={snapshot.language || 'auto'}
              onChange={(e) => void handleLanguage((e.target as HTMLSelectElement).value)}
            >
              <option value="auto">{t('oasis.i18n.followApp', 'Follow App Language')} ({LANGUAGE_LABELS[resolvedHostLang] ?? resolvedHostLang})</option>
              {SUPPORTED_LOCALES.map((loc) => <option key={loc} value={loc}>{LANGUAGE_LABELS[loc] ?? loc} ({loc})</option>)}
            </select>
          </div>
          <label class="oasis-pref-row">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.i18n.translateHost', 'Translate Host App UI')}</span>
              <span class="oasis-pref-desc">{g.translateHostDesc}</span>
            </div>
            <span class="oasis-switch">
              <input type="checkbox" role="switch" checked={Boolean(snapshot.translateHostUi)} onChange={(e) => void handleLanguage(snapshot.language || 'auto', (e.target as HTMLInputElement).checked)} />
              <span class="oasis-switch-track" aria-hidden="true" />
            </span>
          </label>
          <div class="oasis-pref-row" data-stack="narrow">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.dashboard.currency')}</span>
              <span class="oasis-pref-desc">{g.currencyDesc}</span>
            </div>
            <select
              class="oasis-select oasis-pref-currency"
              aria-label={t('oasis.dashboard.currency')}
              value={snapshot.currency}
              onChange={(e) => void setCurrency(e.currentTarget.value)}
            >
              {CURRENCIES.map((id) => <option value={id} key={id}>{id}</option>)}
            </select>
          </div>
        </div>
      </section>

      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{g.footerBar}</h3>
        </div>
        <div class="oasis-pref-rows">
          <label class="oasis-pref-row">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.telemetry.cacheHit', 'Cache Hit Rate')}</span>
              <span class="oasis-pref-desc">{g.cacheDesc}</span>
            </div>
            <span class="oasis-switch">
              <input type="checkbox" role="switch" checked={snapshot.hudShowCache !== false} onChange={(e) => void handleHudCache((e.target as HTMLInputElement).checked)} />
              <span class="oasis-switch-track" aria-hidden="true" />
            </span>
          </label>
          <label class="oasis-pref-row">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.hud.exportToggle', 'Show Export Button in Footer')}</span>
              <span class="oasis-pref-desc">{g.exportDesc}</span>
            </div>
            <span class="oasis-switch">
              <input type="checkbox" role="switch" checked={Boolean(snapshot.hudShowExportMd)} onChange={(e) => void handleHudExportMd((e.target as HTMLInputElement).checked)} />
              <span class="oasis-switch-track" aria-hidden="true" />
            </span>
          </label>
          <label class="oasis-pref-row">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.hud.compactToggle', 'Show /compact Button in Footer')}</span>
              <span class="oasis-pref-desc">{g.compactDesc}</span>
            </div>
            <span class="oasis-switch">
              <input type="checkbox" role="switch" checked={Boolean(snapshot.hudShowCompactButton)} onChange={(e) => void handleHudCompact((e.target as HTMLInputElement).checked)} />
              <span class="oasis-switch-track" aria-hidden="true" />
            </span>
          </label>
          <label class="oasis-pref-row">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{g.autoAllowTitle}</span>
              <span class="oasis-pref-desc">{g.autoAllowDesc}</span>
            </div>
            <span class="oasis-switch">
              <input type="checkbox" role="switch" checked={snapshot.autoAllowGuard !== false} onChange={(e) => void handleAutoAllowGuard((e.target as HTMLInputElement).checked)} />
              <span class="oasis-switch-track" aria-hidden="true" />
            </span>
          </label>
        </div>
      </section>

      <section class="oasis-card">
        <div class="oasis-card-head">
          <h3>{g.marketPulse}</h3>
        </div>
        <div class="oasis-pref-rows">
          <label class="oasis-pref-row">
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.market.toggle', 'Live Market Ticker (SSE / BTC)')}</span>
              <span class="oasis-pref-desc">{g.marketDesc}</span>
            </div>
            <span class="oasis-switch">
              <input type="checkbox" role="switch" checked={marketOn} onChange={(e) => void handleMarketToggle('marketTickerEnabled', (e.target as HTMLInputElement).checked)} />
              <span class="oasis-switch-track" aria-hidden="true" />
            </span>
          </label>
          <label class="oasis-pref-row" data-sub="true" data-disabled={String(!marketOn)}>
            <div class="oasis-pref-meta">
              <span class="oasis-pref-title">{t('oasis.market.footerToggle', 'Show Market Ticker in Footer')}</span>
              <span class="oasis-pref-desc">{g.marketFooterDesc}</span>
            </div>
            <span class="oasis-switch">
              <input
                type="checkbox"
                role="switch"
                checked={marketOn && snapshot.hudShowMarketTicker !== false}
                disabled={!marketOn}
                onChange={(e) => void handleMarketToggle('hudShowMarketTicker', (e.target as HTMLInputElement).checked)}
              />
              <span class="oasis-switch-track" aria-hidden="true" />
            </span>
          </label>
        </div>
      </section>

      <section class="oasis-card">
        <div class="oasis-card-head">
          <div class="oasis-pref-meta">
            <h3>{g.backup}</h3>
            <span class="oasis-pref-desc">{g.backupDesc}</span>
          </div>
          <div class="oasis-row">
            <button type="button" class="oasis-btn sm" disabled={settingsIo.busy} onClick={() => void settingsIo.run(exportScene)}>
              <IconDownload size={12} />
              {t('oasis.action.export', 'Export')} JSON
            </button>
            <button type="button" class="oasis-btn sm" onClick={() => setShowImport((v) => !v)}>
              <IconUpload size={12} />
              {t('oasis.action.import', 'Import')} JSON
            </button>
          </div>
        </div>

        {showImport && (
          <div class="oasis-subpanel">
            <textarea aria-label={t('oasis.atelier.sceneJsonPlaceholder')}
              class="oasis-textarea"
              placeholder={t('oasis.atelier.sceneJsonPlaceholder', 'Paste exported Oasis settings JSON here...')}
              value={sceneJson}
              onInput={(e) => setSceneJson((e.target as HTMLTextAreaElement).value)}
            />
            <div class="oasis-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" class="oasis-btn sm ghost" onClick={() => setShowImport(false)}>
                {t('oasis.action.cancel', 'Cancel')}
              </button>
              <button type="button" class="oasis-btn sm primary" disabled={settingsIo.busy || !sceneJson.trim()} onClick={() => void settingsIo.run(importScene)}>
                {t('oasis.action.apply', 'Apply')}
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
