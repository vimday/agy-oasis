import { useEffect, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { StudioSnapshot } from '../types.js';
import { IconTrash } from './Icons.js';

interface PowerAccountsProxySectionProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  showAccounts: boolean;
  showProxy: boolean;
  relaunchLabel: string;
  resetSignal: string;
  t: TranslatorFn;
}

export function PowerAccountsProxySection({
  snapshot, onLocalPatch, onStatus, showAccounts, showProxy, relaunchLabel, resetSignal, t,
}: PowerAccountsProxySectionProps) {
  const [captureLabel, setCaptureLabel] = useState('');
  const [captureEmail, setCaptureEmail] = useState('');
  const [proxyUrl, setProxyUrl] = useState(snapshot.proxy.url);
  const [bypassList, setBypassList] = useState(snapshot.proxy.bypassList);
  const [disableHttp2, setDisableHttp2] = useState(Boolean(snapshot.proxy.disableHttp2));
  const [autoSwitch, setAutoSwitch] = useState(Boolean(snapshot.accountsAutoSwitch?.enabled));
  const [thresholdPct, setThresholdPct] = useState(snapshot.accountsAutoSwitch?.thresholdPct ?? 10);
  const [confirmDeleteAcctId, setConfirmDeleteAcctId] = useState<string | null>(null);

  const proxyDirtyRef = useRef(false);
  const acctDirtyRef = useRef(false);

  useEffect(() => { setConfirmDeleteAcctId(null); }, [resetSignal]);

  useEffect(() => {
    if (proxyDirtyRef.current) return;
    setProxyUrl(snapshot.proxy.url);
    setBypassList(snapshot.proxy.bypassList);
    setDisableHttp2(Boolean(snapshot.proxy.disableHttp2));
  }, [snapshot.proxy.url, snapshot.proxy.bypassList, snapshot.proxy.disableHttp2]);

  useEffect(() => {
    if (acctDirtyRef.current) return;
    setAutoSwitch(Boolean(snapshot.accountsAutoSwitch?.enabled));
    setThresholdPct(snapshot.accountsAutoSwitch?.thresholdPct ?? 10);
  }, [snapshot.accountsAutoSwitch?.enabled, snapshot.accountsAutoSwitch?.thresholdPct]);

  const captureAccount = async () => {
    onStatus(t('oasis.power.capturingCredential', 'Capturing active OS credential…'));
    try {
      const res = await studioApi.captureAccount(captureLabel.trim() || undefined, captureEmail.trim() || undefined);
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
      await studioApi.deleteAccount(id);
      onStatus(t('oasis.power.removedAccount', 'Removed {label}', { label }));
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.deleteFailed', 'Delete failed'));
    }
  };

  const commitAccountConfig = async (nextEnabled: boolean, rawPct: number) => {
    const clamped = Math.max(1, Math.min(50, Math.round(rawPct || 10)));
    acctDirtyRef.current = false;
    setAutoSwitch(nextEnabled);
    setThresholdPct(clamped);
    try {
      await studioApi.updateAccountConfig({ autoSwitchEnabled: nextEnabled, autoSwitchThresholdPct: clamped });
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

  const saveProxy = async (enabled: boolean, nextDisableHttp2 = disableHttp2) => {
    const trimmed = proxyUrl.trim();
    if (enabled && !trimmed) { onStatus(t('oasis.power.proxyUrlRequired', 'Enter a proxy URL (e.g. http://127.0.0.1:7890) before saving.')); return; }
    try {
      await studioApi.saveProxy({ enabled, url: trimmed, bypassList, disableHttp2: nextDisableHttp2 });
      proxyDirtyRef.current = false;
      onLocalPatch({
        proxy: {
          ...snapshot.proxy,
          enabled,
          url: enabled ? trimmed : '',
          bypassList,
          disableHttp2: nextDisableHttp2,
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
        proxyDirtyRef.current = true;
        setProxyUrl(nextUrl);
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
              placeholder={t('oasis.power.aliasPlaceholder', 'Alias (e.g. Work / Personal)')}
              value={captureLabel}
              onInput={(e) => setCaptureLabel((e.target as HTMLInputElement).value)}
            />
            <input
              class="oasis-input"
              style={{ flex: 1, minWidth: '140px' }}
              placeholder={t('oasis.power.emailOptional', 'Email (optional)')}
              value={captureEmail}
              onInput={(e) => setCaptureEmail((e.target as HTMLInputElement).value)}
            />
            <button type="button" class="oasis-btn sm primary" onClick={() => void captureAccount()}>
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
                  onInput={(e) => { acctDirtyRef.current = true; setThresholdPct(Number((e.target as HTMLInputElement).value) || 10); }}
                  onBlur={() => void commitAccountConfig(autoSwitch, thresholdPct)}
                />
                <button
                  type="button"
                  class={`oasis-btn sm ${autoSwitch ? 'primary' : ''}`}
                  onClick={() => void commitAccountConfig(!autoSwitch, thresholdPct)}
                >
                  {autoSwitch ? t('oasis.state.on', 'On') : t('oasis.state.off', 'Off')}
                </button>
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
          <div class="oasis-grid-2x2">
            <input class="oasis-input" placeholder="http://127.0.0.1:7890" value={proxyUrl} onInput={(e) => { proxyDirtyRef.current = true; setProxyUrl((e.target as HTMLInputElement).value); }} />
            <input class="oasis-input" placeholder={t('oasis.power.bypassPlaceholder', 'Bypass (localhost,127.0.0.1)')} value={bypassList} onInput={(e) => { proxyDirtyRef.current = true; setBypassList((e.target as HTMLInputElement).value); }} />
          </div>
          <div class="oasis-row">
            <button type="button" class="oasis-btn sm primary" onClick={() => void saveProxy(true)}>{t('oasis.action.save', 'Save')}</button>
            <button type="button" class="oasis-btn sm" onClick={() => void saveProxy(false)}>{t('oasis.power.disable', 'Disable')}</button>
            <button type="button" class="oasis-btn sm" onClick={() => void detectProxy()}>{t('oasis.power.autoDetect', 'Auto-Detect')}</button>
            <button type="button" class="oasis-btn sm" onClick={() => void probeProxy()}>{t('oasis.power.proxyProbe', 'Probe')}</button>
            <button
              type="button"
              class={`oasis-btn sm ${disableHttp2 ? 'primary' : ''}`}
              onClick={() => {
                const next = !disableHttp2;
                setDisableHttp2(next);
                if (snapshot.proxy.enabled && proxyUrl.trim()) void saveProxy(true, next);
                else proxyDirtyRef.current = true;
              }}
            >
              HTTP/2: {disableHttp2 ? t('oasis.state.off', 'Off') : t('oasis.power.auto', 'Auto')}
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
              {relaunchLabel}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
