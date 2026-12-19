import { useEffect, useRef, useState } from 'preact/hooks';
import {
  MELODY_TRACK_IDS,
  MelodySequencer,
  OasisAudioEngine,
  OasisMotionClock,
  PIANO_CANVAS_HEIGHT,
  PianoVisualizerEngine,
  mapKeyToSpatialPulse,
  type MelodyProgress,
  type NativeMidiNoteTuple,
  type VisualizerPulseEvent,
} from '@agy-oasis/sensory-engine';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type {
  AcousticVoice, HarmonicScaleId, PianoMelodyLoopMode, PianoMelodyTrack, PianoMode, PianoTypingMode, StudioSnapshot,
} from '../types.js';
import { IconPlay } from './Icons.js';
import {
  COMPACT_KEYS, MELODY_TRACK_KEYS, PIANO_MODES, PIANO_SCALES, PIANO_VOICES, buildPlaygroundPianoPalette,
} from './piano-playground-meta.js';

interface PianoPlaygroundProps {
  snapshot: StudioSnapshot;
  isDark: boolean;
  tokens: GeneratedThemeTokens;
  onVoiceChange: (voice: AcousticVoice) => void;
  onSensoryChange: (patch: {
    volume?: number; harmonicScale?: HarmonicScaleId; pianoMode?: PianoMode;
    pianoTypingMode?: PianoTypingMode; pianoMelodyTrack?: PianoMelodyTrack; pianoMelodyLoop?: PianoMelodyLoopMode;
  }) => void;
  t: TranslatorFn;
}

export function PianoPlayground({ snapshot, isDark, tokens, onVoiceChange, onSensoryChange, t }: PianoPlaygroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pianoRef = useRef<PianoVisualizerEngine | null>(null);
  const audioRef = useRef<OasisAudioEngine | null>(null);
  const sequencerRef = useRef<MelodySequencer>(
    new MelodySequencer(snapshot.sensory?.pianoMelodyTrack ?? 'nocturne', snapshot.sensory?.pianoMelodyLoop ?? 'repeat'),
  );
  const onSensoryChangeRef = useRef(onSensoryChange);
  onSensoryChangeRef.current = onSensoryChange;
  const activeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKeyPulseAtRef = useRef<number>(0);

  const [draft, setDraft] = useState('');
  const [narrow, setNarrow] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [lastNote, setLastNote] = useState('');
  const [activeMidi, setActiveMidi] = useState<number | null>(null);
  const [progress, setProgress] = useState<MelodyProgress>(() => sequencerRef.current.getProgress());

  const sensory = snapshot.sensory;
  const volume = sensory?.volume ?? 0.65;
  const scale: HarmonicScaleId = sensory?.scale ?? 'Dmaj9';
  const pianoMode: PianoMode = sensory?.pianoMode ?? 'piano';
  const typingMode: PianoTypingMode = sensory?.pianoTypingMode ?? 'melody';
  const melodyTrack: PianoMelodyTrack = sensory?.pianoMelodyTrack ?? 'nocturne';
  const melodyLoop: PianoMelodyLoopMode = sensory?.pianoMelodyLoop ?? 'repeat';
  const nativeAvail = Boolean(sensory?.nativeAudioAvailable);
  const nativeRelay = (payload: { type: 'pianoNotes'; notes: NativeMidiNoteTuple[]; volume?: number }) => {
    void studioApi.callRpc('sensory.pianoNotes', { notes: payload.notes, volume: payload.volume ?? volume }).catch(() => {});
  };

  useEffect(() => { sequencerRef.current.setTrack(melodyTrack); setProgress(sequencerRef.current.getProgress()); }, [melodyTrack]);
  useEffect(() => { sequencerRef.current.setLoopMode(melodyLoop); setProgress(sequencerRef.current.getProgress()); }, [melodyLoop]);
  useEffect(() => {
    sequencerRef.current.setOnTrackAdvance((nextTrack) => {
      setProgress(sequencerRef.current.getProgress());
      onSensoryChangeRef.current({ pianoMelodyTrack: nextTrack });
    });
    return () => { sequencerRef.current.setOnTrackAdvance(null); };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const clock = new OasisMotionClock({ fpsCap: 0 });
    const piano = new PianoVisualizerEngine(clock, 'studio-piano-playground');
    const audio = new OasisAudioEngine({
      timbre: snapshot.voice === 'grand' ? 'native-grand' : snapshot.voice,
      scale, volume, muted: snapshot.muted,
      nativeRelay: nativeAvail ? nativeRelay : null,
    });
    pianoRef.current = piano;
    audioRef.current = audio;

    piano.attach(canvas, wrap, {
      onKeyStrike: (hit, pulse) => {
        setLastNote(`MIDI ${hit.midi}`);
        audioRef.current?.unlock();
        audioRef.current?.triggerPulse(pulse, 'piano');
      },
    });
    piano.updateConfig({
      mode: pianoMode === 'off' ? 'piano' : pianoMode, themeSlug: snapshot.theme.preset, isDark,
      accentHex: tokens.accent.primary, paletteOverride: buildPlaygroundPianoPalette(tokens, isDark),
      contextPct: snapshot.sessions[0]?.ctxPercent ?? 18, muted: false,
    });

    const onResize = () => { const w = wrap.clientWidth || 360; setNarrow(w < 400); piano.syncSize(w); };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(wrap);
    onResize();

    return () => {
      sequencerRef.current.stopPreview();
      if (activeTimerRef.current) clearTimeout(activeTimerRef.current);
      ro?.disconnect();
      piano.detach();
      audio.dispose();
      clock.dispose();
      pianoRef.current = null;
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.updateConfig({
      timbre: snapshot.voice === 'grand' ? 'native-grand' : snapshot.voice,
      scale, volume, muted: snapshot.muted, nativeRelay: nativeAvail ? nativeRelay : null,
    });
  }, [snapshot.voice, scale, volume, snapshot.muted, nativeAvail]);

  useEffect(() => {
    pianoRef.current?.updateConfig({
      mode: pianoMode === 'off' ? 'piano' : pianoMode, themeSlug: snapshot.theme.preset, isDark,
      accentHex: tokens.accent.primary, paletteOverride: buildPlaygroundPianoPalette(tokens, isDark),
      contextPct: snapshot.sessions[0]?.ctxPercent ?? 18, muted: false,
    });
  }, [pianoMode, snapshot.theme.preset, isDark, tokens.accent.primary, tokens.piano, snapshot.sessions]);

  const strikePulse = (pulse: VisualizerPulseEvent, label: string) => {
    setLastNote(label);
    if (typeof pulse.midi === 'number') {
      setActiveMidi(pulse.midi);
      if (activeTimerRef.current) clearTimeout(activeTimerRef.current);
      activeTimerRef.current = setTimeout(() => { activeTimerRef.current = null; setActiveMidi(null); }, 220);
    }
    pianoRef.current?.pulse(pulse);
    audioRef.current?.unlock();
    audioRef.current?.triggerPulse(pulse, pianoMode === 'off' ? 'piano' : pianoMode);
  };

  const toggleMelodyPreview = () => {
    const seq = sequencerRef.current;
    if (previewing) { seq.stopPreview(); setPreviewing(false); return; }
    setPreviewing(true);
    let previewStep = 0;
    const baseProg = seq.getProgress();
    seq.previewTrack(
      melodyTrack,
      (evt) => {
        previewStep += 1;
        setProgress({ ...baseProg, step: Math.min(previewStep, baseProg.total) });
        strikePulse(evt, `MIDI ${evt.midi ?? '—'}`);
      },
      () => {
        setPreviewing(false);
        setProgress(seq.getProgress());
      },
    );
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta' || e.key === 'Tab') return;
    const mapped = mapKeyToSpatialPulse(e, { allowComposing: true });
    if (!mapped) return;
    lastKeyPulseAtRef.current = performance.now();
    if (typingMode === 'melody') {
      const seq = sequencerRef.current;
      const evt = e.key === 'Backspace' || e.code === 'Backspace' ? seq.backspacePulse() : seq.nextStep();
      setProgress(seq.getProgress());
      strikePulse(evt, `MIDI ${evt.midi ?? '—'}`);
    } else {
      strikePulse(mapped, `MIDI ${mapped.midi ?? 'chord'}`);
    }
  };

  const handleCompositionEnd = (e: CompositionEvent) => {
    if (!e.data || performance.now() - lastKeyPulseAtRef.current < 45) return;
    lastKeyPulseAtRef.current = performance.now();
    const evt = typingMode === 'melody'
      ? sequencerRef.current.nextStep()
      : { kind: 'key' as const, xRatio: 0.5, midi: 64, isBlack: false, intensity: 0.85 };
    if (typingMode === 'melody') setProgress(sequencerRef.current.getProgress());
    strikePulse(evt, `MIDI ${evt.midi ?? 'IME'}`);
  };

  const hintText = t('oasis.piano.playgroundHint', 'Click, drag, or type to play');

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.atelier.pianoPlayground', 'Sculpted Piano & Acoustics')}</h3>
        <div class="oasis-row">
          {nativeAvail && <span class="oasis-pill ok">{t('oasis.audio.coreAudio', 'CoreAudio Grand Piano')}</span>}
          {typingMode === 'melody' && (
            <span class="oasis-pill accent" title={t('oasis.piano.nowPlaying', 'Now Playing')}>
              ♪ {progress.step} / {progress.total}
            </span>
          )}
          <span
            class="oasis-pill oasis-truncate"
            style={{ minWidth: '92px', maxWidth: '240px', justifyContent: 'center', display: 'inline-flex' }}
            title={lastNote || hintText}
          >
            {lastNote || hintText}
          </span>
        </div>
      </div>

      {snapshot.muted && (
        <div class="oasis-between" style={{ padding: '5px 8px', borderRadius: 'var(--oasis-r-sm)', background: 'var(--oasis-s2)', fontSize: '11px' }}>
          <span class="oasis-muted">{t('oasis.atelier.mutedHint', 'Audio is currently muted — visuals play silently.')}</span>
          <button type="button" class="oasis-btn sm" onClick={() => void studioApi.setMuted(false).catch((err) => setLastNote(err instanceof Error ? err.message : 'Unmute failed'))}>
            {t('oasis.audio.unmuteShort', 'Unmute')}
          </button>
        </div>
      )}

      <div class="oasis-between">
        <div class="oasis-seg" role="group" aria-label={t('oasis.piano.typingMode', 'Typing Mode')}>
          <button type="button" data-active={String(typingMode === 'keymap')} onClick={() => { sequencerRef.current.stopPreview(); setPreviewing(false); onSensoryChange({ pianoTypingMode: 'keymap' }); }}>
            {t('oasis.piano.modeKeymap', 'Key-Mapped')}
          </button>
          <button type="button" data-active={String(typingMode === 'melody')} onClick={() => onSensoryChange({ pianoTypingMode: 'melody' })}>
            {t('oasis.piano.modeMelody', 'Masterpiece Melody')}
          </button>
        </div>
        {typingMode === 'melody' ? (
          <div class="oasis-row" style={{ gap: '6px' }}>
            <div class="oasis-seg" role="group" aria-label={t('oasis.piano.loopMode', 'Playback')}>
              <button type="button" data-active={String(melodyLoop === 'repeat')} onClick={() => onSensoryChange({ pianoMelodyLoop: 'repeat' })}>
                {t('oasis.piano.loopRepeat', 'Repeat')}
              </button>
              <button type="button" data-active={String(melodyLoop === 'queue')} onClick={() => onSensoryChange({ pianoMelodyLoop: 'queue' })}>
                {t('oasis.piano.loopQueue', 'Queue')}
              </button>
            </div>
            <button type="button" class="oasis-btn sm primary" onClick={toggleMelodyPreview}>
              <IconPlay size={11} />
              {previewing ? t('oasis.piano.stopPreview', 'Stop') : t('oasis.piano.preview', 'Preview')}
            </button>
          </div>
        ) : (
          <button type="button" class="oasis-btn sm primary" onClick={() => strikePulse({ kind: 'previewChord', intensity: 0.92 }, `${scale} ${t('oasis.piano.chord', 'Chord')}`)}>
            <IconPlay size={11} />
            {t('oasis.piano.chord', 'Chord')}
          </button>
        )}
      </div>

      <div class="oasis-seg" role="group" aria-label={t('oasis.stage.acoustics', 'Acoustic timbre')} style={{ flexWrap: 'wrap' }}>
        {PIANO_VOICES.map((v) => (
          <button key={v.id} type="button" data-active={String(snapshot.voice === v.id)} onClick={() => onVoiceChange(v.id)}>
            {t(v.key, v.fallback)}
          </button>
        ))}
      </div>

      <div class="oasis-grid-2x2">
        {typingMode === 'melody' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '68px 1fr', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
            <span class="oasis-muted">{t('oasis.piano.melodyTrack', 'Melody Piece')}</span>
            <select
              class="oasis-select"
              aria-label={t('oasis.piano.melodyTrack', 'Melody Piece')}
              value={melodyTrack}
              onChange={(e) => { sequencerRef.current.stopPreview(); setPreviewing(false); onSensoryChange({ pianoMelodyTrack: (e.target as HTMLSelectElement).value as PianoMelodyTrack }); }}
            >
              {MELODY_TRACK_IDS.map((id) => (
                <option key={id} value={id}>{t(MELODY_TRACK_KEYS[id].key, MELODY_TRACK_KEYS[id].fallback)}</option>
              ))}
            </select>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '68px 1fr', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
            <span class="oasis-muted">{t('oasis.atelier.harmonicScale', 'Scale')}</span>
            <select class="oasis-select" aria-label={t('oasis.atelier.harmonicScale', 'Harmonic Scale')} value={scale} onChange={(e) => onSensoryChange({ harmonicScale: (e.target as HTMLSelectElement).value as HarmonicScaleId })}>
              {PIANO_SCALES.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
            </select>
          </div>
        )}
        <label class="oasis-slider">
          <span class="oasis-muted">{t('oasis.atelier.volume', 'Volume')}</span>
          <input type="range" min="0" max="1" step="0.05" value={volume} onInput={(e) => onSensoryChange({ volume: Number((e.target as HTMLInputElement).value) })} />
          <span class="oasis-mono">{Math.round(volume * 100)}%</span>
        </label>
      </div>

      <div ref={wrapRef} class="oasis-piano-stage" style={{ minHeight: `${PIANO_CANVAS_HEIGHT}px` }}>
        <canvas ref={canvasRef} style={{ display: 'block' }} />
      </div>

      {narrow && (
        <div role="group" aria-label={t('oasis.piano.compactKeysAria', 'Compact 2-octave playable keys')} style={{ display: 'grid', gridTemplateColumns: 'repeat(14, minmax(0, 1fr))', gap: '2px', padding: '2px', borderRadius: 'var(--oasis-r-sm)', background: 'var(--oasis-s0)' }}>
          {COMPACT_KEYS.map((k) => {
            const pressed = activeMidi === k.midi;
            return (
              <button
                key={k.midi}
                type="button"
                title={k.note}
                style={{
                  height: '34px', borderRadius: '0 0 4px 4px', fontSize: '8.5px', fontWeight: pressed ? 700 : 500,
                  border: `1px solid ${pressed ? tokens.piano.activeGlow : isDark ? 'rgba(15,23,42,0.45)' : 'rgba(20,24,22,0.18)'}`,
                  background: pressed ? tokens.accent.primary : tokens.piano.whiteKeyTop,
                  color: pressed ? tokens.accent.primaryForeground : '#1b1f27',
                  boxShadow: pressed ? 'inset 0 2px 3px rgba(0,0,0,0.22)' : `0 2px 0 ${tokens.piano.whiteKeyEdge}`,
                  transform: pressed ? 'translateY(1px)' : 'none',
                  transition: 'transform 70ms ease, box-shadow 70ms ease, background-color 90ms ease',
                  padding: '0 0 2px', cursor: 'pointer', display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
                }}
                onClick={() => strikePulse({ kind: 'key', midi: k.midi, xRatio: k.xRatio, isBlack: false, intensity: 0.92 }, k.note)}
              >
                {k.note[0]}
              </button>
            );
          })}
        </div>
      )}

      <div class="oasis-between">
        <input class="oasis-input" style={{ flex: 1, minWidth: '150px' }} placeholder={hintText} value={draft} onInput={(e) => setDraft((e.target as HTMLInputElement).value)} onKeyDown={handleKeyDown} onCompositionEnd={handleCompositionEnd} />
        <div class="oasis-seg" role="group" aria-label={t('oasis.stage.visualizer', 'Visualizer')} style={{ flexWrap: 'wrap' }}>
          {PIANO_MODES.map((m) => (
            <button key={m.id} type="button" data-active={String(pianoMode === m.id)} onClick={() => onSensoryChange({ pianoMode: m.id })}>
              {t(m.key, m.fallback)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
