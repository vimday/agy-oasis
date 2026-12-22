import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { TestElement } from './_studio-dom.mjs';

const { createDefaultOasisConfig } = await loadWorkspaceModule('protocol');
const { createComposerStageModule } = await loadWorkspaceModule('stage-ui', 'modules/composer-stage');
const { OasisAudioEngine, OasisMotionClock } = await loadWorkspaceModule('sensory-engine');

test('zero volume suppresses native chords and the next audible melody step plays immediately', (t) => {
  const sent = [];
  const engine = new OasisAudioEngine({ timbre: 'native-grand', volume: 0, nativeRelay: (p) => sent.push(p) });
  t.after(() => engine.dispose());
  const step = { kind: 'melodyStep', notes: [{ midi: 60 }], bypassQuantize: true };
  engine.triggerPulse({ kind: 'previewChord' });
  engine.triggerPulse(step, 'piano', 0.5, 100);
  assert.deepEqual(sent, []);
  engine.updateConfig({ volume: 0.4 });
  engine.triggerPulse(step, 'piano', 0.5, 101);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].volume, 0.4);
  engine.updateConfig({ volume: 0 });
  engine.triggerPulse({ kind: 'send' });
  assert.equal(sent.length, 1);
});

test('the composer keeps advancing silent visual beats without opening Web Audio', (t) => {
  t.mock.method(performance, 'now', () => 1000);
  let contexts = 0;
  const original = globalThis.AudioContext;
  globalThis.AudioContext = class { constructor() { contexts++; } };
  t.after(() => {
    if (original === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = original;
  });
  class Element extends TestElement {
    append(...nodes) { for (const node of nodes) this.appendChild(node); }
    getBoundingClientRect() { return { width: 420, height: 96, top: 0, left: 0, right: 420 }; }
  }
  const doc = Object.assign(new Element('document'), {
    createElement: (tag) => new Element(tag), createElementNS: (_, tag) => new Element(tag),
  });
  const card = Object.assign(new Element('div'), { isConnected: true, closest: () => card });
  const config = createDefaultOasisConfig('stage');
  Object.assign(config.sensory, { muted: false, acousticEngine: 'felt', volume: 0, entityMode: 'off', pianoMode: 'off' });
  Object.assign(config.theme, { borderBeamEnabled: false, perimeterRingEnabled: false });
  const state = { config };
  let preview;
  const stage = createComposerStageModule((controller) => { preview = controller; });
  assert.equal(stage.shouldEnable(state), false);
  config.sensory.pianoMode = 'band';
  assert.equal(stage.shouldEnable(state), true);
  const clock = new OasisMotionClock({ doc });
  t.after(() => { stage.dispose(); clock.dispose(); });
  const pulses = [], relayed = [];
  const ctx = {
    doc, clock, win: { getComputedStyle: () => ({}) }, isDark: () => false, getState: () => state,
    anchors: {
      findComposerCard: () => card, findUnclippedOverlayHost: () => card, detectComposerTopObstruction: () => false,
      mountShadowHost: () => ({ host: new Element('div'), container: new Element('div'), dispose() {} }),
    },
    bridge: { nativeAudioRelay: (event) => relayed.push(event) },
    dispatchPulse(event) { pulses.push(event.kind); stage.onPulse(event, ctx); }, dispatchTypingColumn() {},
  };
  stage.mount(ctx);
  const type = () => doc.listeners.get('keydown')({ target: card, code: 'KeyA', key: 'a' });
  type();
  assert.equal(contexts, 0);
  Object.assign(config.sensory, { acousticEngine: 'native-grand', nativeAudioBridge: true });
  stage.update(ctx);
  type();
  assert.deepEqual(relayed, []);
  config.sensory.volume = 0.5;
  stage.update(ctx);
  type();
  assert.equal(relayed.length, 1);
  assert.deepEqual(pulses, ['melodyStep', 'melodyStep', 'melodyStep']);
  assert.equal(preview.getProgress().step, 3);
});

test('composerStage retargets Band motion clock when onCardResize delivers a swapped card before onRemountCheck', (t) => {
  const frames = new Map();
  let seq = 0, drawCalls = 0;
  const gradient = { addColorStop() {} };
  const fake2d = new Proxy({
    clearRect() { drawCalls++; },
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    measureText: (s) => ({ width: s.length * 6 }),
  }, { get(target, key) { return target[key] ?? (() => {}); } });

  class StageEl extends TestElement {
    isConnected = true;
    append(...nodes) { for (const node of nodes) this.appendChild(node); }
    getContext(kind) { return kind === '2d' ? fake2d : null; }
    getBoundingClientRect() { return { width: 520, height: 96, top: 640, left: 200, bottom: 736, right: 720 }; }
  }
  const doc = Object.assign(new StageEl('document'), {
    hidden: false, hasFocus: () => true,
    createElement: (tag) => new StageEl(tag), createElementNS: (_, tag) => new StageEl(tag),
  });
  const win = {
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 2,
    getComputedStyle: () => ({ borderTopLeftRadius: '16px', position: 'relative' }),
    requestAnimationFrame(cb) { frames.set(++seq, cb); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); },
    addEventListener() {}, removeEventListener() {},
  };

  let activeCard = new StageEl('div');
  const hostEl = new StageEl('div');
  const config = createDefaultOasisConfig('studio');
  Object.assign(config.sensory, { pianoMode: 'band', entityMode: 'off', muted: true });
  Object.assign(config.theme, { borderBeamEnabled: false, perimeterRingEnabled: false });
  const state = { config, activeConversation: { isActive: true, orbMode: 'working', context: { usagePct: 42 } } };

  const clock = new OasisMotionClock({ doc, win });
  const stage = createComposerStageModule();
  t.after(() => { stage.dispose(); clock.dispose(); });
  const ctx = {
    doc, win, clock, isDark: () => true, getState: () => state, getLocale: () => 'en',
    anchors: {
      findComposerCard: () => activeCard, findUnclippedOverlayHost: () => activeCard,
      detectComposerTopObstruction: () => false,
      mountShadowHost: () => ({ host: hostEl, container: new StageEl('div'), dispose() {} }),
    },
    bridge: {}, dispatchPulse() {}, dispatchTypingColumn() {},
  };

  stage.mount(ctx);
  assert.equal(clock.isRunning(), true, 'Vibe Band starts animating when AI is working');

  // Reproduce ResizeObserver firing onCardResize(cardB) BEFORE MutationObserver's onRemountCheck!
  const oldCard = activeCard;
  oldCard.isConnected = false;
  const newCard = new StageEl('div');
  activeCard = newCard;
  stage.onCardResize(newCard, ctx);
  stage.onRemountCheck(ctx);

  assert.equal(clock.isRunning(), true, 'Vibe Band must stay running after card swap via onCardResize');
  const beforeDraws = drawCalls;
  const [[id1, fn1]] = frames;
  frames.delete(id1);
  fn1(performance.now() + 40);
  assert.ok(drawCalls > beforeDraws, 'Vibe Band must keep rendering frames on swapped card instead of freezing');
  assert.equal(clock.isRunning(), true);
});
