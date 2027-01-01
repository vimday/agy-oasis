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

const I18N: Record<McpAppLang, Record<string, string>> = {
  en: {
    title: 'Oasis System', updated: 'Oasis Scene Updated', recapTitle: 'Oasis Focus Recap',
    zen: 'Zen', studio: 'Studio', stage: 'Stage', refresh: 'Refresh', recap: '7d Recap',
    compact: 'Send /compact', attach: 'Attach Context', attached: 'Attached Oasis status to next message.',
    scene: 'Scene', sessions: 'Sessions', focus: 'Focus Today', packs: 'Packs', quota: 'Quota',
    cache: 'Cache Hit', cost: 'Est. Cost', tokens: 'Tokens', terrarium: 'Terrarium', off: 'Off',
    connecting: 'Connecting to Oasis host…', synced: 'Oasis state synchronized.', updating: 'Updating Oasis view…',
    sentCompact: 'Sent /compact to conversation.', standalone: 'Standalone preview mode.', stagePrefix: 'Stage ',
  },
  'zh-CN': {
    title: 'Oasis 系统', updated: '场景已切换', recapTitle: 'Oasis 专注复盘',
    zen: '禅静', studio: '工作室', stage: '舞台', refresh: '刷新', recap: '7 日复盘',
    compact: '发送 /compact', attach: '附加到上下文', attached: '已将 Oasis 状态附加到下一条消息。',
    scene: '场景', sessions: '会话', focus: '今日专注', packs: '扩展包', quota: '额度',
    cache: '缓存命中', cost: '预估费用', tokens: 'Token 用量', terrarium: '微景缸', off: '关闭',
    connecting: '正在连接 Oasis 服务…', synced: 'Oasis 状态已同步。', updating: '正在刷新 Oasis 视图…',
    sentCompact: '已向当前会话发送 /compact。', standalone: '独立预览模式。', stagePrefix: '第 ',
  },
  'zh-TW': {
    title: 'Oasis 系統', updated: '場景已切換', recapTitle: 'Oasis 專注回顧',
    zen: '禪靜', studio: '工作室', stage: '舞台', refresh: '重新整理', recap: '7 日回顧',
    compact: '傳送 /compact', attach: '附加至上下文', attached: '已將 Oasis 狀態附加至下一則訊息。',
    scene: '場景', sessions: '工作階段', focus: '今日專注', packs: '擴充包', quota: '額度',
    cache: '快取命中', cost: '預估費用', tokens: 'Token 用量', terrarium: '微景缸', off: '關閉',
    connecting: '正在連線至 Oasis 服務…', synced: 'Oasis 狀態已同步。', updating: '正在重新整理 Oasis 檢視…',
    sentCompact: '已向目前對話傳送 /compact。', standalone: '獨立預覽模式。', stagePrefix: '第 ',
  },
};

const TITLE_MAP: Record<string, string> = {
  'Oasis System': 'title',
  'Oasis Scene Updated': 'updated',
  'Oasis Focus Recap': 'recapTitle',
};

function OasisCardApp() {
  const clientRef = useRef<OasisAppClient | null>(null);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [hostLocale, setHostLocale] = useState('');
  const [noteKey, setNoteKey] = useState<string>('');
  const [errorNote, setErrorNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState<{ connected: boolean; serverTools: boolean; message: boolean; updateContext: boolean }>({
    connected: false,
    serverTools: false,
    message: false,
    updateContext: false,
  });

  const lang = detectAppLang(data.locale, hostLocale);
  const t = I18N[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const client = connectOasisMcpApp('Oasis Card', {
      onToolInput: () => { setErrorNote(''); setNoteKey('updating'); },
      onToolResult: (sc) => {
        setData(sc);
        setNoteKey('');
        setErrorNote('');
      },
      onHostContext: (ctx) => {
        if (ctx.locale) setHostLocale(ctx.locale);
      },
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
    if (!clientRef.current || !caps.connected || !caps.serverTools || busy) return;
    setBusy(true);
    try {
      const res = await clientRef.current.callTool(name, args);
      if (res.ok && res.data) {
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

  const scene = typeof data.scene === 'string' ? data.scene : 'studio';
  const sceneLabel = t[scene] ?? scene;
  const rawTitle = typeof data.title === 'string' ? data.title : 'Oasis System';
  const heading = (TITLE_MAP[rawTitle] ? t[TITLE_MAP[rawTitle]] : rawTitle) || t.title;
  const summary = errorNote || (noteKey && t[noteKey]) || (typeof data.summary === 'string' && data.summary) || (Object.keys(data).length ? t.synced : t.connecting);

  const metrics: Array<{ label: string; val: string }> = [
    { label: t.scene, val: sceneLabel },
    { label: t.sessions, val: String(isFiniteNum(data.activeSessions) ? data.activeSessions : 0) },
    { label: t.focus, val: data.focusEnabled === false ? t.off : `${isFiniteNum(data.focusMinutes) ? data.focusMinutes : 0}m` },
    { label: t.packs, val: String(isFiniteNum(data.packCount) ? data.packCount : 0) },
  ];

  if (isFiniteNum(data.quota5hRemainingPct) || isFiniteNum(data.quota7dRemainingPct)) {
    const parts: string[] = [];
    if (isFiniteNum(data.quota5hRemainingPct)) parts.push(`5h ${data.quota5hRemainingPct}%`);
    if (isFiniteNum(data.quota7dRemainingPct)) parts.push(`7d ${data.quota7dRemainingPct}%`);
    metrics.push({ label: t.quota, val: parts.join(' · ') });
  }
  if (isFiniteNum(data.cacheHitPct)) metrics.push({ label: t.cache, val: `${data.cacheHitPct}%` });
  if (isFiniteNum(data.totalCostUsd)) {
    const allUnpriced = isFiniteNum(data.totalRequests) && data.totalRequests > 0 &&
      isFiniteNum(data.unpricedRequests) && data.unpricedRequests >= data.totalRequests;
    metrics.push({ label: t.cost, val: allUnpriced ? '—' : `$${data.totalCostUsd.toFixed(2)}` });
  }
  if (isFiniteNum(data.totalTokens)) metrics.push({ label: t.tokens, val: fmtTokens(data.totalTokens) });
  if (isFiniteNum(data.terrariumStage)) {
    const val = lang === 'en' ? `${t.stagePrefix}${data.terrariumStage}` : `${t.stagePrefix}${data.terrariumStage}${lang === 'zh-TW' ? ' 階' : ' 阶'}`;
    metrics.push({ label: t.terrarium, val });
  }

  const handleAttachContext = async () => {
    if (!clientRef.current) return;
    const lines = [
      `Oasis Status (${scene}, owner: ${String(data.owner ?? 'cli')})`,
      ...metrics.map((m) => `- ${m.label}: ${m.val}`),
    ].join('\n');
    const ok = await clientRef.current.attachContextPill({
      label: `Oasis · ${sceneLabel}`,
      description: summary,
      text: lines,
    });
    if (ok) { setErrorNote(''); setNoteKey('attached'); }
  };

  const handleCompact = async () => {
    if (!clientRef.current) return;
    const ok = await clientRef.current.sendChatMessage('/compact');
    if (ok) { setErrorNote(''); setNoteKey('sentCompact'); }
  };

  return (
    <div class="shell">
      <div class="card">
        <div class="row">
          <div class="title">
            <span class="dot" />
            <span>{heading}</span>
          </div>
          <div class="row-start">
            {typeof data.owner === 'string' && <span class="pill">{data.owner}</span>}
            <span class="pill">{sceneLabel}</span>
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
        <div class="actions">
          {(['zen', 'studio', 'stage'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              class={scene === sc ? 'active' : ''}
              disabled={!caps.serverTools || busy}
              onClick={() => void runTool('oasis_set_scene', { scene: sc })}
            >
              {t[sc]}
            </button>
          ))}
          <button type="button" disabled={!caps.serverTools || busy} onClick={() => void runTool('oasis_status')}>
            {t.refresh}
          </button>
          <button type="button" disabled={!caps.serverTools || busy} onClick={() => void runTool('oasis_focus_recap', { days: 7 })}>
            {t.recap}
          </button>
          {caps.updateContext && (
            <button type="button" onClick={() => void handleAttachContext()}>{t.attach}</button>
          )}
          {caps.message && (
            <button type="button" onClick={() => void handleCompact()}>{t.compact}</button>
          )}
        </div>
        <div class="note">{summary}</div>
      </div>
    </div>
  );
}

const rootEl = document.getElementById('app');
if (rootEl) render(<OasisCardApp />, rootEl);
