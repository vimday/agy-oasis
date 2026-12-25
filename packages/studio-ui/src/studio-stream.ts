import { buildAuthedUrl, fetchStudioSnapshotConditional } from './api-client.js';
import type { StudioSnapshot } from './types.js';

/**
 * Streams live diffs via SSE on standard HTTP(S) origins (strictly deferred past `window.onload`
 * so Chromium never stalls the host iframe load indicator), and uses zero-waste ETag conditional
 * polling (`304 Not Modified`) on Antigravity `plugin://` and `blob:` origins where unclosed SSE
 * streams block `<iframe onLoad>` or leak upstream custom-protocol connections.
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
  let loadFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelayMs = 1000;
  let sseUpgradeDelayMs = 30_000;
  let upgradingFromPolling = false;
  let disposed = false;
  let epoch = 0;
  let lastEtag = '';
  let startup: ReturnType<typeof setTimeout> | undefined;

  const isFinitePollOrigin = () => {
    const proto = window.location?.protocol;
    return typeof EventSource === 'undefined' || proto === 'blob:' || proto === 'plugin:';
  };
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
      void fetchStudioSnapshotConditional(lastEtag || undefined)
        .then((res) => {
          if (disposed || generation !== epoch) return;
          lastEtag = res.etag;
          onStatus?.(true);
          if (!res.unchanged) onPatch(res.snapshot);
        })
        .catch(() => {
          if (!disposed && generation === epoch) { lastEtag = ''; onStatus?.(false); }
        })
        .finally(() => { pending = false; });
    };
    tick();
    pollTimer = setInterval(tick, isFinitePollOrigin() ? 2500 : 3000);
    if (allowSseRecovery && !isFinitePollOrigin()) {
      const waitMs = sseUpgradeDelayMs;
      sseUpgradeDelayMs = Math.min(300_000, sseUpgradeDelayMs * 2);
      sseUpgradeTimer = setTimeout(() => {
        sseUpgradeTimer = null;
        if (disposed || document.hidden) return;
        upgradingFromPolling = true;
        retryDelayMs = 1000; stopPolling(); connect();
      }, waitMs);
    }
  };

  const connect = () => {
    if (disposed || document.hidden) return;
    if (isFinitePollOrigin()) { startPolling(false); return; }
    closeSse();
    try { es = new EventSource(buildAuthedUrl('/api/events')); } catch { upgradingFromPolling = false; startPolling(true); return; }
    if (es.readyState === 2) { upgradingFromPolling = false; startPolling(false); return; }
    const stream = es;
    startup = setTimeout(() => { if (es === stream) { upgradingFromPolling = false; startPolling(true); } }, 3500);
    es.onmessage = (evt) => {
      if (es !== stream || disposed) return;
      try {
        const msg = JSON.parse(evt.data) as { payload?: Partial<StudioSnapshot> };
        if (msg.payload) {
          clearTimeout(startup);
          upgradingFromPolling = false;
          retryDelayMs = 1000;
          sseUpgradeDelayMs = 30_000;
          onStatus?.(true);
          onPatch(msg.payload);
        }
      } catch {}
    };
    es.onerror = () => {
      if (es !== stream) return;
      closeSse();
      if (disposed || document.hidden) return;
      // Fall back to finite polling immediately on SSE disruption rather than stalling 7s in Reconnecting.
      upgradingFromPolling = false;
      onStatus?.(false);
      startPolling(true);
    };
  };

  const onVis = () => {
    if (document.hidden) { closeSse(); stopPolling(); }
    else { upgradingFromPolling = false; retryDelayMs = 1000; sseUpgradeDelayMs = 30_000; stopPolling(); connect(); }
  };
  const onPageHide = () => { closeSse(); stopPolling(); };

  document.addEventListener('visibilitychange', onVis);
  window.addEventListener?.('pagehide', onPageHide);

  const rs = typeof document !== 'undefined' ? document.readyState : undefined;
  let onLoadListener: (() => void) | null = null;
  if (rs === 'loading' || rs === 'interactive') {
    // Let `window.onload` complete cleanly before opening any stream so Antigravity's
    // host `<iframe onLoad>` spinner clears immediately instead of spinning indefinitely.
    let started = false;
    const kick = () => {
      if (started || disposed) return;
      started = true;
      if (loadFallbackTimer !== null) { clearTimeout(loadFallbackTimer); loadFallbackTimer = null; }
      if (onLoadListener) { window.removeEventListener?.('load', onLoadListener); onLoadListener = null; }
      setTimeout(() => { if (!disposed) connect(); }, 0);
    };
    onLoadListener = kick;
    window.addEventListener?.('load', kick, { once: true });
    loadFallbackTimer = setTimeout(kick, 1200);
  } else {
    connect();
  }

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener?.('pagehide', onPageHide);
    if (onLoadListener) { window.removeEventListener?.('load', onLoadListener); onLoadListener = null; }
    if (loadFallbackTimer !== null) { clearTimeout(loadFallbackTimer); loadFallbackTimer = null; }
    closeSse();
    stopPolling();
  };
}
