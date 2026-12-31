import { useEffect, useRef, useState } from 'preact/hooks';
import type { OasisMessageKey } from '@agy-oasis/i18n';
import type { AcousticVoice, AmbientSoundscape, PianoMelodyLoopMode, PianoMode } from '../types.js';
import { useRangeCommit } from './AppearanceSession.js';
import type { PianoPlaygroundProps } from './PianoPlayground.js';
import { PIANO_MODES, PIANO_VOICES } from './piano-playground-meta.js';

const AMBIENT_MODES: ReadonlyArray<{ id: AmbientSoundscape; key: OasisMessageKey }> = [
  { id: 'off', key: 'oasis.ambient.off' },
  { id: 'brown-noise', key: 'oasis.ambient.brownNoise' },
  { id: 'rain-window', key: 'oasis.ambient.rainWindow' },
  { id: 'lofi-warmth', key: 'oasis.ambient.lofiWarmth' },
];

export function PianoOptions({ snapshot, onVoiceChange, onSensoryChange, t }:
  Pick<PianoPlaygroundProps, 'snapshot' | 'onVoiceChange' | 'onSensoryChange' | 't'>) {
  const { pianoMode = 'off', pianoMelodyLoop: melodyLoop = 'repeat', nativeAudioAvailable: nativeAvail,
    pianoTypingMode = 'melody', ambientSoundscape = 'off', ambientVolume = 0.28 } = snapshot.sensory ?? {};
  const [volDraft, setVolDraft] = useState(ambientVolume);
  const volRef = useRef(volDraft);
  const volDirtyRef = useRef(false);
  useEffect(() => { volDirtyRef.current = false; volRef.current = ambientVolume; setVolDraft(ambientVolume); }, [ambientVolume]);
  const volRange = useRangeCommit(() => {
    if (!volDirtyRef.current) return;
    volDirtyRef.current = false;
    if (Math.abs(volRef.current - ambientVolume) > 1e-4) onSensoryChange({ ambientVolume: volRef.current });
  }, ambientSoundscape !== 'off');
  const isMelody = pianoTypingMode === 'melody';
  return (
    <>
      <div class="oasis-stage-strip">
        <label>
          <span class="oasis-field-label">{t('oasis.ambient.label')}</span>
          <select class="oasis-select" value={ambientSoundscape}
            onChange={(e) => onSensoryChange({ ambientSoundscape: e.currentTarget.value as AmbientSoundscape })}>
            {AMBIENT_MODES.map((item) => <option key={item.id} value={item.id}>{t(item.key)}</option>)}
          </select>
        </label>
        {ambientSoundscape !== 'off' && (
          <label class="oasis-stage-level">
            <span class="oasis-field-label">{t('oasis.ambient.volume')}</span>
            <span class="oasis-stage-range oasis-slider">
              <input type="range" min="0" max="1" step="0.05" value={volDraft}
                aria-valuetext={`${Math.round(volDraft * 100)}%`}
                onInput={(e) => { const v = e.currentTarget.valueAsNumber; volDirtyRef.current = true; volRef.current = v; setVolDraft(v); }}
                {...volRange(0)} />
              <span class="oasis-mono">{Math.round(volDraft * 100)}%</span>
            </span>
          </label>
        )}
      </div>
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
    </>
  );
}
