import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  connectOasisMcpApp,
  detectAppLang,
  fmtTokens,
  isFiniteNum,
  type OasisAppClient,
} from './sdk-bridge.js';
import {
  dotTone, formatDays, formatMinutes, formatStage, formatStep,
  localizeOwner, localizeSource, localizeStatus, OasisMark, SpeakerIcon,
} from './mcp-app-ui.js';
import { barTone, COCKPIT_I18N, type CockpitData } from './cockpit-i18n.js';

function OasisCockpitApp() {
  const clientRef = useRef<OasisAppClient | null>(null);
  const hydratedRef = useRef(false);
  const busyRef = useRef(false);
  const actionSeqRef = useRef(0);
  const fallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [data, setData] = useState<CockpitData>({});
  const [hostLocale, setHostLocale] = useState('');
  const [noteKey, setNoteKey] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState({ connected: false, serverTools: false, attach: false });

  const lang = detectAppLang(data.locale, hostLocale);
  const t = COCKPIT_I18N[lang];
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const cancelFallback = () => {
    if (fallbackRef.current) { clearTimeout(fallbackRef.current); fallbackRef.current = null; }
  };

  const refresh = async (client?: OasisAppClient | null) => {
    const c = client ?? clientRef.current;
    if (!c || busyRef.current) return;
    cancelFallback();
    busyRef.current = true; setBusy(true);
    const seq = ++actionSeqRef.current;
    try {
      const res = await c.callTool<CockpitData>('oasis_app_snapshot');
      if (seq !== actionSeqRef.current) return;
      if (res.ok && res.data && Object.keys(res.data).length > 0) {
        hydratedRef.current = true;
        setData(res.data);
        setNoteKey('');
        setErrorNote('');
      } else {
        setNoteKey(res.error ? '' : 'loadFailed');
        setErrorNote(res.error || '');
      }
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  useEffect(() => {
    let initialSettled = false;
    const settleInitial = () => { initialSettled = true; cancelFallback(); };
    const client = connectOasisMcpApp('Oasis Cockpit', {
      autoResize: false,
      onToolResult: (sc, text, isError) => {
        settleInitial();
        if (isError) { setNoteKey(text ? '' : 'loadFailed'); setErrorNote(text || ''); return; }
        if (Object.keys(sc).length > 0) {
          actionSeqRef.current += 1;
          hydratedRef.current = true;
          setData(sc as CockpitData);
          setNoteKey('');
          setErrorNote('');
        } else if (!hydratedRef.current) {
          setNoteKey('loadFailed'); setErrorNote('');
        }
      },
      onToolCancelled: () => {
        settleInitial();
        if (!hydratedRef.current) setNoteKey((prev) => (prev === 'standalone' ? prev : 'loadFailed'));
      },
      onHostContext: (ctx) => { if (ctx.locale) setHostLocale(ctx.locale); },
      onConnected: (hostCaps, ctx) => {
        if (ctx.locale) setHostLocale(ctx.locale);
        const canTools = Boolean(hostCaps.serverTools);
        setCaps({ connected: true, serverTools: canTools, attach: Boolean(hostCaps.updateModelContext) });
        if (canTools && !hydratedRef.current && !initialSettled && !busyRef.current) {
          fallbackRef.current = setTimeout(() => {
            fallbackRef.current = null;
            if (!hydratedRef.current && !initialSettled && !busyRef.current) void refresh(client);
          }, 120);
        }
      },
      onStandalone: () => { settleInitial(); setNoteKey('standalone'); },
    });
    clientRef.current = client;
    return () => cancelFallback();
  }, []);

  const switchScene = async (nextScene: 'zen' | 'studio' | 'stage', nextMuted?: boolean) => {
    if (!clientRef.current || !caps.connected || !caps.serverTools || busyRef.current) return;
    cancelFallback();
    busyRef.current = true; setBusy(true);
    const seq = ++actionSeqRef.current;
    try {
      const res = await clientRef.current.callTool<{ scene?: string; muted?: boolean; activeSessions?: number }>(
        'oasis_set_scene',
        { scene: nextScene, ...(typeof nextMuted === 'boolean' ? { muted: nextMuted } : {}) },
      );
      if (seq !== actionSeqRef.current) return;
      if (!res.ok) {
        setNoteKey('');
        setErrorNote(res.error || t.sceneFailed);
        return;
      }
      hydratedRef.current = true;
      setData((prev) => ({
        ...prev,
        scene: res.data?.scene ?? nextScene,
        muted: typeof res.data?.muted === 'boolean' ? res.data.muted : (nextMuted ?? prev.muted),
        summary: undefined,
        ...(isFiniteNum(res.data?.activeSessions) ? { activeSessions: res.data!.activeSessions } : {}),
      }));
      setNoteKey('');
      setErrorNote('');
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const attachBriefing = async () => {
    if (!clientRef.current || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const q = data.quota, f = data.focus;
      const fmtQ = (v: number | null | undefined) => (isFiniteNum(v) ? `${v}%` : 'n/a');
      const text = [
        `Oasis Cockpit Briefing (${data.scene ?? 'studio'})`,
        `- Active sessions: ${data.activeSessions ?? 0}`,
        `- Quota: 5h=${fmtQ(q?.quota5hRemainingPct)}, 7d=${fmtQ(q?.quota7dRemainingPct)}`,
        `- Focus today: ${f?.enabled === false ? 'off' : `${Math.round(Math.max(0, f?.todayMinutes ?? 0))}/${f?.dailyGoalMinutes ?? 120}m (streak ${f?.streakDays ?? 0}d, Stage ${f?.terrariumStage ?? 1})`}`,
        ...(data.usage7d ? [`- 7d usage: ${data.usage7d.totalRequests} reqs, ${fmtTokens(data.usage7d.totalTokens)} tokens, ${data.usage7d.cacheHitPct}% cache`] : []),
      ].join('\n');
      const ok = await clientRef.current.attachContextPill({
        label: `${t.title} · ${t[data.scene ?? 'studio'] ?? (data.scene ?? 'studio')}`,
        description: localizedSummary,
        text,
      });
      if (ok) { setErrorNote(''); setNoteKey('attached'); }
      else { setNoteKey(''); setErrorNote(t.attachFailed); }
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const loaded = Boolean(data.version || data.scene || data.quota || data.focus);
  const scene = data.scene ?? 'studio';
  const sceneLabel = t[scene] ?? scene;
  const muted = Boolean(data.muted);
  const q5 = data.quota?.quota5hRemainingPct ?? null;
  const q7 = data.quota?.quota7dRemainingPct ?? null;
  const clampPct = (v: number | null) => (isFiniteNum(v) ? Math.max(0, Math.min(100, v)) : 0);
  const toolsDisabled = !caps.connected || !caps.serverTools || busy;
  const focus = data.focus;
  const focusGoal = focus && isFiniteNum(focus.dailyGoalMinutes) && focus.dailyGoalMinutes > 0 ? focus.dailyGoalMinutes : 120;
  const focusMins = focus && isFiniteNum(focus.todayMinutes) && focus.todayMinutes > 0 ? focus.todayMinutes : 0;
  const focusPct = focus?.enabled !== false ? Math.min(100, Math.round((focusMins / focusGoal) * 100)) : 0;
  const sessions = data.sessions ?? [];
  const workers = data.externalWorkers?.items ?? [];
  const usage = data.usage7d;
  const topModels = usage?.topModels?.slice(0, 3) ?? [];
  const maxModelTokens = Math.max(1, ...topModels.map((m) => m.tokens));
  const ownerLabel = data.owner ? localizeOwner(data.owner, lang) : '';
  const localizedSummary = lang === 'en' && data.summary
    ? data.summary
    : loaded
      ? `${t.title} (${sceneLabel}${ownerLabel ? ` · ${ownerLabel}` : ''}) · ${data.activeSessions ?? sessions.length} ${t.sessions}${focus?.enabled ? ` · ${formatMinutes(focus.todayMinutes, lang)} / ${formatMinutes(focus.dailyGoalMinutes, lang)}` : ''}`
      : t.loading;
  const footerText = errorNote || (noteKey && t[noteKey]) || localizedSummary;

  return (
    <div class="pane-shell">
      <div class="row">
        <div class="title">
          <OasisMark />
          <span>{t.title}</span>
          {ownerLabel && <span class="pill">{ownerLabel}</span>}
          {data.version && <span class="pill mono">v{data.version}</span>}
        </div>
        <div class="actions">
          {caps.attach && loaded && <button type="button" disabled={busy} onClick={() => void attachBriefing()}>{t.attach}</button>}
          <button type="button" disabled={toolsDisabled} onClick={() => void refresh()}>{t.refresh}</button>
        </div>
      </div>

      <div class="card">
        <div class="row">
          <div class="seg" role="group" aria-label={t.sceneGroup}>
            {(['zen', 'studio', 'stage'] as const).map((sc) => (
              <button key={sc} type="button" aria-pressed={scene === sc} class={scene === sc ? 'active' : ''} disabled={toolsDisabled} onClick={() => void switchScene(sc)}>
                {t[sc]}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={muted}
            class={muted ? 'chip active' : 'chip'}
            disabled={toolsDisabled}
            onClick={() => void switchScene((scene === 'zen' || scene === 'stage' ? scene : 'studio'), !muted)}
          >
            <SpeakerIcon muted={muted} />
            <span>{muted ? t.muted : t.soundOn}</span>
          </button>
        </div>
      </div>

      <div class="card">
        <div class="sec-title">{t.quotaFocus}</div>
        {!loaded && !noteKey && !errorNote ? (
          <div class="grid">{[0, 1, 2, 3].map((k) => <div class="metric" key={k}><div class="skel" /></div>)}</div>
        ) : (
          <div class="grid">
            <div class="metric">
              <div class="metric-label">{t.q5h}</div>
              <div class="metric-val">{isFiniteNum(q5) ? `${q5}%` : '—'}</div>
              {isFiniteNum(q5) && <div class="bar-track"><div class={`bar-fill ${barTone(q5)}`} style={{ width: `${clampPct(q5)}%` }} /></div>}
            </div>
            <div class="metric">
              <div class="metric-label">{t.q7d}</div>
              <div class="metric-val">{isFiniteNum(q7) ? `${q7}%` : '—'}</div>
              {isFiniteNum(q7) && <div class="bar-track"><div class={`bar-fill ${barTone(q7)}`} style={{ width: `${clampPct(q7)}%` }} /></div>}
            </div>
            <div class="metric">
              <div class="metric-label">{t.focus}</div>
              <div class="metric-val">{focus?.enabled === false ? t.off : `${Math.round(focusMins)}/${formatMinutes(focusGoal, lang)}`}</div>
              {focus?.enabled !== false && <div class="bar-track"><div class="bar-fill" style={{ width: `${focusPct}%` }} /></div>}
            </div>
            <div class="metric">
              <div class="metric-label">{t.streak}</div>
              <div class="metric-val">{focus?.enabled === false ? '—' : `${formatDays(focus?.streakDays ?? 0, lang)} · ${formatStage(focus?.terrariumStage ?? 1, lang)}`}</div>
            </div>
          </div>
        )}
      </div>

      {usage && (
        <div class="card">
          <div class="sec-title">{t.usage}</div>
          <div class="grid">
            <div class="metric"><div class="metric-label">{t.reqs}</div><div class="metric-val">{usage.totalRequests}</div></div>
            <div class="metric"><div class="metric-label">{t.tokens}</div><div class="metric-val">{fmtTokens(usage.totalTokens)}</div></div>
            <div class="metric"><div class="metric-label">{t.cache}</div><div class="metric-val">{usage.cacheHitPct}%</div></div>
            <div class="metric">
              <div class="metric-label">{t.cost}</div>
              <div class="metric-val">{usage.totalRequests > 0 && usage.unpricedRequests >= usage.totalRequests ? '—' : `${usage.unpricedRequests > 0 ? '≥ ' : ''}$${usage.totalCostUsd.toFixed(2)}`}</div>
            </div>
          </div>
          {topModels.length > 0 && (
            <div class="model-list">
              <div class="sec-title">{t.topModels}</div>
              {topModels.map((m) => (
                <div class="model-row" key={m.model}>
                  <div class="model-meta">
                    <span class="mono trunc">{m.model}</span>
                    <span class="note" style={{ flexShrink: 0 }}>{`${m.requests} ${t.reqUnit} · ${fmtTokens(m.tokens)}${m.costUsd > 0 ? ` · $${m.costUsd.toFixed(2)}` : ''}`}</span>
                  </div>
                  <div class="bar-track" style={{ marginTop: 0 }}>
                    <div class="bar-fill" style={{ width: `${Math.max(4, Math.round((m.tokens / maxModelTokens) * 100))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div class="card">
        <div class="row">
          <span class="sec-title">{t.sessions}</span>
          <span class="pill">{data.activeSessions ?? sessions.length}</span>
        </div>
        {sessions.length === 0 ? (
          <div class="note">{t.noSessions}</div>
        ) : (
          <div class="list">
            {sessions.map((s) => (
              <div class="list-item" key={s.conversationId}>
                <div class="row-start" style={{ flex: '1 1 160px' }}>
                  <span class={`dot ${dotTone(s.orbMode)}`} />
                  <div class="trunc">
                    <div class="mono trunc">{s.model}</div>
                    <div class="note trunc">{s.lastToolName ? `${s.lastToolName} · ${formatStep(s.stepCount, lang)}` : formatStep(s.stepCount, lang)}</div>
                  </div>
                </div>
                <div class="row-start">
                  <span class="pill">{localizeSource(s.source, lang)}</span>
                  <span class="pill">{localizeStatus(s.orbMode, lang)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div class="card">
        <div class="row">
          <span class="sec-title">{t.workers}</span>
          <span class="pill">{data.externalWorkers?.runningCount ?? 0}</span>
        </div>
        {workers.length === 0 ? (
          <div class="note">{t.noWorkers}</div>
        ) : (
          <div class="list">
            {workers.slice(0, 6).map((w) => (
              <div class="list-item" key={w.workerId}>
                <div class="row-start" style={{ flex: '1 1 150px' }}>
                  <span class={`dot ${dotTone(w.status)}`} />
                  <span class="mono trunc">{w.backend}{w.model ? ` · ${w.model}` : ''}</span>
                </div>
                <span class="pill">{localizeStatus(w.status, lang)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div
        class={errorNote || noteKey === 'loadFailed' ? 'note error' : 'note'}
        role={errorNote || noteKey === 'loadFailed' ? 'alert' : 'status'}
        aria-live={errorNote || noteKey === 'loadFailed' ? 'assertive' : 'polite'}
      >
        {footerText}
      </div>
    </div>
  );
}

const rootEl = document.getElementById('app');
if (rootEl) render(<OasisCockpitApp />, rootEl);
