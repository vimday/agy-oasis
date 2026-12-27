import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { unpackJoi } = await loadWorkspaceModule('studio-ui', 'components/joi-cutout');
const { localClips, embeddedClips } = await loadWorkspaceModule('studio-ui', 'components/JoiProjection');

test('packed projection preserves skin and hair colour and discards compression noise in the matte', () => {
  const matte = level => [level, level, level, 255];
  const a = [150, 60, 191, 255], b = [0, 30, 93, 255];
  const pixels = new Uint8ClampedArray([
    ...a, ...b, ...matte(3), ...matte(252),
    ...b, ...a, ...matte(4), ...matte(251),
  ]);
  unpackJoi(pixels, 2);
  assert.deepEqual([...pixels.slice(0, 8)], [150, 60, 191, 0, ...b]);
  assert.deepEqual([...pixels.slice(16, 24)], [0, 30, 93, 4, 150, 60, 191, 251]);
  const previous = new Uint8ClampedArray([200, 0, 100, 255]);
  const dim = new Uint8ClampedArray([0, 0, 0, 255, ...matte(0)]);
  unpackJoi(dim, 1, previous, 0.5);
  assert.deepEqual([...dim.slice(0, 4)], [200, 0, 100, 128], 'soft edges fade without picking up black');
  const next = new Uint8ClampedArray([0, 50, 100, 255, ...matte(255)]);
  unpackJoi(next, 1, previous, 0.5);
  assert.deepEqual([...next.slice(0, 4)], [100, 25, 100, 255], 'the face stays opaque through the handoff');
});

test('choosing the talk file first keeps its soundtrack out of idle, with single-file compatibility', async () => {
  const idle = new File(['idle'], 'joi-idle.mp4'), talk = new File(['talk'], 'talk.mp4');
  const urls = localClips([talk, idle]);
  const movie = localClips([talk]);
  try {
    assert.deepEqual(await Promise.all([urls.idle, urls.talk, movie.talk].map(async uri => {
      assert.match(uri, /^blob:/);
      return (await fetch(uri)).text();
    })), ['idle', 'talk', 'talk']);
    assert.equal(movie.idle, undefined);
    assert.equal(localClips([idle, idle]), undefined);
    assert.equal(localClips([idle, talk, idle]), undefined);
  } finally {
    for (const uri of [...Object.values(urls), movie.talk]) URL.revokeObjectURL(uri);
  }
  const data = 'data:video/mp4;base64,AA==';
  const remote = 'https://example.invalid/portrait.mp4';
  assert.equal(embeddedClips({ __OASIS_PREVIEW_JOI__: { idle: remote, talk: data } }), undefined);
  assert.equal(embeddedClips({ __OASIS_PREVIEW_MOVIE__: remote }), undefined);
  assert.deepEqual(embeddedClips({ __OASIS_PREVIEW_MOVIE__: data }), { talk: data });
});

// Exercise the actual hooks with a deterministic video-frame clock. No private media in the fixture.
async function fixture(t, style = 'hologram') {
  const restore = installDocument();
  const studio = await loadStudio();
  const host = new TestElement('div');
  const data = 'data:video/mp4;base64,AA==';
  const flush = () => new Promise(setImmediate);
  const old = globalThis.__OASIS_PREVIEW_JOI__;
  globalThis.__OASIS_PREVIEW_JOI__ = { idle: data, talk: data };
  t.after(() => {
    studio.render(null, host);
    if (old) globalThis.__OASIS_PREVIEW_JOI__ = old;
    else delete globalThis.__OASIS_PREVIEW_JOI__;
    restore();
  });
  let visible;
  document.addEventListener = (k, f) => { if (k === 'visibilitychange') visible = f; };
  document.removeEventListener = (k, f) => { if (k === 'visibilitychange' && f === visible) visible = null; };
  class Video extends TestElement {
    constructor() { super('video'); }
    paused = true;
    muted = false;
    plays = 0;
    videoWidth = 1280;
    videoHeight = 640;
    onplaying = null;
    onended = null;
    requestVideoFrameCallback(f) { this.callback = f; return 1; }
    cancelVideoFrameCallback() { this.callback = null; }
    async play() { this.paused = false; this.plays++; await this.fireIfPresent('playing'); }
    pause() {
      if (!this.paused) { this.paused = true; queueMicrotask(() => this.fireIfPresent('pause')); }
    }
    async fireIfPresent(name) { if (this.listeners.has(name)) await this.fire(name, {}); }
  }
  const create = tag => {
    if (tag === 'video') return new Video();
    const el = new TestElement(tag);
    if (tag === 'canvas') {
      el.width = 2;
      el.dataset = {};
      el.getContext = () => ({
        drawImage() {}, clearRect() {}, putImageData() {},
        getImageData() { return { data: new Uint8ClampedArray(32) }; },
      });
    }
    return el;
  };
  document.createElementNS = (_, tag) => create(tag);
  document.createElement = create;
  const snapshot = studio.createDefaultSnapshot();
  snapshot.desktopPet = { ...snapshot.desktopPet, character: 'joi', style, clickSound: true };
  snapshot.sensory = { ...snapshot.sensory, volume: .65 };
  snapshot.muted = false;
  const render = () => studio.render(studio.h(studio.DesktopPetCard, {
    snapshot: { ...snapshot }, isDark: true, onSensoryChange() {},
    onPetChange(patch) { Object.assign(snapshot.desktopPet, patch); render(); }, t: k => k,
  }), host);
  render();
  await flush();
  const videos = () => host.all(el => el.localName === 'video');
  const tap = () => host.by('class', 'oasis-pet-specimen').fire('click', {});
  const mood = m => host.by('class', 'oasis-pet-moods').by('data-mood', m).parentNode.fire('click', {});
  return { snapshot, host, videos, tap, render, mood, flush, visible: () => visible() };
}

test('idle yields to one tap, ends silently on sleep or a hidden page and releases both decoders', async t => {
  const { snapshot, host, videos, tap, render, mood, flush, visible } = await fixture(t);
  const [idle, talk] = videos();
  assert.ok(idle.muted && !idle.paused && talk.paused);
  assert.equal(talk.volume, .65);
  assert.equal(host.by('class', 'oasis-pet-ground'), undefined);
  idle.callback(0);
  await tap();
  talk.callback(100);
  await tap();
  assert.equal(talk.plays, 1);
  assert.ok(idle.paused && !talk.paused);
  snapshot.muted = true;
  render();
  assert.ok(talk.muted);
  await talk.fire('ended', {});
  assert.equal(idle.paused, false);
  await tap();
  document.hidden = true;
  visible();
  await flush();
  assert.ok(idle.paused && talk.paused);
  document.hidden = false;
  visible();
  await flush();
  assert.ok(!idle.paused && talk.paused);
  await tap();
  await mood('sleep');
  assert.ok(talk.paused && idle.paused);
  assert.equal(videos().length, 0);
  assert.ok(!talk.callback && !idle.callback);
});

test('Auto waits for a stable scene, keeps a user-started line intact and appears once per idle spell', async t => {
  const { snapshot, videos, tap, render, mood, flush } = await fixture(t, 'auto');
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const advance = async ms => { t.mock.timers.tick(ms); await flush(); };
  await mood('waiting');
  await advance(3000);
  assert.equal(videos().length, 0, 'missing local still');
  snapshot.desktopPetPoses = { joi: { hologram: 'data:image/webp;base64,AA==' } };
  render();
  await advance(2499);
  assert.equal(videos().length, 0);
  await mood('working');
  await advance(2000);
  assert.equal(videos().length, 0, 'short wait cancelled');
  await mood('waiting');
  await advance(2000);
  render();
  await advance(500);
  const [idle, talk] = videos();
  assert.ok(idle.muted && talk.paused);
  await advance(17000);
  assert.equal(videos()[0], idle);
  await mood('working');
  await advance(749);
  await mood('waiting');
  await advance(1000);
  assert.equal(videos()[0], idle, 'a short interruption keeps the same decoder');
  await tap();
  await mood('working');
  await advance(1000);
  assert.ok(!talk.paused && videos()[1] === talk);
  await mood('waiting');
  await talk.fire('ended', {});
  assert.equal(videos()[0], idle, 'a wait that resumed during speech retains the portrait');
  await tap();
  await mood('working');
  await advance(1000);
  await talk.fire('ended', {});
  assert.equal(videos().length, 0);
  await mood('idle');
  await advance(44999);
  assert.equal(videos().length, 0);
  await advance(1);
  assert.equal(videos().length, 2);
  await advance(11999);
  assert.ok(videos()[1].paused);
  await advance(1);
  assert.equal(videos().length, 0);
  render();
  await advance(95000);
  assert.equal(videos().length, 0);
  await mood('working');
  await advance(749);
  await mood('idle');
  await advance(45000);
  assert.equal(videos().length, 0, 'a brief busy flash cannot rearm a completed idle visit');
  await mood('working');
  await advance(750);
  await mood('idle');
  await advance(45000);
  const [visit] = videos();
  assert.ok(visit);
  await mood('waiting');
  assert.equal(videos()[0], visit, 'idle flows into waiting immediately');
  await advance(13000);
  assert.equal(videos()[0], visit);
  await mood('working');
  await advance(450);
  await mood('reading');
  await advance(299);
  assert.equal(videos()[0], visit);
  await advance(1);
  assert.equal(videos().length, 0, 'working and reading share one departure deadline');
  snapshot.scene = 'zen';
  render();
  await mood('waiting');
  await advance(3000);
  assert.equal(videos().length, 0);
  snapshot.scene = 'studio';
  snapshot.desktopPet.style = 'coat';
  render();
  await advance(3000);
  assert.equal(videos().length, 0);
});

test('Hologram exits cleanly to Auto mid-speech, auto-leaves waiting after 24s, and keeps Walk available', async t => {
  const { snapshot, host, videos, tap, render, mood, flush } = await fixture(t, 'hologram');
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 200000 });
  const advance = async ms => { t.mock.timers.tick(ms); await flush(); };
  snapshot.desktopPetPoses = { joi: { hologram: 'data:image/webp;base64,AA==' } };
  render();
  await flush();
  assert.equal(videos().length, 2);
  // Walk button stays visible even while Joi is in Hologram so users can step out seamlessly.
  const actions = host.by('class', 'oasis-pet-actions');
  assert.ok(actions.childNodes.length >= 4, 'Walk button must stay available in Hologram');
  await tap();
  assert.equal(videos()[1].paused, false);
  // Switching from Hologram -> Auto mid-speech must exit Hologram cleanly without hijacking Auto.
  snapshot.desktopPet.style = 'auto';
  render();
  await flush();
  assert.equal(videos().length, 0, 'Hologram -> Auto mid-speech must not stay trapped in Hologram');
  // Auto waiting visit is bounded (24s) so Joi returns to standing outfits automatically.
  await mood('waiting');
  await advance(2500);
  assert.equal(videos().length, 2, 'Auto enters Hologram after 2.5s of waiting');
  await advance(22000);
  await mood('working');
  await advance(400);
  await mood('waiting');
  await advance(1599);
  assert.equal(videos().length, 2, 'brief status changes keep the original 24s deadline');
  await advance(1);
  assert.equal(videos().length, 0, 'Auto waiting visit must automatically exit Hologram after 24s');
  await mood('reading');
  await advance(400);
  await mood('waiting');
  await advance(30000);
  assert.equal(videos().length, 0, 'Same uninterrupted waiting spell must not loop back into Hologram');
  // Four rapid taps while Hologram video is active exit cleanly instead of trapping clicks.
  snapshot.desktopPet.style = 'hologram';
  render();
  await flush();
  assert.equal(videos().length, 2);
  for (let i = 0; i < 4; i++) { await tap(); await advance(150); }
  assert.equal(snapshot.desktopPet.style, 'rain', '4 rapid taps on active Hologram must exit to a standing outfit');
  assert.equal(videos().length, 0);
});

test('paintJoi catches draw faults cleanly without re-arming callbacks and releases scratch buffer', async () => {
  const { paintJoi } = await loadWorkspaceModule('studio-ui', 'components/joi-cutout');
  let failed = 0, cancelled = 0;
  const scratch = {
    width: 0, height: 0,
    getContext: () => ({ drawImage() { throw new Error('tainted'); }, clearRect() {}, getImageData() {} }),
  };
  const savedCreate = globalThis.document?.createElement;
  const restore = installDocument();
  document.createElement = () => scratch;
  try {
    const canvas = { width: 432, dataset: {}, getContext: () => ({ putImageData() {} }) };
    const makeVid = (paused) => {
      const v = {
        paused, videoWidth: 1280, videoHeight: 640, currentTime: 0, cb: null, pause() {},
        requestVideoFrameCallback(cb) { v.cb = cb; return 7; },
        cancelVideoFrameCallback() { cancelled++; },
      };
      return v;
    };
    const idle = makeVid(false), talk = makeVid(true);
    const cleanup = paintJoi(canvas, idle, talk, () => { failed++; });
    assert.ok(cleanup && idle.cb && talk.cb);
    const cb = idle.cb; idle.cb = null;
    cb(10);
    assert.equal(failed, 1);
    assert.equal(idle.cb, null, 'faulting frame does not re-arm callback');
    cleanup();
    assert.equal(scratch.width, 0);
    assert.equal(scratch.height, 0);
    assert.equal(cancelled, 2);
  } finally {
    if (savedCreate && document) document.createElement = savedCreate;
    restore();
  }
});
