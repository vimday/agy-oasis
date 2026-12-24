import { useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { copyStudioText } from '../clipboard.js';
import { useStudioApi } from '../studio-context.js';
import type { ProxyCandidateItem, ProxyProbeOutcome, StudioSnapshot } from '../types.js';
import { checkResult, usePendingAction } from './settings-actions.js';

interface PowerProxyCardProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

type ProxyDraft = Partial<Pick<StudioSnapshot['proxy'], 'url' | 'disableHttp2' | 'bypassList' | 'username'>> & {
  password?: string;
  clearPassword?: boolean;
};

export function PowerProxyCard({ snapshot, onLocalPatch, onStatus, t }: PowerProxyCardProps) {
  const studioApi = useStudioApi();
  const proxyAction = usePendingAction();
  const [proxyDraft, setProxyDraft] = useState<ProxyDraft>({});
  const [candidates, setCandidates] = useState<ProxyCandidateItem[]>([]);
  const [probeState, setProbeState] = useState<ProxyProbeOutcome | null>(null);

  const {
    url: proxyUrl,
    bypassList,
    disableHttp2 = false,
    username = '',
  } = { ...snapshot.proxy, ...proxyDraft };
  const draftPassword = proxyDraft.password ?? '';
  const hasSavedPassword = Boolean(snapshot.proxy.hasPassword && !proxyDraft.clearPassword);

  const saveProxy = async (enabled: boolean): Promise<boolean> => {
    const trimmed = proxyUrl.trim();
    if (enabled && !trimmed) {
      onStatus(t('oasis.power.proxyUrlRequired', 'Enter a proxy URL (e.g. http://127.0.0.1:7890) before saving.'));
      return false;
    }
    try {
      checkResult(
        await studioApi.saveProxy({
          enabled,
          url: trimmed,
          bypassList,
          username: username.trim(),
          ...(draftPassword ? { password: draftPassword } : {}),
          ...(proxyDraft.clearPassword ? { clearPassword: true } : {}),
          disableHttp2,
        }),
        t('oasis.power.proxySaveFailed'),
      );
      setProxyDraft({});
      onLocalPatch({
        proxy: {
          ...snapshot.proxy,
          enabled,
          url: enabled ? trimmed : '',
          bypassList,
          username: enabled ? username.trim() : undefined,
          hasPassword: enabled && (Boolean(draftPassword) || hasSavedPassword),
          disableHttp2,
          daemonProxyActive: enabled,
          runtimeStatus: enabled ? 'pending-relaunch' : 'direct',
        },
      });
      onStatus(enabled ? t('oasis.power.pendingRelaunch', 'Pending Relaunch') : t('oasis.power.proxyDisabled', 'Proxy disabled'));
      return true;
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.proxySaveFailed', 'Proxy save failed'));
      return false;
    }
  };

  const detectProxy = async () => {
    onStatus(t('oasis.power.detectingSystemProxy', 'Detecting system proxy…'));
    try {
      const res = await studioApi.detectSystemProxy();
      const list = res.data?.candidates ?? [];
      setCandidates(list);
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
    if (!trimmed) {
      onStatus(t('oasis.power.proxyUrlRequiredProbe', 'Enter a proxy URL before probing.'));
      return;
    }
    onStatus(t('oasis.power.probingProxy', 'Probing proxy connectivity…'));
    try {
      const res = await studioApi.probeProxy(trimmed, {
        ...(username.trim() ? { username: username.trim() } : {}),
        ...(draftPassword ? { password: draftPassword } : {}),
      });
      setProbeState(res);
      onStatus(
        res.ok
          ? t('oasis.power.proxyReachable', 'Proxy reachable ({ms}ms)', { ms: res.latencyMs ?? 0 })
          : t('oasis.power.probeFailed', 'Probe failed: {error}', { error: res.error ?? t('oasis.power.unreachable', 'unreachable') }),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('oasis.power.probeError', 'Probe error');
      setProbeState({ ok: false, error: msg });
      onStatus(msg);
    }
  };

  const relaunchWithProxy = async () => {
    try {
      if (Object.keys(proxyDraft).length > 0 && proxyUrl.trim()) {
        if (!(await saveProxy(true))) return;
      }
      const r = await studioApi.relaunch();
      onStatus(
        r.scheduled
          ? t('oasis.power.relaunchScheduled', 'Relaunch scheduled')
          : r.reason ?? t('oasis.power.relaunchBlocked', 'Blocked'),
      );
    } catch (err) {
      onStatus(err instanceof Error ? err.message : t('oasis.power.relaunchFailed', 'Relaunch failed'));
    }
  };

  const copyLaunchCmd = async () => {
    const cmd = snapshot.proxy.relaunchCommand;
    if (!cmd) return;
    const ok = await copyStudioText(cmd);
    onStatus(ok ? t('oasis.power.proxyCmdCopied', 'Launch command copied') : cmd);
  };

  const needsRelaunch = snapshot.proxy.enabled && (snapshot.proxy.runtimeStatus === 'pending-relaunch' || snapshot.proxy.hostEnvApplied === false);
  const proxyStatusLabel =
    needsRelaunch
      ? t('oasis.power.pendingRelaunch', 'Pending Relaunch')
      : snapshot.proxy.runtimeStatus === 'active'
        ? t('oasis.status.active', 'Active')
        : snapshot.proxy.runtimeStatus;
  const proxyPillTone =
    needsRelaunch ? 'warn' : snapshot.proxy.runtimeStatus === 'active' ? 'ok' : '';

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.power.proxy', 'Non-TUN Proxy')}</h3>
        <div class="oasis-row">
          {snapshot.proxy.daemonProxyActive && (
            <span class="oasis-pill ok">{t('oasis.power.proxyDaemonActive', 'Oasis proxied')}</span>
          )}
          <span class={`oasis-pill ${proxyPillTone}`}>{proxyStatusLabel}</span>
        </div>
      </div>

      <fieldset class="oasis-settings-group" disabled={proxyAction.busy} aria-busy={proxyAction.busy}>
        <div class="oasis-grid-2x2">
          <label class="oasis-settings-field">{t('oasis.studio.proxy')} URL
            <input
              class="oasis-input"
              placeholder="http://127.0.0.1:7890"
              value={proxyUrl}
              onInput={(e) => { setProbeState(null); setProxyDraft({ ...proxyDraft, url: e.currentTarget.value }); }}
            />
          </label>
          <label class="oasis-settings-field">{t('oasis.power.bypassPlaceholder')}
            <input
              class="oasis-input"
              value={bypassList}
              onInput={(e) => setProxyDraft({ ...proxyDraft, bypassList: e.currentTarget.value })}
            />
          </label>
        </div>

        {candidates.length > 0 && (
          <div class="oasis-row" role="group" aria-label={t('oasis.power.proxyCandidates', 'Detected proxies')}>
            {candidates.map((cand) => (
              <button
                key={cand.url}
                type="button"
                class="oasis-btn sm"
                data-active={String(proxyUrl.trim() === cand.url)}
                onClick={() => {
                  setProbeState(null);
                  setProxyDraft((cur) => ({ ...cur, url: cand.url }));
                }}
              >
                <span>{cand.label || cand.source}</span>
                <span class="oasis-mono">{cand.url}</span>
              </button>
            ))}
          </div>
        )}

        <div class="oasis-between">
          <div class="oasis-row">
            <button type="button" class="oasis-btn sm" onClick={() => void proxyAction.run(detectProxy)}>
              {t('oasis.power.autoDetect')}
            </button>
            <button type="button" class="oasis-btn sm" disabled={!proxyUrl.trim()} onClick={() => void proxyAction.run(probeProxy)}>
              {t('oasis.power.proxyProbe')}
            </button>
          </div>
          <label class="oasis-switch">
            <input
              type="checkbox"
              checked={!disableHttp2}
              onChange={(e) => setProxyDraft({ ...proxyDraft, disableHttp2: !e.currentTarget.checked })}
            />
            <span class="oasis-switch-track" aria-hidden="true" />
            <span>HTTP/2 · {t(disableHttp2 ? 'oasis.state.off' : 'oasis.power.auto')}</span>
          </label>
        </div>

        {probeState && (
          <div class="oasis-callout" role="status">
            <div class="oasis-between">
              <span class={`oasis-pill ${probeState.ok ? (probeState.http2Supported === false && !disableHttp2 ? 'warn' : 'ok') : 'err'}`}>
                {probeState.ok
                  ? `✓ ${probeState.latencyMs ?? 0}ms${probeState.status ? ` · HTTP ${probeState.status}` : ''}${probeState.http2Supported === false ? ' · HTTP/1.1 only' : ''}`
                  : `✗ ${probeState.code ?? 'FAILED'}`}
              </span>
              {((!probeState.ok && probeState.code === 'PROXY_TLS_ERROR') || probeState.http2Supported === false) && !disableHttp2 && (
                <button
                  type="button"
                  class="oasis-btn sm primary"
                  onClick={() => setProxyDraft({ ...proxyDraft, disableHttp2: true })}
                >
                  HTTP/2 → {t('oasis.state.off')}
                </button>
              )}
            </div>
            {!probeState.ok && probeState.error && <div class="oasis-muted">{probeState.error}</div>}
            {probeState.ok && probeState.warning && !disableHttp2 && <div class="oasis-muted">{probeState.warning}</div>}
          </div>
        )}

        <details class="oasis-stage-options">
          <summary>
            <span class="oasis-row">
              <span>{t('oasis.power.proxyAuth', 'Proxy Authentication')}</span>
              {(hasSavedPassword || username.trim()) && (
                <span class="oasis-pill ok">{t('oasis.power.proxyAuthSaved', 'Saved')}</span>
              )}
            </span>
          </summary>
          <div class="oasis-grid-2x2">
            <label class="oasis-settings-field">{t('oasis.power.username', 'Username')}
              <input
                class="oasis-input"
                autoComplete="off"
                value={username}
                onInput={(e) => setProxyDraft((cur) => ({ ...cur, username: e.currentTarget.value }))}
              />
            </label>
            <label class="oasis-settings-field">{t('oasis.power.password', 'Password')}
              <input
                type="password"
                class="oasis-input"
                autoComplete="new-password"
                placeholder={hasSavedPassword ? '••••••••' : ''}
                value={draftPassword}
                onInput={(e) => setProxyDraft((cur) => ({ ...cur, password: e.currentTarget.value, clearPassword: false }))}
              />
            </label>
          </div>
          {hasSavedPassword && (
            <div class="oasis-row" style={{ marginTop: '8px' }}>
              <button
                type="button"
                class="oasis-btn sm ghost"
                onClick={() => setProxyDraft((cur) => ({ ...cur, password: '', clearPassword: true }))}
              >
                {t('oasis.action.delete', 'Delete')} {t('oasis.power.password', 'Password')}
              </button>
            </div>
          )}
        </details>

        <div class="oasis-action-bar">
          <button type="button" class="oasis-btn primary" disabled={!proxyUrl.trim()} onClick={() => void proxyAction.run(async () => { await saveProxy(true); })}>
            {t('oasis.action.save')}
          </button>
          {Object.keys(proxyDraft).length > 0 ? (
            <button type="button" class="oasis-btn ghost" onClick={() => setProxyDraft({})}>
              {t('oasis.action.cancel')}
            </button>
          ) : (
            snapshot.proxy.enabled && (
              <button type="button" class="oasis-btn" onClick={() => void proxyAction.run(async () => { await saveProxy(false); })}>
                {t('oasis.power.disable')}
              </button>
            )
          )}
          {snapshot.proxy.enabled && (
            <button
              type="button"
              class={`oasis-btn ${needsRelaunch ? 'primary' : ''}`}
              onClick={() => void proxyAction.run(relaunchWithProxy)}
            >
              {t('oasis.power.proxyRelaunch', 'Relaunch with Proxy')}
            </button>
          )}
          {snapshot.proxy.relaunchCommand && (
            <button type="button" class="oasis-btn sm ghost oasis-action-bar-end" onClick={() => void copyLaunchCmd()}>
              {t('oasis.power.proxyCopyCmd', 'Copy Launch Command')}
            </button>
          )}
        </div>
      </fieldset>
    </section>
  );
}
