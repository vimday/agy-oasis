import { MELODY_TRACK_IDS, MELODY_TRACKS } from '@agy-oasis/sensory-engine';
import { PIANO_MODES } from '@agy-oasis/studio-ui';
import type { StageRuntimeContext, StageState } from '../types.js';

// Keep the task-specific control in reach. The workspace owns detailed settings.
export function ScenePopoverQuick({ state, ctx }: { state: StageState; ctx: StageRuntimeContext }) {
  const { scene, sensory, telemetry } = state.config;
  const t = ctx.t;
  if (scene === 'zen') {
    return (
      <div class="oasis-quiet-tools">
        {telemetry.enabled && (
          <button type="button" data-quick="focusTimer" aria-pressed={telemetry.focusChronometer}
            onClick={() => ctx.patchConfig({ telemetry: { focusChronometer: !ctx.getState().config.telemetry.focusChronometer } })}>
            <i aria-hidden="true" />{t('oasis.quick.focusTimer')}
          </button>
        )}
        <button type="button" data-quick="autoZen" aria-pressed={sensory.autoMuteOnMirror}
          disabled={state.isScreenMirrored && sensory.autoMuteOnMirror}
          onClick={() => {
            const live = ctx.getState();
            if (live.isScreenMirrored && live.config.sensory.autoMuteOnMirror) return;
            ctx.patchConfig({ sensory: { autoMuteOnMirror: !live.config.sensory.autoMuteOnMirror } });
          }}>
          <i aria-hidden="true" />{t('oasis.quick.autoZen')}
        </button>
      </div>
    );
  }

  if (scene === 'studio') {
    return (
      <label class="oasis-quick-field">
        <span>{t('oasis.stage.visualizer')}</span>
        <select data-quick="visualizer" value={sensory.pianoMode} onChange={(e) => {
          const mode = PIANO_MODES.find(({ id }) => id === e.currentTarget.value);
          if (mode && ctx.getState().config.sensory.pianoMode !== mode.id) {
            ctx.patchConfig({ sensory: { pianoMode: mode.id } });
          }
        }}>
          {PIANO_MODES.map(({ id, key }) => <option key={id} value={id}>{t(key)}</option>)}
        </select>
      </label>
    );
  }

  const value = sensory.pianoTypingMode === 'keymap' ? 'keymap' : sensory.pianoMelodyTrack;
  return (
    <label class="oasis-quick-field">
      <span>{t('oasis.quick.track')}</span>
      <select data-quick="track" value={value} onChange={(e) => {
        const choice = e.currentTarget.value;
        if (choice === value) return;
        const track = MELODY_TRACK_IDS.find(id => id === choice);
        if (!track && choice !== 'keymap') return;
        if (ctx.isMelodyPreviewing?.()) ctx.stopMelodyPreview();
        ctx.patchConfig({ sensory: track
          ? { pianoTypingMode: 'melody', pianoMelodyTrack: track }
          : { pianoTypingMode: 'keymap' } });
      }}>
        <option value="keymap">{t('oasis.piano.modeKeymap')}</option>
        {MELODY_TRACK_IDS.map(id => <option key={id} value={id}>{t(MELODY_TRACKS[id].i18nKey)}</option>)}
      </select>
    </label>
  );
}
