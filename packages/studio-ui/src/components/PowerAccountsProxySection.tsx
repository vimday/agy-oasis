import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { IconTrash } from './Icons.js';
import { PowerProxyCard } from './PowerProxyCard.js';
import { checkResult, usePendingAction } from './settings-actions.js';

interface PowerAccountsProxySectionProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  showAccounts: boolean;
  showProxy: boolean;
  t: TranslatorFn;
}

export function PowerAccountsProxySection({
  snapshot, onLocalPatch, onStatus, showAccounts, showProxy, t,
}: PowerAccountsProxySectionProps) {
  const studioApi = useStudioApi();
  const capture = usePendingAction();
  const accountAction = usePendingAction();
  const accountConfig = usePendingAction();
  const [captureLabel, setCaptureLabel] = useState('');
  const [captureEmail, setCaptureEmail] = useState('');
  const [threshold, setThreshold] = useState<string | null>(null);
  const autoSwitch = Boolean(snapshot.accountsAutoSwitch?.enabled);
  const thresholdPct = threshold ?? String(snapshot.accountsAutoSwitch?.thresholdPct ?? 10);
  const [confirmDeleteAcctId, setConfirmDeleteAcctId] = useState<string | null>(null);

  const captureAccount = async () => {
    onStatus(t('oasis.power.capturingCredential', 'Capturing active OS credential…'));
    try {
      const res = await studioApi.captureAccount(captureLabel.trim() || undefined, captureEmail.trim() || undefined);
      checkResult(res, t('oasis.power.captureFailed'));
      setCaptureLabel('');
      setCaptureEmail('');
      onStatus(res.ok ? t('oasis.power.capturedAccount', 'Captured active account into vault') : res.error ?? t('oasis.power.captureFailed', 'Capture failed'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.captureFailed', 'Capture failed'));
    }
  };

  const switchAccount = async (id: string, label: string) => {
    try {
      const res = await studioApi.switchAccount(id);
      if (!res.ok) { onStatus(res.error ?? t('oasis.power.switchFailed', 'Switch failed')); return; }
      const msg = res.deferred
        ? t('oasis.power.switchQueued', 'Switch queued; relaunch required')
        : (res.message ?? t('oasis.power.switchedTo', 'Switched to {label}', { label }));
      onStatus(`${label}: ${msg}`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.switchFailed', 'Switch failed'));
    }
  };

  const deleteAccount = async (id: string, label: string) => {
    if (confirmDeleteAcctId !== id) { setConfirmDeleteAcctId(id); return; }
    setConfirmDeleteAcctId(null);
    try {
      checkResult(await studioApi.deleteAccount(id), t('oasis.power.deleteFailed'));
      onStatus(t('oasis.power.removedAccount', 'Removed {label}', { label }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.deleteFailed', 'Delete failed'));
    }
  };

  const commitAccountConfig = async (nextEnabled: boolean) => {
    const fallbackPct = snapshot.accountsAutoSwitch?.thresholdPct ?? 10;
    const parsedPct = thresholdPct.trim() === '' ? NaN : Number(thresholdPct);
    const clamped = Math.max(1, Math.min(50, Math.round(Number.isFinite(parsedPct) ? parsedPct : fallbackPct)));
    try {
      checkResult(await studioApi.updateAccountConfig({
        autoSwitchEnabled: nextEnabled, autoSwitchThresholdPct: clamped,
      }), t('oasis.power.accountConfigFailed'));
      setThreshold(null);
      onLocalPatch({
        accountsAutoSwitch: {
          ...snapshot.accountsAutoSwitch,
          enabled: nextEnabled,
          thresholdPct: clamped,
          cooldownMinutes: snapshot.accountsAutoSwitch?.cooldownMinutes ?? 2,
        },
      });
      onStatus(t('oasis.power.autoSwitchSummary', 'Auto-Switch {state} ({pct}% 5h)', {
        state: nextEnabled ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off'), pct: clamped,
      }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.accountConfigFailed', 'Account config update failed'));
    }
  };

  return (
    <>
      {showAccounts && (
        <section class="oasis-card">
          <div class="oasis-card-head">
            <h3>{t('oasis.power.accounts', 'Multi-Account Vault')}</h3>
          </div>
          <div class="oasis-row">
            <input
              class="oasis-input"
              style={{ flex: 1, minWidth: '130px' }}
              disabled={capture.busy} aria-label={t('oasis.power.aliasPlaceholder')}
              placeholder={t('oasis.power.aliasPlaceholder', 'Alias (e.g. Work / Personal)')}
              value={captureLabel}
              onInput={(e) => setCaptureLabel((e.target as HTMLInputElement).value)}
            />
            <input
              class="oasis-input"
              style={{ flex: 1, minWidth: '140px' }}
              disabled={capture.busy} aria-label={t('oasis.power.emailOptional')}
              placeholder={t('oasis.power.emailOptional', 'Email (optional)')}
              value={captureEmail}
              onInput={(e) => setCaptureEmail((e.target as HTMLInputElement).value)}
            />
            <button type="button" class="oasis-btn primary" disabled={capture.busy} onClick={() => void capture.run(captureAccount)}>
              {t('oasis.power.captureAccount', 'Capture Current Account')}
            </button>
          </div>
          {snapshot.accounts.length === 0 ? (
            <div class="oasis-empty-box">{t('oasis.power.noAccounts', 'No accounts stored yet. Capture the active OS keychain slot above.')}</div>
          ) : (
            <div class="oasis-list">
              {snapshot.accounts.map((a) => (
                <div key={a.id} class="oasis-item">
                  <div class="oasis-between">
                    <div class="oasis-row">
                      <span class={`oasis-pill ${a.active ? 'ok' : ''}`}>{a.scope.toUpperCase()}</span>
                      <strong class="oasis-truncate">{a.label}</strong>
                      {a.email && <span class="oasis-muted oasis-mono oasis-truncate">{a.email}</span>}
                    </div>
                    <div class="oasis-row">
                      {!a.active && (
                        <button type="button" class="oasis-btn sm primary" disabled={accountAction.busy} onClick={() => void accountAction.run(() => switchAccount(a.id, a.label))}>
                          {t('oasis.power.switchAccount', 'Switch')}
                        </button>
                      )}
                      {confirmDeleteAcctId === a.id && (
                        <button type="button" class="oasis-btn sm ghost" disabled={accountAction.busy} onClick={() => setConfirmDeleteAcctId(null)}>
                          {t('oasis.action.cancel', 'Cancel')}
                        </button>
                      )}
                      <button type="button" class="oasis-btn sm danger" disabled={accountAction.busy} aria-label={`${t('oasis.action.delete', 'Delete')} ${a.label}`} onClick={() => void accountAction.run(() => deleteAccount(a.id, a.label))}>
                        {confirmDeleteAcctId === a.id ? t('oasis.action.confirmDelete', 'Confirm Delete') : <IconTrash size={11} />}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div class="oasis-subpanel">
            <div class="oasis-between">
              <span class="oasis-muted">{t('oasis.power.autoSwitchBelow', 'Auto-Switch below')} {thresholdPct}% 5h</span>
              <div class="oasis-row">
                <input
                  type="number"
                  class="oasis-input"
                  aria-label={t('oasis.power.autoSwitchThresholdAria', 'Auto-switch quota threshold percent')}
                  style={{ width: '58px' }}
                  min="1"
                  max="50"
                  value={thresholdPct}
                  disabled={accountConfig.busy}
                  onInput={(e) => setThreshold(e.currentTarget.value)}
                />
                <button
                  type="button"
                  class="oasis-switch oasis-switch-btn"
                  role="switch"
                  disabled={accountConfig.busy}
                  aria-checked={autoSwitch}
                  title={t('oasis.power.autoSwitchBelow', 'Auto-Switch below')}
                  onClick={() => void accountConfig.run(() => commitAccountConfig(!autoSwitch))}
                >
                  <span class="oasis-switch-track" aria-hidden="true" />
                  <span class="oasis-sr-only">{autoSwitch ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}</span>
                </button>
                {threshold !== null && <>
                  <button type="button" class="oasis-btn sm primary" disabled={accountConfig.busy || !threshold}
                    onClick={() => void accountConfig.run(() => commitAccountConfig(autoSwitch))}>{t('oasis.action.save')}</button>
                  <button type="button" class="oasis-btn sm ghost" disabled={accountConfig.busy}
                    onClick={() => setThreshold(null)}>{t('oasis.action.cancel')}</button>
                </>}
              </div>
            </div>
          </div>
        </section>
      )}

      {showProxy && (
        <PowerProxyCard snapshot={snapshot} onLocalPatch={onLocalPatch} onStatus={onStatus} t={t} />
      )}
    </>
  );
}
