import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createOasisI18n, resolveEffectiveLocale, type OasisMessageKey } from '@agy-oasis/i18n';
import { oklchToRgb } from '@agy-oasis/theme-engine';
import { createDefaultSnapshot, setStudioTransport, studioApi } from './api-client.js';
import { AtelierTab } from './components/AtelierTab.js';
import { CompanionTab } from './components/CompanionTab.js';
import { DashboardTab } from './components/DashboardTab.js';
import {
  IconChart, IconOrbit, IconPalette, IconSliders, IconSpark, OasisMark,
} from './components/Icons.js';
import { PowerSettingsTab } from './components/PowerSettingsTab.js';
import { StageControlsTab } from './components/StageControlsTab.js';
import { resolvePreviewTokens } from './host-theme-detect.js';
import type { StudioHostActions, StudioTransport } from './transport.js';
import type { StudioSectionId, StudioSnapshot } from './types.js';
import { useSidecarHostSync } from './useSidecarHostSync.js';

export type TranslatorFn = (key: OasisMessageKey, fallback?: string, params?: Record<string, string | number>) => string;

export interface OasisAppProps {
  layoutMode?: 'sidecar' | 'full';
  initialSection?: StudioSectionId | string;
  externalSnapshot?: StudioSnapshot | null;
  hostActions?: StudioHostActions;
  transport?: StudioTransport;
}

function normalizeSection(raw?: string): StudioSectionId {
  switch (raw) {
    case 'stats':
    case 'dashboard':
      return 'stats';
    case 'atelier':
      return 'atelier';
    case 'stage':
      return 'stage';
    case 'more':
    case 'power':
    case 'settings':
      return 'more';
    case 'health':
      return 'health';
    case 'live':
    case 'overview':
    case 'companion':
    default:
      return 'live';
  }
}

export function OasisApp({
  layoutMode = 'sidecar',
  initialSection,
  externalSnapshot,
  hostActions,
  transport,
}: OasisAppProps = {}) {
  if (transport) setStudioTransport(transport);

  const [section, setSection] = useState<StudioSectionId>(() => normalizeSection(initialSection));
  const [powerInitialSection, setPowerInitialSection] = useState<'accounts' | 'health'>(() =>
    initialSection === 'health' ? 'health' : 'accounts',
  );
  const [snapshot, setSnapshot] = useState<StudioSnapshot>(() => externalSnapshot ?? createDefaultSnapshot());
  const [workspaces, setWorkspaces] = useState<string[]>([]);
  const [connected, setConnected] = useState(Boolean(externalSnapshot));
  const [openNotice, setOpenNotice] = useState('');
  const [quickJump, setQuickJump] = useState('');
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localPatchUntilRef = useRef<number>(0);
  const pendingLocalPatchRef = useRef<Partial<StudioSnapshot> | null>(null);

  useEffect(() => {
    if (transport) setStudioTransport(transport);
  }, [transport]);

  useEffect(() => {
    if (!initialSection) return;
    if (initialSection === 'health') {
      setPowerInitialSection('health');
      setSection('more');
    } else {
      setSection(normalizeSection(initialSection));
    }
  }, [initialSection]);

  useEffect(() => {
    if (!externalSnapshot) return;
    if (Date.now() < localPatchUntilRef.current && pendingLocalPatchRef.current) {
      setSnapshot({ ...externalSnapshot, ...pendingLocalPatchRef.current });
    } else {
      pendingLocalPatchRef.current = null;
      setSnapshot(externalSnapshot);
    }
    setConnected(true);
  }, [externalSnapshot]);

  // Embedded full mode without an external snapshot still loads cleanly via the active transport
  useEffect(() => {
    if (layoutMode !== 'full' || externalSnapshot) return;
    let alive = true;
    void studioApi
      .getSnapshot()
      .then((fresh) => { if (alive && fresh) { setSnapshot(fresh); setConnected(true); } })
      .catch(() => { if (alive) setConnected(false); });
    return () => { alive = false; };
  }, [layoutMode, externalSnapshot, transport]);

  useEffect(() => () => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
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

  const hostDark = useSidecarHostSync({
    enabled: layoutMode === 'sidecar' && externalSnapshot === undefined,
    effectiveLang,
    hostAppearance: snapshot.hostAppearance,
    onSnapshot: setSnapshot,
    onPatch: (patch) => setSnapshot((prev) => ({ ...prev, ...patch })),
    onConnected: setConnected,
    onWorkspaces: setWorkspaces,
  });

  const flashNotice = (msg: string) => {
    setOpenNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => { noticeTimerRef.current = null; setOpenNotice(''); }, 2800);
  };

  const handleOpenFullOasis = async () => {
    if (hostActions?.openFullOasis) {
      await hostActions.openFullOasis(section);
      return;
    }
    try {
      const res = await studioApi.openFullOasis(section);
      if (res?.data?.opened) flashNotice(t('oasis.toast.openedFullOasis', 'Opened Full Oasis'));
      else flashNotice(t('oasis.toast.openFromSidebar', 'Open Oasis from the left sidebar'));
    } catch {
      flashNotice(t('oasis.toast.openFromSidebar', 'Open Oasis from the left sidebar'));
    }
  };

  const previewTokens = useMemo(() => resolvePreviewTokens(snapshot.theme, hostDark), [snapshot.theme, hostDark]);
  const accentRgb = useMemo((): readonly [number, number, number] => {
    const rgb = oklchToRgb({ l: hostDark ? 0.72 : 0.52, c: snapshot.theme.chroma, h: snapshot.theme.hue });
    return [rgb.r, rgb.g, rgb.b];
  }, [hostDark, snapshot.theme.chroma, snapshot.theme.hue]);

  const applyLocalPatch = (patch: Partial<StudioSnapshot>) => {
    localPatchUntilRef.current = Date.now() + 400;
    pendingLocalPatchRef.current = { ...(pendingLocalPatchRef.current ?? {}), ...patch };
    setSnapshot((prev) => ({ ...prev, ...patch }));
  };

  const navItems: Array<{ id: StudioSectionId; label: string; icon: ComponentChildren; keywords: string }> = [
    { id: 'live', label: t('oasis.tab.companion', 'Companion'), icon: <IconOrbit />, keywords: 'live companion orb quota sessions' },
    { id: 'stats', label: t('oasis.tab.dashboard', 'Dashboard'), icon: <IconChart />, keywords: 'stats dashboard usage cost heatmap' },
    { id: 'atelier', label: t('oasis.tab.atelier', 'Atelier'), icon: <IconPalette />, keywords: 'atelier theme oklch swatch css packs rules' },
    { id: 'stage', label: t('oasis.tab.stage', 'Stage'), icon: <IconSpark />, keywords: 'stage piano melody visualizer companion origami' },
    { id: 'more', label: t('oasis.tab.settings', 'Settings'), icon: <IconSliders />, keywords: 'more power accounts proxy sync ai preview settings health system language diagnostics' },
  ];

  const activeNavSection: StudioSectionId = section === 'health' ? 'more' : section;

  const renderSection = (activeId: StudioSectionId) => (
    <>
      {openNotice && <div class="oasis-toast oasis-mono" role="status">{openNotice}</div>}
      {activeId === 'live' && <CompanionTab snapshot={snapshot} onLocalPatch={applyLocalPatch} isDark={hostDark} accentRgb={accentRgb} hostActions={hostActions} t={t} />}
      {activeId === 'stats' && <DashboardTab snapshot={snapshot} onLocalPatch={applyLocalPatch} t={t} />}
      {activeId === 'atelier' && <AtelierTab snapshot={snapshot} onLocalPatch={applyLocalPatch} isDark={hostDark} tokens={previewTokens} t={t} />}
      {activeId === 'stage' && <StageControlsTab snapshot={snapshot} onLocalPatch={applyLocalPatch} isDark={hostDark} tokens={previewTokens} hostActions={hostActions} t={t} />}
      {(activeId === 'more' || activeId === 'health') && <PowerSettingsTab snapshot={snapshot} onLocalPatch={applyLocalPatch} initialSection={activeId === 'health' ? 'health' : powerInitialSection} t={t} />}
    </>
  );

  if (layoutMode === 'full') {
    const q = quickJump.trim().toLowerCase();
    const filteredNav = q ? navItems.filter((n) => n.label.toLowerCase().includes(q) || n.keywords.includes(q)) : navItems;
    return (
      <div class="oasis-shell" data-layout="full" data-oasis-scheme={hostDark ? 'dark' : 'light'}>
        <aside class="oasis-rail" aria-label={t('oasis.nav.studio', 'Oasis Studio')}>
          <div class="oasis-rail-brand">
            <OasisMark size={18} />
            <span>{t('oasis.brand', 'Oasis')}</span>
            <span class="oasis-pill accent" style={{ marginLeft: 'auto' }}>
              {t(`oasis.scene.${snapshot.scene}` as OasisMessageKey, snapshot.scene)}
            </span>
          </div>
          <nav class="oasis-rail-nav">
            {filteredNav.length === 0 ? (
              <div class="oasis-muted" style={{ padding: '8px 10px' }}>
                {t('oasis.palette.empty', 'No matching commands.')}
              </div>
            ) : (
              filteredNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  class="oasis-rail-item"
                  data-active={String(activeNavSection === item.id)}
                  onClick={() => setSection(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))
            )}
          </nav>
          <div class="oasis-rail-foot">
            <span class={`oasis-pill ${connected ? 'ok' : 'warn'}`}>
              <span class="oasis-led" />
              {connected ? t('oasis.status.live', 'Live') : t('oasis.status.connecting', 'Connecting')}
            </span>
            {snapshot.sensory?.screenMirrored && <span class="oasis-pill warn">{t('oasis.pill.autoZen', 'Auto-Zen')}</span>}
          </div>
        </aside>

        <div class="oasis-full-content">
          <header class="oasis-full-topbar">
            <div class="oasis-topbar-search">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.6" stroke="currentColor" stroke-width="1.4" /><path d="M10.4 10.4L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /></svg>
              <input
                class="oasis-input"
                aria-label={t('oasis.settings.searchPlaceholder', 'Search settings...')}
                placeholder={t('oasis.settings.searchPlaceholder', 'Search settings...')}
                value={quickJump}
                onInput={(e) => setQuickJump((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && quickJump) { e.preventDefault(); setQuickJump(''); }
                  else if (e.key === 'Enter' && filteredNav[0]) { setSection(filteredNav[0].id); setQuickJump(''); }
                }}
              />
              {quickJump && (
                <button
                  type="button"
                  class="oasis-search-clear"
                  aria-label={t('oasis.action.clearSearch', 'Clear search')}
                  onClick={() => setQuickJump('')}
                >
                  ×
                </button>
              )}
            </div>
            <div class="oasis-row">
              {hostActions?.openCommandPalette && (
                <button type="button" class="oasis-btn sm" onClick={() => hostActions.openCommandPalette?.()}>
                  ⌘K
                </button>
              )}
              {hostActions?.openSidecarPane && (
                <button type="button" class="oasis-btn sm" onClick={() => void hostActions.openSidecarPane?.()}>
                  {t('oasis.popover.openSidecar', 'Open Sidecar')} ↗
                </button>
              )}
              {hostActions?.closeFullOasis && (
                <button type="button" class="oasis-btn sm ghost" onClick={() => hostActions.closeFullOasis?.()}>
                  {t('oasis.action.close', 'Close')}
                </button>
              )}
            </div>
          </header>
          <main class="oasis-full-main">{renderSection(section)}</main>
        </div>
      </div>
    );
  }

  return (
    <div class="oasis-shell" data-layout="sidecar" data-oasis-scheme={hostDark ? 'dark' : 'light'}>
      <header class="oasis-header">
        <div class="oasis-brand">
          <OasisMark size={16} />
          <span>{t('oasis.brand', 'Oasis')}</span>
          <span class="oasis-pill accent">{t(`oasis.scene.${snapshot.scene}` as OasisMessageKey, snapshot.scene)}</span>
          {snapshot.sensory?.screenMirrored && <span class="oasis-pill warn">{t('oasis.pill.autoZen', 'Auto-Zen')}</span>}
        </div>
        <div class="oasis-row">
          <button
            type="button"
            class="oasis-btn sm ghost"
            title={t('oasis.nav.commandCenter', 'Full Oasis')}
            onClick={() => void handleOpenFullOasis()}
          >
            {t('oasis.nav.commandCenter', 'Full Oasis')} ↗
          </button>
          {workspaces.length > 0 && (
            <span class="oasis-pill" title={workspaces.join('\n')}>
              {t('oasis.pill.workspaces', '{n} workspaces', { n: workspaces.length })}
            </span>
          )}
          <span class={`oasis-pill ${connected ? 'ok' : 'warn'}`}>
            <span class="oasis-led" />
            {connected ? t('oasis.status.live', 'Live') : t('oasis.status.connecting', 'Connecting')}
          </span>
        </div>
      </header>

      <nav class="oasis-nav" aria-label={t('oasis.nav.studio', 'Oasis Studio')}>
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            class="oasis-tab"
            title={item.label}
            data-active={String(activeNavSection === item.id)}
            onClick={() => setSection(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <main class="oasis-main">{renderSection(activeNavSection)}</main>
    </div>
  );
}

export const OasisStudioApp = OasisApp;
