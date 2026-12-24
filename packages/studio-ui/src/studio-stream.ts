import { buildAuthedUrl, fetchStudioSnapshot } from './api-client.js';
import type { StudioSnapshot } from './types.js';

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
  let sseUpgradeDelayMs = 30_000;
  let upgradingFromPolling = false;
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
    if (isStubbedOrigin()) { startPolling(false); return; }
    closeSse();
    try { es = new EventSource(buildAuthedUrl('/api/events')); } catch { upgradingFromPolling = false; startPolling(true); return; }
    if (es.readyState === 2) { upgradingFromPolling = false; startPolling(false); return; }
    // Some embedded hosts expose an EventSource stub that never emits an init frame.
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
      if (upgradingFromPolling) { upgradingFromPolling = false; startPolling(true); return; }
      if (retryDelayMs >= 4000) { startPolling(true); return; }
      onStatus?.(false);
      retryTimer = setTimeout(() => { retryTimer = null; connect(); }, retryDelayMs);
      retryDelayMs = Math.min(15_000, retryDelayMs * 2);
    };
  };

  const onVis = () => {
    if (document.hidden) { closeSse(); stopPolling(); }
    else { upgradingFromPolling = false; retryDelayMs = 1000; sseUpgradeDelayMs = 30_000; stopPolling(); connect(); }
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
