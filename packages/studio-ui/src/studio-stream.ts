import { buildAuthedUrl, fetchStudioSnapshotConditional } from './api-client.js';
import type { StudioSnapshot } from './types.js';

/**
 * Streams live diffs via SSE after window.onload. Use conditional polling on
 * plugin:// and blob: origins where an unclosed stream blocks the host iframe.
 */
export function subscribeStudioStream(
  onPatch: (patch: Partial<StudioSnapshot>) => void,
  onStatus?: (connected: boolean) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const protocol = window.location?.protocol;
  const pollOnly = typeof EventSource === 'undefined' || protocol === 'blob:' || protocol === 'plugin:';
  let es: EventSource | null = null;
  let startup: ReturnType<typeof setTimeout> | undefined;
  let pollTimer: ReturnType<typeof setInterval> | undefined;
  let pending: AbortController | undefined;
  let sseUpgradeTimer: ReturnType<typeof setTimeout> | undefined;
  let sseUpgradeDelayMs = 30_000;
  let lastEtag = '';
  let disposed = false;
  let loaded = document.readyState !== 'loading' && document.readyState !== 'interactive';
  let framed = true;
  try { framed = window.self !== window.top; } catch {}
  const hasSize = () => window.innerWidth !== 0 && window.innerHeight !== 0;
  let pageShown = true, inView = true, sized = hasSize();
  let visible = sized;
  let collapse: ReturnType<typeof setTimeout> | undefined;
  const active = () => !disposed && loaded && pageShown && !document.hidden && visible;

  const stopPolling = () => {
    clearInterval(pollTimer);
    pollTimer = undefined;
    clearTimeout(sseUpgradeTimer);
    pending?.abort();
    pending = undefined;
  };
  const closeSse = () => {
    clearTimeout(startup);
    es?.close();
    es = null;
  };

  const startPolling = (allowSseRecovery: boolean) => {
    if (!active() || pollTimer !== undefined) return;
    closeSse();
    const tick = () => {
      if (!active() || pending || !inView || !sized) return;
      const request = pending = new AbortController();
      void fetchStudioSnapshotConditional(lastEtag || undefined, request.signal)
        .then((res) => {
          if (request !== pending || !active()) return;
          lastEtag = res.etag;
          onStatus?.(true);
          if (!res.unchanged) onPatch(res.snapshot);
        })
        .catch((err: unknown) => {
          if (request !== pending || !active()) return;
          lastEtag = '';
          const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
          if (status === 401 && typeof window.location?.reload === 'function') {
            try {
              const storage = window.sessionStorage;
              if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
                const key = 'oasis:auth-reload-at';
                const last = Number(storage.getItem(key) || '0');
                if (!last || Date.now() - last > 15_000) {
                  storage.setItem(key, String(Date.now()));
                  window.location.reload();
                  return;
                }
              }
            } catch {}
          }
          onStatus?.(false);
        })
        .finally(() => { if (request === pending) pending = undefined; });
    };
    pollTimer = setInterval(tick, pollOnly ? 2500 : 3000);
    tick();
    if (allowSseRecovery) {
      sseUpgradeTimer = setTimeout(() => {
        stopPolling();
        sync();
      }, sseUpgradeDelayMs);
      sseUpgradeDelayMs = Math.min(300_000, sseUpgradeDelayMs * 2);
    }
  };

  // Inactive sidecar tabs can be CSS-hidden while the document stays visible.
  // Multiple lifecycle signals for the same transition must share one transport.
  const sync = () => {
    if (!active()) { closeSse(); stopPolling(); sseUpgradeDelayMs = 30_000; return; }
    if (es || pollTimer !== undefined) return;
    if (pollOnly) { startPolling(false); return; }
    try { es = new EventSource(buildAuthedUrl('/api/events')); } catch { startPolling(true); return; }
    if (es.readyState === 2) { startPolling(false); return; }
    const stream = es;
    startup = setTimeout(() => { if (es === stream) startPolling(true); }, 3500);
    es.onmessage = (evt) => {
      if (es !== stream || !active()) return;
      try {
        const msg = JSON.parse(evt.data) as { payload?: Partial<StudioSnapshot> };
        if (msg.payload) {
          clearTimeout(startup);
          lastEtag = '';
          sseUpgradeDelayMs = 30_000;
          onStatus?.(true);
          onPatch(msg.payload);
        }
      } catch {}
    };
    es.onerror = () => {
      if (es !== stream) return;
      closeSse();
      if (!active()) return;
      // Fall back to immediate conditional poll before reporting offline so transient SSE/proxy errors never flash fake zeros.
      startPolling(true);
    };
  };

  // During a split animation the iframe can repeatedly report zero width
  // and lose intersection. Keep the current transport across a short gap.
  // A real page hide or disposal always closes it synchronously.
  const syncVisibility = () => {
    if (disposed) return;
    const show = inView && sized;
    if (!show && visible && framed && pageShown && !document.hidden && (es || pollTimer !== undefined)) {
      collapse ??= setTimeout(() => {
        collapse = undefined;
        visible = inView && sized;
        sync();
      }, 200);
      return;
    }
    clearTimeout(collapse);
    collapse = undefined;
    visible = show;
    sync();
  };
  const onPageHide = () => { pageShown = false; syncVisibility(); };
  const onPageShow = () => { pageShown = true; sized = hasSize(); syncVisibility(); };
  const onResize = () => {
    const next = hasSize();
    if (sized === next) return;
    sized = next;
    syncVisibility();
  };
  const view = framed && typeof IntersectionObserver !== 'undefined' && document.documentElement
    ? new IntersectionObserver((entries) => {
      const last = entries.at(-1);
      if (!last || inView === last.isIntersecting) return;
      inView = last.isIntersecting;
      syncVisibility();
    }) : null;
  view?.observe(document.documentElement);
  document.addEventListener('visibilitychange', syncVisibility);
  window.addEventListener?.('pagehide', onPageHide);
  window.addEventListener?.('pageshow', onPageShow);
  window.addEventListener?.('resize', onResize);

  // Defer even on a visibility change during startup. Some hosts omit load.
  let loadTimer: ReturnType<typeof setTimeout> | undefined;
  const afterLoad = () => {
    clearTimeout(loadTimer);
    window.removeEventListener?.('load', afterLoad);
    loadTimer = setTimeout(() => { loaded = true; sync(); }, 0);
  };
  if (loaded) sync();
  else {
    window.addEventListener?.('load', afterLoad, { once: true });
    loadTimer = setTimeout(afterLoad, 1200);
  }

  return () => {
    disposed = true;
    clearTimeout(collapse);
    view?.disconnect();
    document.removeEventListener('visibilitychange', syncVisibility);
    window.removeEventListener?.('pagehide', onPageHide);
    window.removeEventListener?.('pageshow', onPageShow);
    window.removeEventListener?.('resize', onResize);
    window.removeEventListener?.('load', afterLoad);
    clearTimeout(loadTimer);
    closeSse();
    stopPolling();
  };
}
