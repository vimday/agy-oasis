/**
 * Melody Hop (`melodyhop`) Physics — Cozy, Expressive Musical Typing Game Physics.
 * Pitch-mapped stepping-stone pearls with plucked harp strings, 8-note Phrase Blooms that
 * grow a persistent luminous meadow garden, glowing melody constellations, interactive click
 * & drag harp-glissando chimes, playful Space twirls / Enter finales, and strict <=700ms 0-fps settle.
 */
import type { VisualizerPulseEvent } from './types.js';
import {
  PENTATONIC_CLICK_MIDI, PHRASE_LENGTH, formatMidiNoteLabel, inferLanternTag, midiToPitchHeight,
  type MelodyBlossom, type MelodyFloatGlyph, type MelodyHopAction, type MelodyHopState,
  type MelodyNoteStone, type MelodyPointerResult, type MelodyRipple, type MelodySparkle,
  type MelodyStarNode, type MelodyStoneKind, type MelodyTone, type MelodyTrailDot,
} from './melodyhop-palette.js';

export * from './melodyhop-palette.js';

const MAX_STONES = 9, MAX_RIPPLES = 12, MAX_GLYPHS = 12, MAX_TRAIL = 10;
const MAX_SPARKLES = 16, MAX_CONSTELLATION = 6, MAX_BLOSSOMS = 7;
const HOME_X = 0.21;

export class MelodyHopPhysics implements MelodyHopState {
  speed = 0; energy = 0; notesPlayed = 0; streak = 0;
  phrasesCompleted = 0; phraseProgress = 0; harmonyTier: 0 | 1 | 2 | 3 = 0;
  phraseFlash = 0; smile = 0; twirl = 0; backStep = 0;
  hopperX = HOME_X; hopY = 0; hopVy = 0; squash = 0; tilt = 0;
  wavePhase = 0; hillsPhase = 0; glissando = 0;
  lastMidi = 69; lastNoteLabel = ''; aiWorking = false; aiMood = 'idle'; aiTag = '';
  lastAction: MelodyHopAction | 'note' | 'send' | 'lantern' | null = null;

  readonly stones: MelodyNoteStone[] = [];
  readonly ripples: MelodyRipple[] = [];
  readonly glyphs: MelodyFloatGlyph[] = [];
  readonly trail: MelodyTrailDot[] = [];
  readonly sparkles: MelodySparkle[] = [];
  readonly constellation: MelodyStarNode[] = [];
  readonly blossoms: MelodyBlossom[] = [];

  private seq = 0; private aiSpawnMs = 0; private trailTick = 0;
  private pointerTargetX: number | null = null; private pointerHoldMs = 0;

  onPulse(evt: VisualizerPulseEvent, _playheadRatio = 0.5, intensity = 0.88, _nowMs = 0): void {
    const amp = Math.max(0.32, Math.min(1.0, intensity));
    this.seq = (this.seq + 1) & 0x7fff;

    if (evt.kind === 'send' || (evt.kind === 'key' && evt.special === 'enter')) { this.triggerSendGlissando(amp); return; }
    if (evt.special === 'backspace') {
      const bass = typeof evt.midi === 'number' ? evt.midi : 52;
      this.lastMidi = bass; this.lastNoteLabel = formatMidiNoteLabel(bass);
      this.speed = Math.max(this.speed, 0.22); this.energy = Math.max(this.energy, 0.42);
      this.backStep = 1.0; this.squash = -0.14;
      this.emitRipple(this.hopperX, 3.2, 8.5, 'soft'); this.lastAction = 'note'; return;
    }
    if (evt.kind === 'key' && evt.special === 'space') {
      this.twirl = 1.0; this.smile = Math.max(this.smile, 0.85);
      this.launchHop(15.5, 0.46, amp);
      this.emitRipple(this.hopperX, Math.max(3.5, this.hopY + 2), 13.0, 'warm');
      this.emitGlyph(this.hopperX + 0.015, Math.max(5.5, this.hopY + 4), '♫', 'warm');
      this.emitSparkles(this.hopperX, Math.max(5, this.hopY + 2), 4, 'warm');
      this.lastAction = 'hop'; return;
    }
    if (evt.kind === 'token') {
      this.speed = Math.min(0.46, Math.max(this.speed, 0.30 + amp * 0.08));
      this.energy = Math.max(this.energy, 0.56);
      if ((this.seq % 7) === 0) this.spawnStone(0.88, PENTATONIC_CLICK_MIDI[this.seq % PENTATONIC_CLICK_MIDI.length], 'lantern', inferLanternTag(this.aiMood));
      this.lastAction = 'note'; return;
    }
    if (evt.kind === 'petPaw' || evt.kind === 'petStep') {
      this.launchHop(evt.kind === 'petStep' ? 11.2 : 7.5, 0.36, amp);
      this.emitRipple(this.hopperX, 4.0, 9.5, 'accent'); this.lastAction = 'hop'; return;
    }

    const notes = evt.notes && evt.notes.length > 0 ? evt.notes : null;
    const isChord = Boolean(notes && notes.length > 1);
    const primaryMidi = notes ? notes[notes.length - 1]!.midi : typeof evt.midi === 'number' ? evt.midi : PENTATONIC_CLICK_MIDI[this.seq % PENTATONIC_CLICK_MIDI.length];
    const targetH = midiToPitchHeight(primaryMidi);
    this.lastMidi = primaryMidi; this.lastNoteLabel = formatMidiNoteLabel(primaryMidi);
    const phraseDone = this.recordMusicalNote(primaryMidi, targetH);

    this.launchHop(targetH, Math.min(0.62, Math.max(this.speed + 0.12, 0.36 + amp * 0.16)), amp);
    const stoneX = Math.min(0.90, this.hopperX + 0.11 + (this.seq % 3) * 0.025);
    this.spawnStone(phraseDone ? Math.min(0.88, this.hopperX + 0.09) : stoneX, primaryMidi, phraseDone ? 'phrase' : isChord ? 'chord' : 'note', '');

    if (isChord && notes) {
      this.smile = Math.max(this.smile, 0.92);
      this.spawnStone(Math.min(0.94, stoneX + 0.06), notes[0]!.midi, 'chord', '');
      this.emitRipple(this.hopperX, Math.max(3.5, targetH * 0.62), 13.5, 'warm');
      this.emitSparkles(this.hopperX + 0.01, targetH * 0.72, 4, 'blossom');
    } else {
      this.emitRipple(this.hopperX, Math.max(3.5, targetH * 0.56), 10.0, this.seq % 3 === 0 ? 'harmony' : 'accent');
    }
    this.emitGlyph(this.hopperX + 0.014, Math.max(6, Math.min(24, targetH * 0.78 + 2.5)), isChord ? '♫' : '♪', isChord ? 'warm' : this.seq % 2 === 0 ? 'accent' : 'harmony');
    this.lastAction = 'note';
  }

  setAiWorking(active: boolean, mood?: string): void {
    const prev = this.aiWorking;
    this.aiWorking = Boolean(active);
    this.aiMood = mood || (this.aiWorking ? 'working' : 'idle');
    this.aiTag = this.aiWorking ? inferLanternTag(this.aiMood) : '';
    if (this.aiWorking && !prev) { this.speed = Math.max(this.speed, 0.32); this.energy = Math.max(this.energy, 0.58); this.aiSpawnMs = 760; }
  }

  triggerHookEvent(mood: string, caption?: string, _nowMs = 0): void {
    const tag = inferLanternTag(mood, caption);
    const midi = mood === 'happy' ? 76 : mood === 'error' ? 62 : PENTATONIC_CLICK_MIDI[(this.seq + 2) % PENTATONIC_CLICK_MIDI.length];
    this.aiTag = tag; this.speed = Math.max(this.speed, 0.42); this.energy = Math.max(this.energy, 0.78);
    this.spawnStone(0.84, midi, 'lantern', tag);
    this.emitRipple(this.hopperX + 0.03, 8.0, 11.5, mood === 'error' ? 'warm' : 'harmony');
    if (mood === 'happy') {
      this.smile = 1.0; this.twirl = 0.85; this.launchHop(18.0, 0.50, 0.92);
      this.emitGlyph(this.hopperX + 0.02, 14, '✦', 'warm');
      this.emitSparkles(this.hopperX + 0.02, 12, 5, 'warm');
      this.sproutBlossom('warm');
    }
    this.lastAction = 'lantern';
  }

  triggerPointer(xRatio: number, _nowMs = 0, isGlide = false): MelodyPointerResult {
    const xr = Math.max(0.03, Math.min(0.97, Number.isFinite(xRatio) ? xRatio : 0.5));
    const idx = Math.min(PENTATONIC_CLICK_MIDI.length - 1, Math.floor(xr * PENTATONIC_CLICK_MIDI.length));
    let midi: number = PENTATONIC_CLICK_MIDI[idx];
    let bonusMidi: number | undefined;
    let caughtStone = false;

    const hitStone = !isGlide ? this.stones.find((st) => !st.collected && Math.abs(st.x - xr) < 0.068) : undefined;
    if (hitStone) {
      caughtStone = true; hitStone.collected = true; hitStone.bloom = 1.0; hitStone.pluck = 1.0;
      midi = hitStone.midi; bonusMidi = Math.min(93, midi + 7);
      this.smile = 1.0; this.twirl = Math.max(this.twirl, 0.7);
      this.emitRipple(hitStone.x, hitStone.pitchY, 14.5, 'warm');
      this.emitSparkles(hitStone.x, hitStone.pitchY, 5, 'blossom');
      this.emitGlyph(hitStone.x, Math.min(25, hitStone.pitchY + 3), '✦', 'warm');
      this.sproutBlossom('blossom');
    }

    const targetH = midiToPitchHeight(midi);
    this.lastMidi = midi; this.lastNoteLabel = formatMidiNoteLabel(midi);
    this.recordMusicalNote(midi, targetH);
    this.pointerTargetX = Math.max(0.12, Math.min(0.76, xr));
    this.pointerHoldMs = isGlide ? 260 : 340;
    this.launchHop(isGlide ? targetH * 0.78 : targetH, isGlide ? 0.36 : 0.46, isGlide ? 0.65 : 0.9);

    if (!caughtStone) {
      if (!isGlide || this.stones.length < 4) {
        this.spawnStone(Math.max(0.08, Math.min(0.93, xr)), midi, isGlide ? 'note' : xr >= 0.62 ? 'chord' : 'note', '');
        const last = this.stones[this.stones.length - 1];
        if (last) last.pluck = 0.95;
      }
      this.emitRipple(xr, targetH, isGlide ? 9.0 : 12.5, isGlide ? 'harmony' : 'warm');
      this.emitGlyph(xr, Math.min(25, targetH + 2.5), idx >= 5 ? '♫' : '♪', isGlide ? 'accent' : 'warm');
      if (!isGlide) this.emitSparkles(xr, targetH, 3, 'warm');
    }

    const action: MelodyHopAction = caughtStone ? 'catch' : isGlide ? 'glide' : xr >= 0.62 ? 'chime' : 'hop';
    this.lastAction = action;
    return { action, midi, ...(bonusMidi !== undefined ? { bonusMidi } : {}), xRatio: xr, caughtStone };
  }

  step(dtMs: number): number {
    const dt = Math.max(8, Math.min(64, dtMs)), dtScale = dt / 28.0;
    if (this.aiWorking) {
      this.speed += (0.32 - this.speed) * Math.min(1, 0.12 * dtScale);
      this.energy = Math.max(this.energy * Math.pow(0.94, dtScale), 0.52);
      this.aiSpawnMs += dt;
      if (this.aiSpawnMs >= 1200) {
        this.aiSpawnMs = 0;
        this.spawnStone(0.95, PENTATONIC_CLICK_MIDI[(this.seq++) % PENTATONIC_CLICK_MIDI.length], 'lantern', inferLanternTag(this.aiMood));
      }
    } else {
      this.speed *= Math.pow(0.74, dtScale); this.energy *= Math.pow(0.76, dtScale);
      if (this.speed < 0.008) this.speed = 0; if (this.energy < 0.01) this.energy = 0;
    }

    this.glissando *= Math.pow(0.73, dtScale); if (this.glissando < 0.012) this.glissando = 0;
    this.phraseFlash *= Math.pow(0.75, dtScale); if (this.phraseFlash < 0.012) this.phraseFlash = 0;
    this.smile *= Math.pow(0.75, dtScale); if (this.smile < 0.015) this.smile = 0;
    this.twirl *= Math.pow(0.72, dtScale); if (this.twirl < 0.015) this.twirl = 0;
    this.backStep *= Math.pow(0.68, dtScale); if (this.backStep < 0.015) this.backStep = 0;
    this.squash *= Math.pow(0.72, dtScale); if (Math.abs(this.squash) < 0.01) this.squash = 0;

    const dx = this.speed * 0.0165 * dtScale;
    if (dx > 0) {
      this.wavePhase = (this.wavePhase + dx * 5.0) % (Math.PI * 200);
      this.hillsPhase = (this.hillsPhase + dx * 0.48) % 1000;
    }
    if (this.hopY > 0 || this.hopVy !== 0) {
      this.hopY += this.hopVy * dtScale; this.hopVy -= 0.44 * dtScale;
      if (this.hopY <= 0) { if (this.hopVy < -1.1) this.squash = -0.28; this.hopY = 0; this.hopVy = 0; }
      else if (this.hopY > 25.5) { this.hopY = 25.5; this.hopVy = Math.min(this.hopVy, 0); }
    }
    if (this.pointerHoldMs > 0) {
      this.pointerHoldMs = Math.max(0, this.pointerHoldMs - dt);
      if (this.pointerHoldMs === 0) this.pointerTargetX = null;
    }
    const targetX = this.pointerTargetX ?? (HOME_X + Math.min(0.06, this.speed * 0.05 + this.glissando * 0.04) - this.backStep * 0.035);
    this.hopperX += (targetX - this.hopperX) * Math.min(1, 0.22 * dtScale);
    const targetTilt = this.hopY > 0.2 ? Math.max(-0.28, Math.min(0.26, -this.hopVy * 0.08)) : -this.backStep * 0.16;
    this.tilt += (targetTilt - this.tilt) * Math.min(1, 0.32 * dtScale);

    for (let i = this.trail.length - 1; i >= 0; i--) {
      const d = this.trail[i]; d.x -= Math.max(0.0045, dx * 0.85); d.alpha *= Math.pow(0.73, dtScale);
      if (d.alpha < 0.03) this.trail.splice(i, 1);
    }
    this.trailTick += dt;
    if ((this.speed > 0.08 || this.hopY > 0.35) && this.trailTick >= 28) {
      this.trailTick = 0;
      if (this.trail.length >= MAX_TRAIL) this.trail.shift();
      this.trail.push({ x: this.hopperX - 0.008, y: this.hopY, alpha: 0.48 + this.energy * 0.32, r: 1.7 + this.glissando * 0.65 });
    }

    let maxFx = 0;
    for (let i = this.constellation.length - 1; i >= 0; i--) {
      const c = this.constellation[i];
      c.x -= Math.max(dx * 0.9, this.speed > 0.01 ? 0.003 * dtScale : 0); c.alpha *= Math.pow(0.76, dtScale);
      if (c.alpha < 0.025 || c.x < 0.02) this.constellation.splice(i, 1); else maxFx = Math.max(maxFx, c.alpha * 0.4);
    }
    for (const b of this.blossoms) {
      if (b.grow < 1) { b.grow = Math.min(1, b.grow + 0.095 * dtScale); maxFx = Math.max(maxFx, (1 - b.grow) * 0.45); }
      b.sway = this.energy * Math.sin(this.wavePhase * 0.9 + b.x * 16) * 0.16;
    }
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const st = this.stones[i];
      st.x -= Math.max(dx * 1.05, this.speed > 0.01 ? 0.004 * dtScale : 0);
      if (st.pluck > 0) { st.pluck *= Math.pow(0.72, dtScale); if (st.pluck < 0.02) st.pluck = 0; else maxFx = Math.max(maxFx, st.pluck * 0.38); }
      if (!st.collected && this.speed > 0.12 && st.x > this.hopperX + 0.01 && st.x < this.hopperX + 0.11 && this.hopY < 1.2) {
        this.hopVy = Math.max(this.hopVy, Math.min(4.2, Math.sqrt(Math.max(2.6, 2 * 0.44 * st.pitchY)))); this.squash = 0.2;
      }
      if (!st.collected && st.x <= this.hopperX + 0.02) {
        st.collected = true; st.bloom = 1.0; st.pluck = 1.0;
        this.energy = Math.min(1.0, this.energy + 0.22); this.smile = Math.max(this.smile, 0.75);
        this.emitRipple(this.hopperX + 0.008, st.pitchY, st.kind === 'phrase' ? 15.0 : st.kind === 'lantern' ? 12.5 : 10.0, st.kind === 'chord' || st.kind === 'phrase' ? 'warm' : 'accent');
        this.emitSparkles(this.hopperX + 0.008, st.pitchY, st.kind === 'phrase' ? 6 : 3, st.kind === 'chord' || st.kind === 'phrase' ? 'warm' : 'blossom');
        if (st.kind === 'lantern' || st.kind === 'phrase') this.emitGlyph(this.hopperX + 0.01, Math.min(24, st.pitchY + 2.5), '✦', 'warm');
      }
      if (st.collected) { st.bloom *= Math.pow(0.72, dtScale); maxFx = Math.max(maxFx, st.bloom * 0.4); }
      if (st.x < -0.05 || (st.collected && st.bloom < 0.04)) this.stones.splice(i, 1);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i]; rp.age += dt / rp.maxAgeMs;
      if (rp.age >= 1.0) this.ripples.splice(i, 1); else maxFx = Math.max(maxFx, (1 - rp.age) * 0.42);
    }
    for (let i = this.glyphs.length - 1; i >= 0; i--) {
      const g = this.glyphs[i]; g.age += dt / g.maxAgeMs;
      if (g.age >= 1.0) this.glyphs.splice(i, 1); else { g.x += g.vx * dtScale; g.y += g.vy * dtScale; maxFx = Math.max(maxFx, (1 - g.age) * 0.4); }
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i]; sp.age += dt / sp.maxAgeMs;
      if (sp.age >= 1.0) this.sparkles.splice(i, 1); else { sp.x += sp.vx * dtScale; sp.y += sp.vy * dtScale; sp.vy -= 0.04 * dtScale; maxFx = Math.max(maxFx, (1 - sp.age) * 0.4); }
    }

    const maxA = Math.max(
      this.speed, this.energy, this.glissando, this.phraseFlash, this.smile, this.twirl, this.backStep,
      this.hopY > 0 ? 0.45 : 0, maxFx, this.trail.length ? this.trail[this.trail.length - 1]!.alpha : 0, this.aiWorking ? 0.5 : 0,
    );
    if (maxA === 0) { this.tilt = 0; this.squash = 0; this.hopperX = HOME_X; this.pointerTargetX = null; }
    return maxA;
  }

  reset(): void {
    this.speed = 0; this.energy = 0; this.hopY = 0; this.hopVy = 0; this.squash = 0; this.tilt = 0;
    this.glissando = 0; this.phraseFlash = 0; this.smile = 0; this.twirl = 0; this.backStep = 0;
    this.hopperX = HOME_X; this.streak = 0; this.aiTag = ''; this.pointerTargetX = null; this.pointerHoldMs = 0;
    this.stones.length = 0; this.ripples.length = 0; this.glyphs.length = 0; this.trail.length = 0;
    this.sparkles.length = 0; this.constellation.length = 0;
  }

  private recordMusicalNote(midi: number, pitchY: number): boolean {
    this.notesPlayed = Math.min(9999, this.notesPlayed + 1);
    this.streak = Math.min(99, this.streak + 1);
    if (this.constellation.length >= MAX_CONSTELLATION) this.constellation.shift();
    this.constellation.push({ x: Math.min(0.86, this.hopperX + 0.05), y: pitchY, alpha: 0.92, midi });
    const nextProgress = this.notesPlayed % PHRASE_LENGTH;
    this.phraseProgress = nextProgress;
    if (nextProgress !== 0) return false;
    this.phrasesCompleted = Math.min(999, this.phrasesCompleted + 1);
    this.harmonyTier = this.phrasesCompleted >= 6 ? 3 : this.phrasesCompleted >= 3 ? 2 : 1;
    this.phraseFlash = 1.0; this.smile = 1.0;
    this.emitRipple(this.hopperX, Math.max(8, pitchY), 16.5, 'warm');
    this.emitSparkles(this.hopperX + 0.02, Math.max(10, pitchY), 6, 'warm');
    this.emitGlyph(this.hopperX + 0.03, Math.min(25, pitchY + 4), '✦', 'warm');
    this.sproutBlossom(this.phrasesCompleted % 3 === 0 ? 'warm' : this.phrasesCompleted % 2 === 0 ? 'blossom' : 'accent');
    return true;
  }

  private sproutBlossom(tone: MelodyBlossom['tone']): void {
    const slot = (this.blossoms.length + this.phrasesCompleted) % MAX_BLOSSOMS;
    const x = 0.08 + ((slot * 0.6180339) % 1) * 0.72;
    if (this.blossoms.length >= MAX_BLOSSOMS) this.blossoms.shift();
    this.blossoms.push({ x, height: 5.5 + (slot % 3) * 2.2, petals: slot % 2 === 0 ? 5 : 4, grow: 0.05, tone, sway: 0 });
  }

  private launchHop(targetH: number, nextSpeed: number, amp: number): void {
    const desiredVy = Math.sqrt(Math.max(2.4, 2 * 0.44 * Math.min(23.0, targetH)));
    this.hopVy = this.hopY < 4.5 ? desiredVy : Math.max(this.hopVy, desiredVy * 0.66);
    this.squash = 0.24; this.speed = Math.min(0.64, Math.max(this.speed, nextSpeed));
    this.energy = Math.min(1.0, Math.max(this.energy, 0.68 + amp * 0.26));
  }

  private triggerSendGlissando(amp: number): void {
    this.glissando = 1.0; this.twirl = 1.0; this.smile = 1.0;
    this.launchHop(21.5, 0.58, amp); this.recordMusicalNote(76, midiToPitchHeight(76));
    const chord = [64, 69, 76];
    for (let i = 0; i < chord.length; i++) {
      this.spawnStone(Math.min(0.92, this.hopperX + 0.1 + i * 0.085), chord[i], 'chord', '');
      this.emitGlyph(this.hopperX + 0.02 + i * 0.035, 8 + i * 4.5, i === 1 ? '♫' : '✦', 'warm');
    }
    this.emitRipple(this.hopperX, 10.5, 16.5, 'warm');
    this.emitSparkles(this.hopperX + 0.04, 12.0, 6, 'warm');
    this.lastAction = 'send';
  }

  private spawnStone(x: number, midi: number, kind: MelodyStoneKind, tag: string): void {
    if (this.stones.length >= MAX_STONES) this.stones.shift();
    this.stones.push({
      x, pitchY: midiToPitchHeight(midi), midi, kind, tag, collected: false, bloom: 0, pluck: 0,
      radius: kind === 'phrase' ? 4.1 : kind === 'lantern' ? 3.5 : kind === 'chord' ? 3.1 : 3.0,
    });
  }

  private emitRipple(x: number, y: number, maxR: number, tone: MelodyTone): void {
    if (this.ripples.length >= MAX_RIPPLES) this.ripples.shift();
    this.ripples.push({ x, y, age: 0, maxAgeMs: 420, maxR, tone });
  }

  private emitGlyph(x: number, y: number, glyph: MelodyFloatGlyph['glyph'], tone: MelodyTone): void {
    if (this.glyphs.length >= MAX_GLYPHS) this.glyphs.shift();
    this.glyphs.push({ x, y, vx: -0.002 + ((this.seq % 3) - 1) * 0.0018, vy: 0.36 + (this.seq % 3) * 0.09, age: 0, maxAgeMs: 460, glyph, tone });
  }

  private emitSparkles(x: number, y: number, count: number, tone: MelodyTone): void {
    for (let i = 0; i < count; i++) {
      if (this.sparkles.length >= MAX_SPARKLES) this.sparkles.shift();
      const ang = (Math.PI * 2 * i) / Math.max(1, count) + (this.seq % 7) * 0.4;
      this.sparkles.push({
        x, y, vx: Math.cos(ang) * 0.007, vy: Math.sin(ang) * 0.42 + 0.25,
        age: 0, maxAgeMs: 360 + (i % 3) * 35, size: 1.5 + (i % 2) * 0.75, tone,
      });
    }
  }
}
