import { useEffect, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { IconSync } from './Icons.js';

interface PowerSyncCardProps {
  snapshot: StudioSnapshot;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

interface RestorePreviewState {
  token: string;
  fingerprint: string;
  changedSettings: string[];
}

export function PowerSyncCard({ snapshot, onStatus, t }: PowerSyncCardProps) {
  const studioApi = useStudioApi();
  const [webdavUrl, setWebdavUrl] = useState(snapshot.sync.webdavUrl);
  const [webdavUser, setWebdavUser] = useState(snapshot.sync.webdavUsername ?? '');
  const [webdavPass, setWebdavPass] = useState('');
  const [webdavEnabled, setWebdavEnabled] = useState(snapshot.sync.webdavEnabled);
  const [usageTarget, setUsageTarget] = useState(snapshot.sync.usageSyncTarget ?? '');
  const [usageEnabled, setUsageEnabled] = useState(snapshot.sync.usageSyncEnabled);
  const [restorePreview, setRestorePreview] = useState<RestorePreviewState | null>(null);
  const syncDirtyRef = useRef(false);

  useEffect(() => {
    if (syncDirtyRef.current) return;
    setWebdavUrl(snapshot.sync.webdavUrl);
    setWebdavUser(snapshot.sync.webdavUsername ?? '');
    setWebdavEnabled(snapshot.sync.webdavEnabled);
    setUsageTarget(snapshot.sync.usageSyncTarget ?? '');
    setUsageEnabled(snapshot.sync.usageSyncEnabled);
  }, [
    snapshot.sync.webdavUrl,
    snapshot.sync.webdavUsername,
    snapshot.sync.webdavEnabled,
    snapshot.sync.usageSyncTarget,
    snapshot.sync.usageSyncEnabled,
  ]);

  const saveSyncConfig = async () => {
    try {
      await studioApi.updateSettings({
        sync: {
          webdavEnabled,
          webdavUrl: webdavUrl.trim(),
          webdavUsername: webdavUser.trim(),
          usageSyncEnabled: usageEnabled,
          usageSyncTarget: usageTarget.trim(),
        },
      });
      syncDirtyRef.current = false;
      onStatus(t('oasis.power.syncSaved', 'Sync configuration saved'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.syncSaveFailed', 'Sync save failed'));
    }
  };

  const saveWebdavPassword = async () => {
    try {
      const res = await studioApi.setWebdavPassword(webdavPass);
      setWebdavPass('');
      onStatus(res.hasPassword ? t('oasis.power.webdavPasswordSaved', 'Password saved in OS Vault') : t('oasis.power.webdavPasswordCleared', 'WebDAV password cleared'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.webdavPasswordFailed', 'Failed to store WebDAV password'));
    }
  };

  const runSync = async (target: 'webdav' | 'usage' | 'ssh') => {
    onStatus(t('oasis.power.syncRunning', 'Running {target} sync…', { target }));
    try {
      const res = await studioApi.runSync(target);
      onStatus(res.summary ?? (res.ok
        ? t('oasis.power.syncComplete', '{target} sync complete', { target })
        : t('oasis.power.syncTargetFailed', '{target} sync failed', { target })));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.syncFailed', 'Sync failed'));
    }
  };

  const handlePreviewRestore = async () => {
    onStatus(t('oasis.power.checkingSnapshot', 'Checking WebDAV snapshot…'));
    try {
      const res = await studioApi.previewWebdavRestore();
      if (!res.ok || !res.previewToken) {
        onStatus(res.error ?? t('oasis.power.noSnapshot', 'No WebDAV snapshot available to restore'));
        return;
      }
      const changed = res.changedSettings ?? [];
      setRestorePreview({
        token: res.previewToken,
        fingerprint: res.fingerprint ?? '',
        changedSettings: changed,
      });
      onStatus(t('oasis.power.restorePreviewReady', 'Restore preview ready ({n} changes)', { n: changed.length }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.restorePreviewFailed', 'Restore preview failed'));
    }
  };

  const handleApplyRestore = async () => {
    if (!restorePreview) return;
    try {
      const res = await studioApi.applyWebdavRestore(restorePreview.token);
      setRestorePreview(null);
      onStatus(res.ok ? t('oasis.power.snapshotRestored', 'WebDAV snapshot restored') : res.error ?? t('oasis.power.restoreFailed', 'Restore failed'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.restoreApplyFailed', 'Restore apply failed'));
    }
  };

  const handleImportUsage = async () => {
    onStatus(t('oasis.power.importingUsage', 'Importing peer usage…'));
    try {
      const res = await studioApi.importUsage(usageTarget.trim() || undefined);
      onStatus(res.ok
        ? t('oasis.power.importedUsage', 'Imported {records} record(s) from {peers} peer(s)', { records: res.records ?? 0, peers: res.peers ?? 0 })
        : res.error ?? t('oasis.power.usageImportFailed', 'Usage import failed'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.usageImportFailed', 'Usage import failed'));
    }
  };

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.power.remoteSync', 'SSH, WSL2, WebDAV & Usage Sync')}</h3>
        <div class="oasis-row">
          {snapshot.sync.hasWebdavPassword && (
            <span class="oasis-pill ok">{t('oasis.power.webdavPasswordSaved', 'Vault PW')}</span>
          )}
          <span class={`oasis-pill ${snapshot.sync.wslBridgeActive ? 'ok' : ''}`}>
            WSL2: {snapshot.sync.wslBridgeActive ? t('oasis.status.active', 'Active') : t('oasis.power.standby', 'Standby')}
          </span>
        </div>
      </div>

      <div class="oasis-grid-2">
        <div class="oasis-item box">
          <div class="oasis-between">
            <strong style={{ fontSize: '11.5px' }}>{t('oasis.power.webdavSettingsSync', 'WebDAV Settings Sync')}</strong>
            <button
              type="button"
              class={`oasis-btn sm ${webdavEnabled ? 'primary' : ''}`}
              onClick={() => { syncDirtyRef.current = true; setWebdavEnabled((v) => !v); }}
            >
              {webdavEnabled ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
            </button>
          </div>
          <input class="oasis-input" placeholder="https://dav.example.com/oasis/" value={webdavUrl} onInput={(e) => { syncDirtyRef.current = true; setWebdavUrl((e.target as HTMLInputElement).value); }} />
          <input class="oasis-input" placeholder={t('oasis.power.usernamePlaceholder', 'Username')} value={webdavUser} onInput={(e) => { syncDirtyRef.current = true; setWebdavUser((e.target as HTMLInputElement).value); }} />
          <div class="oasis-row">
            <input
              class="oasis-input"
              style={{ flex: 1 }}
              type="password"
              placeholder={t('oasis.power.webdavPassword', 'WebDAV Password (OS Vault)')}
              value={webdavPass}
              onInput={(e) => setWebdavPass((e.target as HTMLInputElement).value)}
            />
            <button type="button" class="oasis-btn sm" onClick={() => void saveWebdavPassword()}>
              {webdavPass.trim() ? t('oasis.action.save', 'Save') : t('oasis.power.clear', 'Clear')}
            </button>
          </div>
          <div class="oasis-row">
            <button type="button" class="oasis-btn sm" onClick={() => void saveSyncConfig()}>{t('oasis.action.save', 'Save')}</button>
            <button type="button" class="oasis-btn sm primary" onClick={() => void runSync('webdav')}>
              <IconSync size={12} />
              {t('oasis.power.syncNow', 'Sync Now')}
            </button>
            <button type="button" class="oasis-btn sm" onClick={() => void handlePreviewRestore()}>
              {t('oasis.power.pullRestore', 'Pull / Restore')}
            </button>
          </div>
          {restorePreview && (
            <div class="oasis-item box" style={{ marginTop: '4px' }}>
              <span class="oasis-mono oasis-muted">
                {t('oasis.power.restorePreviewReady', 'Restore preview ready ({n} changes)', { n: restorePreview.changedSettings.length })} · #{restorePreview.fingerprint.slice(0, 8)} · {restorePreview.changedSettings.length ? restorePreview.changedSettings.join(', ') : t('oasis.power.noDiffs', 'No diffs')}
              </span>
              <div class="oasis-row">
                <button type="button" class="oasis-btn sm primary" onClick={() => void handleApplyRestore()}>{t('oasis.power.applyRestore', 'Apply Restore')}</button>
                <button type="button" class="oasis-btn sm" onClick={() => setRestorePreview(null)}>{t('oasis.action.cancel', 'Cancel')}</button>
              </div>
            </div>
          )}
        </div>

        <div class="oasis-item box">
          <div class="oasis-between">
            <strong style={{ fontSize: '11.5px' }}>{t('oasis.power.usageSyncSsh', 'Usage Sync & SSH')}</strong>
            <button
              type="button"
              class={`oasis-btn sm ${usageEnabled ? 'primary' : ''}`}
              onClick={() => { syncDirtyRef.current = true; setUsageEnabled((v) => !v); }}
            >
              {usageEnabled ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
            </button>
          </div>
          <input class="oasis-input" placeholder="/path/to/shared/oasis-usage" value={usageTarget} onInput={(e) => { syncDirtyRef.current = true; setUsageTarget((e.target as HTMLInputElement).value); }} />
          <div class="oasis-row">
            <button type="button" class="oasis-btn sm" onClick={() => void saveSyncConfig()}>{t('oasis.action.save', 'Save')}</button>
            <button type="button" class="oasis-btn sm" onClick={() => void runSync('usage')}>{t('oasis.power.exportUsage', 'Export Usage')}</button>
            <button type="button" class="oasis-btn sm" onClick={() => void handleImportUsage()}>{t('oasis.power.importUsage', 'Import Usage')}</button>
            <button type="button" class="oasis-btn sm" onClick={() => void runSync('ssh')}>{t('oasis.power.discoverSsh', 'Discover SSH')}</button>
          </div>
          {snapshot.sync.sshHosts.length > 0 && (
            <div class="oasis-muted oasis-mono">SSH: {snapshot.sync.sshHosts.join(', ')}</div>
          )}
        </div>
      </div>
    </section>
  );
}
