import { useEffect, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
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
      onStatus('Sync configuration saved');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Sync save failed');
    }
  };

  const saveWebdavPassword = async () => {
    try {
      const res = await studioApi.setWebdavPassword(webdavPass);
      setWebdavPass('');
      onStatus(res.hasPassword ? t('oasis.power.webdavPasswordSaved', 'Password saved in OS Vault') : 'WebDAV password cleared');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to store WebDAV password');
    }
  };

  const runSync = async (target: 'webdav' | 'usage' | 'ssh') => {
    onStatus(`Running ${target} sync…`);
    try {
      const res = await studioApi.runSync(target);
      onStatus(res.summary ?? (res.ok ? `${target} sync complete` : `${target} sync failed`));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Sync failed');
    }
  };

  const handlePreviewRestore = async () => {
    onStatus('Checking WebDAV snapshot…');
    try {
      const res = await studioApi.previewWebdavRestore();
      if (!res.ok || !res.previewToken) {
        onStatus(res.error ?? 'No WebDAV snapshot available to restore');
        return;
      }
      setRestorePreview({
        token: res.previewToken,
        fingerprint: res.fingerprint ?? '',
        changedSettings: res.changedSettings ?? [],
      });
      onStatus(`Restore preview ready (${(res.changedSettings ?? []).length} changes)`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Restore preview failed');
    }
  };

  const handleApplyRestore = async () => {
    if (!restorePreview) return;
    try {
      const res = await studioApi.applyWebdavRestore(restorePreview.token);
      setRestorePreview(null);
      onStatus(res.ok ? 'WebDAV snapshot restored' : res.error ?? 'Restore failed');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Restore apply failed');
    }
  };

  const handleImportUsage = async () => {
    onStatus('Importing peer usage…');
    try {
      const res = await studioApi.importUsage(usageTarget.trim() || undefined);
      onStatus(res.ok ? `Imported ${res.records ?? 0} record(s) from ${res.peers ?? 0} peer(s)` : res.error ?? 'Usage import failed');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Usage import failed');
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
            WSL2: {snapshot.sync.wslBridgeActive ? 'Active' : 'Standby'}
          </span>
        </div>
      </div>

      <div class="oasis-grid-2">
        <div class="oasis-item box">
          <div class="oasis-between">
            <strong style={{ fontSize: '11.5px' }}>WebDAV Settings Sync</strong>
            <button
              type="button"
              class={`oasis-btn sm ${webdavEnabled ? 'primary' : ''}`}
              onClick={() => { syncDirtyRef.current = true; setWebdavEnabled((v) => !v); }}
            >
              {webdavEnabled ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
            </button>
          </div>
          <input class="oasis-input" placeholder="https://dav.example.com/oasis/" value={webdavUrl} onInput={(e) => { syncDirtyRef.current = true; setWebdavUrl((e.target as HTMLInputElement).value); }} />
          <input class="oasis-input" placeholder="Username" value={webdavUser} onInput={(e) => { syncDirtyRef.current = true; setWebdavUser((e.target as HTMLInputElement).value); }} />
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
              {webdavPass.trim() ? t('oasis.action.save', 'Save') : 'Clear'}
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
                Snapshot {restorePreview.fingerprint.slice(0, 8)} · {restorePreview.changedSettings.length ? restorePreview.changedSettings.join(', ') : 'No diffs'}
              </span>
              <div class="oasis-row">
                <button type="button" class="oasis-btn sm primary" onClick={() => void handleApplyRestore()}>Apply Restore</button>
                <button type="button" class="oasis-btn sm" onClick={() => setRestorePreview(null)}>{t('oasis.action.cancel', 'Cancel')}</button>
              </div>
            </div>
          )}
        </div>

        <div class="oasis-item box">
          <div class="oasis-between">
            <strong style={{ fontSize: '11.5px' }}>Usage Sync & SSH</strong>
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
            <button type="button" class="oasis-btn sm" onClick={() => void runSync('usage')}>Export Usage</button>
            <button type="button" class="oasis-btn sm" onClick={() => void handleImportUsage()}>{t('oasis.power.importUsage', 'Import Usage')}</button>
            <button type="button" class="oasis-btn sm" onClick={() => void runSync('ssh')}>Discover SSH</button>
          </div>
          {snapshot.sync.sshHosts.length > 0 && (
            <div class="oasis-muted oasis-mono">SSH: {snapshot.sync.sshHosts.join(', ')}</div>
          )}
        </div>
      </div>
    </section>
  );
}
