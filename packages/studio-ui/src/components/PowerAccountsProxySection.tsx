import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioSnapshot } from '../types.js';
import { usePendingAction, checkResult } from './settings-actions.js';
import { IconTrash } from './Icons.js';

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
  const proxyAction = usePendingAction();
  const accountConfig = usePendingAction();
  const [captureLabel, setCaptureLabel] = useState('');
  const [captureEmail, setCaptureEmail] = useState('');
  const [proxyDraft, setProxyDraft] = useState<Partial<Pick<StudioSnapshot['proxy'], 'url' | 'disableHttp2' | 'bypassList'>>>({});
  const { url: proxyUrl, bypassList, disableHttp2 = false } = { ...snapshot.proxy, ...proxyDraft };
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
    const clamped = Math.max(1, Math.min(50, Math.round(Number(thresholdPct) || 10)));
    try {
      checkResult(await studioApi.updateAccountConfig({
        autoSwitchEnabled: nextEnabled, autoSwitchThresholdPct: clamped,
      }), t('oasis.power.accountConfigFailed'));
      setThreshold(null);
      onLocalPatch({
        accountsAutoSwitch: {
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

  const saveProxy = async (enabled: boolean) => {
    const trimmed = proxyUrl.trim();
    if (enabled && !trimmed) { onStatus(t('oasis.power.proxyUrlRequired', 'Enter a proxy URL (e.g. http://127.0.0.1:7890) before saving.')); return; }
    try {
      checkResult(await studioApi.saveProxy({ enabled, url: trimmed, bypassList, disableHttp2 }),
        t('oasis.power.proxySaveFailed'));
      setProxyDraft({});
      onLocalPatch({
        proxy: {
          ...snapshot.proxy,
          enabled,
          url: enabled ? trimmed : '',
          bypassList,
          disableHttp2,
          runtimeStatus: enabled ? 'pending-relaunch' : 'direct',
        },
      });
      onStatus(enabled ? t('oasis.power.pendingRelaunch', 'Pending Relaunch') : t('oasis.power.proxyDisabled', 'Proxy disabled'));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.proxySaveFailed', 'Proxy save failed'));
    }
  };

  const detectProxy = async () => {
    onStatus(t('oasis.power.detectingSystemProxy', 'Detecting system proxy…'));
    try {
      const res = await studioApi.detectSystemProxy();
      const d = res.data?.detected;
      if (d) {
        const nextUrl = `${d.mode}://${d.host}:${d.port}`;
        setProxyDraft((current) => ({ ...current, url: nextUrl }));
        onStatus(t('oasis.power.detectedProxy', 'Detected {url} ({source})', { url: nextUrl, source: res.data?.source ?? 'system' }));
      } else {
        onStatus(t('oasis.power.noSystemProxy', 'No active system proxy detected'));
      }
    } catch {
      onStatus(t('oasis.power.detectProxyFailed', 'System proxy detection failed'));
    }
  };

  const probeProxy = async () => {
    const trimmed = proxyUrl.trim();
    if (!trimmed) { onStatus(t('oasis.power.proxyUrlRequiredProbe', 'Enter a proxy URL before probing.')); return; }
    onStatus(t('oasis.power.probingProxy', 'Probing proxy connectivity…'));
    try {
      const res = await studioApi.probeProxy(trimmed);
      onStatus(res.ok
        ? t('oasis.power.proxyReachable', 'Proxy reachable ({ms}ms)', { ms: res.latencyMs ?? 0 })
        : t('oasis.power.probeFailed', 'Probe failed: {error}', { error: res.error ?? t('oasis.power.unreachable', 'unreachable') }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.probeError', 'Probe error'));
    }
  };

  const proxyStatusLabel =
    snapshot.proxy.runtimeStatus === 'pending-relaunch'
      ? t('oasis.power.pendingRelaunch', 'Pending Relaunch')
      : snapshot.proxy.runtimeStatus === 'active'
        ? t('oasis.status.active', 'Active')
        : snapshot.proxy.runtimeStatus;
  const proxyPillTone =
    snapshot.proxy.runtimeStatus === 'active'
      ? 'ok'
      : snapshot.proxy.runtimeStatus === 'pending-relaunch'
        ? 'warn'
        : '';

  return (
    <>
      {showAccounts && (
        <section class="oasis-card">
          <div class="oasis-card-head">
            <h3>{t('oasis.power.accounts', 'Multi-Account Vault')}</h3>
            <span class="oasis-pill">{snapshot.accounts.length}</span>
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
            <button type="button" class="oasis-btn sm primary" disabled={capture.busy} onClick={() => void capture.run(captureAccount)}>
              {t('oasis.power.captureAccount', 'Capture Current Account')}
            </button>
          </div>
          {snapshot.accounts.length === 0 ? (
            <div class="oasis-muted">{t('oasis.power.noAccounts', 'No accounts stored yet. Capture the active OS keychain slot above.')}</div>
          ) : (
            <div class="oasis-col" style={{ gap: '2px' }}>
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
                        <button type="button" class="oasis-btn sm primary" onClick={() => void switchAccount(a.id, a.label)}>
                          {t('oasis.power.switchAccount', 'Switch')}
                        </button>
                      )}
                      <button type="button" class="oasis-btn sm danger" aria-label={`${t('oasis.action.delete', 'Delete')} ${a.label}`} onClick={() => void deleteAccount(a.id, a.label)}>
                        {confirmDeleteAcctId === a.id ? t('oasis.action.confirmDelete', 'Confirm Delete') : <IconTrash size={11} />}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div class="oasis-item box">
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
                  class={`oasis-btn sm ${autoSwitch ? 'primary' : ''}`}
                  disabled={accountConfig.busy}
                  aria-pressed={autoSwitch}
                  onClick={() => void accountConfig.run(() => commitAccountConfig(!autoSwitch))}
                >
                  {autoSwitch ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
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
        <section class="oasis-card">
          <div class="oasis-card-head">
            <h3>{t('oasis.power.proxy', 'Non-TUN Proxy')}</h3>
            <span class={`oasis-pill ${proxyPillTone}`}>{proxyStatusLabel}</span>
          </div>
          <fieldset class="oasis-settings-group" disabled={proxyAction.busy} aria-busy={proxyAction.busy}>
            <div class="oasis-grid-2x2">
              <label class="oasis-settings-field">{t('oasis.studio.proxy')} URL
                <input class="oasis-input" placeholder="http://127.0.0.1:7890" value={proxyUrl}
                  onInput={(e) => setProxyDraft({ ...proxyDraft, url: e.currentTarget.value })} />
              </label>
              <label class="oasis-settings-field">{t('oasis.power.bypassPlaceholder')}
                <input class="oasis-input" value={bypassList}
                  onInput={(e) => setProxyDraft({ ...proxyDraft, bypassList: e.currentTarget.value })} />
              </label>
            </div>
            <div class="oasis-between">
              <div class="oasis-row">
                <button type="button" class="oasis-btn sm" onClick={() => void proxyAction.run(detectProxy)}>{t('oasis.power.autoDetect')}</button>
                <button type="button" class="oasis-btn sm" disabled={!proxyUrl.trim()}
                  onClick={() => void proxyAction.run(probeProxy)}>{t('oasis.power.proxyProbe')}</button>
              </div>
              <label class="oasis-switch">
                <input type="checkbox" checked={!disableHttp2}
                  onChange={(e) => setProxyDraft({ ...proxyDraft, disableHttp2: !e.currentTarget.checked })} />
                <span class="oasis-switch-track" aria-hidden="true" />
                <span>HTTP/2 · {t(disableHttp2 ? 'oasis.state.off' : 'oasis.power.auto')}</span>
              </label>
            </div>
            <div class="oasis-row">
              <button type="button" class="oasis-btn primary" disabled={!proxyUrl.trim()}
                onClick={() => void proxyAction.run(() => saveProxy(true))}>{t('oasis.action.save')}</button>
              {Object.keys(proxyDraft).length > 0 ?
                <button type="button" class="oasis-btn ghost" onClick={() => setProxyDraft({})}>{t('oasis.action.cancel')}</button> :
                snapshot.proxy.enabled && <button type="button" class="oasis-btn"
                  onClick={() => void proxyAction.run(() => saveProxy(false))}>{t('oasis.power.disable')}</button>}
            </div>
          </fieldset>
        </section>
      )}
    </>
  );
}
