import { BUILTIN_COMPANION_IDS, buildBuiltinCompanionSvg } from './builtin-companions.js';
import type { DesktopPetStyleId } from './pet-pose-map.js';
import { resolveStagePortrait, type StagePortraits } from './living-stage-portraits.js';
import { VECTOR_COMPANION_META, buildVectorCompanionSvg, isVectorCompanionId, type VectorCompanionMood } from './vector-companions.js';
import type { DotMatrixChannel } from './dot-matrix-screen.js';
import { isExtraStageMode } from './interactive-stages.js';
import { buildCrownSvgElement, buildInstrumentSvg, buildMilestonePropSvg } from './living-stage-archetypes.js';
import { computeAdaptiveActorSize, resolveCrownPose, resolveMilestoneTier } from './living-stage-physics.js';
import { STAGE_PLAY_CSS } from './living-stage-play.js';
import type { ProgressOrbEngine } from './progress-orb.js';
import type {
  CompanionPose,
  EntityMode,
  EntityPackDescriptor,
  InstrumentArchetype,
  MilestoneAccessoryId,
  MilestoneTheme,
  OrigamiForm,
  ProgressOrbMode,
  SpriteTier,
  SquadFormation,
  SubagentOrbiter,
  VisualizerMode,
  VisualizerPulseEvent,
} from './types.js';

export interface LivingStageState {
  entityMode: EntityMode;
  instrumentArchetype: InstrumentArchetype;
  origamiForm?: OrigamiForm;
  orbMode?: ProgressOrbMode;
  accentRgb?: readonly [number, number, number];
  species: string;
  companions: readonly string[];
  spriteTier: SpriteTier;
  petScale: 2 | 3 | 4;
  formation: SquadFormation;
  visualizerMode: VisualizerMode;
  contextPct: number;
  status: 'idle' | 'working' | 'reading' | 'waiting' | 'complete' | 'error';
  muted: boolean;
  isDark: boolean;
  accentHex: string;
  socialTheater: boolean;
  terrariumProps: boolean;
  crowns: boolean;
  milestoneTheme: MilestoneTheme;
  dailyPrompts: number;
  isLateNight?: boolean;
  locale?: string;
  leftMarginPx?: number;
  rightMarginPx?: number;
  entityPack?: EntityPackDescriptor | null;
  desktopPetArt?: Readonly<Record<string, string>> | null;
  desktopPetPoses?: Readonly<Record<string, Readonly<Record<string, string>>>> | null;
  desktopPetStyle?: DesktopPetStyleId;
  subagents?: readonly SubagentOrbiter[];
}

export interface LivingStageCallbacks {
  onPulse?: (evt: VisualizerPulseEvent) => void;
  onCompactRequest?: () => void;
  onEntityClick?: (actorIdx: number, species: string) => void;
}

export interface MiniOrbMount {
  engine: ProgressOrbEngine;
  canvas: HTMLCanvasElement;
  attached: boolean;
}

const LIVING_STAGE_BASE_CSS = `
.oasis-ls-stage{position:relative;width:100%;height:0;overflow:visible;pointer-events:none;user-select:none}
.oasis-ls-actors{position:absolute;inset:0;overflow:visible;pointer-events:none}
.oasis-ls-actor{position:absolute;top:4px;left:50%;transform:translate(-50%,-100%);width:max-content;pointer-events:auto;cursor:grab;display:flex;flex-direction:column;align-items:center;border-radius:8px;transition:left .76s cubic-bezier(.22,1,.36,1),top .48s cubic-bezier(.22,1,.36,1),opacity .18s ease}
.oasis-ls-actor:focus-visible{outline:2px solid var(--oasis-accent,#7aa2f7);outline-offset:2px}
.oasis-ls-actor[data-dragging="1"]{transition:none!important;cursor:grabbing;z-index:46}
.oasis-ls-actor[data-edge="left"],.oasis-ls-actor[data-edge="right"]{transform:translate(-50%,-50%)}
.oasis-ls-facing{display:block;width:max-content;transform-origin:50% 100%}
.oasis-ls-actor[data-flip="1"] .oasis-ls-facing{transform:scaleX(-1)}
.oasis-ls-hop{position:relative;width:max-content;transform-origin:50% 100%}
.oasis-ls-visual{position:relative;display:flex;align-items:flex-end;justify-content:center}
.oasis-ls-visual::after{content:'';position:absolute;left:50%;bottom:-1px;width:62%;height:4px;transform:translateX(-50%);border-radius:999px;background:radial-gradient(ellipse at center,rgba(0,0,0,.22) 0%,transparent 72%);pointer-events:none}
.oasis-ls-sprite{display:block;object-fit:contain;filter:drop-shadow(0 2px 3px rgba(0,0,0,.18));transition:transform .16s ease}
.oasis-ls-stage[data-pixelated="1"] .oasis-ls-sprite{image-rendering:pixelated;image-rendering:crisp-edges}
.oasis-ls-actor[data-vector] .oasis-ls-facing{transform:none}.oasis-ls-actor[data-instrument] .oasis-ls-facing{transform:none}
.oasis-ls-actor[data-vector] .oasis-ls-visual::after{display:none}
.oasis-ls-actor[data-vector] .oasis-ls-sprite{image-rendering:auto;filter:none}
.oasis-ls-actor:hover .oasis-ls-sprite{transform:scale(1.06,0.96) translateY(-1px)}
.oasis-ls-crown{position:absolute;left:var(--ax,50%);top:var(--ay,10%);z-index:4;pointer-events:none;line-height:0;transform:translate(-50%,-76%) rotate(var(--arot,0deg))}
.oasis-ls-crown[data-hidden="1"]{opacity:0}
.oasis-ls-prop{position:absolute;left:calc(100% + 5px);bottom:0;z-index:3;pointer-events:none;line-height:0}
.oasis-ls-prop[data-inward="1"]{left:auto;right:calc(100% + 5px)}
.oasis-ls-bubble{position:absolute;left:50%;top:-54px;transform:translate(-50%,-100%);z-index:49;max-width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:4px 10px;border-radius:9px;font-size:11px;font-weight:500;line-height:1.35;background:var(--oasis-glass-surface,var(--oasis-glass-bg,var(--popover,#1f1f23)));backdrop-filter:blur(14px) saturate(145%);-webkit-backdrop-filter:blur(14px) saturate(145%);color:var(--oasis-fg,var(--foreground,#f4f4f6));border:1px solid var(--oasis-border,rgba(255,255,255,.14));box-shadow:var(--oasis-hi-edge,none),var(--oasis-shadow,0 8px 20px -6px rgba(0,0,0,.28));opacity:0;visibility:hidden;transition:opacity .18s ease,visibility .18s ease,left .26s ease;pointer-events:none}
.oasis-ls-bubble[data-align="right"]{transform:translate(-92%,-100%)}
.oasis-ls-bubble[data-align="left"]{transform:translate(-8%,-100%)}
.oasis-ls-bubble[data-open="1"]{opacity:1;visibility:visible}
@keyframes oasisHop{0%,100%{transform:translateY(0)}40%{transform:translateY(-10px) scale(0.96,1.05)}75%{transform:translateY(0) scale(1.08,0.92)}}
@keyframes oasisShimmy{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-6px) rotate(-8deg)}55%{transform:translateY(-9px) rotate(8deg)}80%{transform:translateY(-2px) rotate(-4deg)}}
@keyframes oasisLevitate{0%,100%{transform:translateY(0) scale(1)}45%{transform:translateY(-12px) scale(1.04)}75%{transform:translateY(-5px) scale(0.99)}}
@keyframes oasisHighFive{0%,100%{transform:translateY(0) rotate(0)}35%{transform:translateY(-13px) rotate(-10deg)}65%{transform:translateY(-8px) rotate(6deg)}}
.oasis-anim-hop{animation:oasisHop .58s cubic-bezier(.22,1,.36,1)}
.oasis-anim-shimmy{animation:oasisShimmy .56s cubic-bezier(.22,1,.36,1)}
.oasis-anim-levitate{animation:oasisLevitate .66s cubic-bezier(.22,1,.36,1)}
.oasis-anim-highfive{animation:oasisHighFive .68s cubic-bezier(.22,1,.36,1)}
@media (prefers-reduced-motion:reduce){.oasis-ls-actor,.oasis-ls-sprite,.oasis-ls-bubble{transition:none!important}.oasis-anim-hop,.oasis-anim-shimmy,.oasis-anim-levitate,.oasis-anim-highfive{animation:none!important}}
`;
export const LIVING_STAGE_CSS = LIVING_STAGE_BASE_CSS + STAGE_PLAY_CSS;

export function resolveStageSquad(s: LivingStageState): string[] {
  if (s.entityMode === 'off') return [];
  const base = s.entityMode === 'instrument' ? [s.instrumentArchetype] : [s.species || 'nyx'];
  if (s.entityMode === 'companion' || s.entityMode === 'hybrid') {
    for (const c of s.companions) if (c && !c.startsWith('sub:') && !base.includes(c)) base.push(c);
  }
  return base;
}

function statusToOrbMode(s: LivingStageState): ProgressOrbMode {
  if (s.orbMode) return s.orbMode;
  if (s.status === 'working') return 'working';
  if (s.status === 'reading') return 'searching';
  if (s.status === 'waiting') return 'breathing';
  if (s.status === 'complete') return 'done';
  if (s.status === 'error') return 'error';
  return 'idle';
}

export function resolveCompanionSpeciesId(activeEntityPackId: string | null | undefined, fallbackSpecies = 'nyx'): string {
  const raw = (activeEntityPackId || '').trim();
  if (raw.startsWith('vector:')) return raw.slice(7) || fallbackSpecies;
  if (raw.startsWith('builtin:')) return raw.slice(8) || fallbackSpecies;
  if (raw.startsWith('prismpet-')) return raw.slice(9) || fallbackSpecies;
  return fallbackSpecies || 'nyx';
}

function resolveEntityPackSpriteUri(
  pack: EntityPackDescriptor | null | undefined,
  id: string,
  pose: CompanionPose,
  idx: number,
): string {
  const map = pack?.species;
  if (!map) return '';
  const stripped = id.replace(/^(?:builtin:|prismpet-)/, '');
  let set = map[id] ?? map[stripped];
  if (!set && idx === 0 && pack.id !== 'builtin-oasis-pixel32' && !isVectorCompanionId(id)) {
    const keys = Object.keys(map);
    if (keys.length === 1) set = map[keys[0]];
  }
  return set ? set[pose] || set.idle || '' : '';
}

// Keep full data URIs out of DOM attributes without conflating same-length
// replacement images that happen to share an encoded suffix.
const renderedArt = new WeakMap<HTMLDivElement, string>();

export function renderActorContents(
  doc: Document, actor: HTMLDivElement, idx: number, id: string, totalSquad: number,
  stageWidth: number, s: LivingStageState, pose: CompanionPose, gazeX: number, blinking: boolean,
  miniOrb?: MiniOrbMount | null, matrix?: { frame: number; channel: DotMatrixChannel; typing: boolean } | null,
  hookMood?: VectorCompanionMood | null, phase = 0, portraits?: StagePortraits, interacting = false,
): void {
  const px = computeAdaptiveActorSize(s.petScale, stageWidth, totalSquad, s.formation, idx === 0);
  const visualHost = actor.querySelector('.oasis-ls-visual') as HTMLDivElement | null;
  const crownEl = actor.querySelector('.oasis-ls-crown') as HTMLDivElement | null;
  const propEl = actor.querySelector('.oasis-ls-prop') as HTMLDivElement | null;
  if (!visualHost) return;

  const spriteUri = resolveEntityPackSpriteUri(s.entityPack, id, pose, idx);
  const wantCompanion = s.entityMode === 'companion' || s.entityMode === 'hybrid';
  const usePackSprite = wantCompanion && Boolean(spriteUri);
  const vectorId = wantCompanion && !usePackSprite && isVectorCompanionId(id) ? id : null;
  const knownCompanion = Boolean(vectorId) || BUILTIN_COMPANION_IDS.includes(id as typeof BUILTIN_COMPANION_IDS[number]);
  const useMiniOrb = idx === 0 && !usePackSprite && s.instrumentArchetype === 'progress-orb' && (s.entityMode === 'instrument' || (s.entityMode === 'hybrid' && !knownCompanion)) && Boolean(miniOrb);

  const { key: poseKey, artUri, effMood, displayPose } = resolveStagePortrait(idx, vectorId, s, pose, hookMood, portraits, interacting);
  const milestone: MilestoneAccessoryId =
    idx === 0 && !s.muted && stageWidth >= 480 ? resolveMilestoneTier(s.dailyPrompts, Boolean(s.isLateNight)) : 'none';
  const mSig = !vectorId && matrix && s.instrumentArchetype === 'dot-matrix' ? `${matrix.channel}:${matrix.frame}:${matrix.typing ? 1 : 0}` : '';
  const colorSig = vectorId ? '' : `${s.accentHex}|${s.accentRgb?.join(',') ?? ''}`;
  const artSig = artUri ? poseKey : '';
  const gazeSig = vectorId ? '' : `${Math.round(gazeX * 10)}|${blinking ? 1 : 0}`;
  const phaseSig = vectorId && !artUri && (effMood === 'working' || effMood === 'reading') ? phase : 0;
  const renderSig = `${id}|${displayPose}|${px}|${s.entityMode}|${s.instrumentArchetype}|${s.origamiForm ?? 'cat'}|${s.spriteTier}|${s.isDark ? 1 : 0}|${colorSig}|${effMood}|${vectorId ? '' : s.orbMode ?? ''}|${vectorId ? 0 : Math.round(s.contextPct)}|${gazeSig}|${phaseSig}|${artSig}|${usePackSprite ? spriteUri.slice(0, 48) + spriteUri.length : ''}|${useMiniOrb ? 'orb' : ''}|${milestone}|${s.terrariumProps ? 1 : 0}|${s.crowns ? 1 : 0}|${s.milestoneTheme}|${mSig}`;

  if (artUri && actor.getAttribute('data-portrait') !== poseKey) actor.setAttribute('data-portrait', poseKey);
  else if (!artUri) { actor.removeAttribute('data-portrait'); renderedArt.delete(actor); }
  if (useMiniOrb && miniOrb) {
    if (miniOrb.canvas.parentElement === visualHost && actor.getAttribute('data-render-sig') === renderSig) { miniOrb.engine.ensureAwake(); return; }
    if (miniOrb.canvas.parentElement !== visualHost) {
      visualHost.replaceChildren(miniOrb.canvas);
      miniOrb.engine.attach(miniOrb.canvas, px, s.isDark);
      miniOrb.attached = true;
    } else {
      miniOrb.engine.setSize(px);
    }
    miniOrb.engine.setMode(statusToOrbMode(s), { isDark: s.isDark, accentRgb: s.accentRgb });
    actor.removeAttribute('data-vector');
    actor.setAttribute('data-instrument', '1');
    actor.setAttribute('aria-label', 'Oasis Progress Orb');
    actor.setAttribute('data-render-sig', renderSig);
  } else {
    if (actor.getAttribute('data-render-sig') === renderSig && renderedArt.get(actor) === artUri) return;
    if (artUri) renderedArt.set(actor, artUri);
    actor.setAttribute('data-render-sig', renderSig);
    if (idx === 0 && miniOrb?.attached) { miniOrb.engine.detach(); miniOrb.attached = false; }
    visualHost.replaceChildren();
    if (vectorId) {
      actor.removeAttribute('data-instrument');
      actor.setAttribute('data-vector', vectorId);
      const vm = VECTOR_COMPANION_META[vectorId];
      actor.setAttribute('aria-label', typeof s.locale === 'string' && /^zh\b/i.test(s.locale) ? vm.zhName : vm.name);
      const svg = buildVectorCompanionSvg(doc, { id: vectorId, mood: effMood, pose: displayPose, sizePx: px, isDark: s.isDark, gazeX, blinking, phase, artUri });
      svg.setAttribute('class', 'oasis-ls-sprite');
      visualHost.appendChild(svg);
    } else {
      actor.removeAttribute('data-vector');
      if (s.entityMode === 'instrument' && !wantCompanion) actor.setAttribute('data-instrument', '1');
      else actor.removeAttribute('data-instrument');
      actor.setAttribute('aria-label', id);
      if (usePackSprite && spriteUri) {
        const img = doc.createElement('img');
        img.className = 'oasis-ls-sprite'; img.src = spriteUri; img.alt = id; img.draggable = false;
        img.style.width = `${px}px`; img.style.height = `${px}px`;
        visualHost.appendChild(img);
      } else if (wantCompanion) {
        const svg = buildBuiltinCompanionSvg(doc, id, pose, px);
        svg.setAttribute('class', 'oasis-ls-sprite');
        visualHost.appendChild(svg);
      } else {
        const archetype: InstrumentArchetype = idx === 0 ? s.instrumentArchetype : 'kanso-origami';
        visualHost.appendChild(buildInstrumentSvg(doc, {
          archetype, origamiForm: s.origamiForm ?? 'cat', sizePx: px,
          contextPct: s.contextPct, status: s.status, gazeX, blinking,
          accentHex: s.accentHex, isDark: s.isDark,
          matrixFrame: matrix?.frame, matrixChannel: matrix?.channel, typing: matrix?.typing,
        }));
      }
    }
  }

  if (propEl) {
    propEl.replaceChildren();
    if (idx === 0 && s.terrariumProps && milestone !== 'none') {
      const hdUri = s.entityPack?.milestoneProps?.[s.milestoneTheme]?.[milestone];
      if (s.spriteTier === 'hd' && hdUri) {
        const pImg = doc.createElement('img'), pSz = Math.max(14, Math.round(px * 0.34));
        pImg.src = hdUri; pImg.width = pSz; pImg.height = pSz; pImg.alt = ''; pImg.draggable = false;
        propEl.appendChild(pImg);
      } else {
        const pSvg = buildMilestonePropSvg(doc, milestone, s.milestoneTheme, px * 0.34);
        if (pSvg) propEl.appendChild(pSvg);
      }
    }
  }

  if (crownEl) {
    crownEl.replaceChildren();
    if (idx === 0 && s.crowns && (milestone === 'crown' || milestone === 'moon')) {
      const cPose = resolveCrownPose(id, s.spriteTier, pose);
      crownEl.style.setProperty('--ax', `${cPose.x.toFixed(1)}%`);
      crownEl.style.setProperty('--ay', `${cPose.y.toFixed(1)}%`);
      crownEl.style.setProperty('--arot', cPose.rot);
      crownEl.setAttribute('data-hidden', cPose.hidden ? '1' : '0');
      crownEl.appendChild(buildCrownSvgElement(doc, s.spriteTier, px, cPose.wRatio));
    }
  }
}

export interface ActorDragCallbacks {
  onStart: () => void; onMoveXPct: (xPct: number, emitPaw: boolean) => void;
  onDrop: (finalXPct: number) => void; onCancel?: () => void;
}

export function attachActorDragSession(stageEl: HTMLElement, actor: HTMLDivElement, downEvent: PointerEvent, cbs: ActorDragCallbacks): () => void {
  const startX = downEvent.clientX, pid = downEvent.pointerId;
  const hostTarget = (stageEl.ownerDocument?.defaultView ?? stageEl.ownerDocument ?? (typeof window !== 'undefined' ? window : null)) as { addEventListener: Window['addEventListener']; removeEventListener: Window['removeEventListener'] } | null;
  let moved = false, lastPawAt = 0;
  const matchPid = (e: PointerEvent) => typeof pid !== 'number' || typeof e.pointerId !== 'number' || e.pointerId === pid;
  const onMove = (e: PointerEvent) => {
    if (!matchPid(e)) return;
    if (!moved && Math.abs(e.clientX - startX) < 5) return;
    if (!moved) {
      moved = true;
      actor.setAttribute('data-dragging', '1');
      try { actor.setPointerCapture?.(pid); } catch {}
      cbs.onStart();
    }
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const xPct = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    actor.style.left = `${xPct.toFixed(2)}%`; actor.setAttribute('data-xpct', xPct.toFixed(2));
    const now = performance.now(), emitPaw = now - lastPawAt >= 70;
    if (emitPaw) lastPawAt = now;
    cbs.onMoveXPct(xPct, emitPaw);
  };
  const cleanup = () => {
    actor.removeAttribute('data-dragging');
    try { if (actor.hasPointerCapture?.(pid)) actor.releasePointerCapture?.(pid); } catch {}
    hostTarget?.removeEventListener('pointermove', onMove as EventListener); hostTarget?.removeEventListener('pointerup', onUp as EventListener); hostTarget?.removeEventListener('pointercancel', onCancel as EventListener);
  };
  const onUp = (e: PointerEvent) => { if (!matchPid(e)) return; cleanup(); if (!moved) { cbs.onCancel?.(); return; } cbs.onDrop(Number.parseFloat(actor.getAttribute('data-xpct') || '50') || 50); };
  const onCancel = (e: PointerEvent) => { if (!matchPid(e)) return; cleanup(); cbs.onCancel?.(); };
  hostTarget?.addEventListener('pointermove', onMove as EventListener, { passive: true });
  hostTarget?.addEventListener('pointerup', onUp as EventListener, { passive: true });
  hostTarget?.addEventListener('pointercancel', onCancel as EventListener, { passive: true });
  return cleanup;
}

export function resolveStageTopFootY(s: LivingStageState): number {
  if (!s.muted) {
    if (s.visualizerMode === 'band' || isExtraStageMode(s.visualizerMode)) return -52;
    if (s.visualizerMode === 'melodyhop' || s.visualizerMode === 'duel') return -38;
    if (s.visualizerMode === 'cyberrun' || s.visualizerMode === 'spacewalk' || s.visualizerMode === 'cyberpunk') return -28;
    if (s.visualizerMode === 'piano') return -17;
    if (s.visualizerMode === 'spectrum') return -4;
    if (s.visualizerMode === 'pulse') return -2;
  }
  return 0;
}

export function createActorElement(
  doc: Document, idx: number,
  handlers: {
    onClick: (e?: MouseEvent) => void; onDblClick: () => void;
    onPointerDown: (e: PointerEvent, actor: HTMLDivElement) => void;
    onPointerMove?: (e: PointerEvent, actor: HTMLDivElement) => void;
  },
): HTMLDivElement {
  const actor = doc.createElement('div');
  actor.className = 'oasis-ls-actor'; actor.setAttribute('data-idx', String(idx));
  actor.setAttribute('role', 'button'); actor.setAttribute('tabindex', '0');
  const facing = doc.createElement('div'); facing.className = 'oasis-ls-facing';
  const hop = doc.createElement('div'); hop.className = 'oasis-ls-hop';
  for (const cls of ['oasis-ls-visual', 'oasis-ls-crown', 'oasis-ls-prop']) {
    const node = doc.createElement('div'); node.className = cls; hop.appendChild(node);
  }
  facing.appendChild(hop); actor.appendChild(facing);
  actor.addEventListener('click', (e) => { e.stopPropagation(); handlers.onClick(e); });
  actor.addEventListener('dblclick', (e) => { e.stopPropagation(); handlers.onDblClick(); });
  actor.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); handlers.onClick(); } });
  actor.addEventListener('pointerdown', (e) => handlers.onPointerDown(e, actor));
  if (handlers.onPointerMove) actor.addEventListener('pointermove', (e) => handlers.onPointerMove?.(e, actor), { passive: true });
  return actor;
}
