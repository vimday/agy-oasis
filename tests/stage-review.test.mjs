import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { h, render, createDefaultSnapshot, createOasisI18n, OasisApp } = await loadStudio();
const i18n = createOasisI18n('en');
const translated = (key) => i18n.tOasis(key);

function stage(t, transport = {}, setup = () => {}) {
  const restore = installDocument();
  document.createElement = (tag) => Object.assign(new TestElement(tag), {
    clientWidth: 224, onpointerdown: null, onpointerup: null, onpointercancel: null,
  });
  document.createElementNS = (_, tag) => document.createElement(tag);
  const root = new TestElement('div');
  const snapshot = createDefaultSnapshot();
  snapshot.language = 'en';
  setup(snapshot);
  render(h(OasisApp, { layoutMode: 'full', initialSection: 'stage', transport, externalSnapshot: snapshot }), root);
  t.after(() => { render(null, root); restore(); });
  return root;
}

async function instrument(root) {
  for (let i = 0; i < 100; i++) {
    const keyboard = root.by('class', 'oasis-stage-keys');
    if (keyboard) return keyboard;
    await delay(10);
  }
  assert.fail('The 224px stage did not render the two octave keyboard');
}

test('compact piano offers 24 distinct pitches and supports pointer slides without a second click strike', async (t) => {
  const pitches = [];
  const root = stage(t, {
    async callRpc(method, payload) {
      assert.equal(method, 'sensory.pianoNotes');
      pitches.push(...payload.notes.map(([pitch]) => pitch));
      return { ok: true };
    },
  }, (s) => { s.muted = false; s.voice = 'grand'; s.sensory.pianoMode = 'piano'; s.sensory.nativeAudioAvailable = true; });
  const kb = await instrument(root);
  const keys = kb.all((el) => el.tagName === 'button');
  assert.equal(new Set(keys.map((el) => el.getAttribute('aria-label'))).size, 24);
  const c = kb.by('aria-label', 'C4');
  const sharp = kb.by('aria-label', 'C♯4');
  const focus = [];
  kb.querySelectorAll = () => keys;
  for (const key of keys) {
    key.parentElement = kb;
    key.focus = () => focus.push(key.getAttribute('aria-label'));
  }
  await c.fire('keydown', { key: 'ArrowRight' });
  await sharp.fire('keydown', { key: 'ArrowDown' });
  await sharp.fire('keydown', { key: 'Home', isComposing: true });
  assert.deepEqual(focus, ['C♯4', 'C♯5']);
  assert.deepEqual(pitches, []);
  await c.fire('pointerdown', { button: 0, pointerId: 1 });
  await sharp.fire('pointerenter', { buttons: 1, pointerId: 1 });
  await kb.fire('pointerup');
  await sharp.fire('click', { detail: 1 });
  await kb.by('aria-label', 'B5').fire('click', { detail: 0 });
  assert.deepEqual(pitches, [60, 61, 83]);
});

test('zero volume keeps preview visual only, and switching tracks stops it', async (t) => {
  const writes = [];
  const root = stage(t, { updateSettings: async (patch) => writes.push(patch), callRpc: async () => writes.push('audio') },
    (s) => { s.voice = 'grand'; s.muted = false; s.sensory.pianoMode = 'piano'; s.sensory.nativeAudioAvailable = true; s.sensory.volume = 0; });
  await instrument(root);
  const play = root.by('class', 'oasis-btn primary oasis-stage-listen');
  assert.equal(play.textContent, translated('oasis.recap.preview'));
  await play.fire('click');
  assert.equal(play.textContent, translated('oasis.piano.stopPreview'));
  const track = root.by('class', 'oasis-stage-track').all((el) => el.tagName === 'select')[0];
  track.value = 'minuet';
  await track.fire('change');
  assert.equal(play.textContent, translated('oasis.recap.preview'));
  assert.deepEqual(writes, [{ pianoMelodyTrack: 'minuet' }]);
});

test('a sound toggle queued after a new voice respects the acknowledged voice', async (t) => {
  const writes = [];
  let finish;
  const root = stage(t, {
    updateSettings(patch) {
      writes.push(patch);
      if (writes.length === 1) return new Promise((done) => { finish = done; });
    },
  }, (s) => { s.muted = true; });
  const voice = root.all((el) => el.tagName === 'select' && el.all((opt) => opt.value === 'kalimba').length)[0];
  voice.value = 'kalimba';
  await voice.fire('change');
  const unmute = root.all((el) => el.tagName === 'button' && el.textContent === translated('oasis.audio.unmute'))[0];
  await unmute.fire('click');
  finish({ ok: true });
  await new Promise(setImmediate);
  assert.deepEqual(writes, [{ voice: 'kalimba' }, { muted: false }]);
});
