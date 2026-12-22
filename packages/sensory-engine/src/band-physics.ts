/**
 * Vibe Coding Band (`band`) Physics — Interactive OASIS Live-Coding Crew.
 * 4 cyber-coders (KEYS, GUITAR, BASS, DRUMS) with 5 playful teammate interactions
 * (`pass`, `duet`, `swap`, `wave`, `highfive`), comic-timed programmer/LLM banter,
 * subtle OASIS holographic code rain, rare calm big effects, and <=700ms 0-fps settle.
 */
import type { VisualizerPulseEvent } from './types.js';
import { formatMidiNoteLabel, inferLanternTag, pushCap } from './melodyhop-palette.js';
import {
  createBandRain, isBandZhLocale, pickBandBanter, pickBandQuip,
  type BandBubble, type BandGlyph, type BandInteraction, type BandMember, type BandNoteFx,
  type BandPacket, type BandPointerResult, type BandRole, type BandState, type BandWaveFx, type MatrixDrop,
} from './band-quips.js';

export * from './band-quips.js';

const ROLES: readonly [BandRole, number, -1 | 1][] = [['keys', 0.19, 1], ['guitar', 0.37, 1], ['bass', 0.55, -1], ['drums', 0.73, -1]];
const SOLO_MIDI: readonly (readonly [number, number])[] = [[64, 71], [76, 83], [52, 59], [69, 74]];
const CODE_GLYPHS: readonly BandGlyph[] = ['</>', '0x', '=>', '{}'];
const PACKET_LABELS: readonly BandPacket['label'][] = ['{}', '0x', '=>', '♪'];

export class BandPhysics implements BandState {
  readonly members: BandMember[] = ROLES.map(([role, x, facing]) => ({
    role, x, dx: 0, targetDx: 0, facing, pose: 'play', poseMs: 0, bob: 0, play: 0, jump: 0, vy: 0, spot: role === 'keys' ? 0.28 : 0.1, waveDelayMs: 0,
  }));
  readonly rain: MatrixDrop[] = createBandRain(22);
  readonly eq = new Float32Array(16);
  packet: BandPacket | null = null;
  interaction: BandInteraction = { kind: 'none', a: 0, b: 1, ageMs: 0, maxMs: 0, tag: '' };
  readonly bubbles: BandBubble[] = [];
  phase = 0; energy = 0; encoreFlash = 0; soloIdx = 0; beats = 0; lastNoteLabel = ''; aiWorking = false; aiTag = '';
  readonly notes: BandNoteFx[] = [];
  readonly waves: BandWaveFx[] = [];
  private seq = 0; private quipSeq = 0; private banterGate = 0; private bubbleCooldownMs = 0; private zh = false; private aiMood = 'idle'; private aiJamMs = 0; private tagMs = 0; private interactCooldownMs = 0;

  setLocale(locale?: string): void {
    const nextZh = isBandZhLocale(locale);
    if (nextZh !== this.zh) { this.zh = nextZh; this.bubbles.length = 0; this.bubbleCooldownMs = 0; }
  }

  onPulse(evt: VisualizerPulseEvent, _playhead = 0.5, intensity = 0.85, _nowMs = 0): void {
    const amp = Math.max(0.4, Math.min(1, intensity));
    const q = (this.seq = (this.seq + 1) & 0x7fff);
    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) return this.encore(amp);
    if (evt.special === 'backspace') return this.hit(2, 52, amp * 0.78, '0x', false);
    if (evt.kind === 'key' && evt.special === 'space') {
      this.hit(3, 69, Math.min(1, amp + 0.08), '✦', true);
      pushCap(this.waves, 3, { x: this.members[3]!.x, y: 18, maxR: 13, gold: true, age: 0, maxMs: 300 });
      if (this.interactCooldownMs <= 0) this.startWave();
      return;
    }
    if (evt.kind === 'token') {
      this.energy = Math.max(this.energy, 0.58);
      if (q % 3 === 0) {
        const idx = q % 4;
        this.hit(idx, 60 + (q % 14), 0.74, idx === 0 ? '</>' : '♪', false);
        if (this.interactCooldownMs <= 0 && q % 9 === 0) this.triggerPlayfulInteraction(idx, q, true);
      }
      return;
    }
    if (evt.kind === 'petPaw' || evt.kind === 'petStep') return this.hit(q % 2, 69, 0.76, '{}', false);

    const chord = Boolean(evt.notes && evt.notes.length > 1);
    const midi = evt.notes?.[evt.notes.length - 1]?.midi ?? evt.midi ?? (62 + (q % 16));
    this.beats++;
    if (this.beats % 24 === 0) return this.encore(0.92, midi);
    const idx = chord || midi >= 74 ? 1 : midi <= 58 ? 2 : q % 4 === 3 ? 3 : 0;
    const isCode = idx === 0 || q % 4 === 0;
    this.hit(idx, midi, amp, isCode ? CODE_GLYPHS[q % CODE_GLYPHS.length]! : chord ? '♫' : '♪', chord);
    if (this.beats % 6 === 0 && this.interactCooldownMs <= 0) this.triggerPlayfulInteraction(idx, q, this.beats >= 12);
    else if (this.beats % 28 === 0 && this.bubbles.length === 0) this.saySolo(idx, false);
  }

  setAiWorking(active: boolean, mood?: string): void {
    const prev = this.aiWorking;
    this.aiWorking = Boolean(active);
    this.aiMood = mood || (this.aiWorking ? 'working' : 'idle');
    this.aiTag = this.aiWorking ? inferLanternTag(this.aiMood) : '';
    if (this.aiWorking && !prev) { this.energy = Math.max(this.energy, 0.62); this.aiJamMs = 200; this.startPass(0, 1); }
  }

  triggerHookEvent(mood: string, caption?: string, _nowMs = 0): void {
    const tag = (this.aiTag = inferLanternTag(mood, caption));
    this.tagMs = 620;
    if (tag === 'OK') return this.encore(0.9, 76);
    const idx = tag === 'READ' ? 1 : tag === 'EDIT' ? 0 : tag === 'RUN' ? 3 : 2;
    this.hit(idx, SOLO_MIDI[idx]![0], 0.84, idx === 0 ? '</>' : idx === 2 ? '0x' : '=>', false);
    if (idx === 0) this.startPass(0, 1);
    else if (idx === 1) this.startDuet();
    else if (idx === 3) this.startWave();
    else this.startSwap(2, 0);
  }

  triggerPointer(xRatio: number, _nowMs = 0): BandPointerResult {
    const xr = Math.max(0.03, Math.min(0.97, Number.isFinite(xRatio) ? xRatio : 0.5));
    let idx = 0;
    for (let i = 1; i < 4; i++) {
      if (Math.abs((this.members[i]!.x + this.members[i]!.dx) - xr) < Math.abs((this.members[idx]!.x + this.members[idx]!.dx) - xr)) idx = i;
    }
    const role = this.members[idx]!.role, [midi, bonusMidi] = SOLO_MIDI[idx]!;
    this.beats++;
    this.hit(idx, midi, 0.9, idx === 0 ? '</>' : idx === 2 ? '0x' : '♫', idx === 3);
    if (this.beats > 14 && this.beats % 3 === 0) this.startSwap(idx, (idx + 1 + (this.seq % 2)) % 4);
    else if (idx === 1 || idx === 2) this.startDuet();
    else if (idx === 3) { pushCap(this.waves, 3, { x: this.members[3]!.x, y: 18, maxR: 13, gold: true, age: 0, maxMs: 300 }); this.startWave(); }
    else this.startPass(0, 1 + (this.seq % 3));
    return { action: 'solo', role, midi, bonusMidi, xRatio: xr };
  }

  triggerSwap(aIdx = 0, bIdx = 1): void { this.startSwap(aIdx, bIdx, true); }

  step(dtMs: number): number {
    const dt = Number.isFinite(dtMs) ? Math.max(8, Math.min(64, dtMs)) : 28, ds = dt / 28, dtSec = dt / 1000;
    if (this.interactCooldownMs > 0) this.interactCooldownMs = Math.max(0, this.interactCooldownMs - dt);
    if (this.bubbleCooldownMs > 0) this.bubbleCooldownMs = Math.max(0, this.bubbleCooldownMs - dt);

    if (this.aiWorking) {
      this.energy = Math.max(this.energy * Math.pow(0.93, ds), 0.56);
      if ((this.aiJamMs += dt) >= 360) {
        this.aiJamMs = 0;
        const q = (this.seq = (this.seq + 1) & 0x7fff), idx = q % 4;
        this.hit(idx, 60 + (q % 14), 0.76, idx === 0 ? '</>' : q % 3 === 0 ? '0x' : '♪', false);
        if (q % 5 === 0) this.triggerPlayfulInteraction(idx, q, true);
      }
    } else if ((this.energy *= Math.pow(0.71, ds)) < 0.012) this.energy = 0;

    if ((this.encoreFlash *= Math.pow(0.68, ds)) < 0.014) this.encoreFlash = 0;
    if (this.tagMs > 0 && (this.tagMs = Math.max(0, this.tagMs - dt)) === 0 && !this.aiWorking) this.aiTag = '';

    if (this.energy > 0.01 || this.aiWorking) {
      this.phase = (this.phase + dtSec * (9.5 + this.energy * 11)) % 628.3185;
      const rainSpeed = 0.55 + this.energy * 1.15;
      for (let i = 0; i < this.rain.length; i++) {
        const d = this.rain[i]!;
        d.y += d.speed * rainSpeed * dtSec;
        if (d.y > 1.34) { d.y = -0.06 - ((d.seed + this.seq) % 4) * 0.04; d.seed = (d.seed * 13 + 7) & 0x3ff; }
      }
    }

    let maxA = Math.max(this.energy, this.encoreFlash, this.aiWorking ? 0.55 : 0);

    if (this.packet) {
      this.packet.progress += dt / this.packet.durationMs;
      if (this.packet.progress >= 1) {
        const to = this.packet.toIdx, m = this.members[to]!;
        m.pose = 'catch'; m.poseMs = 260; m.bob = 0.95; m.play = 0.95; m.spot = 0.82;
        if (!m.jump) m.vy = 2.0;
        this.soloIdx = to;
        pushCap(this.waves, 3, { x: m.x + m.dx, y: 17, maxR: 10, gold: false, age: 0, maxMs: 260 });
        this.packet = null;
      } else maxA = Math.max(maxA, 0.48);
    }

    if (this.interaction.kind !== 'none') {
      this.interaction.ageMs += dt;
      if (this.interaction.ageMs >= this.interaction.maxMs) {
        this.interaction.kind = 'none';
        for (let i = 0; i < 4; i++) { this.members[i]!.targetDx = 0; this.members[i]!.facing = this.members[i]!.x < 0.46 ? 1 : -1; }
      } else maxA = Math.max(maxA, 0.32);
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]!;
      if (b.delayMs > 0) { b.delayMs = Math.max(0, b.delayMs - dt); maxA = Math.max(maxA, 0.2); }
      else if ((b.ageMs += dt) >= b.maxMs) this.bubbles.splice(i, 1);
      else maxA = Math.max(maxA, 0.22);
    }

    for (let i = 0; i < 4; i++) {
      const m = this.members[i]!;
      if (m.waveDelayMs > 0) {
        m.waveDelayMs = Math.max(0, m.waveDelayMs - dt);
        if (m.waveDelayMs === 0) { m.vy = 2.3; m.bob = 0.9; m.play = 0.85; }
        maxA = Math.max(maxA, 0.42);
      }
      if (m.poseMs > 0 && (m.poseMs = Math.max(0, m.poseMs - dt)) === 0) m.pose = 'play';
      m.dx += (m.targetDx - m.dx) * Math.min(1, 0.24 * ds);
      if (Math.abs(m.targetDx - m.dx) < 0.0006 && m.targetDx === 0) m.dx = 0;
      if ((m.bob *= Math.pow(0.73, ds)) < 0.014) m.bob = 0;
      if ((m.play *= Math.pow(0.74, ds)) < 0.014) m.play = 0;
      if (m.jump > 0 || m.vy) {
        m.jump += m.vy * ds; m.vy -= 1.15 * ds;
        if (m.jump <= 0) m.jump = m.vy = 0; else if (m.jump > 12) { m.jump = 12; m.vy = Math.min(0, m.vy); }
      }
      const tgtSpot = this.encoreFlash > 0.2 ? 0.52 : i === this.soloIdx ? 0.2 + this.energy * 0.42 : 0.08 + this.energy * 0.08;
      m.spot += (tgtSpot - m.spot) * Math.min(1, 0.26 * ds);
      maxA = Math.max(maxA, m.bob * 0.48, m.play * 0.5, m.jump > 0 ? 0.45 : 0, Math.abs(m.dx) > 0.002 ? Math.min(0.4, Math.abs(m.dx) * 8) : 0);
    }

    for (let i = 0; i < this.eq.length; i++) if ((this.eq[i]! *= Math.pow(0.72, ds)) < 0.014) this.eq[i] = 0; else maxA = Math.max(maxA, this.eq[i]! * 0.4);
    for (let i = this.notes.length - 1; i >= 0; i--) { const n = this.notes[i]!; if ((n.age += dt / n.maxMs) >= 1) this.notes.splice(i, 1); else { n.x += n.vx * ds; n.y += n.vy * ds; maxA = Math.max(maxA, (1 - n.age) * 0.4); } }
    for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]!; if ((w.age += dt / w.maxMs) >= 1) this.waves.splice(i, 1); else maxA = Math.max(maxA, (1 - w.age) * 0.4); }
    return maxA;
  }

  reset(): void {
    this.energy = this.encoreFlash = this.tagMs = this.interactCooldownMs = this.bubbleCooldownMs = 0;
    this.packet = null; this.interaction = { kind: 'none', a: 0, b: 1, ageMs: 0, maxMs: 0, tag: '' };
    this.bubbles.length = 0;
    if (!this.aiWorking) this.aiTag = '';
    this.eq.fill(0); this.notes.length = this.waves.length = 0;
    for (let i = 0; i < 4; i++) {
      const m = this.members[i]!;
      m.dx = m.targetDx = m.bob = m.play = m.jump = m.vy = m.poseMs = m.waveDelayMs = 0;
      m.pose = 'play'; m.facing = m.x < 0.46 ? 1 : -1; m.spot = i === this.soloIdx ? 0.24 : 0.1;
    }
  }

  private sayBanter(aIdx: number, bIdx: number, gold = false, force = false): void {
    if (!force && (this.bubbleCooldownMs > 0 || (++this.banterGate % 4 !== 0))) return;
    const [call, reply] = pickBandBanter(this.quipSeq++, this.zh);
    this.bubbles.length = 0;
    this.bubbles.push({ memberIdx: aIdx, text: call, delayMs: 0, ageMs: 0, maxMs: 1850, gold }, { memberIdx: bIdx, text: reply, delayMs: 260, ageMs: 0, maxMs: 1850, gold: false });
    this.bubbleCooldownMs = 7600;
  }

  private saySolo(idx: number, gold: boolean, force = false): void {
    if (!force && (this.bubbleCooldownMs > 0 || (++this.banterGate % 4 !== 0))) return;
    this.bubbles.length = 0;
    this.bubbles.push({ memberIdx: idx, text: pickBandQuip(this.quipSeq++, this.zh), delayMs: 0, ageMs: 0, maxMs: 1700, gold });
    this.bubbleCooldownMs = 7600;
  }

  private triggerPlayfulInteraction(fromIdx: number, q: number, allowSwap: boolean): void {
    const pick = q % 5;
    if (pick === 0) this.startPass(fromIdx, (fromIdx + 1 + (q % 2)) % 4);
    else if (pick === 1) this.startDuet();
    else if (pick === 2 && allowSwap) this.startSwap(fromIdx, (fromIdx + 1 + (q % 3)) % 4);
    else if (pick === 3) this.startWave();
    else this.startHighFive(q % 2 === 0 ? 0 : 2);
  }

  private startPass(fromIdx: number, toIdx: number): void {
    if (fromIdx === toIdx) toIdx = (fromIdx + 1) % 4;
    const a = this.members[fromIdx]!, b = this.members[toIdx]!;
    a.facing = b.x >= a.x ? 1 : -1; b.facing = a.x >= b.x ? 1 : -1;
    a.pose = 'toss'; a.poseMs = 260;
    this.packet = { fromIdx, toIdx, progress: 0, durationMs: 360, label: PACKET_LABELS[this.seq % PACKET_LABELS.length]! };
    this.interaction = { kind: 'pass', a: fromIdx, b: toIdx, ageMs: 0, maxMs: 420, tag: 'SYNC' };
    this.sayBanter(fromIdx, toIdx, false); this.interactCooldownMs = 680;
  }

  private startDuet(): void {
    const g = this.members[1]!, b = this.members[2]!, mid = (g.x + b.x) * 0.5, gLeft = g.x <= b.x;
    g.targetDx = (mid + (gLeft ? -0.028 : 0.028)) - g.x; b.targetDx = (mid + (gLeft ? 0.028 : -0.028)) - b.x;
    g.facing = gLeft ? 1 : -1; b.facing = gLeft ? -1 : 1;
    g.pose = b.pose = 'duet'; g.poseMs = b.poseMs = 560; g.bob = b.bob = 0.9; g.play = b.play = 0.95;
    this.interaction = { kind: 'duet', a: 1, b: 2, ageMs: 0, maxMs: 560, tag: 'JAM' };
    this.sayBanter(1, 2, false); this.interactCooldownMs = 780;
  }

  private startSwap(aIdx: number, bIdx: number, forceBanter = false): void {
    if (aIdx === bIdx) bIdx = (aIdx + 1) % 4;
    const a = this.members[aIdx]!, b = this.members[bIdx]!;
    const oldAx = a.x + a.dx, oldBx = b.x + b.dx, tmpX = a.x;
    a.x = b.x; b.x = tmpX;
    a.dx = oldAx - a.x; a.targetDx = 0; b.dx = oldBx - b.x; b.targetDx = 0;
    a.facing = a.x >= oldAx ? 1 : -1; b.facing = b.x >= oldBx ? 1 : -1;
    a.pose = b.pose = 'swap'; a.poseMs = b.poseMs = 520; a.vy = 2.8; b.vy = 1.5; a.bob = b.bob = 0.95; a.play = b.play = 0.9;
    this.interaction = { kind: 'swap', a: aIdx, b: bIdx, ageMs: 0, maxMs: 540, tag: 'SWAP' };
    this.sayBanter(aIdx, bIdx, false, forceBanter); this.interactCooldownMs = 820;
  }

  private startWave(): void {
    const order = [0, 1, 2, 3].sort((i, j) => this.members[j]!.x - this.members[i]!.x);
    for (let k = 0; k < 4; k++) { const m = this.members[order[k]!]!; m.waveDelayMs = k * 75; m.facing = k === 0 ? -1 : 1; }
    this.interaction = { kind: 'wave', a: order[0]!, b: order[3]!, ageMs: 0, maxMs: 480, tag: 'WAVE' };
    this.saySolo(order[0]!, false); this.interactCooldownMs = 720;
  }

  private startHighFive(leftIdx: number): void {
    const sorted = [0, 1, 2, 3].sort((i, j) => this.members[i]!.x - this.members[j]!.x);
    const aIdx = sorted[leftIdx < 2 ? 0 : 2]!, bIdx = sorted[leftIdx < 2 ? 1 : 3]!;
    const a = this.members[aIdx]!, b = this.members[bIdx]!, mid = (a.x + b.x) * 0.5;
    a.targetDx = (mid - 0.018) - a.x; b.targetDx = (mid + 0.018) - b.x;
    a.facing = 1; b.facing = -1; a.pose = b.pose = 'highfive'; a.poseMs = b.poseMs = 480; a.vy = b.vy = 2.0; a.bob = b.bob = 0.95;
    this.interaction = { kind: 'highfive', a: aIdx, b: bIdx, ageMs: 0, maxMs: 500, tag: 'GG!' };
    pushCap(this.waves, 3, { x: mid, y: 20, maxR: 11, gold: true, age: 0, maxMs: 280 });
    this.sayBanter(aIdx, bIdx, true); this.interactCooldownMs = 780;
  }

  private hit(idx: number, midi: number, amp: number, glyph: BandGlyph, gold: boolean): void {
    const m = this.members[idx]!;
    this.soloIdx = idx; this.energy = Math.min(1, Math.max(this.energy, 0.62 + amp * 0.28));
    this.lastNoteLabel = formatMidiNoteLabel(midi); m.bob = 0.95; m.play = 1; m.spot = 0.78;
    if (!m.jump && amp > 0.72) m.vy = 1.65 + amp * 0.55;
    for (let i = 0; i < 4; i++) {
      if (i === idx) continue;
      const o = this.members[i]!;
      if (this.interaction.kind === 'none') o.facing = m.x >= o.x ? 1 : -1;
      o.bob = Math.max(o.bob, 0.55); o.play = Math.max(o.play, i === 0 || i === 3 ? 0.62 : 0.45);
    }
    const c = m.x * (this.eq.length - 1);
    for (let i = 0; i < this.eq.length; i++) { const e = Math.exp(-((i - c) * (i - c)) / 3.6); if (e > 0.08) this.eq[i] = Math.min(1, Math.max(this.eq[i]!, amp * 0.85 * e)); }
    if (this.seq % 2 === 0) pushCap(this.notes, 6, { x: m.x + m.dx, y: 22, vx: ((this.seq % 3) - 1) * 0.0028, vy: 0.58, glyph, gold, age: 0, maxMs: 340 });
  }

  private encore(amp: number, midi = 76): void {
    this.encoreFlash = 0.72; this.energy = Math.max(this.energy, 0.92); this.lastNoteLabel = formatMidiNoteLabel(midi);
    this.startHighFive(this.seq % 2 === 0 ? 0 : 2);
    for (let i = 0; i < 4; i++) { const m = this.members[i]!; m.bob = m.play = 0.92; if (!m.jump) m.vy = 2.4 + (i % 2) * 0.4; }
    for (let i = 0; i < this.eq.length; i++) this.eq[i] = Math.max(this.eq[i]!, (0.45 + 0.35 * Math.sin(i * 0.8 + this.phase)) * amp);
    pushCap(this.notes, 6, { x: 0.46, y: 24, vx: 0, vy: 0.62, glyph: '✦', gold: true, age: 0, maxMs: 360 });
  }
}
