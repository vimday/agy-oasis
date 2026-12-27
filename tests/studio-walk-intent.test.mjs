import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const flush = () => new Promise(setImmediate);
const art = pose => 'data:image/webp;base64,' + readFileSync(new URL(
  '../plugin/assets/pet/joi/' + pose + '.webp', import.meta.url,
)).toString('base64');

// Keep decode completion, frame ticks and motion preferences independent.
async function fixture(t, style = 'hologram', sendPetEvent) {
  const studio = await loadStudio(), restore = installDocument(), host = new TestElement('div');
  const old = new Map(['window', 'Image', 'requestAnimationFrame', 'cancelAnimationFrame', '__OASIS_PREVIEW_JOI__']
    .map(key => [key, globalThis[key]]));
  t.after(() => {
    studio.render(null, host);
    restore();
    for (const [key, value] of old) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const raf = new Map(), changes = new Set(), patches = [];
  const media = { matches: false, addEventListener: (_, f) => changes.add(f), removeEventListener: (_, f) => changes.delete(f) };
  globalThis.window = { matchMedia: () => media, addEventListener() {}, removeEventListener() {} };
  const clip = 'data:video/mp4;base64,AA==';
  globalThis.__OASIS_PREVIEW_JOI__ = { idle: clip, talk: clip };
  let clock = 1000, next = 0;
  const pendingDecode = new Map();
  globalThis.requestAnimationFrame = fn => { raf.set(++next, fn); return next; };
  globalThis.cancelAnimationFrame = key => raf.delete(key);
  const poses = Object.fromEntries(['coat', 'rain', 'error', 'hologram', 'walk'].map(pose => [pose, art(pose)]));
  // Simulate an optional outfit-specific recording arriving from a second source.
  if (style === 'auto') poses.walk_error = art('walk_cyber');
  globalThis.Image = class {
    naturalWidth = 3168;
    naturalHeight = 2816;
    set src(uri) {
      this.take = uri === poses.walk ? 'default' : uri === poses.walk_error ? 'override' : undefined;
      if (this.take) pendingDecode.set(this.take, () => this.onload?.());
      else queueMicrotask(() => this.onload?.());
    }
  };
  document.createElementNS = (_, tag) => document.createElement(tag);
  document.createElement = tag => {
    const el = Object.assign(new TestElement(tag), { dataset: {}, clientWidth: 420 });
    if (tag === 'video') Object.assign(el, {
      paused: true, async play() { this.paused = false; }, pause() { this.paused = true; },
      requestVideoFrameCallback() { return 1; }, cancelVideoFrameCallback() {},
    });
    if (tag === 'canvas') el.getContext = type => type !== '2d' ? null : {
      drawImage(image) { el.take = image.take; }, clearRect() {}, getImageData(x, y, w, h) {
        const data = new Uint8ClampedArray(w * h * 4);
        for (let i = 3; i < data.length; i += 8) data[i] = 255;
        return { data };
      },
    };
    return el;
  };
  const snapshot = studio.createDefaultSnapshot();
  const transport = sendPetEvent && { sendPetEvent };
  snapshot.desktopPetAvailable = true;
  snapshot.desktopPet = { ...snapshot.desktopPet, enabled: !!transport, character: 'joi', style, clickSound: false };
  snapshot.desktopPetPoses = { joi: poses };
  const render = () => studio.render(studio.h(studio.StudioTransportContext.Provider, { value: transport },
    studio.h(studio.DesktopPetCard, {
      snapshot: { ...snapshot }, isDark: true, onSensoryChange() {}, onPetChange: patch => patches.push(patch), t: k => k,
    })), host);
  render();
  render();
  await flush();
  return {
    host, patches, render, snapshot, unmount: () => studio.render(null, host), stage: host.by('class', 'oasis-pet-runway'),
    button: () => host.by('class', 'oasis-pet-actions').childNodes[3],
    async decode(take = 'default') {
      assert.ok(pendingDecode.has(take), 'preloads the ' + take + ' walking recording');
      pendingDecode.get(take)();
      await flush();
    },
    async reduce(matches) { media.matches = matches; changes.forEach(fn => fn()); await flush(); },
    async tick(frames) {
      for (let i = 0; i < frames; i++) {
        const pending = [...raf.values()];
        raf.clear();
        clock += 1000 / 60;
        pending.forEach(fn => fn(clock));
      }
      await flush();
    },
  };
}

test('Hologram keeps its selection, interrupts speech and resumes idle only after the walking outro', async t => {
  const { host, stage, button, patches, decode, tick } = await fixture(t);
  const [idle, talk] = host.all(el => el.localName === 'video');
  assert.ok(button().getAttribute('disabled') !== null);
  await decode();
  assert.equal(button().getAttribute('disabled'), null);
  await host.by('class', 'oasis-pet-specimen').fire('click');
  assert.equal(talk.paused, false);
  await button().fire('click');
  assert.ok(talk.paused && idle.paused);
  const canvas = host.by('class', 'oasis-pet-walk-sheet');
  await tick(295);
  assert.equal(stage.dataset.walking, '1');
  assert.equal(button().getAttribute('data-active'), '1');
  const frame = canvas.dataset.frame;
  await host.by('data-style', 'rain').parentNode.fire('mouseenter');
  assert.equal(canvas.dataset.frame, frame, 'hover must not rewind the walk');
  await host.by('class', 'oasis-pet-styles').fire('mouseleave');
  await button().fire('click');
  assert.equal(stage.dataset.walking, '1');
  assert.ok(idle.paused);
  await tick(190);
  assert.equal(stage.dataset.walking, '0');
  assert.ok(host.by('data-projection', 'film'));
  assert.ok(!idle.paused && talk.paused, 'only the silent clip resumes');
  assert.deepEqual(patches, []);
});

test('Escape lands before restoring Hologram, reduced motion cancels the request without restarting it', async t => {
  const { stage, button, decode, tick, reduce, patches } = await fixture(t);
  await decode();
  await stage.fire('keydown', { key: ' ' });
  await tick(42);
  await stage.fire('keydown', { key: 'Escape' });
  assert.equal(stage.dataset.walking, '1');
  assert.equal(button().getAttribute('data-active'), '0');
  await tick(190);
  assert.equal(stage.dataset.walking, '0');
  await button().fire('click');
  await reduce(true);
  assert.equal(stage.dataset.walking, '0');
  assert.equal(button(), undefined);
  await reduce(false);
  assert.equal(button().getAttribute('data-active'), '0');
  assert.equal(stage.dataset.walking, '0');
  assert.deepEqual(patches, []);
});

test('an unavailable playback canvas leaves the projection running and never reports Stop Walk', async t => {
  const { host, stage, button, decode, patches } = await fixture(t);
  const [idle] = host.all(el => el.localName === 'video');
  // Validation can succeed on the scratch canvas even when the next
  // renderer cannot allocate a context.
  const create = document.createElementNS;
  document.createElementNS = (ns, tag) => tag === 'canvas' ? new TestElement(tag) : create(ns, tag);
  await decode();
  await button().fire('click');
  assert.notEqual(stage.dataset.walking, '1');
  assert.equal(button().getAttribute('data-active'), '0');
  assert.equal(idle.paused, false);
  assert.deepEqual(patches, []);
});

test('Auto adopts a different system recording on the next walk without rewinding the active stride', async t => {
  const { host, render, snapshot, button, decode, tick } = await fixture(t, 'auto');
  await decode();
  await button().fire('click');
  await tick(41);
  const sheet = () => host.by('class', 'oasis-pet-walk-sheet');
  const frame = Number(sheet().dataset.frame);
  assert.ok(frame > 0);
  snapshot.desktopPetMood = 'error';
  render();
  await host.by('class', 'oasis-pet-follow').fire('click');
  render();
  assert.equal(host.by('class', 'oasis-pet-specimen').getAttribute('data-mood'), 'error');
  assert.equal(Number(sheet().dataset.frame), frame);
  await decode('override');
  assert.equal(Number(sheet().dataset.frame), frame);
  await tick(6);
  assert.ok(Number(sheet().dataset.frame) > frame);
  assert.equal(sheet().take, 'default');
  assert.equal(button().getAttribute('data-active'), '1');
  await button().fire('click');
  await tick(190);
  assert.ok(host.by('data-pose', 'error'));
  await button().fire('click');
  assert.equal(sheet().take, 'override');
});

test('only button-originated walks mirror to desktop, including user stops via Escape', async t => {
  const sent = [];
  const { stage, host, button, decode } = await fixture(t, 'hologram', async ({ kind }) => {
    sent.push(kind);
    return { ok: true, handled: true };
  });
  await decode();
  await stage.fire('keydown', { key: ' ' });
  await button().fire('click');
  await host.by('class', 'oasis-pet-ground').fire('click');
  await button().fire('click');
  assert.deepEqual(sent, [], 'Stop must not start the desktop after Space or ground play');
  await button().fire('click');
  assert.deepEqual(sent, ['stroll']);
  await stage.fire('keydown', { key: 'Escape' });
  assert.deepEqual(sent, ['stroll', 'stroll']);
  await button().fire('click');
  await button().fire('click');
  assert.deepEqual(sent, ['stroll', 'stroll', 'stroll', 'stroll']);
});

test('a pending desktop stop needs both a handled start and the original live target', async t => {
  for (const action of ['stop', 'ignored', 'switch', 'disable', 'reduce', 'unmount']) await t.test(action, async t => {
    const sent = [];
    const { promise, resolve } = Promise.withResolvers();
    const { button, decode, snapshot, render, reduce, unmount } = await fixture(t, 'hologram', ({ kind }) => {
      sent.push(kind);
      return promise;
    });
    await decode();
    await button().fire('click');
    await button().fire('click');
    assert.deepEqual(sent, ['stroll'], 'wait for the first acknowledgement');
    if (action === 'switch') { snapshot.desktopPet.character = 'pup'; render(); }
    if (action === 'disable') { snapshot.desktopPet.enabled = false; render(); }
    if (action === 'reduce') await reduce(true);
    if (action === 'unmount') unmount();
    resolve({ ok: true, handled: action !== 'ignored' });
    await flush();
    assert.deepEqual(sent, action === 'stop' ? ['stroll', 'stroll'] : ['stroll']);
  });
});
