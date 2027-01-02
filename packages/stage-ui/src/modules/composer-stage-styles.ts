import { isAudioSuppressed } from '@agy-oasis/protocol';
import {
  LIVING_STAGE_CSS, PAD_X, PERIMETER_RING_CSS, PIANO_KEYBED_TOP, isExtraStageMode, resolveStageTopFootY,
  type LivingStageState,
} from '@agy-oasis/sensory-engine';
import { SHADOW_POLARITY_CSS } from '../shadow-theme.js';
import { wantsAmbient } from '../stage-audio.js';
import type { StageState } from '../types.js';

export const STAGE_OVERLAY_CSS = `
${SHADOW_POLARITY_CSS}
:host{position:absolute;pointer-events:none;overflow:visible;z-index:30}
.oasis-shadow-root{width:100%;height:100%}
.oasis-stage-shell{position:relative;width:100%;height:100%;pointer-events:none;overflow:visible}
.oasis-beam-canvas{position:absolute;pointer-events:none;z-index:1}
.oasis-ring-wrap{position:absolute;inset:-2px;z-index:1;pointer-events:none;overflow:visible;transition:opacity var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-ring-wrap:has([data-spotlight="1"]){z-index:6}
.oasis-stage-shell[data-beam-active="1"] .oasis-ring-wrap{opacity:0}
.oasis-stage-shell[data-beam-active="1"] .oasis-ring-wrap:not(:has([data-spotlight="1"])) :is(.oasis-pr-wave-a,.oasis-pr-wave-b){animation:none}
.oasis-stage-shell[data-beam-active="1"] .oasis-ring-wrap:not(:has([data-spotlight="1"])) .oasis-pr-veil-wrap{filter:none}
.oasis-stage-shell[data-beam-active="1"] .oasis-ring-wrap:has([data-spotlight="1"]){opacity:1}
.oasis-piano-wrap{position:absolute;left:0;top:calc(var(--oasis-deck-lift,0px) * -1);width:100%;height:0;overflow:visible;z-index:2;pointer-events:none;transition:opacity var(--oasis-motion-press) var(--oasis-motion-ease),transform var(--oasis-motion-press) var(--oasis-motion-ease),top var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-piano-canvas{position:absolute;left:0;bottom:0;display:block;pointer-events:none}
.oasis-piano-canvas[data-interactive="1"]{pointer-events:auto;cursor:pointer;touch-action:none;clip-path:inset(${PIANO_KEYBED_TOP}px var(--oasis-piano-pad,${PAD_X}px) 0 var(--oasis-piano-pad,${PAD_X}px))}
.oasis-piano-canvas[data-interactive="runner"]{pointer-events:auto;cursor:pointer;touch-action:none;clip-path:inset(0 var(--oasis-piano-pad,${PAD_X}px) 0 var(--oasis-piano-pad,${PAD_X}px))}
.oasis-piano-canvas[data-borderless="1"]{background:transparent;border:0;box-shadow:none;-webkit-mask-image:linear-gradient(to right,transparent 0%,#000 4%,#000 96%,transparent 100%),linear-gradient(to bottom,transparent 0%,#000 4%,#000 100%);-webkit-mask-composite:source-in;mask-image:linear-gradient(to right,transparent 0%,#000 4%,#000 96%,transparent 100%),linear-gradient(to bottom,transparent 0%,#000 4%,#000 100%);mask-composite:intersect}
.oasis-living-wrap{position:absolute;left:0;top:calc(var(--oasis-deck-lift,0px) * -1);width:100%;height:0;z-index:4;overflow:visible;pointer-events:none;transition:opacity var(--oasis-motion-press) var(--oasis-motion-ease),transform var(--oasis-motion-press) var(--oasis-motion-ease),top var(--oasis-motion-press) var(--oasis-motion-ease)}
.oasis-stage-shell[data-yielded="1"] .oasis-piano-wrap,.oasis-stage-shell[data-yielded="1"] .oasis-living-wrap{opacity:0!important;transform:translateY(6px);pointer-events:none!important}
.oasis-stage-shell[data-yielded="1"] .oasis-piano-canvas{pointer-events:none!important}
@media (prefers-reduced-motion:reduce){.oasis-stage-shell,.oasis-stage-shell *{transition:none!important;animation:none!important}}
${PERIMETER_RING_CSS}
${LIVING_STAGE_CSS}
`;

export const isStageVisualSuppressed = (s: StageState): boolean =>
  Boolean(s.config.sensory.autoMuteOnMirror && s.isScreenMirrored);

export function needsAnyStageVisual(s: StageState): boolean {
  const visSuppressed = isStageVisualSuppressed(s);
  return (
    s.config.theme.borderBeamEnabled ||
    s.config.theme.perimeterRingEnabled ||
    s.config.theme.params.composerFocusStyle === 'ring' ||
    s.config.sensory.entityMode !== 'off' ||
    (!visSuppressed && (s.config.sensory.pianoMode !== 'off' || !isAudioSuppressed(s.config.sensory) || wantsAmbient(s.config.sensory)))
  );
}

export function resolveStageBottomReservePx(s: StageState, suppressed: boolean, yielded: boolean): number {
  if (suppressed || yielded) return 0;
  const pm = s.config.sensory.pianoMode;
  const hasEnt = s.config.sensory.entityMode !== 'off';
  const visPx = pm === 'band' || pm === 'duel' || isExtraStageMode(pm) ? 60
    : pm === 'melodyhop' ? 46
      : pm === 'piano' || pm === 'cyberrun' || pm === 'spacewalk' || pm === 'cyberpunk' ? 34
        : pm === 'spectrum' || pm === 'pulse' ? 18 : 0;
  if (!hasEnt) return visPx;
  const footPx = Math.abs(resolveStageTopFootY({ visualizerMode: pm, muted: false } as LivingStageState));
  const actorPx = s.petScale === 4 ? 64 : s.petScale === 3 ? 48 : 40;
  return Math.max(visPx, footPx + actorPx + 12);
}
