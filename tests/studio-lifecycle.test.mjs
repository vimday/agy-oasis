import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { subscribeStudioStream } = await loadWorkspaceModule('studio-ui', 'studio-stream');
const flush = () => new Promise(setImmediate);
function globals(t, overrides) {
  for (const [name, value] of Object.entries(overrides)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    globalThis[name] = value;
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    });
  }
}

test('an inactive Sidecar iframe cancels in-flight polls and resumes exactly once despite overlapping visibility signals', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const reads = [], updates = [], status = [];
  let intersect, detached = false;
  globals(t, {
    window: Object.assign(new EventTarget(), {
      top: {}, location: { protocol: 'plugin:' }, innerWidth: 450, innerHeight: 800,
      sidecar: { fetch: (_, init) => new Promise(resolve => reads.push({ signal: init.signal, resolve })) },
    }),
    document: Object.assign(new EventTarget(), { readyState: 'complete', documentElement: {} }),
    IntersectionObserver: class {
      constructor(fn) { intersect = visible => fn([{ isIntersecting: visible }]); }
      observe(el) { assert.equal(el, document.documentElement); }
      disconnect() { detached = true; }
    },
  });
  const resize = w => { window.innerWidth = w; window.dispatchEvent(new Event('resize')); };
  const stop = subscribeStudioStream(data => updates.push(data), value => status.push(value));
  for (let w = 900; w >= 100; w -= 2) resize(w);
  assert.equal(reads.length, 1);
  intersect(false);
  t.mock.timers.tick(199);
  assert.equal(reads[0].signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(reads[0].signal.aborted, true);
  t.mock.timers.tick(10_000);
  resize(0);
  intersect(true);
  assert.equal(reads.length, 1);
  resize(351);
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('pageshow'));
  assert.equal(reads.length, 2);
  reads[0].resolve(Response.json({ stale: true }));
  await flush();
  t.mock.timers.tick(2500);
  assert.equal(reads.length, 2, 'late completion must not release a newer pending request');
  reads[1].resolve(Response.json({ current: true }));
  await flush();
  assert.deepEqual(updates, [{ current: true }]);
  assert.deepEqual(status, [true]);
  t.mock.timers.tick(2500);
  assert.equal(reads.length, 3);
  stop();
  assert.ok(detached && reads[2].signal.aborted);
  intersect(true);
  t.mock.timers.tick(10_000);
  assert.equal(reads.length, 3);
});

test('short overlapping split transitions share one iframe connection, but a real hide or teardown never waits', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let notify, opens = 0, closes = 0;
  globals(t, {
    window: Object.assign(new EventTarget(), { top: {}, location: { protocol: 'https:' }, innerWidth: 300, innerHeight: 700 }),
    document: Object.assign(new EventTarget(), { readyState: 'complete', documentElement: {}, hidden: false }),
    IntersectionObserver: class {
      constructor(fn) { notify = fn; }
      observe() {}
      disconnect() {}
    },
    EventSource: class {
      constructor() { opens++; }
      close() { closes++; }
    },
  });
  const resize = w => { window.innerWidth = w; window.dispatchEvent(new Event('resize')); };
  const dispose = subscribeStudioStream(() => {});
  for (let i = 0; i < 8; i++) {
    resize(0);
    notify([{ isIntersecting: false }]);
    t.mock.timers.tick(120);
    notify([]);
    resize(300);
    notify([{ isIntersecting: true }]);
    t.mock.timers.tick(80);
  }
  assert.deepEqual([opens, closes], [1, 0]);
  resize(0);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(closes, 1);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(opens, 1, 'still zero width');
  resize(310);
  resize(0);
  dispose();
  assert.deepEqual([opens, closes], [2, 2]);
  t.mock.timers.tick(5000);
  assert.deepEqual([opens, closes], [2, 2]);
});

test('pagehide before iframe load keeps SSE closed until the page is restored', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let active = 0, opens = 0;
  globals(t, {
    window: Object.assign(new EventTarget(), { location: { protocol: 'https:' } }),
    document: Object.assign(new EventTarget(), { readyState: 'interactive' }),
    EventSource: class {
      constructor() { active++; opens++; }
      close() { active--; }
    },
  });
  const stop = subscribeStudioStream(() => {});
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('pagehide'));
  window.dispatchEvent(new Event('load'));
  t.mock.timers.tick(2000);
  assert.equal(opens, 0);
  window.dispatchEvent(new Event('pageshow'));
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(opens, 1);
  assert.equal(active, 1);
  stop();
  assert.equal(active, 0);
});

test('portrait meshes cover every source pixel, including the gaps between feet', async () => {
  const { JOINTS, PORTRAIT_SIZE, buildStageMesh } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  for (const [id, variant] of [['joi', 'noir'], ['joi', 'rain'], ['joi', 'sync'], ['whale'], ['whale', 'chibi']]) {
    const { vertices: v, indices } = buildStageMesh(id, false, variant);
    let twiceArea = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * (JOINTS + 2), b = indices[i+1] * (JOINTS + 2), c = indices[i+2] * (JOINTS + 2);
      twiceArea += (v[b] - v[a]) * (v[c+1] - v[a+1]) - (v[b+1] - v[a+1]) * (v[c] - v[a]);
    }
    assert.equal(twiceArea / 2, PORTRAIT_SIZE ** 2, variant ?? id);
  }
});

test('a paused drag resumed during the outro finishes on neutral before looping', async () => {
  const { createStageWalk, guideStageWalk, stepStageWalk, fitStageWalk } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-walk');
  const { walkSheet } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-sheet');
  for (const hz of [60, 120]) for (const id of ['joi', 'whale', 'pup', 'golden', 'rocky']) {
    const cell = id === 'joi' ? 352 : 320;
    const sheet = walkSheet(id, { naturalWidth: cell * 9, naturalHeight: cell * 8 });
    const walk = createStageWalk(id, undefined, sheet);
    fitStageWalk(walk, 400);
    const tick = () => stepStageWalk(walk, 1 / hz);
    for (let n = 0; n < Math.ceil(hz * (sheet.fit.loopEnd - 12) / sheet.fps); n++) {
      guideStageWalk(walk, n);
      tick();
    }
    // The full-size whale now has a two-frame outro. A fixed four-frame
    // lead would resume before its loop boundary and never test this path.
    const resumeAt = Math.max(sheet.frames - 4, sheet.fit.loopEnd + 1);
    for (let n = 0; n < 2 * hz && walk.elapsed * sheet.fps < resumeAt; n++) tick();
    assert.ok(walk.elapsed * sheet.fps >= sheet.fit.loopEnd && walk.elapsed * sheet.fps < sheet.frames, id);
    assert.ok(walk.moving && walk.dragging && !walk.guideLeft, id);
    const elapsed = walk.elapsed;
    for (let n = 1; n <= hz; n++) {
      guideStageWalk(walk, n);
      tick();
      const expected = ((elapsed + n / hz) * sheet.fps + 1e-7) % sheet.frames;
      assert.ok(Math.abs(walk.elapsed * sheet.fps - expected) < 1e-5, id + ' / ' + hz);
      assert.ok(walk.moving);
    }
  }
});

test('a projection losing its GPU context stops both video callbacks and restores the still', async t => {
  const { paintJoi } = await loadWorkspaceModule('studio-ui', 'components/joi-cutout');
  globals(t, { WebGL2RenderingContext: class {} });
  let released = 0, failed = 0;
  const gl = new Proxy({
    isContextLost: () => false,
    deleteTexture: () => { released++; },
  }, { get: (obj, key) => obj[key] ?? (() => ({})) });
  const canvas = Object.assign(new EventTarget(), { dataset: {}, width: 432, getContext: () => gl });
  const movie = () => ({
    videoWidth: 1280, videoHeight: 640, paused: true,
    requestVideoFrameCallback(fn) { this.draw = fn; return 1; },
    cancelVideoFrameCallback() { this.draw = null; },
  });
  const idle = movie(), talk = movie();
  const stop = paintJoi(canvas, idle, talk, () => { failed++; });
  idle.draw(0);
  assert.equal(canvas.dataset.ready, '1');
  canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.equal(canvas.dataset.ready, undefined);
  assert.ok(!idle.draw && !talk.draw);
  stop();
  assert.equal(released, 2);
  assert.equal(failed, 1);
});

test('Joi can finish a greeting started at idle +43s without an automatic 45s projection interrupting it', async t => {
  const studio = await loadStudio();
  const restore = installDocument();
  const host = new TestElement('div');
  const pending = new Set();
  const clip = 'data:video/mp4;base64,AA==', art = 'data:image/webp;base64,AA==';
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  t.after(() => { studio.render(null, host); restore(); });
  t.mock.method(Math, 'random', () => 0.25);
  globals(t, {
    __OASIS_PREVIEW_JOI__: { idle: clip, talk: clip },
    requestAnimationFrame(fn) { pending.add(fn); return fn; },
    cancelAnimationFrame(fn) { pending.delete(fn); },
    Image: class {
      naturalWidth = 2304;
      naturalHeight = 2048;
      complete = true;
      set src(_) { queueMicrotask(() => this.onload?.()); }
    },
  });
  document.createElementNS = (_, tag) => {
    const el = new TestElement(tag);
    if (tag === 'canvas') {
      el.dataset = {};
      el.getContext = () => ({ clearRect() {}, drawImage() {} });
    }
    return el;
  };
  const advance = async ms => {
    t.mock.timers.tick(ms);
    const jobs = [...pending];
    pending.clear();
    for (const fn of jobs) fn(Date.now());
    await flush();
  };
  const snapshot = studio.createDefaultSnapshot();
  snapshot.desktopPet = { ...snapshot.desktopPet, character: 'joi', style: 'auto', clickSound: false };
  snapshot.desktopPetPoses = { joi: { coat: art, greet: art, hologram: art } };
  studio.render(studio.h(studio.DesktopPetCard, { snapshot, isDark: false, onSensoryChange() {}, onPetChange() {}, t: k => k }), host);
  await advance(43_000);
  const pet = host.by('class', 'oasis-pet-specimen');
  pet.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  // Tap body zone (v=0.35) so greeting starts (head tap at v=0.10 runs direct headPat bones instead)
  await pet.fire('click', { detail: 1, clientX: 50, clientY: 35 });
  await advance(0);
  assert.equal(host.by('class', 'oasis-pet-greet')?.getAttribute('data-phase'), 'playing');
  await advance(2_050);
  assert.ok(host.by('class', 'oasis-pet-greet'));
  assert.equal(host.all(el => el.tagName === 'video').length, 0);
  await advance(950);
  assert.ok(!host.by('class', 'oasis-pet-greet'));
});

test('portrait renderer ignores animated layout widths, updates on DPR change and releases only detached contexts', async t => {
  const { createStageRenderer } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-webgl');
  globals(t, { window: { devicePixelRatio: 2 } });
  const sizes = [];
  let lost = 0;
  const gl = new Proxy({
    isContextLost: () => false,
    getExtension: () => ({ loseContext() { lost++; } }),
    viewport: (x, y, w, h) => sizes.push([w, h]),
  }, { get: (obj, key) => obj[key] ?? (() => ({})) });
  const canvas = {
    width: 300, height: 150, isConnected: true, getContext: () => gl,
    get clientWidth() { throw Error('paint must not force layout'); },
  };
  const rig = createStageRenderer(canvas, 'joi', false, undefined, 216);
  for (let i = 0; i < 60; i++) rig.paint({}, {});
  assert.deepEqual(sizes, [[640, 640]]);
  window.devicePixelRatio = 1;
  rig.paint({}, {});
  assert.deepEqual(sizes, [[640, 640], [384, 384]]);
  rig.destroy();
  await flush();
  assert.equal(lost, 0);
  const next = createStageRenderer(canvas, 'joi', false, 'rain', 216);
  next.destroy();
  canvas.isConnected = false;
  await flush();
  assert.equal(lost, 1);
});
