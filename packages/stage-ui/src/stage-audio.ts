import { isAudioSuppressed, type SensoryConfig } from '@agy-oasis/protocol';

export function wantsAmbient(sensory: SensoryConfig): boolean {
  return !sensory.muted && (sensory.ambientSoundscape ?? 'off') !== 'off' && (sensory.ambientVolume ?? 0.28) > 0.001;
}

// A pending change to one channel must not interrupt the other.
export interface SoundIntent {
  piano?: boolean;
  ambient?: boolean;
}

export function recordSoundIntent(intent: SoundIntent, prev: SensoryConfig, next: SensoryConfig): void {
  intent.piano ||= !isAudioSuppressed(next) && (isAudioSuppressed(prev) || prev.acousticEngine !== next.acousticEngine);
  intent.ambient ||= wantsAmbient(next) && (!wantsAmbient(prev) || prev.ambientSoundscape !== next.ambientSoundscape);
}

export function awaitingChannel(config: SensoryConfig, pending: SoundIntent[], channel: keyof SoundIntent): boolean {
  const audible = channel === 'ambient' ? wantsAmbient(config) : !isAudioSuppressed(config);
  return audible && pending.some((intent) => intent[channel]);
}
