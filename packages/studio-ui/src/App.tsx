import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createOasisI18n, resolveEffectiveLocale, type OasisMessageKey } from '@agy-oasis/i18n';
import { oklchToRgb } from '@agy-oasis/theme-engine';
import { createDefaultSnapshot, getStudioTransport } from './api-client.js';
import { AtelierTab } from './components/AtelierTab.js';
import { CompanionTab } from './components/CompanionTab.js';
import { DashboardTab } from './components/DashboardTab.js';
import { IconClose, IconExpand, IconPane, OasisMark } from './components/Icons.js';
import { PowerSettingsTab } from './components/PowerSettingsTab.js';
import { StageControlsTab } from './components/StageControlsTab.js';
import { PageSearch, StudioNavigation } from './components/StudioNavigation.js';
import { resolvePreviewTokens } from './host-theme-detect.js';
import { isSetting, resolvePage, STUDIO_DESTINATIONS, type StudioPage } from './navigation.js';
import type { StudioHostActions, StudioTransport } from './transport.js';
import type { StudioSectionId, StudioSnapshot } from './types.js';
import { StudioTransportContext } from './studio-context.js';
import { useSidecarHostSync } from './useSidecarHostSync.js';

export type TranslatorFn = (key: OasisMessageKey, fallback?: string, params?: Record<string, string | number>) => string;

export interface OasisAppProps {
  layoutMode?: 'sidecar' | 'full';
  initialSection?: StudioSectionId | string;
  navigationKey?: number;
  externalSnapshot?: StudioSnapshot | null;
  connected?: boolean;
  hostActions?: StudioHostActions;
  transport?: StudioTransport;
}

export function OasisApp({
  layoutMode = 'sidecar',
  initialSection,
  navigationKey,
  externalSnapshot,
  connected: hostConnected,
  hostActions,
  transport,
}: OasisAppProps = {}) {
  const studioApi = transport ?? getStudioTransport();

  const [page, setPage] = useState(() => resolvePage(initialSection));
  const [snapshot, setSnapshot] = useState<StudioSnapshot>(() => externalSnapshot ?? createDefaultSnapshot());
  const [workspaces, setWorkspaces] = useState<string[]>([]);
  const [online, setOnline] = useState<boolean | null>(externalSnapshot ? true : null);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const main = useRef<HTMLElement>(null);
  const full = layoutMode === 'full';
  const connected = hostConnected ?? online;

  useLayoutEffect(() => {
    setPage(resolvePage(initialSection));
    if (main.current) main.current.scrollTop = 0;
  }, [initialSection, navigationKey]);

  // Apply the host snapshot before interaction. A deferred initial effect can undo the first edit.
  useLayoutEffect(() => {
    if (!externalSnapshot) return;
    setSnapshot(externalSnapshot);
    setOnline(true);
  }, [externalSnapshot]);

  useEffect(() => {
    if (!full || externalSnapshot) return;
    let alive = true;
    void studioApi.getSnapshot()
      .then((fresh) => { if (alive && fresh) { setSnapshot(fresh); setOnline(true); } })
      .catch(() => { if (alive) setOnline(false); });
    return () => { alive = false; };
  }, [full, externalSnapshot, studioApi]);

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  const effectiveLang = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang ?? null);
  const i18n = useMemo(() => createOasisI18n(effectiveLang), [effectiveLang]);
  const t: TranslatorFn = (key, fallback, params) => {
    const res = i18n.tOasis(key, params);
    if (res === key && fallback) {
      return params ? fallback.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : fallback;
    }
    return res;
  };
  const applyLocalPatch = (patch: Partial<StudioSnapshot>) => setSnapshot((prev) => ({ ...prev, ...patch }));
  const hostDark = useSidecarHostSync({
    enabled: !full && externalSnapshot === undefined,
    transport: studioApi,
    effectiveLang,
    hostAppearance: snapshot.hostAppearance,
    onPatch: applyLocalPatch,
    onConnected: setOnline,
    onWorkspaces: setWorkspaces,
  });
  const flashNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => { noticeTimer.current = null; setNotice(''); }, 5000);
  };
  const handleOpenFullOasis = async () => {
    try {
      if (hostActions?.openFullOasis) return await hostActions.openFullOasis(page);
      const res = await studioApi.openFullOasis(page);
      if (!res?.data?.opened) flashNotice(t('oasis.toast.openFromSidebar'));
    } catch {
      flashNotice(t('oasis.toast.openFromSidebar'));
    }
  };
  const previewTokens = useMemo(() => resolvePreviewTokens(snapshot.theme, hostDark), [snapshot.theme, hostDark]);
  const accentRgb = useMemo((): readonly [number, number, number] => {
    const rgb = oklchToRgb({ l: hostDark ? 0.72 : 0.52, c: snapshot.theme.chroma, h: snapshot.theme.hue });
    return [rgb.r, rgb.g, rgb.b];
  }, [hostDark, snapshot.theme.chroma, snapshot.theme.hue]);

  const navigate = (id: StudioPage) => {
    setPage(id);
    main.current?.focus?.({ preventScroll: true });
    if (main.current) main.current.scrollTop = 0;
  };
  const title = t(STUDIO_DESTINATIONS.find((p) => p.id === page)!.labelKey);
  const props = { t, snapshot, onLocalPatch: applyLocalPatch, onStatus: flashNotice };
  const status = connected ? t('oasis.status.live') :
    connected === null ? t('oasis.status.connecting') : t('oasis.studio.reconnecting');

  return (
    <StudioTransportContext.Provider value={studioApi}>
      <div class="oasis-shell" data-layout={layoutMode} data-oasis-scheme={hostDark ? 'dark' : 'light'} lang={effectiveLang}>
        <StudioNavigation page={page} navigate={navigate} t={t} />
        <header class="oasis-header">
          <div class="oasis-brand"><OasisMark size={24} />Oasis</div>
          <h1 class="oasis-truncate">{title}</h1>
          <span class="oasis-connection" role="status" aria-label={status} data-online={String(Boolean(connected))}
            title={workspaces.length ? [status, t('oasis.pill.workspaces', undefined, { n: workspaces.length }), ...workspaces].join('\n') : status}>
            <span class="oasis-led" /><span>{status}</span>
          </span>
          {snapshot.sensory?.screenMirrored && <span class="oasis-pill warn">{t('oasis.pill.autoZen')}</span>}
          <PageSearch t={t} page={page} navigate={navigate} />
          {!full && <button class="oasis-icon-btn" type="button" title={t('oasis.nav.commandCenter')}
            aria-label={t('oasis.nav.commandCenter')} onClick={() => void handleOpenFullOasis()}><IconExpand /></button>}
          {full && hostActions?.openSidecarPane && <button class="oasis-icon-btn" type="button"
            title={t('oasis.popover.openSidecar')} aria-label={t('oasis.popover.openSidecar')}
            onClick={() => void hostActions.openSidecarPane?.()}><IconPane /></button>}
          {full && hostActions?.closeFullOasis && <button class="oasis-icon-btn" type="button"
            title={t('oasis.action.close')} aria-label={t('oasis.action.close')}
            onClick={() => hostActions.closeFullOasis?.()}><IconClose /></button>}
        </header>
        <main class="oasis-main" ref={main} tabIndex={-1} aria-label={title} data-section={page}>
          <div class="oasis-page" key={page}>
            {page === 'live' && <CompanionTab {...props} isDark={hostDark} accentRgb={accentRgb} hostActions={hostActions} />}
            {page === 'stats' && <DashboardTab snapshot={snapshot} t={t} />}
            {page === 'atelier' && <AtelierTab {...props} isDark={hostDark} />}
            {page === 'stage' && <StageControlsTab {...props} isDark={hostDark} tokens={previewTokens} hostActions={hostActions} />}
            {isSetting(page) && <PowerSettingsTab {...props} section={page} />}
          </div>
        </main>
        {notice && <div class="oasis-toast-bar" role="status">
          <span>{notice}</span>
          <button type="button" class="oasis-icon-btn" aria-label={t('oasis.action.close')} onClick={() => setNotice('')}><IconClose /></button>
        </div>}
      </div>
    </StudioTransportContext.Provider>
  );
}

export const OasisStudioApp = OasisApp;
