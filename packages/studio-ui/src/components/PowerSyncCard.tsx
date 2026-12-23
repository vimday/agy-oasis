import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot, SyncConfigState } from '../types.js';
import { IconSync } from './Icons.js';
import { checkResult, usePendingAction } from './settings-actions.js';

interface PowerSyncCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

interface RestorePreview {
  token: string;
  fingerprint: string;
  changes: string[];
}

type WebdavDraft = Partial<Pick<SyncConfigState, 'webdavEnabled' | 'webdavUrl' | 'webdavUsername'>>;
type UsageDraft = Partial<Pick<SyncConfigState, 'usageSyncEnabled' | 'usageSyncTarget'>>;

export function PowerSyncCard({ snapshot: { sync }, onLocalPatch, onStatus, t }: PowerSyncCardProps) {
  const api = useStudioApi();
  const { run, busy } = usePendingAction();
  const [webdav, setWebdav] = useState<WebdavDraft>({});
  const [usage, setUsage] = useState<UsageDraft>({});
  const [password, setPassword] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const revision = useRef(0);
  const latest = useRef(sync);
  latest.current = sync;
  const publish = (patch: Partial<SyncConfigState>) => {
    latest.current = { ...latest.current, ...patch };
    onLocalPatch({ sync: latest.current });
  };

  // Only locally edited fields shadow live configuration. Saving one group never commits the other.
  const form = { ...sync, ...webdav, ...usage };
  const dirtyWebdav = Object.keys(webdav).length > 0 || Boolean(password);
  const dirtyUsage = Object.keys(usage).length > 0;
  const invalidate = () => {
    revision.current++;
    setConfirmClear(false);
    setPreview(null);
  };
  useLayoutEffect(invalidate, [
    sync.webdavUrl, sync.webdavUsername, sync.webdavEnabled, sync.hasWebdavPassword,
    sync.usageSyncEnabled, sync.usageSyncTarget, webdav, usage, password,
  ]);
  const attempt = (action: () => Promise<void>, fallback: string) => run(async () => {
    try { await action(); }
    catch (err) { onStatus(err instanceof Error ? err.message : fallback); }
  });

  const updatePassword = async (value: string) => {
    const result = await api.setWebdavPassword(value);
    checkResult(result, t('oasis.power.webdavPasswordFailed'));
    publish({ hasWebdavPassword: result.hasPassword ?? Boolean(value) });
    setPassword('');
    setConfirmClear(false);
    onStatus(t(value ? 'oasis.power.webdavPasswordSaved' : 'oasis.power.webdavPasswordCleared'));
  };

  const save = (group: 'webdav' | 'usage') => attempt(async () => {
    const draft = group === 'webdav' ? webdav : usage;
    if (Object.keys(draft).length) {
      const patch = Object.fromEntries(Object.entries(draft).map(([key, value]) => [
        key, typeof value === 'string' ? value.trim() : value,
      ]));
      checkResult(await api.updateSettings({ sync: patch }), t('oasis.power.syncSaveFailed'));
      publish(patch);
      if (group === 'webdav') setWebdav({});
      else setUsage({});
    }
    if (group === 'webdav' && password.trim()) await updatePassword(password.trim());
    else onStatus(t('oasis.power.syncSaved'));
  }, t('oasis.power.syncSaveFailed'));

  const runSync = (target: 'webdav' | 'usage' | 'ssh') => attempt(async () => {
    invalidate();
    onStatus(t('oasis.power.syncRunning', undefined, { target }));
    const res = await api.runSync(target);
    onStatus(res.summary || t(res.ok ? 'oasis.power.syncComplete' : 'oasis.power.syncTargetFailed', undefined, { target }));
  }, t('oasis.power.syncFailed'));

  const previewRestore = () => attempt(async () => {
    invalidate();
    const id = revision.current;
    onStatus(t('oasis.power.checkingSnapshot'));
    const result = await api.previewWebdavRestore();
    if (revision.current !== id) return;
    if (!result.ok || !result.previewToken) {
      onStatus(result.error ?? t('oasis.power.noSnapshot'));
      return;
    }
    setPreview({
      token: result.previewToken,
      fingerprint: result.fingerprint ?? '',
      changes: result.changedSettings ?? [],
    });
    onStatus(t('oasis.power.restorePreviewReady', undefined, { n: result.changedSettings?.length ?? 0 }));
  }, t('oasis.power.restorePreviewFailed'));

  const applyRestore = () => attempt(async () => {
    if (!preview) return;
    invalidate();
    checkResult(await api.applyWebdavRestore(preview.token), t('oasis.power.restoreFailed'));
    onStatus(t('oasis.power.snapshotRestored'));
  }, t('oasis.power.restoreApplyFailed'));

  const importUsage = () => attempt(async () => {
    invalidate();
    onStatus(t('oasis.power.importingUsage'));
    const res = await api.importUsage(form.usageSyncTarget?.trim() || undefined);
    checkResult(res, t('oasis.power.usageImportFailed'));
    onStatus(t('oasis.power.importedUsage', undefined, { records: res.records ?? 0, peers: res.peers ?? 0 }));
  }, t('oasis.power.usageImportFailed'));

  return (
    <>
      <section class="oasis-card">
        <fieldset class="oasis-settings-group" disabled={busy} aria-busy={busy}>
          <div class="oasis-card-head">
            <h3>{t('oasis.power.webdavSettingsSync')}</h3>
            <label class="oasis-switch">
              <input type="checkbox" aria-label={t('oasis.power.webdavSettingsSync')} checked={form.webdavEnabled}
                onChange={(e) => setWebdav({ ...webdav, webdavEnabled: e.currentTarget.checked })} />
              <span class="oasis-switch-track" aria-hidden="true" />
              <span>{t(form.webdavEnabled ? 'oasis.state.on' : 'oasis.state.off')}</span>
            </label>
          </div>
          <label class="oasis-settings-field">WebDAV URL
            <input class="oasis-input" type="url" placeholder="https://dav.example.com/oasis/" value={form.webdavUrl}
              onInput={(e) => setWebdav({ ...webdav, webdavUrl: e.currentTarget.value })} />
          </label>
          <div class="oasis-grid-2">
            <label class="oasis-settings-field">{t('oasis.power.usernamePlaceholder')}
              <input class="oasis-input" autoComplete="off" value={form.webdavUsername ?? ''}
                onInput={(e) => setWebdav({ ...webdav, webdavUsername: e.currentTarget.value })} />
            </label>
            <label class="oasis-settings-field">{t('oasis.power.webdavPassword')}
              <input class="oasis-input" type="password" autoComplete="new-password" value={password}
                placeholder={sync.hasWebdavPassword ? t('oasis.power.webdavPasswordSaved') : ''}
                onInput={(e) => setPassword(e.currentTarget.value)} />
            </label>
          </div>
          <div class="oasis-row">
            {dirtyWebdav ? <>
              <button type="button" class="oasis-btn primary" disabled={Boolean(password && !password.trim())}
                onClick={() => void save('webdav')}>{t('oasis.action.save')}</button>
              <button type="button" class="oasis-btn ghost" onClick={() => { setWebdav({}); setPassword(''); }}>
                {t('oasis.action.cancel')}
              </button>
            </> : confirmClear ? <>
              <span class="oasis-muted">{t('oasis.power.webdavPassword')}</span>
              <button type="button" class="oasis-btn danger"
                onClick={() => void attempt(() => updatePassword(''), t('oasis.power.webdavPasswordFailed'))}>
                {t('oasis.action.confirmDelete')}
              </button>
              <button type="button" class="oasis-btn ghost" onClick={() => setConfirmClear(false)}>{t('oasis.action.cancel')}</button>
            </> : <>
              <button type="button" class="oasis-btn primary" onClick={() => void runSync('webdav')}>
                <IconSync size={12} />{t('oasis.power.syncNow')}
              </button>
              <button type="button" class="oasis-btn" disabled={dirtyUsage} onClick={() => void previewRestore()}>
                {t('oasis.power.pullRestore')}
              </button>
              {sync.hasWebdavPassword && <button type="button" class="oasis-btn ghost"
                onClick={() => { setPreview(null); setConfirmClear(true); }}>
                {t('oasis.power.clear')} · {t('oasis.power.webdavPassword')}
              </button>}
            </>}
          </div>
          {preview && <div class="oasis-callout">
            <strong>{t('oasis.power.restorePreviewReady', undefined, { n: preview.changes.length })}</strong>
            {preview.fingerprint && <span class="oasis-muted oasis-mono">#{preview.fingerprint.slice(0, 8)}</span>}
            <span class="oasis-muted">{preview.changes.join(', ') || t('oasis.power.noDiffs')}</span>
            <div class="oasis-row">
              <button type="button" class="oasis-btn primary" onClick={() => void applyRestore()}>{t('oasis.power.applyRestore')}</button>
              <button type="button" class="oasis-btn" onClick={() => setPreview(null)}>{t('oasis.action.cancel')}</button>
            </div>
          </div>}
        </fieldset>
      </section>
      <section class="oasis-card">
        <fieldset class="oasis-settings-group" disabled={busy} aria-busy={busy}>
          <div class="oasis-card-head">
            <h3>{t('oasis.power.usageSyncSsh')}</h3>
            <label class="oasis-switch">
              <input type="checkbox" aria-label={t('oasis.power.usageSyncSsh')} checked={form.usageSyncEnabled}
                onChange={(e) => setUsage({ ...usage, usageSyncEnabled: e.currentTarget.checked })} />
              <span class="oasis-switch-track" aria-hidden="true" />
              <span>{t(form.usageSyncEnabled ? 'oasis.state.on' : 'oasis.state.off')}</span>
            </label>
          </div>
          <label class="oasis-settings-field">{t('oasis.power.usageSyncSsh')}
            <input class="oasis-input" aria-label={t('oasis.power.usageSyncSsh')} placeholder="/path/to/shared/oasis-usage"
              value={form.usageSyncTarget ?? ''} onInput={(e) => setUsage({ ...usage, usageSyncTarget: e.currentTarget.value })} />
          </label>
          <div class="oasis-row">
            {dirtyUsage ? <>
              <button type="button" class="oasis-btn primary" onClick={() => void save('usage')}>{t('oasis.action.save')}</button>
              <button type="button" class="oasis-btn ghost" onClick={() => setUsage({})}>{t('oasis.action.cancel')}</button>
            </> : <>
              <button type="button" class="oasis-btn" onClick={() => void runSync('usage')}>{t('oasis.power.exportUsage')}</button>
              <button type="button" class="oasis-btn" onClick={() => void importUsage()}>{t('oasis.power.importUsage')}</button>
            </>}
          </div>
        </fieldset>
        <fieldset class="oasis-settings-group" disabled={busy}>
          <div class="oasis-between">
            <button type="button" class="oasis-btn" onClick={() => void runSync('ssh')}>{t('oasis.power.discoverSsh')}</button>
            <span class={`oasis-pill ${sync.wslBridgeActive ? 'ok' : ''}`}>
              WSL2 · {t(sync.wslBridgeActive ? 'oasis.status.active' : 'oasis.power.standby')}
            </span>
          </div>
          {sync.sshHosts.length > 0 && <span class="oasis-muted oasis-mono">{sync.sshHosts.join(', ')}</span>}
        </fieldset>
      </section>
    </>
  );
}
