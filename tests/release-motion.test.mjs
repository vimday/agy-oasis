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

test('Vibe Band recovers from negative rAF clock jumps, subscriber sleep desync, and NaN dt', (t) => {
  const { engine, context, clock, tick } = player(t);
  engine.updateConfig({ mode: 'band' });
  const phase0 = engine.physics.band.phase;
  // Simulate wake from idle with a large clock epoch (e.g. Date.now()) followed by a small rAF timestamp
  engine.pulse({ kind: 'key', midi: 69 }, 1_797_940_000_000);
  const framesBefore = context.frames;
  tick(1200);
  assert.ok(context.frames > framesBefore, 'clock-domain jump must rebase and draw instead of freezing');
  assert.ok(engine.physics.band.phase > phase0, 'Band musicians must advance phase after rebase');
  assert.equal(clock.isRunning(), true);

  // Enable AI working and simulate subscriber put to sleep while engine.animating stayed true
  engine.updateConfig({ mode: 'band', aiWorking: true, orbMode: 'working' });
  clock.sleep('oasis-piano-visualizer');
  assert.equal(clock.isSubscriberActive('oasis-piano-visualizer'), false);
  engine.updateConfig({ mode: 'band', aiWorking: true, orbMode: 'working' });
  assert.equal(clock.isSubscriberActive('oasis-piano-visualizer'), true);
  assert.equal(clock.isRunning(), true);

  // Non-finite dt must never poison Band state with NaN
  const energy = engine.physics.band.step(Number.NaN);
  assert.ok(Number.isFinite(energy) && Number.isFinite(engine.physics.band.phase));
  assert.ok(engine.physics.band.members.every((m) => Number.isFinite(m.dx) && Number.isFinite(m.bob) && Number.isFinite(m.play)));
});

test('OasisMotionClock setTarget and stale IntersectionObserver re-observe prevent permanent freeze', (t) => {
  const origIO = globalThis.IntersectionObserver;
  let ioCallback = null;
  const observed = [];
  const unobserved = [];
  globalThis.IntersectionObserver = class FakeIO {
    constructor(cb) { ioCallback = cb; }
    observe(el) { observed.push(el); }
    unobserve(el) { unobserved.push(el); }
    disconnect() {}
  };
  t.after(() => {
    if (origIO === undefined) delete globalThis.IntersectionObserver;
    else globalThis.IntersectionObserver = origIO;
  });

  const frames = new Map();
  let seq = 0;
  const doc = { hidden: false, hasFocus: () => true, addEventListener() {}, removeEventListener() {} };
  const win = {
    innerWidth: 1280, innerHeight: 800,
    requestAnimationFrame(cb) { frames.set(++seq, cb); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); }, addEventListener() {}, removeEventListener() {},
  };
  const cardA = { isConnected: true, getBoundingClientRect: () => ({ width: 520, height: 96, top: 640, left: 200, bottom: 736, right: 720 }) };
  const cardB = { isConnected: true, getBoundingClientRect: () => ({ width: 520, height: 96, top: 640, left: 200, bottom: 736, right: 720 }) };

  const clock = new OasisMotionClock({ doc, win });
  t.after(() => clock.dispose());
  let ticks = 0;
  clock.subscribe('stage-piano', () => { ticks++; return true; }, { target: cardA, pauseOnBlur: false });
  clock.wake('stage-piano');
  assert.equal(clock.isRunning(), true);

  // 1. Stale IO false stops animation, then wake() re-observes visible cardA and recovers
  ioCallback([{ target: cardA, isIntersecting: false }]);
  assert.equal(clock.isRunning(), false);
  const unobsBefore = unobserved.length;
  clock.wake('stage-piano');
  assert.equal(unobserved.length, unobsBefore + 1, 'wake must re-observe visible element after stale IO false');
  assert.equal(observed.at(-1), cardA);
  ioCallback([{ target: cardA, isIntersecting: true }]);
  assert.equal(clock.isRunning(), true);

  // 2. Old card disconnects -> setTarget(cardB) restores animation seamlessly
  cardA.isConnected = false;
  ioCallback([{ target: cardA, isIntersecting: false }]);
  assert.equal(clock.isRunning(), false);
  clock.setTarget('stage-piano', cardB);
  assert.equal(clock.isRunning(), true);
  const [[id, fn]] = frames;
  frames.delete(id);
  fn(100);
  assert.equal(ticks, 1);
});

test('Vibe Band dynamically scales 4->10 musicians for concurrent windows and scales tempo with token rate', async () => {
  const { resolveStageBandTelemetry } = await loadWorkspaceModule('stage-ui', 'state-helpers');
  const band = new BandPhysics();
  assert.equal(band.activeCount, 4);
  assert.equal(band.members.filter((m) => m.enter === 1).length, 4);

  // Single worker stays 4; 2 -> 5, 4 -> 7, 7+ -> clamped to 10
  band.setLiveTelemetry(1, 20);
  assert.equal(band.activeCount, 4);
  band.setLiveTelemetry(2, 45);
  assert.equal(band.activeCount, 5);
  band.setLiveTelemetry(14, 160);
  assert.equal(band.activeCount, 10);
  band.setAiWorking(true, 'working');
  for (let i = 0; i < 40; i++) band.step(28);
  assert.ok(band.members.every((m) => m.enter > 0.95), 'all 10 musicians fade in cleanly');
  const fastTempo = band.tempoMul;
  const phaseFastStart = band.phase;
  for (let i = 0; i < 10; i++) band.step(28);
  const fastDelta = band.phase - phaseFastStart;

  // Compare tempo & phase velocity against slower token rate
  band.setLiveTelemetry(10, 15);
  for (let i = 0; i < 80; i++) band.step(28);
  const slowTempo = band.tempoMul;
  const phaseSlowStart = band.phase;
  for (let i = 0; i < 10; i++) band.step(28);
  const slowDelta = band.phase - phaseSlowStart;
  assert.ok(fastTempo > slowTempo * 1.35, `expected fast tempo (${fastTempo}) > 1.35x slow (${slowTempo})`);
  assert.ok(fastDelta > slowDelta * 1.25, `expected faster phase progress (${fastDelta} vs ${slowDelta})`);

  // Pointer hits & full 10-member canvas render (0 roundRect, 0 clip)
  const hit = band.triggerPointer(0.92);
  assert.equal(hit.role, 'vocal');
  let roundRects = 0, clips = 0;
  const { context, labels } = drawingSurface();
  context.roundRect = () => { roundRects++; };
  context.clip = () => { clips++; };
  drawBandStage(context, 620, BAND_HEIGHT, 18, band, true);
  assert.equal(roundRects, 0);
  assert.equal(clips, 0);
  assert.ok(labels.some((l) => l.text.includes('10x') && l.text.includes('15t/s')));

  // Shrink cleanly back to 4 when concurrent workers finish
  band.setAiWorking(false, 'idle');
  band.setLiveTelemetry(0, 0);
  assert.equal(band.activeCount, 4);
  for (let i = 0; i < 60; i++) band.step(28);
  assert.equal(band.members.slice(4).every((m) => m.enter === 0), true);
  assert.equal(band.tempoMul, 1);

  // Deduplicated multi-window telemetry resolver (external worker mirrored in overview.subagents must not double-count)
  const tel = resolveStageBandTelemetry({
    telemetry: {
      activeSubagentCount: 1,
      conversations: [
        { conversationId: 'c1', isActive: true, avgDecodeTps: 68 },
        { conversationId: 'c2', isActive: true, avgDecodeTps: 52 },
        { conversationId: 'c3', isActive: false, avgDecodeTps: 10 },
      ],
    },
    sidebarStates: { c2: { state: 'running' }, c4: { state: 'running' }, c5: { state: 'idle' } },
    activeConversation: { conversationId: 'c1', isActive: true, avgDecodeTps: 68 },
    overview: { subagents: [{ id: 'sa1', status: 'running' }, { id: 'ext:w1', status: 'running' }] },
    externalWorkers: [{ id: 'w1', status: 'running' }, { id: 'w2', status: 'running' }, { id: 'w3', status: 'done' }],
    speedHistory: [95],
  });
  // Unique conversations: c1, c2, c4 (3) + unique extra running: sa1, ext:w1, ext:w2 (3) = 6
  assert.equal(tel.activeWorkers, 6);
  assert.equal(tel.tokensPerSec, 120);

  // Idle state & NaN inputs must return 0 workers and 0 tokensPerSec (never leak stale speedHistory)
  const idleTel = resolveStageBandTelemetry({
    telemetry: { activeSubagentCount: Number.NaN, conversations: [] },
    activeConversation: { conversationId: 'c1', isActive: false, avgDecodeTps: Number.NaN },
    speedHistory: [140],
  });
  assert.deepEqual(idleTel, { activeWorkers: 0, tokensPerSec: 0 });

  // Live DOM running fallback bridges >5 min silent turns so Vibe Band never freezes on OASIS
  const domFallbackTel = resolveStageBandTelemetry({
    telemetry: { activeSubagentCount: 0, conversations: [] },
    activeConversation: { conversationId: 'c1', isActive: false, avgDecodeTps: 42 },
    speedHistory: [],
  }, true);
  assert.deepEqual(domFallbackTel, { activeWorkers: 1, tokensPerSec: 42 });

  const { detectComposerDomRunning } = await loadWorkspaceModule('stage-ui', 'modules/composer-dom-running');
  const prevHtmlEl = globalThis.HTMLElement;
  class FakeEl {
    constructor(attrs = {}, rect = { left: 680, top: 700, width: 28, height: 28 }, style = {}) {
      this._attrs = attrs;
      this._rect = rect;
      this._style = style;
      this._children = [];
    }
    hasAttribute(k) { return k in this._attrs; }
    getAttribute(k) { return this._attrs[k] ?? null; }
    closest() { return null; }
    getBoundingClientRect() { return this._rect; }
    querySelectorAll() { return this._children; }
  }
  globalThis.HTMLElement = FakeEl;
  try {
    const redStop = new FakeEl({}, { left: 720, top: 700, width: 24, height: 24 }, { backgroundColor: 'rgb(228, 72, 72)' });
    const micBtn = new FakeEl({ 'aria-label': 'Voice input' }, { left: 690, top: 700, width: 24, height: 24 }, { backgroundColor: 'transparent' });
    const toolbar = new FakeEl({}, { left: 100, top: 696, width: 660, height: 36 });
    toolbar._children = [micBtn, redStop];
    const fakeWin = { getComputedStyle: (el) => el._style ?? {} };
    assert.equal(detectComposerDomRunning({}, toolbar, toolbar, null, 'c1', fakeWin), true, 'Red Stop square in bottom-right toolbar wakes Vibe Band');
    toolbar._children = [micBtn];
    assert.equal(detectComposerDomRunning({}, toolbar, toolbar, null, 'c1', fakeWin), false, 'Idle composer without Stop button keeps Band sleeping');
    const ariaStop = new FakeEl({ 'aria-label': 'Stop generation' }, { left: 720, top: 700, width: 24, height: 24 }, {});
    toolbar._children = [ariaStop];
    assert.equal(detectComposerDomRunning({}, toolbar, toolbar, null, 'c1', fakeWin), true, 'ARIA Stop button wakes Vibe Band');
  } finally {
    globalThis.HTMLElement = prevHtmlEl;
  }
});
