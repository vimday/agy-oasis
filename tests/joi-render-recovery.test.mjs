import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { paintJoi } = await loadWorkspaceModule('studio-ui', 'components/joi-cutout');

function decoder() {
  return Object.assign(new TestElement('video'), {
    videoWidth: 1280, videoHeight: 640, paused: true, plays: 0, onerror: null,
    async play() { this.plays++; this.paused = false; },
    pause() { this.paused = true; },
    requestVideoFrameCallback(fn) {
      assert.equal(this.draw, undefined, 'only one frame callback per decoder');
      this.draw = now => { this.draw = undefined; fn(now); };
      return 1;
    },
    cancelVideoFrameCallback() { this.draw = undefined; },
  });
}

async function mount(t) {
  const studio = await loadStudio();
  const host = new TestElement('div');
  const restore = installDocument();
  const oldGl = globalThis.WebGL2RenderingContext, oldClips = globalThis.__OASIS_PREVIEW_JOI__;
  t.after(() => {
    studio.render(null, host);
    restore();
    if (oldGl) globalThis.WebGL2RenderingContext = oldGl;
    else delete globalThis.WebGL2RenderingContext;
    if (oldClips) globalThis.__OASIS_PREVIEW_JOI__ = oldClips;
    else delete globalThis.__OASIS_PREVIEW_JOI__;
  });
  const clip = 'data:video/mp4;base64,AA==';
  globalThis.WebGL2RenderingContext = class {};
  globalThis.__OASIS_PREVIEW_JOI__ = { idle: clip, talk: clip };
  const gl = new Proxy({
    lost: false, textures: 0,
    isContextLost() { return this.lost; },
    createTexture() { this.textures++; return {}; },
    deleteTexture() { this.textures--; },
  }, { get: (obj, key) => obj[key] ?? (() => ({})) });
  const listeners = new Set();
  document.addEventListener = (k, fn) => { if (k === 'visibilitychange') listeners.add(fn); };
  document.removeEventListener = (k, fn) => { if (k === 'visibilitychange') listeners.delete(fn); };
  document.createElementNS = (_, tag) => {
    if (tag === 'video') return decoder();
    const el = new TestElement(tag);
    if (tag === 'canvas') {
      el.dataset = {};
      el.getContext = type => type === 'webgl2' ? gl : null;
    }
    return el;
  };
  const snapshot = studio.createDefaultSnapshot();
  snapshot.desktopPet = { ...snapshot.desktopPet, character: 'joi', style: 'hologram' };
  studio.render(studio.h(studio.DesktopPetCard, {
    snapshot, isDark: true, onSensoryChange() {}, onPetChange() {}, t: k => k,
  }), host);
  const visible = async value => {
    document.hidden = !value;
    for (const fn of listeners) fn();
    await new Promise(setImmediate);
  };
  const canvas = host.by('class', 'oasis-pet-cutout');
  const [idle, talk] = host.all(el => el.localName === 'video');
  return { canvas, idle, talk, host, gl, visible, unmount: () => studio.render(null, host) };
}

test('a lost projection context retires both callbacks, recovers silently, and respects visibility', async t => {
  const { canvas, idle, talk, host, gl, visible, unmount } = await mount(t);
  idle.draw(0);
  await host.by('class', 'oasis-pet-specimen').fire('click', {});
  talk.draw(10);
  assert.ok(idle.paused && !talk.paused);
  for (const signal of ['restore', 'visibility', 'restore-while-hidden']) {
    let prevented = false;
    gl.lost = true;
    const staleFrame = idle.draw;
    await canvas.fire('webglcontextlost', { preventDefault() { prevented = true; } });
    assert.ok(prevented && idle.paused && talk.paused);
    assert.ok(!talk.draw && !idle.draw && !canvas.dataset.ready);
    assert.equal(gl.textures, 0);
    assert.doesNotMatch(host.textContent, /H\.264/);
    staleFrame(15);
    assert.ok(!canvas.dataset.ready && !idle.draw);
    if (signal !== 'restore') await visible(false);
    gl.lost = false;
    if (signal !== 'visibility') await canvas.fire('webglcontextrestored', {});
    if (signal !== 'restore') {
      assert.ok(idle.paused && !idle.draw);
      await visible(true);
    }
    assert.ok(idle.draw && talk.draw && !idle.paused && talk.paused);
    assert.equal(gl.textures, 2);
    assert.equal(talk.plays, 1);
    idle.draw(20);
    assert.equal(canvas.dataset.ready, '1');
  }
  unmount();
  assert.equal(gl.textures, 0);
  assert.ok(!canvas.listeners.has('webglcontextrestored') && !canvas.listeners.has('webglcontextlost'));
});

test('a decoder error or invalid packed dimensions remain media errors after a tab switch', async t => {
  for (const source of ['decode', 'dimensions']) await t.test(source, async t => {
    const { idle, host, gl, visible } = await mount(t);
    if (source === 'decode') await idle.fire('error', {});
    else { idle.videoWidth = 3; idle.draw(0); }
    await visible(false);
    await visible(true);
    assert.match(host.textContent, /H\.264/);
    assert.equal(host.by('class', 'oasis-pet-cutout'), undefined);
    assert.equal(gl.textures, 0);
  });
});

test('a dead output cannot allocate a scratch canvas and 2D failure releases it immediately', t => {
  const restore = installDocument();
  t.after(restore);
  let allocations = 0;
  const scratch = { getContext: () => ({ drawImage() { throw new Error('lost surface'); } }) };
  document.createElement = () => { allocations++; return scratch; };
  const canvas = { width: 432, dataset: {}, getContext: () => null };
  const idle = decoder(), talk = decoder(), errors = [];
  const start = () => paintJoi(canvas, idle, talk, reason => errors.push(reason));
  assert.equal(start(), undefined);
  assert.equal(allocations, 0);
  canvas.getContext = () => ({});
  const dispose = start();
  assert.equal(scratch.width, 864);
  idle.draw(0);
  assert.ok(!idle.draw && !talk.draw);
  assert.equal(scratch.width, 0);
  assert.equal(scratch.height, 0);
  assert.deepEqual(errors, ['gpu', 'gpu']);
  dispose();
});
