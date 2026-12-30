import type { DiagnosticCategory, DiagnosticsSnapshot, OasisConfigPatch } from '@agy-oasis/protocol';
import type {
  RuleEntry,
  SpreadsheetPreviewOpts,
  StudioSnapshot,
  StudioTransport,
  StudioVersionInfo,
} from '@agy-oasis/studio-ui/chrome';
import { SCENE_DEFAULTS, writeStageSettings } from '../state-helpers.js';
import type { StageRuntimeContext } from '../types.js';
import {
  buildSensoryConfigPatch,
  buildSettingsConfigPatch,
  buildThemeConfigPatch,
  normalizeOfficeSpreadsheet,
  parseProxyPatch,
} from './stage-rpc-patches.js';

export interface StageRpcTransportOptions {
  onMutated?: () => void;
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
    isRpcTransport: true,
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
      const keys = Object.keys(settings);
      return !patch.configPatch && keys.length > 0 && keys.every((k) => k === 'sensory' || k === 'theme' || k === 'telemetry' || k === 'locale' || k === 'desktopPet')
        ? stage(settings) : mutate('settings.patch', settings);
    },
    pushWorkspaces: async () => ({ ok: true }),

    updateTheme: (patch) => {
      const cfgPatch = buildThemeConfigPatch(patch, ctx.getState?.().config.theme.preset);
      return stage(cfgPatch as OasisConfigPatch, 'settings.patch', cfgPatch);
    },
    discoverFonts: () => rpc('theme.discoverFonts', {}),
    async getCustomCss(id?: string) {
      const themeId = id || ctx.getState().config.theme.customCssThemeId || 'default';
      const res = await rpc<{ themes?: Array<{ id: string; name: string }>; css?: string }>('theme.listCustomCss', { id: themeId });
      return { ok: true, themeId, css: res?.css ?? ctx.getState().customCss ?? '', themes: (res?.themes ?? []).map((t) => ({ id: t.id, name: t.name })) };
    },
    saveCustomCss: (themeId, css, name) => mutate('theme.saveCustomCss', { id: themeId, css, ...(name !== undefined ? { name } : {}) }),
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
      const src = sourcePath?.trim() || lastPrismpetDir || undefined;
      const res = await mutate<{ id?: string; speciesCount?: number; propsImported?: number; totalSpritesCopied?: number }>('packs.importPrismpet', src ? { sourceDir: src } : {});
      return {
        ok: true,
        packId: res?.id ?? 'prismpet',
        speciesCount: typeof res?.speciesCount === 'number' ? res.speciesCount : 1,
        propsImported: typeof res?.propsImported === 'number' ? res.propsImported : 0,
        totalSpritesCopied: typeof res?.totalSpritesCopied === 'number' ? res.totalSpritesCopied : 0,
      };
    },
    listRules: async () => ({ ok: true, rules: (await rpc<{ rules?: RuleEntry[] }>('rules.list', {}))?.rules ?? [] }),
    saveRules: (rules) => mutate('rules.save', { rules }),

    captureAccount: (label, email) =>
      mutate<{ ok?: boolean; error?: string }>('accounts.captureCurrent', { ...(label ? { label } : {}), ...(email ? { email } : {}) }),
    switchAccount: (id) => mutate<{ ok?: boolean; deferred?: boolean; message?: string; error?: string }>('accounts.switch', { accountId: id }),
    deleteAccount: (id) => mutate('accounts.remove', { accountId: id }),
    async updateAccountConfig(cfg) {
      if (cfg.autoSwitchEnabled !== undefined) {
        const res = await mutate('accounts.setAutoSwitch', {
          enabled: Boolean(cfg.autoSwitchEnabled),
          ...(cfg.autoSwitchThresholdPct !== undefined
            ? { thresholdPct: Math.max(1, Math.min(50, Math.round(cfg.autoSwitchThresholdPct))) }
            : {}),
        });
        if (cfg.cooldownSec !== undefined) {
          await mutate('settings.patch', { accounts: { cooldownSec: Math.max(30, Math.round(cfg.cooldownSec)) } });
        }
        return res;
      }
      const patch: Record<string, unknown> = {};
      if (cfg.autoSwitchThresholdPct !== undefined) patch.autoSwitchThresholdPct = Math.max(1, Math.min(50, Math.round(cfg.autoSwitchThresholdPct)));
      if (cfg.cooldownSec !== undefined) patch.cooldownSec = Math.max(30, Math.round(cfg.cooldownSec));
      if (!Object.keys(patch).length) return { ok: true };
      return mutate('settings.patch', { accounts: patch });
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
      const openHandle = async () => {
        const opened = await rpc<Record<string, unknown>>('preview.officeOpen', { filePath, workspaceRoot: workspaceRoot() });
        const id = typeof opened.handleId === 'string' ? opened.handleId : '';
        if (id) officeHandles.set(filePath, id);
        return { opened, id };
      };
      let handleId = officeHandles.get(filePath);
      if (!handleId) {
        const { opened, id } = await openHandle();
        handleId = id;
        if (!query && sheetIdx === 0 && offset === 0) return normalizeOfficeSpreadsheet(opened, 0);
      }
      const readPage = (id: string) => rpc<Record<string, unknown>>('preview.officePage', {
        handleId: id, sheet: String(sheetIdx), offset, limit, ...(query ? { query } : {}),
      });
      try {
        return normalizeOfficeSpreadsheet(await readPage(handleId), sheetIdx);
      } catch (err) {
        if (!/Unknown office preview handle/i.test(err instanceof Error ? err.message : String(err))) throw err;
        officeHandles.delete(filePath);
        const { opened, id } = await openHandle();
        if (!id || (!query && sheetIdx === 0 && offset === 0)) return normalizeOfficeSpreadsheet(opened, sheetIdx);
        return normalizeOfficeSpreadsheet(await readPage(id), sheetIdx);
      }
    },
    async previewDocx(filePath: string) {
      const r = await rpc<{ paragraphs?: string[]; sizeBytes?: number }>('preview.officeOpen', { filePath, workspaceRoot: workspaceRoot() });
      return { ok: true, textPreview: Array.isArray(r.paragraphs) ? r.paragraphs.join('\n\n') : '', sizeBytes: Number(r.sizeBytes ?? 0) };
    },
    async registerLocalHtml(filePath: string) {
      const r = await rpc<{ url?: string; token?: string }>('preview.localHtmlRegister', { filePath, workspaceRoot: workspaceRoot() });
      const valid = Boolean(r?.url && !/127\.0\.0\.1:0\b/.test(r.url));
      return { ok: valid, url: valid ? r?.url : undefined, token: valid ? r?.token : undefined };
    },
    revokeHtmlPreview: (token) => rpc<{ ok: boolean }>('preview.localHtmlRevoke', { token }),
    refreshQuota: async () => ({ ok: true, quota: await mutate('telemetry.getQuota', { forceRefresh: true }) }),
    getVersionInfo: () => rpc<StudioVersionInfo>('system.getVersionInfo', {}),
    checkUpdate: (opts) => rpc<StudioVersionInfo>('system.getVersionInfo', { force: true, ...(opts ?? {}) }),
    applyUpdate: (opts) => rpc<{ ok: boolean; status?: string; targetVersion?: string; message?: string; error?: string }>('runtime.applyUpdate', opts ?? {}),
    async relaunch() { const r = await rpc<{ ok?: boolean; message?: string; error?: string }>('system.relaunch', {}); return { ok: Boolean(r?.ok), scheduled: Boolean(r?.ok), reason: r?.error ?? r?.message }; },
    sendPetEvent: (payload) => rpc<{ ok: boolean; handled?: boolean; kind?: string; quip?: string; error?: string }>('pet.event', { ...payload }),
    importCustomPet: (payload) => mutate('pet.importCustom', { ...payload }),
    deleteCustomPet: (id) => mutate('pet.deleteCustom', { id }),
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
    searchHistory: (query, limit = 8) => rpc('session.searchHistory', { query, limit }),
  };
}
