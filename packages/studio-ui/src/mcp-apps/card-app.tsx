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
import { formatMinutes, formatStage, localizeOwner, OasisMark } from './mcp-app-ui.js';

const I18N: Record<McpAppLang, Record<string, string>> = {
  en: {
    title: 'Oasis System', updated: 'Oasis Scene Updated', recapTitle: 'Oasis Focus Recap',
    zen: 'Zen', studio: 'Studio', stage: 'Stage', refresh: 'Refresh', recap: '7d Recap',
    compact: 'Send /compact', attach: 'Attach Context', attached: 'Attached Oasis status to next message.',
    attachFailed: 'Unable to attach context in this view.', compactFailed: 'Unable to send /compact in this view.', toolFailed: 'Tool execution failed.',
    sessions: 'Sessions', focus: 'Focus Today', packs: 'Packs', quota: 'Quota', sceneGroup: 'Workspace scene',
    w5h: '5h', w7d: '7d',
    cache: 'Cache Hit', cost: 'Est. Cost', tokens: 'Tokens', terrarium: 'Terrarium', off: 'Off',
    connecting: 'Connecting to Oasis host…', synced: 'Oasis state synchronized.', updating: 'Updating Oasis view…',
    sentCompact: 'Sent /compact to conversation.', standalone: 'Standalone preview mode.',
  },
  'zh-CN': {
    title: 'Oasis 系统', updated: '场景已切换', recapTitle: 'Oasis 专注复盘',
    zen: '禅静', studio: '工作室', stage: '舞台', refresh: '刷新', recap: '7 日复盘',
    compact: '发送 /compact', attach: '附加到上下文', attached: '已将 Oasis 状态附加到下一条消息。',
    attachFailed: '当前视图无法附加到上下文。', compactFailed: '当前视图无法发送 /compact。', toolFailed: '工具调用失败。',
    sessions: '活跃会话', focus: '今日专注', packs: '扩展包', quota: '配额余量', sceneGroup: '工作区场景',
    w5h: '5 时', w7d: '7 日',
    cache: '缓存命中', cost: '预估费用', tokens: 'Token 用量', terrarium: '微景缸', off: '关闭',
    connecting: '正在连接 Oasis 服务…', synced: 'Oasis 状态已同步。', updating: '正在刷新 Oasis 视图…',
    sentCompact: '已向当前会话发送 /compact。', standalone: '独立预览模式。',
  },
  'zh-TW': {
    title: 'Oasis 系統', updated: '場景已切換', recapTitle: 'Oasis 專注回顧',
    zen: '禪靜', studio: '工作室', stage: '舞台', refresh: '重新整理', recap: '7 日回顧',
    compact: '傳送 /compact', attach: '附加至上下文', attached: '已將 Oasis 狀態附加至下一則訊息。',
    attachFailed: '目前檢視無法附加至上下文。', compactFailed: '目前檢視無法傳送 /compact。', toolFailed: '工具呼叫失敗。',
    sessions: '活躍工作階段', focus: '今日專注', packs: '擴充包', quota: '配額餘量', sceneGroup: '工作區場景',
    w5h: '5 時', w7d: '7 日',
    cache: '快取命中', cost: '預估費用', tokens: 'Token 用量', terrarium: '微景缸', off: '關閉',
    connecting: '正在連線至 Oasis 服務…', synced: 'Oasis 狀態已同步。', updating: '正在重新整理 Oasis 檢視…',
    sentCompact: '已向目前對話傳送 /compact。', standalone: '獨立預覽模式。',
  },
};

const TITLE_MAP: Record<string, string> = {
  'Oasis System': 'title',
  'Oasis Scene Updated': 'updated',
  'Oasis Focus Recap': 'recapTitle',
};

function OasisCardApp() {
  const clientRef = useRef<OasisAppClient | null>(null);
  const hydratedRef = useRef(false);
  const busyRef = useRef(false);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [hostLocale, setHostLocale] = useState('');
  const [noteKey, setNoteKey] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState({ connected: false, serverTools: false, message: false, updateContext: false });

  const lang = detectAppLang(data.locale, hostLocale);
  const t = I18N[lang];

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    const client = connectOasisMcpApp('Oasis Card', {
      onToolInput: () => { setErrorNote(''); setNoteKey('updating'); },
      onToolResult: (sc, text, isError) => {
        if (isError) {
          setNoteKey(text ? '' : 'toolFailed');
          setErrorNote(text || '');
          return;
        }
        if (Object.keys(sc).length > 0) {
          hydratedRef.current = true;
          setData(sc);
          setNoteKey('');
          setErrorNote('');
        } else if (!hydratedRef.current) {
          setNoteKey('toolFailed'); setErrorNote('');
        }
      },
      onToolCancelled: () => {
        setNoteKey((prev) => (prev === 'standalone' ? prev : hydratedRef.current ? (prev === 'updating' ? '' : prev) : 'toolFailed'));
      },
      onHostContext: (ctx) => { if (ctx.locale) setHostLocale(ctx.locale); },
      onConnected: (hostCaps, ctx) => {
        if (ctx.locale) setHostLocale(ctx.locale);
        setCaps({
          connected: true,
          serverTools: Boolean(hostCaps.serverTools),
          message: Boolean(hostCaps.message),
          updateContext: Boolean(hostCaps.updateModelContext),
        });
      },
      onStandalone: () => setNoteKey('standalone'),
    });
    clientRef.current = client;
  }, []);

  const runTool = async (name: string, args: Record<string, unknown> = {}) => {
    if (!clientRef.current || !caps.connected || !caps.serverTools || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const res = await clientRef.current.callTool(name, args);
      if (res.ok && res.data && Object.keys(res.data).length > 0) {
        hydratedRef.current = true;
        setData(res.data);
        setNoteKey('');
        setErrorNote('');
      } else {
        setNoteKey(res.error ? '' : 'toolFailed');
        setErrorNote(res.error || '');
      }
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const hasData = Object.keys(data).length > 0;
  const scene = typeof data.scene === 'string' ? data.scene : 'studio';
  const sceneLabel = t[scene] ?? scene;
  const ownerRaw = typeof data.owner === 'string' ? data.owner : '';
  const ownerLabel = ownerRaw ? localizeOwner(ownerRaw, lang) : '';
  const rawTitle = typeof data.title === 'string' ? data.title : 'Oasis System';
  const heading = (TITLE_MAP[rawTitle] ? t[TITLE_MAP[rawTitle]] : rawTitle) || t.title;
  const activeCount = isFiniteNum(data.activeSessions) ? data.activeSessions : 0;
  const focusVal = data.focusEnabled === false ? t.off : formatMinutes(isFiniteNum(data.focusMinutes) ? data.focusMinutes : 0, lang);
  const packsCount = isFiniteNum(data.packCount) ? data.packCount : 0;

  const localizedSummary = lang === 'en' && typeof data.summary === 'string' && data.summary
    ? data.summary
    : hasData
      ? `${sceneLabel}${ownerLabel ? ` (${ownerLabel})` : ''} · ${activeCount} ${t.sessions} · ${packsCount} ${t.packs}${data.focusEnabled === false ? '' : ` · ${t.focus} ${focusVal}`}`
      : t.connecting;
  const statusLine = errorNote || (noteKey && t[noteKey]) || localizedSummary;

  const metrics: Array<{ label: string; val: string }> = [
    { label: t.sessions, val: String(activeCount) },
    { label: t.focus, val: focusVal },
    { label: t.packs, val: String(packsCount) },
  ];
  if (isFiniteNum(data.quota5hRemainingPct) || isFiniteNum(data.quota7dRemainingPct)) {
    const parts: string[] = [];
    if (isFiniteNum(data.quota5hRemainingPct)) parts.push(`${t.w5h} ${data.quota5hRemainingPct}%`);
    if (isFiniteNum(data.quota7dRemainingPct)) parts.push(`${t.w7d} ${data.quota7dRemainingPct}%`);
    metrics.push({ label: t.quota, val: parts.join(' · ') });
  }
  if (isFiniteNum(data.cacheHitPct)) metrics.push({ label: t.cache, val: `${data.cacheHitPct}%` });
  if (isFiniteNum(data.totalCostUsd)) {
    const allUnpriced = isFiniteNum(data.totalRequests) && data.totalRequests > 0 &&
      isFiniteNum(data.unpricedRequests) && data.unpricedRequests >= data.totalRequests;
    const partUnpriced = isFiniteNum(data.unpricedRequests) && data.unpricedRequests > 0 && !allUnpriced;
    metrics.push({ label: t.cost, val: allUnpriced ? '—' : `${partUnpriced ? '≥ ' : ''}$${data.totalCostUsd.toFixed(2)}` });
  }
  if (isFiniteNum(data.totalTokens)) metrics.push({ label: t.tokens, val: fmtTokens(data.totalTokens) });
  if (isFiniteNum(data.terrariumStage)) metrics.push({ label: t.terrarium, val: formatStage(data.terrariumStage, lang) });

  const handleAttachContext = async () => {
    if (!clientRef.current || !hasData || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const lines = [
        `Oasis Status (${scene}, owner: ${ownerRaw || 'cli'})`,
        ...metrics.map((m) => `- ${m.label}: ${m.val}`),
      ].join('\n');
      const ok = await clientRef.current.attachContextPill({
        label: `Oasis · ${sceneLabel}`,
        description: localizedSummary,
        text: lines,
      });
      if (ok) { setErrorNote(''); setNoteKey('attached'); }
      else { setNoteKey(''); setErrorNote(t.attachFailed); }
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const handleCompact = async () => {
    if (!clientRef.current || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      const ok = await clientRef.current.sendChatMessage('/compact');
      if (ok) { setErrorNote(''); setNoteKey('sentCompact'); }
      else { setNoteKey(''); setErrorNote(t.compactFailed); }
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  return (
    <div class="shell">
      <div class="card">
        <div class="row">
          <div class="title">
            <OasisMark />
            <span>{heading}</span>
          </div>
          <div class="row-start">
            {ownerLabel && <span class="pill">{ownerLabel}</span>}
            <span class="pill pill-accent">{sceneLabel}</span>
          </div>
        </div>
        <div class="grid">
          {metrics.map((m) => (
            <div class="metric" key={m.label}>
              <div class="metric-label">{m.label}</div>
              <div class="metric-val">{m.val}</div>
            </div>
          ))}
        </div>
        <div class="row">
          <div class="seg" role="group" aria-label={t.sceneGroup}>
            {(['zen', 'studio', 'stage'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                aria-pressed={scene === sc}
                class={scene === sc ? 'active' : ''}
                disabled={!caps.serverTools || busy}
                onClick={() => void runTool('oasis_set_scene', { scene: sc })}
              >
                {t[sc]}
              </button>
            ))}
          </div>
          <div class="actions">
            <button type="button" disabled={!caps.serverTools || busy} onClick={() => void runTool('oasis_status')}>
              {t.refresh}
            </button>
            <button type="button" disabled={!caps.serverTools || busy} onClick={() => void runTool('oasis_focus_recap', { days: 7 })}>
              {t.recap}
            </button>
            {caps.updateContext && hasData && (
              <button type="button" disabled={busy} onClick={() => void handleAttachContext()}>{t.attach}</button>
            )}
            {caps.message && (
              <button type="button" disabled={busy} onClick={() => void handleCompact()}>{t.compact}</button>
            )}
          </div>
        </div>
        <div
          class={errorNote || noteKey === 'toolFailed' ? 'note error' : 'note'}
          role={errorNote || noteKey === 'toolFailed' ? 'alert' : 'status'}
          aria-live={errorNote || noteKey === 'toolFailed' ? 'assertive' : 'polite'}
        >
          {statusLine}
        </div>
      </div>
    </div>
  );
}

const rootEl = document.getElementById('app');
if (rootEl) render(<OasisCardApp />, rootEl);
