import { render } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createOasisI18n } from '@agy-oasis/i18n';
import { createDefaultOasisConfig, type OasisConfigPatch } from '@agy-oasis/protocol/browser';
import type { StudioSnapshot } from '@agy-oasis/studio-ui';
import { stageSnapshotPatch, toggleStageSound } from '../../packages/studio-ui/src/components/StageControlsTab.js';
import { POPOVER_CSS, ScenePopoverView } from '../../packages/stage-ui/src/modules/scene-popover-view.js';
import { clampPopoverPosition } from '../../packages/stage-ui/src/floating-layer.js';
import type { StageRuntimeContext, StageState } from '../../packages/stage-ui/src/types.js';

interface Props {
  model: StudioSnapshot;
  language: string;
  mode: string;
  publish: () => void;
  navigate: (page: string) => void;
  sidecar: () => void;
}

function previewState(
  { scene, muted, voice, theme, sensory, telemetryEnabled, focusEnabled, quota }: StudioSnapshot,
  autoZen: boolean,
): StageState {
  const config = createDefaultOasisConfig(scene);
  config.telemetry.enabled = telemetryEnabled !== false;
  config.telemetry.focusChronometer = focusEnabled !== false;
  config.theme.preset = theme.preset;
  config.theme.applyToHost = Boolean(theme.applyToHost);
  config.theme.enabled = Boolean(theme.enabled);
  if (theme.mode) config.theme.params.mode = theme.mode;
  if (sensory?.borderBeam !== undefined) config.theme.borderBeamEnabled = sensory.borderBeam;
  if (sensory?.perimeterRing !== undefined) config.theme.perimeterRingEnabled = sensory.perimeterRing;
  config.sensory.muted = muted;
  config.sensory.autoMuteOnMirror = autoZen;
  config.sensory.acousticEngine = voice === 'grand' ? 'native-grand' : voice;
  if (sensory) {
    config.sensory.volume = sensory.volume;
    config.sensory.entityMode = sensory.entityMode;
    config.sensory.pianoMode = sensory.pianoMode;
    if (sensory.pianoTypingMode) config.sensory.pianoTypingMode = sensory.pianoTypingMode;
    if (sensory.pianoMelodyTrack) config.sensory.pianoMelodyTrack = sensory.pianoMelodyTrack;
    config.sensory.activeEntityPackId = sensory.activeEntityPackId;
  }
  const buckets = quota.buckets.map((b) => ({ ...b, label: b.window, usedFraction: 1 - b.remainingFraction }));
  return {
    config, isScreenMirrored: sensory?.screenMirrored,
    quota: buckets.length ? {
      source: 'renderer', fetchedAt: quota.updatedAt, accountPlan: quota.accountLabel ?? 'Demo',
      isInformational: false, summaryText: null, primary5h: null, primary7d: null,
      groups: [{ id: 'preview', label: quota.accountLabel ?? 'Demo', buckets }],
    } : null,
  };
}

function applyPreviewPatch(model: StudioSnapshot, patch: OasisConfigPatch, setAutoZen: (v: boolean) => void): void {
  if (patch.theme) {
    if (patch.theme.resetToNative) {
      model.theme = { ...model.theme, applyToHost: false, enabled: false, mode: 'auto' };
    } else if (patch.theme.applyToHost !== undefined) {
      model.theme = { ...model.theme, applyToHost: patch.theme.applyToHost, enabled: patch.theme.enabled ?? patch.theme.applyToHost };
    }
    if (model.sensory) {
      if (patch.theme.perimeterRingEnabled !== undefined) model.sensory = { ...model.sensory, perimeterRing: patch.theme.perimeterRingEnabled };
      if (patch.theme.borderBeamEnabled !== undefined) model.sensory = { ...model.sensory, borderBeam: patch.theme.borderBeamEnabled };
    }
  }
  if (patch.sensory) {
    if (patch.sensory.muted !== undefined) model.muted = patch.sensory.muted;
    if (patch.sensory.acousticEngine !== undefined) {
      model.voice = patch.sensory.acousticEngine === 'native-grand' ? 'grand' : patch.sensory.acousticEngine;
    }
    if (patch.sensory.autoMuteOnMirror !== undefined) setAutoZen(patch.sensory.autoMuteOnMirror);
    if (model.sensory) {
      model.sensory = {
        ...model.sensory,
        ...(patch.sensory.pianoMode !== undefined ? { pianoMode: patch.sensory.pianoMode } : {}),
        ...(patch.sensory.entityMode !== undefined ? { entityMode: patch.sensory.entityMode } : {}),
        ...(patch.sensory.pianoTypingMode !== undefined ? { pianoTypingMode: patch.sensory.pianoTypingMode } : {}),
        ...(patch.sensory.pianoMelodyTrack !== undefined ? { pianoMelodyTrack: patch.sensory.pianoMelodyTrack } : {}),
        ...(patch.sensory.volume !== undefined ? { volume: patch.sensory.volume } : {}),
      };
    }
  }
  if (patch.telemetry?.focusChronometer !== undefined) model.focusEnabled = patch.telemetry.focusChronometer;
}

export function QuickControlsPreview({ model, mode, language, navigate, sidecar, publish }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [autoZen, setAutoZen] = useState(true);
  const [now, setNow] = useState(Date.now);
  const i18n = useMemo(() => createOasisI18n(language), [language]);

  useLayoutEffect(() => {
    const anchor = trigger.current;
    const surface = host.current;
    if (!open || !anchor || !surface) return;
    const shadow = surface.shadowRoot ?? surface.attachShadow({ mode: 'open' });
    const outside = (event: Event) => {
      const path = event.composedPath();
      if (!path.includes(anchor) && !path.includes(surface)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      setOpen(false);
      anchor.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30_000);
    window.addEventListener('resize', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', tick);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
      render(null, shadow);
    };
  }, [open]);

  // Keep the native component and stylesheet isolated from Studio and its host variables.
  useLayoutEffect(() => {
    const shadow = host.current?.shadowRoot;
    const anchor = trigger.current;
    if (!open || !shadow || !anchor) return;
    const first = !shadow.firstChild;
    const pos = clampPopoverPosition({ anchorRect: anchor.getBoundingClientRect(), width: 380, estimatedHeight: 424, preferAbove: false, win: window });
    const state = previewState(model, autoZen);
    const update = (action: Parameters<typeof stageSnapshotPatch>[1]) => {
      Object.assign(model, stageSnapshotPatch(model, action));
      publish();
    };
    const ctx: Pick<StageRuntimeContext,
      't' | 'isDark' | 'getState' | 'openNativePage' | 'openSidecarPane' | 'toggleMute' | 'setScene' | 'patchConfig' | 'isMelodyPreviewing' | 'stopMelodyPreview'
    > = {
      t: (key, params) => i18n.t(key, params),
      isDark: () => mode === 'dark',
      getState: () => state,
      openNativePage: (page) => navigate(page ?? 'live'),
      openSidecarPane: async () => { sidecar(); return true; },
      toggleMute: () => update(toggleStageSound(model)),
      setScene: update,
      patchConfig: (patch) => { applyPreviewPatch(model, patch, setAutoZen); publish(); },
      isMelodyPreviewing: () => false,
      stopMelodyPreview: () => {},
    };
    render(<>
      <style>{POPOVER_CSS}</style>
      <ScenePopoverView ctx={ctx as StageRuntimeContext} state={state} pos={pos}
        refreshing={false} nowMs={now} onClose={() => { setOpen(false); anchor.focus(); }}
        onRefreshQuota={() => {
          const time = Date.now();
          setNow(time);
          if (model.quota.buckets.length) {
            model.quota = { ...model.quota, updatedAt: time };
            publish();
          }
        }} />
    </>, shadow);
    if (first) shadow.querySelector<HTMLElement>('[data-scene][aria-pressed="true"]')?.focus({ preventScroll: true });
  });

  return <>
    <button type="button" ref={trigger} class="preview-quick" aria-expanded={open} aria-haspopup="dialog"
      onClick={() => { setNow(Date.now()); setOpen(!open); }}>
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4">
        <path d="M1 5h3m4 0h7M1 11h7m4 0h3" /><circle cx="6" cy="5" r="2" /><circle cx="10" cy="11" r="2" />
      </svg>
      {language === 'zh-CN' ? '快捷面板' : i18n.t('oasis.stage.quickControls')}
    </button>
    {open && <span ref={host} class="preview-quick-host" data-oasis-scheme={mode} />}
  </>;
}
