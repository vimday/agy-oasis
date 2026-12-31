import { resolveEffectiveLocale } from '@agy-oasis/i18n/studio';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  MELODY_TRACK_IDS, MELODY_TRACKS, MelodySequencer, OasisAudioEngine, OasisMotionClock, PianoVisualizerEngine,
  hasVisualizerBundle, isExtraStageMode, isMelodyTypingKey, mapKeyToSpatialPulse, quantizeMidiToScale,
  type NativeAudioRelay, type VisualizerPulseEvent,
} from '@agy-oasis/sensory-engine';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import type { TranslatorFn } from '../App.js';
import { useSearchTarget, useStudioApi } from '../studio-context.js';
import type {
  AcousticVoice, AmbientSoundscape, HarmonicScaleId, PianoMelodyLoopMode, PianoMelodyTrack, PianoMode, PianoTypingMode, StudioSnapshot,
} from '../types.js';
import { CompactKeyboard } from './CompactKeyboard.js';
import { PianoOptions } from './PianoOptions.js';
import { IconChevronDown, IconPlay } from './Icons.js';
import {
  MELODY_TRACK_KEYS, PIANO_SCALES,
  buildPlaygroundPianoPalette, ensureStudioVisualizersScript, noteName, pianoKeyPulse,
} from './piano-playground-meta.js';

export interface PianoPlaygroundProps {
  defaultExpanded: boolean;
  snapshot: StudioSnapshot;
  isDark: boolean;
  tokens: GeneratedThemeTokens;
  onVoiceChange: (voice: AcousticVoice) => void;
  onSensoryChange: (patch: {
    volume?: number; ambientSoundscape?: AmbientSoundscape; ambientVolume?: number; harmonicScale?: HarmonicScaleId; pianoMode?: PianoMode;
    pianoTypingMode?: PianoTypingMode; pianoMelodyTrack?: PianoMelodyTrack; pianoMelodyLoop?: PianoMelodyLoopMode;
  }) => void | Promise<void>;
  onError?: (message: string) => void;
  t: TranslatorFn;
}

export function PianoPlayground({
  snapshot, defaultExpanded, isDark, tokens, onVoiceChange, onSensoryChange, onError, t,
}: PianoPlaygroundProps) {
  const studioApi = useStudioApi();
  const sensory = snapshot.sensory;
  const locale = resolveEffectiveLocale(snapshot.language, snapshot.hostAppearance?.lang);
  const scale = sensory?.scale ?? 'Dmaj9';
  const pianoMode = sensory?.pianoMode ?? 'off';
  const typingMode = sensory?.pianoTypingMode ?? 'melody';
  const melodyTrack = sensory?.pianoMelodyTrack ?? 'clair-de-lune';
  const melodyLoop = sensory?.pianoMelodyLoop ?? 'repeat';
  const nativeAvail = Boolean(sensory?.nativeAudioAvailable);
  const suppressed = Boolean(sensory?.screenMirrored);
  const contextPct = snapshot.sessions[0]?.ctxPercent ?? 0;
  const keyboard = pianoMode === 'piano' || pianoMode === 'off';
  const [draftVolume, setDraftVolume] = useState<number | null>(null);
  const volume = draftVolume ?? sensory?.volume ?? 0.45;
  const silent = suppressed || sensory?.soundPending || snapshot.muted || snapshot.voice === 'off' || volume === 0;
  const [expanded, setExpanded] = useState(defaultExpanded);
  const toggle = useRef<HTMLButtonElement>(null);
  useSearchTarget('oasis.atelier.pianoPlayground', () => {
    setExpanded(true);
    toggle.current?.focus?.({ preventScroll: true });
    toggle.current?.scrollIntoView?.({ block: 'start' });
  });
  const volumeRevision = useRef(0);
  const volumeInput = useRef<HTMLInputElement>(null);
  const [sequence] = useState(() => new MelodySequencer(melodyTrack, melodyLoop));
  const [progress, setProgress] = useState(() => sequence.getProgress());
  const [previewStep, setPreviewStep] = useState<number | null>(null);
  const [activeMidi, setActiveMidi] = useState<number | null>(null);
  const [narrow, setNarrow] = useState(false);
  const compact = narrow && keyboard;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pianoRef = useRef<PianoVisualizerEngine | null>(null);
  const audioRef = useRef<OasisAudioEngine | null>(null);
  const activeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKeyPulseAtRef = useRef(-Infinity);
  const onSensoryChangeRef = useRef(onSensoryChange);
  onSensoryChangeRef.current = onSensoryChange;

  // preact/compat maps JSX onChange to input. Use the native change event so
  // dragging previews every position but commits only the final value.
  useLayoutEffect(() => {
    const input = volumeInput.current;
    if (!input) return;
    const commit = async () => {
      const revision = ++volumeRevision.current;
      try { await onSensoryChangeRef.current({ volume: input.valueAsNumber }); }
      finally { if (revision === volumeRevision.current) setDraftVolume(null); }
    };
    input.addEventListener('change', commit);
    return () => input.removeEventListener('change', commit);
  }, []);

  const nativeRelay: NativeAudioRelay = ({ notes, volume }) => {
    const message = t('oasis.stage.voiceUpdateFailed');
    void studioApi.callRpc<{ ok: boolean }>('sensory.pianoNotes', { notes, volume })
      .then((r) => { if (!r.ok || r.data?.ok === false) onError?.(r.error?.message ?? message); })
      .catch((err) => onError?.(err instanceof Error ? err.message : message));
  };

  const audioConfig = {
    timbre: snapshot.voice === 'grand' ? 'native-grand' as const : snapshot.voice,
    scale, volume, muted: silent, nativeRelay: nativeAvail ? nativeRelay : null,
  };
  useLayoutEffect(() => {
    audioRef.current?.updateConfig(audioConfig);
  }, [snapshot.voice, scale, volume, silent, nativeAvail, snapshot.language, snapshot.hostAppearance?.lang, onError, studioApi]);

  const stopPreview = () => {
    if (!sequence.isPreviewing()) return;
    sequence.stopPreview();
    setPreviewStep(null);
    audioRef.current?.sleepImmediate();
  };

  useLayoutEffect(() => {
    stopPreview();
    sequence.setTrack(melodyTrack);
    sequence.setLoopMode(melodyLoop);
    setProgress(sequence.getProgress());
  }, [melodyTrack, melodyLoop, typingMode, snapshot.scene, snapshot.voice, pianoMode, silent, suppressed]);

  useEffect(() => {
    sequence.setOnTrackAdvance((nextTrack) => onSensoryChangeRef.current({ pianoMelodyTrack: nextTrack }));
    const cancelWhenHidden = () => {
      if (!document.hidden) return;
      if (sequence.isPreviewing()) stopPreview();
      else audioRef.current?.sleepImmediate();
    };
    document.addEventListener('visibilitychange', cancelWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', cancelWhenHidden);
      sequence.setOnTrackAdvance(null);
      sequence.stopPreview();
    };
  }, []);

  const highlight = (midi: number) => {
    setActiveMidi(midi);
    if (activeTimerRef.current) clearTimeout(activeTimerRef.current);
    activeTimerRef.current = setTimeout(() => { activeTimerRef.current = null; setActiveMidi(null); }, 220);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!expanded || !canvas || !wrap) return;
    const clock = new OasisMotionClock({ fpsCap: 0 });
    const piano = new PianoVisualizerEngine(clock, 'studio-piano-playground');
    const audio = new OasisAudioEngine(audioConfig);
    pianoRef.current = piano;
    audioRef.current = audio;
    piano.attach(canvas, wrap, {
      onKeyStrike: (hit, pulse) => {
        stopPreview();
        highlight(hit.midi);
        audio.unlock();
        audio.triggerPulse(pianoKeyPulse(hit.midi, pulse.intensity), 'piano');
      },
      onRunnerAction: (action, xRatio, midi, bonusMidi) => {
        stopPreview();
        audio.unlock();
        const noteMidi = typeof midi === 'number' ? midi : action === 'dash' ? 76 : 69;
        highlight(noteMidi);
        const hopNotes = typeof bonusMidi === 'number'
          ? [{ midi: noteMidi, durationMs: 680, vel: 0.72 }, { midi: bonusMidi, durationMs: 740, vel: 0.62 }]
          : [{ midi: noteMidi, durationMs: action === 'glide' ? 460 : 620, vel: action === 'glide' ? 0.56 : 0.7 }];
        audio.triggerPulse(
          typeof midi === 'number'
            ? { kind: 'key', xRatio, midi: noteMidi, intensity: action === 'catch' || action === 'clash' || action === 'solo' || action === 'encore' ? 0.84 : action === 'chime' || action === 'strike' ? 0.72 : action === 'glide' ? 0.52 : 0.62, bypassQuantize: true, notes: hopNotes }
            : { kind: 'key', xRatio, midi: noteMidi, intensity: action === 'dash' ? 0.56 : 0.44 },
          typeof midi === 'number' ? 'melodyhop' : 'cyberrun',
        );
      },
    });
    let lastW = 0, resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const commitResize = (w: number) => { setNarrow(w < 400); piano.syncSize(w); piano.drawIfDirty(); };
    const onResize = () => {
      const w = wrap.clientWidth;
      if (!w || w === lastW) return;
      const first = lastW === 0; lastW = w;
      if (first || typeof setTimeout !== 'function') { commitResize(w); return; }
      if (canvasRef.current) canvasRef.current.style.width = `${w}px`;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { resizeTimer = null; commitResize(lastW); }, 90);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(wrap); onResize();
    return () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      if (activeTimerRef.current) clearTimeout(activeTimerRef.current);
      ro?.disconnect(); piano.detach(); audio.dispose(); clock.dispose();
      pianoRef.current = null; audioRef.current = null;
    };
  }, [expanded]);

  useEffect(() => {
    const mode = compact ? 'off' : keyboard ? 'piano' : pianoMode;
    const syncCfg = () => pianoRef.current?.updateConfig({
      mode, themeSlug: snapshot.theme.preset, isDark,
      accentHex: tokens.accent.primary, paletteOverride: buildPlaygroundPianoPalette(tokens, isDark),
      contextPct, locale, muted: suppressed,
    });
    syncCfg();
    if (!expanded || mode === 'off' || mode === 'piano' || mode === 'spectrum' || mode === 'pulse' || hasVisualizerBundle()) return;
    return ensureStudioVisualizersScript(() => { pianoRef.current?.syncRegisteredVisualizers(); syncCfg(); });
  }, [expanded, pianoMode, compact, snapshot.theme.preset, isDark, tokens.accent.primary, tokens.piano, contextPct, locale, suppressed]);

  const strike = (pulse: VisualizerPulseEvent) => {
    if (typeof pulse.midi === 'number') highlight(pulse.midi);
    pianoRef.current?.pulse(pulse);
    audioRef.current?.unlock();
    audioRef.current?.triggerPulse(pulse, keyboard ? 'piano' : pianoMode);
  };

  const togglePreview = () => {
    if (suppressed) return;
    if (sequence.isPreviewing()) { stopPreview(); return; }
    if (typingMode === 'keymap') {
      const notes = [60, 64, 67, 74].map((midi, i) => ({ midi: quantizeMidiToScale(midi, scale), delayMs: i * 42 }));
      strike({ kind: 'melodyPreview', midi: notes.at(-1)?.midi, notes, bypassQuantize: true, intensity: 0.74 });
      return;
    }
    let step = 0;
    sequence.previewTrack(melodyTrack, (pulse) => {
      setPreviewStep(++step);
      strike(pulse);
    }, () => setPreviewStep(null));
  };

  const typeNote = (key: VisualizerPulseEvent, backspace = false) => {
    stopPreview();
    lastKeyPulseAtRef.current = performance.now();
    if (typingMode === 'melody') {
      strike(backspace ? sequence.backspacePulse() : sequence.nextStep());
      setProgress(sequence.getProgress());
    } else if (key.midi !== undefined && !key.special) {
      strike(pianoKeyPulse(quantizeMidiToScale(key.midi, scale, 36, 95), key.intensity));
    } else {
      strike(key);
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const backspace = e.code === 'Backspace';
    if (e.metaKey || e.ctrlKey || e.altKey || (!backspace && !isMelodyTypingKey(e))) return;
    const mapped = mapKeyToSpatialPulse(e, { allowComposing: true });
    if (mapped) typeNote(mapped, backspace);
  };

  const handleCompositionEnd = (e: CompositionEvent) => {
    if (!e.data || performance.now() - lastKeyPulseAtRef.current < 45) return;
    typeNote({ kind: 'key', xRatio: 0.5, midi: 64, isBlack: false, intensity: 0.85 });
  };

  const isMelody = typingMode === 'melody';
  const safeTrack = MELODY_TRACK_KEYS[melodyTrack] ? melodyTrack : MELODY_TRACK_IDS[0]!;
  const hint = t('oasis.piano.playgroundHint');
  const title = isMelody ? t(MELODY_TRACK_KEYS[safeTrack].key) : scale;
  const playLabel = previewStep !== null ? t('oasis.piano.stopPreview') : silent ? t('oasis.recap.preview')
    : t(isMelody ? 'oasis.piano.preview' : 'oasis.piano.chord');
  const step = previewStep ?? progress.step;
  const total = previewStep === null ? progress.total : Math.min(progress.total, MELODY_TRACKS[safeTrack].previewStepCount);
  const interactiveStage = pianoMode === 'melodyhop' || pianoMode === 'band' || pianoMode === 'duel' || pianoMode === 'cyberrun' || isExtraStageMode(pianoMode);

  return (
    <section class="oasis-card oasis-playground">
      <div class="oasis-card-head">
        <h3>
          <button class="oasis-piano-toggle" type="button" ref={toggle} aria-expanded={expanded}
            onClick={() => { stopPreview(); setActiveMidi(null); setExpanded(!expanded); }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="m5 3 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            {t('oasis.atelier.pianoPlayground')}
          </button>
        </h3>
        {expanded && <div class="oasis-seg" role="group" aria-label={t('oasis.piano.typingMode')}>
          {(['melody', 'keymap'] as const).map((mode) => (
            <button key={mode} type="button" data-active={String(typingMode === mode)} aria-pressed={typingMode === mode}
              onClick={() => onSensoryChange({ pianoTypingMode: mode })}>
              {t(mode === 'melody' ? 'oasis.piano.modeMelody' : 'oasis.piano.modeKeymap')}
            </button>
          ))}
        </div>}
      </div>

      {expanded && <>
        <div class="oasis-stage-transport">
          <label class="oasis-stage-track">
            <span class="oasis-field-label">{t(isMelody ? 'oasis.piano.melodyTrack' : 'oasis.atelier.harmonicScale')}</span>
            <strong aria-hidden="true">{title} <span><IconChevronDown size={15} /></span></strong>
            {isMelody ? (
              <select value={melodyTrack} onChange={(e) => {
                stopPreview();
                onSensoryChange({ pianoMelodyTrack: e.currentTarget.value as PianoMelodyTrack });
              }}>
                {MELODY_TRACK_IDS.map((id) => <option key={id} value={id}>{t(MELODY_TRACK_KEYS[id].key)}</option>)}
              </select>
            ) : (
              <select value={scale} onChange={(e) => onSensoryChange({ harmonicScale: e.currentTarget.value as HarmonicScaleId })}>
                {PIANO_SCALES.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
              </select>
            )}
          </label>
          <button type="button" class="oasis-btn primary oasis-stage-listen" disabled={suppressed} onClick={togglePreview}>
            {previewStep === null ? <IconPlay /> : <svg width="14" height="14" aria-hidden="true"><rect x="2" y="2" width="10" height="10" rx="2" fill="currentColor" /></svg>}
            {playLabel}
          </button>
        </div>

        <div class="oasis-piano-stage" ref={wrapRef} data-keyboard={String(keyboard)} data-interactive={String(interactiveStage)} data-visualizer={pianoMode}>
          <canvas ref={canvasRef} aria-hidden="true" style={{ display: compact ? 'none' : 'block', cursor: interactiveStage || keyboard ? 'pointer' : undefined }} />
          {compact && <CompactKeyboard label={t('oasis.piano.compactKeysAria')} active={activeMidi}
            play={(midi) => { stopPreview(); strike(pianoKeyPulse(midi)); }} />}
        </div>

        <div class="oasis-stage-performance">
          <input class="oasis-input" aria-label={hint} placeholder={hint} autoComplete="off" spellcheck={false}
            onKeyDown={handleKeyDown} onCompositionEnd={handleCompositionEnd} />
          <div class="oasis-col oasis-stage-meter oasis-mono" data-playing={String(previewStep !== null)}>
            <span>{activeMidi !== null ? noteName(activeMidi) : '♪'}{isMelody && ` · ${step} / ${total}`}</span>
            {isMelody && <div class="oasis-bar"><span style={{ width: `${Math.min(100, total > 0 ? (100 * step) / total : 0)}%` }} /></div>}
          </div>
        </div>

        {silent && <div class="oasis-muted">{t('oasis.atelier.mutedHint')}</div>}
      </>}
      <div class="oasis-stage-strip">
        <label class="oasis-stage-level">
          <span class="oasis-field-label">{t('oasis.atelier.volume')}</span>
          <span class="oasis-stage-range oasis-slider">
            <input ref={volumeInput} type="range" min="0" max="1" step="0.05" value={volume}
              aria-valuetext={`${Math.round(volume * 100)}%`}
              onInput={(e) => { volumeRevision.current++; setDraftVolume(e.currentTarget.valueAsNumber); }} />
            <span class="oasis-mono">{Math.round(volume * 100)}%</span>
          </span>
        </label>
      </div>
      <PianoOptions snapshot={snapshot} onVoiceChange={onVoiceChange} onSensoryChange={onSensoryChange} t={t} />
    </section>
  );
}
