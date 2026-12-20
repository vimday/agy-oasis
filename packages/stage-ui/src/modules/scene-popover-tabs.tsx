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
import type { StageRuntimeContext, StageState } from '../types.js';

const THEME_PRESETS: ReadonlyArray<{ value: ThemePresetId; key: OasisMessageKey }> = [
  { value: 'mist', key: 'oasis.theme.mist' },
  { value: 'alabaster', key: 'oasis.theme.alabaster' },
  { value: 'moss', key: 'oasis.theme.moss' },
  { value: 'obsidian', key: 'oasis.theme.obsidian' },
  { value: 'vesper', key: 'oasis.theme.vesper' },
  { value: 'spacewalk', key: 'oasis.theme.spacewalk' },
  { value: 'cyberpunk', key: 'oasis.theme.cyberpunk' },
];

const ACOUSTIC_OPTIONS: ReadonlyArray<{ value: AcousticEngine; key: OasisMessageKey }> = [
  { value: 'off', key: 'oasis.stage.silent' },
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

function SceneBanner({
  scene, label, active, ctx,
}: {
  scene: ScenePreset;
  label: string;
  active: boolean;
  ctx: StageRuntimeContext;
}) {
  const t = ctx.t;
  return (
    <div class="oasis-scene-bar">
      <span class="oasis-scene-name">{label}</span>
      {active ? (
        <span class="oasis-active-pill">● {t('oasis.status.active')}</span>
      ) : (
        <button type="button" class="oasis-apply-btn" onClick={() => ctx.setScene(scene)}>
          {t('oasis.atelier.use')} · {label}
        </button>
      )}
    </div>
  );
}

export function ZenTabPanel({ state, ctx }: { state: StageState; ctx: StageRuntimeContext }) {
  const { config } = state;
  const t = ctx.t;
  const muted = config.sensory.muted || config.sensory.acousticEngine === 'off';
  const beamOn = Boolean(config.theme.borderBeamEnabled);
  const ringOn = Boolean(config.theme.perimeterRingEnabled);

  return (
    <div class="oasis-panel">
      <SceneBanner scene="zen" label={t('oasis.scene.zen')} active={config.scene === 'zen'} ctx={ctx} />
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.acoustics')}</span>
        <button type="button" class="oasis-toggle" data-on={muted ? '0' : '1'} onClick={() => ctx.toggleMute()}>
          {t(muted ? 'oasis.stage.muted' : 'oasis.stage.soundOn')}
        </button>
      </div>
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.borderBeam')}</span>
        <button
          type="button" class="oasis-toggle" data-on={beamOn ? '1' : '0'}
          onClick={() => ctx.patchConfig({ theme: { borderBeamEnabled: !beamOn } })}
        >
          {t(beamOn ? 'oasis.state.on' : 'oasis.state.off')}
        </button>
      </div>
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.perimeterRing')}</span>
        <button
          type="button" class="oasis-toggle" data-on={ringOn ? '1' : '0'}
          onClick={() => ctx.patchConfig({ theme: { perimeterRingEnabled: !ringOn } })}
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
      <SceneBanner scene="studio" label={t('oasis.scene.studio')} active={config.scene === 'studio'} ctx={ctx} />
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.popover.themeLabel')}</span>
        <select
          class="oasis-sel"
          aria-label={t('oasis.popover.themeLabel')}
          value={themeVal}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            if (v === 'native') ctx.patchConfig({ theme: { resetToNative: true } });
            else ctx.patchConfig({ theme: { preset: v as ThemePresetId, applyToHost: true, enabled: true } });
          }}
        >
          <option value="native">{t('oasis.theme.nativeBadge')}</option>
          {THEME_PRESETS.map((p) => (
            <option key={p.value} value={p.value}>{t(p.key)}</option>
          ))}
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
            ctx.patchConfig({ sensory: { acousticEngine: v, muted: v === 'off' } });
          }}
        >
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
          onChange={(e) => ctx.patchConfig({ sensory: { pianoMode: (e.target as HTMLSelectElement).value as PianoMode } })}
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
  const activeComp = s.activeEntityPackId?.startsWith('builtin:') ? s.activeEntityPackId.slice(8) : 'nyx';

  return (
    <div class="oasis-panel">
      <SceneBanner scene="stage" label={t('oasis.scene.stage')} active={config.scene === 'stage'} ctx={ctx} />
      <div class="oasis-ctrl-row">
        <span class="oasis-ctrl-lbl">{t('oasis.stage.livingStage')}</span>
        <select
          class="oasis-sel"
          aria-label={t('oasis.stage.livingStage')}
          value={s.entityMode}
          onChange={(e) => ctx.patchConfig({ sensory: { entityMode: (e.target as HTMLSelectElement).value as EntityMode } })}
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
              onClick={() => ctx.patchConfig({ sensory: { pianoTypingMode: m.value } })}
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
            onChange={(e) => ctx.patchConfig({ sensory: { pianoMelodyTrack: (e.target as HTMLSelectElement).value as PianoMelodyTrack } })}
          >
            {Object.values(MELODY_TRACKS).map((tr) => (
              <option key={tr.id} value={tr.id}>{t(tr.i18nKey as OasisMessageKey)}</option>
            ))}
          </select>
          <button
            type="button" class="oasis-toggle" data-on={ctx.isMelodyPreviewing?.() ? '1' : '0'}
            onClick={() => ctx.previewMelodyTrack?.(s.pianoMelodyTrack)}
          >
            {ctx.isMelodyPreviewing?.() ? '■' : '▶'}
          </button>
        </div>
      )}
      {showComp && (
        <div class="oasis-ctrl-row">
          <span class="oasis-ctrl-lbl">{t('oasis.tab.companion')}</span>
          <select
            class="oasis-sel"
            aria-label={t('oasis.tab.companion')}
            value={activeComp}
            onChange={(e) => ctx.patchConfig({ sensory: { activeEntityPackId: `builtin:${(e.target as HTMLSelectElement).value}` } })}
          >
            {BUILTIN_COMPANION_IDS.map((id) => (
              <option key={id} value={id}>{BUILTIN_COMPANION_META[id].name}</option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
