import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const {
  BandPhysics, MelodyHopPhysics, OasisMotionClock, PianoVisualizerEngine,
  drawBandStage, BAND_HEIGHT,
} = await loadWorkspaceModule('sensory-engine');

function drawingSurface() {
  const labels = [];
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    frames: 0,
    clearRect() { this.frames++; },
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    measureText: (msg) => ({ width: msg.length * 6 }),
    fillText(text, x, y) {
      const width = this.measureText(text).width;
      const left = x - width * (this.textAlign === 'center' ? 0.5 : this.textAlign === 'right' ? 1 : 0);
      labels.push({ text, left, right: left + width, y });
    },
  }, { get(target, key) { return target[key] ?? (() => {}); } });
  return { context, labels };
}

function player(t, opts = {}) {
  const { context } = drawingSurface();
  const events = new Map(), frames = new Map();
  const doc = { hidden: false, hasFocus: () => true, addEventListener: (k, fn) => events.set(k, fn),
    removeEventListener: (k) => events.delete(k) };
  let seq = 0;
  const win = {
    requestAnimationFrame(cb) { frames.set(++seq, cb); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); }, addEventListener() {}, removeEventListener() {},
  };
  const clock = new OasisMotionClock({ doc, win });
  const engine = new PianoVisualizerEngine(clock);
  const handlers = new Map();
  const canvas = {
    style: {}, getContext: () => context,
    getBoundingClientRect: () => ({ width: 200, height: 15, top: 0, left: 0 }),
    addEventListener: (k, fn) => handlers.set(k, fn), removeEventListener: (k) => handlers.delete(k),
  };
  engine.attach(canvas, null, opts);
  t.after(() => { engine.detach(); clock.dispose(); });
  return {
    clock, engine, context, canvas, handlers, frames,
    hide(hidden) { doc.hidden = hidden; events.get('visibilitychange')(); },
    tick(nowMs) {
      assert.equal(frames.size, 1);
      const [[id, fn]] = frames;
      frames.delete(id);
      fn(nowMs);
    },
  };
}

test('rapid Band input draws its first beat immediately, coalesces a burst and settles', (t) => {
  const { engine, context, clock, tick } = player(t);
  engine.updateConfig({ mode: 'band' });
  const initial = context.frames;
  for (let i = 0; i < 40; i++) engine.pulse({ kind: 'key', midi: 69 }, 100 + i / 10);
  assert.equal(engine.physics.band.beats, 40);
  assert.equal(context.frames - initial, 1);
  tick(132);
  assert.equal(context.frames - initial, 2);
  tick(800);
  assert.equal(clock.isRunning(), false);
  assert.equal(engine.isAnimating(), false);
});

test('background pulses cannot draw while hidden, and cancelling a pending frame uses its owner', (t) => {
  const { engine, context, clock, frames, tick, hide } = player(t);
  engine.updateConfig({ mode: 'duel' });
  engine.pulse({ kind: 'key', midi: 60 }, 100);
  const count = context.frames;
  hide(true);
  assert.equal(frames.size, 0);
  for (let i = 0; i < 10; i++) engine.triggerHookEvent('reading', 'read_file', 150 + i);
  assert.equal(context.frames, count);
  hide(false);
  tick(200);
  assert.equal(context.frames, count + 1);
  engine.updateConfig({ mode: 'off' });
  assert.equal(frames.size, 0);
  assert.equal(clock.isRunning(), false);
});

test('late disposal of a replaced clock subscriber keeps its successor active', (t) => {
  const { clock, tick } = player(t);
  let rendered = 0;
  const removeOld = clock.subscribe('overlay', () => false);
  clock.subscribe('overlay', () => { rendered++; return false; });
  removeOld();
  clock.wake('overlay');
  tick(120);
  assert.equal(rendered, 1);
  assert.equal(clock.isRunning(), false);
});

test('disabled snapshots and a hidden first beat skip all canvas work until visible', (t) => {
  const { engine, context, hide, tick, clock } = player(t);
  const blank = context.frames;
  engine.updateConfig({ mode: 'off', muted: false });
  engine.drawIfDirty();
  assert.equal(context.frames, blank);
  engine.updateConfig({ mode: 'melodyhop' });
  const idle = context.frames;
  hide(true);
  engine.pulse({ kind: 'key', midi: 68 }, 100);
  assert.equal(context.frames, idle);
  assert.equal(clock.isRunning(), false);
  hide(false);
  tick(130);
  assert.equal(context.frames, idle + 1);
});

test('switching games clears transient actions and restores the current AI state on reattach', (t) => {
  const { engine, canvas, clock } = player(t);
  engine.updateConfig({ mode: 'band', aiWorking: true });
  engine.pulse({ kind: 'key', midi: 69 });
  engine.pulse({ kind: 'send' });
  assert.ok(engine.physics.band.encoreFlash);
  engine.updateConfig({ mode: 'melodyhop' });
  assert.equal(engine.physics.band.encoreFlash, 0);
  assert.equal(engine.physics.band.beats, 1);
  assert.equal(engine.physics.melodyhop.aiWorking, true);
  engine.detach();
  engine.attach(canvas);
  assert.equal(engine.physics.melodyhop.aiWorking, true);
  assert.equal(clock.isRunning(), true);
});

test('scaled pointer input follows the visible notes and lost capture terminates a glide', (t) => {
  const notes = [], actions = [];
  const { engine, handlers } = player(t, {
    onKeyStrike: (hit) => notes.push(hit.midi), onRunnerAction: (action, ratio) => actions.push({ action, ratio }),
  });
  const pointer = { pointerId: 4, button: 0, clientX: 100, clientY: 13, preventDefault() {}, stopPropagation() {} };
  engine.updateConfig({ mode: 'piano' });
  handlers.get('pointerdown')(pointer);
  assert.deepEqual(notes, [engine.hitTestKey(200, 26).midi]);
  handlers.get('pointerup')(pointer);
  engine.updateConfig({ mode: 'melodyhop' });
  handlers.get('pointerdown')({ ...pointer, clientX: 54.5 });
  assert.equal(actions[0].ratio, 0.25);
  handlers.get('lostpointercapture')(pointer);
  handlers.get('pointermove')({ ...pointer, clientX: 148 });
  assert.equal(actions.length, 1);
});

test('Band captions reserve enough room for both speakers and never overlap the HUD', () => {
  const band = new BandPhysics();
  band.onPulse({ kind: 'key', midi: 69 });
  band.triggerSwap(0, 3);
  for (let i = 0; i < 12; i++) band.step(40);
  assert.equal(band.bubbles.length, 2);
  for (const width of [216, 260, 320, 620]) {
    const { context, labels } = drawingSurface();
    drawBandStage(context, width, BAND_HEIGHT, 18, band, true);
    const spans = band.bubbles.map((b) => labels.findLast((l) => l.text === b.text));
    const hud = labels.find((l) => l.text.includes('OASIS'));
    if (width === 620) assert.ok(hud);
    if (hud) spans.push(hud);
    assert.ok(spans.every((l) => l && l.left >= 18 && l.right <= width - 18));
    spans.sort((a, b) => a.left - b.left);
    for (let i = 1; i < spans.length; i++) assert.ok(spans[i].left - spans[i - 1].right >= 4, JSON.stringify(spans));
  }
});

test('after ten thousand notes the band still celebrates and Melody Hop still completes phrases', () => {
  const band = new BandPhysics(), hop = new MelodyHopPhysics();
  const note = { kind: 'key', midi: 65 };
  for (let i = 0; i < 9999; i++) { hop.onPulse(note); band.onPulse(note); }
  const previous = hop.phrasesCompleted;
  hop.onPulse(note);
  assert.equal(hop.phrasesCompleted, previous + 1);
  assert.equal(hop.phraseProgress, 0);
  band.reset();
  for (let i = 0; i < 9; i++) band.onPulse(note);
  assert.ok(band.encoreFlash > 0);
  assert.ok(hop.blossoms.length <= 7 && hop.stones.length <= 9 && band.notes.length <= 6);
});
