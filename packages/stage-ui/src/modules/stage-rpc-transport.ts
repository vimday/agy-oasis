import { normalizeMarketSymbols, type DiagnosticCategory, type DiagnosticsSnapshot, type OasisConfigPatch } from '@agy-oasis/protocol';
import type {
  RuleEntry,
  SpreadsheetPreviewOpts,
  SpreadsheetPreviewResult,
  StudioSensoryPatch,
  StudioSnapshot,
  StudioTransport,
  StudioVersionInfo,
  ThemeParams,
} from '@agy-oasis/studio-ui';
import { SCENE_DEFAULTS, writeStageSettings } from '../state-helpers.js';
import type { StageRuntimeContext } from '../types.js';

export interface StageRpcTransportOptions {
  onMutated?: () => void;
}

const VALID_PROXY_SCHEMES = new Set(['http', 'https', 'socks5', 'socks5h']);
const SENSORY_PASS_KEYS = [
  'harmonicScale', 'pianoMode', 'pianoTypingMode', 'pianoMelodyTrack', 'pianoMelodyLoop',
  'entityMode', 'instrumentArchetype', 'origamiForm', 'activeEntityPackId',
  'desktopRelay', 'nativeAudioBridge',
] as const;

function parseProxyPatch(proxy: {
  enabled: boolean; url: string; bypassList: string; username?: string; password?: string; clearPassword?: boolean;
  disableHttp2?: boolean; chromiumArgsEnabled?: boolean;
}): Record<string, unknown> {
  const base: Record<string, unknown> = {
    bypassList: proxy.bypassList ?? 'localhost,127.0.0.1,::1',
    ...(proxy.disableHttp2 !== undefined ? { disableHttp2: proxy.disableHttp2 } : {}),
    ...(proxy.chromiumArgsEnabled !== undefined ? { chromiumArgsEnabled: proxy.chromiumArgsEnabled } : {}),
  };
  if (!proxy.enabled || !proxy.url.trim()) {
    return { ...base, mode: 'direct', host: '', port: 0, username: '', clearPassword: true };
  }
  const raw = proxy.url.trim().replace(/^socks:\/\//i, 'socks5://');
  let parsed: URL;
  try { parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`); }
  catch { throw new Error(`Invalid proxy URL: ${raw}`); }
  const proto = parsed.protocol.replace(/:$/, '').toLowerCase();
  const mode = VALID_PROXY_SCHEMES.has(proto) ? proto : 'http';
  const defPort = mode === 'https' ? 443 : mode === 'socks5' || mode === 'socks5h' ? 1080 : 80;
  const port = parsed.port ? Number(parsed.port) : defPort;
  if (!parsed.hostname || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Proxy requires a valid host and port (1-65535)');
  }
  const urlUser = parsed.username ? decodeURIComponent(parsed.username) : '';
  const urlPass = parsed.password ? decodeURIComponent(parsed.password) : '';
  const username = proxy.username !== undefined ? proxy.username.trim() : urlUser;
  const password = proxy.password || urlPass || undefined;
  return {
    ...base,
    mode,
    host: parsed.hostname.replace(/^\[|\]$/g, ''),
    port,
    username,
    ...(password ? { password } : {}),
    ...(proxy.clearPassword ? { clearPassword: true } : {}),
  };
}

function buildSensoryConfigPatch(patch: StudioSensoryPatch): Record<string, unknown> {
  const sensory: Record<string, unknown> = {};
  const theme: Record<string, unknown> = {};
  if (typeof patch.volume === 'number') sensory.volume = Math.max(0, Math.min(1, patch.volume));
  for (const k of SENSORY_PASS_KEYS) {
    if (patch[k] !== undefined) sensory[k] = patch[k];
  }
  if (typeof patch.borderBeam === 'boolean') theme.borderBeamEnabled = patch.borderBeam;
  if (typeof patch.perimeterRing === 'boolean') theme.perimeterRingEnabled = patch.perimeterRing;
  return { ...(Object.keys(sensory).length ? { sensory } : {}), ...(Object.keys(theme).length ? { theme } : {}) };
}

function buildSettingsConfigPatch(body: Record<string, unknown>): Record<string, unknown> {
  const out = buildSensoryConfigPatch(body as StudioSensoryPatch);
  const sensory = { ...(out.sensory as Record<string, unknown> | undefined) };
  if (typeof body.muted === 'boolean') sensory.muted = body.muted;
  if (typeof body.voice === 'string') sensory.acousticEngine = body.voice === 'grand' ? 'native-grand' : body.voice;
  if (Object.keys(sensory).length) out.sensory = sensory;
  if (
    typeof body.currency === 'string' || typeof body.hudShowCache === 'boolean' || typeof body.hudShowExportMd === 'boolean' ||
    typeof body.hudShowCompactButton === 'boolean' || typeof body.marketTickerEnabled === 'boolean' ||
    typeof body.hudShowMarketTicker === 'boolean' || Array.isArray(body.marketTickerSymbols)
  ) {
    out.telemetry = {
      ...(typeof body.currency === 'string' ? { currency: body.currency } : {}),
      ...(typeof body.hudShowCache === 'boolean' ? { hudShowCache: body.hudShowCache } : {}),
      ...(typeof body.hudShowExportMd === 'boolean' ? { hudShowExportMd: body.hudShowExportMd } : {}),
      ...(typeof body.hudShowCompactButton === 'boolean' ? { hudShowCompactButton: body.hudShowCompactButton } : {}),
      ...(typeof body.marketTickerEnabled === 'boolean' ? { marketTickerEnabled: body.marketTickerEnabled } : {}),
      ...(typeof body.hudShowMarketTicker === 'boolean' ? { hudShowMarketTicker: body.hudShowMarketTicker } : {}),
      ...(Array.isArray(body.marketTickerSymbols) ? { marketTickerSymbols: normalizeMarketSymbols(body.marketTickerSymbols.map(String)) } : {}),
    };
  }
  if (typeof body.language === 'string' || typeof body.translateHostUi === 'boolean') {
    out.locale = {
      ...(typeof body.language === 'string' ? { locale: body.language } : {}),
      ...(typeof body.translateHostUi === 'boolean' ? { translateHostUi: body.translateHostUi } : {}),
    };
  }
  if (body.translators && typeof body.translators === 'object') {
    const tr = body.translators as Record<string, unknown>;
    out.ai = {
      ...(typeof tr.thinkingEnabled === 'boolean' ? { thinkingTranslatorEnabled: tr.thinkingEnabled } : {}),
      ...(typeof tr.titleEnabled === 'boolean' ? { titleTranslatorEnabled: tr.titleEnabled } : {}),
      ...(typeof tr.intentPredictEnabled === 'boolean' ? { intentPredictorEnabled: tr.intentPredictEnabled } : {}),
      ...(typeof tr.promptEnhanceEnabled === 'boolean' ? { promptEnhancerEnabled: tr.promptEnhanceEnabled } : {}),
    };
    if (typeof tr.intentPredictEnabled === 'boolean') out.composer = { intentPredictor: tr.intentPredictEnabled };
  }
  if (body.ai && typeof body.ai === 'object') {
    const a = body.ai as Record<string, unknown>;
    const m = a.thinkingTranslatorMode;
    const mode = m === 'llm' ? 'llm' : m === 'free-edge' ? 'free-edge' : m === 'free' || m === 'free-gtx' ? 'free-gtx' : undefined;
    out.ai = {
      ...(out.ai as Record<string, unknown> | undefined),
      ...(mode ? { thinkingTranslatorMode: mode } : {}),
      ...(typeof a.defaultProviderId === 'string' || a.defaultProviderId === null ? { defaultProviderId: a.defaultProviderId } : {}),
    };
  }
  if (body.sync && typeof body.sync === 'object') out.sync = body.sync;
  if (body.configPatch && typeof body.configPatch === 'object') Object.assign(out, body.configPatch);
  return out;
}

function buildThemeConfigPatch(
  patch: Partial<ThemeParams> & {
    mode?: 'auto' | 'light' | 'dark'; applyToHost?: boolean; enabled?: boolean;
    borderBeamEnabled?: boolean; perimeterRingEnabled?: boolean; resetToNative?: boolean;
  },
): Record<string, unknown> {
  if (patch.resetToNative === true) return { theme: { resetToNative: true } };
  const params: Record<string, unknown> = {};
  if (typeof patch.hue === 'number') params.accentHue = patch.hue;
  if (typeof patch.surfaceHue === 'number') params.surfaceHue = patch.surfaceHue;
  if (typeof patch.chroma === 'number') params.accentChroma = patch.chroma;
  if (typeof patch.lightness === 'number') params.baseL = patch.lightness;
  if (typeof patch.stepDeltaL === 'number') params.stepDeltaL = patch.stepDeltaL;
  if (typeof patch.contrast === 'number') params.contrast = patch.contrast;
  if (typeof patch.surfaceChroma === 'number') params.surfaceChroma = patch.surfaceChroma;
  if (typeof patch.warmth === 'number') params.warmth = patch.warmth;
  if (typeof patch.radiusScale === 'number') params.radiusScale = patch.radiusScale;
  if (typeof patch.mode === 'string') params.mode = patch.mode;
  return {
    theme: {
      ...(typeof patch.applyToHost === 'boolean' ? { applyToHost: patch.applyToHost } : {}),
      ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
      ...(typeof patch.borderBeamEnabled === 'boolean' ? { borderBeamEnabled: patch.borderBeamEnabled } : {}),
      ...(typeof patch.perimeterRingEnabled === 'boolean' ? { perimeterRingEnabled: patch.perimeterRingEnabled } : {}),
      ...(typeof patch.preset === 'string' ? { preset: patch.preset } : {}),
      ...(typeof patch.customCssTheme === 'string' ? { customCssThemeId: patch.customCssTheme } : {}),
      ...(Object.keys(params).length ? { params } : {}),
    },
  };
}

function normalizeOfficeSpreadsheet(raw: Record<string, unknown>, sheetIndex: number): SpreadsheetPreviewResult {
  const totalRows = Number(raw.totalRows ?? 0) || 0;
  const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[][]) : [];
  const columns = Array.isArray(raw.columns) ? raw.columns.map(String) : [];
  const sheets = (Array.isArray(raw.sheets) ? raw.sheets : []).map((s) =>
    typeof s === 'string'
      ? { name: s, totalRows }
      : { name: String((s as { name?: unknown }).name ?? ''), totalRows: Number((s as { totalRows?: unknown }).totalRows ?? totalRows) },
  );
  return { ok: true, sheets, activeSheetIndex: sheetIndex, columns, rows, totalRows, matchedRows: totalRows };
}

/** CDP-RPC `StudioTransport` for Full Oasis (`/oasis`) in the Host DOM (0 HTTP fetch, 0 auth tokens). */
export function createStageRpcTransport(ctx: StageRuntimeContext, opts?: StageRpcTransportOptions): StudioTransport {
  const officeHandles = new Map<string, string>();
  let lastPrismpetDir: string | null = null;

  const rpc = async <T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> => {
    if (!ctx.bridge.rpc) throw new Error(`Stage RPC bridge unavailable for ${method}`);
    return ctx.bridge.rpc<T>(method, params);
  };
  const mutate = async <T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> => {
    const res = await rpc<T>(method, params);
    opts?.onMutated?.();
    return res;
  };
  const stage = (patch: OasisConfigPatch, method = 'settings.patch', params: Record<string, unknown> = patch) => {
    if (!ctx.syncPartial) return mutate(method, params);
    return writeStageSettings(ctx, patch, () => mutate(method, params));
  };
  const workspaceRoot = (): string =>
    ctx.getState().git?.repoRoot || ctx.getState().activeConversation?.workspacePath || '/';

  return {
    hostManagedStageWrites: typeof ctx.syncPartial === 'function',
    async getSnapshot(): Promise<StudioSnapshot> {
      const snap = await rpc<StudioSnapshot>('studio.getSnapshot', {});
      lastPrismpetDir = snap?.prismpetDefaultDir ?? lastPrismpetDir;
      return {
        ...snap,
        hostAppearance: {
          isDark: ctx.isDark(),
          vars: snap?.hostAppearance?.vars ?? {},
          ...(snap?.hostAppearance?.lang ? { lang: snap.hostAppearance.lang } : {}),
        },
      };
    },
    setScene: (scene) => stage(SCENE_DEFAULTS[scene], 'settings.setScene', { scene }),
    setMuted: (muted) => stage({ sensory: { muted } }, 'sensory.setMuted', { muted }),
    setVoice: (voice) => stage({ sensory: { acousticEngine: voice === 'grand' ? 'native-grand' : voice } }),
    setCurrency: (currency) => stage({ telemetry: { currency: currency as NonNullable<OasisConfigPatch['telemetry']>['currency'] } }),
    setLanguage: (language, translateHostUi) =>
      stage({ locale: { locale: language as NonNullable<OasisConfigPatch['locale']>['locale'], ...(translateHostUi !== undefined ? { translateHostUi } : {}) } }),
    setHudShowCache: (hudShowCache) => stage({ telemetry: { hudShowCache } }),
    setHudShowExportMd: (hudShowExportMd) => stage({ telemetry: { hudShowExportMd } }),
    setHudShowCompactButton: (hudShowCompactButton) => stage({ telemetry: { hudShowCompactButton } }),
    getDiagnostics: (dOpts?: { limit?: number; category?: DiagnosticCategory }) =>
      rpc<DiagnosticsSnapshot>('telemetry.getDiagnostics', dOpts ? { ...dOpts } : {}),
    setSensory: (patch) => stage(buildSensoryConfigPatch(patch)),
    updateSettings: (patch) => {
      const settings = buildSettingsConfigPatch(patch);
      return !patch.configPatch && Object.keys(settings).every((k) => k === 'sensory' || k === 'theme')
        ? stage(settings) : mutate('settings.patch', settings);
    },
    pushWorkspaces: async () => ({ ok: true }),

    updateTheme: (patch) => {
      const cfgPatch = buildThemeConfigPatch(patch);
      return stage(cfgPatch as OasisConfigPatch, 'settings.patch', cfgPatch);
    },
    async getCustomCss(id?: string) {
      const themeId = id || ctx.getState().config.theme.customCssThemeId || 'default';
      const res = await rpc<{ themes?: Array<{ id: string; name: string }>; css?: string }>('theme.listCustomCss', { id: themeId });
      return { ok: true, themeId, css: res?.css ?? ctx.getState().customCss ?? '', themes: (res?.themes ?? []).map((t) => ({ id: t.id, name: t.name })) };
    },
    saveCustomCss: (themeId, css) => mutate('theme.saveCustomCss', { id: themeId, css }),
    async resetCustomCss(themeId) {
      const read = () => rpc<{ css?: string; builtin?: boolean }>('theme.listCustomCss', { id: themeId });
      // Older daemons silently ignore reset and would write the empty CSS verbatim.
      if (typeof (await read()).builtin !== 'boolean') throw new Error(ctx.t('oasis.atelier.resetFailed'));
      const result = await mutate<{ ok: boolean; css?: string }>('theme.saveCustomCss', { id: themeId, css: '', reset: true });
      if (!result.ok) throw new Error(ctx.t('oasis.atelier.resetFailed'));
      const css = result.css ?? (await read()).css;
      return { ok: true, css };
    },
    deleteCustomCss: (themeId) => mutate('theme.deleteCustomCss', { id: themeId }),

    togglePack: (id, enabled) => mutate('packs.toggle', { id, enabled }),
    async importPrismPet(sourcePath?: string) {
      const res = await mutate<{ id?: string }>('packs.importPrismpet', { sourceDir: sourcePath?.trim() || lastPrismpetDir || '.' });
      return { ok: true, packId: res?.id ?? 'prismpet', speciesCount: 1, propsImported: 0, totalSpritesCopied: 0 };
    },
    listRules: async () => ({ ok: true, rules: (await rpc<{ rules?: RuleEntry[] }>('rules.list', {}))?.rules ?? [] }),
    saveRules: (rules) => mutate('rules.save', { rules }),

    captureAccount: (label, email) =>
      mutate<{ ok?: boolean; error?: string }>('accounts.captureCurrent', { ...(label ? { label } : {}), ...(email ? { email } : {}) }),
    switchAccount: (id) => mutate<{ ok?: boolean; deferred?: boolean; message?: string; error?: string }>('accounts.switch', { accountId: id }),
    deleteAccount: (id) => mutate('accounts.remove', { accountId: id }),
    async updateAccountConfig(cfg) {
      const res = await mutate('accounts.setAutoSwitch', {
        enabled: Boolean(cfg.autoSwitchEnabled),
        ...(cfg.autoSwitchThresholdPct !== undefined ? { thresholdPct: Math.max(1, Math.min(50, Math.round(cfg.autoSwitchThresholdPct))) } : {}),
      });
      if (cfg.cooldownSec !== undefined) await mutate('settings.patch', { accounts: { cooldownSec: cfg.cooldownSec } });
      return res;
    },

    saveProxy: (proxy) => mutate('proxy.setConfig', parseProxyPatch(proxy)),
    probeProxy: (url: string, pOpts?: { username?: string; password?: string; targetUrl?: string }) =>
      rpc('proxy.probe', { ...(url?.trim() ? { proxyUrl: url.trim() } : {}), ...pOpts }),
    detectSystemProxy: async () => ({
      ok: true,
      data: await rpc('proxy.detectSystem', {}),
    }),

    runSync: (target) => mutate<{ ok: boolean; summary?: string }>('sync.run', { target }),
    setWebdavPassword: (password) => mutate<{ ok: boolean; hasPassword?: boolean; error?: string }>('sync.webdavSetPassword', { password }),
    previewWebdavRestore: () => rpc('sync.webdavPreview', {}),
    applyWebdavRestore: (token) => mutate<{ ok: boolean; error?: string }>('sync.webdavApply', { token }),
    importUsage: (source) => mutate<{ ok: boolean; peers?: number; records?: number; error?: string }>('sync.usageImport', source ? { source } : {}),

    saveAiProvider: (p) =>
      mutate('ai.saveProvider', {
        id: p.id, name: p.name, protocol: p.protocol, baseUrl: p.baseUrl, model: p.model,
        hasApiKey: Boolean(p.apiKey), ...(p.apiKey ? { apiKey: p.apiKey } : {}),
      }),
    deleteAiProvider: (id) => mutate('ai.deleteProvider', { id }),
    updateTranslators: (tr) =>
      mutate('settings.patch', {
        ai: {
          thinkingTranslatorEnabled: tr.thinkingEnabled, titleTranslatorEnabled: tr.titleEnabled,
          intentPredictorEnabled: tr.intentPredictEnabled, promptEnhancerEnabled: tr.promptEnhanceEnabled,
        },
        composer: { intentPredictor: tr.intentPredictEnabled },
      }),
    async runExternalWorker(backend, prompt, cwd) {
      const w = await mutate<{ id?: string; status?: string }>('external.workerRun', { backend, prompt, ...(cwd ? { cwd } : {}) });
      return { ok: Boolean(w?.id), worker: w?.id ? { id: w.id, status: w.status ?? 'running' } : undefined };
    },
    cancelExternalWorker: (workerId) => mutate('external.cancelWorker', { workerId }),

    async listOfficeFiles() {
      const res = await rpc<{ ok?: boolean; files?: string[]; error?: string }>('preview.officeList', {});
      const files = (res?.files ?? []).map((p) => ({
        path: p, name: p.split(/[\\/]/).pop() || p,
        kind: p.toLowerCase().endsWith('.docx') ? 'docx' : 'spreadsheet', sizeBytes: 0,
      }));
      return { ok: res?.ok !== false, files, ...(res?.error ? { error: res.error } : {}) };
    },
    async previewSpreadsheet(filePath: string, pOpts?: string | SpreadsheetPreviewOpts) {
      const norm = typeof pOpts === 'string' ? { query: pOpts } : (pOpts ?? {});
      const sheetIdx = norm.sheetIndex ?? 0;
      const offset = norm.rowOffset ?? 0;
      const limit = norm.rowLimit ?? 60;
      const query = norm.query ?? '';
      let handleId = officeHandles.get(filePath);
      if (!handleId) {
        const opened = await rpc<Record<string, unknown>>('preview.officeOpen', { filePath, workspaceRoot: workspaceRoot() });
        handleId = typeof opened.handleId === 'string' ? opened.handleId : '';
        if (handleId) officeHandles.set(filePath, handleId);
        if (!query && sheetIdx === 0 && offset === 0) return normalizeOfficeSpreadsheet(opened, 0);
      }
      const page = await rpc<Record<string, unknown>>('preview.officePage', {
        handleId, sheet: String(sheetIdx), offset, limit, ...(query ? { query } : {}),
      });
      return normalizeOfficeSpreadsheet(page, sheetIdx);
    },
    async previewDocx(filePath: string) {
      const r = await rpc<{ paragraphs?: string[]; sizeBytes?: number }>('preview.officeOpen', { filePath, workspaceRoot: workspaceRoot() });
      return { ok: true, textPreview: Array.isArray(r.paragraphs) ? r.paragraphs.join('\n\n') : '', sizeBytes: Number(r.sizeBytes ?? 0) };
    },
    async registerLocalHtml(filePath: string) { const r = await rpc<{ url?: string; token?: string }>('preview.localHtmlRegister', { filePath, workspaceRoot: workspaceRoot() }); return { ok: Boolean(r?.url), url: r?.url, token: r?.token }; },
    revokeHtmlPreview: (token) => rpc<{ ok: boolean }>('preview.localHtmlRevoke', { token }),
    refreshQuota: async () => ({ ok: true, quota: await mutate('telemetry.getQuota', { forceRefresh: true }) }),
    getVersionInfo: () => rpc<StudioVersionInfo>('system.getVersionInfo', {}),
    checkUpdate: (opts) => rpc<StudioVersionInfo>('system.getVersionInfo', { force: true, ...(opts ?? {}) }),
    applyUpdate: (opts) => rpc<{ ok: boolean; status?: string; targetVersion?: string; message?: string; error?: string }>('runtime.applyUpdate', opts ?? {}),
    async relaunch() { const r = await rpc<{ ok?: boolean; message?: string; error?: string }>('system.relaunch', {}); return { ok: Boolean(r?.ok), scheduled: Boolean(r?.ok), reason: r?.error ?? r?.message }; },
    async callRpc<T = unknown>(method: string, params: Record<string, unknown> = {}) {
      try { return { ok: true, data: await rpc<T>(method, params) }; } catch (err) { return { ok: false, error: { message: err instanceof Error ? err.message : String(err) } }; }
    },
    async openFullOasis(section?: string) {
      const data = await rpc<{ ok?: boolean; opened?: boolean; targetId?: string | null; reason?: string }>('stage.emit', {
        event: 'openStudio', payload: { route: '/oasis', ...(section ? { section } : {}) },
      });
      return { ok: Boolean(data?.ok ?? true), data };
    },
    compact: (conversationId) => rpc('session.compact', conversationId ? { conversationId } : {}),
  };
}
