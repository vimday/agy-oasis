import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { TestElement } from './_studio-dom.mjs';

const { createDefaultOasisConfig } = await loadWorkspaceModule('protocol');
const { createComposerStageModule } = await loadWorkspaceModule('stage-ui', 'modules/composer-stage');
const { awaitingSound, writeStageSettings } = await loadWorkspaceModule('stage-ui', 'state-helpers');
const { OasisAudioEngine, OasisMotionClock } = await loadWorkspaceModule('sensory-engine');

function fakeAudio(t) {
  const contexts = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const original = globalThis.AudioContext;
  t.after(() => {
    if (original === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = original;
  });
  class Node {
    connect() {}
    disconnect() {}
    frequency = {};
    Q = {};
    gain = {
      events: [],
      cancelScheduledValues() { this.events = []; },
      setValueAtTime(value) { this.value = value; },
      linearRampToValueAtTime(value) { this.events.push(['ramp', value]); },
      setTargetAtTime(value) { this.events.push(['target', value]); },
    };
  }
  globalThis.AudioContext = class {
    state = 'running';
    sampleRate = 8000;
    activeSources = 0;
    constructor() { contexts.push(this); }
    createGain() { return this.master ??= new Node(); }
    createBuffer(_, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBiquadFilter() { return new Node(); }
    createBufferSource() {
      return Object.assign(new Node(), { start: () => this.activeSources++, stop: () => this.activeSources-- });
    }
    async close() { this.state = 'closed'; }
    async suspend() { this.state = 'suspended'; }
    async resume() { this.state = 'running'; }
  };
  return contexts;
}

for (const timbre of ['off', 'native-grand']) {
  test('disposing a stage with ' + timbre + ' piano also stops ambient playback', (t) => {
    const contexts = fakeAudio(t);
    const audio = new OasisAudioEngine({ timbre, nativeRelay() {}, ambientMode: 'brown-noise' });
    audio.unlock();
    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].activeSources, 1);
    audio.dispose();
    audio.dispose();
    assert.equal(contexts[0].activeSources, 0);
    assert.equal(contexts[0].state, 'closed');
  });
}

test('frequent stage sync cannot postpone mute or override a rapid unmute', (t) => {
  const contexts = fakeAudio(t);
  const audio = new OasisAudioEngine({ timbre: 'felt', ambientMode: 'brown-noise' });
  t.after(() => audio.dispose());
  audio.unlock();
  const [ambient, piano] = contexts;
  audio.updateConfig({ muted: true });
  t.mock.timers.tick(20);
  audio.updateConfig({ muted: true });
  t.mock.timers.tick(15);
  assert.equal(piano.state, 'suspended');
  audio.updateConfig({ muted: false });
  for (let i = 0; i < 10; i++) audio.unlock();
  assert.deepEqual(ambient.master.gain.events, [['target', 0.28 * 0.24]]);
  for (let i = 0; i < 3; i++) {
    audio.updateConfig({ muted: true });
    t.mock.timers.tick(50);
  }
  assert.equal(ambient.activeSources, 0);
  assert.equal(ambient.state, 'suspended');
});

test('an incomplete audio backend releases its context and allows a later retry', (t) => {
  const contexts = fakeAudio(t);
  const audio = new OasisAudioEngine({ ambientMode: 'brown-noise' });
  t.after(() => audio.dispose());
  const proto = globalThis.AudioContext.prototype;
  const createFilter = proto.createBiquadFilter;
  proto.createBiquadFilter = undefined;
  assert.doesNotThrow(() => audio.unlock());
  assert.equal(contexts[0].state, 'closed');
  proto.createBiquadFilter = createFilter;
  audio.unlock();
  assert.equal(contexts[1].activeSources, 1);
});

test('ambient only stage unlocks without advancing the score, pauses on hide and respects mirroring', (t) => {
  const contexts = fakeAudio(t);
  class Element extends TestElement {
    append(...nodes) { for (const node of nodes) this.appendChild(node); }
    getBoundingClientRect() { return { width: 420, height: 96, top: 0, left: 0, right: 420 }; }
  }
  const doc = Object.assign(new Element('document'), {
    createElement: (tag) => new Element(tag), createElementNS: (_, tag) => new Element(tag),
  });
  const card = Object.assign(new Element('div'), { isConnected: true, closest: () => card });
  const config = createDefaultOasisConfig('stage');
  Object.assign(config.sensory, {
    muted: false, acousticEngine: 'off', volume: 0, entityMode: 'off', pianoMode: 'off',
    ambientSoundscape: 'brown-noise', ambientVolume: 0, autoMuteOnMirror: true,
  });
  Object.assign(config.theme, { borderBeamEnabled: false, perimeterRingEnabled: false });
  const state = { config };
  const stage = createComposerStageModule();
  assert.equal(stage.shouldEnable(state), false);
  config.sensory.ambientVolume = 0.3;
  assert.equal(stage.shouldEnable(state), true);
  const clock = new OasisMotionClock({ doc });
  t.after(() => { stage.dispose(); clock.dispose(); });
  const ctx = {
    doc, clock, win: { getComputedStyle: () => ({}) }, isDark: () => false, getState: () => state,
    anchors: {
      findComposerCard: () => card, findUnclippedOverlayHost: () => card, detectComposerTopObstruction: () => false,
      mountShadowHost: () => ({ host: Object.assign(new Element('div'), { isConnected: true }), container: new Element('div'), dispose() {} }),
    },
    bridge: {}, dispatchPulse() { assert.fail('ambient unlock must not advance the melody'); },
  };
  stage.mount(ctx);
  assert.equal(contexts.length, 0);
  doc.listeners.get('keydown')({ target: card, key: 'a', code: 'KeyA' });
  assert.equal(contexts[0].activeSources, 1);
  doc.hidden = true;
  doc.listeners.get('visibilitychange')();
  t.mock.timers.tick(160);
  assert.equal(contexts[0].state, 'suspended');
  state.isScreenMirrored = true;
  doc.hidden = false;
  doc.listeners.get('visibilitychange')();
  assert.equal(contexts[0].activeSources, 0);
  state.isScreenMirrored = false;
  stage.update(ctx);
  assert.equal(contexts[0].activeSources, 1);
  assert.equal(contexts.length, 1);
});

test('ambient stays silent until the host accepts the setting and rolls back on rejection', async () => {
  const config = createDefaultOasisConfig('stage');
  Object.assign(config.sensory, { muted: false, acousticEngine: 'off' });
  const state = { config };
  const ctx = { getState: () => state, syncPartial: (patch) => Object.assign(state, patch) };
  const patch = { sensory: { ambientSoundscape: 'brown-noise' } };
  const failed = writeStageSettings(ctx, patch, async () => { throw new Error('rejected'); });
  assert.equal(awaitingSound(ctx, 'ambient'), true);
  assert.equal(awaitingSound(ctx), false);
  await assert.rejects(failed, /rejected/);
  assert.equal(state.config.sensory.ambientSoundscape, 'off');
  const saved = writeStageSettings(ctx, patch, async () => ({ ok: true }));
  assert.equal(awaitingSound(ctx, 'ambient'), true);
  assert.equal(awaitingSound(ctx), false);
  await saved;
  assert.equal(awaitingSound(ctx, 'ambient'), false);
});

test('an in-flight piano change leaves ambient audio enabled and native controls show the live volume', async () => {
  const { buildFallbackSnapshot, resolveNativeSnapshot } = await loadWorkspaceModule('stage-ui', 'modules/native-page-state');
  const config = createDefaultOasisConfig('stage');
  Object.assign(config.sensory, { muted: false, acousticEngine: 'off', volume: 0.5 });
  const state = { config };
  const ctx = {
    getState: () => state, syncPartial: (patch) => Object.assign(state, patch),
    isDark: () => false, doc: { documentElement: { lang: 'en' } },
  };
  const stale = buildFallbackSnapshot(ctx);
  Object.assign(config.sensory, { ambientSoundscape: 'rain-window', ambientVolume: 0.6 });
  const pending = writeStageSettings(ctx, { sensory: { acousticEngine: 'felt' } }, async () => ({ ok: true }));
  assert.equal(awaitingSound(ctx), true);
  assert.equal(awaitingSound(ctx, 'ambient'), false);
  const live = resolveNativeSnapshot(ctx, stale, false, stale);
  assert.equal(live.sensory.ambientSoundscape, 'rain-window');
  assert.equal(live.sensory.ambientVolume, 0.6);
  await pending;
});
