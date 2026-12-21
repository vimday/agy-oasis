import { ScenePresetSchema, type ScenePreset } from '@agy-oasis/protocol';

export const sceneGuide = {
  zen:    { name: 'Zen',    role: 'Focus',      defaults: 'No progress effects, muted' },
  studio: { name: 'Studio', role: 'Track work', defaults: 'Melody Hop, progress and speed, sound on' },
  stage:  { name: 'Stage',  role: 'Play',       defaults: 'Piano keys and companion, sound on' },
} satisfies Record<ScenePreset, { name: string; role: string; defaults: string }>;

export function sceneHelp(hotkeys = false) {
  return ScenePresetSchema.options.map((id, index) => {
    const { role, defaults } = sceneGuide[id];
    const label = hotkeys ? `${index + 1} ${id}` : id;
    return `${label.padEnd(hotkeys ? 10 : 8)}${role.padEnd(11)}· ${defaults}`;
  }).join('\n');
}
