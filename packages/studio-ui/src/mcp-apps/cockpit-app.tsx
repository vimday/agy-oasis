import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  connectOasisMcpApp,
  detectAppLang,
  fmtTokens,
  isFiniteNum,
  type McpAppLang,
  type OasisAppClient,
} from './sdk-bridge.js';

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

const I18N: Record<McpAppLang, Record<string, string>> = {
  en: {
    title: 'Oasis Cockpit', refresh: 'Refresh', attach: 'Attach Briefing', attached: 'Cockpit briefing attached.',
    zen: 'Zen', studio: 'Studio', stage: 'Stage', muted: 'Muted', soundOn: 'Sound On',
    quotaFocus: 'Quota & Focus', q5h: '5h Window', q7d: '7d Window', focus: 'Focus Today', streak: 'Streak',
    sessions: 'Live Sessions', noSessions: 'No active App or CLI sessions right now.',
    usage: 'Last 7 Days', reqs: 'Requests', tokens: 'Tokens', cache: 'Cache Hit', cost: 'Est. Cost',
    workers: 'External Workers', noWorkers: 'No recent external worker sessions.',
    loading: 'Loading live Cockpit telemetry…', standalone: 'Standalone preview mode.', off: 'Off',
  },
  'zh-CN': {
    title: 'Oasis 驾驶舱', refresh: '刷新', attach: '附加简报', attached: '已将驾驶舱简报附加到下一条消息。',
    zen: '禅静', studio: '工作室', stage: '舞台', muted: '已静音', soundOn: '声音已开',
    quotaFocus: '配额与专注', q5h: '5 小时配额', q7d: '7 日配额', focus: '今日专注', streak: '连续天数',
    sessions: '实时会话', noSessions: '当前暂无活跃的 App 或 CLI 会话。',
    usage: '近 7 日用量', reqs: '请求数', tokens: 'Token 总量', cache: '缓存命中', cost: '预估费用',
    workers: '外部代理 Worker', noWorkers: '暂无近期外部 Worker 记录。',
    loading: '正在同步实时遥测…', standalone: '独立预览模式。', off: '已关闭',
  },
  'zh-TW': {
    title: 'Oasis 駕駛艙', refresh: '重新整理', attach: '附加簡報', attached: '已將駕駛艙簡報附加至下一則訊息。',
    zen: '禪靜', studio: '工作室', stage: '舞台', muted: '已靜音', soundOn: '聲音已開',
    quotaFocus: '配額與專注', q5h: '5 小時配額', q7d: '7 日配額', focus: '今日專注', streak: '連續天數',
    sessions: '即時工作階段', noSessions: '目前尚無活躍的 App 或 CLI 工作階段。',
    usage: '近 7 日用量', reqs: '請求數', tokens: 'Token 總量', cache: '快取命中', cost: '預估費用',
    workers: '外部代理 Worker', noWorkers: '尚無近期外部 Worker 紀錄。',
    loading: '正在同步即時遙測…', standalone: '獨立預覽模式。', off: '已關閉',
  },
};

function barTone(pct: number | null): string {
  if (pct == null) return '';
  if (pct < 15) return 'danger';
  if (pct < 40) return 'warn';
  return '';
}

function dotTone(mode: string): string {
  if (mode === 'error' || mode === 'failed') return 'err';
  if (mode === 'breathing' || mode === 'waiting') return 'warn';
  if (mode === 'idle' || mode === 'done') return 'idle';
  return '';
}

function OasisCockpitApp() {
  const clientRef = useRef<OasisAppClient | null>(null);
  const [data, setData] = useState<CockpitData>({});
  const [hostLocale, setHostLocale] = useState('');
  const [noteKey, setNoteKey] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState({ connected: false, serverTools: false, attach: false });

  const lang = detectAppLang(data.locale, hostLocale);
  const t = I18N[lang];

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const refresh = async (client?: OasisAppClient | null) => {
    const c = client ?? clientRef.current;
    if (!c) return;
    setBusy(true);
    try {
      const res = await c.callTool<CockpitData>('oasis_app_snapshot');
      if (res.ok && res.data) { setData(res.data); setNoteKey(''); setErrorNote(''); }
      else if (res.error) { setNoteKey(''); setErrorNote(res.error); }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const client = connectOasisMcpApp('Oasis Cockpit', {
      onToolResult: (sc) => { setData(sc as CockpitData); setNoteKey(''); setErrorNote(''); },
      onHostContext: (ctx) => { if (ctx.locale) setHostLocale(ctx.locale); },
      onConnected: (hostCaps, ctx) => {
        if (ctx.locale) setHostLocale(ctx.locale);
        const canTools = Boolean(hostCaps.serverTools);
        setCaps({ connected: true, serverTools: canTools, attach: Boolean(hostCaps.updateModelContext) });
        if (canTools) void refresh(client);
      },
      onStandalone: () => setNoteKey('standalone'),
    });
    clientRef.current = client;
  }, []);

  const switchScene = async (scene: 'zen' | 'studio' | 'stage', muted?: boolean) => {
    if (!clientRef.current || !caps.connected || !caps.serverTools || busy) return;
    setBusy(true);
    try {
      const res = await clientRef.current.callTool('oasis_set_scene', { scene, ...(typeof muted === 'boolean' ? { muted } : {}) });
      if (!res.ok) {
        setNoteKey('');
        setErrorNote(res.error || 'Failed to update Oasis scene.');
        return;
      }
      await refresh(clientRef.current);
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
      label: `Oasis Cockpit · ${data.scene ?? 'studio'}`,
      description: data.summary ?? t.title,
      text,
    });
    if (ok) { setErrorNote(''); setNoteKey('attached'); }
  };

  const scene = data.scene ?? 'studio';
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

  return (
    <div class="pane-shell">
      <div class="row">
        <div class="title">
          <span class="dot" />
          <span>{t.title}</span>
          {data.owner && <span class="pill">{data.owner}</span>}
          {data.version && <span class="pill mono">v{data.version}</span>}
        </div>
        <div class="actions">
          {caps.attach && <button type="button" onClick={() => void attachBriefing()}>{t.attach}</button>}
          <button type="button" disabled={toolsDisabled} onClick={() => void refresh()}>{t.refresh}</button>
        </div>
      </div>

      <div class="card">
        <div class="row">
          <div class="actions">
            {(['zen', 'studio', 'stage'] as const).map((sc) => (
              <button key={sc} type="button" class={scene === sc ? 'active' : ''} disabled={toolsDisabled} onClick={() => void switchScene(sc)}>
                {t[sc]}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={toolsDisabled}
            onClick={() => void switchScene((scene === 'zen' || scene === 'stage' ? scene : 'studio'), !muted)}
          >
            {muted ? t.muted : t.soundOn}
          </button>
        </div>
      </div>

      <div class="card">
        <div class="sec-title">{t.quotaFocus}</div>
        <div class="grid">
          <div class="metric">
            <div class="metric-label">{t.q5h}</div>
            <div class="metric-val">{isFiniteNum(q5) ? `${q5}%` : '—'}</div>
            <div class="bar-track"><div class={`bar-fill ${barTone(q5)}`} style={{ width: `${clampPct(q5)}%` }} /></div>
          </div>
          <div class="metric">
            <div class="metric-label">{t.q7d}</div>
            <div class="metric-val">{isFiniteNum(q7) ? `${q7}%` : '—'}</div>
            <div class="bar-track"><div class={`bar-fill ${barTone(q7)}`} style={{ width: `${clampPct(q7)}%` }} /></div>
          </div>
          <div class="metric">
            <div class="metric-label">{t.focus}</div>
            <div class="metric-val">{focus?.enabled === false ? t.off : `${focus?.todayMinutes ?? 0}/${focus?.dailyGoalMinutes ?? 60}m`}</div>
            <div class="bar-track"><div class="bar-fill" style={{ width: `${focus?.enabled === false ? 0 : focusPct}%` }} /></div>
          </div>
          <div class="metric">
            <div class="metric-label">{t.streak}</div>
            <div class="metric-val">{`${focus?.streakDays ?? 0}d · S${focus?.terrariumStage ?? 1}`}</div>
          </div>
        </div>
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
                <div class="row-start">
                  <span class={`dot ${dotTone(s.orbMode)}`} />
                  <div>
                    <div class="mono">{s.model}</div>
                    <div class="note">{s.lastToolName ? `${s.lastToolName} · step ${s.stepCount}` : `step ${s.stepCount}`}</div>
                  </div>
                </div>
                <div class="row-start">
                  <span class="pill">{s.source}</span>
                  <span class="pill">{s.orbMode}</span>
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
                <div class="row-start">
                  <span class={`dot ${dotTone(w.status)}`} />
                  <span class="mono">{w.backend}{w.model ? ` · ${w.model}` : ''}</span>
                </div>
                <span class="pill">{w.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div class="note">{errorNote || (noteKey && t[noteKey]) || data.summary || t.loading}</div>
    </div>
  );
}

const rootEl = document.getElementById('app');
if (rootEl) render(<OasisCockpitApp />, rootEl);
