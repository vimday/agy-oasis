/** Shadow Brawl (`duel`) Physics — 4-Fighter 2v2 Wuxia Squad Melee with strict <=700ms 0-fps settle. */
import type { VisualizerPulseEvent } from './types.js';
import { inferLanternTag, pushCap } from './melodyhop-palette.js';

export const DUEL_HEIGHT = 42;
export const DUEL_HOME_L = 0.37;
export const DUEL_HOME_R = 0.57;

export type DuelMoveId = 'slash' | 'kick' | 'cross' | 'wave' | 'upper' | 'clash';
export type DuelPose = 'ready' | DuelMoveId | 'guard' | 'recoil' | 'flip' | 'dodge';
export type DuelSide = 'L' | 'R';
export type DuelWeapon = 'katana' | 'daggers' | 'spear';
export type DuelAction = 'strike' | 'clash' | 'counter';

export interface DuelFighter { side: DuelSide; weapon: DuelWeapon; x: number; homeX: number; y: number; vy: number; lean: number; flip: number; pose: DuelPose; poseT: number; ribbon: number; }
export interface DuelArcFx { x: number; y: number; r: number; a0: number; a1: number; side: DuelSide; kind: 'crescent' | 'cross' | 'rise'; age: number; maxMs: number; }
export interface DuelWaveFx { x: number; y: number; vx: number; vy: number; side: DuelSide; deflected: boolean; age: number; maxMs: number; }
export interface DuelRingFx { x: number; y: number; maxR: number; warm: boolean; age: number; maxMs: number; }
export interface DuelSparkFx { x: number; y: number; vx: number; vy: number; size: number; warm: boolean; age: number; maxMs: number; }
export interface DuelGhostFx { x: number; y: number; lean: number; pose: DuelPose; side: DuelSide; weapon: DuelWeapon; alpha: number; }
export interface DuelPointerResult { action: DuelAction; move: DuelMoveId; midi: number; bonusMidi?: number; xRatio: number; }
export interface DuelState {
  readonly fighters: readonly Readonly<DuelFighter>[]; readonly p1: Readonly<DuelFighter>; readonly p2: Readonly<DuelFighter>;
  readonly energy: number; readonly clashFlash: number; readonly hits: number; readonly combo: number;
  readonly lastMove: DuelMoveId | 'flip' | 'dodge' | null; readonly lastMoveLabel: string;
  readonly aiWorking: boolean; readonly aiTag: string;
  readonly arcs: readonly DuelArcFx[]; readonly waves: readonly DuelWaveFx[];
  readonly rings: readonly DuelRingFx[]; readonly sparks: readonly DuelSparkFx[]; readonly ghosts: readonly DuelGhostFx[];
}

const CORE: readonly DuelMoveId[] = ['slash', 'kick', 'cross', 'wave', 'upper'];
const mkF = (side: DuelSide, homeX: number, weapon: DuelWeapon): DuelFighter => ({ side, weapon, x: homeX, homeX, y: 0, vy: 0, lean: 0, flip: 0, pose: 'ready', poseT: 0, ribbon: 0 });
const labelOf = (m: DuelMoveId | 'flip' | 'dodge'): string => (m === 'clash' ? 'CLASH!' : m.toUpperCase());

export class DuelPhysics implements DuelState {
  readonly fighters: readonly [DuelFighter, DuelFighter, DuelFighter, DuelFighter] = [
    mkF('L', 0.38, 'katana'), mkF('L', 0.24, 'daggers'), mkF('R', 0.56, 'katana'), mkF('R', 0.70, 'spear'),
  ];
  get p1(): DuelFighter { return this.fighters[0]; }
  get p2(): DuelFighter { return this.fighters[2]; }

  energy = 0; clashFlash = 0; hits = 0; combo = 0; lastMove: DuelMoveId | 'flip' | 'dodge' | null = null; lastMoveLabel = '';
  aiWorking = false; aiTag = '';
  readonly arcs: DuelArcFx[] = []; readonly waves: DuelWaveFx[] = []; readonly rings: DuelRingFx[] = [];
  readonly sparks: DuelSparkFx[] = []; readonly ghosts: DuelGhostFx[] = [];
  private seq = 0; private aiMood = 'idle'; private aiSparMs = 0; private tagMs = 0;

  onPulse(evt: VisualizerPulseEvent, _playhead = 0.5, intensity = 0.88, _nowMs = 0): void {
    const amp = Math.max(0.35, Math.min(1, intensity)), q = (this.seq = (this.seq + 1) & 0x7fff);
    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) return this.exec(0, 'clash', amp);
    if (evt.special === 'backspace') return this.evade(q % 4, false, amp);
    if (evt.kind === 'key' && evt.special === 'space') return this.evade(q % 2, true, amp);
    if (evt.kind === 'token') { this.energy = Math.max(this.energy, 0.5); if (q % 5 === 0) this.exec(q % 4, CORE[q % 5]!, amp * 0.85); return; }
    if (evt.kind === 'petPaw' || evt.kind === 'petStep') return this.exec(0, evt.kind === 'petStep' ? 'kick' : 'slash', amp * 0.8);
    if ((this.combo + 1) % 8 === 0) return this.exec(0, 'clash', 1);
    const midi = evt.notes?.[evt.notes.length - 1]?.midi ?? evt.midi ?? (60 + (q % 14));
    const move: DuelMoveId = midi >= 75 ? (q % 2 ? 'kick' : 'upper') : midi >= 68 ? (['wave', 'cross', 'kick'] as const)[q % 3]! : CORE[q % 5]!;
    this.exec([1, 0, 2, 3][q % 4]!, move, amp);
  }

  setAiWorking(active: boolean, mood?: string): void {
    const prev = this.aiWorking;
    this.aiWorking = Boolean(active); this.aiMood = mood || (this.aiWorking ? 'working' : 'idle');
    this.aiTag = this.aiWorking ? inferLanternTag(this.aiMood) : '';
    if (this.aiWorking && !prev) { this.energy = Math.max(this.energy, 0.55); this.aiSparMs = 460; }
  }

  triggerHookEvent(mood: string, caption?: string, _nowMs = 0): void {
    const tag = (this.aiTag = inferLanternTag(mood, caption)); this.tagMs = 620;
    const m: DuelMoveId = tag === 'OK' ? 'clash' : tag === 'READ' ? 'wave' : tag === 'EDIT' ? 'cross' : tag === 'RUN' ? 'kick' : 'upper';
    this.exec(tag === 'FIX' ? 3 : tag === 'EDIT' ? 1 : 0, m, 0.92);
  }

  triggerPointer(xRatio: number, _nowMs = 0): DuelPointerResult {
    const xr = Math.max(0.03, Math.min(0.97, Number.isFinite(xRatio) ? xRatio : 0.5)), q = (this.seq = (this.seq + 1) & 0x7fff);
    if (xr >= 0.38 && xr <= 0.62) { this.exec(0, 'clash', 1); return { action: 'clash', move: 'clash', midi: 74, bonusMidi: 81, xRatio: xr }; }
    if (xr < 0.38) {
      const m = (['wave', 'kick', 'slash'] as const)[q % 3]!;
      this.exec(xr < 0.29 ? 1 : 0, m, 0.94);
      return { action: 'strike', move: m, midi: m === 'wave' ? 76 : m === 'kick' ? 71 : 67, xRatio: xr };
    }
    const m = q % 2 ? 'upper' : 'cross';
    this.exec(xr > 0.64 ? 3 : 2, m, 0.94);
    return { action: 'counter', move: m, midi: m === 'cross' ? 69 : 73, xRatio: xr };
  }

  step(dtMs: number): number {
    const dt = Math.max(8, Math.min(64, dtMs)), ds = dt / 28;
    if (this.aiWorking) {
      this.energy = Math.max(this.energy * Math.pow(0.92, ds), 0.44);
      if ((this.aiSparMs += dt) >= 720) {
        this.aiSparMs = 0; const q = (this.seq = (this.seq + 1) & 0x7fff);
        this.exec(q % 4, q % 6 === 0 ? 'clash' : CORE[q % 5]!, 0.8);
      }
    } else if ((this.energy *= Math.pow(0.76, ds)) < 0.01) this.energy = 0;

    if ((this.clashFlash *= Math.pow(0.7, ds)) < 0.015) this.clashFlash = 0;
    if (this.tagMs > 0 && (this.tagMs = Math.max(0, this.tagMs - dt)) === 0 && !this.aiWorking) this.aiTag = '';

    let fx = 0;
    for (const f of this.fighters) {
      if (f.y > 0 || f.vy) { f.y += f.vy * ds; f.vy -= 0.58 * ds; if (f.y <= 0) f.y = f.vy = 0; else if (f.y > 18) { f.y = 18; f.vy = Math.min(0, f.vy); } }
      if (f.poseT > 0 && (f.poseT = Math.max(0, f.poseT - dt / 340)) === 0) f.pose = 'ready';
      if (f.flip > 0) f.flip = Math.max(0, f.flip - dt / 310);
      f.x += (f.homeX - f.x) * Math.min(1, 0.22 * ds);
      if (Math.abs(f.x - f.homeX) < 0.002 && !f.poseT) f.x = f.homeX;
      if (Math.abs((f.lean *= Math.pow(0.74, ds))) < 0.015) f.lean = 0;
      f.ribbon = (f.ribbon + (0.14 + this.energy * 0.25) * ds) % 62.83;
      fx = Math.max(fx, f.poseT * 0.6, f.y > 0 ? 0.5 : 0, Math.abs(f.x - f.homeX) * 4);
    }
    const tick = <T extends { age: number; maxMs: number }>(arr: T[], s: number, fn?: (x: T) => boolean) => {
      for (let i = arr.length - 1; i >= 0; i--) { const it = arr[i]!; if ((it.age += dt / it.maxMs) >= 1 || fn?.(it)) arr.splice(i, 1); else fx = Math.max(fx, (1 - it.age) * s); }
    };
    tick(this.arcs, 0.5); tick(this.rings, 0.45);
    tick(this.sparks, 0.45, (sp) => { sp.x += sp.vx * ds; sp.y += sp.vy * ds; sp.vy -= 0.08 * ds; return false; });
    tick(this.waves, 0.55, (w) => {
      w.x += w.vx * ds; w.y += w.vy * ds;
      const tgt = w.side === 'L' ? this.p2 : this.p1;
      if (!w.deflected && Math.abs(w.x - tgt.x) < 0.048) {
        w.deflected = true; w.vx *= -0.32; w.vy = 1.65; tgt.pose = 'guard'; tgt.poseT = 1; tgt.lean = tgt.side === 'L' ? -0.35 : 0.35;
        pushCap(this.rings, 5, { x: w.x, y: Math.max(5, w.y), maxR: 9.5, warm: true, age: 0, maxMs: 340 });
        this.sparksAt(w.x, Math.max(6, w.y), 4, true);
      }
      return w.y > 32;
    });
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const g = this.ghosts[i]!; if ((g.alpha *= Math.pow(0.68, ds)) < 0.03) this.ghosts.splice(i, 1); else fx = Math.max(fx, g.alpha * 0.4); }
    return Math.max(this.energy, this.clashFlash, fx, this.aiWorking ? 0.5 : 0);
  }

  reset(): void {
    this.energy = this.clashFlash = this.combo = this.tagMs = 0;
    if (!this.aiWorking) this.aiTag = '';
    for (const f of this.fighters) { f.x = f.homeX; f.y = f.vy = f.lean = f.flip = f.poseT = 0; f.pose = 'ready'; }
    this.arcs.length = this.waves.length = this.rings.length = this.sparks.length = this.ghosts.length = 0;
  }

  private exec(atkIdx: number, move: DuelMoveId, amp: number): void {
    const atk = this.fighters[atkIdx]!, side = atk.side, d = side === 'L' ? 1 : -1;
    const def = this.fighters[side === 'L' ? (atkIdx === 1 ? 3 : 2) : (atkIdx === 3 ? 1 : 0)]!;
    const ally = this.fighters[atkIdx ^ 1]!, mid = (atk.homeX + def.homeX) * 0.5;
    const arc = (x: number, y: number, r: number, a0: number, a1: number, s: DuelSide, kind: DuelArcFx['kind'], maxMs: number) =>
      pushCap(this.arcs, 5, { x, y, r, a0, a1, side: s, kind, age: 0, maxMs });
    const ring = (x: number, y: number, maxR: number, warm: boolean) => pushCap(this.rings, 5, { x, y, maxR, warm, age: 0, maxMs: 340 });

    if (++this.hits > 9999) this.hits = 9999;
    if (++this.combo > 99) this.combo = 99;
    this.energy = Math.min(1, Math.max(this.energy, 0.72 + amp * 0.25));
    this.lastMove = move; this.lastMoveLabel = labelOf(move);

    if (move === 'clash') {
      for (const f of this.fighters) {
        const s = f.side === 'L' ? 1 : -1, fl = f.weapon !== 'katana';
        this.ghost(f, 0.28); f.x = 0.47 - s * (fl ? 0.085 : 0.032); f.y = fl ? 6.5 : 4.5; f.vy = fl ? 3.2 : 2.7; f.lean = s * 0.5; f.pose = 'clash'; f.poseT = 1;
      }
      this.clashFlash = 1; arc(0.47, 13, 13.5, -2.5, 0.6, 'L', 'crescent', 360); arc(0.47, 13, 13.5, 2.5, 5.6, 'R', 'crescent', 360);
      ring(0.47, 13, 16.5, true); return this.sparksAt(0.47, 13, 8, true);
    }

    this.ghost(atk, 0.34); atk.pose = move; atk.poseT = 1; atk.lean = d * 0.44;
    ally.x = ally.homeX + d * 0.025; ally.lean = d * 0.2;
    if (move === 'wave') {
      atk.x = atk.homeX + d * 0.025;
      return pushCap(this.waves, 3, { x: atk.x + d * 0.035, y: 8.5, vx: d * 0.028, vy: 0, side, deflected: false, age: 0, maxMs: 390 });
    }
    def.pose = move === 'kick' ? 'recoil' : 'guard'; def.poseT = 0.9; def.lean = (move === 'kick' ? d : -d) * 0.28;
    if (move === 'slash') {
      atk.x = mid - d * 0.04; def.x = def.homeX + d * 0.018;
      arc(mid, 9.5, 11.5, d > 0 ? -1.4 : 1.74, d > 0 ? 1.15 : 4.29, side, 'crescent', 300); this.sparksAt(mid + d * 0.012, 9.5, 4, true);
    } else if (move === 'kick') {
      atk.x = mid - d * 0.035; atk.y = 4; atk.vy = 2.85; atk.lean = d * 0.56; def.x = def.homeX + d * 0.03;
      this.ghost({ ...atk, x: atk.homeX + d * 0.04, y: 2.5 }, 0.24); ring(mid + d * 0.015, 10, 9.5, false); this.sparksAt(mid + d * 0.015, 10, 4, false);
    } else if (move === 'cross') {
      atk.x = def.homeX + d * 0.038; atk.lean = d * 0.62; this.ghost({ ...atk, x: mid, y: 1.5 }, 0.28);
      arc(mid, 9.5, 9.5, 0, 1, side, 'cross', 340); this.sparksAt(mid, 9.5, 5, true);
    } else {
      atk.x = mid - d * 0.032; atk.y = 3; atk.vy = 3.35; atk.lean = d * 0.24; def.x = mid + d * 0.045; def.y = 2; def.vy = 2.6;
      arc(mid, 11.5, 12, -2.67, -0.47, side, 'rise', 330); ring(mid, 13, 10.5, true); this.sparksAt(mid, 13, 4, true);
    }
  }

  private evade(idx: number, isFlip: boolean, amp: number): void {
    const f = this.fighters[idx]!, d = f.side === 'L' ? 1 : -1;
    this.ghost(f, 0.34); f.pose = isFlip ? 'flip' : 'dodge'; f.poseT = isFlip ? 1 : 0.85;
    this.lastMove = f.pose; this.lastMoveLabel = labelOf(f.pose);
    if (isFlip) {
      f.flip = 1; f.y = 3.5; f.vy = 3.25; f.x = f.homeX + d * 0.04; this.energy = Math.min(1, Math.max(this.energy, 0.65 + amp * 0.2));
      pushCap(this.rings, 5, { x: f.x, y: 8, maxR: 9, warm: false, age: 0, maxMs: 340 }); this.sparksAt(f.x, 9, 3, false);
    } else { f.x = f.homeX - d * 0.06; f.lean = -d * 0.42; this.energy = Math.max(this.energy, 0.45); }
  }

  private sparksAt(x: number, y: number, n: number, warm: boolean): void {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + (this.seq % 5) * 0.45;
      pushCap(this.sparks, 12, { x, y, vx: Math.cos(a) * 0.0085, vy: Math.sin(a) * 0.65 + 0.35, size: 1.5 + (i % 2) * 0.7, warm, age: 0, maxMs: 320 });
    }
  }

  private ghost(f: DuelFighter, alpha: number): void { pushCap(this.ghosts, 6, { x: f.x, y: f.y, lean: f.lean, pose: f.pose, side: f.side, weapon: f.weapon, alpha }); }
}
