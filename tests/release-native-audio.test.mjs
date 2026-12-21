import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule as load } from './_helpers.mjs';

const { createDefaultOasisConfig } = await load('protocol');
const { NativeAudioCompanionBridge } = await load('daemon', 'audio-bridge');
const { registerThemeSensoryPacksRpcs } = await load('daemon', 'rpc/theme-sensory-packs-rpc');
const { dispatchCompanionActions } = await load('daemon', 'hook-companion-dispatch');

function grand() {
  const config = createDefaultOasisConfig('stage');
  Object.assign(config.sensory, { nativeAudioBridge: true, acousticEngine: 'native-grand', volume: 0.5 });
  return config;
}

test('RPCs and hook sounds honor quiet settings even when a client sends a stale positive volume', () => {
  const config = grand();
  const commands = [];
  let mirrored = false;
  const deps = {
    settings: { getConfig: () => config },
    audioBridge: {
      isAvailable: () => true, isScreenMirrored: () => mirrored,
      send(command) { commands.push(command.cmd); return true; },
    },
  };
  const rpc = {};
  registerThemeSensoryPacksRpcs({ register(method, { handler }) { rpc[method] = handler; } }, deps);
  function play() {
    commands.length = 0;
    assert.deepEqual(rpc['sensory.playNote']({ midi: 60, velocity: 0.8, durationMs: 160 }), { ok: true });
    assert.deepEqual(rpc['sensory.pianoNotes']({ notes: [[64, 90, 0, 120]], volume: 0.9 }), { ok: true });
    assert.deepEqual(rpc['sensory.triggerChime']({ slot: 'error' }), { ok: true });
    dispatchCompanionActions(deps, [
      { action: { type: 'pianoArpeggio', notes: [60, 64, 67] } },
      { action: { type: 'chime' } },
      { action: { type: 'notify', title: 'Ready', body: 'Done' } },
    ], { orbMode: 'done' });
    return commands;
  }
  const audible = [...Array(5).fill('pianoNotes'), 'notify'];
  assert.deepEqual(play(), audible);
  commands.length = 0;
  assert.deepEqual(rpc['sensory.pianoNotes']({ notes: [[64, 90, 0, 120]], volume: 0 }), { ok: true });
  assert.deepEqual(commands, []);
  for (const patch of [{ muted: true }, { volume: 0 }, { acousticEngine: 'off' }]) {
    config.sensory = { ...grand().sensory, ...patch };
    assert.deepEqual(play(), ['notify']);
  }
  config.sensory = grand().sensory;
  mirrored = true;
  assert.deepEqual(play(), ['notify']);
  config.sensory.autoMuteOnMirror = false;
  assert.deepEqual(play(), audible);
});

test('a quiet transition stops sustained and delayed notes once without starting a companion', async (t) => {
  const bridge = new NativeAudioCompanionBridge();
  t.mock.method(bridge, 'isAvailable', () => true);
  const send = t.mock.method(bridge, 'send');
  const start = t.mock.method(bridge, 'ensureRunning', () => assert.fail('unexpected launch'));
  const { sensory } = grand();
  bridge.syncPlayback(sensory);
  bridge.syncPlayback({ ...sensory, volume: 0 });
  bridge.syncPlayback({ ...sensory, muted: true });
  assert.equal(send.mock.callCount(), 1);
  bridge.syncPlayback(sensory);
  t.mock.method(bridge, 'request', async () => ({ ok: true, mirrored: true }));
  await bridge.probe();
  await bridge.queryScreenMirrorStatus();
  assert.equal(send.mock.callCount(), 2);
  bridge.syncPlayback({ ...sensory, autoMuteOnMirror: false });
  bridge.syncPlayback(sensory);
  assert.deepEqual(send.mock.calls.map(call => call.arguments[0]), Array(3).fill({ cmd: 'stopAudio' }));
  assert.equal(start.mock.callCount(), 0);
});
