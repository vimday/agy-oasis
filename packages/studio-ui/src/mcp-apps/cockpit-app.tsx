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
import { barTone, COCKPIT_I18N } from './cockpit-i18n.js';

interface CockpitSession {
  conversationId: string;
  source: string;
  model: string;
  orbMode: string;
  lastToolName: string | null;
  stepCount: number;
  updatedAt: number;
}

interface CockpitWorker {
  workerId: string;
  backend: string;
  status: string;
  model?: string;
}

interface CockpitData {
  owner?: string;
  version?: string;
  scene?: string;
  muted?: boolean;
  locale?: string;
  activeSessions?: number;
  sessions?: CockpitSession[];
  packCount?: number;
  quota?: { quota5hRemainingPct: number | null; quota7dRemainingPct: number | null; summaryText: string | null };
  focus?: { enabled: boolean; todayMinutes: number; dailyGoalMinutes: number; streakDays: number; turnsToday: number; terrariumStage: number };
  usage7d?: {
    totalRequests: number; unpricedRequests: number; totalTokens: number; cacheHitPct: number;
    totalCostUsd: number; currency: string;
    topModels?: Array<{ model: string; requests: number; tokens: number; costUsd: number }>;
  } | null;
  externalWorkers?: { enabled: boolean; runningCount: number; items: CockpitWorker[] };
  summary?: string;
}

function OasisCockpitApp() {
  const clientRef = useRef<OasisAppClient | null>(null);
  const hydratedRef = useRef(false);
  const [data, setData] = useState<CockpitData>({});
  const [hostLocale, setHostLocale] = useState('');
  const [noteKey, setNoteKey] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState({ connected: false, serverTools: false, attach: false });

  const lang = detectAppLang(data.locale, hostLocale);
  const t = COCKPIT_I18N[lang];
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const refresh = async (client?: OasisAppClient | null) => {
    const c = client ?? clientRef.current;
    if (!c) return;
    setBusy(true);
    try {
      const res = await c.callTool<CockpitData>('oasis_app_snapshot');
      if (res.ok && res.data) {
        hydratedRef.current = true;
        setData(res.data);
        setNoteKey('');
        setErrorNote('');
      } else if (res.error) {
        setNoteKey('');
        setErrorNote(res.error);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const client = connectOasisMcpApp('Oasis Cockpit', {
      onToolResult: (sc, text, isError) => {
        if (isError) { setNoteKey(text ? '' : 'loadFailed'); setErrorNote(text || ''); return; }
        if (Object.keys(sc).length > 0) {
          hydratedRef.current = true;
          if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
          setData(sc as CockpitData);
          setNoteKey('');
          setErrorNote('');
        }
      },
      onHostContext: (ctx) => { if (ctx.locale) setHostLocale(ctx.locale); },
      onConnected: (hostCaps, ctx) => {
        if (ctx.locale) setHostLocale(ctx.locale);
        const canTools = Boolean(hostCaps.serverTools);
        setCaps({ connected: true, serverTools: canTools, attach: Boolean(hostCaps.updateModelContext) });
        if (canTools && !hydratedRef.current) {
          // Wait briefly for initial ontoolresult from oasis_open_cockpit to avoid double-fetching SQLite.
          fallbackTimer = setTimeout(() => {
            if (!hydratedRef.current) void refresh(client);
          }, 120);
        }
      },
      onStandalone: () => setNoteKey('standalone'),
    });
    clientRef.current = client;
    return () => { if (fallbackTimer) clearTimeout(fallbackTimer); };
  }, []);

  const switchScene = async (nextScene: 'zen' | 'studio' | 'stage', nextMuted?: boolean) => {
    if (!clientRef.current || !caps.connected || !caps.serverTools || busy) return;
    setBusy(true);
    try {
      const res = await clientRef.current.callTool<{ scene?: string; muted?: boolean; activeSessions?: number }>(
        'oasis_set_scene',
        { scene: nextScene, ...(typeof nextMuted === 'boolean' ? { muted: nextMuted } : {}) },
      );
      if (!res.ok) {
        setNoteKey('');
        setErrorNote(res.error || t.sceneFailed);
        return;
      }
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
      setBusy(false);
    }
  };

  const attachBriefing = async () => {
    if (!clientRef.current) return;
    const q = data.quota;
    const f = data.focus;
    const text = [
      `Oasis Cockpit Briefing (${data.scene ?? 'studio'})`,
      `- Active sessions: ${data.activeSessions ?? 0}`,
      `- Quota: 5h=${q?.quota5hRemainingPct ?? 'n/a'}%, 7d=${q?.quota7dRemainingPct ?? 'n/a'}%`,
      `- Focus today: ${f?.todayMinutes ?? 0}/${f?.dailyGoalMinutes ?? 60}m (streak ${f?.streakDays ?? 0}d, Stage ${f?.terrariumStage ?? 1})`,
      ...(data.usage7d ? [`- 7d usage: ${data.usage7d.totalRequests} reqs, ${fmtTokens(data.usage7d.totalTokens)} tokens, ${data.usage7d.cacheHitPct}% cache`] : []),
    ].join('\n');
    const ok = await clientRef.current.attachContextPill({
      label: `${t.title} · ${t[data.scene ?? 'studio'] ?? (data.scene ?? 'studio')}`,
      description: data.summary ?? t.title,
      text,
    });
    if (ok) { setErrorNote(''); setNoteKey('attached'); }
    else { setNoteKey(''); setErrorNote(t.attachFailed); }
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
  const focusPct = focus && focus.dailyGoalMinutes > 0
    ? Math.min(100, Math.round((focus.todayMinutes / focus.dailyGoalMinutes) * 100))
    : 0;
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
          {caps.attach && <button type="button" onClick={() => void attachBriefing()}>{t.attach}</button>}
          <button type="button" disabled={toolsDisabled} onClick={() => void refresh()}>{t.refresh}</button>
        </div>
      </div>

      <div class="card">
        <div class="row">
          <div class="seg" role="group" aria-label={t.title}>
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
              <div class="metric-val">{focus?.enabled === false ? t.off : `${focus?.todayMinutes ?? 0}/${focus?.dailyGoalMinutes ?? 60}${lang === 'en' ? 'm' : ' 分'}`}</div>
              {focus?.enabled !== false && <div class="bar-track"><div class="bar-fill" style={{ width: `${focusPct}%` }} /></div>}
            </div>
            <div class="metric">
              <div class="metric-label">{t.streak}</div>
              <div class="metric-val">{`${formatDays(focus?.streakDays ?? 0, lang)} · ${formatStage(focus?.terrariumStage ?? 1, lang)}`}</div>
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
              <div class="metric-val">{usage.totalRequests > 0 && usage.unpricedRequests >= usage.totalRequests ? '—' : `$${usage.totalCostUsd.toFixed(2)}`}</div>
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

      <div class={errorNote || noteKey === 'loadFailed' ? 'note error' : 'note'} role={errorNote || noteKey === 'loadFailed' ? 'alert' : undefined}>{footerText}</div>
    </div>
  );
}

const rootEl = document.getElementById('app');
if (rootEl) render(<OasisCockpitApp />, rootEl);
