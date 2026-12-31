/**
 * Lean Studio-safe entry point for `@agy-oasis/sensory-engine`.
 * Exports everything `studio-ui` consumes WITHOUT eagerly pulling the 15 interactive
 * stage/game renderers (~150 KB), which are shared from `stage-ui` in Hub CDP or
 * lazily loaded via `/studio-visualizers.js` on Sidecar HTTP.
 */
export * from './types.js';
export * from './motion-clock.js';
export * from './piano-keymap.js';
export * from './piano-melody.js';
export * from './extra-stage-ids.js';
export * from './visualizer-registry.js';
export * from './piano-physics.js';
export * from './piano-engine.js';
export * from './ambient-soundscape.js';
export * from './audio-engine.js';
export * from './progress-orb.js';
export * from './builtin-companions.js';
export * from './pet-pose-map.js';
export * from './pet-lip-sync.js';
export * from './vector-companions.js';
