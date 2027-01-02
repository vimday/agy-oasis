import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createStudioI18n, resolveEffectiveLocale, type OasisMessageKey } from '@agy-oasis/i18n/studio';
import { oklchToRgb, parseHexColor, type ThemePresetId } from '@agy-oasis/theme-engine';
import { createDefaultSnapshot } from './default-snapshot.js';
import { defaultRequests, defaultSessions, requiresAttention, type RequestView, type SessionView } from './components/view-state.js';
import { AppearanceSession } from './components/AppearanceSession.js';
import { AtelierTab } from './components/AtelierTab.js';
import { CompanionTab } from './components/CompanionTab.js';
import { DashboardTab } from './components/DashboardTab.js';
import { getPowerDiagLabels } from './components/power-labels.js';
import { IconClose, IconExpand, IconPane, OasisMark } from './components/Icons.js';
import { PowerSettingsTab } from './components/PowerSettingsTab.js';
import { useStageWrites } from './components/useStageWrites.js';
import { StageControlsTab } from './components/StageControlsTab.js';
import { PageSearch, StudioNavigation } from './components/StudioNavigation.js';
import { isSetting, resolvePage, STUDIO_DESTINATIONS, type SearchFeature, type StudioPage } from './navigation.js';
import type { StudioHostActions, StudioTransport } from './transport.js';
import type { StudioSectionId, StudioSnapshot, ThemeParams } from './types.js';
import { SearchTarget, StudioTransportContext } from './studio-context.js';
import { detectHostDarkMode } from './host-theme-detect.js';
import { resolveStudioThemeState, type StudioThemeState } from './studio-theme.js';

export interface SidecarHostSyncOptions {
  enabled: boolean;
  transport: StudioTransport;
  effectiveLang: string;
  hostAppearance: StudioSnapshot['hostAppearance'];
  studioTheme?: StudioThemeState;
  onPatch: (patch: Partial<StudioSnapshot>) => void;
  onConnected: (live: boolean) => void;
  onWorkspaces: (uris: string[]) => void;
}

const noopHostSync = (opts: SidecarHostSyncOptions): boolean =>
  typeof opts.hostAppearance?.isDark === 'boolean' ? opts.hostAppearance.isDark : detectHostDarkMode();

export type TranslatorFn = (key: OasisMessageKey, fallback?: string, params?: Record<string, string | number>) => string;

export interface OasisAppProps {
  layoutMode?: 'sidecar' | 'full';
  initialSection?: StudioSectionId | string;
  navigationKey?: number;
  externalSnapshot?: StudioSnapshot | null;
  connected?: boolean;
  hostActions?: StudioHostActions;
  transport?: StudioTransport;
  useHostSync?: (opts: SidecarHostSyncOptions) => boolean;
}

export function OasisEmbeddedApp({
  layoutMode = 'sidecar',
  initialSection,
  navigationKey,
  externalSnapshot,
  connected: hostConnected,
  hostActions,
  transport,
  useHostSync = noopHostSync,
}: OasisAppProps = {}) {
  const studioApi = transport!;

  const [page, setPage] = useState(() => resolvePage(initialSection));
  const [source, setSource] = useState(externalSnapshot);
  const [local, setSnapshot] = useState<StudioSnapshot>(() => externalSnapshot ?? createDefaultSnapshot());
  const snapshot = source !== externalSnapshot && externalSnapshot ? externalSnapshot : local;
  const [preset, setPreset] = useState<{ id: ThemePresetId } | null>(null);
  const [liveThemeDraft, setLiveThemeDraft] = useState<ThemeParams | null>(null);
  const [target, setTarget] = useState<SearchFeature | null>(null);
  useLayoutEffect(() => { if (target) setTarget(null); }, [target]);
  const search = useRef<HTMLInputElement>(null);
  const [sessions, setSessions] = useState(defaultSessions);
  const [requests, setRequests] = useState(defaultRequests);
  const rememberSessions = (patch: Partial<SessionView>) => setSessions((view) => ({ ...view, ...patch }));
  const rememberRequests = (patch: Partial<RequestView>) => setRequests((view) => ({ ...view, ...patch }));
  const positions = useRef(new Map<StudioPage, number>());
  const [workspaces, setWorkspaces] = useState<string[]>([]);
  const [online, setOnline] = useState<boolean | null>(externalSnapshot ? true : null);
  const [hydrated, setHydrated] = useState<boolean>(Boolean(externalSnapshot || hostConnected));
  const [connectStalled, setConnectStalled] = useState(false);
  const [relaunching, setRelaunching] = useState(false);
  const [bannersOpen, setBannersOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const main = useRef<HTMLElement>(null);
  const full = layoutMode === 'full';
  const connected = hostConnected ?? online;

  const current = useRef(page);
  const navigate = (id: StudioPage, top = false) => {
    const pane = main.current;
    if (pane) {
      positions.current.set(current.current, pane.scrollTop);
      pane.focus?.({ preventScroll: true });
    }
    if (top) positions.current.delete(id);
    if (current.current === id && pane) pane.scrollTop = 0;
    setPage(id);
  };
  useLayoutEffect(() => {
    current.current = page;
    if (main.current && !target && !(page === 'live' && sessions.reveal)) {
      main.current.scrollTop = positions.current.get(page) ?? 0;
    }
  }, [page]);
  useLayoutEffect(() => {
    if (navigationKey !== undefined || initialSection !== undefined) navigate(resolvePage(initialSection), true);
  }, [initialSection, navigationKey]);

  // A fresh host snapshot replaces local edits. Reconcile before Preact visits
  // the children so a telemetry tick never paints the old list and then the new one.
  if (source !== externalSnapshot) {
    setSource(externalSnapshot);
    if (externalSnapshot) { setSnapshot(externalSnapshot); setOnline(true); setHydrated(true); }
  }

  useEffect(() => {
    if (!full || externalSnapshot) return;
    let alive = true;
    void studioApi.getSnapshot()
      .then((fresh) => { if (alive && fresh) { setSnapshot(fresh); setHydrated(true); setOnline(true); } })
      .catch(() => { if (alive) setOnline(false); });
    return () => { alive = false; };
  }, [full, externalSnapshot, studioApi]);

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);
  useEffect(() => {
    if (connected || full || externalSnapshot !== undefined) { setConnectStalled(false); return; }
    if (connectStalled) return;
    const timer = setTimeout(() => { if (mountedRef.current && typeof document !== 'undefined') setConnectStalled(true); }, 5_000);
    (timer as unknown as { unref?: () => void }).unref?.();
    return () => clearTimeout(timer);
  }, [connected, full, externalSnapshot, connectStalled]);

  const effectiveLang = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang ?? null);
  const i18n = useMemo(() => createStudioI18n(effectiveLang), [effectiveLang]);
  const t: TranslatorFn = (key, fallback, params) => {
    const res = i18n.tOasis(key, params);
    if (res === key && fallback) {
      return params ? fallback.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (m, k) => (Object.hasOwn(params, k) ? String(params[k]) : m)) : fallback;
    }
    return res;
  };
  const applyLocalPatch = (patch: Partial<StudioSnapshot>) => { setHydrated(true); setSnapshot((prev) => ({ ...prev, ...patch })); };
  const stageWrites = useStageWrites(studioApi, snapshot, applyLocalPatch, t);
  const activeTheme = liveThemeDraft ?? snapshot.theme;
  const sidecarThemeProbeRef = useRef<boolean | null>(null);
  if (sidecarThemeProbeRef.current === null) sidecarThemeProbeRef.current = detectHostDarkMode();
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);
  const initialNativeDark = typeof (externalSnapshot?.hostAppearance ?? snapshot.hostAppearance)?.isDark === 'boolean'
    ? Boolean((externalSnapshot?.hostAppearance ?? snapshot.hostAppearance)?.isDark)
    : sidecarThemeProbeRef.current;
  const studioTheme = useMemo(
    () => resolveStudioThemeState(activeTheme, initialNativeDark),
    [activeTheme, initialNativeDark],
  );
  const nativeDark = useHostSync({
    enabled: !full && externalSnapshot === undefined,
    transport: studioApi,
    effectiveLang,
    hostAppearance: externalSnapshot?.hostAppearance ?? snapshot.hostAppearance,
    studioTheme,
    onPatch: applyLocalPatch,
    onConnected: setOnline,
    onWorkspaces: setWorkspaces,
  });
  sidecarThemeProbeRef.current = nativeDark;
  const resolvedTheme = useMemo(
    () => (nativeDark === initialNativeDark ? studioTheme : resolveStudioThemeState(activeTheme, nativeDark)),
    [nativeDark, initialNativeDark, studioTheme, activeTheme],
  );
  const effectiveDark = resolvedTheme.isDark;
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
  const accentRgb = useMemo((): readonly [number, number, number] => {
    const solved = resolvedTheme.vars['--oasis-accent'];
    if (solved && solved.startsWith('#')) {
      try { const p = parseHexColor(solved); return [p.r, p.g, p.b]; } catch {}
    }
    const rgb = oklchToRgb({ l: effectiveDark ? 0.72 : 0.52, c: activeTheme.chroma, h: activeTheme.hue });
    return [rgb.r, rgb.g, rgb.b];
  }, [resolvedTheme.vars, effectiveDark, activeTheme.chroma, activeTheme.hue]);

  const revealPreset = (id: ThemePresetId) => {
    setPreset({ id });
    navigate('atelier');
  };
  const reveal = (id: string) => {
    if (snapshot.sessions.some((s) => s.conversationId === id)) {
      rememberSessions({ filter: 'all', expandedId: id, reveal: true });
      navigate('live', true);
    } else if (hostActions?.openConversation) {
      void hostActions.openConversation(id);
    } else {
      inspect(id);
    }
  };
  const inspect = (id: string) => {
    rememberRequests({ ...defaultRequests, session: id });
    navigate('stats', true);
  };
  const jump = (feature: SearchFeature) => {
    if (feature.page === 'live') rememberSessions({ filter: 'attention', reveal: false });
    if (feature.page === 'stats' && requests.session) rememberRequests({ session: null, page: 0, expandedId: null });
    setTarget(feature);
    navigate(feature.page, true);
  };
  const paused = snapshot.telemetryEnabled === false;
  useLayoutEffect(() => {
    if (!paused) return;
    setSessions(defaultSessions);
    setRequests(defaultRequests);
    positions.current.delete('live');
    positions.current.delete('stats');
  }, [paused]);
  const title = t(STUDIO_DESTINATIONS.find((p) => p.id === page)!.labelKey);
  const props = { t, snapshot, onLocalPatch: applyLocalPatch, onStatus: flashNotice };
  const status = connected ? t('oasis.status.live') :
    connected === null ? t('oasis.status.connecting') : t('oasis.studio.reconnecting');

  return (
    <StudioTransportContext.Provider value={studioApi}>
      <AppearanceSession theme={snapshot.theme}>
        <div class="oasis-shell" onKeyDown={(e) => {
          if (e.key !== '/' || e.isComposing || e.keyCode === 229 || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
          if ((e.target as Element | null)?.closest?.('input,textarea,select,[contenteditable],[role="textbox"]')) return;
          e.preventDefault();
          search.current?.focus();
        }} data-layout={layoutMode} data-mode={stageWrites.snapshot.scene}
          data-native={String(!resolvedTheme.applyToHost)}
          data-flat={resolvedTheme.flat ? '1' : undefined}
          data-surface={resolvedTheme.surfaceStyle}
          data-oasis-theme={resolvedTheme.applyToHost ? resolvedTheme.preset : undefined}
          data-oasis-scheme={effectiveDark ? 'dark' : 'light'}
          style={Object.keys(resolvedTheme.vars).length ? resolvedTheme.vars : undefined} lang={effectiveLang}>
          <StudioNavigation mode={stageWrites.snapshot.scene} page={page} navigate={navigate} t={t}
            version={snapshot.health.version} updateAvailable={snapshot.health.updateAvailable}
            attention={page === 'live' || paused || !connected ? 0 : snapshot.sessions.filter(requiresAttention).length} />
          <header class="oasis-header">
            <div class="oasis-brand"><OasisMark size={24} />Oasis</div>
            <h1 class="oasis-truncate">{title}</h1>
            <span class="oasis-connection" role="status" aria-label={status} data-online={String(Boolean(connected))}
              data-state={connected ? 'live' : connected === null ? 'connecting' : 'offline'}
              title={workspaces.length ? [status, t('oasis.pill.workspaces', undefined, { n: workspaces.length }), ...workspaces].join('\n') : status}>
              <span class="oasis-led" /><span>{status}</span>
            </span>
            {snapshot.sensory?.screenMirrored && <span class="oasis-pill warn">{t('oasis.pill.autoZen')}</span>}
            <PageSearch compact={!full} t={t} input={search} jump={jump} paused={paused} isDark={effectiveDark}
              hasCalendar={!paused && snapshot.focusEnabled !== false && snapshot.heatmap.length > 0} revealPreset={revealPreset} page={page} navigate={navigate} sessions={paused ? [] : snapshot.sessions} reveal={reveal} />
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
            <SearchTarget.Provider value={target}>
              <div class="oasis-page" key={page}>
                {(() => {
                  const triggerRelaunch = () => {
                    if (relaunching) return;
                    setRelaunching(true);
                    void studioApi.relaunch()
                      .then((r) => { if (mountedRef.current) flashNotice(r.scheduled ? t('oasis.power.relaunchScheduled', 'Relaunch scheduled') : r.reason ?? t('oasis.power.relaunchBlocked', 'Blocked')); })
                      .catch((e) => { if (mountedRef.current) flashNotice(e instanceof Error ? e.message : t('oasis.power.relaunchFailed', 'Relaunch failed')); })
                      .finally(() => { if (mountedRef.current) setRelaunching(false); });
                  };
                  const banners: Array<{ title: string; desc: string; cta: string; secondary?: { label: string; onClick: () => void }; onClick: () => void; disabled?: boolean }> = [];
                  if (!connected && connectStalled) {
                    banners.push({
                      title: t('oasis.studio.reconnecting', 'Reconnecting to sidecar…'), desc: t('oasis.studio.unavailable', 'Waiting for Oasis daemon response'), cta: t('oasis.action.refresh', 'Retry'),
                      onClick: () => { setConnectStalled(false); void studioApi.getSnapshot().then((s) => { if (!mountedRef.current) return; if (s) { setSnapshot(s); setHydrated(true); setOnline(true); } else { setOnline(false); setConnectStalled(true); } }).catch(() => { if (mountedRef.current) { setOnline(false); setConnectStalled(true); } }); },
                    });
                  }
                  if (connected && snapshot.health.daemonPid > 0 && (!snapshot.health.cdpConnected || (snapshot.proxy.enabled && snapshot.proxy.hostEnvApplied === false))) {
                    const diag = getPowerDiagLabels(effectiveLang), proxyOnly = snapshot.health.cdpConnected && snapshot.proxy.enabled && snapshot.proxy.hostEnvApplied === false;
                    banners.push({
                      title: proxyOnly ? `${t('oasis.power.proxy', 'Non-TUN Proxy')} · ${t('oasis.power.pendingRelaunch', 'Pending Relaunch')}` : diag.cdpDetachedTitle,
                      desc: proxyOnly ? diag.proxyPendingHint : diag.cdpDetachedHint,
                      secondary: !snapshot.health.autoRelaunchHost && page !== 'health' ? { label: diag.autoRecoverCta, onClick: () => navigate('health') } : undefined,
                      cta: relaunching ? t('oasis.mode.saving', 'Saving…') : snapshot.proxy.enabled ? t('oasis.power.proxyRelaunch', 'Relaunch with Proxy') : diag.relaunchCdp,
                      onClick: triggerRelaunch, disabled: relaunching,
                    });
                  }
                  if (connected && snapshot.accountsAutoSwitch?.pendingSwitchLabel) {
                    banners.push({
                      title: t('oasis.power.switchQueued', 'Switch queued'), desc: t('oasis.accounts.deferredBanner', undefined, { label: snapshot.accountsAutoSwitch.pendingSwitchLabel }),
                      cta: t('oasis.accounts.relaunchNow'), onClick: triggerRelaunch, disabled: relaunching,
                    });
                  }
                  const visible = bannersOpen ? banners : banners.slice(0, 1);
                  if (!visible.length) return null;
                  return visible.map((item, idx) => (
                    <div key={item.title} class="oasis-recovery-banner" role="status">
                      <div class="oasis-recovery-meta">
                        <strong class="oasis-recovery-title">{item.title}{idx === 0 && banners.length > 1 && <button type="button" class="oasis-recovery-more" aria-expanded={bannersOpen} onClick={() => setBannersOpen((v) => !v)}>{bannersOpen ? '−' : `+${banners.length - 1}`}</button>}</strong>
                        <span class="oasis-recovery-desc">{item.desc}</span>
                      </div>
                      <div class="oasis-recovery-actions">{item.secondary && <button type="button" class="oasis-btn sm ghost" onClick={item.secondary.onClick}>{item.secondary.label}</button>}<button type="button" class="oasis-btn sm primary" disabled={item.disabled} onClick={item.onClick}>{item.cta}</button></div>
                    </div>
                  ));
                })()}
                {!hydrated && !externalSnapshot && !paused && (page === 'live' || page === 'stats') ? (
                  <div class="oasis-boot-skeleton" role="status" aria-label={t('oasis.status.connecting')}>
                    <div class="oasis-skel-card"><span class="oasis-skel-bar sm" /><span class="oasis-skel-bar lg" /><span class="oasis-skel-bar" /></div>
                    <div class="oasis-skel-card"><span class="oasis-skel-bar sm" /><span class="oasis-skel-bar lg" /><span class="oasis-skel-bar" /></div>
                  </div>
                ) : <>
                  {paused && (page === 'live' || page === 'stats') && <div class="oasis-card oasis-empty" role="status">{t('oasis.studio.telemetryOff')}</div>}
                  {!paused && page === 'live' && <CompanionTab {...props} snapshot={stageWrites.snapshot} view={sessions} setView={rememberSessions} inspect={inspect} isDark={effectiveDark} accentRgb={accentRgb} hostActions={hostActions} />}
                  {!paused && page === 'stats' && <DashboardTab snapshot={snapshot} t={t} view={requests} setView={rememberRequests} reveal={reveal} onStatus={flashNotice} hostActions={hostActions} />}
                </>}
                {page === 'atelier' && <AtelierTab {...props} isDark={nativeDark} revealPreset={preset} onRevealed={() => setPreset(null)} onLiveTheme={setLiveThemeDraft} />}
                {page === 'stage' && <StageControlsTab t={t} writes={stageWrites} isDark={effectiveDark} />}
                {isSetting(page) && <PowerSettingsTab {...props} section={page} />}
              </div>
            </SearchTarget.Provider>
          </main>
          {notice && <div class="oasis-toast-bar" role="status">
            <span>{notice}</span>
            <button type="button" class="oasis-icon-btn" aria-label={t('oasis.action.close')} onClick={() => setNotice('')}><IconClose /></button>
          </div>}
        </div>
      </AppearanceSession>
    </StudioTransportContext.Provider>
  );
}

export type { OasisAppProps as OasisEmbeddedAppProps };
