import { DotMatrixController } from './dot-matrix-screen.js';
import {
  LIVING_STAGE_CSS, type LivingStageCallbacks, type LivingStageState, type MiniOrbMount,
  attachActorDragSession, createActorElement, renderActorContents, resolveStageSquad, resolveStageTopFootY,
} from './living-stage-dom.js';
import { PriorityFsm, computeAdaptiveActorSize, computeSquadSlots, relaxNonOverlapping1D } from './living-stage-physics.js';
import type { OasisMotionClock } from './motion-clock.js';
import { ProgressOrbEngine } from './progress-orb.js';
import type { CompanionPose } from './types.js';
import {
  getVectorCompanionChime, getVectorCompanionComboQuip, getVectorCompanionQuip, isVectorCompanionId, type VectorCompanionMood,
} from './vector-companions.js';

export { LIVING_STAGE_CSS, resolveCompanionSpeciesId, resolveStageSquad, resolveStageTopFootY, type LivingStageCallbacks, type LivingStageState } from './living-stage-dom.js';

export class LivingStageEngine {
  readonly element: HTMLDivElement;
  readonly fsm = new PriorityFsm();

  private readonly doc: Document;
  private readonly actorsPool: HTMLDivElement;
  private readonly bubbleEl: HTMLDivElement;
  private readonly callbacks: LivingStageCallbacks;
  private readonly miniOrb: MiniOrbMount | null;
  private readonly customXPct: Record<string, number> = {};
  private readonly actorEls: HTMLDivElement[] = [];
  private readonly matrix = new DotMatrixController();
  private state: LivingStageState | null = null;
  private stageWidth = 600; private stageHeight = 96; private gazeX = 0; private blinking = false;
  private socialTimer: ReturnType<typeof setTimeout> | null = null;
  private blinkTimer: ReturnType<typeof setTimeout> | null = null;
  private blinkRestoreTimer: ReturnType<typeof setTimeout> | null = null;
  private bubbleTimer: ReturnType<typeof setTimeout> | null = null;
  private pawTimer: ReturnType<typeof setInterval> | null = null;
  private typingResetTimer: ReturnType<typeof setTimeout> | null = null;
  private suppressClickTimer: ReturnType<typeof setTimeout> | null = null;
  private dragCleanup: (() => void) | null = null;
  private suppressNextClick = false; private sceneSeq = 0; private disposed = false;
  private hookMood: VectorCompanionMood | null = null; private pokeCount = 0; private vectorPhase = 0;
  private tempOverrides: Record<number, { xPct: number; flip: boolean }> = {};
  private poses: CompanionPose[] = [];

  constructor(doc: Document = document, callbacks: LivingStageCallbacks = {}, clock?: OasisMotionClock) {
    this.doc = doc; this.callbacks = callbacks;
    this.miniOrb = clock ? { engine: new ProgressOrbEngine(clock, 'living-stage-mini-orb'), canvas: doc.createElement('canvas'), attached: false } : null;
    this.element = doc.createElement('div'); this.element.className = 'oasis-ls-stage';
    this.actorsPool = doc.createElement('div'); this.actorsPool.className = 'oasis-ls-actors';
    this.bubbleEl = doc.createElement('div'); this.bubbleEl.className = 'oasis-ls-bubble';
    this.element.append(this.actorsPool, this.bubbleEl);
    this.doc.addEventListener('visibilitychange', this.onVisibilityChange);
  }
  resize(width: number, height: number): void {
    this.stageWidth = Math.max(240, width); this.stageHeight = Math.max(64, height);
    if (this.state) this.layoutActors(this.state);
  }
  update(next: LivingStageState): void {
    if (this.disposed) return;
    this.state = next;
    this.element.setAttribute('data-pixelated', next.spriteTier === 'hd' ? '0' : '1');
    this.element.setAttribute('data-mode', next.entityMode);
    if (this.fsm.priority === 0) this.poses[0] = next.status === 'working' ? 'working' : next.status === 'reading' ? 'reading' : 'idle';
    this.syncActors(next); this.layoutActors(next); this.syncBackgroundTimers(next);
  }
  setTypingGaze(xRatio: number): void {
    if (!this.state || this.fsm.priority > 0) return;
    this.gazeX = Math.max(-1, Math.min(1, (xRatio - 0.5) * 2));
    this.vectorPhase = (this.vectorPhase + 1) % 24;
    this.matrix.onType();
    this.poses[0] = 'working';
    this.renderActorAt(0, this.state, 'working');
    if (this.typingResetTimer !== null) clearTimeout(this.typingResetTimer);
    this.typingResetTimer = setTimeout(() => {
      this.typingResetTimer = null;
      this.matrix.onTypeEnd();
      if (!this.state || this.disposed || this.fsm.priority > 0) return;
      this.poses[0] = this.state.status === 'working' ? 'working' : this.state.status === 'reading' ? 'reading' : 'idle';
      this.renderActorAt(0, this.state, this.poses[0]);
    }, 900);
  }

  triggerHookMood(mood: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle', caption?: string): void {
    const s = this.state;
    if (!s || this.disposed) return;
    this.matrix.step(1);
    if ((mood === 'happy' || mood === 'error') && s.entityMode === 'instrument' && s.instrumentArchetype === 'dot-matrix') {
      this.matrix.burst(6, 280, () => { if (this.state && !this.doc.hidden) this.renderActorAt(0, this.state, this.poses[0] ?? 'idle'); });
    }
    const pose: CompanionPose = mood === 'working' ? 'working' : mood === 'reading' ? 'reading' : 'idle';
    const mapped: VectorCompanionMood | null = mood === 'happy' ? 'complete' : mood === 'awaiting' ? 'waiting' : mood === 'idle' ? null : mood;
    this.fsm.enter(1, `hook:${mood}`, () => {
      this.hookMood = mapped; this.poses[0] = pose;
      this.renderActorAt(0, s, pose);
      if (mood === 'happy') this.playActorAnim(0, 'oasis-anim-hop');
      if (caption && !s.muted) this.showBubble(caption, 2600);
    }, mood === 'idle' ? 0 : 2800, () => {
      this.hookMood = null;
      if (!this.state) return;
      this.poses[0] = this.state.status === 'working' ? 'working' : this.state.status === 'reading' ? 'reading' : 'idle';
      this.renderActorAt(0, this.state, this.poses[0]);
    });
  }

  runSquadHuddle(leaderIdx = 0): void {
    const s = this.state;
    if (!s) return;
    const squad = resolveStageSquad(s);
    if (squad.length < 2) { this.handleActorClick(0); return; }
    const center = 50, gap = Math.min(14, 82 / Math.max(1, squad.length - 1));
    this.fsm.enter(3, 'user:huddle', () => {
      this.tempOverrides = { [leaderIdx]: { xPct: center, flip: false } }; this.poses[leaderIdx] = 'walk';
      let rank = 1;
      for (let i = 0; i < squad.length; i++) {
        if (i === leaderIdx) continue;
        const tx = Math.max(8, Math.min(92, center + (rank % 2 === 1 ? -1 : 1) * gap * Math.ceil(rank / 2)));
        this.tempOverrides[i] = { xPct: tx, flip: tx > center }; this.poses[i] = 'walk'; rank++;
      }
      this.layoutActors(s);
      this.fsm.schedule(() => {
        if (!this.state) return;
        for (let i = 0; i < squad.length; i++) {
          this.poses[i] = i === leaderIdx ? 'idle' : 'working';
          this.playActorAnim(i, 'oasis-anim-highfive'); this.renderActorAt(i, this.state, this.poses[i]);
        }
        this.callbacks.onPulse?.({ kind: 'petStep', xRatio: center / 100, intensity: 0.92 });
        this.showBubble(`Squad huddle · ${squad.length} active`, 2600, leaderIdx);
      }, 720);
    }, 3400, () => {
      this.tempOverrides = {};
      if (!this.state) return;
      this.poses = resolveStageSquad(this.state).map(() => 'idle'); this.layoutActors(this.state); this.syncActors(this.state);
    });
  }

  dispose(): void {
    this.disposed = true;
    this.fsm.clearTimers(); this.clearTimers();
    this.dragCleanup?.(); this.dragCleanup = null;
    if (this.miniOrb?.attached) { this.miniOrb.engine.detach(); this.miniOrb.attached = false; }
    this.doc.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.actorEls.length = 0; this.element.remove();
  }

  private syncActors(s: LivingStageState): void {
    const squad = resolveStageSquad(s);
    if (squad.length === 0) {
      if (this.miniOrb?.attached) { this.miniOrb.engine.detach(); this.miniOrb.attached = false; }
      this.dragCleanup?.(); this.dragCleanup = null;
      this.fsm.clearTimers(); this.tempOverrides = {}; this.hookMood = null;
      if (this.bubbleTimer !== null) { clearTimeout(this.bubbleTimer); this.bubbleTimer = null; }
      this.bubbleEl.setAttribute('data-open', '0');
    }
    while (this.actorEls.length > squad.length) this.actorEls.pop()?.remove();
    while (this.actorEls.length < squad.length) {
      const idx = this.actorEls.length;
      const actor = createActorElement(this.doc, idx, { onClick: () => this.handleActorClick(idx), onDblClick: () => this.runSquadHuddle(idx), onPointerDown: (e, el) => this.startPointerDrag(idx, el, e) });
      this.actorsPool.appendChild(actor); this.actorEls.push(actor);
    }
    while (this.poses.length < squad.length) this.poses.push('idle');
    this.poses.length = squad.length;
    for (let i = 0; i < squad.length; i++) this.renderActorAt(i, s, this.poses[i] ?? 'idle');
  }

  private renderActorAt(idx: number, s: LivingStageState, pose: CompanionPose): void {
    const actor = this.actorEls[idx], squad = resolveStageSquad(s), id = squad[idx];
    if (actor && id) {
      renderActorContents(this.doc, actor, idx, id, squad.length, this.stageWidth, s, pose, this.gazeX, this.blinking, idx === 0 ? this.miniOrb : null, idx === 0 ? this.matrix.snapshot() : null, idx === 0 ? this.hookMood : null, this.vectorPhase);
    }
  }

  private layoutActors(s: LivingStageState): void {
    const squad = resolveStageSquad(s);
    const slots = computeSquadSlots({
      squad, formation: s.formation, stageWidth: this.stageWidth, stageHeight: this.stageHeight,
      petScale: s.petScale, contextPct: s.contextPct, facingLeft: false, customXPctBySpecies: this.customXPct,
      leftMarginPx: s.leftMarginPx, rightMarginPx: s.rightMarginPx, subagents: s.subagents,
    });
    const relaxedX: Record<number, number> = {};
    if (Object.keys(this.tempOverrides).length > 0 && squad.length >= 2) {
      const merged = squad.map((_, idx) => ({ idx, xPct: this.tempOverrides[idx]?.xPct ?? slots[idx]?.xPct ?? 50 }));
      relaxNonOverlapping1D(merged, Math.min(14, 88 / Math.max(1, squad.length - 1)), 4, 96);
      for (const m of merged) relaxedX[m.idx] = m.xPct;
    }
    const topFootY = resolveStageTopFootY(s);
    for (let i = 0; i < squad.length; i++) {
      const el = this.actorEls[i], slot = slots[i];
      if (!el || !slot) continue;
      const ov = this.tempOverrides[i], edge = ov ? 'top' : slot.edge, xPct = relaxedX[i] ?? ov?.xPct ?? slot.xPct, flip = ov ? ov.flip : slot.flip;
      el.setAttribute('data-edge', edge); el.setAttribute('data-xpct', xPct.toFixed(2)); el.setAttribute('data-flip', flip ? '1' : '0');
      el.style.left = edge === 'left' ? '-24px' : edge === 'right' ? 'calc(100% + 24px)' : `${xPct.toFixed(2)}%`;
      el.style.top = edge === 'top' ? `${topFootY}px` : `${slot.yPct}%`;
      if (i === 0) el.querySelector('.oasis-ls-prop')?.setAttribute('data-inward', (xPct > 52) !== flip ? '1' : '0');
    }
  }

  private handleActorClick(idx: number): void {
    if (this.suppressNextClick) { this.suppressNextClick = false; return; }
    const s = this.state;
    if (!s) return;
    const id = resolveStageSquad(s)[idx] ?? 'oasis';
    const xPct = Number.parseFloat(this.actorEls[idx]?.getAttribute('data-xpct') || '50') || 50;
    const isVec = isVectorCompanionId(id);
    this.fsm.enter(3, `user:click:${idx}`, () => {
      this.playActorAnim(idx, isVec ? (id === 'rocky' ? 'oasis-anim-shimmy' : id === 'joi' ? 'oasis-anim-levitate' : 'oasis-anim-hop') : 'oasis-anim-hop');
      if (isVec) {
        this.pokeCount += 1; this.vectorPhase = (this.vectorPhase + 1) % 24;
        const combo = this.pokeCount % 5 === 0;
        this.hookMood = 'complete'; this.renderActorAt(idx, s, this.poses[idx] ?? 'idle');
        this.showBubble(combo ? getVectorCompanionComboQuip(id, s.locale) : getVectorCompanionQuip(id, 'poke', s.locale, this.pokeCount), combo ? 2800 : 2200, idx);
        this.callbacks.onPulse?.({ kind: 'petStep', xRatio: xPct / 100, intensity: combo ? 0.96 : 0.86, notes: getVectorCompanionChime(id, combo), bypassQuantize: true });
      } else {
        if (idx === 0 && s.entityMode === 'instrument' && s.instrumentArchetype === 'dot-matrix') {
          const label = this.matrix.cycleChannel();
          this.renderActorAt(0, s, this.poses[0] ?? 'idle');
          this.matrix.burst(7, 260, () => { if (this.state && !this.doc.hidden) this.renderActorAt(0, this.state, this.poses[0] ?? 'idle'); });
          this.showBubble(label, 1500, 0);
        }
        this.callbacks.onPulse?.({ kind: 'petStep', xRatio: xPct / 100, intensity: 0.88 });
      }
      this.callbacks.onEntityClick?.(idx, id);
    }, 750, isVec ? () => { this.hookMood = null; if (this.state) this.renderActorAt(idx, this.state, this.poses[idx] ?? 'idle'); } : undefined);
  }

  private startPointerDrag(idx: number, actor: HTMLDivElement, downEvent: PointerEvent): void {
    if (downEvent.button !== 0 || !this.state) return;
    this.dragCleanup?.();
    this.dragCleanup = attachActorDragSession(this.element, actor, downEvent, {
      onStart: () => { if (!this.state) return; this.poses[idx] = 'dragged'; this.renderActorAt(idx, this.state, 'dragged'); },
      onMoveXPct: (xPct, emitPaw) => { if (emitPaw) this.callbacks.onPulse?.({ kind: 'petPaw', xRatio: xPct / 100, intensity: 0.56 }); },
      onDrop: (finalX) => {
        this.dragCleanup = null;
        this.suppressNextClick = true;
        if (this.suppressClickTimer !== null) clearTimeout(this.suppressClickTimer);
        this.suppressClickTimer = setTimeout(() => { this.suppressClickTimer = null; this.suppressNextClick = false; }, 140);
        if (!this.state) return;
        const sp = resolveStageSquad(this.state)[idx];
        if (sp) this.customXPct[sp] = finalX;
        this.poses[idx] = 'idle';
        this.renderActorAt(idx, this.state, 'idle');
        for (let j = 0; j < this.actorEls.length; j++) {
          if (j !== idx && Math.abs((Number.parseFloat(this.actorEls[j].getAttribute('data-xpct') || '-999')) - finalX) < 11) {
            this.playActorAnim(idx, 'oasis-anim-highfive'); this.playActorAnim(j, 'oasis-anim-highfive');
            this.callbacks.onPulse?.({ kind: 'petStep', xRatio: finalX / 100, intensity: 0.94 });
            this.showBubble('High-five!', 1800, idx);
            break;
          }
        }
        this.layoutActors(this.state);
      },
    });
  }

  private playActorAnim(idx: number, cls: string): void {
    const hop = this.actorEls[idx]?.querySelector('.oasis-ls-hop') as HTMLElement | null;
    if (!hop) return;
    hop.classList.remove('oasis-anim-hop', 'oasis-anim-shimmy', 'oasis-anim-levitate', 'oasis-anim-highfive');
    void hop.offsetWidth;
    hop.classList.add(cls);
  }

  private showBubble(text: string, durationMs: number, actorIdx = 0): void {
    if (this.bubbleTimer !== null) clearTimeout(this.bubbleTimer);
    const idx = Math.max(0, actorIdx);
    if (this.state) {
      const xPct = Number.parseFloat(this.actorEls[idx]?.getAttribute('data-xpct') || '50') || 50;
      const actorPx = computeAdaptiveActorSize(this.state.petScale, this.stageWidth, resolveStageSquad(this.state).length, this.state.formation, idx === 0);
      this.bubbleEl.style.left = `${Math.max(8, Math.min(92, xPct)).toFixed(1)}%`;
      this.bubbleEl.style.top = `${Math.round(resolveStageTopFootY(this.state) - actorPx - 16)}px`;
      this.bubbleEl.setAttribute('data-align', xPct > 72 ? 'right' : xPct < 28 ? 'left' : 'center');
    }
    this.bubbleEl.textContent = text;
    this.bubbleEl.setAttribute('data-open', '1');
    this.bubbleTimer = setTimeout(() => { this.bubbleTimer = null; this.bubbleEl.setAttribute('data-open', '0'); }, durationMs);
  }

  private syncBackgroundTimers(s: LivingStageState): void {
    const visible = !this.doc.hidden;
    const squad = resolveStageSquad(s);
    if (visible && s.socialTheater && !s.muted && squad.length >= 2) {
      this.socialTimer ??= setTimeout(() => { this.socialTimer = null; this.runAutonomousSocialScene(); }, 28000);
    } else if (this.socialTimer !== null) { clearTimeout(this.socialTimer); this.socialTimer = null; }

    // Live paw-press pulses + 2-frame typing pose toggle while actor is actively working (0 timers at rest!)
    const hasVector = squad.some((id) => isVectorCompanionId(id));
    const wantPawSync = visible && !s.muted && s.visualizerMode === 'piano' && s.entityMode !== 'off' && (s.status === 'working' || s.status === 'reading');
    const wantVecWork = visible && hasVector && s.entityMode !== 'off' && (s.status === 'working' || s.status === 'reading');
    if ((wantPawSync || wantVecWork) && this.pawTimer === null) {
      this.pawTimer = setInterval(() => {
        if (!this.state || this.doc.hidden) return;
        if (wantVecWork) { this.vectorPhase = (this.vectorPhase + 1) % 24; this.renderActorAt(0, this.state, this.poses[0] ?? 'working'); }
        if (!wantPawSync) return;
        const xPct = Number.parseFloat(this.actorEls[0]?.getAttribute('data-xpct') || '50') || 50;
        const jitter = ((this.sceneSeq++ % 3) - 1) * 0.03;
        this.callbacks.onPulse?.({ kind: 'petPaw', xRatio: Math.max(0.05, Math.min(0.95, xPct / 100 + jitter)), intensity: 0.44 });
      }, wantVecWork && !wantPawSync ? 380 : 480);
    } else if (!wantPawSync && !wantVecWork && this.pawTimer !== null) { clearInterval(this.pawTimer); this.pawTimer = null; }

    const wantMatrixAnim = visible && s.entityMode === 'instrument' && s.instrumentArchetype === 'dot-matrix' && (s.status === 'working' || s.status === 'reading' || s.status === 'waiting');
    this.matrix.syncActive(wantMatrixAnim, () => { if (this.state && !this.doc.hidden) this.renderActorAt(0, this.state, this.poses[0] ?? 'idle'); });

    const wantBlink = visible && (hasVector || (s.entityMode === 'instrument' && (s.instrumentArchetype === 'kanso-origami' || (s.instrumentArchetype === 'dot-matrix' && s.status === 'idle'))));
    if (wantBlink && this.blinkTimer === null) {
      this.blinkTimer = setTimeout(() => {
        this.blinkTimer = null;
        if (!this.state || this.doc.hidden) return;
        this.blinking = true; this.renderActorAt(0, this.state, this.poses[0] ?? 'idle');
        if (this.blinkRestoreTimer !== null) clearTimeout(this.blinkRestoreTimer);
        this.blinkRestoreTimer = setTimeout(() => {
          this.blinkRestoreTimer = null; this.blinking = false;
          if (this.state && !this.disposed) { this.renderActorAt(0, this.state, this.poses[0] ?? 'idle'); this.syncBackgroundTimers(this.state); }
        }, 140);
      }, 4200 + ((this.sceneSeq++ * 571) % 1800));
    } else if (!wantBlink && this.blinkTimer !== null) { clearTimeout(this.blinkTimer); this.blinkTimer = null; }
  }

  private runAutonomousSocialScene(): void {
    const s = this.state;
    if (!s || this.doc.hidden || s.muted || !s.socialTheater || this.fsm.priority > 0) return;
    const squad = resolveStageSquad(s);
    if (squad.length < 2) return;
    const idxB = 1 + (this.sceneSeq++ % (squad.length - 1));
    const xB = Number.parseFloat(this.actorEls[idxB]?.getAttribute('data-xpct') || '65') || 65;
    const meetX = Math.max(10, Math.min(90, xB > 50 ? xB - 9 : xB + 9));
    this.fsm.enter(2, 'theater:encounter', () => {
      this.poses[0] = 'walk'; this.tempOverrides = { 0: { xPct: meetX, flip: meetX > xB } }; this.layoutActors(s);
      this.fsm.schedule(() => {
        if (!this.state) return;
        this.poses[0] = 'idle';
        this.playActorAnim(0, 'oasis-anim-highfive'); this.playActorAnim(idxB, 'oasis-anim-highfive');
        this.callbacks.onPulse?.({ kind: 'petStep', xRatio: xB / 100, intensity: 0.72 });
      }, 760);
    }, 2600, () => {
      this.tempOverrides = {};
      if (this.state) { this.poses[0] = 'idle'; this.layoutActors(this.state); this.syncBackgroundTimers(this.state); }
    });
  }

  private readonly onVisibilityChange = (): void => {
    if (this.doc.hidden) this.clearTimers(); else if (this.state) { this.syncActors(this.state); this.syncBackgroundTimers(this.state); }
  };

  private clearTimers(): void {
    for (const id of [this.socialTimer, this.blinkTimer, this.blinkRestoreTimer, this.bubbleTimer, this.typingResetTimer, this.suppressClickTimer]) if (id !== null) clearTimeout(id);
    if (this.pawTimer !== null) clearInterval(this.pawTimer);
    this.matrix.stop();
    this.socialTimer = this.blinkTimer = this.blinkRestoreTimer = this.bubbleTimer = this.typingResetTimer = this.suppressClickTimer = null;
    this.pawTimer = null; this.blinking = false; this.bubbleEl.setAttribute('data-open', '0');
  }
}
