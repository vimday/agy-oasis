import { localDayUsage } from '../../packages/studio-ui/src/components/recap.js';
import { stageSnapshotPatch } from '../../packages/studio-ui/src/components/StageControlsTab.js';
import { render } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import {
  OasisApp, STUDIO_CSS, createDefaultSnapshot,
  type StudioSnapshot, type StudioTransport,
} from '../../packages/studio-ui/src/index.js';

function sample(state: string): StudioSnapshot {
  const s = createDefaultSnapshot();
  if (state === 'empty') return s;
  if (state === 'paused') return { ...s, telemetryEnabled: false, focusEnabled: false };
  const now = Date.now();
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const interval = Math.min(95000, Math.floor((now - midnight) / 50));
  const models = ['Gemini Neon', 'Gemini Carbon', 'Claude Opus'];
  s.quota = {
    accountLabel: 'Demo', planKind: 'consumer', fiveHourRemaining: 0.72,
    sevenDayRemaining: 0.48, sevenDayPaceExpected: 0.57, updatedAt: now - 50000,
    buckets: [
      { id: 'a', window: '5h', remainingFraction: 0.72, resetTime: new Date(now + 8500000).toISOString() },
      { id: 'b', window: '7d', remainingFraction: 0.48, resetTime: new Date(now + 295000000).toISOString() },
    ],
  };
  s.activeOrbState = 'solving';
  s.chronometer = { todayMinutes: 87, dailyGoalMinutes: 120, streakDays: 6,
    terrariumStage: 3, terrariumLabel: 'Moss', completedTasks: 22 };
  s.sessions = ['优化 Studio 导航', 'Review telemetry precision', '调整命令面板的多语言搜索',
    'Build macOS companion', 'Test alternate terminal layouts'].map((title, i) => ({
    title, conversationId: 'sample-' + i, source: (['app', 'cli', 'acp'] as const)[i % 3],
    model: models[i % 3], orbState: i === 0 ? 'working' : i === 1 ? 'waiting' : 'idle',
    stepCount: 10, ctxPercent: [63, 81, 25, 8, 15][i], tokensTotal: 0,
    costUsd: 0, updatedAt: now - i * interval,
    subagents: i === 0 ? [{ id: '1', label: 'Design review', kind: 'codex', status: 'running', stepCount: 2 }] : [],
  }));
  s.requests = Array.from({ length: 50 }, (_, i) => ({
    id: 'request-' + i, ts: now - i * interval, conversationId: s.sessions[i % 5].conversationId,
    source: s.sessions[i % 5].source, model: s.sessions[i % 5].model,
    inputTokens: 600 + i * 30, outputTokens: 150 + i * 12, cacheReadTokens: Math.round(4200 + Math.sin(i) * 2400),
    tps: i === 17 ? 0 : 74 + Math.cos(i * 0.78) * 27 + Math.sin(i * 9) * 15, ttftMs: 1230,
    costUsd: [0.036, 0.084, 0.127, 0.026, 0.061][i % 5], anomalies: i % 11 ? [] : ['cache-drop'],
  }));
  for (const row of s.requests) {
    const session = s.sessions.find((entry) => entry.conversationId === row.conversationId)!;
    session.tokensTotal += row.inputTokens + row.outputTokens + row.cacheReadTokens;
    session.costUsd += row.costUsd;
  }
  s.todayUsage = localDayUsage(s, new Date(now).toLocaleDateString('sv-SE'));
  s.heatmap = Array.from({ length: 35 }, (_, i) => {
    const day = new Date(now);
    day.setDate(day.getDate() + i - 34);
    if (i === 34) return { date: day.toLocaleDateString('sv-SE'), turns: s.chronometer.completedTasks,
      focusMinutes: s.chronometer.todayMinutes, level: 4 as const };
    const level = ([1, 2, 0, 4, 0, 3, 2, 1, 4, 2, 3] as const)[i % 11];
    return { date: day.toLocaleDateString('sv-SE'), turns: level * 9, focusMinutes: level * 23, level };
  });
  return s;
}

// Only local UI interactions are supported. Never fall through to the HTTP client.
function demoTransport(snapshot: StudioSnapshot): StudioTransport {
  const ok = async () => ({ ok: true });
  const styles = new Map([['default', '']]);
  const saveStyle = (id: string, css: string) => {
    styles.set(id, css);
    snapshot.theme = { ...snapshot.theme, customCssTheme: id, customCssThemes: [...styles.keys()] };
    return { ok: true, css };
  };
  const handlers: Partial<StudioTransport> = {
    getSnapshot: async () => snapshot,
    refreshQuota: ok,
    setScene: async (id) => Object.assign(snapshot, stageSnapshotPatch(snapshot, id)),
    updateSettings: async (patch) => Object.assign(snapshot, stageSnapshotPatch(snapshot, patch)),
    setLanguage: async (_, translate) => { snapshot.translateHostUi = translate; },
    setCurrency: async (currency) => { snapshot.currency = currency; },
    saveRules: async (rules) => { snapshot.rules = rules; },
    setHudShowExportMd: async (show) => { snapshot.hudShowExportMd = show; },
    setHudShowCompactButton: async (show) => { snapshot.hudShowCompactButton = show; },
    updateTheme: async (patch) => {
      snapshot.theme = patch.resetToNative
        ? { ...snapshot.theme, applyToHost: false, enabled: false, mode: 'auto' }
        : { ...snapshot.theme, ...patch };
    },
    getCustomCss: async (id = 'default') => ({ ok: true, themeId: id, css: styles.get(id) ?? '',
      themes: [...styles.keys()].map((id) => ({ id, name: id })) }),
    saveCustomCss: async (id, css) => saveStyle(id, css),
    resetCustomCss: async (id) => saveStyle(id, ''),
    deleteCustomCss: async (id) => {
      styles.delete(id);
      const current = snapshot.theme.customCssTheme;
      snapshot.theme = { ...snapshot.theme, customCssTheme: id === current ? 'default' : current, customCssThemes: [...styles.keys()] };
      return { ok: true };
    },
    listOfficeFiles: async () => ({ ok: true, files: [] }),
    getVersionInfo: async () => ({ ok: true, currentVersion: 'Preview' }),
    getDiagnostics: async () => ({ events: [], gauges: {}, capacity: 50, uptimeSec: 0, counters: {}, tsMs: Date.now(), totalRecorded: 0 }),
  };
  const unavailable = async () => { throw new Error('离线预览未连接宿主 · Unavailable offline'); };
  return new Proxy(handlers, {
    get: (target, key) => Reflect.get(target, key) ?? unavailable,
  }) as StudioTransport;
}

function Preview() {
  const [width, setWidth] = useState('100%');
  const [mode, setMode] = useState('dark');
  const [data, setData] = useState('sample');
  const [language, setLanguage] = useState('zh-CN');
  const model = useMemo(() => sample(data), [data]);
  const snapshot = useMemo(() => ({
    ...model, language, hostAppearance: { isDark: mode === 'dark', vars: {} },
  }), [mode, model, language]);
  const transport = useMemo(() => demoTransport(model), [model]);
  return (
    <>
      <style>{STUDIO_CSS}</style>
      <div class="preview-controls" data-mode={mode}>
        <strong>Oasis · 离线预览</strong>
        <select aria-label="宽度" value={width} onChange={(e) => setWidth(e.currentTarget.value)}>
          <option value="100%">全宽</option><option value="800px">窗口 800 px</option><option value="360px">侧栏 360 px</option><option value="280px">侧栏 280 px</option>
        </select>
        <select aria-label="配色" value={mode} onChange={(e) => setMode(e.currentTarget.value)}>
          <option value="dark">深色</option><option value="light">浅色</option>
        </select>
        <select aria-label="界面语言" value={language} onChange={(e) => setLanguage(e.currentTarget.value)}>
          <option value="zh-CN">简体中文</option><option value="en">English</option>
        </select>
        <select aria-label="模拟数据" value={data} onChange={(e) => setData(e.currentTarget.value)}>
          <option value="sample">模拟数据</option><option value="empty">空状态</option><option value="paused">遥测已关闭</option>
        </select>
      </div>
      <div class="preview-frame" style={{ width }}>
        <OasisApp layoutMode={width === '100%' || width === '800px' ? 'full' : 'sidecar'} externalSnapshot={snapshot}
          transport={transport} hostActions={{ openFullOasis: () => setWidth('100%'), openSidecarPane: () => setWidth('360px') }} />
      </div>
    </>
  );
}

render(<Preview />, document.getElementById('preview')!);
