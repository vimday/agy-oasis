import { resolvePreviewTokens } from '../../packages/studio-ui/src/host-theme-detect.js';
import { QuickControlsPreview } from './QuickControlsPreview.js';
import { localDayUsage } from '../../packages/studio-ui/src/components/recap.js';
import { stageSnapshotPatch } from '../../packages/studio-ui/src/components/StageControlsTab.js';
import { render } from 'preact';
import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { registerDefaultVisualizers } from '../../packages/sensory-engine/src/register-extra-visualizers.js';
registerDefaultVisualizers();
import { LANGUAGE_LABELS, matchLocale, resolveEffectiveLocale, SUPPORTED_LOCALES, toZhTw } from '@agy-oasis/i18n';
import {
  OasisApp, STUDIO_CSS, createDefaultSnapshot,
  type StudioSnapshot, type StudioTransport,
} from '../../packages/studio-ui/src/index.js';

function sample(state: string): StudioSnapshot {
  const s = createDefaultSnapshot();
  s.desktopPetAvailable = true;
  const art = (globalThis as { __OASIS_PREVIEW_PET_ART__?: Readonly<Record<string, string>> }).__OASIS_PREVIEW_PET_ART__;
  const poses = (globalThis as { __OASIS_PREVIEW_PET_POSES__?: Readonly<Record<string, Readonly<Record<string, string>>>> }).__OASIS_PREVIEW_PET_POSES__;
  const quips = (globalThis as { __OASIS_PREVIEW_PET_QUIPS__?: StudioSnapshot['desktopPetQuips'] }).__OASIS_PREVIEW_PET_QUIPS__;
  if (art && Object.keys(art).length) s.desktopPetArt = art;
  if (poses && Object.keys(poses).length) s.desktopPetPoses = poses;
  if (quips && Object.keys(quips).length) s.desktopPetQuips = quips;
  s.theme = { ...s.theme, mode: 'light' };
  if (state === 'empty') return s;
  if (state === 'paused') return { ...s, telemetryEnabled: false, focusEnabled: false };
  const now = Date.now();
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const interval = Math.min(95000, Math.floor((now - midnight) / 50));
  const models = ['Gemini Neon (XHigh)', 'Gemini Helium (XHigh)', 'Claude Opus 5.5 (High)'];
  const backendMeta = [
    { responseModel: 'gemini-4-neon', requestedModel: 'gemini-4-neon-xhigh', modelEnum: 1535, modelEnumName: 'MODEL_PLACEHOLDER_M535' },
    { responseModel: 'gemini-helium-tiered-xhigh', requestedModel: 'gemini-helium-xhigh', modelEnum: 1562, modelEnumName: 'MODEL_PLACEHOLDER_M562' },
    { responseModel: 'claude-opus-5-5-20260918', requestedModel: 'claude-opus-5-5-high', modelEnum: 1402, modelEnumName: 'MODEL_PLACEHOLDER_M402' },
  ];
  s.quota = {
    accountLabel: 'Demo', planKind: 'consumer', fiveHourRemaining: 0.72,
    sevenDayRemaining: 0.48, sevenDayPaceExpected: 0.57, updatedAt: now - 50000,
    buckets: [
      { id: 'a', window: '5h', remainingFraction: 0.72, resetTime: new Date(now + 8500000).toISOString() },
      { id: 'b', window: '7d', remainingFraction: 0.48, resetTime: new Date(now + 344736000).toISOString() },
    ],
  };
  s.activeOrbState = 'solving';
  s.marketTickerSymbols = ['SSE', 'BTC', '600519.SH', 'NVDA'];
  s.market = {
    updatedAt: now - 15000,
    items: [
      { symbol: 'SSE', label: 'SSE', zhLabel: '上证', kind: 'index', currency: '', price: 3628.45, change: 18.62, changePct: 0.52, source: 'demo', updatedAt: now - 15000 },
      { symbol: 'BTC', label: 'BTC', zhLabel: 'BTC', kind: 'crypto', currency: 'USD', price: 96420, change: 1840, changePct: 1.95, source: 'demo', updatedAt: now - 15000 },
      { symbol: '600519.SH', label: '贵州茅台', zhLabel: '贵州茅台', kind: 'equity', currency: 'CNY', price: 1586.00, change: 22.50, changePct: 1.44, source: 'demo', updatedAt: now - 15000 },
      { symbol: 'NVDA', label: 'NVDA', zhLabel: 'NVDA', kind: 'equity', currency: 'USD', price: 142.85, change: 3.12, changePct: 2.23, source: 'demo', updatedAt: now - 15000 },
    ],
  };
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
  s.requests = Array.from({ length: 50 }, (_, i) => {
    const mIdx = (i % 5) % 3;
    const bm = backendMeta[mIdx];
    const isCanary = mIdx === 0 && (i === 0 || i === 3 || i === 8);
    const outTok = 280 + i * 16;
    const thinkTok = mIdx !== 2 ? Math.round(outTok * 0.58) : Math.round(outTok * 0.32);
    const tps = 174 + Math.cos(i * 0.78) * 58 + Math.sin(i * 9) * 24;
    const ttftMs = Math.round(920 + ((i * 217) % 1850));
    const streamingMs = tps > 0 ? Math.round((outTok * 1000) / tps) : 0;
    return {
      id: 'request-' + i, ts: now - i * interval, conversationId: s.sessions[i % 5].conversationId,
      source: s.sessions[i % 5].source, model: s.sessions[i % 5].model,
      responseModel: isCanary ? 'gemini-4-neon-control' : bm.responseModel,
      requestedModel: bm.requestedModel, modelEnum: bm.modelEnum, modelEnumName: bm.modelEnumName,
      projectName: 'agy-oasis',
      inputTokens: 600 + i * 30, outputTokens: outTok, thinkingTokens: thinkTok, responseTokens: outTok - thinkTok,
      cacheReadTokens: Math.round(14200 + Math.sin(i) * 4400),
      tps, wholeTps: streamingMs + ttftMs > 0 ? Number(((outTok * 1000) / (streamingMs + ttftMs)).toFixed(1)) : 0,
      ttftMs, streamingMs, durationMs: ttftMs + streamingMs,
      costUsd: [0.036, 0.084, 0.127, 0.026, 0.061][i % 5], anomalies: i > 0 && i % 11 === 0 ? ['cache-drop'] : [],
    };
  });
  for (const row of s.requests) {
    const session = s.sessions.find((entry) => entry.conversationId === row.conversationId)!;
    session.tokensTotal += row.inputTokens + row.outputTokens + row.cacheReadTokens;
    session.costUsd += row.costUsd;
  }
  s.todayUsage = localDayUsage(s, new Date(now).toLocaleDateString('sv-SE'));
  const scaleUsage = (u: NonNullable<StudioSnapshot['todayUsage']>, mult: number) => ({
    ...u,
    totalRequests: Math.round(u.totalRequests * mult),
    totalInputTokens: Math.round(u.totalInputTokens * mult),
    totalCacheReadTokens: Math.round(u.totalCacheReadTokens * mult),
    totalOutputTokens: Math.round(u.totalOutputTokens * mult),
    totalCostUsd: Number((u.totalCostUsd * mult).toFixed(2)),
    byModel: u.byModel.map((m) => ({
      ...m, requests: Math.round(m.requests * mult), inputTokens: Math.round(m.inputTokens * mult),
      cacheReadTokens: Math.round(m.cacheReadTokens * mult), outputTokens: Math.round(m.outputTokens * mult),
      costUsd: Number((m.costUsd * mult).toFixed(2)),
    })),
  });
  s.usageWindows = { today: s.todayUsage, days7: scaleUsage(s.todayUsage, 5.4), days30: scaleUsage(s.todayUsage, 19.2) };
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
function demoTransport(snapshot: StudioSnapshot, publish: () => void): StudioTransport {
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
    setScene: async (id) => { Object.assign(snapshot, stageSnapshotPatch(snapshot, id)); publish(); },
    setHudShowCache: async (show) => { snapshot.hudShowCache = show; publish(); },
    updateSettings: async (patch) => {
      const p = patch as Record<string, unknown>;
      const directKeys = ['marketTickerEnabled', 'hudShowMarketTicker', 'hudShowCache', 'hudShowExportMd', 'hudShowCompactButton'] as const;
      for (const k of directKeys) {
        if (typeof p[k] === 'boolean') (snapshot as unknown as Record<string, unknown>)[k] = p[k];
      }
      if (Array.isArray(p.marketTickerSymbols)) snapshot.marketTickerSymbols = p.marketTickerSymbols.map(String);
      if (p.updateChannel === 'stable' || p.updateChannel === 'beta') {
        snapshot.health = { ...snapshot.health, updateChannel: p.updateChannel };
      }
      if (typeof p.autoRelaunchHost === 'boolean') {
        snapshot.health = { ...snapshot.health, autoRelaunchHost: p.autoRelaunchHost };
      }
      if (p.sync && typeof p.sync === 'object') snapshot.sync = { ...snapshot.sync, ...(p.sync as Partial<StudioSnapshot['sync']>) };
      if (p.ai && typeof p.ai === 'object') snapshot.ai = { ...(snapshot.ai ?? { defaultProviderId: null, thinkingTranslatorMode: 'free' }), ...(p.ai as Partial<NonNullable<StudioSnapshot['ai']>>) };
      if (p.translators && typeof p.translators === 'object') snapshot.translators = { ...snapshot.translators, ...(p.translators as Partial<StudioSnapshot['translators']>) };
      if (p.desktopPet && typeof p.desktopPet === 'object') {
        const nextPet = stageSnapshotPatch(snapshot, { desktopPet: p.desktopPet as Partial<NonNullable<StudioSnapshot['desktopPet']>> });
        if (nextPet.desktopPet) snapshot.desktopPet = nextPet.desktopPet;
      }
      const { desktopPet: _pet, marketTickerEnabled: _m1, hudShowMarketTicker: _m2, hudShowCache: _m3, hudShowExportMd: _m4, hudShowCompactButton: _m5, marketTickerSymbols: _m6, updateChannel: _m7, autoRelaunchHost: _m8, sync: _m9, ai: _m10, translators: _m11, ...rest } = p;
      if (Object.keys(rest).length) Object.assign(snapshot, stageSnapshotPatch(snapshot, rest));
      publish();
    },
    setLanguage: async (language, translate) => {
      snapshot.language = language;
      if (translate !== undefined) snapshot.translateHostUi = translate;
      publish();
    },
    setCurrency: async (currency) => { snapshot.currency = currency; },
    saveRules: async (rules) => { snapshot.rules = rules; },
    setHudShowExportMd: async (show) => { snapshot.hudShowExportMd = show; },
    setHudShowCompactButton: async (show) => { snapshot.hudShowCompactButton = show; },
    updateTheme: async (patch) => {
      snapshot.theme = patch.resetToNative
        ? { ...snapshot.theme, applyToHost: false, enabled: false, mode: 'auto' }
        : { ...snapshot.theme, ...patch };
      publish();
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
    getVersionInfo: async () => ({
      ok: true,
      currentVersion: snapshot.health.version,
      latestVersion: snapshot.health.version,
      channel: 'stable',
      updateAvailable: false,
      upToDate: true,
      canAutoUpdate: false,
      updateStatus: 'idle',
      releaseUrl: 'https://github.com/vimday/agy-oasis/releases',
    }),
    checkUpdate: async (opts) => ({
      ok: true,
      currentVersion: snapshot.health.version,
      latestVersion: snapshot.health.version,
      channel: opts?.channel ?? 'stable',
      updateAvailable: false,
      upToDate: true,
      canAutoUpdate: false,
      updateStatus: 'idle',
      checkedAt: Date.now(),
      releaseUrl: 'https://github.com/vimday/agy-oasis/releases',
    }),
    applyUpdate: async () => ({ ok: false, status: 'idle', error: '离线预览未连接宿主 · Unavailable offline' }),
    getDiagnostics: async () => ({ events: [], gauges: {}, capacity: 50, uptimeSec: 0, counters: {}, tsMs: Date.now(), totalRecorded: 0 }),
  };
  const unavailable = async () => { throw new Error('离线预览未连接宿主 · Unavailable offline'); };
  return new Proxy(handlers, {
    get: (target, key) => Reflect.get(target, key) ?? unavailable,
  }) as StudioTransport;
}

// A host in miniature. Keep all generated colors inside the demo surface.
function previewHost(theme: StudioSnapshot['theme'], mode: string): NonNullable<StudioSnapshot['hostAppearance']> {
  if (!theme.applyToHost) return { isDark: mode === 'dark', vars: {} };
  const { surfaces: s, accent, inks, status, borders, mode: scheme } = resolvePreviewTokens(theme, mode === 'dark');
  return { isDark: scheme === 'dark', vars: {
    '--sidebar': s.s0, '--background': s.s1, '--card': s.s2, '--popover': s.s4, '--border': borders.b1,
    '--foreground': inks.foreground, '--muted-foreground': inks.mutedForeground,
    '--primary': accent.primary, '--primary-foreground': accent.primaryForeground,
    '--success': status.success, '--error': status.error, '--warning': status.warning,
  } };
}

function detectInitialLocale(): string {
  const tag = globalThis.navigator?.language ?? '';
  return /^zh/i.test(tag) ? (/tw|hk|mo/i.test(tag) ? 'zh-TW' : 'zh-CN') : 'en';
}

function previewLocale() {
  const tag = globalThis.navigator?.language;
  const base = tag?.toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LOCALES.some((id) => id.split('-')[0] === base) ? matchLocale(tag) : 'en';
}

function Preview() {
  const [width, setWidth] = useState('100%');
  const [mode, setMode] = useState('dark');
  const [{ data, model }, setData] = useState(() => ({
    data: 'sample', model: { ...sample('sample'), language: detectInitialLocale() },
  }));
  const [revision, setRevision] = useState(0);
  const [navigation, setNavigation] = useState({ page: 'live', key: 0 });
  const hostLang = previewLocale();
  const locale = resolveEffectiveLocale(model.language, hostLang);
  const label = (zh: string, en: string) => locale === 'zh-CN' ? zh : locale === 'zh-TW' ? toZhTw(zh) : en;
  const title = label('离线预览', 'Interactive Preview');
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.title = 'Oasis · ' + title;
  }, [locale]);
  const snapshot = useMemo(() => ({
    ...model, hostAppearance: { ...previewHost(model.theme, mode), lang: hostLang },
  }), [mode, model, revision, hostLang]);
  const publish = () => setRevision((n) => n + 1);
  const transport = useMemo(() => demoTransport(model, publish), [model]);
  const switchData = (next: string) => setData({
    data: next, model: { ...sample(next), language: model.language, translateHostUi: model.translateHostUi },
  });
  return (
    <>
      <style>{STUDIO_CSS}</style>
      <div class="preview-controls" data-mode={mode}>
        <strong>Oasis · {title}</strong>
        <select aria-label={label('宽度', 'Width')} value={width} onChange={(e) => setWidth(e.currentTarget.value)}>
          <option value="100%">{label('全宽', 'Full width')}</option>
          <option value="800px">{label('窗口', 'Window')} 800 px</option>
          <option value="360px">{label('侧栏', 'Sidebar')} 360 px</option>
          <option value="280px">{label('侧栏', 'Sidebar')} 280 px</option>
        </select>
        <select aria-label={label('配色', 'Theme')} value={mode} onChange={(e) => setMode(e.currentTarget.value)}>
          <option value="dark">{label('深色', 'Dark')}</option><option value="light">{label('浅色', 'Light')}</option>
        </select>
        <select aria-label={label('界面语言', 'Preview language')} value={model.language}
          onChange={(e) => void transport.setLanguage(e.currentTarget.value)}>
          <option value="auto">{label('跟随系统', 'System')} ({LANGUAGE_LABELS[hostLang]})</option>
          {SUPPORTED_LOCALES.map((id) => <option key={id} value={id} lang={id}>{LANGUAGE_LABELS[id]}</option>)}
        </select>
        <select aria-label={label('模拟数据', 'Data')} value={data} onChange={(e) => switchData(e.currentTarget.value)}>
          <option value="sample">{label('模拟数据', 'Sample data')}</option>
          <option value="empty">{label('空状态', 'Empty')}</option>
          <option value="paused">{label('遥测已关闭', 'Telemetry off')}</option>
        </select>
        <QuickControlsPreview key={data} model={model} mode={snapshot.hostAppearance.isDark ? 'dark' : 'light'} language={locale}
          publish={publish} sidecar={() => setWidth('360px')}
          navigate={(page) => setNavigation((prev) => ({ page, key: prev.key + 1 }))} />
      </div>
      <div class="preview-frame" style={{ width, ...snapshot.hostAppearance.vars }}>
        <OasisApp layoutMode={width === '100%' || width === '800px' ? 'full' : 'sidecar'} externalSnapshot={snapshot}
          initialSection={navigation.page} navigationKey={navigation.key}
          transport={transport} hostActions={{ openFullOasis: () => setWidth('100%'), openSidecarPane: () => setWidth('360px') }} />
      </div>
    </>
  );
}

render(<Preview />, document.getElementById('preview')!);
