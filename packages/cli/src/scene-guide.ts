import { SCENE_PRESET_PATCHES, ScenePresetSchema, type ScenePreset } from '@agy-oasis/protocol';

function sound(id: ScenePreset) {
  return SCENE_PRESET_PATCHES[id].sensory?.muted ? 'muted' : 'sound on';
}

export const sceneGuide = {
  zen:    { name: 'Zen',    role: 'Focus',      defaults: 'No progress effects, ' + sound('zen') },
  studio: { name: 'Studio', role: 'Track work', defaults: 'Band, progress and speed, ' + sound('studio') },
  stage:  { name: 'Stage',  role: 'Play',       defaults: 'Piano keys and companion, ' + sound('stage') },
} satisfies Record<ScenePreset, { name: string; role: string; defaults: string }>;

export function sceneHelp(hotkeys = false) {
  return ScenePresetSchema.options.map((id, index) => {
    const { role, defaults } = sceneGuide[id];
    const label = hotkeys ? `${index + 1} ${id}` : id;
    return `${label.padEnd(hotkeys ? 10 : 8)}${role.padEnd(11)}· ${defaults}`;
  }).join('\n');
}
