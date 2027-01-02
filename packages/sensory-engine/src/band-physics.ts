/** Vibe Coding Band (`band`) Physics — 4-to-10-piece live-coding crew synced to token speed (`tps`). */
import type { VisualizerPulseEvent } from './types.js';
import { formatMidiNoteLabel, inferLanternTag, pushCap } from './melodyhop-palette.js';
import {
  BAND_CAST, BAND_MAX_MEMBERS, BAND_MIN_MEMBERS, applyBandChoreo, bandGrooveNote, bandMaxMembersForWidth, bandRoleGlyph, bandSlotX, bandTempoMul, bandTempoTier,
  createBandRain, isBandZhLocale, isBandZhTwLocale, pickBandBanter, pickBandQuip,
  type BandBeatEvent, type BandBubble, type BandGlyph, type BandInteraction, type BandMember, type BandNoteFx,
  type BandPacket, type BandPointerResult, type BandState, type BandTempoTier, type BandWaveFx, type MatrixDrop,
} from './band-quips.js';

export * from './band-quips.js';

export class BandPhysics implements BandState {
  readonly members: BandMember[] = BAND_CAST.map(([role], i) => ({
    role, x: bandSlotX(Math.min(i, 3), BAND_MIN_MEMBERS), dx: 0, targetDx: 0, facing: i < 2 ? 1 : -1,
    enter: i < BAND_MIN_MEMBERS ? 1 : 0, pose: 'play', poseMs: 0, bob: 0, play: 0, jump: 0, vy: 0, spot: role === 'keys' ? 0.28 : 0.1, waveDelayMs: 0,
  }));
  activeCount = BAND_MIN_MEMBERS; liveWorkers = 0; liveTps = 0; tempoMul = 1; tempoTier: BandTempoTier = 0; hoverIdx = -1;
  pendingBeat: BandBeatEvent | null = null;
  readonly rain: MatrixDrop[] = createBandRain(22);
  readonly eq = new Float32Array(16);
  packet: BandPacket | null = null;
  interaction: BandInteraction = { kind: 'none', a: 0, b: 1, ageMs: 0, maxMs: 0, tag: '' };
  readonly bubbles: BandBubble[] = [];
  phase = 0; energy = 0; encoreFlash = 0; soloIdx = 0; beats = 0; lastNoteLabel = ''; aiWorking = false; aiTag = '';
  readonly notes: BandNoteFx[] = [];
  readonly waves: BandWaveFx[] = [];
  private seq = 0; private grooveStep = 0; private quipSeq = 0; private banterGate = 0; private bubbleCooldownMs = 0; private zh = false; private zhTw = false;
  private aiMood = 'idle'; private aiJamMs = 0; private tagMs = 0; private interactCooldownMs = 0; private swapCooldownMs = 26_000; private smoothTps = 0; private stageWidthPx = 0;

  setLocale(locale?: string): void {
    const nextZh = isBandZhLocale(locale), nextTw = isBandZhTwLocale(locale);
    if (nextZh !== this.zh || nextTw !== this.zhTw) { this.zh = nextZh; this.zhTw = nextTw; this.bubbles.length = 0; this.bubbleCooldownMs = 0; }
  }

  setStageWidth(widthPx: number): boolean { const w = Number.isFinite(widthPx) && widthPx > 0 ? Math.round(widthPx) : 0; if (w === this.stageWidthPx) return false; this.stageWidthPx = w; return this.setLiveTelemetry(this.liveWorkers, this.liveTps, false); }
  setLiveTelemetry(activeWorkers?: number, tokensPerSec?: number, snap = false): boolean {
    const w = typeof activeWorkers === 'number' && Number.isFinite(activeWorkers) ? Math.max(0, Math.round(activeWorkers)) : 0;
    this.liveWorkers = w;
    const target = Math.max(BAND_MIN_MEMBERS, Math.min(bandMaxMembersForWidth(this.stageWidthPx), BAND_MIN_MEMBERS + Math.max(0, w - 1)));
    const prev = this.activeCount;
    let changed = false;
    if (target !== prev || snap) {
      changed = target !== prev;
      this.activeCount = target;
      const mid = (target - 1) * 0.5;
      for (let i = 0; i < BAND_MAX_MEMBERS; i++) {
        const m = this.members[i]!;
        if (i < target) {
          const nx = bandSlotX(i, target);
          if (snap) { m.x = nx; m.dx = m.targetDx = 0; m.enter = 1; }
          else if (i >= prev) { m.x = nx; m.dx = m.targetDx = 0; m.vy = 2.4; m.bob = 0.9; m.play = 0.85; m.spot = 0.52; }
          else { m.dx = m.x + m.dx - nx; m.x = nx; m.targetDx = 0; }
          m.facing = i <= mid ? 1 : -1;
        } else { m.targetDx = 0; m.waveDelayMs = 0; if (snap) { m.enter = 0; m.dx = 0; } }
      }
      if (this.soloIdx >= target) this.soloIdx = 0;
      if (this.hoverIdx >= target) this.hoverIdx = -1;
      if (this.packet && (this.packet.fromIdx >= target || this.packet.toIdx >= target)) this.packet = null;
      if (this.interaction.kind !== 'none' && (this.interaction.a >= target || this.interaction.b >= target)) this.interaction.kind = 'none';
      for (let i = this.bubbles.length - 1; i >= 0; i--) if (this.bubbles[i]!.memberIdx >= target) this.bubbles.splice(i, 1);
      if (!snap && target > prev) { this.energy = Math.max(this.energy, 0.65); this.startWave(); }
    }
    const tps = typeof tokensPerSec === 'number' && Number.isFinite(tokensPerSec) && tokensPerSec > 0 ? Math.min(9999, tokensPerSec) : 0;
    this.liveTps = tps;
    if (tps <= 0 && !this.aiWorking) { this.smoothTps = 0; this.tempoMul = 1; this.tempoTier = 0; }
    else if (this.aiWorking && this.smoothTps <= 0 && tps > 0) { const p = Math.min(400, tps); this.smoothTps = p; this.tempoMul = bandTempoMul(p); this.tempoTier = bandTempoTier(p, true); }
    return changed && !snap;
  }

  setHover(xRatio: number | null): boolean {
    if (xRatio === null || !Number.isFinite(xRatio)) {
      if (this.hoverIdx === -1) return false;
      this.hoverIdx = -1; return true;
    }
    const n = this.activeCount, xr = Math.max(0.03, Math.min(0.97, xRatio));
    let best = -1, bestD = 0.095;
    for (let i = 0; i < n; i++) { const d = Math.abs((this.members[i]!.x + this.members[i]!.dx) - xr); if (d < bestD) { bestD = d; best = i; } }
    if (best === this.hoverIdx) return false;
    this.hoverIdx = best;
    if (best >= 0) { const m = this.members[best]!; m.bob = Math.max(m.bob, 0.42); m.spot = Math.max(m.spot, 0.62); m.facing = xr >= m.x + m.dx ? 1 : -1; }
    return true;
  }

  consumeBeat(): BandBeatEvent | null { const b = this.pendingBeat; this.pendingBeat = null; return b; }

  onPulse(evt: VisualizerPulseEvent, _playhead = 0.5, intensity = 0.85, _nowMs = 0): void {
    const amp = Math.max(0.4, Math.min(1, intensity));
    const q = (this.seq = (this.seq + 1) & 0x7fff);
    const n = this.activeCount;
    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) return this.encore(amp);
    if (evt.special === 'backspace') return this.hit(2, 52, amp * 0.78, '♪', false);
    if (evt.kind === 'key' && evt.special === 'space') {
      this.hit(3, 69, Math.min(1, amp + 0.08), '✦', true);
      pushCap(this.waves, 3, { x: this.members[3]!.x, y: 18, maxR: 13, gold: true, age: 0, maxMs: 300 });
      if (this.interactCooldownMs <= 0) this.startWave();
      return;
    }
    if (evt.kind === 'token') {
      this.energy = Math.max(this.energy, 0.58);
      if (!this.aiWorking && q % 3 === 0) {
        const idx = q % n, role = this.members[idx]!.role;
        const groove = bandGrooveNote(this.grooveStep++, role, this.tempoTier);
        this.hit(idx, groove.midi, 0.74, bandRoleGlyph(role, q, false), false);
      }
      return;
    }
    if (evt.kind === 'petPaw' || evt.kind === 'petStep') return this.hit(q % n, 69, 0.76, '♪', false);

    const chord = Boolean(evt.notes && evt.notes.length > 1);
    const midi = evt.notes?.[evt.notes.length - 1]?.midi ?? evt.midi ?? (62 + (q % 16));
    this.beats++;
    if (this.beats % 24 === 0) return this.encore(0.92, midi);
    const idx = n > 4 && q % 3 === 0 ? (4 + (q % (n - 4))) : (chord || midi >= 74 ? 1 : midi <= 58 ? 2 : q % 4 === 3 ? 3 : 0);
    this.hit(idx, midi, amp, bandRoleGlyph(this.members[idx]!.role, q, chord), chord);
    if (this.beats % 8 === 0 && this.interactCooldownMs <= 0) this.triggerPlayfulInteraction(idx, q, this.swapCooldownMs <= 0);
    else if (this.beats % 28 === 0 && this.bubbles.length === 0) this.saySolo(idx, false);
  }

  setAiWorking(active: boolean, mood?: string): void {
    const prev = this.aiWorking;
    this.aiWorking = Boolean(active);
    this.aiMood = mood || (this.aiWorking ? 'working' : 'idle');
    this.aiTag = this.aiWorking ? inferLanternTag(this.aiMood) : '';
    if (this.aiWorking && !prev) { this.energy = Math.max(this.energy, 0.62); this.aiJamMs = 180; this.startPass(0, 1); }
    else if (!this.aiWorking) { this.pendingBeat = null; this.tempoTier = bandTempoTier(this.smoothTps, this.smoothTps >= 8); }
  }

  triggerHookEvent(mood: string, caption?: string, _nowMs = 0): void {
    const tag = (this.aiTag = inferLanternTag(mood, caption));
    this.tagMs = 620;
    if (tag === 'OK') return this.encore(0.9, 76);
    const idx = tag === 'READ' ? 1 : tag === 'EDIT' ? 0 : tag === 'RUN' ? 3 : 2;
    this.hit(idx, BAND_CAST[idx]![1][0], 0.84, bandRoleGlyph(this.members[idx]!.role, this.seq, false), false);
    if (this.interactCooldownMs > 0) return;
    if (idx === 0) this.startPass(0, 1);
    else if (idx === 1) this.startDuet();
    else if (idx === 3) this.startWave();
    else this.startPass(2, 0);
  }

  triggerPointer(xRatio: number, _nowMs = 0, glide = false): BandPointerResult {
    const xr = Math.max(0.03, Math.min(0.97, Number.isFinite(xRatio) ? xRatio : 0.5));
    const n = this.activeCount;
    let idx = 0;
    for (let i = 1; i < n; i++) {
      if (Math.abs((this.members[i]!.x + this.members[i]!.dx) - xr) < Math.abs((this.members[idx]!.x + this.members[idx]!.dx) - xr)) idx = i;
    }
    const m = this.members[idx]!, role = m.role, [baseMidi, bonusMidi] = BAND_CAST[idx]![1];
    this.beats++;
    if (glide) {
      const midi = bandGrooveNote(idx * 2 + (this.seq++ % 3), role, 2).midi;
      m.pose = 'solo'; m.poseMs = 280; m.vy = Math.max(m.vy, 2.2);
      this.hit(idx, midi, 0.82, bandRoleGlyph(role, this.seq, false), role === 'drums' || role === 'sax');
      return { action: 'glide', role, midi, xRatio: xr, memberIdx: idx };
    }
    m.pose = 'solo'; m.poseMs = 420; m.vy = Math.max(m.vy, 2.5);
    this.hit(idx, baseMidi, 0.94, bandRoleGlyph(role, this.seq++, true), role === 'drums' || role === 'sax' || role === 'vocal');
    if (role === 'drums' || role === 'perc') {
      pushCap(this.waves, 3, { x: m.x + m.dx, y: 18, maxR: 15, gold: true, age: 0, maxMs: 320 });
      this.startWave();
    } else if (role === 'keys') {
      this.startPass(idx, (idx + 1) % n);
    } else if (role === 'guitar' || role === 'bass' || role === 'keytar' || role === 'violin') {
      if (this.beats > 14 && this.beats % 4 === 0) this.startSwap(idx, (idx + 1 + (this.seq % Math.max(1, n - 1))) % n);
      else this.startDuet(idx, (idx + 1) % n);
    } else {
      pushCap(this.waves, 3, { x: m.x + m.dx, y: 18, maxR: 13, gold: true, age: 0, maxMs: 300 });
      this.startHighFive(idx);
    }
    return { action: 'solo', role, midi: baseMidi, bonusMidi, xRatio: xr, memberIdx: idx };
  }

  triggerSwap(aIdx = 0, bIdx = 1): void { this.startSwap(aIdx, bIdx, true); }

  step(dtMs: number): number {
    const dt = Number.isFinite(dtMs) ? Math.max(8, Math.min(64, dtMs)) : 28, ds = dt / 28, dtSec = dt / 1000, n = this.activeCount;
    if (this.interactCooldownMs > 0) this.interactCooldownMs = Math.max(0, this.interactCooldownMs - dt);
    if (this.swapCooldownMs > 0) this.swapCooldownMs = Math.max(0, this.swapCooldownMs - dt);
    if (this.bubbleCooldownMs > 0) this.bubbleCooldownMs = Math.max(0, this.bubbleCooldownMs - dt);
    const tpsTarget = this.aiWorking ? Math.min(400, this.liveTps) : 0;
    this.smoothTps += (tpsTarget - this.smoothTps) * Math.min(1, dtSec * 3.0);
    if (this.smoothTps < 0.5) this.smoothTps = 0;
    this.tempoMul = this.smoothTps > 0 ? bandTempoMul(this.smoothTps) : 1;
    this.tempoTier = bandTempoTier(this.smoothTps || (this.aiWorking ? 18 : 0), this.aiWorking);

    if (this.aiWorking) {
      this.energy = Math.max(this.energy * Math.pow(0.93, ds), this.tempoTier >= 3 ? 0.86 : this.tempoTier === 2 ? 0.72 : 0.56);
      const jamPeriodMs = Math.max(180, Math.min(430, 360 / this.tempoMul));
      if ((this.aiJamMs += dt) >= jamPeriodMs) {
        this.aiJamMs = 0;
        const q = (this.seq = (this.seq + 1) & 0x7fff), step = (this.grooveStep = (this.grooveStep + 1) & 0x7fff);
        const idx = step % 4 === 0 ? 3 : step % 4 === 2 ? 2 : q % n;
        const m = this.members[idx]!, groove = bandGrooveNote(step, m.role, this.tempoTier);
        this.hit(idx, groove.midi, 0.70 + this.tempoTier * 0.08, bandRoleGlyph(m.role, q, Boolean(groove.bonusMidi)), Boolean(groove.bonusMidi));
        this.pendingBeat = { role: m.role, midi: groove.midi, bonusMidi: groove.bonusMidi, xRatio: m.x + m.dx, intensity: groove.intensity, durationMs: groove.durationMs, tier: this.tempoTier };
        if (this.tempoTier >= 3 && step % 8 === 0) pushCap(this.waves, 4, { x: m.x + m.dx, y: 18, maxR: 13, gold: true, age: 0, maxMs: 280 });
        if (step % 14 === 0 && this.interactCooldownMs <= 0) this.triggerPlayfulInteraction(idx, q, this.swapCooldownMs <= 0);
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
      const tgtSpot = this.encoreFlash > 0.2 ? 0.56 : i === this.hoverIdx ? 0.68 : i === this.soloIdx ? 0.22 + this.energy * 0.44 : 0.08 + this.energy * 0.08;
      m.spot += (tgtSpot - m.spot) * Math.min(1, 0.26 * ds);
      maxA = Math.max(maxA, m.bob * 0.48, m.play * 0.5, m.jump > 0 ? 0.45 : 0, Math.abs(m.dx) > 0.002 ? Math.min(0.4, Math.abs(m.dx) * 8) : 0, Math.abs(tgtSpot - m.spot) > 0.01 ? 0.14 : 0);
    }
    for (let i = 0; i < this.eq.length; i++) if ((this.eq[i]! *= Math.pow(0.72, ds)) < 0.014) this.eq[i] = 0; else maxA = Math.max(maxA, this.eq[i]! * 0.4);
    for (let i = this.notes.length - 1; i >= 0; i--) { const nt = this.notes[i]!; if ((nt.age += dt / nt.maxMs) >= 1) this.notes.splice(i, 1); else { nt.x += nt.vx * ds; nt.y += nt.vy * ds; maxA = Math.max(maxA, (1 - nt.age) * 0.4); } }
    for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]!; if ((w.age += dt / w.maxMs) >= 1) this.waves.splice(i, 1); else maxA = Math.max(maxA, (1 - w.age) * 0.4); }
    return maxA;
  }

  reset(): void {
    this.energy = this.encoreFlash = this.tagMs = this.interactCooldownMs = this.bubbleCooldownMs = 0; this.swapCooldownMs = 26_000;
    this.lastNoteLabel = ''; this.hoverIdx = -1; this.pendingBeat = null;
    this.packet = null; this.interaction = { kind: 'none', a: 0, b: 1, ageMs: 0, maxMs: 0, tag: '' };
    this.bubbles.length = 0;
    if (!this.aiWorking) { this.aiTag = ''; this.smoothTps = 0; this.tempoMul = 1; this.tempoTier = 0; }
    this.eq.fill(0); this.notes.length = this.waves.length = 0;
    const mid = (this.activeCount - 1) * 0.5;
    for (let i = 0; i < BAND_MAX_MEMBERS; i++) {
      const m = this.members[i]!;
      m.x = bandSlotX(Math.min(i, this.activeCount - 1), this.activeCount);
      m.dx = m.targetDx = m.bob = m.play = m.jump = m.vy = m.poseMs = m.waveDelayMs = 0;
      m.enter = i < this.activeCount ? 1 : 0;
      m.pose = 'play'; m.facing = i <= mid ? 1 : -1; m.spot = i === this.soloIdx ? 0.24 : 0.1;
    }
  }

  private sayBanter(aIdx: number, bIdx: number, gold = false, force = false): void {
    if (!force && (this.bubbleCooldownMs > 0 || (++this.banterGate % 4 !== 0))) return;
    const [call, reply] = pickBandBanter(this.quipSeq++, this.zh, this.zhTw);
    this.bubbles.length = 0;
    this.bubbles.push({ memberIdx: aIdx, text: call, delayMs: 0, ageMs: 0, maxMs: 1850, gold }, { memberIdx: bIdx, text: reply, delayMs: 260, ageMs: 0, maxMs: 1850, gold: false });
    this.bubbleCooldownMs = 22000;
  }

  private saySolo(idx: number, gold: boolean, force = false): void {
    if (!force && (this.bubbleCooldownMs > 0 || (++this.banterGate % 4 !== 0))) return;
    this.bubbles.length = 0;
    this.bubbles.push({ memberIdx: idx, text: pickBandQuip(this.quipSeq++, this.zh, this.zhTw), delayMs: 0, ageMs: 0, maxMs: 1700, gold });
    this.bubbleCooldownMs = 22000;
  }

  private triggerPlayfulInteraction(fromIdx: number, q: number, allowSwap: boolean): void {
    const n = this.activeCount, pick = q % 5, other = (fromIdx + 1 + (q % Math.max(1, n - 1))) % n;
    if (pick === 0) this.runChoreo('pass', fromIdx, other);
    else if (pick === 1) this.runChoreo('duet', 1, 2);
    else if (pick === 2 && allowSwap) this.runChoreo('swap', fromIdx, other);
    else if (pick === 3) this.runChoreo('wave', 0, 1);
    else this.runChoreo('highfive', q % Math.max(1, n - 1), (q % Math.max(1, n - 1)) + 1);
  }

  private runChoreo(kind: 'pass' | 'duet' | 'swap' | 'wave' | 'highfive', aIdx: number, bIdx: number, forceBanter = false): void {
    const res = applyBandChoreo(kind, this.members, this.activeCount, aIdx, bIdx, this.seq, this.waves, pushCap);
    this.interaction = res.interaction;
    if (res.packet) this.packet = res.packet;
    this.interactCooldownMs = res.cooldownMs; if (kind === 'swap') this.swapCooldownMs = 26_000;
    if (res.banter.length === 1) this.saySolo(res.banter[0], false, forceBanter);
    else this.sayBanter(res.banter[0], res.banter[1], res.banter[2], forceBanter);
  }
  private startPass(aIdx: number, bIdx: number): void { this.runChoreo('pass', aIdx, bIdx); }
  private startDuet(aIdx = 1, bIdx = 2): void { this.runChoreo('duet', aIdx, bIdx); }
  private startSwap(aIdx: number, bIdx: number, forceBanter = false): void { this.runChoreo('swap', aIdx, bIdx, forceBanter); }
  private startWave(): void { this.runChoreo('wave', 0, 1); }
  private startHighFive(seedIdx: number): void { this.runChoreo('highfive', seedIdx, seedIdx + 1); }

  private hit(idx: number, midi: number, amp: number, glyph: BandGlyph, gold: boolean): void {
    const n = this.activeCount;
    idx = ((idx % n) + n) % n;
    const m = this.members[idx]!;
    this.soloIdx = idx; this.energy = Math.min(1, Math.max(this.energy, 0.62 + amp * 0.28));
    this.lastNoteLabel = formatMidiNoteLabel(midi); m.bob = 0.98; m.play = 1; m.spot = 0.82;
    if (!m.jump && amp > 0.68) m.vy = (this.tempoTier >= 3 ? 2.05 : 1.75) + amp * 0.58;
    const allyIdx = (idx + 2) % n;
    for (let i = 0; i < n; i++) {
      if (i === idx) continue;
      const o = this.members[i]!;
      if (this.interaction.kind === 'none') o.facing = m.x >= o.x ? 1 : -1;
      const grooving = this.tempoTier >= 2 && (i === allyIdx || (this.tempoTier >= 3 && i === (idx + 1) % n && this.seq % 2 === 0));
      o.bob = Math.max(o.bob, grooving ? 0.86 : 0.62); o.play = Math.max(o.play, grooving ? 0.88 : i === 0 || i === 3 ? 0.68 : 0.50);
      if (grooving && !o.jump) o.vy = this.tempoTier >= 3 ? 1.55 : 1.28;
    }
    const c = m.x * (this.eq.length - 1);
    for (let i = 0; i < this.eq.length; i++) { const e = Math.exp(-((i - c) * (i - c)) / 3.6); if (e > 0.08) this.eq[i] = Math.min(1, Math.max(this.eq[i]!, amp * 0.88 * e)); }
    if (this.tempoTier >= 2 || this.seq % 2 === 0) pushCap(this.notes, 11, { x: m.x + m.dx, y: 29, vx: ((this.seq % 3) - 1) * 0.0038, vy: 0.78, glyph, gold, age: 0, maxMs: 420 });
    if (this.tempoTier >= 3 && this.seq % 3 === 0) { const a = this.members[allyIdx]!; pushCap(this.notes, 11, { x: a.x + a.dx, y: 27, vx: ((this.seq % 5) - 2) * 0.0024, vy: 0.72, glyph: bandRoleGlyph(a.role, this.seq + 1, false), gold: false, age: 0, maxMs: 380 }); }
  }

  private encore(amp: number, midi = 76): void {
    const n = this.activeCount;
    this.encoreFlash = 0.72; this.energy = Math.max(this.energy, 0.92); this.lastNoteLabel = formatMidiNoteLabel(midi); this.startHighFive(this.seq % Math.max(1, n - 1));
    for (let i = 0; i < n; i++) { const m = this.members[i]!; m.bob = m.play = 0.92; if (!m.jump) m.vy = 2.4 + (i % 2) * 0.4; }
    for (let i = 0; i < this.eq.length; i++) this.eq[i] = Math.max(this.eq[i]!, (0.45 + 0.35 * Math.sin(i * 0.8 + this.phase)) * amp);
    pushCap(this.notes, 6, { x: 0.46, y: 24, vx: 0, vy: 0.62, glyph: '✦', gold: true, age: 0, maxMs: 360 });
  }
}
