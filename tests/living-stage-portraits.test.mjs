import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { TestElement } from './_studio-dom.mjs';

const { LivingStageEngine } = await loadWorkspaceModule('sensory-engine', 'living-stage');

class StageNode extends TestElement {
  classList = { add() {}, remove() {} };
  imageWrites = [];
  get textContent() { return this.data ?? super.textContent; }
  set textContent(text) { this.data = text; }
  createElement(tag) { return new StageNode(tag); }
  createElementNS(_, tag) { return this.createElement(tag); }
  append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
  replaceChildren(...nodes) {
    while (this.firstChild) this.removeChild(this.firstChild);
    this.append(...nodes);
  }
  setAttribute(key, value) {
    if (this.tagName === 'image' && key === 'href') this.imageWrites.push(value);
    super.setAttribute(key, value);
  }
  querySelector(selector) {
    const name = selector.split(' ').at(-1);
    return this.all(el => name === el.tagName || name === '.' + el.className)[0] ?? null;
  }
}

function stage(t, overrides = {}) {
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: 10000 });
  const doc = new StageNode('document');
  const pulses = [];
  const engine = new LivingStageEngine(doc, { onPulse: pulse => pulses.push(pulse) });
  t.after(() => engine.dispose());
  const keys = ['idle', 'working', 'working_b', 'reading', 'talk', 'happy', 'waiting', 'error',
    'coat', 'cyber', 'rain', 'noir', 'sync', 'royal', 'chibi', 'case', 'eva'];
  const art = Object.fromEntries(['pup', 'golden', 'joi', 'whale', 'rocky', 'tars'].map(id =>
    [id, Object.fromEntries(keys.map(k => [k, id + '/' + k]))]));
  const state = {
    species: 'joi', entityMode: 'companion', companions: [], spriteTier: 'hd', petScale: 2,
    formation: 'topPlayground', visualizerMode: 'off', contextPct: 5, status: 'idle', muted: true,
    isDark: false, accentHex: '#abcdef', socialTheater: false, terrariumProps: false, crowns: false,
    milestoneTheme: 'terrarium', dailyPrompts: 0, desktopPetStyle: 'auto', desktopPetPoses: art,
    ...overrides,
  };
  const update = changes => engine.update(Object.assign(state, changes));
  update({});
  const actor = engine.element.querySelector('.oasis-ls-actor');
  const image = () => actor.querySelector('svg image');
  return {
    engine, actor, update, image, doc, pulses, art,
    href: () => image().getAttribute('href'), tick: ms => t.mock.timers.tick(ms),
  };
}

test('working portraits stay mounted without disabling the piano pulse clock', t => {
  const s = stage(t, { species: 'pup', status: 'working' });
  const white = s.image();
  s.tick(10000);
  assert.equal(s.image(), white);
  assert.deepEqual(white.imageWrites, ['pup/working_b']);
  s.update({ species: 'golden', muted: false, visualizerMode: 'piano' });
  const golden = s.image();
  for (let i = 0; i < 20; i++) {
    s.tick(480);
    s.engine.setTypingGaze(i / 20);
    s.update({ contextPct: 10 + i });
  }
  assert.equal(s.image(), golden);
  assert.deepEqual(golden.imageWrites, ['golden/working_b']);
  assert.equal(s.pulses.filter(p => p.kind === 'petPaw').length, 20);
  delete s.art.pup.working_b;
  s.update({ species: 'pup' });
  assert.equal(s.href(), 'pup/working');
});

test('automatic scenes wait for a steady signal and a minimum display time', t => {
  const s = stage(t);
  const initial = s.image();
  s.tick(2000);
  s.update({ status: 'working', orbMode: 'working' });
  s.tick(450);
  s.update({ status: 'idle', orbMode: 'idle' });
  s.tick(700);
  assert.equal(s.image(), initial);
  s.update({ status: 'working' });
  s.tick(350);
  s.update({ status: 'working', contextPct: 40 });
  s.tick(299);
  assert.equal(s.image(), initial);
  s.tick(1);
  assert.equal(s.href(), 'joi/rain');
  const work = s.image();
  s.update({ status: 'reading' });
  s.tick(1799);
  assert.equal(s.image(), work);
  s.tick(1);
  assert.equal(s.href(), 'joi/noir');
  s.update({ status: 'working' });
  s.update({ status: 'waiting' });
  assert.equal(s.href(), 'joi/coat');
  s.update({ status: 'error' });
  assert.equal(s.href(), 'joi/error');
  s.tick(2000);
  assert.equal(s.href(), 'joi/error');
});

test('manual selection and error hooks preempt pending automatic scenes', t => {
  const s = stage(t);
  s.update({ status: 'working' });
  s.tick(400);
  s.update({ desktopPetStyle: 'cyber' });
  assert.equal(s.href(), 'joi/cyber');
  s.tick(2300);
  assert.equal(s.href(), 'joi/cyber');
  s.update({ species: 'rocky', desktopPetStyle: 'auto', status: 'idle' });
  assert.equal(s.href(), 'rocky/idle');
  s.engine.triggerHookMood('reading');
  s.tick(100);
  s.engine.triggerHookMood('error');
  assert.equal(s.href(), 'rocky/error');
  s.tick(2300);
  assert.equal(s.href(), 'rocky/error');
});

test('a speech bubble never swaps a costume or restores an outdated portrait', t => {
  const s = stage(t, { muted: false, desktopPetStyle: 'rain' });
  const caption = '好的，我一直在这里，你看看现在怎么样？';
  s.engine.triggerHookMood('idle', caption);
  const rain = s.image();
  assert.equal(s.actor.getAttribute('data-speaking'), '1');
  for (let i = 0; i < 35; i++) s.tick(65);
  assert.deepEqual(rain.imageWrites, ['joi/rain']);
  s.update({ desktopPetStyle: 'coat' });
  s.engine.triggerHookMood('idle', caption);
  s.tick(65);
  assert.equal(s.href(), 'joi/talk');
  s.update({ isDark: true });
  s.tick(65);
  s.tick(65);
  assert.equal(s.href(), 'joi/talk', 'a redraw of the same portrait preserves lip sync');
  s.update({ desktopPetStyle: 'noir' });
  const noir = s.image();
  s.tick(3000);
  s.update({});
  assert.equal(s.image(), noir);
  assert.deepEqual(noir.imageWrites, ['joi/noir']);
  assert.equal(s.actor.getAttribute('data-speaking'), null);
});

test('new artwork with an identical encoded suffix cannot be overwritten by an old speech timer', t => {
  const s = stage(t, { muted: false });
  s.art.joi.coat = 'first-image/0123456789abcdef';
  s.update({});
  s.engine.triggerHookMood('idle', '我们来聊一会儿吧。');
  s.tick(65);
  assert.equal(s.href(), 'joi/talk');
  s.art.joi.coat = 'other-image/0123456789abcdef';
  s.update({});
  const next = s.image();
  s.tick(3000);
  assert.deepEqual(next.imageWrites, ['other-image/0123456789abcdef']);
});

test('an actual click produces a gesture, caption and pulse and keeps the outfit', t => {
  const s = stage(t, { species: 'whale', desktopPetStyle: 'chibi' });
  s.actor.listeners.get('click')({ stopPropagation() {}, clientY: 10 });
  assert.equal(s.pulses.at(-1).kind, 'petStep');
  assert.equal(s.engine.element.querySelector('.oasis-ls-bubble').getAttribute('data-open'), '1');
  assert.equal(s.href(), 'whale/chibi');
  const portrait = s.image();
  s.tick(130);
  assert.deepEqual(portrait.imageWrites, ['whale/chibi']);
  s.tick(800);
  assert.equal(s.href(), 'whale/chibi');
});

test('turning the stage off clears pending portrait and speech timers', t => {
  const s = stage(t, { muted: false });
  s.engine.triggerHookMood('working', '我们一起来看看。');
  s.update({ entityMode: 'off' });
  assert.equal(s.actor.getAttribute('data-speaking'), null);
  s.update({ entityMode: 'companion', status: 'reading' });
  const actor = s.engine.element.querySelector('.oasis-ls-actor');
  const image = actor.querySelector('svg image');
  s.tick(5000);
  assert.equal(actor.querySelector('svg image'), image);
  assert.deepEqual(image.imageWrites, ['joi/noir']);
});
