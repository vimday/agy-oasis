import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { parseColorIsDark } from '@agy-oasis/theme-engine';
import { subscribeStudioStream } from './api-client.js';
import type { StudioTransport } from './transport.js';
import {
  detectHostDarkMode,
  isSafeHostCssVar,
  syncDocumentScheme,
} from './host-theme-detect.js';
import { STUDIO_STYLES } from './styles.js';
import type { StudioSnapshot } from './types.js';

interface UseSidecarHostSyncOptions {
  enabled: boolean;
  transport: StudioTransport;
  effectiveLang: string;
  hostAppearance: StudioSnapshot['hostAppearance'];
  onPatch: (patch: Partial<StudioSnapshot>) => void;
  onConnected: (live: boolean) => void;
  onWorkspaces: (uris: string[]) => void;
}

/**
 * Handles standalone Sidecar host integration (style injection, document scheme,
 * `preload.js` theme-change messages, SSE/polling stream, and workspace sync).
 * Automatically inert when `OasisApp` runs embedded in `layoutMode="full"`.
 */
export function useSidecarHostSync(opts: UseSidecarHostSyncOptions): boolean {
  const { enabled, transport, effectiveLang, hostAppearance, onPatch, onConnected, onWorkspaces } = opts;
  const [hostDark, setHostDark] = useState<boolean>(() =>
    typeof hostAppearance?.isDark === 'boolean' ? hostAppearance.isDark : detectHostDarkMode(),
  );
  const reportedDarkRef = useRef<boolean | null>(null);
  const appliedHostVarsRef = useRef<Set<string>>(new Set());
  const selfMutatingRef = useRef(false);

  const withSelfMutation = (fn: () => void) => {
    selfMutatingRef.current = true;
    try { fn(); }
    finally { queueMicrotask(() => { selfMutatingRef.current = false; }); }
  };

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    withSelfMutation(() => { document.documentElement.lang = effectiveLang; });
  }, [enabled, effectiveLang]);

  useLayoutEffect(() => {
    if (!enabled) return;
    withSelfMutation(() => syncDocumentScheme(hostDark));
  }, [enabled, hostDark]);

  useEffect(() => {
    if (!enabled || !hostAppearance) return;
    const nextDark = Boolean(hostAppearance.isDark);
    reportedDarkRef.current = nextDark;
    if (typeof document !== 'undefined') {
      const nextKeys = new Set<string>();
      withSelfMutation(() => {
        if (hostAppearance.vars && typeof hostAppearance.vars === 'object') {
          for (const [k, v] of Object.entries(hostAppearance.vars)) {
            if (!isSafeHostCssVar(k, v)) continue;
            document.documentElement.style.setProperty(k, v.trim());
            nextKeys.add(k);
          }
        }
        for (const prevKey of appliedHostVarsRef.current) {
          if (!nextKeys.has(prevKey)) document.documentElement.style.removeProperty(prevKey);
        }
        appliedHostVarsRef.current = nextKeys;
        syncDocumentScheme(nextDark);
      });
    }
    setHostDark(nextDark);
  }, [enabled, hostAppearance]);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined' || typeof window === 'undefined') return;
    const id = 'oasis-studio-styles';
    if (!document.getElementById(id)) {
      const style = document.createElement('style');
      style.id = id;
      style.textContent = STUDIO_STYLES;
      document.head.appendChild(style);
    }

    const applyDark = (nextDark: boolean, recordReported = false) => {
      if (recordReported) reportedDarkRef.current = nextDark;
      withSelfMutation(() => syncDocumentScheme(nextDark));
      setHostDark(nextDark);
    };
    applyDark(detectHostDarkMode(reportedDarkRef.current));

    const onMessage = (evt: MessageEvent) => {
      const data = evt.data as {
        type?: string; theme?: string; isDark?: boolean;
        payload?: { cssVariables?: Record<string, string>; theme?: string; isDark?: boolean };
      } | null;
      if (data?.type !== 'theme-change') return;
      const vars = data.payload?.cssVariables;
      if (vars && typeof vars === 'object') {
        const nextKeys = new Set<string>();
        withSelfMutation(() => {
          for (const [k, v] of Object.entries(vars)) {
            if (!isSafeHostCssVar(k, v)) continue;
            document.documentElement.style.setProperty(k, v.trim());
            nextKeys.add(k);
          }
          for (const prevKey of appliedHostVarsRef.current) {
            if (!nextKeys.has(prevKey)) document.documentElement.style.removeProperty(prevKey);
          }
          appliedHostVarsRef.current = nextKeys;
        });
        const bg = vars['--background'];
        const dark = typeof bg === 'string' ? parseColorIsDark(bg) : null;
        if (dark !== null) { applyDark(dark, true); return; }
      }
      if (typeof data.isDark === 'boolean') { applyDark(data.isDark, true); return; }
      if (typeof data.payload?.isDark === 'boolean') { applyDark(data.payload.isDark, true); return; }
      const tHint = data.theme ?? data.payload?.theme;
      if (tHint === 'dark' || tHint === 'light') { applyDark(tHint === 'dark', true); return; }
      applyDark(detectHostDarkMode(reportedDarkRef.current));
    };

    const onCustomTheme = (evt: Event) => {
      const detail = (evt as CustomEvent<{ theme?: string; isDark?: boolean }>).detail;
      if (typeof detail?.isDark === 'boolean') applyDark(detail.isDark, true);
      else if (detail?.theme === 'dark' || detail?.theme === 'light') applyDark(detail.theme === 'dark', true);
    };

    window.addEventListener('message', onMessage);
    window.addEventListener('theme-change', onCustomTheme);

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMqChange = () => applyDark(detectHostDarkMode(reportedDarkRef.current));
    mq?.addEventListener?.('change', onMqChange);

    const htmlMo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          if (selfMutatingRef.current) return;
          applyDark(detectHostDarkMode(reportedDarkRef.current));
        })
      : null;
    htmlMo?.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme'] });

    let alive = true;
    // Both SSE init and the first polling tick supply a complete snapshot.
    const unsubStream = subscribeStudioStream(
      (patch) => { if (alive) onPatch(patch); },
      (isLive) => { if (alive) onConnected(isLive); },
    );

    const syncWorkspaces = (uris: string[]) => {
      if (!alive) return;
      onWorkspaces(uris);
      if (uris.length) void transport.pushWorkspaces(uris).catch(() => {});
    };
    if (typeof window.sidecar?.getWorkspaceUris === 'function') {
      void window.sidecar.getWorkspaceUris().then(syncWorkspaces).catch(() => {});
    }
    const unsubWorkspace =
      typeof window.sidecar?.onWorkspaceChange === 'function'
        ? window.sidecar.onWorkspaceChange(syncWorkspaces)
        : () => {};

    return () => {
      alive = false;
      window.removeEventListener('message', onMessage);
      window.removeEventListener('theme-change', onCustomTheme);
      mq?.removeEventListener?.('change', onMqChange);
      htmlMo?.disconnect();
      unsubStream();
      unsubWorkspace();
    };
  }, [enabled, transport]);

  // Embedded surfaces already have the host's palette in the render snapshot.
  return !enabled && typeof hostAppearance?.isDark === 'boolean' ? hostAppearance.isDark : hostDark;
}
