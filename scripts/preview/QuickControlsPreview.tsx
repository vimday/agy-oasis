import { render } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createOasisI18n } from '@agy-oasis/i18n';
import { createDefaultOasisConfig, type OasisConfigPatch } from '@agy-oasis/protocol/browser';
import type { StudioSnapshot } from '@agy-oasis/studio-ui';
import { stageSnapshotPatch, toggleStageSound } from '../../packages/studio-ui/src/components/StageControlsTab.js';
import { POPOVER_CSS, ScenePopoverView, type PopoverTabId } from '../../packages/stage-ui/src/modules/scene-popover-view.js';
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

function previewState({ scene, muted, voice, theme, sensory, telemetryEnabled, quota }: StudioSnapshot): StageState {
  const config = createDefaultOasisConfig(scene);
  config.telemetry.enabled = telemetryEnabled !== false;
  config.theme.preset = theme.preset;
  config.theme.applyToHost = Boolean(theme.applyToHost);
  config.theme.enabled = Boolean(theme.enabled);
  if (theme.mode) config.theme.params.mode = theme.mode;
  if (sensory?.borderBeam !== undefined) config.theme.borderBeamEnabled = sensory.borderBeam;
  if (sensory?.perimeterRing !== undefined) config.theme.perimeterRingEnabled = sensory.perimeterRing;
  config.sensory.muted = muted;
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

function applyPopoverPatch(model: StudioSnapshot, patch: OasisConfigPatch): void {
  if (patch.scene) Object.assign(model, stageSnapshotPatch(model, patch.scene));
  if (patch.theme) {
    const t = patch.theme;
    if (t.resetToNative) {
      model.theme = { ...model.theme, applyToHost: false, enabled: false, mode: 'auto' };
    } else {
      model.theme = {
        ...model.theme,
        ...(t.preset !== undefined && { preset: t.preset }),
        ...(t.applyToHost !== undefined && { applyToHost: t.applyToHost }),
        ...(t.enabled !== undefined && { enabled: t.enabled }),
        ...(t.params?.mode !== undefined && { mode: t.params.mode }),
        ...(t.params?.accentHue !== undefined && { hue: t.params.accentHue }),
        ...(t.params?.accentChroma !== undefined && { chroma: t.params.accentChroma }),
        ...(t.params?.baseL !== undefined && { lightness: t.params.baseL }),
        ...(t.params?.stepDeltaL !== undefined && { stepDeltaL: t.params.stepDeltaL }),
        ...(t.params?.contrast !== undefined && { contrast: t.params.contrast }),
        ...(t.params?.surfaceHue !== undefined && { surfaceHue: t.params.surfaceHue }),
        ...(t.params?.surfaceChroma !== undefined && { surfaceChroma: t.params.surfaceChroma }),
        ...(t.params?.warmth !== undefined && { warmth: t.params.warmth }),
      };
    }
    if (model.sensory) {
      model.sensory = {
        ...model.sensory,
        ...(t.borderBeamEnabled !== undefined && { borderBeam: t.borderBeamEnabled }),
        ...(t.perimeterRingEnabled !== undefined && { perimeterRing: t.perimeterRingEnabled }),
      };
    }
  }
  if (patch.sensory) {
    const { acousticEngine, muted, ...rest } = patch.sensory;
    Object.assign(model, stageSnapshotPatch(model, {
      ...(acousticEngine !== undefined && { voice: acousticEngine === 'native-grand' ? 'grand' : acousticEngine }),
      ...(muted !== undefined && { muted }),
      ...(rest.entityMode !== undefined && { entityMode: rest.entityMode }),
      ...(rest.pianoMode !== undefined && { pianoMode: rest.pianoMode }),
      ...(rest.pianoTypingMode !== undefined && { pianoTypingMode: rest.pianoTypingMode }),
      ...(rest.pianoMelodyTrack !== undefined && { pianoMelodyTrack: rest.pianoMelodyTrack }),
      ...(rest.activeEntityPackId !== undefined && { activeEntityPackId: rest.activeEntityPackId }),
    }));
  }
}

export function QuickControlsPreview({ model, mode, language, navigate, sidecar, publish }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PopoverTabId>('usage');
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
    const pos = clampPopoverPosition({ anchorRect: anchor.getBoundingClientRect(), width: 338, preferAbove: false, win: window });
    const state = previewState(model);
    const update = (action: Parameters<typeof stageSnapshotPatch>[1]) => {
      Object.assign(model, stageSnapshotPatch(model, action));
      publish();
    };
    const ctx: Pick<StageRuntimeContext,
      't' | 'getState' | 'openNativePage' | 'openSidecarPane' | 'toggleMute' | 'setScene' | 'patchConfig'
      | 'isMelodyPreviewing' | 'previewMelodyTrack' | 'stopMelodyPreview'
    > = {
      t: (key, params) => i18n.t(key, params),
      getState: () => state,
      openNativePage: (page) => navigate(page ?? 'live'),
      openSidecarPane: async () => { sidecar(); return true; },
      toggleMute: () => update(toggleStageSound(model)),
      setScene: update,
      patchConfig: (patch) => { applyPopoverPatch(model, patch); publish(); },
      isMelodyPreviewing: () => false,
      previewMelodyTrack: () => {},
      stopMelodyPreview: () => {},
    };
    render(<>
      <style>{POPOVER_CSS}</style>
      <ScenePopoverView ctx={ctx as StageRuntimeContext} state={state} pos={pos}
        activeTab={activeTab} onSelectTab={setActiveTab}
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
    if (first) shadow.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
  });

  return <>
    <button type="button" ref={trigger} class="preview-quick" aria-expanded={open} aria-haspopup="dialog"
      onClick={() => { setNow(Date.now()); if (!open) setActiveTab('usage'); setOpen(!open); }}>
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4">
        <path d="M1 5h3m4 0h7M1 11h7m4 0h3" /><circle cx="6" cy="5" r="2" /><circle cx="10" cy="11" r="2" />
      </svg>
      {language === 'zh-CN' ? '快捷面板' : i18n.t('oasis.stage.quickControls')}
    </button>
    {open && <span ref={host} class="preview-quick-host" data-oasis-scheme={mode} />}
  </>;
}
