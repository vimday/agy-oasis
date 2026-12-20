import type { OasisMessageKey } from '@agy-oasis/i18n';
import type {
  AcousticEngine,
  EntityMode,
  PianoMelodyTrack,
  PianoMode,
  PianoTypingMode,
  ScenePreset,
  ThemePresetId,
} from '@agy-oasis/protocol';
import {
  BUILTIN_COMPANION_IDS,
  BUILTIN_COMPANION_META,
  MELODY_TRACKS,
} from '@agy-oasis/sensory-engine';
import { buildPresetThemePatch } from '../state-helpers.js';
import type { StageRuntimeContext, StageState } from '../types.js';
import { isStageVisualSuppressed } from './composer-stage.js';

const THEME_PRESETS: ReadonlyArray<{ value: ThemePresetId; key: OasisMessageKey; group: 'light' | 'dark' }> = [
  { value: 'mist', key: 'oasis.theme.mist', group: 'light' },
  { value: 'alabaster', key: 'oasis.theme.alabaster', group: 'light' },
  { value: 'latte', key: 'oasis.theme.latte', group: 'light' },
  { value: 'solarized', key: 'oasis.theme.solarized', group: 'light' },
  { value: 'moss', key: 'oasis.theme.moss', group: 'dark' },
  { value: 'obsidian', key: 'oasis.theme.obsidian', group: 'dark' },
  { value: 'vesper', key: 'oasis.theme.vesper', group: 'dark' },
  { value: 'spacewalk', key: 'oasis.theme.spacewalk', group: 'dark' },
  { value: 'cyberpunk', key: 'oasis.theme.cyberpunk', group: 'dark' },
  { value: 'dracula', key: 'oasis.theme.dracula', group: 'dark' },
  { value: 'tokyonight', key: 'oasis.theme.tokyonight', group: 'dark' },
  { value: 'nord', key: 'oasis.theme.nord', group: 'dark' },
  { value: 'catppuccin', key: 'oasis.theme.catppuccin', group: 'dark' },
  { value: 'gruvbox', key: 'oasis.theme.gruvbox', group: 'dark' },
];

const ACOUSTIC_OPTIONS: ReadonlyArray<{ value: AcousticEngine; key: OasisMessageKey }> = [
  { value: 'felt', key: 'oasis.audio.feltPiano' },
  { value: 'kalimba', key: 'oasis.audio.kalimba' },
  { value: 'tactile', key: 'oasis.audio.tactile' },
  { value: 'rain', key: 'oasis.audio.softRain' },
  { value: 'native-grand', key: 'oasis.stage.piano' },
];

const VISUALIZER_OPTIONS: ReadonlyArray<{ value: PianoMode; key: OasisMessageKey }> = [
  { value: 'off', key: 'oasis.stage.visualizerOff' },
  { value: 'pulse', key: 'oasis.stage.horizonPulse' },
  { value: 'spectrum', key: 'oasis.stage.spectrum' },
  { value: 'piano', key: 'oasis.stage.grandPiano35' },
  { value: 'spacewalk', key: 'oasis.stage.spacewalk' },
  { value: 'cyberpunk', key: 'oasis.stage.cyberpunk' },
];

const ENTITY_OPTIONS: ReadonlyArray<{ value: EntityMode; key: OasisMessageKey }> = [
  { value: 'off', key: 'oasis.stage.visualizerOff' },
  { value: 'instrument', key: 'oasis.stage.instrument' },
  { value: 'companion', key: 'oasis.stage.companion' },
  { value: 'hybrid', key: 'oasis.stage.hybrid' },
];

const TYPING_MODES: ReadonlyArray<{ value: PianoTypingMode; key: OasisMessageKey }> = [
  { value: 'keymap', key: 'oasis.piano.modeKeymap' },
  { value: 'melody', key: 'oasis.piano.modeMelody' },
];

function SceneBanner({ state, scene, ctx }: { state: StageState; scene: ScenePreset; ctx: StageRuntimeContext }) {
  const t = ctx.t;
  const current = state.config.scene;
  return (
    <div class="oasis-scene-bar">
      <span class="oasis-scene-name" role="status">
        {t('oasis.scene')} · <strong>{t(`oasis.scene.${current}`)}</strong>
      </span>
      {scene !== current && (
        <button
          type="button" class="oasis-apply-btn" data-apply-scene={scene}
          onClick={() => {
            const active = ctx.getState?.()?.config.scene ?? current;
            if (active !== scene) ctx.setScene(scene);
          }}
        >
          {t('oasis.atelier.use')} · {t(`oasis.scene.${scene}`)}
        </button>
      )}
    </div>
  );
}

export function ZenTabPanel({ state, ctx }: { state: StageState; ctx: StageRuntimeContext }) {
  const { config } = state;
  const t = ctx.t;
  const beamOn = Boolean(config.theme.borderBeamEnabled);
  const ringOn = Boolean(config.theme.perimeterRingEnabled);

  return (
    <div class="oasis-panel">
      <SceneBanner state={state} scene="zen" ctx={ctx} />
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.borderBeam')}</span>
        <button
          type="button" class="oasis-toggle" role="switch" aria-checked={beamOn}
          aria-label={t('oasis.stage.borderBeam')} data-on={beamOn ? '1' : '0'}
          onClick={() => ctx.patchConfig?.({ theme: { borderBeamEnabled: !beamOn } })}
        >
          {t(beamOn ? 'oasis.state.on' : 'oasis.state.off')}
        </button>
      </div>
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.perimeterRing')}</span>
        <button
          type="button" class="oasis-toggle" role="switch" aria-checked={ringOn}
          aria-label={t('oasis.stage.perimeterRing')} data-on={ringOn ? '1' : '0'}
          onClick={() => ctx.patchConfig?.({ theme: { perimeterRingEnabled: !ringOn } })}
        >
          {t(ringOn ? 'oasis.state.on' : 'oasis.state.off')}
        </button>
      </div>
    </div>
  );
}

export function StudioTabPanel({ state, ctx }: { state: StageState; ctx: StageRuntimeContext }) {
  const { config } = state;
  const t = ctx.t;
  const themeVal = config.theme.applyToHost ? config.theme.preset : 'native';

  return (
    <div class="oasis-panel">
      <SceneBanner state={state} scene="studio" ctx={ctx} />
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.popover.themeLabel')}</span>
        <select
          class="oasis-sel"
          aria-label={t('oasis.theme.applyToHost')} title={t('oasis.theme.applyToHost')}
          value={themeVal}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            if (v === 'native') ctx.patchConfig?.({ theme: { resetToNative: true } });
            else {
              const preset = THEME_PRESETS.find((p) => p.value === v);
              if (!preset) return;
              const patch = buildPresetThemePatch(preset.value);
              ctx.patchConfig?.({ theme: { ...patch.theme, applyToHost: true, enabled: true } });
            }
          }}
        >
          <option value="native">{t('oasis.theme.nativeBadge')}</option>
          <optgroup label={t('oasis.theme.filterLight')}>
            {THEME_PRESETS.filter((p) => p.group === 'light').map((p) => (
              <option key={p.value} value={p.value}>{t(p.key)}</option>
            ))}
          </optgroup>
          <optgroup label={t('oasis.theme.filterDark')}>
            {THEME_PRESETS.filter((p) => p.group === 'dark').map((p) => (
              <option key={p.value} value={p.value}>{t(p.key)}</option>
            ))}
          </optgroup>
        </select>
      </div>
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.acoustics')}</span>
        <select
          class="oasis-sel"
          aria-label={t('oasis.stage.acoustics')}
          value={config.sensory.acousticEngine}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value as AcousticEngine;
            // Only the header controls mute. Picking a timbre must not re-enable audio.
            ctx.patchConfig?.({ sensory: {
              acousticEngine: v,
              ...(config.sensory.acousticEngine === 'off' && !config.sensory.muted && { muted: true }),
              ...(v === 'native-grand' && { nativeAudioBridge: true }),
            } });
          }}
        >
          {config.sensory.acousticEngine === 'off' && <option value="off" disabled>{t('oasis.stage.silent')}</option>}
          {ACOUSTIC_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{t(opt.key)}</option>
          ))}
        </select>
      </div>
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.visualizer')}</span>
        <select
          class="oasis-sel"
          aria-label={t('oasis.stage.visualizer')}
          value={config.sensory.pianoMode}
          onChange={(e) => ctx.patchConfig?.({ sensory: { pianoMode: (e.target as HTMLSelectElement).value as PianoMode } })}
        >
          {VISUALIZER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{t(opt.key)}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function StageTabPanel({ state, ctx }: { state: StageState; ctx: StageRuntimeContext }) {
  const { config } = state;
  const s = config.sensory;
  const t = ctx.t;
  const isMelody = s.pianoTypingMode === 'melody';
  const showComp = s.entityMode === 'companion' || s.entityMode === 'hybrid';
  const activeComp = s.activeEntityPackId || 'builtin:nyx';
  const customComp = !BUILTIN_COMPANION_IDS.some((id) => activeComp === `builtin:${id}`);
  const playing = Boolean(ctx.isMelodyPreviewing?.());
  const suppressed = isStageVisualSuppressed(state);
  const silent = s.muted || s.acousticEngine === 'off' || s.volume === 0;
  const previewLabel = t(playing ? 'oasis.piano.stopPreview' : suppressed ? 'oasis.pill.autoZen' :
    silent ? 'oasis.stage.muted' : 'oasis.piano.preview');

  return (
    <div class="oasis-panel">
      <SceneBanner state={state} scene="stage" ctx={ctx} />
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.livingStage')}</span>
        <select
          class="oasis-sel"
          aria-label={t('oasis.stage.livingStage')}
          value={s.entityMode}
          onChange={(e) => ctx.patchConfig?.({ sensory: { entityMode: (e.target as HTMLSelectElement).value as EntityMode } })}
        >
          {ENTITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{t(opt.key)}</option>
          ))}
        </select>
      </div>
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.piano.typingMode')}</span>
        <div class="oasis-mini-seg" role="group" aria-label={t('oasis.piano.typingMode')}>
          {TYPING_MODES.map((m) => (
            <button
              key={m.value} type="button" aria-pressed={s.pianoTypingMode === m.value}
              onClick={() => {
                if (s.pianoTypingMode === m.value) return;
                if (playing) ctx.stopMelodyPreview?.();
                ctx.patchConfig?.({ sensory: { pianoTypingMode: m.value } });
              }}
            >
              {t(m.key)}
            </button>
          ))}
        </div>
      </div>
      {isMelody && (
        <div class="oasis-ctrl-row">
          <select
            class="oasis-sel oasis-sel-grow"
            aria-label={t('oasis.piano.melodyTrack')}
            value={s.pianoMelodyTrack}
            onChange={(e) => {
              if (playing) ctx.stopMelodyPreview?.();
              ctx.patchConfig?.({ sensory: { pianoMelodyTrack: e.currentTarget.value as PianoMelodyTrack } });
            }}
          >
            {Object.values(MELODY_TRACKS).map((tr) => (
              <option key={tr.id} value={tr.id}>{t(tr.i18nKey as OasisMessageKey)}</option>
            ))}
          </select>
          <button
            type="button" class="oasis-toggle" data-on={playing ? '1' : '0'}
            aria-label={previewLabel} title={previewLabel} disabled={!playing && (silent || suppressed)}
            onClick={() => playing ? ctx.stopMelodyPreview?.() : ctx.previewMelodyTrack?.(s.pianoMelodyTrack)}
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
              <path d={playing ? 'M2 2h10v10H2z' : 'M3 1l10 6-10 6z'} />
            </svg>
          </button>
        </div>
      )}
      {showComp && (
        <div class="oasis-ctrl-row">
          <span class="oasis-ctrl-lbl">{t('oasis.stage.companion')}</span>
          <select
            class="oasis-sel"
            aria-label={t('oasis.stage.companion')}
            value={activeComp}
            onChange={(e) => ctx.patchConfig?.({ sensory: { activeEntityPackId: e.currentTarget.value } })}
          >
            {customComp && <option value={activeComp} disabled>
              {state.entityPack?.id === activeComp ? state.entityPack.name : activeComp}
            </option>}
            {BUILTIN_COMPANION_IDS.map((id) => (
              <option key={id} value={`builtin:${id}`}>{BUILTIN_COMPANION_META[id].name}</option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
