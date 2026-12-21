import { isAudioSuppressed, type ProgressOrbMode } from '@agy-oasis/protocol';
import type { SettingsStore, TriggeredRuleAction } from '@agy-oasis/store';
import type { NativeAudioCompanionBridge } from './audio-bridge.js';

export interface CompanionSessionContext {
  orbMode: ProgressOrbMode;
  lastToolName: string | null;
  model: string;
}

export function moodForOrbMode(mode: ProgressOrbMode): 'idle' | 'working' | 'awaiting' | 'happy' | 'error' | 'sleep' {
  if (mode === 'error') return 'error';
  if (mode === 'breathing') return 'awaiting';
  if (mode === 'done') return 'happy';
  return mode === 'idle' ? 'idle' : 'working';
}

export function dispatchCompanionActions(
  deps: { settings: SettingsStore; audioBridge?: NativeAudioCompanionBridge },
  actions: TriggeredRuleAction[],
  session: CompanionSessionContext,
): void {
  const bridge = deps.audioBridge;
  const scene = actions.findLast((item) => item.action.type === 'switchScene')?.action;
  if (scene?.type === 'switchScene' && scene.scene !== deps.settings.getConfig().scene) {
    deps.settings.applyScenePreset(scene.scene);
  }
  if (!bridge || !bridge.isAvailable()) return;
  const cfg = deps.settings.getConfig();

  if (cfg.sensory.desktopRelay) {
    bridge.send(
      {
        cmd: 'relay',
        visible: session.orbMode !== 'idle',
        mood: moodForOrbMode(session.orbMode),
        label: session.lastToolName ?? session.model,
      },
      { allowWhenAudioDisabled: true },
    );
  }

  const canPlayAudio = cfg.sensory.nativeAudioBridge && !isAudioSuppressed(cfg.sensory, bridge.isScreenMirrored());
  for (const item of actions) {
    const a = item.action;
    if (a.type === 'notify') {
      bridge.send({ cmd: 'notify', title: a.title, body: a.body }, { allowWhenAudioDisabled: true });
    } else if (canPlayAudio && a.type === 'pianoArpeggio') {
      const notes: Array<[number, number, number, number]> = a.notes.map((midi, i) => [midi, Math.round(78 * cfg.sensory.volume), i * 55, 360]);
      bridge.send({ cmd: 'pianoNotes', notes, volume: cfg.sensory.volume });
    } else if (canPlayAudio && a.type === 'chime') {
      bridge.send({
        cmd: 'pianoNotes',
        notes: [[62, Math.round(72 * cfg.sensory.volume), 0, 420], [69, Math.round(68 * cfg.sensory.volume), 75, 520]],
        volume: cfg.sensory.volume,
      });
    }
  }
}
