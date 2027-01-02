import type { OasisConfig } from '@agy-oasis/protocol';
import type { SessionLiveSpeed } from './session-speed.js';
import {
  compileFromThemeConfig, compileStandaloneTypographyCss, typographyOptionsFromParams,
} from '@agy-oasis/theme-engine/node.js';

export interface StageSyncPayload {
  config: OasisConfig;
  activeConversation?: unknown;
  quota?: unknown;
  market?: unknown;
  git?: unknown;
  overview?: unknown;
  focus?: unknown;
  speedHistory?: number[];
  cacheHistory?: number[];
  liveSpeed?: SessionLiveSpeed | null;
  sidebarStates?: Record<string, { state: 'running' | 'waiting' | 'idle'; createdAt?: number; updatedAt?: number }>;
  entityPack?: unknown;
  entitySpriteUris?: Record<string, Record<string, string>> | null;
  desktopPetArt?: Readonly<Record<string, string>> | null;
  desktopPetPoses?: Readonly<Record<string, Readonly<Record<string, string>>>> | null;
  externalWorkers?: Array<{ id: string; backend: string; status: string; label?: string; prompt?: string }>;
  customCss?: string;
  isScreenMirrored?: boolean;
}

export function resolveStageRpcTimeoutMs(method: string): number {
  if (method.startsWith('external.')) return 620_000;
  if (method === 'runtime.applyUpdate') return 130_000;
  if (method.startsWith('ai.')) return 95_000;
  if (method.startsWith('sync.')) return 65_000;
  if (method === 'runtime.ping') return 20_000;
  return 25_000;
}

/**
 * Wraps the compiled browser `stage-ui.js` IIFE bundle with the surrogate-pair-safe
 * chunked CDP RPC bridge (`__agyOasisHost` / `__agyOasisReceive` / `__agyOasisReceiveChunk`),
 * method-aware RPC timeout, chunk-abort rejection, restart-safe teardown-before-mount, and callable
 * `bridge.nativeAudioRelay`, then mounts `AgyOasisStage.mountOasisStage`.
 */
export function buildStageInjectionSource(
  stageBundleCode: string,
  initialState: StageSyncPayload,
  stageToken?: string,
  pluginDirName?: string,
): string {
  if (!stageBundleCode.trim()) return '';
  const stateJson = JSON.stringify(initialState);
  const tokenStmt = stageToken ? `globalThis.__OasisStageToken = ${JSON.stringify(stageToken)};` : '';
  const dirStmt = pluginDirName ? `globalThis.__OasisPluginDirName = ${JSON.stringify(pluginDirName)};` : '';
  return `(function(){
  try { globalThis.__agyOasisDisposeRpc?.(); } catch {}
  if (globalThis.__OasisStage) {
    try { globalThis.__OasisStage.teardownAll && globalThis.__OasisStage.teardownAll(); } catch {}
    try { delete globalThis.__OasisStage; } catch {}
  }
  try { delete globalThis.OasisStudio; delete globalThis.__OasisStudioToken; } catch {}
  ${tokenStmt}
  ${dirStmt}
  const pending = new Map();
  const chunkBufs = new Map();
  // The renderer may survive reinjection, including delayed replies from the old bridge.
  const generation = (globalThis.__agyOasisRpcGeneration || 0) + 1;
  globalThis.__agyOasisRpcGeneration = generation;
  let seq = 1;
  const disposeRpc = () => {
    if (globalThis.__agyOasisDisposeRpc !== disposeRpc) return;
    delete globalThis.__agyOasisDisposeRpc;
    delete globalThis.__agyOasisReceive;
    delete globalThis.__agyOasisReceiveChunk;
    for (const entry of pending.values()) {
      if (entry.timer != null && typeof clearTimeout === 'function') clearTimeout(entry.timer);
      entry.reject(new Error('Oasis RPC bridge disposed'));
    }
    pending.clear();
    chunkBufs.clear();
  };
  globalThis.__agyOasisDisposeRpc = disposeRpc;
  globalThis.__agyOasisReceive = (id, reply) => {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    chunkBufs.delete(id);
    if (entry.timer != null && typeof clearTimeout === 'function') clearTimeout(entry.timer);
    if (reply && reply.ok === false) entry.reject(new Error(reply.error || 'RPC error'));
    else entry.resolve(reply && 'data' in reply ? reply.data : reply);
  };
  globalThis.__agyOasisReceiveChunk = (id, idx, total, chunk) => {
    if (!pending.has(id)) return 'abort';
    if (idx < 0) {
      chunkBufs.delete(id);
      globalThis.__agyOasisReceive(id, { ok: false, error: 'Chunked reply aborted' });
      return;
    }
    let state = chunkBufs.get(id);
    if (!state || state.total !== total) {
      state = { total, received: 0, parts: new Array(total) };
      chunkBufs.set(id, state);
    }
    if (idx >= 0 && idx < total && typeof state.parts[idx] !== 'string') {
      state.parts[idx] = String(chunk);
      state.received += 1;
    }
    if (state.received === state.total && state.parts.every((p) => typeof p === 'string')) {
      chunkBufs.delete(id);
      try { globalThis.__agyOasisReceive(id, JSON.parse(state.parts.join(''))); }
      catch (e) { globalThis.__agyOasisReceive(id, { ok: false, error: String(e) }); }
    }
  };
  const timeoutForMethod = (m) => {
    const s = String(m || '');
    if (s.startsWith('external.')) return 620000;
    if (s === 'runtime.applyUpdate') return 130000;
    if (s.startsWith('ai.')) return 95000;
    if (s.startsWith('sync.')) return 65000;
    if (s === 'runtime.ping') return 20000;
    return 25000;
  };
  const sendRpc = (method, params) => new Promise((resolve, reject) => {
    if (globalThis.__agyOasisDisposeRpc !== disposeRpc) {
      reject(new Error('Oasis RPC bridge disposed'));
      return;
    }
    if (typeof globalThis.__agyOasisHost !== 'function') {
      reject(new Error('Oasis host binding unavailable'));
      return;
    }
    const id = generation + ':' + seq++;
    const timer = typeof setTimeout === 'function' ? setTimeout(() => {
      if (!pending.delete(id)) return;
      chunkBufs.delete(id);
      reject(new Error('RPC timeout: ' + method));
    }, timeoutForMethod(method)) : null;
    pending.set(id, { resolve, reject, timer });
    try { globalThis.__agyOasisHost(JSON.stringify({ id, method, params: params || {} })); }
    catch (err) {
      pending.delete(id);
      if (timer != null && typeof clearTimeout === 'function') clearTimeout(timer);
      reject(err);
    }
  });
  const nativeAudioRelay = (payload) => {
    if (!payload || !Array.isArray(payload.notes) || !payload.notes.length) return;
    const params = { notes: payload.notes };
    if (typeof payload.volume === 'number') params.volume = payload.volume;
    void sendRpc('sensory.pianoNotes', params).catch(() => {});
  };
  nativeAudioRelay.sendPianoNotes = (notes, volume) => nativeAudioRelay({ type: 'pianoNotes', notes, volume });
  const bridge = {
    rpc: sendRpc,
    emit(payload) {
      if (globalThis.__agyOasisDisposeRpc !== disposeRpc) return;
      const event = String(payload?.event || payload?.type || 'event');
      if (event === 'officePreviewPage' && payload && payload.data) {
        try { globalThis.__OasisStage?.sync?.({ officePreview: payload.data }); } catch {}
      }
      void sendRpc('stage.emit', { event, payload: payload || {} }).catch(() => {});
    },
    nativeAudioRelay,
    openStudio() {
      void sendRpc('stage.emit', { event: 'openStudio', payload: { route: '/oasis' } }).catch(() => {});
    },
    onParkToSidecar(slot, reason) {
      void sendRpc('stage.emit', { event: 'parkToSidecar', payload: { slot, reason } }).catch(() => {});
    }
  };
${stageBundleCode}
  const stageApi = typeof AgyOasisStage !== 'undefined' ? AgyOasisStage : globalThis.AgyOasisStage;
  try { delete globalThis.__OasisStageError; } catch {}
  if (stageApi && typeof stageApi.mountOasisStage === 'function') {
    globalThis.AgyOasisStage = stageApi;
    try {
      stageApi.mountOasisStage(${stateJson}, bridge);
    } catch (err) {
      const msg = String((err && err.stack) || err);
      globalThis.__OasisStageError = msg;
      void sendRpc('stage.emit', { event: 'stageMountError', payload: { error: msg.slice(0, 600) } }).catch(() => {});
    }
  } else {
    const msg = 'AgyOasisStage.mountOasisStage unavailable after bundle evaluation';
    globalThis.__OasisStageError = msg;
    void sendRpc('stage.emit', { event: 'stageMountError', payload: { error: msg } }).catch(() => {});
  }
  return globalThis.__OasisStageError || null;
})();`;
}

/**
 * Lightweight injection for Swarm renderer windows: strictly gated on `config.theme.applyToHost`.
 * When `applyToHost` is false (default), returns a tiny cleanup IIFE removing `#agy-oasis-swarm-theme`
 * so ZERO host CSS is injected.
 */
export function buildSwarmInjectionSource(
  config: OasisConfig,
  customCss = '',
  systemMode: 'dark' | 'light' = 'dark',
): string {
  const standaloneTypo = !config.theme.applyToHost && Boolean(config.theme.applyTypographyToHost);
  if (!config.theme.applyToHost && !standaloneTypo) {
    return `(function(){
  try { const n = document.getElementById('agy-oasis-swarm-theme'); if (n) n.remove(); } catch {}
  try {
    const h = document.documentElement;
    if (h && typeof h.removeAttribute === 'function') { h.removeAttribute('data-oasis-theme'); h.removeAttribute('data-oasis-scheme'); h.removeAttribute('data-oasis-cards'); h.removeAttribute('data-oasis-compact'); h.removeAttribute('data-oasis-typography'); }
  } catch {}
  try { delete globalThis.__agyOasisTheme; } catch {}
})();`;
  }
  const compiled = standaloneTypo ? null : compileFromThemeConfig(config.theme, { systemMode, customCss });
  const fullCss = standaloneTypo
    ? compileStandaloneTypographyCss(typographyOptionsFromParams(config.theme.params))
    : compiled!.css;
  const preset = JSON.stringify(config.theme.preset);
  const scheme = JSON.stringify(compiled ? compiled.tokens.mode : systemMode);
  const compact = !standaloneTypo && config.theme.params.compactLayout ? '1' : '';
  return `(function(){
  const id = 'agy-oasis-swarm-theme';
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    const host = document.head || document.documentElement;
    if (host) host.appendChild(el);
  }
  const nextCss = ${JSON.stringify(fullCss)};
  if (el.textContent !== nextCss) el.textContent = nextCss;
  const h = document.documentElement;
  if (h && typeof h.setAttribute === 'function') {
    const hasGet = typeof h.getAttribute === 'function';
    const delA = (k) => { if (typeof h.removeAttribute === 'function' && (!hasGet || h.getAttribute(k) !== null)) h.removeAttribute(k); };
    if (${JSON.stringify(standaloneTypo)}) {
      delA('data-oasis-theme'); delA('data-oasis-scheme'); delA('data-oasis-cards'); delA('data-oasis-compact');
      if (!hasGet || h.getAttribute('data-oasis-typography') !== '1') h.setAttribute('data-oasis-typography', '1');
    } else {
      delA('data-oasis-typography');
      if (!hasGet || h.getAttribute('data-oasis-theme') !== ${preset}) h.setAttribute('data-oasis-theme', ${preset});
      if (!hasGet || h.getAttribute('data-oasis-scheme') !== ${scheme}) h.setAttribute('data-oasis-scheme', ${scheme});
      if (!hasGet || h.getAttribute('data-oasis-cards') !== '1') h.setAttribute('data-oasis-cards', '1');
      if (${JSON.stringify(compact)}) { if (!hasGet || h.getAttribute('data-oasis-compact') !== '1') h.setAttribute('data-oasis-compact', '1'); }
      else delA('data-oasis-compact');
    }
  }
  globalThis.__agyOasisTheme = {
    dispose() {
      const n = document.getElementById(id); if (n) n.remove();
      const r = document.documentElement;
      if (r && typeof r.removeAttribute === 'function') { r.removeAttribute('data-oasis-theme'); r.removeAttribute('data-oasis-scheme'); r.removeAttribute('data-oasis-cards'); r.removeAttribute('data-oasis-compact'); r.removeAttribute('data-oasis-typography'); }
    }
  };
})();`;
}

export function buildStageSyncExpression(partialState: Partial<StageSyncPayload>): string {
  return `(() => { try { if (!globalThis.__OasisStage?.sync) return false; globalThis.__OasisStage?.sync?.(${JSON.stringify(partialState)}); return true; } catch { return false; } })()`;
}

export function buildHookMoodExpression(mood: string, caption?: string): string {
  return `(() => { try { globalThis.__OasisStage?.dispatchHookMood?.(${JSON.stringify(mood)}, ${JSON.stringify(caption ?? '')}); } catch {} })()`;
}
