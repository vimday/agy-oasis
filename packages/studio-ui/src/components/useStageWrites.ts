import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { createDefaultOasisConfig, SCENE_PRESET_PATCHES, type DesktopPetConfig } from '@agy-oasis/protocol/browser';
import type { TranslatorFn } from '../App.js';
import type { StudioSensoryPatch, StudioTransport } from '../transport.js';
import type { AcousticVoice, PianoMode, ScenePreset, StudioSnapshot } from '../types.js';

type StageSettings = StudioSensoryPatch & {
  voice?: AcousticVoice;
  muted?: boolean;
  desktopPet?: Partial<DesktopPetConfig>;
};

const DEFAULT_DESKTOP_PET: DesktopPetConfig = createDefaultOasisConfig().desktopPet;

function mergePet(...parts: Array<Partial<DesktopPetConfig> | undefined>): Partial<DesktopPetConfig> | undefined {
  let out: Partial<DesktopPetConfig> | undefined;
  for (const part of parts) {
    if (part && Object.keys(part).length) out = out ? { ...out, ...part } : { ...part };
  }
  return out;
}

type Fields = StageSettings & { scene?: ScenePreset };
type Action = StageSettings | ScenePreset;
type Intent = Action | ((snapshot: StudioSnapshot) => StageSettings);

// Flatten only the preset's own fields. Everything else (device availability,
// mirroring, track, volume, etc.) must continue to come from live snapshots.
function fields(action: Action): Fields {
  if (typeof action !== 'string') return action;
  const { sensory, theme } = SCENE_PRESET_PATCHES[action];
  const preset: Fields = { scene: action };
  if (sensory?.acousticEngine) preset.voice = sensory.acousticEngine === 'native-grand' ? 'grand' : sensory.acousticEngine;
  if (sensory?.muted !== undefined) preset.muted = sensory.muted;
  if (sensory?.entityMode) preset.entityMode = sensory.entityMode;
  if (sensory?.instrumentArchetype) preset.instrumentArchetype = sensory.instrumentArchetype;
  if (sensory?.pianoMode) preset.pianoMode = sensory.pianoMode;
  if (theme?.borderBeamEnabled !== undefined) preset.borderBeam = theme.borderBeamEnabled;
  if (theme?.perimeterRingEnabled !== undefined) preset.perimeterRing = theme.perimeterRingEnabled;
  return preset;
}

export function stageSnapshotPatch(snapshot: StudioSnapshot, action: Action): Partial<StudioSnapshot> {
  const { scene, voice, muted, harmonicScale, nativeAudioBridge: _bridge, desktopPet, ...settings } = fields(action);
  const next: Partial<StudioSnapshot> = {};
  if (scene) next.scene = scene;
  if (voice !== undefined) next.voice = voice;
  if (muted !== undefined) next.muted = muted;
  if (desktopPet && Object.keys(desktopPet).length) {
    next.desktopPet = { ...DEFAULT_DESKTOP_PET, ...snapshot.desktopPet, ...desktopPet };
  }
  if (snapshot.sensory && (harmonicScale || Object.keys(settings).length)) {
    next.sensory = { ...snapshot.sensory, ...settings, ...(harmonicScale ? { scale: harmonicScale } : {}) };
  }
  return next;
}

export function toggleStageSound({ muted, voice }: Pick<StudioSnapshot, 'muted' | 'voice'>): StageSettings {
  // Zen and Studio can both ship with the acoustic engine off. Unmuting alone is then silent.
  return voice === 'off' ? { muted: false, voice: 'felt' } : { muted: !muted };
}

interface Queue {
  latest: StudioSnapshot;
  active?: Action;
  lastPianoMode?: PianoMode;
  scene?: ScenePreset;
  reset?: boolean;
  settings: StageSettings;
  settled: Fields;
  drain?: Promise<void>;
  hostPending: number;
  hostSeq: number;
  disposed: boolean;
  error: string;
}

function preview(snapshot: StudioSnapshot, q: Queue): StudioSnapshot {
  const active = q.active ? fields(q.active) : undefined;
  const scene = q.scene ? fields(q.scene) : undefined;
  const desktopPet = mergePet(q.settled.desktopPet, active?.desktopPet, scene?.desktopPet, q.settings.desktopPet);
  const overlay: Fields = { ...q.settled, ...active, ...scene, ...q.settings, ...(desktopPet ? { desktopPet } : {}) };
  return { ...snapshot, ...stageSnapshotPatch(snapshot, overlay) };
}

function value(snapshot: StudioSnapshot, key: keyof Fields) {
  if (key === 'voice' || key === 'muted' || key === 'scene') return snapshot[key];
  if (key !== 'nativeAudioBridge' && key !== 'desktopPet') return snapshot.sensory?.[key === 'harmonicScale' ? 'scale' : key];
}

function unchanged(snapshot: StudioSnapshot, action: Action) {
  if (typeof action === 'string') return action === snapshot.scene;
  return (Object.keys(action) as Array<keyof StageSettings>).every((key) => {
    if (key === 'desktopPet') {
      const patch = action.desktopPet;
      if (!patch) return true;
      const cur = snapshot.desktopPet ?? DEFAULT_DESKTOP_PET;
      return (Object.keys(patch) as Array<keyof DesktopPetConfig>).every((k) => patch[k] === cur[k]);
    }
    return action[key] === value(snapshot, key);
  });
}

// Send one scene and one merged settings patch after the in-flight write.
// A newer scene supersedes only the fields it defines.
function queueChange(q: Queue, action: Action, reset: boolean) {
  if (typeof action !== 'string') {
    if (action.voice && action.voice !== 'grand') delete q.settings.nativeAudioBridge;
    const desktopPet = mergePet(q.settings.desktopPet, action.desktopPet);
    Object.assign(q.settings, action, desktopPet ? { desktopPet } : {});
    return;
  }
  q.scene = action;
  q.reset = reset;
  const preset = fields(action);
  for (const key of Object.keys(q.settings) as Array<keyof StageSettings>) {
    if (key in preset || (key === 'nativeAudioBridge' && preset.voice)) delete q.settings[key];
  }
}

// A host can echo the pending value before rejecting the write. Revert only
// those echoes, preserving unrelated changes received while waiting.
function rollback(q: Queue, before: StudioSnapshot, attempted: Fields) {
  for (const key of Object.keys(attempted) as Array<keyof Fields>) {
    if (key === 'desktopPet' && attempted.desktopPet) {
      const latestPet = q.latest.desktopPet ?? DEFAULT_DESKTOP_PET;
      const beforePet = before.desktopPet ?? DEFAULT_DESKTOP_PET;
      const reverted: Partial<DesktopPetConfig> = {};
      for (const k of Object.keys(attempted.desktopPet) as Array<keyof DesktopPetConfig>) {
        if (latestPet[k] === attempted.desktopPet[k]) Object.assign(reverted, { [k]: beforePet[k] });
      }
      if (Object.keys(reverted).length) q.settled.desktopPet = { ...q.settled.desktopPet, ...reverted };
      continue;
    }
    if (value(q.latest, key) === attempted[key]) Object.assign(q.settled, { [key]: value(before, key) });
  }
}

// Own the queue at the window level. Switching pages does not cancel or reorder
// intents, but switching hosts invalidates callbacks and drops unsent changes.
export function useStageWrites(
  api: StudioTransport, confirmed: StudioSnapshot, publish: (patch: Partial<StudioSnapshot>) => void, t: TranslatorFn,
) {
  const q = useMemo<Queue>(() => ({ latest: confirmed, settings: {}, settled: {}, hostPending: 0, hostSeq: 0, disposed: false, error: '' }), [api]);
  const [, redraw] = useState(0);
  const update = () => { if (!q.disposed) redraw((v) => v + 1); };
  const setError = (message: string) => { q.error = message; update(); };
  useLayoutEffect(() => () => { q.disposed = true; }, [q]);
  useLayoutEffect(() => { q.latest = confirmed; }, [q, confirmed]);

  const submit = async (action: Action) => {
    const result = typeof action === 'string' ? await api.setScene(action) : await api.updateSettings({ ...action });
    if (result && typeof result === 'object' && 'ok' in result && result.ok === false) {
      throw new Error(t('oasis.stage.stageUpdateFailed'));
    }
  };
  // The embedded page and quick controls must enter the same queue in click
  // order. The host already publishes optimistic snapshots and rolls them back.
  const submitToHost = async (action: Action) => {
    const seq = ++q.hostSeq;
    q.hostPending++;
    update();
    try { await submit(action); }
    catch (err) {
      if (seq === q.hostSeq) q.error = err instanceof Error ? err.message : t('oasis.stage.stageUpdateFailed');
    }
    finally { q.hostPending--; update(); }
  };

  const drain = async () => {
    while (!q.disposed && (q.scene || Object.keys(q.settings).length)) {
      const action = q.scene ?? q.settings;
      const force = q.reset;
      if (q.scene) { q.scene = undefined; q.reset = false; }
      else q.settings = {};
      const before = { ...q.latest, ...stageSnapshotPatch(q.latest, q.settled) };
      if (!force && unchanged(before, action)) continue;
      q.active = action;
      q.lastPianoMode = before.sensory?.pianoMode;
      try {
        await submit(action);
        if (q.disposed) return;
        const done = fields(action);
        const desktopPet = mergePet(q.settled.desktopPet, done.desktopPet);
        Object.assign(q.settled, done, desktopPet ? { desktopPet } : {});
      } catch (err) {
        rollback(q, before, fields(action));
        if (typeof action !== 'string' || !q.scene || unchanged(before, q.scene)) {
          q.error = err instanceof Error ? err.message : t('oasis.stage.stageUpdateFailed');
        }
      } finally {
        q.active = undefined;
        q.lastPianoMode = undefined;
      }
      update();
    }
    if (!q.disposed && Object.keys(q.settled).length) {
      const patch = stageSnapshotPatch(q.latest, q.settled);
      q.latest = { ...q.latest, ...patch };
      q.settled = {};
      publish(patch);
    }
    q.drain = undefined;
    update();
  };

  const save = (intent: Intent, reset = false): Promise<void> => {
    if (q.disposed) return Promise.resolve();
    const current = preview(q.latest, q);
    // Resolve toggles against what the user sees, even during a slow request.
    const action = typeof intent === 'function' ? intent(current) : intent;
    if (!reset && unchanged(current, action)) return q.drain ?? Promise.resolve();
    q.error = '';
    if (api.hostManagedStageWrites === true) return submitToHost(action);
    queueChange(q, action, reset);
    q.drain ??= Promise.resolve().then(drain);
    update();
    return q.drain;
  };

  const busy = !!q.drain || q.hostPending > 0;
  const snapshot = q.drain ? preview(confirmed, q) : confirmed;
  // Never start a new visualizer or enable the audio relay until the host accepts the scene.
  const pendingScene = q.scene || typeof q.active === 'string';
  const pendingSound = (action?: Action) =>
    typeof action === 'object' && (
      action.muted !== undefined || action.voice !== undefined ||
      (action.volume !== undefined && action.volume > 0 && (confirmed.sensory?.volume ?? 0) === 0)
    );
  let pianoSnapshot = snapshot;
  if (pendingScene || pendingSound(q.active) || pendingSound(q.settings)) {
    pianoSnapshot = { ...snapshot, muted: true };
    if (pendingScene && snapshot.sensory) {
      const pianoMode = q.lastPianoMode ?? confirmed.sensory?.pianoMode ?? 'off';
      pianoSnapshot.sensory = { ...snapshot.sensory, pianoMode };
    }
  }
  return { snapshot, pianoSnapshot, save, busy, error: q.error, setError, resetMode: () => save(snapshot.scene, true) };
}
