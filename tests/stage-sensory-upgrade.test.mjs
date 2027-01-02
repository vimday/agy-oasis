import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';
import { installDocument, TestElement } from './_studio-dom.mjs';

const [protocol, sensory, stageUi, i18n, footerViews] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('stage-ui'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('stage-ui', 'modules/footer-hud-views'),
]);

class StageEl extends TestElement {
  isConnected = true;
  _text = null;
  get parentElement() { return this.parentNode ?? null; }
  get className() { return this.getAttribute('class') || ''; }
  set className(v) { this.setAttribute('class', String(v)); }
  get textContent() { return this._text !== null ? this._text : super.textContent; }
  set textContent(v) { this._text = String(v); }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  hasAttribute(k) { return this.getAttribute(k) != null; }
  closest() { return null; }
  matches() { return false; }
  focus() {}
  remove() { this.isConnected = false; super.remove?.(); }
}

function patchStageDoc() {
  const mk = (tag) => new StageEl(tag);
  document.createElement = mk;
  document.createElementNS = (_, tag) => mk(tag);
  if (!document.body.hasAttribute) document.body.hasAttribute = (k) => document.body.getAttribute?.(k) != null;
  if (!document.body.querySelector) document.body.querySelector = () => null;
  if (!document.body.querySelectorAll) document.body.querySelectorAll = () => [];
  if (!document.querySelector) document.querySelector = () => null;
  if (!document.querySelectorAll) document.querySelectorAll = () => [];
}

function makeCanvas2dRecorder() {
  const fills = [];
  const strokes = [];
  let roundRectCalls = 0;
  let clipCalls = 0;
  let drawCalls = 0;
  let fillStyle = '';
  let strokeStyle = '';
  let lineWidth = 1;
  const grad = { addColorStop() {} };
  const ctx = {
    get fillStyle() { return fillStyle; },
    set fillStyle(v) { fillStyle = String(v); },
    get strokeStyle() { return strokeStyle; },
    set strokeStyle(v) { strokeStyle = String(v); },
    get lineWidth() { return lineWidth; },
    set lineWidth(v) { lineWidth = Number(v); },
    textAlign: 'left',
    textBaseline: 'alphabetic',
    font: '',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, setLineDash() {},
    arc() { drawCalls++; },
    ellipse() { drawCalls++; },
    stroke() { drawCalls++; strokes.push({ style: strokeStyle, width: lineWidth }); },
    fill() { drawCalls++; fills.push(fillStyle); },
    fillRect() { drawCalls++; fills.push(fillStyle); },
    fillText() { drawCalls++; fills.push(fillStyle); },
    clearRect() {},
    measureText: (s) => ({ width: String(s).length * 6 }),
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
    roundRect() { roundRectCalls++; },
    clip() { clipCalls++; },
  };
  return { ctx, fills, strokes, stats: () => ({ roundRectCalls, clipCalls, drawCalls }) };
}

function makeFakeAudioContext(initialState = 'running') {
  const createdGains = [];
  const createdOscs = [];
  let suspendCalls = 0;
  let resumeCalls = 0;
  let resolveResume = null;
  class FakeAC {
    constructor() {
      this.state = initialState;
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = {};
    }
    createGain() {
      const ops = [];
      let disconnected = 0;
      const g = {
        ops,
        get disconnected() { return disconnected; },
        gain: {
          value: 0.12,
          setValueAtTime: (v, t) => ops.push(['set', v, t]),
          linearRampToValueAtTime: (v, t) => ops.push(['lin', v, t]),
          exponentialRampToValueAtTime: (v, t) => ops.push(['exp', v, t]),
          setTargetAtTime: (v, t) => ops.push(['tgt', v, t]),
          cancelScheduledValues: (t) => ops.push(['cancel', t]),
        },
        connect: () => {},
        disconnect: () => { disconnected++; },
      };
      createdGains.push(g);
      return g;
    }
    createOscillator() {
      const osc = {
        type: 'sine',
        startedAt: null,
        stoppedAt: null,
        frequency: { value: 440, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
        connect: () => {},
        start: (t) => { osc.startedAt = t; },
        stop: (t) => { osc.stoppedAt = t; },
        onended: null,
      };
      createdOscs.push(osc);
      return osc;
    }
    createBiquadFilter() {
      return { type: 'lowpass', frequency: { value: 1000, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, Q: { value: 1 }, connect: () => {} };
    }
    createBuffer(_ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() {
      return { buffer: null, connect: () => {}, start: () => {}, stop: () => {}, onended: null };
    }
    resume() {
      resumeCalls++;
      return new Promise((resolve) => {
        resolveResume = () => { this.state = 'running'; this.currentTime = 1.035; resolve(); };
      });
    }
    suspend() { suspendCalls++; this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
  }
  return {
    FakeAC,
    createdGains,
    createdOscs,
    getSuspendCalls: () => suspendCalls,
    getResumeCalls: () => resumeCalls,
    finishResume: () => resolveResume?.(),
  };
}

function collectVnodes(node) {
  if (Array.isArray(node)) return node.flatMap(collectVnodes);
  if (!node?.props) return [];
  if (typeof node.type === 'function') return collectVnodes(node.type(node.props));
  return [node, ...collectVnodes(node.props.children)];
}

describe('Stage & Sensory Upgrade Suite (Proposals 1-9)', () => {
  it('P0-1: short-circuits no-op onRemountCheck, stops appearance/lang polling in runRemountPass, scopes streamMO, and filters obstruction mutations', async (t) => {
    const restoreDoc = installDocument();
    patchStageDoc();
    const origMO = globalThis.MutationObserver;
    const observers = [];
    globalThis.MutationObserver = class FakeMO {
      constructor(cb) { this.cb = cb; this.target = null; this.disconnected = false; observers.push(this); }
      observe(target, opts) { this.target = target; this.opts = opts; this.disconnected = false; }
      disconnect() { this.disconnected = true; }
      fire(records) { if (!this.disconnected) this.cb(records, this); }
    };
    const disposes = [];
    t.after(() => {
      for (const fn of disposes.reverse()) fn();
      if (origMO === undefined) delete globalThis.MutationObserver;
      else globalThis.MutationObserver = origMO;
      restoreDoc();
    });

    // 1. hasComposerObstructionMutation triggers on menu/popper mutations and ignores ordinary text chunks
    const textNode = { nodeType: 3, parentElement: { nodeType: 1, hasAttribute: () => false, matches: () => false, closest: () => null } };
    assert.equal(stageUi.hasComposerObstructionMutation([{ type: 'characterData', target: textNode, addedNodes: [], removedNodes: [] }]), false);
    const menuEl = {
      nodeType: 1,
      hasAttribute: () => false,
      matches: (sel) => sel.includes('[role="menu"]'),
      closest: () => null,
      querySelector: () => null,
    };
    assert.equal(stageUi.hasComposerObstructionMutation([{ type: 'childList', target: document.body, addedNodes: [menuEl], removedNodes: [] }]), true);
    assert.equal(stageUi.hasComposerObstructionMutation([{ type: 'attributes', target: menuEl, addedNodes: [], removedNodes: [] }]), true);

    // 2. streamMO scopes to findConversationView() (never doc.body) and disconnects when inactive
    const convView = new StageEl('div');
    const card = Object.assign(new StageEl('div'), {
      isConnected: true,
      closest: () => card,
      getBoundingClientRect: () => ({ width: 500, height: 90, top: 600, left: 100, right: 600, bottom: 690 }),
    });
    const config = protocol.createDefaultOasisConfig('stage');
    config.sensory.pianoMode = 'band';
    const state = { config, activeConversation: { conversationId: 'c1', isActive: true, context: { usagePct: 20 } } };
    let yieldChecks = 0;
    const inputCtrl = stageUi.createComposerStageInputController({
      onUnlockAudio() {},
      onYieldCheck() { yieldChecks++; },
    });
    disposes.push(() => inputCtrl.dispose());
    const inputCtx = {
      doc: document,
      anchors: { findConversationView: () => convView, findComposerEditor: () => null },
      getState: () => state,
      dispatchPulse() {},
      dispatchTypingColumn() {},
      patchConfig() {},
      toast() {},
      t: (k) => k,
    };
    inputCtrl.sync(inputCtx, state, false, false);
    const streamObs = observers.find((o) => o.target === convView);
    assert.ok(streamObs, 'streamMO must observe conversationView instead of doc.body');
    assert.equal(observers.some((o) => o.target === document.body), false, 'streamMO must never observe doc.body');

    state.activeConversation.isActive = false;
    inputCtrl.sync(inputCtx, state, false, false);
    assert.equal(streamObs.disconnected, true, 'streamMO must disconnect when activeConversation.isActive is false');

    // 3. StageRuntime runRemountPass does not poll host.reportAppearance or re-run obstruction probes on unrelated mutations
    let appearanceRpcCalls = 0;
    let obstructionChecks = 0;
    let footerMounts = 0;
    const toolbar = new StageEl('div');
    toolbar.isConnected = true;
    toolbar.getBoundingClientRect = () => ({ width: 900, height: 32, top: 700, left: 100, right: 1000, bottom: 732 });
    const hostEl = Object.assign(new StageEl('div'), { isConnected: true });
    toolbar.appendChild(hostEl);
    const runtime = new stageUi.StageRuntime(
      { config: protocol.createDefaultOasisConfig('studio') },
      { rpc: async (m) => { if (m === 'host.reportAppearance') appearanceRpcCalls++; return null; } },
      document,
      {
        innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
        getComputedStyle: () => ({ getPropertyValue: () => '', position: 'relative', borderTopLeftRadius: '16px' }),
        addEventListener() {}, removeEventListener() {},
      },
    );
    disposes.push(() => runtime.teardownAll());
    let remountMeta = null;
    runtime.register({
      id: 'probeMod',
      shouldEnable: () => true,
      mount() {},
      update() {},
      onRemountCheck(_ctx, meta) { remountMeta = meta; },
      dispose() {},
    });
    runtime.sync({});
    const beforeRpc = appearanceRpcCalls;
    const sharedObs = observers.findLast((o) => o.target === document.body);
    assert.ok(sharedObs, 'StageRuntime mounts sharedMO on doc.body');
    sharedObs.fire([{ type: 'childList', target: convView, addedNodes: [], removedNodes: [] }]);
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(appearanceRpcCalls, beforeRpc, 'runRemountPass must not poll reportNativeAppearance');
    assert.equal(remountMeta?.obstructionChanged, false);

    // 4. composerStage & footerHud short-circuit no-op onRemountCheck
    const footerMod = stageUi.createFooterHudModule();
    const hudHost = Object.assign(new StageEl('div'), { isConnected: true });
    const hudContainer = new StageEl('div');
    const mockCtx = {
      doc: document,
      win: { innerWidth: 1280, innerHeight: 800, getComputedStyle: () => ({ position: 'relative', borderTopLeftRadius: '16px' }), addEventListener() {}, removeEventListener() {} },
      clock: new sensory.OasisMotionClock({ doc: document }),
      floating: { register: () => () => {}, open() {}, close() {}, hasAnyOpen: () => false },
      bridge: {},
      getState: () => state,
      isDark: () => false,
      t: (k) => k,
      isPopoverOpen: () => false,
      setRingSpotlight() {},
      anchors: {
        findComposerBottomToolbar: () => toolbar,
        findComposerCard: () => card,
        findUnclippedOverlayHost: () => card,
        findConversationView: () => convView,
        detectComposerTopObstruction: () => { obstructionChecks++; return false; },
        mountShadowHost: (_id, parent) => {
          footerMounts++;
          parent.appendChild(hudHost);
          return { id: _id, host: hudHost, container: hudContainer, dispose() { hudHost.remove(); } };
        },
      },
    };
    disposes.push(() => { footerMod.dispose(); stageMod.dispose(); mockCtx.clock.dispose(); });
    footerMod.mount(mockCtx);
    assert.equal(footerMounts, 1);
    const origGetRect = toolbar.getBoundingClientRect;
    let rectReads = 0;
    toolbar.getBoundingClientRect = () => { rectReads++; return origGetRect(); };
    footerMod.onRemountCheck(mockCtx);
    assert.equal(rectReads, 0, 'footerHud onRemountCheck must short-circuit without layout read when host is connected');

    const stageHost = Object.assign(new StageEl('div'), { isConnected: true });
    const stageContainer = new StageEl('div');
    const stageMod = stageUi.createComposerStageModule();
    const stageCtx = {
      ...mockCtx,
      anchors: {
        ...mockCtx.anchors,
        mountShadowHost: () => ({ id: 'composer-stage', host: stageHost, container: stageContainer, dispose() {} }),
      },
    };
    stageMod.mount(stageCtx);
    const afterMountObsChecks = obstructionChecks;
    stageMod.onRemountCheck(stageCtx, { obstructionChanged: false });
    assert.equal(obstructionChecks, afterMountObsChecks, 'composerStage no-op onRemountCheck must skip detectComposerTopObstruction');
    stageMod.onRemountCheck(stageCtx, { obstructionChanged: true });
    assert.equal(obstructionChecks, afterMountObsChecks + 1, 'composerStage runs obstruction check when menu/popper mutated');
    assert.ok(yieldChecks >= 0);
  });

  it('P0-2: fixes Light-theme Band & Koi contrast and parses oklch()/hsl() in resolveNativeAccentHex', () => {
    const lightPal = sensory.resolveMelodyHopPalette(false, '#2563EB');
    const darkPal = sensory.resolveMelodyHopPalette(true, '#2563EB');
    assert.equal(lightPal.ink, '26,33,46', 'Light palette exposes dark-contrast ink');
    assert.notEqual(lightPal.ink, lightPal.core);
    assert.equal(darkPal.ink, '248,250,255');

    // Band Light theme uses dark ink + theme-derived accent (not white-on-white core)
    const band = new sensory.BandPhysics();
    band.onPulse({ kind: 'key', midi: 67 }, 0.5, 0.9, 100);
    band.triggerPointer(0.2, 120);
    const recA = makeCanvas2dRecorder();
    sensory.drawBandStage(recA.ctx, 480, sensory.BAND_HEIGHT, 18, band, false, '#D946EF');
    const recB = makeCanvas2dRecorder();
    sensory.drawBandStage(recB.ctx, 480, sensory.BAND_HEIGHT, 18, band, false, '#0D9488');
    assert.ok(recA.strokes.some((s) => s.style.includes('26,33,46')), 'Band light mode draws foreground limbs/necks in dark ink');
    assert.equal(recA.strokes.some((s) => s.style.includes('255,253,248')), false, 'Band light mode must not stroke invisible warm-white core');
    assert.notDeepEqual(recA.fills, recB.fills, 'Band stage colors derive from active theme accent');

    // Koi Light theme paints kohaku warm ivory + 0.7px rim stroke with zero roundRect/clip
    const koi = new sensory.KoiStage();
    const koiRec = makeCanvas2dRecorder();
    koi.draw(koiRec.ctx, 520, 56, 20, false, '#2563EB');
    assert.ok(koiRec.fills.some((f) => f.includes('236,228,220')), 'Light kohaku body uses warm ivory fill');
    assert.equal(koiRec.fills.some((f) => f.includes('255,250,248')), false, 'Light kohaku must not use pure white fill');
    assert.ok(koiRec.strokes.some((s) => Math.abs(s.width - 0.7) < 1e-6), 'Light kohaku draws 0.7px contrast rim stroke');
    assert.equal(koiRec.stats().roundRectCalls, 0);
    assert.equal(koiRec.stats().clipCalls, 0);

    // resolveNativeAccentHex parses oklch() and hsl() host --primary tokens
    const makeDocWin = (primary) => ({
      doc: { documentElement: { style: { getPropertyValue: () => '' } } },
      win: { getComputedStyle: () => ({ getPropertyValue: (k) => (k === '--primary' ? primary : '') }) },
    });
    const oklchRes = stageUi.resolveNativeAccentHex(makeDocWin('oklch(0.62 0.17 250)').doc, makeDocWin('oklch(0.62 0.17 250)').win, false);
    assert.match(oklchRes, /^#[0-9a-f]{6}$/i);
    assert.notEqual(oklchRes, '#0d6e5b', 'oklch() --primary must parse instead of falling back');
    const hslRes = stageUi.resolveNativeAccentHex(makeDocWin('hsl(210, 80%, 45%)').doc, makeDocWin('hsl(210, 80%, 45%)').win, false);
    assert.equal(hslRes, '#1773cf');
    assert.equal(stageUi.parseCssColorToHex('oklch(60% 40% 30deg / 0)'), null, 'transparent oklch returns null');
  });

  it('P0-3: interactive visualizers settle organically up to 2400ms without destructive Chladni/Pendulum snaps while piano stays <=600ms', () => {
    assert.equal(sensory.SETTLE_IDLE_MS, 600);
    assert.equal(sensory.ORGANIC_SETTLE_MAX_MS, 2400);

    // 1. Piano still settles <= 620ms
    const pianoPhys = new sensory.PianoPhysicsEngine();
    pianoPhys.applyPulse({ kind: 'key', xRatio: 0.4, midi: 60, intensity: 0.9 }, 'piano', 1000, 0.4);
    let pianoSettledAt = -1;
    for (let t = 1028; t <= 1800; t += 28) {
      if (pianoPhys.step(28, 'piano', t).settled) { pianoSettledAt = t; break; }
    }
    assert.ok(pianoSettledAt > 1000 && pianoSettledAt - 1000 <= 620);

    // 2. Band banter reply bubble plays past 600ms and settles organically <= 2400ms
    const bandPhys = new sensory.PianoPhysicsEngine();
    bandPhys.applyPulse({ kind: 'key', midi: 64, intensity: 0.9 }, 'band', 1000, 0.5);
    bandPhys.band.triggerSwap(0, 3);
    assert.equal(bandPhys.band.bubbles.length, 2);
    let bandMidSettled = false;
    let bandSettledAt = -1;
    for (let t = 1028; t <= 3600; t += 28) {
      const res = bandPhys.step(28, 'band', t);
      if (t <= 1700 && res.settled) bandMidSettled = true;
      if (res.settled) { bandSettledAt = t; break; }
    }
    assert.equal(bandMidSettled, false, 'Band banter must not be cut off at 600ms');
    assert.ok(bandSettledAt > 1700 && bandSettledAt - 1000 <= 2450, `Band settles organically (got ${bandSettledAt - 1000}ms)`);

    // 3. Chladni settles organically WITHOUT destructive seedCrystallized() snap back to mode 0
    const chladniPhys = new sensory.PianoPhysicsEngine();
    const chladni = chladniPhys.extras.chladni;
    chladniPhys.applyPulse({ kind: 'key', xRatio: 0.65, midi: 71, intensity: 0.95 }, 'chladni', 1000, 0.65);
    let chladniSettledAt = -1;
    for (let t = 1028; t <= 3600; t += 28) {
      const res = chladniPhys.step(28, 'chladni', t);
      if (t === 1644) assert.equal(res.settled, false, 'Chladni stays active past 600ms while crystallizing');
      if (res.settled) { chladniSettledAt = t; break; }
    }
    assert.ok(chladniSettledAt > 1644 && chladniSettledAt - 1000 <= 2450);
    assert.notEqual(chladni.modeA, 0, 'Chladni idle settle must preserve crystallized eigenmode instead of calling seedCrystallized()');

    // 4. Kintsugi seam survives past 600ms and settles <= 2400ms
    const kintsugiPhys = new sensory.PianoPhysicsEngine();
    kintsugiPhys.applyPulse({ kind: 'key', xRatio: 0.4, midi: 66, intensity: 0.9 }, 'kintsugi', 1000, 0.4);
    let kSettledAt = -1;
    for (let t = 1028; t <= 3600; t += 28) {
      const res = kintsugiPhys.step(28, 'kintsugi', t);
      if (t === 1644) assert.equal(res.settled, false, 'Kintsugi seam mends past 600ms');
      if (res.settled) { kSettledAt = t; break; }
    }
    assert.ok(kSettledAt > 1644 && kSettledAt - 1000 <= 2450);
  });

  it('P0-4: fixes WebAudio cold-resume clicks, 24ms cancellable suspend, anchored stop ramps, GainNode leaks & native key throttle', async (t) => {
    const origAC = globalThis.AudioContext;
    const fake = makeFakeAudioContext('suspended');
    globalThis.AudioContext = fake.FakeAC;
    t.after(() => {
      if (origAC === undefined) delete globalThis.AudioContext;
      else globalThis.AudioContext = origAC;
    });

    // 1. Cold-resume schedules oscillator ONLY after resume() resolves
    const eng = new sensory.OasisAudioEngine({ timbre: 'kalimba', volume: 0.8, muted: false });
    t.after(() => eng.dispose());
    eng.triggerPulse({ kind: 'key', xRatio: 0.5, midi: 64, intensity: 0.9 }, 'piano', 0.5, 1000);
    assert.equal(fake.getResumeCalls(), 1);
    assert.equal(fake.createdOscs.length, 0, 'Must wait for suspended AudioContext.resume() before scheduling voice');
    fake.finishResume();
    await Promise.resolve();
    await Promise.resolve();
    assert.ok(fake.createdOscs.length >= 2, 'Schedules voice cleanly after resume resolves');
    assert.ok(fake.createdOscs[0].startedAt >= 1.035, 'Voice t0 uses post-resume AudioContext currentTime');

    // 2. sleepImmediate(false) delays suspend by 24ms and is cancellable by a new strike
    eng.sleepImmediate(false);
    assert.equal(fake.getSuspendCalls(), 0, 'sleepImmediate(false) must not synchronously suspend mid-fade');
    // Kalimba stop anchored setValueAtTime before linearRampToValueAtTime
    const kalimbaGain = fake.createdGains.find((g) => g.ops.some(([k]) => k === 'cancel'));
    assert.ok(kalimbaGain, 'kalimba stop cancelled scheduled values');
    const cancelIdx = kalimbaGain.ops.findIndex(([k]) => k === 'cancel');
    assert.equal(kalimbaGain.ops[cancelIdx + 1]?.[0], 'set', 'kalimba stop anchors setValueAtTime before ramp');
    assert.equal(kalimbaGain.ops[cancelIdx + 2]?.[0], 'lin', 'kalimba stop ramps linearly after anchor');

    // New strike within 24ms cancels pending suspend
    eng.triggerPulse({ kind: 'key', xRatio: 0.4, midi: 67, intensity: 0.8 }, 'piano', 0.4, 1100);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(fake.getSuspendCalls(), 0, 'New strike cancels 24ms delayed suspend');

    // Without a new strike, sleepImmediate(false) suspends after 24ms
    eng.sleepImmediate(false);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(fake.getSuspendCalls(), 1, 'sleepImmediate(false) suspends after 24ms fade window');

    // 3. Tactile & Rain disconnect BOTH parallel GainNodes on onended and anchor stop ramps
    const fakeRun = makeFakeAudioContext('running');
    globalThis.AudioContext = fakeRun.FakeAC;
    const tact = new sensory.OasisAudioEngine({ timbre: 'tactile', volume: 0.7, muted: false });
    t.after(() => tact.dispose());
    tact.triggerPulse({ kind: 'key', xRatio: 0.5, midi: 60, intensity: 0.9 }, 'piano', 0.5, 2000);
    const tactVoiceGains = fakeRun.createdGains.slice(1);
    assert.equal(tactVoiceGains.length, 2, 'tactile creates thockGain + clickGain');
    tact.sleepImmediate(false);
    for (const g of tactVoiceGains) {
      const ci = g.ops.findIndex(([k]) => k === 'cancel');
      assert.equal(g.ops[ci + 1]?.[0], 'set', 'tactile voice anchors setValueAtTime on both gains');
      assert.equal(g.ops[ci + 2]?.[0], 'lin', 'tactile voice ramps both gains');
    }
    fakeRun.createdOscs[0].onended?.();
    assert.ok(tactVoiceGains.every((g) => g.disconnected === 1), 'tactile onended disconnects both thockGain and clickGain');

    const fakeRain = makeFakeAudioContext('running');
    globalThis.AudioContext = fakeRain.FakeAC;
    const rain = new sensory.OasisAudioEngine({ timbre: 'rain', volume: 0.7, muted: false });
    t.after(() => rain.dispose());
    rain.triggerPulse({ kind: 'key', xRatio: 0.5, midi: 64, intensity: 0.9 }, 'piano', 0.5, 2100);
    const rainVoiceGains = fakeRain.createdGains.slice(1);
    assert.equal(rainVoiceGains.length, 2, 'rain creates dropGain + mistGain');
    rain.sleepImmediate(false);
    for (const g of rainVoiceGains) {
      const ci = g.ops.findIndex(([k]) => k === 'cancel');
      assert.equal(g.ops[ci + 1]?.[0], 'set', 'rain voice anchors setValueAtTime on both gains');
      assert.equal(g.ops[ci + 2]?.[0], 'lin', 'rain voice ramps both gains');
    }
    fakeRain.createdOscs[0].onended?.();
    assert.ok(rainVoiceGains.every((g) => g.disconnected === 1), 'rain onended disconnects both dropGain and mistGain');

    // 4. emitNativeRelay enforces minIntervalMs on kind === 'key'
    const relayed = [];
    const nativeEng = new sensory.OasisAudioEngine({ timbre: 'native-grand', volume: 0.8, minIntervalMs: 30, nativeRelay: (p) => relayed.push(p) });
    t.after(() => nativeEng.dispose());
    nativeEng.triggerPulse({ kind: 'key', xRatio: 0.5, midi: 60, intensity: 0.9 }, 'piano', 0.5, 3000);
    nativeEng.triggerPulse({ kind: 'key', xRatio: 0.5, midi: 62, intensity: 0.9 }, 'piano', 0.5, 3010);
    nativeEng.triggerPulse({ kind: 'key', xRatio: 0.5, midi: 64, intensity: 0.9 }, 'piano', 0.5, 3035);
    assert.equal(relayed.length, 2, 'emitNativeRelay throttles rapid kind=key events under minIntervalMs');
  });

  it('P1-5: WebGLBorderBeam loses context & zeros canvas on detach, uses slate-graphite Light monochrome, and renders static 0fps halo under reduced-motion', (t) => {
    const origWin = globalThis.window;
    let reducedMotion = true;
    globalThis.window = {
      devicePixelRatio: 2,
      matchMedia: (q) => ({ matches: q.includes('prefers-reduced-motion') ? reducedMotion : false }),
    };
    t.after(() => {
      if (origWin === undefined) delete globalThis.window;
      else globalThis.window = origWin;
    });

    // Light vs Dark monochrome beam colors
    const darkMono = sensory.resolveBeamColors('monochrome', undefined, undefined, true);
    const lightMono = sensory.resolveBeamColors('monochrome', undefined, undefined, false);
    assert.notDeepEqual(lightMono, darkMono);
    assert.ok(lightMono.every(([r, g, b]) => r <= 0.52 && g <= 0.52 && b <= 0.52), 'Light monochrome uses dark slate-graphite');

    // Sidebar beam stylesheet includes light-mode monochrome rule & scheme attr
    const sbCss = sensory.buildSidebarBeamStylesheet();
    assert.match(sbCss, /data-oasis-sb-palette="monochrome".*data-oasis-sb-scheme="light"/);
    assert.match(sbCss, /#334155/);

    // Mock WebGL context to verify detach() loseContext + zero canvas + reduced-motion static 0fps return false
    let lostContextCalls = 0;
    let drawCalls = 0;
    const uniforms = {};
    const fakeGl = {
      VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
      ARRAY_BUFFER: 5, STATIC_DRAW: 6, FLOAT: 7, COLOR_BUFFER_BIT: 8, TRIANGLE_STRIP: 9,
      isContextLost: () => false,
      createShader: () => ({}),
      shaderSource() {}, compileShader() {}, getShaderParameter: () => true, deleteShader() {},
      createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, deleteProgram() {},
      createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {},
      getAttribLocation: () => 0, enableVertexAttribArray() {}, vertexAttribPointer() {},
      useProgram() {}, getUniformLocation: (_p, name) => name,
      viewport() {}, clearColor() {}, clear() {},
      uniform1f: (k, v) => { uniforms[k] = v; },
      uniform2f: (k, a, b) => { uniforms[k] = [a, b]; },
      uniform4fv: (k, v) => { uniforms[k] = v; },
      uniform1i: (k, v) => { uniforms[k] = v; },
      drawArrays: () => { drawCalls++; },
      getExtension: (name) => (name === 'WEBGL_lose_context' ? { loseContext: () => { lostContextCalls++; } } : null),
    };
    const canvas = {
      width: 200, height: 100, style: { display: '' },
      getContext: (k) => (k === 'webgl' ? fakeGl : null),
      addEventListener() {}, removeEventListener() {},
    };
    const clock = new sensory.OasisMotionClock();
    t.after(() => clock.dispose());
    const beam = new sensory.WebGLBorderBeamEngine(clock, 'test-beam');
    assert.equal(beam.attach(canvas), true);
    beam.update({ active: true, width: 400, height: 80, radius: 14, paletteKey: 'monochrome', isDark: false });

    const keepGoingReduced = beam.step(0.016);
    assert.equal(keepGoingReduced, false, 'Under prefers-reduced-motion: reduce, step() renders static halo and stops at 0fps');
    assert.equal(drawCalls, 1);
    assert.ok(uniforms.u_arc >= 0.99, 'Static reduced-motion halo wraps full perimeter');

    reducedMotion = false;
    const keepGoingNormal = beam.step(0.016);
    assert.equal(keepGoingNormal, true, 'Normal motion continues animating while active');

    // Stage -> Studio transition suspends non-destructively (no loseContext GPU flash)
    beam.suspend();
    assert.equal(lostContextCalls, 0, 'suspend() must NOT call loseContext() during Stage -> Studio switch');
    assert.equal(canvas.style.display, 'none', 'suspend() hides beam canvas cleanly');
    assert.equal(beam.getFade(), 0, 'suspend() zeroes fade cleanly');
    beam.resume();
    assert.equal(canvas.style.display, '', 'resume() restores beam canvas visibility without context rebuild');

    beam.detach();
    assert.equal(lostContextCalls, 1, 'detach() releases WebGL context via WEBGL_lose_context.loseContext()');
    assert.equal(canvas.width, 0, 'detach() zeros canvas.width');
    assert.equal(canvas.height, 0, 'detach() zeros canvas.height');
  });

  it('P1-6: ScenePopover defines --oasis-b2, preserves active card shadow, renders 7d .oasis-qpace, and uses targeted refreshModule', (t) => {
    assert.match(stageUi.POPOVER_CSS, /--oasis-b2\s*:\s*var\(--oasis-border\)/);
    assert.match(stageUi.POPOVER_CSS, /button\[data-scene\]:not\(\[aria-pressed="true"\]\):not\(:focus-visible\)\s*\{\s*box-shadow\s*:\s*none\s*\}/);
    assert.match(stageUi.POPOVER_CSS, /\.oasis-qpace\s*\{/);

    assert.equal(stageUi.isWeeklyBucket({ id: 'w1', window: '7d', remainingFraction: 0.5 }), true);
    assert.equal(stageUi.isWeeklyBucket({ id: 'weekly-pro', window: 'custom', remainingFraction: 0.5 }), true);
    assert.equal(stageUi.isWeeklyBucket({ id: 'b5h', window: '5h', remainingFraction: 0.5 }), false);

    const en = i18n.createOasisI18n('en');
    const state = {
      config: protocol.createDefaultOasisConfig('studio'),
      quota: {
        source: 'agy-cli', fetchedAt: Date.now(), accountPlan: 'Pro',
        groups: [{
          id: 'g1', label: 'Pro',
          buckets: [
            { id: 'b5h', window: '5h', remainingFraction: 0.8, resetTime: new Date(Date.now() + 3600_000).toISOString() },
            { id: 'weekly-bucket', label: '7d quota', window: 'rolling', remainingFraction: 0.6, paceExpectedFraction: 0.45, resetTime: new Date(Date.now() + 86400_000).toISOString() },
          ],
        }],
      },
    };
    const vnode = stageUi.ScenePopoverView({
      state,
      ctx: { getState: () => state, t: (k, p) => en.t(k, p), isDark: () => true, setScene() {}, toggleMute() {}, openNativePage() {}, openSidecarPane: async () => true },
      pos: { left: 10, bottom: 10, maxHeight: 420 },
      nowMs: Date.now(),
      refreshing: false,
      onRefreshQuota() {},
      onClose() {},
    });
    const nodes = collectVnodes(vnode);
    const weekTracks = nodes.filter((n) => n.props.class === 'oasis-qtrack' && n.props['data-week'] === '1');
    const paceTicks = nodes.filter((n) => n.props.class === 'oasis-qpace');
    assert.equal(weekTracks.length, 1, 'isWeeklyBucket matches label-based 7d bucket');
    assert.equal(paceTicks.length, 1, 'ScenePopover renders .oasis-qpace on 7d bar');
    assert.equal(paceTicks[0].props.style.left, '45.0%');

    // Targeted refreshModule replaces syncPartial({}) on popover & palette toggle
    const restoreDoc = installDocument();
    patchStageDoc();
    let syncPartialCalls = 0;
    const refreshed = [];
    let popClose = null;
    let popCtrl = null;
    const popMod = stageUi.createScenePopoverModule((c) => { popCtrl = c; });
    const mockPopCtx = {
      doc: document, win: { innerWidth: 1280, innerHeight: 800 },
      anchors: { mountShadowHost: () => ({ id: 'scene-popover', host: new StageEl('div'), container: new StageEl('div'), dispose() {} }) },
      floating: { register: (e) => { popClose = e.onClose; return () => {}; }, open() {}, close() { popClose?.(); }, hasOpenModal: () => false },
      getState: () => state, t: (k, p) => en.t(k, p), isDark: () => true,
      syncPartial: () => { syncPartialCalls++; },
      refreshModule: (id) => { refreshed.push(id); },
      refreshQuota: async () => state.quota,
    };
    popMod.mount(mockPopCtx);
    popCtrl.toggle(null);
    popCtrl.toggle(null);
    assert.equal(syncPartialCalls, 0, 'ScenePopover toggle must not call syncPartial({})');
    assert.deepEqual(refreshed, ['footerHud', 'footerHud']);

    let palClose = null;
    let palCtrl = null;
    const palMod = stageUi.createCommandPaletteModule((c) => { palCtrl = c; });
    palMod.mount({
      ...mockPopCtx,
      bridge: {},
      floating: { register: (e) => { palClose = e.onClose; return () => {}; }, open() {}, close() { palClose?.(); }, closeAll() {}, hasOpenModal: () => false },
    });
    t.after(() => { palMod.dispose(); popMod.dispose(); restoreDoc(); });
    palCtrl.toggle();
    palCtrl.toggle();
    assert.equal(syncPartialCalls, 0, 'CommandPalette toggle must not call syncPartial({})');
    assert.deepEqual(refreshed.slice(-2), ['sidebarNav', 'sidebarNav']);
  });

  it('P1-7: Footer HUD uses flex .oasis-hud-sep, integer 15px/14px DualQuotaRing without blur, and non-colliding 7d pace tick', (t) => {
    assert.doesNotMatch(stageUi.HUD_CSS, /::before/, 'Footer HUD CSS removes ::before pseudo-separators');
    assert.match(stageUi.HUD_CSS, /\.oasis-hud-sep\s*\{/);
    assert.doesNotMatch(stageUi.HUD_CSS, /drop-shadow/, 'DualQuotaRing drops subpixel blur filter');
    assert.match(stageUi.HUD_CSS, /\.oasis-hud-group\[data-compact="1"\] \.oasis-ring\{width:14px;height:14px\}/);
    assert.match(stageUi.HUD_CSS, /\.oasis-pace-tick\{[^}]*stroke-width:1\.25/);

    const ringNodes = collectVnodes(footerViews.DualQuotaRing({
      quota: {
        source: 'agy-cli', fetchedAt: Date.now(),
        primary5h: { id: '5h', window: '5h', remainingFraction: 0.7 },
        primary7d: { id: '7d', window: '7d', remainingFraction: 0.5, paceExpectedFraction: 0.25 },
      },
    }));
    const svg = ringNodes.find((n) => n.type === 'svg');
    assert.equal(svg.props.width, '15');
    assert.equal(svg.props.height, '15');
    const tick = ringNodes.find((n) => n.props.class === 'oasis-pace-tick');
    const r1 = Math.hypot(Number(tick.props.x1) - 8, Number(tick.props.y1) - 8);
    const r2 = Math.hypot(Number(tick.props.x2) - 8, Number(tick.props.y2) - 8);
    assert.ok(Math.abs(r1 - 2.0) < 0.05, `Inner pace tick r=${r1} should be 2.0`);
    assert.ok(Math.abs(r2 - 4.4) < 0.05, `Outer pace tick r=${r2} should be 4.4 (clears outer 5h ring r=5.25)`);

    // Render Footer HUD and verify flex .oasis-hud-sep placement between semantic groups
    const restoreDoc = installDocument();
    patchStageDoc();
    const toolbar = Object.assign(new StageEl('div'), {
      isConnected: true,
      getBoundingClientRect: () => ({ width: 1100, height: 32, top: 700, left: 0, right: 1100, bottom: 732 }),
    });
    const host = Object.assign(new StageEl('div'), { isConnected: true });
    const container = new StageEl('div');
    const cfg = protocol.createDefaultOasisConfig('studio');
    Object.assign(cfg.telemetry, { hudShowCtx: true, hudShowCache: true, hudShowQuota: true, hudShowSpeed: true, hudShowExportMd: true, hudShowMarketTicker: true });
    const st = {
      config: cfg,
      activeConversation: { conversationId: 'c1', context: { usagePct: 40, totalTokens: 4000, maxTokens: 10000 }, totalInputTokens: 100, totalCacheReadTokens: 80, cacheHitRate: 0.8, avgDecodeTps: 60 },
      quota: { source: 'agy-cli', fetchedAt: Date.now(), primary5h: { id: '5h', window: '5h', remainingFraction: 0.8 }, primary7d: { id: '7d', window: '7d', remainingFraction: 0.6 } },
      market: { items: [{ symbol: 'AAPL', label: 'AAPL', price: 210, changePct: 1.2 }] },
    };
    const hud = stageUi.createFooterHudModule();
    hud.mount({
      doc: document, win: { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} },
      floating: { register: () => () => {}, open() {}, close() {} },
      anchors: {
        findComposerBottomToolbar: () => toolbar,
        mountShadowHost: (_id, p) => { p.appendChild(host); return { id: _id, host, container, dispose() {} }; },
      },
      getState: () => st, isDark: () => false, t: (k) => k, isPopoverOpen: () => false, setRingSpotlight() {},
    });
    t.after(() => { hud.dispose(); restoreDoc(); });
    const grp = container.by('class', 'oasis-hud-group');
    const classes = grp.childNodes.map((n) => n.getAttribute?.('class') || '');
    const sepIndices = classes.map((c, i) => (c === 'oasis-hud-sep' ? i : -1)).filter((i) => i >= 0);
    assert.equal(sepIndices.length, 3, 'Renders 3 semantic group separators: [ctx cache] | [quota speed] | [market] | [export]');
    assert.notEqual(classes[0], 'oasis-hud-sep');
    assert.notEqual(classes.at(-1), 'oasis-hud-sep');
    for (let i = 1; i < sepIndices.length; i++) assert.ok(sepIndices[i] - sepIndices[i - 1] > 1, 'Never renders adjacent separators');
  });

  it('P1-8: PerimeterRing auto-returns from typing to idle after 1.4s, computes analytical top-edge glint, localizes label, tints Light core & dims under active beam', async (t) => {
    const restoreDoc = installDocument();
    patchStageDoc();
    t.after(restoreDoc);
    const ring = new sensory.PerimeterRingController(document, 'test-pr');
    t.after(() => ring.dispose());

    // Analytical glint stays strictly on top straight edge for both wide and tall composers
    for (const geom of [{ x: 1, y: 1, w: 620, h: 52, r: 14 }, { x: 1, y: 1, w: 320, h: 280, r: 16 }]) {
      for (const xr of [0.05, 0.5, 0.95]) {
        const pct = sensory.computeTopEdgeGlintPct(geom, xr);
        const pt = sensory.pointOnRoundedRect(geom, pct);
        assert.ok(Math.abs(pt.y - geom.y) < 1e-6, `glint at xRatio=${xr} on ${geom.w}x${geom.h} must stay on top edge (y=${pt.y})`);
      }
    }

    // Localized contextLabel & Light-mode tinted comet core
    ring.resize(320, 220, 16, false);
    ring.update({ pct: 35, usedLabel: '35K', limitLabel: '100K', contextLabel: '上下文', themeSlug: 'mist', isDark: false, accentHex: '#2563EB', mood: 'idle' });
    const badge = ring.element.by('class', 'oasis-pr-spotbadge');
    assert.equal(badge.textContent, '上下文 35% (35K / 100K)');
    const lightCore = ring.element.style.getPropertyValue('--oasis-comet-core');
    assert.ok(lightCore && lightCore.toLowerCase() !== '#ffffff' && lightCore.toLowerCase() !== '#fff', `Light comet core must be tinted, got ${lightCore}`);

    ring.update({ pct: 35, usedLabel: '35K', limitLabel: '100K', contextLabel: 'Context', themeSlug: 'obsidian', isDark: true, accentHex: '#6FD8B6', mood: 'idle' });
    const darkCore = ring.element.style.getPropertyValue('--oasis-comet-core');
    assert.match(darkCore, /^rgba\(\d+,\d+,\d+,0\.92\)$/, `Dark comet core uses pearl theme tint, got ${darkCore}`);
    // Native waiting mood (no beamStops) switches to warm amber instead of cyan/green hue shift
    const nativeWait = sensory.resolvePerimeterStops('atelier', true, 40, '#64b0cd', 'waiting');
    assert.equal(nativeWait.c1, '#E8A849');
    const beamStyle = sensory.buildSidebarBeamStylesheet();
    assert.match(beamStyle, /\.oasis-sb-orbit-ring\{[^}]*transform:translate3d\(-50%,-50%,0\)/);
    assert.ok(beamStyle.includes('html[data-oasis-sb-palette="oasis"][data-oasis-sb-scheme="light"]:not([data-oasis-theme])'));

    // pulse() sets typing and returns to idle after 1.4s
    const origSetTimeout = globalThis.setTimeout;
    const origClearTimeout = globalThis.clearTimeout;
    const scheduled = [];
    let tid = 1;
    globalThis.setTimeout = (fn, ms) => { const id = tid++; scheduled.push({ id, fn, ms, cleared: false }); return id; };
    globalThis.clearTimeout = (id) => { const item = scheduled.find((s) => s.id === id); if (item) item.cleared = true; };
    try {
      ring.pulse(0.8);
      assert.equal(ring.element.getAttribute('data-mood'), 'typing');
      assert.equal(scheduled.at(-1).ms, sensory.PERIMETER_TYPING_IDLE_MS);
      const firstId = scheduled.at(-1).id;
      ring.pulse(0.2);
      assert.equal(scheduled.find((s) => s.id === firstId).cleared, true, 'Subsequent pulse cancels previous 1.4s timer');
      scheduled.at(-1).fn();
      assert.equal(ring.element.getAttribute('data-mood'), 'idle', 'Returns to idle after 1.4s');
    } finally {
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
    }

    // Beam overlap yield rule in STAGE_OVERLAY_CSS (yields cleanly to beam unless Spotlight is active)
    assert.match(stageUi.STAGE_OVERLAY_CSS, /\.oasis-stage-shell\[data-beam-active="1"\] \.oasis-ring-wrap\{opacity:0\}/);
    assert.match(stageUi.STAGE_OVERLAY_CSS, /\.oasis-stage-shell\[data-beam-active="1"\] \.oasis-ring-wrap:has\(\[data-spotlight="1"\]\)\{opacity:1\}/);
  });

  it('P1-9: resyncs DPR on display change, honors fpsCap:60 cadence, tightens borderless top fade to 4%, and hardens macOS Companion Swift', (t) => {
    const origWin = globalThis.window;
    let dpr = 2;
    const frames = new Map();
    let seq = 0;
    const fakeWin = {
      get devicePixelRatio() { return dpr; },
      requestAnimationFrame(cb) { frames.set(++seq, cb); return seq; },
      cancelAnimationFrame(id) { frames.delete(id); },
      addEventListener() {}, removeEventListener() {},
    };
    globalThis.window = fakeWin;
    t.after(() => {
      if (origWin === undefined) delete globalThis.window;
      else globalThis.window = origWin;
    });

    // 1. PianoVisualizerEngine DPR resync in drawFrame() + fpsCap: 60 cadence
    const rec = makeCanvas2dRecorder();
    const canvas = {
      width: 0, height: 0, style: {}, parentElement: { getBoundingClientRect: () => ({ width: 400 }) },
      getContext: () => rec.ctx, getBoundingClientRect: () => ({ width: 400, height: 56, top: 0, left: 0 }),
      addEventListener() {}, removeEventListener() {},
    };
    const doc = { hidden: false, hasFocus: () => true, addEventListener() {}, removeEventListener() {} };
    const clock = new sensory.OasisMotionClock({ fpsCap: 60, doc, win: fakeWin });
    const eng = new sensory.PianoVisualizerEngine(clock, 'test-dpr');
    t.after(() => { eng.detach(); clock.dispose(); });
    eng.attach(canvas);
    eng.updateConfig({ mode: 'band', isDark: true, accentHex: '#6FD8B6' });
    assert.equal(canvas.width, 800);
    assert.equal(canvas.height, sensory.BAND_HEIGHT * 2);

    // Move to 1x external display without calling syncSize()
    dpr = 1;
    eng.drawFrame();
    assert.equal(canvas.width, 400, 'drawFrame() automatically resyncs canvas.width on DPR change');
    assert.equal(canvas.height, sensory.BAND_HEIGHT, 'drawFrame() automatically resyncs canvas.height on DPR change');

    // fpsCap: 60 advances on 16.7ms frame (not skipped by hardcoded >= 24ms)
    eng.pulse({ kind: 'key', midi: 64 }, 1000);
    const drawsBefore = rec.stats().drawCalls;
    const [[fid, fn]] = frames;
    frames.delete(fid);
    fn(1017);
    assert.ok(rec.stats().drawCalls > drawsBefore, 'fpsCap: 60 renders 17ms frame without skipping');

    // 2. ProgressOrbEngine DPR resync in drawNow()
    dpr = 2;
    const orbCanvas = { width: 0, height: 0, style: {}, getContext: () => rec.ctx };
    const orb = new sensory.ProgressOrbEngine(clock, 'test-orb-dpr');
    t.after(() => orb.detach());
    orb.attach(orbCanvas, 38, true);
    assert.equal(orbCanvas.width, 76);
    dpr = 1;
    orb.setMode('working', { isDark: true });
    orb.step(0.016);
    assert.equal(orbCanvas.width, 38, 'ProgressOrbEngine resyncs backing-store canvas when DPR changes');

    // 3. Borderless top fade tightened to 0%..4%
    assert.match(stageUi.STAGE_OVERLAY_CSS, /linear-gradient\(to bottom,transparent 0%,#000 4%,#000 100%\)/);
    assert.doesNotMatch(stageUi.STAGE_OVERLAY_CSS, /linear-gradient\(to bottom,transparent 0%,#000 10%,#000 100%\)/);

    // 4. macOS Companion Swift fixes: clear needsEngineRestart AFTER eng.start(), measure CJK pill width via NSAttributedString
    const swiftSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisAudioCompanion.swift'), 'utf8');
    const startIdx = swiftSrc.indexOf('try? eng.start()');
    const resetIdx = swiftSrc.indexOf('needsEngineRestart = false', startIdx);
    assert.ok(startIdx > 0 && resetIdx > startIdx, 'needsEngineRestart = false must execute AFTER eng.start() succeeds');
    assert.doesNotMatch(swiftSrc, /label\.count\)\)\)\s*\*\s*6\.8/, 'Must not estimate CJK pill width via label.count * 6.8');
    assert.match(swiftSrc, /NSAttributedString\(string:\s*pillLabel[\s\S]*?\.size\(\)\.width/, 'Measures pill width via NSAttributedString.size().width');
  });
});
