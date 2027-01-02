import type {
  DiagnosticCategory,
  DiagnosticsSnapshot,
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
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  buildAuthedUrl,
  extractSidecarToken,
  resolveSidecarUrl,
  studioFetch,
} from './sidecar-url.js';
import { registerDefaultStudioTransport } from './studio-context.js';
export { CURRENCIES, createDefaultSnapshot } from './default-snapshot.js';
export { buildAuthedUrl, extractSidecarToken, resolveSidecarUrl, studioFetch };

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

async function httpError(res: Response, fallback: string): Promise<Error & { status?: number }> {
  const err = new Error(await parseErrorMessage(res, fallback)) as Error & { status?: number };
  err.status = res.status;
  return err;
}

export async function fetchStudioSnapshot(): Promise<StudioSnapshot> {
  const res = await studioFetch('/api/snapshot', {}, 8_000);
  if (!res.ok) throw await httpError(res, `Snapshot fetch failed (${res.status})`);
  return (await res.json()) as StudioSnapshot;
}

export async function fetchStudioSnapshotConditional(etag?: string, signal?: AbortSignal): Promise<
  { unchanged: true; etag: string } | { unchanged: false; etag: string; snapshot: StudioSnapshot }
> {
  const init: RequestInit = { signal };
  if (etag) init.headers = { 'If-None-Match': etag };
  const res = await studioFetch('/api/snapshot', init, 8_000);
  const nextEtag = typeof res.headers?.get === 'function' ? (res.headers.get('etag') ?? etag ?? '') : (etag ?? '');
  if (res.status === 304) return { unchanged: true, etag: nextEtag };
  if (!res.ok) throw await httpError(res, `Snapshot fetch failed (${res.status})`);
  return { unchanged: false, etag: nextEtag, snapshot: (await res.json()) as StudioSnapshot };
}

export async function postApi<T = Record<string, unknown>>(path: string, body: unknown = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS): Promise<T> {
  const res = await studioFetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }, timeoutMs);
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

    updateTheme: (patch: Partial<ThemeParams> & { mode?: 'auto' | 'light' | 'dark'; applyToHost?: boolean; applyTypographyToHost?: boolean; enabled?: boolean; borderBeamEnabled?: boolean; perimeterRingEnabled?: boolean; resetToNative?: boolean }) =>
      postApi('/api/theme', patch),
    discoverFonts: () => getApi('/api/fonts'),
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

    runSync: (target) => postApi('/api/sync/run', { target }, 60_000),
    setWebdavPassword: (password: string) => postApi('/api/sync/webdav-password', { password }),
    previewWebdavRestore: () => postApi('/api/sync/webdav-preview', {}, 30_000),
    applyWebdavRestore: (token: string) => postApi('/api/sync/webdav-apply', { token }, 60_000),
    importUsage: (source?: string) => postApi('/api/sync/usage-import', source ? { source } : {}, 30_000),

    saveAiProvider: (provider) => postApi('/api/ai/providers', provider),
    deleteAiProvider: (id: string) => deleteApi(`/api/ai/providers/${encodeURIComponent(id)}`),
    updateTranslators: (translators) => postApi('/api/settings', { translators }),
    runExternalWorker: (backend: string, prompt: string, cwd?: string) => postApi('/api/external/run', { backend, prompt, cwd }, 60_000),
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
    applyUpdate: (opts) => postApi('/api/update/apply', opts ?? {}, 130_000),
    relaunch: () => postApi('/api/relaunch', {}),
    sendPetEvent: (payload) => postApi('/api/pet/event', payload),
    importCustomPet: (payload) => postApi('/api/pet/custom/import', payload),
    deleteCustomPet: (id) => deleteApi(`/api/pet/custom/${encodeURIComponent(id)}`),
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
    searchHistory: async (query: string, limit = 8) => {
      const res = await postApi<{ ok: boolean; data?: { hits?: Array<{ conversationId: string; kind: string; sourcePath?: string; snippet: string; matchCount: number; mtimeMs: number; stepIndex?: number }> } }>(
        '/api/rpc', { method: 'session.searchHistory', params: { query, limit } },
      );
      return { hits: res?.data?.hits ?? [] };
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

registerDefaultStudioTransport(getStudioTransport);

export const studioApi: StudioTransport = createStudioApiProxy(getStudioTransport);

export { subscribeStudioStream } from './studio-stream.js';
