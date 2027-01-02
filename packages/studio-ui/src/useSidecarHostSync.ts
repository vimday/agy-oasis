import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { OASIS_PROTOCOL_VERSION } from '@agy-oasis/protocol/browser';
import { parseColorIsDark } from '@agy-oasis/theme-engine';
import { subscribeStudioStream } from './api-client.js';
import type { StudioTransport } from './transport.js';
import {
  detectHostDarkMode,
  syncHostVariables,
  syncDocumentScheme,
} from './host-theme-detect.js';
import { STUDIO_STYLES } from './styles.js';
import { syncStudioThemeVars, type StudioThemeState } from './studio-theme.js';
import type { StudioSnapshot } from './types.js';

interface UseSidecarHostSyncOptions {
  enabled: boolean;
  transport: StudioTransport;
  effectiveLang: string;
  hostAppearance: StudioSnapshot['hostAppearance'];
  studioTheme?: StudioThemeState;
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
  const { enabled, transport, effectiveLang, hostAppearance, studioTheme, onPatch, onConnected, onWorkspaces } = opts;
  const [hostDark, setHostDark] = useState<boolean>(() =>
    typeof hostAppearance?.isDark === 'boolean' ? hostAppearance.isDark : detectHostDarkMode(),
  );
  const reportedDarkRef = useRef<boolean | null>(null);
  const appliedHostVarsRef = useRef<Set<string>>(new Set());
  const appliedThemeVarsRef = useRef<Set<string>>(new Set());
  const cachedNativeVarsRef = useRef<Record<string, string>>({});
  const lastHostAppearanceKeyRef = useRef<string>('');
  const activeOasisThemeRef = useRef(Boolean(studioTheme?.applyToHost));
  const callbacksRef = useRef({ onPatch, onConnected, onWorkspaces });
  callbacksRef.current = { onPatch, onConnected, onWorkspaces };
  const selfMutatingRef = useRef(0);
  activeOasisThemeRef.current = Boolean(studioTheme?.applyToHost);

  const withSelfMutation = (fn: () => void) => {
    selfMutatingRef.current += 1;
    try { fn(); }
    finally { queueMicrotask(() => { selfMutatingRef.current = Math.max(0, selfMutatingRef.current - 1); }); }
  };

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    withSelfMutation(() => { document.documentElement.lang = effectiveLang; });
  }, [enabled, effectiveLang]);

  useLayoutEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const styleId = 'oasis-studio-styles';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = STUDIO_STYLES;
      document.head.appendChild(style);
    }
    const html = document.documentElement;
    withSelfMutation(() => {
      if (studioTheme?.applyToHost) {
        appliedThemeVarsRef.current = syncStudioThemeVars(html.style, appliedThemeVarsRef.current, studioTheme.vars);
        html.setAttribute('data-oasis-theme', studioTheme.preset);
        syncDocumentScheme(studioTheme.isDark);
      } else {
        appliedThemeVarsRef.current = syncStudioThemeVars(html.style, appliedThemeVarsRef.current, {});
        html.removeAttribute('data-oasis-theme');
        appliedHostVarsRef.current = syncHostVariables(html.style, appliedHostVarsRef.current, cachedNativeVarsRef.current);
        const restoredDark = reportedDarkRef.current ?? hostDark;
        syncDocumentScheme(restoredDark);
        if (restoredDark !== hostDark) setHostDark(restoredDark);
      }
    });
  }, [enabled, hostDark, studioTheme]);

  useEffect(() => {
    if (!enabled || !hostAppearance) return;
    const nextDark = Boolean(hostAppearance.isDark);
    const vars = hostAppearance.vars;
    const varsKey = vars ? Object.keys(vars).sort().map((k) => `${k}:${vars[k]}`).join('|') : '';
    const key = `${nextDark}:${varsKey}`;
    if (key === lastHostAppearanceKeyRef.current) return;
    lastHostAppearanceKeyRef.current = key;
    reportedDarkRef.current = nextDark;
    if (vars && Object.keys(vars).length > 0) {
      cachedNativeVarsRef.current = vars;
    }
    if (typeof document !== 'undefined' && !activeOasisThemeRef.current) {
      withSelfMutation(() => {
        appliedHostVarsRef.current = syncHostVariables(
          document.documentElement.style, appliedHostVarsRef.current, cachedNativeVarsRef.current,
        );
        syncDocumentScheme(nextDark);
      });
    }
    setHostDark(nextDark);
  }, [enabled, hostAppearance]);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined' || typeof window === 'undefined') return;

    const applyDark = (nextDark: boolean, recordReported = false) => {
      if (recordReported) reportedDarkRef.current = nextDark;
      if (!activeOasisThemeRef.current) withSelfMutation(() => syncDocumentScheme(nextDark));
      setHostDark(nextDark);
    };
    const probeHostDark = () => (activeOasisThemeRef.current
      ? (reportedDarkRef.current ?? Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches))
      : detectHostDarkMode(reportedDarkRef.current));
    applyDark(probeHostDark());

    const onMessage = (evt: MessageEvent) => {
      const data = evt.data as {
        type?: string; theme?: string; isDark?: boolean;
        payload?: { cssVariables?: Record<string, string>; theme?: string; isDark?: boolean };
      } | null;
      if (data?.type !== 'theme-change') return;
      const vars = data.payload?.cssVariables;
      if (vars && typeof vars === 'object') {
        cachedNativeVarsRef.current = vars;
        if (!activeOasisThemeRef.current) {
          withSelfMutation(() => {
            appliedHostVarsRef.current = syncHostVariables(document.documentElement.style, appliedHostVarsRef.current, vars);
          });
        }
        const bg = vars['--background'];
        const dark = typeof bg === 'string' ? parseColorIsDark(bg) : null;
        if (dark !== null) { applyDark(dark, true); return; }
      }
      if (typeof data.isDark === 'boolean') { applyDark(data.isDark, true); return; }
      if (typeof data.payload?.isDark === 'boolean') { applyDark(data.payload.isDark, true); return; }
      const tHint = data.theme ?? data.payload?.theme;
      if (tHint === 'dark' || tHint === 'light') { applyDark(tHint === 'dark', true); return; }
      applyDark(probeHostDark());
    };

    const onCustomTheme = (evt: Event) => {
      const detail = (evt as CustomEvent<{ theme?: string; isDark?: boolean }>).detail;
      if (typeof detail?.isDark === 'boolean') applyDark(detail.isDark, true);
      else if (detail?.theme === 'dark' || detail?.theme === 'light') applyDark(detail.theme === 'dark', true);
    };

    window.addEventListener('message', onMessage);
    window.addEventListener('theme-change', onCustomTheme);

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMqChange = () => applyDark(probeHostDark());
    mq?.addEventListener?.('change', onMqChange);

    const htmlMo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          if (selfMutatingRef.current > 0 || activeOasisThemeRef.current) return;
          applyDark(probeHostDark());
        })
      : null;
    htmlMo?.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme'] });

    let alive = true;
    // Both SSE init and the first polling tick supply a complete snapshot.
    const unsubStream = subscribeStudioStream(
      (patch) => {
        if (!alive) return;
        const remoteVer = typeof patch.health?.version === 'string' ? patch.health.version.trim() : '';
        if (remoteVer && remoteVer !== OASIS_PROTOCOL_VERSION && typeof window.location?.reload === 'function') {
          try {
            const storage = window.sessionStorage;
            if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
              const key = 'oasis:ver-reload';
              if (storage.getItem(key) !== remoteVer) {
                storage.setItem(key, remoteVer);
                window.location.reload();
                return;
              }
            }
          } catch {}
        }
        callbacksRef.current.onPatch(patch);
      },
      (isLive) => { if (alive) callbacksRef.current.onConnected(isLive); },
    );

    const syncWorkspaces = (uris: string[]) => {
      if (!alive) return;
      callbacksRef.current.onWorkspaces(uris);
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
