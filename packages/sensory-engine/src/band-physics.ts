/**
 * Vibe Coding Band (`band`) Physics — Interactive OASIS Live-Coding Crew.
 * Starts as a 4-piece quartet (KEYS, GUITAR, BASS, DRUMS) and dynamically expands up to 10
 * musicians as concurrent Antigravity windows/sessions/subagents work in parallel, with
 * rhythm tempo scaling smoothly with live token speed (`tps`).
 */
import type { VisualizerPulseEvent } from './types.js';
import { formatMidiNoteLabel, inferLanternTag, pushCap } from './melodyhop-palette.js';
import {
  BAND_CAST, BAND_MAX_MEMBERS, BAND_MIN_MEMBERS, bandSlotX, bandTempoMul,
  createBandRain, isBandZhLocale, isBandZhTwLocale, pickBandBanter, pickBandQuip,
  type BandBubble, type BandGlyph, type BandInteraction, type BandMember, type BandNoteFx,
  type BandPacket, type BandPointerResult, type BandState, type BandWaveFx, type MatrixDrop,
} from './band-quips.js';

export * from './band-quips.js';

const CODE_GLYPHS: readonly BandGlyph[] = ['</>', '0x', '=>', '{}'];
const PACKET_LABELS: readonly BandPacket['label'][] = ['{}', '0x', '=>', '♪'];

export class BandPhysics implements BandState {
  readonly members: BandMember[] = BAND_CAST.map(([role], i) => ({
    role, x: bandSlotX(Math.min(i, 3), BAND_MIN_MEMBERS), dx: 0, targetDx: 0, facing: i < 2 ? 1 : -1,
    enter: i < BAND_MIN_MEMBERS ? 1 : 0, pose: 'play', poseMs: 0, bob: 0, play: 0, jump: 0, vy: 0, spot: role === 'keys' ? 0.28 : 0.1, waveDelayMs: 0,
  }));
  activeCount = BAND_MIN_MEMBERS; liveTps = 0; tempoMul = 1;
  readonly rain: MatrixDrop[] = createBandRain(22);
  readonly eq = new Float32Array(16);
  packet: BandPacket | null = null;
  interaction: BandInteraction = { kind: 'none', a: 0, b: 1, ageMs: 0, maxMs: 0, tag: '' };
  readonly bubbles: BandBubble[] = [];
  phase = 0; energy = 0; encoreFlash = 0; soloIdx = 0; beats = 0; lastNoteLabel = ''; aiWorking = false; aiTag = '';
  readonly notes: BandNoteFx[] = [];
  readonly waves: BandWaveFx[] = [];
  private seq = 0; private quipSeq = 0; private banterGate = 0; private bubbleCooldownMs = 0; private zh = false; private zhTw = false;
  private aiMood = 'idle'; private aiJamMs = 0; private tagMs = 0; private interactCooldownMs = 0; private smoothTps = 0;

  setLocale(locale?: string): void {
    const nextZh = isBandZhLocale(locale), nextTw = isBandZhTwLocale(locale);
    if (nextZh !== this.zh || nextTw !== this.zhTw) { this.zh = nextZh; this.zhTw = nextTw; this.bubbles.length = 0; this.bubbleCooldownMs = 0; }
  }

  /** Scales crew size (4..10) for concurrent windows/agents and tracks live token speed (`tps`). */
  setLiveTelemetry(activeWorkers?: number, tokensPerSec?: number): void {
    const w = typeof activeWorkers === 'number' && Number.isFinite(activeWorkers) ? Math.max(0, Math.round(activeWorkers)) : 0;
    const target = Math.max(BAND_MIN_MEMBERS, Math.min(BAND_MAX_MEMBERS, BAND_MIN_MEMBERS + Math.max(0, w - 1)));
    const prev = this.activeCount;
    if (target !== prev) {
      this.activeCount = target;
      const mid = (target - 1) * 0.5;
      for (let i = 0; i < BAND_MAX_MEMBERS; i++) {
        const m = this.members[i]!;
        if (i < target) {
          const nx = bandSlotX(i, target);
          if (i >= prev) { m.x = nx; m.dx = m.targetDx = 0; m.vy = 2.4; m.bob = 0.9; m.play = 0.85; m.spot = 0.52; }
          else { m.dx = m.x + m.dx - nx; m.x = nx; m.targetDx = 0; }
          m.facing = i <= mid ? 1 : -1;
        } else { m.targetDx = 0; m.waveDelayMs = 0; }
      }
      if (this.soloIdx >= target) this.soloIdx = 0;
      if (this.packet && (this.packet.fromIdx >= target || this.packet.toIdx >= target)) this.packet = null;
      if (this.interaction.kind !== 'none' && (this.interaction.a >= target || this.interaction.b >= target)) this.interaction.kind = 'none';
      for (let i = this.bubbles.length - 1; i >= 0; i--) if (this.bubbles[i]!.memberIdx >= target) this.bubbles.splice(i, 1);
      if (target > prev) { this.energy = Math.max(this.energy, 0.65); this.startWave(); }
    }
    const tps = typeof tokensPerSec === 'number' && Number.isFinite(tokensPerSec) && tokensPerSec > 0 ? Math.min(400, tokensPerSec) : 0;
    this.liveTps = tps;
    if (tps <= 0 && !this.aiWorking) { this.smoothTps = 0; this.tempoMul = 1; }
    else if (this.aiWorking && this.smoothTps <= 0 && tps > 0) { this.smoothTps = tps; this.tempoMul = bandTempoMul(tps); }
  }

  onPulse(evt: VisualizerPulseEvent, _playhead = 0.5, intensity = 0.85, _nowMs = 0): void {
    const amp = Math.max(0.4, Math.min(1, intensity));
    const q = (this.seq = (this.seq + 1) & 0x7fff);
    const n = this.activeCount;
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
        const idx = q % n;
        this.hit(idx, 60 + (q % 14), 0.74, idx === 0 ? '</>' : '♪', false);
        if (this.interactCooldownMs <= 0 && q % 9 === 0) this.triggerPlayfulInteraction(idx, q, true);
      }
      return;
    }
    if (evt.kind === 'petPaw' || evt.kind === 'petStep') return this.hit(q % n, 69, 0.76, '{}', false);

    const chord = Boolean(evt.notes && evt.notes.length > 1);
    const midi = evt.notes?.[evt.notes.length - 1]?.midi ?? evt.midi ?? (62 + (q % 16));
    this.beats++;
    if (this.beats % 24 === 0) return this.encore(0.92, midi);
    const idx = n > 4 && q % 3 === 0 ? (4 + (q % (n - 4))) : (chord || midi >= 74 ? 1 : midi <= 58 ? 2 : q % 4 === 3 ? 3 : 0);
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
    this.hit(idx, BAND_CAST[idx]![1][0], 0.84, idx === 0 ? '</>' : idx === 2 ? '0x' : '=>', false);
    if (idx === 0) this.startPass(0, 1);
    else if (idx === 1) this.startDuet();
    else if (idx === 3) this.startWave();
    else this.startSwap(2, 0);
  }

  triggerPointer(xRatio: number, _nowMs = 0): BandPointerResult {
    const xr = Math.max(0.03, Math.min(0.97, Number.isFinite(xRatio) ? xRatio : 0.5));
    const n = this.activeCount;
    let idx = 0;
    for (let i = 1; i < n; i++) {
      if (Math.abs((this.members[i]!.x + this.members[i]!.dx) - xr) < Math.abs((this.members[idx]!.x + this.members[idx]!.dx) - xr)) idx = i;
    }
    const role = this.members[idx]!.role, [midi, bonusMidi] = BAND_CAST[idx]![1];
    this.beats++;
    this.hit(idx, midi, 0.9, idx === 0 ? '</>' : idx === 2 ? '0x' : '♫', idx === 3 || idx === 9);
    if (this.beats > 14 && this.beats % 3 === 0) this.startSwap(idx, (idx + 1 + (this.seq % Math.max(1, n - 1))) % n);
    else if (idx === 1 || idx === 2 || idx === 5 || idx === 7) this.startDuet(idx, (idx + 1) % n);
    else if (idx === 3 || idx === 8) { pushCap(this.waves, 3, { x: this.members[idx]!.x, y: 18, maxR: 13, gold: true, age: 0, maxMs: 300 }); this.startWave(); }
    else this.startPass(idx, (idx + 1 + (this.seq % Math.max(1, n - 1))) % n);
    return { action: 'solo', role, midi, bonusMidi, xRatio: xr };
  }

  triggerSwap(aIdx = 0, bIdx = 1): void { this.startSwap(aIdx, bIdx, true); }

  step(dtMs: number): number {
    const dt = Number.isFinite(dtMs) ? Math.max(8, Math.min(64, dtMs)) : 28, ds = dt / 28, dtSec = dt / 1000, n = this.activeCount;
    if (this.interactCooldownMs > 0) this.interactCooldownMs = Math.max(0, this.interactCooldownMs - dt);
    if (this.bubbleCooldownMs > 0) this.bubbleCooldownMs = Math.max(0, this.bubbleCooldownMs - dt);
    const tpsTarget = this.aiWorking ? this.liveTps : 0;
    this.smoothTps += (tpsTarget - this.smoothTps) * Math.min(1, dtSec * 2.8);
    if (this.smoothTps < 0.5) this.smoothTps = 0;
    this.tempoMul = this.smoothTps > 0 ? bandTempoMul(this.smoothTps) : 1;

    if (this.aiWorking) {
      this.energy = Math.max(this.energy * Math.pow(0.93, ds), 0.56);
      const jamPeriodMs = Math.max(125, Math.min(440, 360 / this.tempoMul));
      if ((this.aiJamMs += dt) >= jamPeriodMs) {
        this.aiJamMs = 0;
        const q = (this.seq = (this.seq + 1) & 0x7fff), idx = q % n;
        this.hit(idx, 60 + (q % 14), 0.76, idx === 0 ? '</>' : q % 3 === 0 ? '0x' : '♪', false);
        if (q % 5 === 0) this.triggerPlayfulInteraction(idx, q, true);
      }
    } else if ((this.energy *= Math.pow(0.71, ds)) < 0.012) this.energy = 0;
    if ((this.encoreFlash *= Math.pow(0.68, ds)) < 0.014) this.encoreFlash = 0;
    if (this.tagMs > 0 && (this.tagMs = Math.max(0, this.tagMs - dt)) === 0 && !this.aiWorking) this.aiTag = '';
    if (this.energy > 0.01 || this.aiWorking) {
      this.phase = (this.phase + dtSec * (8.5 + this.energy * 10.5) * this.tempoMul) % 628.3185;
      const rainSpeed = (0.55 + this.energy * 1.1) * (0.7 + 0.3 * this.tempoMul);
      for (const d of this.rain) {
        d.y += d.speed * rainSpeed * dtSec;
        if (d.y > 1.34) { d.y = -0.06 - ((d.seed + this.seq) % 4) * 0.04; d.seed = (d.seed * 13 + 7) & 0x3ff; }
      }
    }
    let maxA = Math.max(this.energy, this.encoreFlash, this.aiWorking ? 0.55 : 0);
    if (this.packet) {
      this.packet.progress += dt / this.packet.durationMs;
      if (this.packet.progress >= 1) {
        const to = Math.min(n - 1, this.packet.toIdx), m = this.members[to]!;
        m.pose = 'catch'; m.poseMs = 260; m.bob = m.play = 0.95; m.spot = 0.82; if (!m.jump) m.vy = 2.0;
        this.soloIdx = to;
        pushCap(this.waves, 3, { x: m.x + m.dx, y: 17, maxR: 10, gold: false, age: 0, maxMs: 260 });
        this.packet = null;
      } else maxA = Math.max(maxA, 0.48);
    }
    if (this.interaction.kind !== 'none') {
      if ((this.interaction.ageMs += dt) >= this.interaction.maxMs) {
        this.interaction.kind = 'none';
        for (let i = 0; i < n; i++) { this.members[i]!.targetDx = 0; this.members[i]!.facing = this.members[i]!.x < 0.48 ? 1 : -1; }
      } else maxA = Math.max(maxA, 0.32);
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]!;
      if (b.delayMs > 0) { b.delayMs = Math.max(0, b.delayMs - dt); maxA = Math.max(maxA, 0.2); }
      else if ((b.ageMs += dt) >= b.maxMs) this.bubbles.splice(i, 1);
      else maxA = Math.max(maxA, 0.22);
    }
    for (let i = 0; i < BAND_MAX_MEMBERS; i++) {
      const m = this.members[i]!, want = i < n ? 1 : 0;
      if (m.enter !== want) {
        m.enter += (want - m.enter) * Math.min(1, 0.28 * ds);
        if (Math.abs(want - m.enter) < 0.02) m.enter = want; else maxA = Math.max(maxA, 0.36);
      }
      if (i >= n && m.enter <= 0) continue;
      if (m.waveDelayMs > 0) {
        if ((m.waveDelayMs = Math.max(0, m.waveDelayMs - dt)) === 0) { m.vy = 2.3; m.bob = 0.9; m.play = 0.85; }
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
    for (let i = this.notes.length - 1; i >= 0; i--) { const nt = this.notes[i]!; if ((nt.age += dt / nt.maxMs) >= 1) this.notes.splice(i, 1); else { nt.x += nt.vx * ds; nt.y += nt.vy * ds; maxA = Math.max(maxA, (1 - nt.age) * 0.4); } }
    for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]!; if ((w.age += dt / w.maxMs) >= 1) this.waves.splice(i, 1); else maxA = Math.max(maxA, (1 - w.age) * 0.4); }
    return maxA;
  }

  reset(): void {
    this.energy = this.encoreFlash = this.tagMs = this.interactCooldownMs = this.bubbleCooldownMs = 0;
    this.packet = null; this.interaction = { kind: 'none', a: 0, b: 1, ageMs: 0, maxMs: 0, tag: '' };
    this.bubbles.length = 0;
    if (!this.aiWorking) { this.aiTag = ''; this.smoothTps = 0; this.tempoMul = 1; }
    this.eq.fill(0); this.notes.length = this.waves.length = 0;
    for (let i = 0; i < BAND_MAX_MEMBERS; i++) {
      const m = this.members[i]!;
      m.dx = m.targetDx = m.bob = m.play = m.jump = m.vy = m.poseMs = m.waveDelayMs = 0;
      m.enter = i < this.activeCount ? 1 : 0;
      m.pose = 'play'; m.facing = m.x < 0.48 ? 1 : -1; m.spot = i === this.soloIdx ? 0.24 : 0.1;
    }
  }

  private sayBanter(aIdx: number, bIdx: number, gold = false, force = false): void {
    if (!force && (this.bubbleCooldownMs > 0 || (++this.banterGate % 4 !== 0))) return;
    const [call, reply] = pickBandBanter(this.quipSeq++, this.zh, this.zhTw);
    this.bubbles.length = 0;
    this.bubbles.push({ memberIdx: aIdx, text: call, delayMs: 0, ageMs: 0, maxMs: 1850, gold }, { memberIdx: bIdx, text: reply, delayMs: 260, ageMs: 0, maxMs: 1850, gold: false });
    this.bubbleCooldownMs = 7600;
  }

  private saySolo(idx: number, gold: boolean, force = false): void {
    if (!force && (this.bubbleCooldownMs > 0 || (++this.banterGate % 4 !== 0))) return;
    this.bubbles.length = 0;
    this.bubbles.push({ memberIdx: idx, text: pickBandQuip(this.quipSeq++, this.zh, this.zhTw), delayMs: 0, ageMs: 0, maxMs: 1700, gold });
    this.bubbleCooldownMs = 7600;
  }

  private triggerPlayfulInteraction(fromIdx: number, q: number, allowSwap: boolean): void {
    const n = this.activeCount, pick = q % 5;
    if (pick === 0) this.startPass(fromIdx, (fromIdx + 1 + (q % Math.max(1, n - 1))) % n);
    else if (pick === 1) this.startDuet();
    else if (pick === 2 && allowSwap) this.startSwap(fromIdx, (fromIdx + 1 + (q % Math.max(1, n - 1))) % n);
    else if (pick === 3) this.startWave();
    else this.startHighFive(q % Math.max(1, n - 1));
  }

  private startPass(fromIdx: number, toIdx: number): void {
    const n = this.activeCount;
    if (fromIdx === toIdx) toIdx = (fromIdx + 1) % n;
    const a = this.members[fromIdx]!, b = this.members[toIdx]!;
    a.facing = b.x >= a.x ? 1 : -1; b.facing = a.x >= b.x ? 1 : -1;
    a.pose = 'toss'; a.poseMs = 260;
    this.packet = { fromIdx, toIdx, progress: 0, durationMs: 360, label: PACKET_LABELS[this.seq % PACKET_LABELS.length]! };
    this.interaction = { kind: 'pass', a: fromIdx, b: toIdx, ageMs: 0, maxMs: 420, tag: 'SYNC' };
    this.sayBanter(fromIdx, toIdx, false); this.interactCooldownMs = 680;
  }

  private startDuet(aIdx = 1, bIdx = 2): void {
    const n = this.activeCount, ai = aIdx % n;
    let bi = bIdx % n;
    if (ai === bi) bi = (ai + 1) % n;
    const g = this.members[ai]!, b = this.members[bi]!, mid = (g.x + b.x) * 0.5, gLeft = g.x <= b.x;
    const sep = n > 6 ? 0.02 : 0.028;
    g.targetDx = (mid + (gLeft ? -sep : sep)) - g.x; b.targetDx = (mid + (gLeft ? sep : -sep)) - b.x;
    g.facing = gLeft ? 1 : -1; b.facing = gLeft ? -1 : 1;
    g.pose = b.pose = 'duet'; g.poseMs = b.poseMs = 560; g.bob = b.bob = 0.9; g.play = b.play = 0.95;
    this.interaction = { kind: 'duet', a: ai, b: bi, ageMs: 0, maxMs: 560, tag: 'JAM' };
    this.sayBanter(ai, bi, false); this.interactCooldownMs = 780;
  }

  private startSwap(aIdx: number, bIdx: number, forceBanter = false): void {
    const n = this.activeCount;
    aIdx %= n; bIdx %= n;
    if (aIdx === bIdx) bIdx = (aIdx + 1) % n;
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
    const n = this.activeCount, order = Array.from({ length: n }, (_, i) => i).sort((i, j) => this.members[j]!.x - this.members[i]!.x);
    const stepMs = Math.max(42, Math.round(280 / n));
    for (let k = 0; k < n; k++) { const m = this.members[order[k]!]!; m.waveDelayMs = k * stepMs; m.facing = k === 0 ? -1 : 1; }
    this.interaction = { kind: 'wave', a: order[0]!, b: order[n - 1]!, ageMs: 0, maxMs: 480, tag: 'WAVE' };
    this.saySolo(order[0]!, false); this.interactCooldownMs = 720;
  }

  private startHighFive(seedIdx: number): void {
    const n = this.activeCount, sorted = Array.from({ length: n }, (_, i) => i).sort((i, j) => this.members[i]!.x - this.members[j]!.x);
    const pair = Math.min(n - 2, Math.max(0, seedIdx % Math.max(1, n - 1))), aIdx = sorted[pair]!, bIdx = sorted[pair + 1]!;
    const a = this.members[aIdx]!, b = this.members[bIdx]!, mid = (a.x + b.x) * 0.5;
    a.targetDx = (mid - 0.016) - a.x; b.targetDx = (mid + 0.016) - b.x;
    a.facing = 1; b.facing = -1; a.pose = b.pose = 'highfive'; a.poseMs = b.poseMs = 480; a.vy = b.vy = 2.0; a.bob = b.bob = 0.95;
    this.interaction = { kind: 'highfive', a: aIdx, b: bIdx, ageMs: 0, maxMs: 500, tag: 'GG!' };
    pushCap(this.waves, 3, { x: mid, y: 20, maxR: 11, gold: true, age: 0, maxMs: 280 });
    this.sayBanter(aIdx, bIdx, true); this.interactCooldownMs = 780;
  }

  private hit(idx: number, midi: number, amp: number, glyph: BandGlyph, gold: boolean): void {
    const n = this.activeCount;
    idx = ((idx % n) + n) % n;
    const m = this.members[idx]!;
    this.soloIdx = idx; this.energy = Math.min(1, Math.max(this.energy, 0.62 + amp * 0.28));
    this.lastNoteLabel = formatMidiNoteLabel(midi); m.bob = 0.95; m.play = 1; m.spot = 0.78;
    if (!m.jump && amp > 0.72) m.vy = 1.65 + amp * 0.55;
    for (let i = 0; i < n; i++) {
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
    const n = this.activeCount;
    this.encoreFlash = 0.72; this.energy = Math.max(this.energy, 0.92); this.lastNoteLabel = formatMidiNoteLabel(midi);
    this.startHighFive(this.seq % Math.max(1, n - 1));
    for (let i = 0; i < n; i++) { const m = this.members[i]!; m.bob = m.play = 0.92; if (!m.jump) m.vy = 2.4 + (i % 2) * 0.4; }
    for (let i = 0; i < this.eq.length; i++) this.eq[i] = Math.max(this.eq[i]!, (0.45 + 0.35 * Math.sin(i * 0.8 + this.phase)) * amp);
    pushCap(this.notes, 6, { x: 0.46, y: 24, vx: 0, vy: 0.62, glyph: '✦', gold: true, age: 0, maxMs: 360 });
  }
}
