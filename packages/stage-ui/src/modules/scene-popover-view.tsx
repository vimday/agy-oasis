import type {
  AcousticEngine,
  EntityMode,
  HarmonicScale,
  InstrumentArchetype,
  OrigamiForm,
  PianoMelodyLoopMode,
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
  MELODY_TRACK_IDS,
  resolveCompanionSpeciesId,
} from '@agy-oasis/sensory-engine';
import type { ClampedPopoverRect } from '../floating-layer.js';
import { buildPresetThemePatch } from '../state-helpers.js';
import type { StageRuntimeContext, StageState } from '../types.js';
import { ScenePopoverTelemetry } from './scene-popover-telemetry.js';
export { POPOVER_CSS } from './scene-popover-styles.js';

const THEME_PRESETS: readonly ThemePresetId[] = ['mist', 'alabaster', 'moss', 'obsidian', 'vesper', 'spacewalk', 'cyberpunk'];

export function ScenePopoverView({
  state,
  ctx,
  pos,
  nowMs,
  refreshing,
  onRefreshQuota,
  onClose,
}: {
  state: StageState;
  ctx: StageRuntimeContext;
  pos: ClampedPopoverRect;
  nowMs: number;
  refreshing: boolean;
  onRefreshQuota: () => void;
  onClose: () => void;
}) {
  const { config } = state;
  const t = ctx.t;
  const scenes: readonly { id: ScenePreset; label: string }[] = [
    { id: 'zen', label: t('oasis.scene.zen') },
    { id: 'studio', label: t('oasis.scene.studio') },
    { id: 'stage', label: t('oasis.scene.stage') },
  ];
  const acousticsActive = config.sensory.acousticEngine !== 'off';
  const typingMode: PianoTypingMode = config.sensory.pianoTypingMode ?? 'melody';
  const melodyTrack: PianoMelodyTrack = config.sensory.pianoMelodyTrack ?? 'nocturne';
  const loopMode: PianoMelodyLoopMode = config.sensory.pianoMelodyLoop ?? 'repeat';
  const progress = ctx.getMelodyProgress();
  const previewing = ctx.isMelodyPreviewing();
  const showCompanionPicker = config.sensory.entityMode === 'companion' || config.sensory.entityMode === 'hybrid';
  const showOrigamiPicker = config.sensory.entityMode !== 'off' && config.sensory.instrumentArchetype === 'kanso-origami';
  const currentSpecies = resolveCompanionSpeciesId(config.sensory.activeEntityPackId, state.species ?? 'nyx');
  const themeSelectVal = config.theme.applyToHost ? config.theme.preset : 'native';

  return (
    <div
      class="oasis-pop"
      style={{
        left: `${pos.left}px`,
        ...(pos.bottom !== undefined ? { bottom: `${pos.bottom}px` } : { top: `${pos.top ?? 12}px` }),
        maxHeight: `${Math.min(pos.maxHeight, 660)}px`,
      }}
      role="dialog"
      aria-label={t('oasis.stage.quickControls')}
    >
      <div class="oasis-pop-head">
        <div>
          <div class="oasis-pop-title">{t('oasis.stage.title')}</div>
          <div class="oasis-pop-sub">{t('oasis.stage.shortcutsHint')}</div>
        </div>
        <button type="button" class="oasis-btn" data-active={!config.sensory.muted ? '1' : '0'} onClick={() => ctx.toggleMute()}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            {config.sensory.muted ? (
              <path d="M8.5 3.5 5 6.5H2.5v3H5l3.5 3zM11.5 6l3 4M14.5 6l-3 4" />
            ) : (
              <path d="M8.5 3.5 5 6.5H2.5v3H5l3.5 3zM11.2 5.6a3.4 3.4 0 0 1 0 4.8M13.2 3.8a5.8 5.8 0 0 1 0 8.4" />
            )}
          </svg>
          <span>{config.sensory.muted ? t('oasis.stage.muted') : t('oasis.stage.soundOn')}</span>
        </button>
      </div>

      <ScenePopoverTelemetry state={state} ctx={ctx} nowMs={nowMs} refreshing={refreshing} onRefreshQuota={onRefreshQuota} />

      <div class="oasis-pop-sec">
        <div class="oasis-seg" role="radiogroup" aria-label={t('oasis.scene')}>
          {scenes.map((sc) => (
            <button key={sc.id} type="button" class="oasis-seg-btn" data-active={config.scene === sc.id ? '1' : '0'} onClick={() => ctx.setScene(sc.id)}>
              {sc.label}
            </button>
          ))}
        </div>

        <div class="oasis-row">
          <span class="oasis-lbl">{t('oasis.stage.visualizer')}</span>
          <select class="oasis-sel" value={config.sensory.pianoMode} onChange={(e) => ctx.patchConfig({ sensory: { pianoMode: e.currentTarget.value as PianoMode } })}>
            <option value="off">{t('oasis.stage.visualizerOff')}</option>
            <option value="pulse">{t('oasis.stage.horizonPulse')}</option>
            <option value="spectrum">{t('oasis.stage.spectrum')}</option>
            <option value="piano">{t('oasis.stage.grandPiano35')}</option>
            <option value="spacewalk">{t('oasis.stage.spacewalk')}</option>
            <option value="cyberpunk">{t('oasis.stage.cyberpunk')}</option>
          </select>
        </div>

        <div class="oasis-row">
          <span class="oasis-lbl">{t('oasis.stage.acoustics')}</span>
          <select class="oasis-sel" value={config.sensory.acousticEngine} onChange={(e) => ctx.patchConfig({ sensory: { acousticEngine: e.currentTarget.value as AcousticEngine, muted: false } })}>
            <option value="off">{t('oasis.stage.silent')}</option>
            <option value="felt">{t('oasis.audio.feltPiano')}</option>
            <option value="kalimba">{t('oasis.audio.kalimba')}</option>
            <option value="tactile">{t('oasis.audio.tactile')}</option>
            <option value="rain">{t('oasis.audio.softRain')}</option>
            <option value="native-grand">{t('oasis.audio.coreAudio')}</option>
          </select>
        </div>

        {acousticsActive && (
          <>
            <div class="oasis-row">
              <span class="oasis-lbl">{t('oasis.piano.typingMode')}</span>
              <div class="oasis-seg-2" role="radiogroup" aria-label={t('oasis.piano.typingMode')}>
                <button type="button" class="oasis-seg-btn" data-active={typingMode === 'keymap' ? '1' : '0'} onClick={() => { ctx.stopMelodyPreview(); ctx.patchConfig({ sensory: { pianoTypingMode: 'keymap' } }); }}>
                  {t('oasis.piano.modeKeymap')}
                </button>
                <button type="button" class="oasis-seg-btn" data-active={typingMode === 'melody' ? '1' : '0'} onClick={() => ctx.patchConfig({ sensory: { pianoTypingMode: 'melody' } })}>
                  {t('oasis.piano.modeMelody')}
                </button>
              </div>
            </div>

            {typingMode === 'keymap' ? (
              <div class="oasis-row">
                <span class="oasis-lbl">{t('oasis.atelier.harmonicScale')}</span>
                <select class="oasis-sel" value={config.sensory.harmonicScale} onChange={(e) => ctx.patchConfig({ sensory: { harmonicScale: e.currentTarget.value as HarmonicScale } })}>
                  <option value="Dmaj9">Dmaj9</option>
                  <option value="F#m9">F#m9</option>
                  <option value="Cmaj9">Cmaj9</option>
                  <option value="Am9">Am9</option>
                  <option value="pentatonic">Pentatonic</option>
                  <option value="chromatic">Chromatic</option>
                </select>
              </div>
            ) : (
              <>
                <div class="oasis-row">
                  <span class="oasis-lbl">{t('oasis.piano.melodyTrack')}</span>
                  <span class="oasis-row-inline">
                    <select
                      class="oasis-sel"
                      style={{ maxWidth: '142px' }}
                      value={melodyTrack}
                      onChange={(e) => {
                        const next = e.currentTarget.value as PianoMelodyTrack;
                        ctx.stopMelodyPreview();
                        ctx.patchConfig({ sensory: { pianoMelodyTrack: next } });
                      }}
                    >
                      {MELODY_TRACK_IDS.map((id) => <option key={id} value={id}>{t(MELODY_TRACKS[id].i18nKey)}</option>)}
                    </select>
                    <button type="button" class={`oasis-btn oasis-btn-sm${previewing ? ' oasis-btn-accent' : ''}`} onClick={() => (previewing ? ctx.stopMelodyPreview() : ctx.previewMelodyTrack(melodyTrack))}>
                      {previewing ? `■ ${t('oasis.piano.stopPreview')}` : `▶ ${t('oasis.piano.preview')}`}
                    </button>
                  </span>
                </div>
                <div class="oasis-row">
                  <span class="oasis-lbl">{t('oasis.piano.loopMode')}</span>
                  <span class="oasis-row-inline">
                    <span class="oasis-mel-prog">♪ {progress.step} / {progress.total}</span>
                    <div class="oasis-seg-2">
                      <button type="button" class="oasis-seg-btn" data-active={loopMode === 'repeat' ? '1' : '0'} onClick={() => ctx.patchConfig({ sensory: { pianoMelodyLoop: 'repeat' } })}>{t('oasis.piano.loopRepeat')}</button>
                      <button type="button" class="oasis-seg-btn" data-active={loopMode === 'queue' ? '1' : '0'} onClick={() => ctx.patchConfig({ sensory: { pianoMelodyLoop: 'queue' } })}>{t('oasis.piano.loopQueue')}</button>
                    </div>
                  </span>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <div class="oasis-pop-sec">
        <div class="oasis-row">
          <span class="oasis-lbl">{t('oasis.stage.livingStage')}</span>
          <select class="oasis-sel" value={config.sensory.entityMode} onChange={(e) => ctx.patchConfig({ sensory: { entityMode: e.currentTarget.value as EntityMode } })}>
            <option value="off">{t('oasis.stage.visualizerOff')}</option>
            <option value="instrument">{t('oasis.stage.instrument')}</option>
            <option value="companion">{t('oasis.stage.companion')}</option>
            <option value="hybrid">{t('oasis.stage.hybrid')}</option>
          </select>
        </div>

        {config.sensory.entityMode !== 'off' && (
          <div class="oasis-row">
            <span class="oasis-lbl">{t('oasis.stage.archetype')}</span>
            <select class="oasis-sel" value={config.sensory.instrumentArchetype} onChange={(e) => ctx.patchConfig({ sensory: { instrumentArchetype: e.currentTarget.value as InstrumentArchetype } })}>
              <option value="orbital-core">{t('oasis.stage.orbitalCore')}</option>
              <option value="kanso-origami">{t('oasis.stage.kansoOrigami')}</option>
              <option value="dot-matrix">{t('oasis.stage.dotMatrix')}</option>
              <option value="progress-orb">{t('oasis.stage.particleOrb')}</option>
            </select>
          </div>
        )}

        {showOrigamiPicker && (
          <div class="oasis-row">
            <span class="oasis-lbl">{t('oasis.stage.kansoOrigami')}</span>
            <select class="oasis-sel" value={config.sensory.origamiForm} onChange={(e) => ctx.patchConfig({ sensory: { origamiForm: e.currentTarget.value as OrigamiForm } })}>
              <option value="cat">{t('oasis.origami.cat')}</option>
              <option value="crane">{t('oasis.origami.crane')}</option>
              <option value="fox">{t('oasis.origami.fox')}</option>
            </select>
          </div>
        )}

        {showCompanionPicker && (
          <div class="oasis-row">
            <span class="oasis-lbl">{t('oasis.tab.companion')}</span>
            <select
              class="oasis-sel"
              value={BUILTIN_COMPANION_IDS.includes(currentSpecies as typeof BUILTIN_COMPANION_IDS[number]) ? currentSpecies : 'nyx'}
              onChange={(e) => {
                const id = e.currentTarget.value;
                ctx.patchConfig({ sensory: { activeEntityPackId: `builtin:${id}` } });
                ctx.syncPartial({ species: id });
              }}
            >
              {BUILTIN_COMPANION_IDS.map((id) => <option key={id} value={id}>{BUILTIN_COMPANION_META[id].name}</option>)}
            </select>
          </div>
        )}

        <div class="oasis-row">
          <span class="oasis-lbl">{t('oasis.stage.borderBeam')}</span>
          <button type="button" class="oasis-btn" data-active={config.theme.borderBeamEnabled ? '1' : '0'} onClick={() => ctx.patchConfig({ theme: { borderBeamEnabled: !config.theme.borderBeamEnabled } })}>
            {config.theme.borderBeamEnabled ? t('oasis.state.on') : t('oasis.state.off')}
          </button>
        </div>

        <div class="oasis-row">
          <span class="oasis-lbl">{t('oasis.popover.themeLabel')}</span>
          <select
            class="oasis-sel"
            aria-label={t('oasis.popover.themeLabel')}
            value={themeSelectVal}
            onChange={(e) => {
              const val = e.currentTarget.value;
              if (val === 'native') {
                ctx.patchConfig({ theme: { resetToNative: true } });
              } else {
                const patch = buildPresetThemePatch(val as ThemePresetId);
                ctx.patchConfig({ ...patch, theme: { ...patch.theme, applyToHost: true } });
              }
            }}
          >
            <option value="native">{t('oasis.theme.nativeBadge')} (App)</option>
            {THEME_PRESETS.map((p) => <option key={p} value={p}>{t(`oasis.theme.${p}`)}</option>)}
          </select>
        </div>
      </div>

      <div class="oasis-foot">
        <button
          type="button"
          class="oasis-btn oasis-btn-accent"
          title={t('oasis.nav.commandCenter')}
          onClick={() => { onClose(); ctx.openNativePage('overview'); }}
        >
          {t('oasis.nav.commandCenter')}
        </button>
        <button
          type="button"
          class="oasis-btn"
          title={t('oasis.popover.openSidecar')}
          onClick={() => { onClose(); void ctx.openSidecarPane(); }}
        >
          {t('oasis.popover.openSidecar').replace(/^Open\s+/i, '').replace(/^打开/, '')}
        </button>
        <button
          type="button"
          class="oasis-btn"
          title={t('oasis.session.exportMd')}
          onClick={() => { onClose(); void ctx.exportActiveMarkdown(); }}
        >
          {t('oasis.session.exportMd').replace(/\bMarkdown\b/i, 'MD')}
        </button>
        <button
          type="button"
          class="oasis-btn oasis-btn-close"
          aria-label={t('oasis.action.close')}
          title={t('oasis.action.close')}
          onClick={onClose}
        >
          ×
        </button>
      </div>
    </div>
  );
}
