import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { systemMood, sceneDelay } = await loadWorkspaceModule('studio-ui', 'components/pet-preview');
const { WAKE_MS, SOFT_WAKE_MS, wakeFrame } = await loadWorkspaceModule('studio-ui', 'components/PetWake');
const { usesOriginalDog, usesOriginalJoiEyes } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-motion');
const original = (id, pose) => readFileSync(path.join(ROOT, 'plugin/assets/pet', id, pose + '.webp'));

test('the live label can lead the stable scene and urgent states bypass the dwell time', () => {
  for (const s of ['connecting', 'composing', 'working', 'solving']) assert.equal(systemMood(s), 'working');
  assert.equal(systemMood('searching'), 'reading');
  assert.equal(systemMood('happy'), 'complete');
  assert.equal(systemMood('breathing'), 'waiting');
  assert.equal(systemMood('sleep'), 'sleep');
  assert.equal(systemMood(undefined), 'idle');
  assert.equal(sceneDelay('working', 9000, 1000, 0), 650);
  assert.equal(sceneDelay('reading', 9000, 8900, 0), 1700);
  assert.equal(sceneDelay('sleep', 9000, 8900, 0), 3000);
  assert.equal(sceneDelay('sleep', 9000, 8900, 16000), 7000);
  for (const mood of ['waiting', 'error']) assert.equal(sceneDelay(mood, 9000, 8900, 16000), 0);
});

test('wake footage preserves every original frame, holds the final pose and never applies to replacements', () => {
  assert.equal(WAKE_MS, 2400);
  assert.equal(wakeFrame(2399), 35);
  assert.equal(wakeFrame(500 + 1000 / 15 - 500), 1, 'frame boundaries resist timestamp rounding');
  assert.equal(wakeFrame(2999), 35);
  for (const hz of [60, 120]) {
    const frames = new Set();
    for (let i = 0; i < 2.5 * hz; i++) frames.add(wakeFrame(i * 1000 / hz));
    assert.deepEqual([...frames], Array.from({ length: 36 }, (_, i) => i));
  }
  for (const id of ['pup', 'golden']) {
    for (const token of [
      data => createHash('sha256').update(data).digest('hex').slice(0, 12) + '.w',
      data => 'data:image/webp;base64,' + data.toString('base64'),
    ]) {
      const art = { idle: token(original(id, 'idle')), sleep: token(original(id, 'sleep')) };
      assert.equal(usesOriginalDog(id, art), true);
      assert.equal(usesOriginalDog(id, { ...art, sleep: art.idle }), false);
      assert.equal(usesOriginalDog(id, { ...art, idle: art.sleep }), false);
      assert.equal(usesOriginalDog('whale', art), false);
      const coat = token(original('joi', 'coat'));
      assert.ok(usesOriginalJoiEyes({ coat, blink: token(original('joi', 'blink')) }));
      assert.equal(usesOriginalJoiEyes({ coat, blink: coat }), false);
    }
  }
});

async function fixture(t) {
  const restore = installDocument();
  const studio = await loadStudio();
  const host = new TestElement('div');
  t.after(() => { studio.render(null, host); restore(); });
  const snapshot = studio.createDefaultSnapshot();
  snapshot.desktopPet = { ...snapshot.desktopPet, enabled: false, character: 'pup', clickSound: false };
  snapshot.desktopPetPoses = { pup: Object.fromEntries(['idle', 'sleep', 'working', 'working_b', 'reading', 'waiting', 'error']
    .map(name => [name, 'data:image/webp;base64,' + original('pup', name).toString('base64')])) };
  snapshot.activeOrbState = 'solving';
  snapshot.language = 'en';
  const render = (patch = {}) => {
    Object.assign(snapshot, patch);
    studio.render(studio.h(studio.DesktopPetCard, {
      snapshot: { ...snapshot }, isDark: true, onSensoryChange() {}, onPetChange() {}, t: k => k,
    }), host);
  };
  render();
  const byClass = cls => host.by('class', 'oasis-pet-' + cls);
  const pet = () => byClass('specimen');
  const mood = () => pet().getAttribute('data-mood');
  const choose = name => byClass('moods').by('data-mood', name).parentNode.fire('click', {});
  return { host, snapshot, render, byClass, pet, mood, choose };
}

test('manual preview starts idle, following coalesces transients and a manual choice takes over instantly', async t => {
  const { byClass, mood, render, choose } = await fixture(t);
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 50000 });
  const advance = async ms => { t.mock.timers.tick(ms); await new Promise(setImmediate); };
  assert.equal(mood(), 'idle');
  await byClass('follow').fire('click', {});
  assert.match(byClass('follow').textContent, /working/i);
  await advance(500);
  render({ desktopPetMood: 'reading' });
  assert.match(byClass('follow').textContent, /Reading/);
  await advance(100);
  assert.equal(mood(), 'idle');
  render({ desktopPetMood: 'reading' });
  await advance(50);
  assert.equal(mood(), 'reading');
  render({ desktopPetMood: 'working' });
  await advance(1799);
  assert.equal(mood(), 'reading');
  await advance(1);
  assert.equal(mood(), 'working');
  render({ desktopPetMood: 'waiting' });
  await advance(0);
  assert.equal(mood(), 'waiting');
  render({ desktopPetMood: 'error' });
  assert.match(byClass('follow').textContent, /error/i);
  await advance(479);
  assert.equal(mood(), 'waiting');
  await advance(1);
  assert.equal(mood(), 'error');
  await choose('idle');
  assert.equal(mood(), 'idle');
  assert.equal(byClass('follow').getAttribute('aria-pressed'), 'false');
  render({ desktopPetMood: 'working' });
  await advance(5000);
  assert.equal(mood(), 'idle');
});

test('tap wakes once with no clip, repeated taps do not skip or restart, and system sleep is held off', async t => {
  const { byClass, pet, mood, render } = await fixture(t);
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 50000 });
  const advance = async ms => { t.mock.timers.tick(ms); await new Promise(setImmediate); };
  render({ desktopPetMood: 'sleep' });
  await byClass('follow').fire('click', {});
  await advance(2999);
  assert.equal(mood(), 'idle');
  await advance(1);
  assert.equal(mood(), 'sleep');
  assert.match(byClass('gesture-hint').textContent, /Tap to wake/);
  await pet().fire('click', { detail: 1 });
  const overlay = byClass('wake');
  assert.equal(overlay.getAttribute('data-phase'), 'soft');
  await advance(400);
  for (let i = 0; i < 7; i++) await pet().fire('click', { detail: i + 2 });
  assert.equal(byClass('wake'), overlay);
  assert.equal(pet().getAttribute('data-hop'), '0');
  await advance(SOFT_WAKE_MS - 401);
  assert.ok(byClass('wake'));
  await advance(1);
  assert.equal(byClass('wake'), undefined);
  assert.equal(mood(), 'idle');
  await advance(14999);
  assert.equal(mood(), 'idle');
  await advance(1);
  assert.equal(mood(), 'sleep');
  await pet().fire('click', { detail: 1 });
  render({ desktopPetMood: 'error' });
  await advance(100);
  assert.ok(byClass('wake'), 'the urgent label may update but does not cut off a user wake');
  await advance(SOFT_WAKE_MS);
  assert.equal(mood(), 'error');
});

test('the real stage draws all 36 wake cells once, cancels cleanly and respects changing reduced motion', async t => {
  const raf = new Map(), listeners = new Set(), draws = [];
  let next = 0;
  const originalContext = TestElement.prototype.getContext;
  const saved = new Map(['Image', 'window', 'requestAnimationFrame', 'cancelAnimationFrame'].map(k => [k, globalThis[k]]));
  const media = {
    matches: false,
    addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn),
  };
  globalThis.window = { matchMedia: () => media };
  globalThis.Image = class {
    naturalWidth = 1920;
    naturalHeight = 1920;
    complete = true;
    set src(uri) { this.uri = uri; queueMicrotask(() => this.onload?.()); }
  };
  TestElement.prototype.getContext = function(kind) {
    if (kind !== '2d') return null;
    this.dataset ??= {};
    return { clearRect() {}, drawImage(source, ...args) { draws.push(args); } };
  };
  globalThis.requestAnimationFrame = fn => { raf.set(++next, fn); return next; };
  globalThis.cancelAnimationFrame = id => raf.delete(id);
  const advance = async now => {
    const pending = [...raf.values()];
    raf.clear();
    pending.forEach(fn => fn(now));
    await new Promise(setImmediate);
  };
  const { snapshot, render, byClass, pet, choose, mood } = await fixture(t);
  t.after(async () => {
    await advance(6000); // Drain Preact's outstanding paint callbacks before restoring the browser globals.
    TestElement.prototype.getContext = originalContext;
    for (const [name, value] of saved) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  const poses = { ...snapshot.desktopPetPoses.pup, wake: 'data:image/webp;base64,' + original('pup', 'wake').toString('base64') };
  render({ desktopPetPoses: { pup: poses } });
  await choose('sleep');
  await pet().fire('click', { detail: 1 });
  for (let i = 0; i < 144; i++) {
    await advance(500 + i * 1000 / 60);
    if (i === 50 || i === 109) await pet().fire('click', { detail: 2 });
    assert.equal(byClass('wake').getAttribute('data-phase'), 'playing');
  }
  await advance(2900);
  assert.equal(draws.length, 36);
  for (let i = 0; i < 36; i++) assert.deepEqual(draws[i], [i % 6 * 320, Math.floor(i / 6) * 320, 320, 320, 0, 0, 320, 320]);
  assert.equal(byClass('wake'), undefined);
  assert.equal(mood(), 'idle');
  await choose('sleep');
  await pet().fire('click', { detail: 1 });
  await advance(3100);
  assert.ok(byClass('wake'));
  media.matches = true;
  listeners.forEach(fn => fn());
  await new Promise(setImmediate);
  assert.equal(byClass('wake'), undefined);
  await advance(3400);
  assert.equal(draws.length, 37);
  await choose('sleep');
  await pet().fire('click', { detail: 1 });
  assert.equal(mood(), 'idle');
  assert.equal(byClass('wake'), undefined);
});

test('automatic sleep exit wakes before switching to an incoming confirmation request', async t => {
  const { byClass, render, mood } = await fixture(t);
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 50000 });
  const advance = async ms => { t.mock.timers.tick(ms); await new Promise(setImmediate); };
  render({ desktopPetMood: 'sleep' });
  await byClass('follow').fire('click', {});
  await advance(3000);
  assert.equal(mood(), 'sleep');
  render({ desktopPetMood: 'waiting' });
  await advance(0);
  assert.match(byClass('follow').textContent, /waiting/i);
  assert.ok(byClass('wake'));
  await advance(SOFT_WAKE_MS);
  assert.equal(mood(), 'waiting');
  assert.equal(byClass('wake'), undefined);
});

test('broken portrait loads and canvas drawImage faults recover cleanly without locking the stage', async t => {
  const savedImg = globalThis.Image;
  const savedCtx = TestElement.prototype.getContext;
  const savedRaf = globalThis.requestAnimationFrame;
  const savedCancel = globalThis.cancelAnimationFrame;
  let failNextImage = true;
  globalThis.Image = class {
    naturalWidth = 1920;
    naturalHeight = 1920;
    complete = true;
    set src(uri) {
      this.uri = uri;
      queueMicrotask(() => {
        if (failNextImage) { failNextImage = false; this.onerror?.(); }
        else this.onload?.();
      });
    }
  };
  TestElement.prototype.getContext = function(kind) {
    if (kind !== '2d') return null;
    this.dataset ??= {};
    return { clearRect() {}, drawImage() { throw new Error('GPU fault'); } };
  };
  const raf = new Map();
  let nextId = 0;
  globalThis.requestAnimationFrame = fn => { raf.set(++nextId, fn); return nextId; };
  globalThis.cancelAnimationFrame = id => raf.delete(id);
  const drainRaf = async (now = 100) => {
    const fns = [...raf.values()];
    raf.clear();
    fns.forEach(fn => fn(now));
    await new Promise(setImmediate);
  };
  const { snapshot, render, byClass, pet, choose, mood } = await fixture(t);
  t.after(async () => {
    await drainRaf(6000);
    t.mock.timers.tick(200);
    await drainRaf(6200);
    t.mock.timers.reset();
    TestElement.prototype.getContext = savedCtx;
    if (savedImg === undefined) delete globalThis.Image; else globalThis.Image = savedImg;
    if (savedRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = savedRaf;
    if (savedCancel === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = savedCancel;
  });
  // 1. Portrait image.onerror recovers from 'hold' without hanging
  const poses = { ...snapshot.desktopPetPoses.pup, wake: 'data:image/webp;base64,' + original('pup', 'wake').toString('base64') };
  render({ desktopPetPoses: { pup: poses } });
  await choose('working');
  await drainRaf(50);
  assert.equal(mood(), 'working');

  // 2. PetWake drawImage exception falls back to soft wake and unlocks controls
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 50000 });
  await choose('sleep');
  await pet().fire('click', { detail: 1 });
  await drainRaf(100);
  assert.equal(byClass('wake')?.getAttribute('data-phase'), 'soft');
  t.mock.timers.tick(SOFT_WAKE_MS);
  await drainRaf(1200);
  assert.equal(byClass('wake'), undefined);
  assert.equal(mood(), 'idle');
});

async function greetingFixture(t) {
  const saved = new Map(['window', 'Image', 'requestAnimationFrame', 'cancelAnimationFrame'].map(k => [k, globalThis[k]]));
  globalThis.window = {};
  const originalContext = TestElement.prototype.getContext;
  const pending = new Map(), frames = [];
  let index = 0;
  globalThis.Image = class {
    naturalWidth = 2304;
    naturalHeight = 2048;
    complete = true;
    set src(value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.requestAnimationFrame = fn => { pending.set(++index, fn); return index; };
  globalThis.cancelAnimationFrame = key => pending.delete(key);
  TestElement.prototype.getContext = function(kind) {
    if (kind !== '2d') return null;
    this.dataset ??= {};
    return { clearRect() {}, drawImage(_, x, y, w, h) { if (w === 256 && h === 256) frames.push((9 * y + x) / 256); } };
  };
  const step = async ms => {
    const callbacks = [...pending.values()];
    pending.clear();
    for (const fn of callbacks) fn(ms);
    await new Promise(setImmediate);
  };
  const view = await fixture(t);
  view.byClass('runway').dataset = {};
  document.createElementNS = (_, tag) => Object.assign(new TestElement(tag), { dataset: {} });
  t.after(async () => {
    await step(8000);
    TestElement.prototype.getContext = originalContext;
    for (const [k, value] of saved) if (value === undefined) delete globalThis[k]; else globalThis[k] = value;
  });
  return { ...view, frames, step };
}

test('a greeting stays with its drawing, and changing mood cancels it without replaying', async t => {
  const { greetingArt } = await loadWorkspaceModule('studio-ui', 'components/pet-greeting');
  const art = { greet: 'normal', greet_chibi: 'tiny' };
  assert.equal(greetingArt('whale', 'chibi', art), 'tiny');
  assert.equal(greetingArt('whale', 'chibi', { greet: 'wrong' }), undefined);
  assert.equal(greetingArt('joi', 'coat', art), 'normal');
  for (const pose of ['working', 'sleep', 'hologram', 'rain']) assert.equal(greetingArt('joi', pose, art), undefined);
  for (const pose of ['rain', 'noir', 'sync']) {
    assert.equal(greetingArt('joi', pose, { ...art, ['greet_' + pose]: pose }), pose);
  }
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10_000 });
  const { snapshot, render, byClass, pet, choose, step, frames } = await greetingFixture(t);
  const poses = { ...snapshot.desktopPetPoses.pup, greet: 'data:image/webp;base64,' + original('pup', 'greet').toString('base64') };
  render({ desktopPetPoses: { pup: poses } });
  await pet().fire('click', { detail: 1 });
  await step(0);
  assert.ok(byClass('greet'));
  for (let i = 0; i <= 185; i++) await step(i * 1000 / 60);
  assert.deepEqual(frames, Array.from({ length: 72 }, (_, i) => i));
  assert.ok(!byClass('greet'));
  // Wait past the 3.5s combo window so the next tap starts a fresh streak=1 body greeting
  t.mock.timers.tick(4000);
  await pet().fire('click', { detail: 1 });
  assert.ok(byClass('greet'));
  await choose('sleep');
  assert.ok(!byClass('greet'));
  await step(5000);
  assert.equal(frames.length, 72);
});

test('AI greetings stay smooth across ordinary updates, interrupt on 2nd tap into combo feedback, and yield to urgent signals', async t => {
  const { greetingArt } = await loadWorkspaceModule('studio-ui', 'components/pet-greeting');
  const greet = 'data:image/webp;base64,' + original('pup', 'greet').toString('base64');
  const actors = {};
  for (const id of ['claude', 'gemini', 'chatgpt', 'grok']) {
    const idle = original(id, 'idle');
    actors[id] = { idle: 'data:image/webp;base64,' + idle.toString('base64'), greet };
    const tokens = { idle: createHash('sha256').update(idle).digest('hex').slice(0, 12) + '.w' };
    assert.equal(greetingArt(id, 'idle', actors[id]), greet);
    assert.equal(greetingArt(id, 'idle', { greet: '/asset' }, tokens), '/asset');
    assert.equal(greetingArt(id, 'idle', actors[id], { idle: 'other' }), undefined);
    assert.equal(greetingArt(id, 'idle', tokens), undefined);
    for (const pose of ['working', 'sleep']) assert.equal(greetingArt(id, pose, actors[id]), undefined);
  }
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 50_000 });
  const { snapshot, render, byClass, pet, step, frames, mood } = await greetingFixture(t);
  render({ desktopPet: { ...snapshot.desktopPet, character: 'claude' }, desktopPetPoses: actors, desktopPetMood: 'idle' });
  await byClass('follow').fire('click', {});
  pet().getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  // Head & cradled Clawd plushie taps must NOT hijack into greet.webp
  await pet().fire('click', { detail: 1, clientX: 50, clientY: 12 });
  assert.ok(!byClass('greet'), 'head tap stays on direct bone micro-reaction');
  t.mock.timers.tick(4000);
  await pet().fire('click', { detail: 1, clientX: 52, clientY: 35 });
  assert.ok(!byClass('greet'), 'Clawd plushie tap stays on plushSqueeze micro-reaction');
  t.mock.timers.tick(4000);
  // First torso body tap starts greeting and ordinary telemetry updates do not rewind it
  await pet().fire('click', { detail: 1, clientX: 40, clientY: 40 });
  await step(0);
  assert.equal(byClass('greet')?.getAttribute('data-phase'), 'playing');
  render({ desktopPetMood: 'working' });
  t.mock.timers.tick(900);
  await step(900);
  assert.equal(mood(), 'idle');
  assert.deepEqual(frames, [0, 21]);
  // 2nd tap during greeting immediately cancels greet into live combo feedback
  await pet().fire('click', { detail: 1, clientX: 40, clientY: 40 });
  assert.ok(!byClass('greet'), '2nd tap during greet immediately cancels greet into combo feedback');
  render({ desktopPetMood: 'reading' });
  t.mock.timers.tick(2500);
  await step(3400);
  assert.equal(mood(), 'reading');
  render({ desktopPet: { ...snapshot.desktopPet, character: 'gemini' }, desktopPetMood: 'idle' });
  t.mock.timers.tick(4000);
  await step(3100);
  pet().getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  await pet().fire('click', { detail: 1, clientX: 50, clientY: 36 });
  await step(3200);
  assert.ok(byClass('greet'));
  render({ desktopPetMood: 'error' });
  await step(3300);
  assert.equal(mood(), 'error');
  assert.ok(!byClass('greet'));
});

test('switching companions crossfades smoothly through usePortraitFade while respecting reduced motion', async t => {
  const savedImg = globalThis.Image;
  const savedWin = globalThis.window;
  const listeners = new Set();
  const media = { matches: false, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const pendingLoads = [];
  globalThis.window = { matchMedia: () => media };
  globalThis.Image = class {
    set src(uri) { this.uri = uri; pendingLoads.push(this); }
  };
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 50000 });
  const { snapshot, render, byClass } = await fixture(t);
  t.after(() => {
    t.mock.timers.reset();
    if (savedImg === undefined) delete globalThis.Image; else globalThis.Image = savedImg;
    if (savedWin === undefined) delete globalThis.window; else globalThis.window = savedWin;
  });
  const joiCoat = 'data:image/webp;base64,' + original('joi', 'coat').toString('base64');
  const tarsIdle = 'data:image/webp;base64,' + original('tars', 'idle').toString('base64');
  render({
    desktopPet: { ...snapshot.desktopPet, character: 'joi', style: 'coat' },
    desktopPetPoses: { ...snapshot.desktopPetPoses, joi: { coat: joiCoat }, tars: { idle: tarsIdle } },
  });
  assert.equal(byClass('composite').getAttribute('data-morph'), 'hold');
  assert.equal(pendingLoads.length, 1);
  pendingLoads.pop().onload();
  await new Promise(setImmediate);
  assert.equal(byClass('composite').getAttribute('data-morph'), 'fade');
  assert.ok(byClass('composite').all(el => (el.getAttribute('class') ?? '').includes('morph-out')).length === 1);
  t.mock.timers.tick(320);
  await new Promise(setImmediate);
  assert.equal(byClass('composite').getAttribute('data-morph'), 'none');

  media.matches = true;
  listeners.forEach(fn => fn());
  await new Promise(setImmediate);
  render({ desktopPet: { ...snapshot.desktopPet, character: 'tars', style: 'auto' } });
  await new Promise(setImmediate);
  assert.equal(byClass('composite').getAttribute('data-morph'), 'none');
  assert.equal(pendingLoads.length, 0);
});
