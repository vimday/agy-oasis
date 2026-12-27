import type { OasisMessageKey } from '@agy-oasis/i18n';
import { SCENE_PRESET_PATCHES, SCENE_PRESETS, type ScenePreset } from '@agy-oasis/protocol/browser';
import type { AcousticVoice, StudioSnapshot } from '../types.js';
import { IconVolume } from './Icons.js';
import { sceneArt, type SceneArtTheme } from './scene-art.js';

const scenes = SCENE_PRESETS;
type Props = {
  scene: ScenePreset;
  onChange: (scene: ScenePreset) => void;
  t: (key: OasisMessageKey) => string;
  isDark?: boolean;
  actual?: string;
  suppressed?: boolean;
  artTheme?: SceneArtTheme;
};

// A track, level or companion selection survives switching modes. Only flag settings
// that explicitly restoring the current preset will actually change.
type ModeState = {
  scene: ScenePreset; muted: boolean; voice: AcousticVoice;
  sensory?: Pick<NonNullable<StudioSnapshot['sensory']>, 'entityMode' | 'instrumentArchetype' | 'pianoMode' | 'borderBeam' | 'perimeterRing'>;
};
export function modeAdjusted({ scene, muted, voice, sensory }: ModeState) {
  const { sensory: sound, theme } = SCENE_PRESET_PATCHES[scene];
  if (!sound) return false;
  if (muted !== sound.muted || (voice === 'grand' ? 'native-grand' : voice) !== sound.acousticEngine) return true;
  if (!sensory) return false;
  return sensory.pianoMode !== sound.pianoMode || sensory.entityMode !== sound.entityMode ||
    (sound.instrumentArchetype !== undefined && sound.instrumentArchetype !== sensory.instrumentArchetype) ||
    sensory.borderBeam !== theme?.borderBeamEnabled || sensory.perimeterRing !== theme?.perimeterRingEnabled;
}

function move(e: KeyboardEvent, index: number) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing || e.keyCode === 229) return;
  const next = (index + 1) % scenes.length;
  const prev = (index + scenes.length - 1) % scenes.length;
  const targets: Record<string, number> = {
    Home: 0, End: scenes.length - 1, ArrowLeft: prev, ArrowRight: next, ArrowUp: prev, ArrowDown: next,
  };
  if (!Object.hasOwn(targets, e.key)) return;
  e.preventDefault();
  e.stopPropagation();
  const group = (e.currentTarget as HTMLElement).parentElement;
  group?.querySelectorAll<HTMLButtonElement>('button')[targets[e.key]]?.focus();
}

export function ScenePicker({ scene, t, onChange, isDark = true, actual, suppressed, artTheme }: Props) {
  const artScheme = isDark ? 'dark' : 'light';
  return (
    <div class="oasis-scene-picker" role="group" aria-label={t('oasis.scene')}>
      {scenes.map((id, i) => {
        const selected = scene === id;
        const hint = t(`oasis.mode.${id}Hint`);
        const detail = selected && suppressed ? t('oasis.pill.autoZen') :
          selected && actual ? t('oasis.mode.custom') + ' · ' + actual : hint;
        return (
          <button type="button" key={id} data-scene={id} aria-pressed={selected} title={hint}
            onKeyDown={(e) => move(e, i)} onClick={() => { if (!selected) onChange(id); }}>
            <img class="oasis-mode-art" src={sceneArt(id, artScheme, artTheme)} width="320" height="150" alt="" draggable={false} />
            <span class="oasis-mode-copy">
              <span class="oasis-mode-label">
                <span class="oasis-mode-title">
                  <strong>{t(`oasis.scene.${id}`)}</strong>
                  {!selected && id === 'stage' && <IconVolume size={12} />}
                </span>
                <span class="oasis-mode-check" aria-hidden="true">
                  {selected && <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                    stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 8.5 3.2 3.2L13 4.5" /></svg>}
                </span>
              </span>
              <span class="oasis-mode-sub">{t(`oasis.mode.${id}`)}</span>
              <span class="oasis-mode-detail">{detail}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
