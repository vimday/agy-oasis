import type { AcousticVoice, PianoMelodyLoopMode, PianoMode } from '../types.js';
import type { PianoPlaygroundProps } from './PianoPlayground.js';
import { PIANO_MODES, PIANO_VOICES } from './piano-playground-meta.js';

export function PianoOptions({ snapshot, onVoiceChange, onSensoryChange, t }:
  Pick<PianoPlaygroundProps, 'snapshot' | 'onVoiceChange' | 'onSensoryChange' | 't'>) {
  const { pianoMode = 'off', pianoMelodyLoop: melodyLoop = 'repeat', nativeAudioAvailable: nativeAvail,
    pianoTypingMode = 'melody' } = snapshot.sensory ?? {};
  const isMelody = pianoTypingMode === 'melody';
  return (
    <details class="oasis-stage-options">
      <summary>
        {t('oasis.stage.acoustics')} · {t('oasis.stage.visualizer')}
        {isMelody && ' · ' + t('oasis.piano.loopMode')}
      </summary>
      <div class="oasis-stage-strip">
        <label>
          <span class="oasis-field-label">{t('oasis.stage.visualizer')}</span>
          <select class="oasis-select" value={pianoMode} onChange={(e) => onSensoryChange({ pianoMode: e.currentTarget.value as PianoMode })}>
            {PIANO_MODES.map((item) => <option key={item.id} value={item.id}>{t(item.key)}</option>)}
          </select>
        </label>
        <label>
          <span class="oasis-field-label">{t('oasis.stage.acoustics')}</span>
          <select class="oasis-select" value={snapshot.voice} onChange={(e) => onVoiceChange(e.currentTarget.value as AcousticVoice)}>
            {PIANO_VOICES.map((item) => (
              <option key={item.id} value={item.id} disabled={item.id === 'grand' && !nativeAvail}>
                {t(item.key)}
                {item.id === 'grand' && !nativeAvail && snapshot.voice === 'grand' && ` → ${t('oasis.audio.feltPiano')}`}
              </option>
            ))}
          </select>
        </label>
        {isMelody && <label>
          <span class="oasis-field-label">{t('oasis.piano.loopMode')}</span>
          <select class="oasis-select" value={melodyLoop}
            onChange={(e) => onSensoryChange({ pianoMelodyLoop: e.currentTarget.value as PianoMelodyLoopMode })}>
            <option value="repeat">{t('oasis.piano.loopRepeat')}</option>
            <option value="queue">{t('oasis.piano.loopQueue')}</option>
          </select>
        </label>}
      </div>
    </details>
  );
}
