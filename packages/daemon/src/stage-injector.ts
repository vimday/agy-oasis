import type { OasisConfig } from '@agy-oasis/protocol';
import { compileFromThemeConfig } from '@agy-oasis/theme-engine/node.js';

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
  if (method === 'runtime.ping') return 20_000;
  return 25_000;
}

/**
 * Wraps the compiled browser `stage-ui.js` IIFE bundle with the surrogate-pair-safe
 * chunked CDP RPC bridge (`__agyOasisHost` / `__agyOasisReceive` / `__agyOasisReceiveChunk`),
 * method-aware RPC timeout, chunk-abort rejection, restart-safe teardown-before-mount, and callable
 * `bridge.nativeAudioRelay`, then mounts `AgyOasisStage.mountOasisStage`.
 */
export function buildStageInjectionSource(stageBundleCode: string, initialState: StageSyncPayload): string {
  if (!stageBundleCode.trim()) return '';
  const stateJson = JSON.stringify(initialState);
  return `(function(){
  if (globalThis.__OasisStage) {
    try { globalThis.__OasisStage.teardownAll && globalThis.__OasisStage.teardownAll(); } catch {}
    try { delete globalThis.__OasisStage; } catch {}
  }
  const pending = new Map();
  const chunkBufs = new Map();
  let seq = 1;
  globalThis.__agyOasisReceive = (id, reply) => {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    if (entry.timer && typeof clearTimeout === 'function') clearTimeout(entry.timer);
    if (reply && reply.ok === false) entry.reject(new Error(reply.error || 'RPC error'));
    else entry.resolve(reply && 'data' in reply ? reply.data : reply);
  };
  globalThis.__agyOasisReceiveChunk = (id, idx, total, chunk) => {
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
    if (s === 'runtime.ping') return 20000;
    return 25000;
  };
  const sendRpc = (method, params) => new Promise((resolve, reject) => {
    if (typeof globalThis.__agyOasisHost !== 'function') {
      reject(new Error('Oasis host binding unavailable'));
      return;
    }
    const id = seq++;
    const timer = typeof setTimeout === 'function' ? setTimeout(() => {
      if (!pending.delete(id)) return;
      chunkBufs.delete(id);
      reject(new Error('RPC timeout: ' + method));
    }, timeoutForMethod(method)) : null;
    pending.set(id, { resolve, reject, timer });
    try { globalThis.__agyOasisHost(JSON.stringify({ id, method, params: params || {} })); }
    catch (err) {
      pending.delete(id);
      if (timer && typeof clearTimeout === 'function') clearTimeout(timer);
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
  if (stageApi && typeof stageApi.mountOasisStage === 'function') {
    globalThis.AgyOasisStage = stageApi;
    try {
      stageApi.mountOasisStage(${stateJson}, bridge);
    } catch (err) {
      globalThis.__OasisStageError = String((err && err.stack) || err);
    }
  }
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
  if (!config.theme.applyToHost) {
    return `(function(){
  try { const n = document.getElementById('agy-oasis-swarm-theme'); if (n) n.remove(); } catch {}
  try {
    const h = document.documentElement;
    if (h && typeof h.removeAttribute === 'function') { h.removeAttribute('data-oasis-theme'); h.removeAttribute('data-oasis-scheme'); h.removeAttribute('data-oasis-cards'); h.removeAttribute('data-oasis-compact'); }
  } catch {}
  try { delete globalThis.__agyOasisTheme; } catch {}
})();`;
  }
  const compiled = compileFromThemeConfig(config.theme, { systemMode, customCss });
  const fullCss = compiled.css;
  const preset = JSON.stringify(config.theme.preset);
  const scheme = JSON.stringify(compiled.tokens.mode);
  const compact = config.theme.params.compactLayout ? '1' : '';
  return `(function(){
  const id = 'agy-oasis-swarm-theme';
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    const host = document.head || document.documentElement;
    if (host) host.appendChild(el);
  }
  el.textContent = ${JSON.stringify(fullCss)};
  const h = document.documentElement;
  if (h && typeof h.setAttribute === 'function') {
    h.setAttribute('data-oasis-theme', ${preset});
    h.setAttribute('data-oasis-scheme', ${scheme});
    h.setAttribute('data-oasis-cards', '1');
    if (${JSON.stringify(compact)}) h.setAttribute('data-oasis-compact', '1');
    else if (typeof h.removeAttribute === 'function') h.removeAttribute('data-oasis-compact');
  }
  globalThis.__agyOasisTheme = {
    dispose() {
      const n = document.getElementById(id); if (n) n.remove();
      const r = document.documentElement;
      if (r && typeof r.removeAttribute === 'function') { r.removeAttribute('data-oasis-theme'); r.removeAttribute('data-oasis-scheme'); r.removeAttribute('data-oasis-cards'); r.removeAttribute('data-oasis-compact'); }
    }
  };
})();`;
}

export function buildStageSyncExpression(partialState: Partial<StageSyncPayload>): string {
  return `(() => { try { globalThis.__OasisStage?.sync?.(${JSON.stringify(partialState)}); } catch {} })()`;
}

export function buildHookMoodExpression(mood: string, caption?: string): string {
  return `(() => { try { globalThis.__OasisStage?.dispatchHookMood?.(${JSON.stringify(mood)}, ${JSON.stringify(caption ?? '')}); } catch {} })()`;
}
