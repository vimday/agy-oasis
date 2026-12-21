import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { h, render, createDefaultSnapshot, createOasisI18n, OasisApp } = await loadStudio();
const i18n = createOasisI18n('en');
const tick = () => new Promise(setImmediate);

function mount(t, overrides = {}) {
  const restore = installDocument();
  document.createElementNS = (_, tag) => Object.assign(new TestElement(tag), { clientWidth: 224 });
  const root = new TestElement('div');
  const notes = [], requests = [];
  const send = (payload) => {
    const request = Promise.withResolvers();
    requests.push({ payload, ...request });
    return request.promise;
  };
  const initial = createDefaultSnapshot();
  const snapshot = { ...initial, language: 'en', ...overrides, sensory: { ...initial.sensory, ...overrides.sensory } };
  const api = { setScene: send, updateSettings: send, callRpc: async (_, data) => { notes.push(data); return { ok: true }; } };
  const refresh = (data, transport = api) => {
    render(h(OasisApp, { layoutMode: 'full', initialSection: 'stage', externalSnapshot: data, transport }), root);
    return tick();
  };
  refresh(snapshot);
  t.after(() => { render(null, root); restore(); });
  const scene = (id) => root.by('data-scene', id);
  const stage = () => root.by('data-section', 'stage').by('class', 'oasis-col oasis-stage-controls');
  const pressed = () => ['zen', 'studio', 'stage'].find((id) => scene(id)?.getAttribute('aria-pressed') === 'true');
  const sound = (key) => root.all((node) => node.tagName === 'button' && node.textContent === i18n.tOasis('oasis.audio.' + key))[0];
  const page = (id) => root.by('data-page', id).fire('click');
  const finish = async (i, ok = true) => { requests[i].resolve({ ok }); await tick(); };
  return { root, requests, notes, scene, stage, pressed, sound, page, finish, refresh, snapshot };
}

test('a delayed scene selection paints immediately and switching back keeps the last click', async (t) => {
  const { scene, stage, pressed, requests, finish } = mount(t);
  await scene('zen').fire('click');
  assert.equal(pressed(), 'zen');
  assert.equal(stage().getAttribute('aria-busy'), 'true');
  await scene('stage').fire('click');
  await scene('studio').fire('click');
  assert.equal(pressed(), 'studio');
  assert.deepEqual(requests.map((r) => r.payload), ['zen']);
  await finish(0);
  assert.deepEqual(requests.map((r) => r.payload), ['zen', 'studio']);
  assert.equal(pressed(), 'studio');
  await finish(1);
  assert.equal(stage().getAttribute('aria-busy'), 'false');
  assert.equal(pressed(), 'studio');
});

test('pending edits survive fresh telemetry and page changes, rejection restores confirmed state', async (t) => {
  const { scene, pressed, page, root, finish, snapshot, refresh } = mount(t);
  await scene('stage').fire('click');
  await refresh({ ...snapshot, sensory: { ...snapshot.sensory, volume: .3, screenMirrored: true } });
  assert.equal(pressed(), 'stage');
  assert.equal(root.by('type', 'range').value, .3);
  await page('live');
  await finish(0);
  await page('stage');
  assert.equal(pressed(), 'stage');
  assert.equal(root.by('type', 'range').value, .3);
  assert.ok(root.textContent.includes(i18n.tOasis('oasis.pill.autoZen')));
  await scene('zen').fire('click');
  await page('stats');
  await page('stage');
  assert.equal(pressed(), 'zen');
  await finish(1, false);
  assert.equal(pressed(), 'stage');
  assert.ok(root.by('role', 'alert'));
});

test('toggling sound twice while an unmute is pending collapses redundant writes and tolerates transport rejection', async (t) => {
  const { sound, requests, finish, root } = mount(t, { muted: true });
  await sound('unmute').fire('click');
  await sound('mute').fire('click');
  await sound('unmute').fire('click');
  assert.ok(sound('mute'));
  await finish(0);
  assert.deepEqual(requests.map((r) => r.payload), [{ muted: false }]);
  await sound('mute').fire('click');
  assert.ok(sound('unmute'));
  requests[1].reject(new Error('write failed'));
  await tick();
  assert.ok(sound('mute'));
  assert.match(root.by('role', 'alert').textContent, /write failed/);
});

test('a later silent scene cancels a queued unmute while retaining the latest volume', async (t) => {
  const { root, requests, scene, sound, finish } = mount(t, { muted: true });
  const volume = root.by('type', 'range');
  const setVolume = (value) => { volume.value = value; return volume.fire('change'); };
  await setVolume(.2);
  await sound('unmute').fire('click');
  await setVolume(.3);
  await setVolume(.4);
  await scene('zen').fire('click');
  await finish(0);
  await finish(1);
  assert.deepEqual(requests.map((r) => r.payload), [{ volume: .2 }, 'zen', { volume: .4 }]);
  await finish(2);
  assert.ok(sound('unmute'));
  assert.equal(volume.value, .4);
});

test('replacing a transport drops obsolete pending work and cannot write into the new host', async (t) => {
  const { scene, finish, requests, refresh, pressed, snapshot, stage } = mount(t);
  await scene('zen').fire('click');
  await scene('stage').fire('click');
  await refresh({ ...snapshot }, {});
  await finish(0);
  assert.equal(requests.length, 1);
  assert.equal(pressed(), 'studio');
  assert.equal(stage().getAttribute('aria-busy'), 'false');
});

test('native piano preview stays silent until an unmute succeeds and stops immediately on mute', async (t) => {
  const { root, notes, sound, finish, refresh, snapshot } = mount(t, {
    voice: 'grand', muted: true, sensory: { nativeAudioAvailable: true, pianoMode: 'piano', pianoTypingMode: 'keymap' },
  });
  for (let i = 0; i < 60 && !root.by('class', 'oasis-stage-keys'); i++) await delay(10);
  assert.ok(root.by('class', 'oasis-stage-keys'));
  const play = root.by('class', 'oasis-btn primary oasis-stage-listen');
  await sound('unmute').fire('click');
  await refresh({ ...snapshot, muted: false }); // Optimistic host echo, not an acknowledgement.
  await play.fire('click');
  assert.equal(notes.length, 0);
  await finish(0);
  await play.fire('click');
  assert.equal(notes.length, 1);
  await sound('mute').fire('click');
  await play.fire('click');
  assert.equal(notes.length, 1);
  await finish(1);
});

test('dragging volume stays local and an earlier response cannot remove a newer draft', async (t) => {
  const { root, requests, finish } = mount(t);
  const volume = root.by('type', 'range');
  for (let i = 1; i <= 16; ++i) {
    volume.value = i / 20;
    await volume.fire('input');
  }
  assert.equal(volume.getAttribute('aria-valuetext'), '80%');
  assert.equal(requests.length, 0);
  await volume.fire('change');
  assert.deepEqual(requests.map((r) => r.payload), [{ volume: .8 }]);
  volume.value = .5;
  await volume.fire('input');
  await finish(0);
  assert.equal(volume.getAttribute('aria-valuetext'), '50%');
  await volume.fire('change');
  assert.deepEqual(requests.map((r) => r.payload), [{ volume: .8 }, { volume: .5 }]);
  await finish(1, false);
  assert.equal(volume.getAttribute('aria-valuetext'), '80%');
});

test('a late snapshot between acknowledgements cannot roll back the previous step of a burst', async (t) => {
  const { root, pressed, requests, finish, scene, snapshot, refresh } = mount(t);
  await scene('zen').fire('click');
  const volume = root.by('type', 'range');
  volume.value = .35;
  await volume.fire('change');
  await finish(0);
  assert.deepEqual(requests.map((r) => r.payload), ['zen', { volume: .35 }]);
  await refresh({ ...snapshot });
  assert.equal(pressed(), 'zen');
  await finish(1);
  assert.equal(pressed(), 'zen');
  assert.equal(volume.value, .35);
});

test('an explicit reset restores this mode without changing track or volume', async (t) => {
  const { root, scene, requests, finish, sound } = mount(t, {
    voice: 'kalimba', muted: false, sensory: { volume: .75, pianoMelodyTrack: 'minuet' },
  });
  await scene('studio').fire('click');
  assert.equal(requests.length, 0);
  await root.by('data-reset-mode', 'studio').fire('click');
  assert.deepEqual(requests.map((r) => r.payload), ['studio']);
  await finish(0);
  assert.equal(root.by('data-reset-mode', 'studio'), undefined);
  assert.ok(sound('mute'));
  assert.equal(root.by('type', 'range').value, .75);
  assert.equal(root.by('class', 'oasis-stage-track').all((node) => node.tagName === 'select')[0].value, 'minuet');
});

test('a rejected optimistic host echo neither starts the stage piano nor leaves sound enabled', async (t) => {
  const { root, scene, pressed, sound, finish, refresh, snapshot } = mount(t, { muted: true });
  await scene('stage').fire('click');
  await refresh({ ...snapshot, scene: 'stage', muted: false,
    sensory: { ...snapshot.sensory, pianoMode: 'piano', volume: .25 } });
  assert.equal(root.by('class', 'oasis-piano-stage').getAttribute('data-keyboard'), 'false');
  await finish(0, false);
  assert.equal(pressed(), 'studio');
  assert.ok(sound('unmute'));
  assert.equal(root.by('type', 'range').value, .25);
});

test('the editor and overview follow each mode without mounting unused effects', async (t) => {
  const { root, page, scene, finish } = mount(t);
  const mode = () => root.by('class', 'oasis-nav-mode').textContent;
  const piano = () => root.by('class', 'oasis-piano-stage');
  const editors = () => root.by('data-section', 'stage').all((el) => el.tagName === 'section');
  const overview = () => root.by('class', 'oasis-overview');
  const particles = () => root.by('class', 'oasis-gauge').all((el) => el.tagName === 'canvas').length;
  assert.equal(mode(), 'Studio');
  assert.ok(editors()[0].by('class', 'oasis-seg oasis-entities'));
  assert.equal(piano()?.getAttribute('data-keyboard'), 'false', 'Studio starts with Melody Hop playground expanded (non-keyboard)');
  assert.ok(root.by('type', 'range'), 'volume remains adjustable');
  const art = ['zen', 'studio', 'stage'].map((id) => scene(id).by('class', 'oasis-mode-art').getAttribute('src'));
  assert.equal(new Set(art).size, 3);
  for (const src of art) assert.match(src, /^data:image\/svg\+xml/);
  await page('live');
  assert.equal(particles(), 1);
  assert.ok(overview().firstChild.by('class', 'oasis-gauge'));
  await page('stage');
  await scene('zen').fire('click');
  assert.equal(mode(), 'Zen');
  assert.equal(Boolean(piano()), false, 'Zen keeps piano preview folded');
  await page('live');
  assert.equal(particles(), 0);
  assert.ok(overview().firstChild.by('class', 'oasis-landscape'));
  await finish(0);
  await page('stage');
  await scene('stage').fire('click');
  assert.equal(mode(), 'Stage');
  assert.ok(editors()[0].by('class', 'oasis-piano-stage'));
  await finish(1);
  await page('live');
  assert.ok(overview().by('stop-color', '#916792'));
  assert.equal(particles(), 1);
  await page('stage');
  await scene('studio').fire('click');
  assert.equal(Boolean(piano()), false, 'a pending switch to Studio should not mount the outgoing Stage keyboard');
  await finish(2);
  assert.equal(Boolean(piano()), false, 'settling back from Stage keeps preview steady without layout jump');
});

test('search opens the piano preview in place without unmuting or changing scenes', async (t) => {
  const { root, page, requests, sound, pressed } = mount(t, { muted: true });
  await page('live');
  const input = root.by('role', 'combobox');
  input.value = '钢琴';
  await input.fire('input');
  await input.fire('keydown', { key: 'Enter' });
  const toggle = root.by('class', 'oasis-piano-toggle');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.ok(root.by('class', 'oasis-piano-stage'));
  assert.equal(pressed(), 'studio');
  assert.ok(sound('unmute'));
  await toggle.fire('click');
  assert.equal(root.by('class', 'oasis-piano-stage'), undefined);
  assert.equal(requests.length, 0);
});

test('automatic mute pauses overview particles and custom themes retain their landscape', async (t) => {
  const { root, page, snapshot, refresh } = mount(t, { scene: 'stage', sensory: { screenMirrored: true } });
  await refresh({ ...snapshot, theme: { ...snapshot.theme, applyToHost: true } });
  await page('live');
  assert.equal(root.by('class', 'oasis-gauge').all((el) => el.tagName === 'canvas').length, 0);
  assert.equal(root.by('class', 'oasis-overview').by('stop-color', '#916792'), undefined);
});
