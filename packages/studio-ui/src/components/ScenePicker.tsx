import type { OasisMessageKey } from '@agy-oasis/i18n';
import { ScenePresetSchema, type ScenePreset } from '@agy-oasis/protocol/browser';

const scenes = ScenePresetSchema.options;
type Props = {
  scene: ScenePreset;
  onChange: (scene: ScenePreset) => void;
  t: (key: OasisMessageKey) => string;
};

// A selection applies a preset. Arrows only move focus so browsing stays silent.
function move(e: KeyboardEvent, index: number) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.keyCode === 229) return;
  const targets: Record<string, number> = {
    Home: 0, End: scenes.length - 1, ArrowLeft: (index + scenes.length - 1) % scenes.length,
    ArrowRight: (index + 1) % scenes.length,
  };
  if (!Object.hasOwn(targets, e.key)) return;
  e.preventDefault();
  e.stopPropagation();
  const group = (e.currentTarget as HTMLElement).parentElement;
  group?.querySelectorAll<HTMLButtonElement>('button')[targets[e.key]]?.focus();
}

function SceneArt({ id }: { id: ScenePreset }) {
  return (
    <svg viewBox="0 0 86 31" width="86" height="31" fill="none" aria-hidden="true"
      stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">
      {id === 'zen' ? <>
        <path fill="currentColor" opacity=".13" stroke="none" d="M0 24 13 15 24 21 37 12 58 23 71 16 86 23V31H0Z" />
        <path d="M51 5a7.5 7.5 0 1 0 7 10A8 8 0 0 1 51 5Z" />
        <path opacity=".63" d="m9 25 15-9 9 5 6-4 10 6 18-4 11 4M35 26h19" />
      </> : id === 'studio' ? <>
        <path fill="currentColor" opacity=".14" stroke="none" d="M5 25 34 5l22 17 9-8 17 11Z" />
        <circle cx="52" cy="11" r="5" fill="currentColor" stroke="none" />
        <path d="m17 23 14-12 9 8 5-4 11 8M11 23h63m-43 4h18" />
        <path opacity=".48" d="m56 23 9-7 11 7M15 14l8-5" />
      </> : <>
        <path d="M7 18h72" opacity=".18" />
        {[7, 13, 6, 19, 11, 24, 14, 8, 17, 10, 4].map((h, i) =>
          <path key={i} d={`M${13 + i * 6} ${17 - h / 2}v${h}`} stroke-width="3.3" opacity={i % 2 ? 1 : .48} />)}
      </>}
    </svg>
  );
}

export function ScenePicker({ scene, t, onChange }: Props) {
  return (
    <div class="oasis-scene-picker" role="group" aria-label={t('oasis.scene')}>
      {scenes.map((id, i) => (
        <button type="button" key={id} data-scene={id} aria-pressed={scene === id} data-active={String(scene === id)}
          onKeyDown={(e) => move(e, i)} onClick={() => { if (scene !== id) onChange(id); }}>
          <SceneArt id={id} /><span>{t(`oasis.scene.${id}`)}</span>
        </button>
      ))}
    </div>
  );
}
