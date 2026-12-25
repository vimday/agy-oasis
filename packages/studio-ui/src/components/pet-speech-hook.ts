import {
  IDLE_SPEECH_FRAME,
  buildSpeechTimeline,
  sampleSpeechFrame,
  shouldShowTalkSprite,
  type PetSpeechFrame,
  type VectorCompanionId,
} from '@agy-oasis/sensory-engine';
import { useEffect, useState } from 'preact/hooks';

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Drives a deterministic ~18fps syllable lip-sync loop whenever `quipSeq` bumps.
 * Stops cleanly at 0% idle CPU once the phrase finishes or `prefers-reduced-motion` is on.
 */
export function usePetSpeechCadence(
  quipText: string,
  quipSeq: number,
  character: VectorCompanionId,
  activePoseKey: string,
): { speech: PetSpeechFrame; showTalk: boolean } {
  const [speech, setSpeech] = useState<PetSpeechFrame>(IDLE_SPEECH_FRAME);

  useEffect(() => {
    if (quipSeq <= 0 || !quipText.trim() || reducedMotion() || typeof requestAnimationFrame !== 'function') {
      setSpeech(IDLE_SPEECH_FRAME);
      return;
    }
    const timeline = buildSpeechTimeline(quipText, character, 3200);
    if (timeline.totalMs <= 0) { setSpeech(IDLE_SPEECH_FRAME); return; }
    const startMs = performance.now();
    let rafId = 0;
    let lastTick = 0;
    let cancelled = false;

    const step = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startMs;
      if (elapsed >= timeline.totalMs) { setSpeech(IDLE_SPEECH_FRAME); return; }
      if (now - lastTick >= 52) {
        lastTick = now;
        setSpeech(sampleSpeechFrame(timeline, elapsed));
      }
      rafId = requestAnimationFrame(step);
    };
    setSpeech(sampleSpeechFrame(timeline, 1));
    rafId = requestAnimationFrame(step);
    return () => { cancelled = true; cancelAnimationFrame(rafId); };
  }, [character, quipSeq, quipText]);

  return {
    speech,
    showTalk: shouldShowTalkSprite(character, activePoseKey, speech),
  };
}
