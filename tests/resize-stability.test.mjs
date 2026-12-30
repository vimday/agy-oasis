import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { TestElement } from './_studio-dom.mjs';

const { createDefaultOasisConfig } = await loadWorkspaceModule('protocol');
const { OasisMotionClock } = await loadWorkspaceModule('sensory-engine');
const { createComposerStageModule, createFooterHudModule } = await loadWorkspaceModule('stage-ui');

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
class Element extends TestElement {
  isConnected = true;
  get parentElement() { return this.parentNode; }
  get children() { return this.childNodes; }
  getBoundingClientRect() { return this.rect ?? rect(0, 0, 0, 0); }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  hasAttribute(key) { return this.attributes.has(key); }
  querySelector() { return null; }
  remove() { this.isConnected = false; super.remove(); }
}

function fixture(t, mod, setup) {
  const frames = new Map(), observers = [];
  let seq = 0, paints = 0;
  const doc = Object.assign(new Element('document'), {
    createElement: (tag) => new Element(tag), createElementNS: (_, tag) => new Element(tag),
    createTextNode: (text) => new Element('#text', String(text)), hasFocus: () => true,
  });
  const win = {
    innerWidth: 1200, innerHeight: 920, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {},
    getComputedStyle: () => ({ position: 'relative', borderTopLeftRadius: '16px' }),
    requestAnimationFrame(fn) { frames.set(++seq, fn); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); },
    ResizeObserver: class {
      constructor(fn) { this.fire = fn; observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    },
  };
  const original = { document: globalThis.document, window: globalThis.window };
  Object.assign(globalThis, { document: doc, window: win });
  const stack = new Element('div'), card = stack.appendChild(new Element('div'));
  const toolbar = card.appendChild(new Element('div'));
  const left = toolbar.appendChild(new Element('button')), right = toolbar.appendChild(new Element('button'));
  left.appendChild(doc.createTextNode('Model'));
  toolbar.querySelector = () => right;
  const size = (width, height = 100) => {
    stack.rect = rect(100, 520, width, 260);
    card.rect = rect(100, 600, width, height);
    toolbar.rect = rect(100, 600 + height - 36, width, 36);
    left.rect = rect(112, 600 + height - 32, 140, 28);
    right.rect = rect(100 + width - 140, 600 + height - 32, 128, 28);
  };
  size(680);
  const config = createDefaultOasisConfig('stage');
  Object.assign(config.sensory, { pianoMode: 'piano', entityMode: 'off', muted: true });
  Object.assign(config.theme, { borderBeamEnabled: false, perimeterRingEnabled: false });
  Object.assign(config.telemetry, { hudShowCtx: true, hudShowQuota: false, hudShowExportMd: false });
  const clock = new OasisMotionClock({ doc, win });
  const mounts = [];
  const ctx = {
    doc, win, clock, isDark() { paints++; return true; }, getState: () => ({ config }), t: (k) => k,
    bridge: {}, floating: { register: () => () => {}, close() {} }, isPopoverOpen: () => false, setRingSpotlight() {},
    anchors: {
      findComposerCard: () => card.rect.width ? card : null, findComposerBottomToolbar: () => toolbar.rect.width ? toolbar : null,
      findUnclippedOverlayHost: () => stack, detectComposerTopObstruction: () => false,
      mountShadowHost(id, parent) {
        const host = parent.appendChild(new Element('div')), container = host.appendChild(new Element('div'));
        mounts.push(host);
        return { id, host, container, dispose() { host.remove(); } };
      },
    },
  };
  t.after(() => {
    mod.dispose(); clock.dispose();
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  setup?.(ctx, card);
  mod.mount(ctx);
  const flush = () => { const current = [...frames.values()]; frames.clear(); for (const fire of current) fire(); };
  return { ctx, size, card, frames, flush, observers, host: mounts[0], mounts, paints: () => paints };
}

test('a height-only notification cannot swallow a pending width or pixel ratio update', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stage = createComposerStageModule();
  const { ctx, card, size, host } = fixture(t, stage);
  const probe = t.mock.method(ctx.anchors, 'detectComposerTopObstruction');
  const piano = host.all((el) => el.className === 'oasis-piano-canvas')[0];
  for (const [width, height] of [[670, 100], [590, 100], [590, 130]]) {
    size(width, height); stage.onCardResize(card, ctx);
    assert.equal(piano.style.width, width + 'px');
    assert.equal(piano.width, 680, 'do not allocate a backing store for every animation frame');
    t.mock.timers.tick(16);
  }
  assert.equal(probe.mock.callCount(), 0, 'no full-page hit tests for every intermediate width');
  t.mock.timers.tick(96);
  assert.equal(probe.mock.callCount(), 1);
  assert.equal(piano.width, 590);
  ctx.win.devicePixelRatio = 2; stage.onCardResize(card, ctx);
  t.mock.timers.tick(96);
  assert.equal(piano.width, 1180);
});

test('hiding a connected composer parks its stage and cancels stale resize work', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stage = createComposerStageModule();
  const { ctx, card, size, host, mounts } = fixture(t, stage);
  const piano = host.all((el) => el.className === 'oasis-piano-canvas')[0];
  size(620); stage.onCardResize(card, ctx);
  size(0); stage.onCardResize(null, ctx); stage.update(ctx);
  t.mock.timers.tick(200);
  assert.equal(host.style.display, 'none');
  assert.equal(piano.width, 680);
  assert.equal(ctx.doc.listeners.has('keydown'), false);
  size(450); stage.onCardResize(card, ctx);
  assert.equal(mounts.length, 1);
  assert.equal(host.style.display, '');
  assert.equal(piano.width, 450);
  assert.ok(ctx.doc.listeners.has('keydown'));
  size(400); stage.onCardResize(card, ctx); stage.dispose();
  t.mock.timers.tick(200);
  assert.equal(piano.width, 450);
  assert.equal(ctx.doc.listeners.has('keydown'), false);
});

test('two observers following a slow sidepanel slide only paint actual HUD layout transitions', (t) => {
  const hud = createFooterHudModule();
  const { ctx, size, card, frames, flush, host, observers, paints } = fixture(t, hud);
  const density = () => host.firstChild.firstChild.getAttribute('data-density');
  assert.equal(density(), 'normal');
  const initial = paints();
  for (let w = 678; w >= 384; w -= 2) {
    size(w);
    if (w % 4) observers[0].fire();
    hud.onCardResize(card, ctx);
    observers[0].fire();
    assert.equal(host.style.width, (w - 306) + 'px');
    assert.ok(frames.size <= 1);
    flush();
    assert.equal(density(), w >= 395 ? 'normal' : w >= 388 ? 'compact' : 'tight');
  }
  assert.equal(paints() - initial, 2);
  size(0); observers[0].fire(); flush();
  assert.equal(host.style.display, 'none');
  size(680); observers[0].fire(); flush();
  assert.equal(host.style.display, '');
  assert.equal(density(), 'normal');
  // The child toolbar can retain its old dimensions while a split collapses.
  hud.onCardResize(null, ctx);
  observers[0].fire(); flush();
  assert.equal(host.style.display, 'none');
  hud.onCardResize(card, ctx); flush();
  assert.equal(host.style.display, '');
  size(386); hud.onCardResize(card, ctx);
  assert.equal(frames.size, 1);
  hud.dispose();
  assert.ok(observers[0].disconnected);
  observers[0].fire();
  assert.equal(frames.size, 0);
});

test('StageRuntime preserves its observer through a zero-width split and ignores a stale observer after a swap', async t => {
  const { StageRuntime } = await loadWorkspaceModule('stage-ui');
  const observers = [], delivered = [];
  const original = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(fn) { this.fire = fn; observers.push(this); }
    observe() {}
    disconnect() { this.stopped = true; }
  };
  t.after(() => {
    if (original) globalThis.ResizeObserver = original;
    else delete globalThis.ResizeObserver;
  });
  const doc = Object.assign(new EventTarget(), {
    documentElement: { className: '', style: { getPropertyValue: () => '' } }, body: null,
    querySelector: () => null, querySelectorAll: () => [],
  });
  const win = Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 800, location: { pathname: '/' } });
  const runtime = new StageRuntime({ config: createDefaultOasisConfig('zen') }, {}, doc, win);
  const card = { isConnected: true, parentElement: {} };
  let current = card;
  runtime.anchors.findComposerCard = () => current;
  runtime.register({ id: 'probe', shouldEnable: () => true, mount() {}, update() {}, dispose() {},
    onCardResize: el => delivered.push(el) });
  runtime.sync({});
  current = null;
  observers[0].fire();
  runtime.sync({});
  assert.equal(observers.length, 1);
  assert.ok(!observers[0].stopped);
  current = card;
  observers[0].fire();
  current = { isConnected: true, parentElement: {} };
  observers[0].fire();
  assert.ok(observers[0].stopped);
  assert.equal(observers.length, 2);
  observers[0].fire();
  runtime.teardownAll();
  observers[1].fire();
  assert.deepEqual(delivered, [null, card, current]);
  assert.ok(observers[1].stopped);
});

test('a max-width composer follows equal and opposite pane changes and interrupted slides without a standing frame loop', async t => {
  const { observeHostLayout } = await loadWorkspaceModule('stage-ui', 'host-layout');
  const restore = { ResizeObserver: globalThis.ResizeObserver, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  const observers = [], frames = new Map();
  let next = 0;
  globalThis.ResizeObserver = class {
    constructor(fn) { this.fire = fn; this.targets = new Set(); observers.push(this); }
    observe(el) { this.targets.add(el); }
    disconnect() { this.stopped = true; }
  };
  globalThis.requestAnimationFrame = cb => { frames.set(++next, cb); return next; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  t.after(() => {
    for (const [key, val] of Object.entries(restore)) {
      if (val === undefined) delete globalThis[key];
      else globalThis[key] = val;
    }
  });
  const listeners = new Map();
  const doc = {
    body: {}, querySelectorAll: () => [left, right],
    addEventListener: (k, v) => listeners.set(k, v),
    removeEventListener(k, v) { assert.equal(listeners.get(k), v); listeners.delete(k); },
  };
  const split = { matches: s => s.includes('sidebar-split'), parentElement: doc.body };
  const center = { parentElement: split, isConnected: true };
  const left = { parentElement: split, isConnected: true }, right = { parentElement: split, isConnected: true };
  split.children = [left, center, right];
  const stack = { parentElement: center };
  const card = { isConnected: true, parentElement: stack };
  let x = 360;
  const delivered = [];
  const layout = observeHostLayout(doc, () => delivered.push(x));
  layout.bind(card);
  layout.bind(card);
  assert.equal(observers.length, 1);
  const ro = observers[0];
  for (const el of [left, right, center, stack, card]) assert.ok(ro.targets.has(el));
  for (x of [320, 290, 288, 336]) ro.fire();
  assert.deepEqual(delivered, [320, 290, 288, 336]);
  assert.equal(frames.size, 0);
  const event = (type, target, propertyName) => listeners.get(type)({ type, target, propertyName });
  const frame = () => {
    assert.equal(frames.size, 1);
    const [id, cb] = frames.entries().next().value;
    frames.delete(id);
    cb();
  };
  event('transitionstart', {}, 'transform');
  event('transitionstart', left, 'opacity');
  assert.equal(frames.size, 0);
  event('transitionstart', left, 'transform');
  event('transitionstart', right, 'translate');
  x = 295; frame();
  event('transitioncancel', left, 'transform');
  x = 305; frame();
  event('transitionend', right, 'translate');
  x = 315; frame();
  assert.deepEqual(delivered.slice(-3), [295, 305, 315]);
  assert.equal(frames.size, 0);
  event('transitionstart', right, 'translate');
  right.isConnected = false;
  frame();
  assert.equal(frames.size, 0);
  left.getAnimations = () => [{ playState: 'running', animationName: 'looped-decoration' }];
  event('transitionstart', left, 'translate');
  frame();
  assert.equal(frames.size, 0, 'unrelated animation cannot keep tracking a vanished transition');
  layout.schedule();
  layout.dispose();
  layout.schedule();
  assert.ok(ro.stopped);
  assert.equal(listeners.size + frames.size, 0);
});

test('hiding the composer closes the Git menu, keeps its bar and refreshes it on return', async t => {
  const { createComposerWorkspaceModule } = await loadWorkspaceModule('stage-ui');
  const mod = createComposerWorkspaceModule(() => {});
  let menu, open = false;
  const git = { branch: 'main', branches: ['main', 'dev'], worktrees: [] };
  const { ctx, size, card, mounts, host } = fixture(t, mod, (ctx, el) => {
    const { config } = ctx.getState();
    config.telemetry.hudShowGitBar = true;
    ctx.getState = () => ({ config, git });
    ctx.doc.body = new Element('body');
    ctx.anchors.findOuterComposerCard = () => el.rect.width ? el : null;
    ctx.floating = {
      register(entry) { menu = entry; return () => {}; },
      open(id) { assert.equal(id, menu.id); open = true; },
      close(id) { assert.equal(id, menu.id); open = false; menu.onClose(); },
    };
  });
  const button = host.all(el => el.tagName === 'button')[0];
  await button.fire('click');
  assert.ok(open && mounts[1]?.isConnected);
  size(0);
  mod.onCardResize(null, ctx);
  assert.ok(!open && !mounts[1].isConnected);
  git.branch = 'dev';
  mod.update(ctx);
  mod.onRemountCheck(ctx);
  assert.ok(host.isConnected);
  assert.equal(host.style.display, 'none');
  size(620);
  mod.onCardResize(card, ctx);
  assert.equal(mounts.length, 2);
  assert.equal(host.style.display, '');
  assert.match(host.textContent, /dev/);
  assert.equal(button.getAttribute('data-open'), '0');
});

test('a clipped sidebar tracks its wrapper even while the navigation itself stays 256px wide', async () => {
  const { computeNativePageInsets } = await loadWorkspaceModule('stage-ui', 'modules/native-page-state');
  const sidebar = { getBoundingClientRect: () => ({ width: 256, right: 256 }) };
  const pane = { getBoundingClientRect: () => ({ width: 480, left: 800, right: 1280, height: 800 }) };
  let width = 256, overflowX = 'hidden';
  const track = { contains: el => el === sidebar, getBoundingClientRect: () => ({ right: width, width }) };
  const doc = {
    querySelector: sel => sel.includes('sidebar-split') ? track : null,
    querySelectorAll: () => [pane],
  };
  const win = { innerWidth: 1280, getComputedStyle: () => ({ overflowX }) };
  for (width of [256, 187, 40, 0, 24, 182, 55, 0, 256]) {
    assert.deepEqual(computeNativePageInsets(doc, win, sidebar), { left: width, right: 480 });
  }
  width = 40;
  overflowX = 'visible';
  assert.equal(computeNativePageInsets(doc, win, sidebar).left, 256);
  assert.equal(computeNativePageInsets(doc, win, null).left, 0);
});

test('simultaneously reversing both splits uses only the visible portion of a fixed-width sidepanel', async () => {
  const { computeNativePageInsets } = await loadWorkspaceModule('stage-ui', 'modules/native-page-state');
  let left, right, overflowX = 'clip';
  const sidebar = { getBoundingClientRect: () => rect(0, 0, 256, 800) };
  const navigation = { contains: el => el === sidebar, getBoundingClientRect: () => rect(0, 0, left, 800) };
  const track = { getBoundingClientRect: () => rect(1280 - right, 0, right, 800) };
  const pane = {
    getBoundingClientRect: () => rect(800, 0, 480, 800),
    parentElement: { closest: selector => selector.includes('aux-pane-split') ? track : null },
  };
  const doc = {
    querySelector: sel => sel.includes('sidebar-split') ? navigation : null,
    querySelectorAll: () => [pane],
  };
  const win = { innerWidth: 1280, getComputedStyle: el => ({ overflowX: el === track ? overflowX : 'hidden' }) };
  for ([left, right] of [[256, 0], [123, 211], [0, 480], [156, 22], [241, 0], [123, 313]]) {
    assert.deepEqual(computeNativePageInsets(doc, win, sidebar), { left, right });
  }
  overflowX = 'visible';
  assert.equal(computeNativePageInsets(doc, win, sidebar).right, 480);
});
