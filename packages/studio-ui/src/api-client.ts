import {
  CURRENCY_META, CurrencyCodeSchema, OASIS_PROTOCOL_VERSION, SCENE_PRESET_PATCHES,
  type DiagnosticCategory,
  type DiagnosticsSnapshot,
} from '@agy-oasis/protocol/browser';
import {
  createStudioApiProxy,
  type SpreadsheetPreviewOpts,
  type SpreadsheetPreviewResult,
  type StudioSensoryPatch,
  type StudioTransport,
  type StudioVersionInfo,
} from './transport.js';
import type { RuleEntry, ScenePreset, StudioSnapshot, ThemeParams } from './types.js';

export const CURRENCIES = CurrencyCodeSchema.options;

export function createDefaultSnapshot(): StudioSnapshot {
  return {
    scene: 'studio',
    muted: SCENE_PRESET_PATCHES.studio.sensory?.muted ?? true,
    voice: 'felt',
    currency: 'USD',
    fxRates: Object.fromEntries(CURRENCIES.map((code) => [code, CURRENCY_META[code].fallback])),
    language: 'auto',
    translateHostUi: false,
    hudShowCache: true,
    hudShowExportMd: false,
    hudShowCompactButton: false,
    marketTickerEnabled: true,
    hudShowMarketTicker: true,
    marketTickerSymbols: ['SSE', 'BTC'],
    market: { updatedAt: 0, items: [] },
    activeOrbState: 'idle',
    sensory: {
      volume: 0.45, scale: 'Dmaj9', pianoMode: 'band', pianoTypingMode: 'melody',
      pianoMelodyTrack: 'clair-de-lune', pianoMelodyLoop: 'repeat',
      entityMode: 'instrument', instrumentArchetype: 'progress-orb', origamiForm: 'cat',
      activeEntityPackId: null, borderBeam: false, perimeterRing: true,
      desktopRelay: false, nativeAudioAvailable: false, screenMirrored: false,
    },
    prismpetDefaultDir: null,
    sessions: [],
    quota: {
      accountLabel: 'unknown', planKind: 'unknown', fiveHourRemaining: null,
      sevenDayRemaining: null, sevenDayPaceExpected: null, buckets: [], updatedAt: 0,
    },
    requests: [],
    heatmap: [],
    chronometer: {
      todayMinutes: 0, dailyGoalMinutes: 120, streakDays: 0,
      terrariumStage: 1, terrariumLabel: 'Sprouting Moss', completedTasks: 0,
    },
    theme: {
      applyToHost: false, enabled: false, mode: 'auto',
      preset: 'mist', hue: 186, chroma: 0.095, lightness: 0.958, contrast: 1.0,
      surfaceHue: 86, surfaceChroma: 0.011, warmth: 0.14, radiusScale: 1.0,
      customCssTheme: 'default', customCssThemes: ['default'],
    },
    hostAppearance: null,
    packs: [],
    rules: [],
    accounts: [],
    accountsAutoSwitch: { enabled: false, thresholdPct: 10, cooldownMinutes: 2 },
    proxy: { enabled: false, mode: 'system', host: '', port: 0, url: '', bypassList: 'localhost,127.0.0.1', runtimeStatus: 'direct' },
    sync: {
      sshHosts: [], wslBridgeActive: false, webdavEnabled: false, webdavUrl: '',
      webdavUsername: '', hasWebdavPassword: false, usageSyncEnabled: false, usageSyncTarget: '',
    },
    ai: { defaultProviderId: null, thinkingTranslatorMode: 'free' },
    aiProviders: [],
    externalWorkers: [],
    translators: { thinkingEnabled: false, titleEnabled: false, intentPredictEnabled: false, promptEnhanceEnabled: true },
    preview: { officeEnabled: true, localHtmlEnabled: true, recentFiles: [] },
    health: {
      version: OASIS_PROTOCOL_VERSION, daemonPid: 0, uptimeSec: 0, cdpConnected: false, cdpHubs: 0,
      scopeMode: 'degraded-sidecar-only', nativeHookAvailable: false, dbSizeKb: 0, spoolPending: 0,
    },
  };
}

export function extractSidecarToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    const cfgToken = window.__ANTIGRAVITY_SIDECAR_CONFIG__?.token;
    if (typeof cfgToken === 'string' && cfgToken.trim()) return cfgToken.trim();
    const preloadSearch = window.__ANTIGRAVITY_SIDECAR_SEARCH__;
    if (typeof preloadSearch === 'string' && preloadSearch) {
      const fromPreload = new URLSearchParams(preloadSearch).get('token');
      if (fromPreload?.trim()) return fromPreload.trim();
    }
    return new URLSearchParams(window.location.search).get('token')?.trim() ?? '';
  } catch { return ''; }
}

export function buildAuthedUrl(path: string): string {
  const token = extractSidecarToken();
  if (!token) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}token=${encodeURIComponent(token)}`;
}

export async function studioFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (typeof window !== 'undefined' && typeof window.sidecar?.fetch === 'function') {
    return window.sidecar.fetch(path, init);
  }
  const token = extractSidecarToken();
  const headers = new Headers(init.headers ?? {});
  if (token) headers.set('X-Sidecar-Token', token);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return fetch(path, { ...init, headers });
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const text = await res.text().catch(() => '');
  if (!text) return fallback;
  try {
    const parsed = JSON.parse(text) as { error?: string | { message?: string }; message?: string };
    if (typeof parsed.error === 'string' && parsed.error) return parsed.error;
    if (parsed.error && typeof parsed.error === 'object' && parsed.error.message) return parsed.error.message;
    if (typeof parsed.message === 'string' && parsed.message) return parsed.message;
  } catch {}
  return text;
}

export async function fetchStudioSnapshot(): Promise<StudioSnapshot> {
  const res = await studioFetch('/api/snapshot');
  if (!res.ok) throw new Error(await parseErrorMessage(res, `Snapshot fetch failed (${res.status})`));
  return (await res.json()) as StudioSnapshot;
}

export async function postApi<T = Record<string, unknown>>(path: string, body: unknown = {}): Promise<T> {
  const res = await studioFetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, `Request ${path} failed (${res.status})`));
  return (await res.json()) as T;
}

export async function getApi<T = Record<string, unknown>>(path: string): Promise<T> {
  const res = await studioFetch(path);
  if (!res.ok) throw new Error(await parseErrorMessage(res, `Request ${path} failed (${res.status})`));
  return (await res.json()) as T;
}

export async function deleteApi<T = Record<string, unknown>>(path: string): Promise<T> {
  const res = await studioFetch(path, { method: 'DELETE' });
  if (!res.ok) throw new Error(await parseErrorMessage(res, `Delete ${path} failed (${res.status})`));
  return (await res.json()) as T;
}

export function createHttpStudioTransport(): StudioTransport {
  return {
    getSnapshot: () => fetchStudioSnapshot(),
    setScene: (scene: ScenePreset) => postApi('/api/scene', { scene }),
    setMuted: (muted: boolean) => postApi('/api/settings', { muted }),
    setVoice: (voice) => postApi('/api/settings', { voice }),
    setCurrency: (currency: string) => postApi('/api/settings', { currency }),
    setLanguage: (language: string, translateHostUi?: boolean) =>
      postApi('/api/settings', { language, ...(translateHostUi !== undefined ? { translateHostUi } : {}) }),
    setHudShowCache: (hudShowCache: boolean) => postApi('/api/settings', { hudShowCache }),
    setHudShowExportMd: (hudShowExportMd: boolean) => postApi('/api/settings', { hudShowExportMd }),
    setHudShowCompactButton: (hudShowCompactButton: boolean) => postApi('/api/settings', { hudShowCompactButton }),
    getDiagnostics: (opts?: { limit?: number; category?: DiagnosticCategory }) => {
      const qs = new URLSearchParams();
      if (opts?.limit) qs.set('limit', String(opts.limit));
      if (opts?.category) qs.set('category', opts.category);
      return getApi<DiagnosticsSnapshot>(`/api/diagnostics${qs.toString() ? `?${qs.toString()}` : ''}`);
    },
    setSensory: (patch: StudioSensoryPatch) => postApi('/api/settings', patch),
    updateSettings: (patch: Record<string, unknown>) => postApi('/api/settings', patch),
    pushWorkspaces: (uris: string[]) => postApi('/api/workspaces', { uris }),

    updateTheme: (patch: Partial<ThemeParams> & { mode?: 'auto' | 'light' | 'dark'; applyToHost?: boolean; enabled?: boolean; borderBeamEnabled?: boolean; perimeterRingEnabled?: boolean; resetToNative?: boolean }) =>
      postApi('/api/theme', patch),
    getCustomCss: (id?: string) => getApi(id ? `/api/theme/css?id=${encodeURIComponent(id)}` : '/api/theme/css'),
    saveCustomCss: (themeId: string, css: string, name?: string) => postApi('/api/theme/css', { themeId, css, name }),
    resetCustomCss: (themeId: string) => postApi('/api/theme/css', { themeId, reset: true }),
    deleteCustomCss: (themeId: string) => deleteApi(`/api/theme/css?id=${encodeURIComponent(themeId)}`),

    togglePack: (id: string, enabled: boolean) => postApi('/api/packs/toggle', { id, enabled }),
    importPrismPet: (sourcePath?: string) => postApi('/api/packs/import-prismpet', sourcePath ? { sourcePath } : {}),
    listRules: () => postApi<{ ok: boolean; data?: { rules: RuleEntry[] } }>('/api/rpc', { method: 'rules.list', params: {} }).then((r) => ({ ok: r.ok, rules: r.data?.rules ?? [] })),
    saveRules: (rules: RuleEntry[]) => postApi('/api/rules', { rules }),

    captureAccount: (label?: string, email?: string) => postApi('/api/accounts/capture', { label, email }),
    switchAccount: (id: string) => postApi('/api/accounts/switch', { id }),
    deleteAccount: (id: string) => deleteApi(`/api/accounts/${encodeURIComponent(id)}`),
    updateAccountConfig: (cfg) => postApi('/api/accounts/config', cfg),

    saveProxy: (proxy) => postApi('/api/proxy', proxy),
    probeProxy: (url: string, opts?: { username?: string; password?: string; targetUrl?: string }) =>
      postApi('/api/proxy/probe', { url, ...opts }),
    detectSystemProxy: () => postApi('/api/rpc', { method: 'proxy.detectSystem', params: {} }),

    runSync: (target) => postApi('/api/sync/run', { target }),
    setWebdavPassword: (password: string) => postApi('/api/sync/webdav-password', { password }),
    previewWebdavRestore: () => postApi('/api/sync/webdav-preview', {}),
    applyWebdavRestore: (token: string) => postApi('/api/sync/webdav-apply', { token }),
    importUsage: (source?: string) => postApi('/api/sync/usage-import', source ? { source } : {}),

    saveAiProvider: (provider) => postApi('/api/ai/providers', provider),
    deleteAiProvider: (id: string) => deleteApi(`/api/ai/providers/${encodeURIComponent(id)}`),
    updateTranslators: (translators) => postApi('/api/settings', { translators }),
    runExternalWorker: (backend: string, prompt: string, cwd?: string) => postApi('/api/external/run', { backend, prompt, cwd }),
    cancelExternalWorker: (workerId: string) => postApi('/api/external/cancel', { workerId }),

    listOfficeFiles: () => getApi('/office/list'),
    previewSpreadsheet: (filePath: string, opts?: string | SpreadsheetPreviewOpts) => {
      const normalized = typeof opts === 'string' ? { query: opts } : (opts ?? {});
      return postApi<SpreadsheetPreviewResult>('/office/spreadsheet', {
        filePath,
        query: normalized.query ?? '',
        sheetIndex: normalized.sheetIndex ?? 0,
        rowOffset: normalized.rowOffset ?? 0,
        rowLimit: normalized.rowLimit ?? 60,
      });
    },
    previewDocx: (filePath: string) => postApi('/office/docx', { filePath }),
    registerLocalHtml: (filePath: string) => postApi('/api/preview/html', { filePath }),
    revokeHtmlPreview: (token: string) => postApi('/api/preview/html/revoke', { token }),
    refreshQuota: () => postApi('/api/quota/refresh', {}),
    getVersionInfo: () => postApi<StudioVersionInfo>('/api/update/check', { force: false }),
    checkUpdate: (opts) => postApi<StudioVersionInfo>('/api/update/check', { force: true, ...(opts ?? {}) }),
    applyUpdate: (opts) => postApi('/api/update/apply', opts ?? {}),
    relaunch: () => postApi('/api/relaunch', {}),
    callRpc: <T = unknown>(method: string, params: Record<string, unknown> = {}) =>
      postApi<{ ok: boolean; data?: T; error?: { message?: string } }>('/api/rpc', { method, params }),
    openFullOasis: (section?: string) =>
      postApi('/api/rpc', { method: 'stage.emit', params: { event: 'openStudio', payload: { route: '/oasis', ...(section ? { section } : {}) } } }),
    compact: async (conversationId?: string) => {
      if (typeof window !== 'undefined' && typeof window.sidecar?.agent?.sendMessage === 'function') {
        await window.sidecar.agent.sendMessage('/compact', conversationId);
        return { ok: true, via: 'sidecar-sdk' };
      }
      return postApi('/api/compact', { conversationId });
    },
  };
}

let activeTransport: StudioTransport = createHttpStudioTransport();

export function setStudioTransport(transport: StudioTransport): void {
  activeTransport = transport;
}

export function getStudioTransport(): StudioTransport {
  return activeTransport;
}

export const studioApi: StudioTransport = createStudioApiProxy(getStudioTransport);

/**
 * Streams live diffs via SSE when available, and automatically detects stubbed `EventSource`
 * inside Antigravity's `blob:` SafeContentFrame (falling back cleanly to 3s visible `sidecar.fetch` polling).
 */
export function subscribeStudioStream(
  onPatch: (patch: Partial<StudioSnapshot>) => void,
  onStatus?: (connected: boolean) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  let es: EventSource | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let sseUpgradeTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelayMs = 1000;
  let disposed = false;
  let epoch = 0;
  let startup: ReturnType<typeof setTimeout> | undefined;

  const isStubbedOrigin = () => typeof EventSource === 'undefined' || window.location?.protocol === 'blob:';
  const stopPolling = () => {
    epoch++;
    if (pollTimer !== null) { clearInterval(pollTimer); pollTimer = null; }
    if (sseUpgradeTimer !== null) { clearTimeout(sseUpgradeTimer); sseUpgradeTimer = null; }
  };
  const closeSse = () => {
    clearTimeout(startup);
    if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
    if (es) { es.close(); es = null; }
  };

  const startPolling = (allowSseRecovery = true) => {
    if (disposed || pollTimer !== null) return;
    closeSse();
    const generation = ++epoch;
    let pending = false;
    const tick = () => {
      if (disposed || document.hidden || pending) return;
      pending = true;
      void fetchStudioSnapshot()
        .then((snap) => { if (!disposed && generation === epoch) { onStatus?.(true); onPatch(snap); } })
        .catch(() => { if (!disposed && generation === epoch) onStatus?.(false); })
        .finally(() => { pending = false; });
    };
    tick();
    pollTimer = setInterval(tick, 3000);
    if (allowSseRecovery && !isStubbedOrigin()) {
      sseUpgradeTimer = setTimeout(() => {
        sseUpgradeTimer = null;
        if (disposed || document.hidden) return;
        retryDelayMs = 1000; stopPolling(); connect();
      }, 30_000);
    }
  };

  const connect = () => {
    if (disposed || document.hidden) return;
    if (isStubbedOrigin()) { startPolling(false); return; }
    closeSse();
    try { es = new EventSource(buildAuthedUrl('/api/events')); } catch { startPolling(true); return; }
    if (es.readyState === 2) { startPolling(false); return; }
    // Some embedded hosts expose an EventSource stub that never emits an init frame.
    const stream = es;
    startup = setTimeout(() => { if (es === stream) startPolling(true); }, 3500);
    es.onmessage = (evt) => {
      if (es !== stream || disposed) return;
      try {
        const msg = JSON.parse(evt.data) as { payload?: Partial<StudioSnapshot> };
        if (msg.payload) { clearTimeout(startup); retryDelayMs = 1000; onStatus?.(true); onPatch(msg.payload); }
      } catch {}
    };
    es.onerror = () => {
      if (es !== stream) return;
      closeSse();
      if (disposed || document.hidden) return;
      if (retryDelayMs >= 4000) { startPolling(true); return; }
      onStatus?.(false);
      retryTimer = setTimeout(() => { retryTimer = null; connect(); }, retryDelayMs);
      retryDelayMs = Math.min(15_000, retryDelayMs * 2);
    };
  };

  const onVis = () => {
    if (document.hidden) { closeSse(); stopPolling(); }
    else { retryDelayMs = 1000; stopPolling(); connect(); }
  };

  document.addEventListener('visibilitychange', onVis);
  connect();

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', onVis);
    closeSse();
    stopPolling();
  };
}
