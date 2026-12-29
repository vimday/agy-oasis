import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, TestElement } from './_studio-dom.mjs';

const [host, protocol, page, studioEmbedded] = await Promise.all([
  loadWorkspaceModule('stage-ui'), loadWorkspaceModule('protocol'), loadWorkspaceModule('stage-ui', 'modules/native-page-state'), loadWorkspaceModule('studio-ui', 'embedded'),
]);

function fixture(t, scene = 'studio') {
  const calls = [], errors = [];
  const doc = {
    documentElement: new TestElement('html'), body: null, querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
  };
  const win = { location: { pathname: '/' }, addEventListener() {}, removeEventListener() {} };
  const bridge = { rpc(method, params) {
    if (method === 'host.reportAppearance') return Promise.resolve();
    const write = Promise.withResolvers();
    calls.push({ ...write, method, params });
    return write.promise;
  } };
  const runtime = new host.StageRuntime({ config: protocol.createDefaultOasisConfig(scene) }, bridge, doc, win);
  const ctx = runtime.getContext();
  ctx.toast = (_, level) => errors.push(level);
  t.after(() => runtime.teardownAll());
  return { calls, runtime, ctx, errors, config: () => ctx.getState().config };
}

test('quick controls and full page see each other before the bridge replies, without a snapshot request', async (t) => {
  const { calls, ctx, config } = fixture(t);
  const transport = host.createStageRpcTransport(ctx);
  const base = page.buildFallbackSnapshot(ctx);
  base.sensory.nativeAudioAvailable = true;
  const cached = page.resolveNativeSnapshot(ctx, base, false, null);
  const first = host.applyStageSettings(ctx, 'zen');
  const zen = page.resolveNativeSnapshot(ctx, base, false, cached);
  assert.equal(zen.scene, 'zen');
  assert.equal(zen.voice, 'off');
  assert.equal(zen.sensory.perimeterRing, false);
  assert.equal(zen.sensory.nativeAudioAvailable, true);
  assert.equal(page.resolveNativeSnapshot(ctx, base, false, zen), zen);
  assert.equal(base.scene, 'studio');
  const second = transport.updateSettings({ muted: false, voice: 'kalimba' });
  assert.equal(config().sensory.acousticEngine, 'kalimba');
  assert.equal(config().sensory.muted, false);
  assert.deepEqual(calls.map((c) => c.method), ['settings.setScene']);
  calls[0].resolve({ ok: true });
  await first;
  assert.deepEqual(calls[1].params, { sensory: { muted: false, acousticEngine: 'kalimba' } });
  calls[1].resolve({ ok: true });
  await second;
  const final = page.resolveNativeSnapshot(ctx, base, false, zen);
  assert.equal(final.voice, 'kalimba');
  assert.equal(final.muted, false);
  assert.equal(calls.length, 2);
});

test('duplicate scene requests share one bridge write and a failed preset cannot survive a later edit', async (t) => {
  const { calls, ctx, errors, config } = fixture(t);
  const first = host.applyStageSettings(ctx, 'stage');
  const repeat = host.applyStageSettings(ctx, 'stage');
  const volume = host.applyStageSettings(ctx, { sensory: { volume: 0.3 } });
  assert.equal(config().scene, 'stage');
  assert.equal(config().sensory.volume, 0.3);
  assert.equal(calls.length, 1);
  calls[0].reject(new Error('offline'));
  await Promise.all([first, repeat]);
  assert.equal(config().scene, 'studio');
  assert.equal(config().sensory.muted, true);
  assert.equal(config().sensory.volume, 0.3);
  assert.equal(calls.length, 2);
  calls[1].resolve({ ok: true });
  await volume;
  assert.deepEqual(errors, ['error']);
});

test('a delayed host broadcast cannot unmute a newer local mute, rollback uses the latest host state', async (t) => {
  const { calls, runtime, ctx, config } = fixture(t, 'stage');
  const api = host.createStageRpcTransport(ctx);
  const mute = api.updateSettings({ muted: true });
  assert.equal(config().sensory.muted, true);
  const external = protocol.createDefaultOasisConfig('stage');
  external.sensory.volume = .22;
  runtime.sync({ config: external });
  assert.equal(config().sensory.volume, .22);
  assert.equal(config().sensory.muted, true);
  calls[0].resolve({ ok: true });
  await mute;
  assert.equal(config().sensory.muted, true);
  const change = api.setScene('zen');
  const newer = protocol.createDefaultOasisConfig('studio');
  newer.sensory.volume = .19;
  runtime.sync({ config: newer });
  calls[1].reject(new Error('not saved'));
  await assert.rejects(change, /not saved/);
  assert.deepEqual(config(), newer);
});

test('rejected writes in sequence unwind to the last good values and preserve unrelated settings', async (t) => {
  const { calls, ctx, errors, config } = fixture(t, 'zen');
  const first = host.applyStageSettings(ctx, 'stage');
  const second = host.applyStageSettings(ctx, 'studio');
  assert.equal(config().scene, 'studio');
  calls[0].reject(new Error('offline'));
  await first;
  assert.equal(config().scene, 'studio');
  calls[1].resolve({ ok: false });
  await second;
  assert.equal(config().scene, 'zen');
  assert.equal(config().sensory.acousticEngine, 'off');
  assert.deepEqual(errors, ['error', 'error']);
});

test('repeated scene and telemetry updates reuse theme tokens and skip full document translation scans', () => {
  const root = new TestElement('html');
  const doc = { documentElement: root, querySelector: () => null, createElement: () => ({ setAttribute() {}, textContent: '' }) };
  const config = protocol.createDefaultOasisConfig('stage');
  config.theme.applyToHost = true;
  config.locale = { ...config.locale, locale: 'fr', translateHostUi: true };
  const scans = [];
  const translator = { locale: 'fr', apply: (id) => scans.push(id), setCustomOverlay: () => scans.push('overlay') };
  const handles = { themeHandle: null, lastThemeHash: '', domTranslator: translator };
  const state = { config };
  host.syncHostThemeAndLocale(doc, state, null, handles);
  const compiled = state.compiledTheme;
  for (const scene of ['zen', 'studio', 'stage']) {
    state.config = protocol.applyScenePreset(state.config, scene);
    host.syncHostThemeAndLocale(doc, state, null, handles);
    assert.ok(state.compiledTheme?.tokens === compiled.tokens);
  }
  assert.deepEqual(scans, []);
  state.config.theme.params.accentHue = 22;
  state.config.locale.locale = 'zh-CN';
  host.syncHostThemeAndLocale(doc, state, null, handles);
  assert.notEqual(state.compiledTheme.hash, compiled.hash);
  assert.deepEqual(scans, ['zh-CN']);
  const hash = state.compiledTheme.hash;
  state.customCss = '.demo { color: white; }';
  host.syncHostThemeAndLocale(doc, state, null, handles);
  assert.notEqual(state.compiledTheme.hash, hash);
});

test('unmute stays gated until acknowledgement, including an early broadcast echo and quick mute reversal', async (t) => {
  const { calls, runtime, ctx, config } = fixture(t, 'zen');
  const first = host.applyStageSettings(ctx, 'stage');
  assert.equal(config().sensory.muted, false);
  assert.equal(host.awaitingSound(ctx), true);
  runtime.sync({ config: structuredClone(config()) });
  assert.equal(host.awaitingSound(ctx), true);
  calls[0].resolve({ ok: true });
  await first;
  assert.equal(host.awaitingSound(ctx), false);
  const mute = host.applyStageSettings(ctx, { sensory: { muted: true } });
  const unmute = host.applyStageSettings(ctx, { sensory: { muted: false } });
  assert.equal(host.awaitingSound(ctx), true);
  calls[1].resolve({ ok: true });
  await mute;
  assert.equal(host.awaitingSound(ctx), true);
  calls[2].reject(new Error('offline'));
  await unmute;
  assert.equal(host.awaitingSound(ctx), false);
  assert.equal(config().sensory.muted, true);
});

test('a disposed runtime cannot start another queued sound write', async (t) => {
  const { calls, runtime, ctx } = fixture(t);
  const first = host.applyStageSettings(ctx, 'zen');
  const second = host.applyStageSettings(ctx, 'stage');
  runtime.teardownAll();
  calls[0].resolve({ ok: true });
  await first;
  assert.equal(calls.length, 1);
  await second;
  assert.equal(host.awaitingSound(ctx), false);
});

test('the same scene selected across both entry points needs one RPC and a rejected optimistic echo stays silent', async (t) => {
  const { calls, runtime, ctx, config } = fixture(t, 'zen');
  const original = config();
  const one = host.applyStageSettings(ctx, 'stage');
  const two = host.createStageRpcTransport(ctx).setScene('stage');
  const echo = structuredClone(config());
  echo.sensory.volume = .32;
  runtime.sync({ config: echo });
  const settled = Promise.allSettled([one, two]);
  calls[0].reject(new Error('write rejected'));
  await one;
  assert.equal(calls.length, 1);
  assert.equal((await settled)[1].status, 'rejected');
  assert.deepEqual(config(), { ...original, sensory: { ...original.sensory, volume: .32 } });
});

test('an echo of the first of two rapid scene changes cannot resurrect a rejected sound preset', async (t) => {
  const { calls, runtime, ctx, config } = fixture(t, 'zen');
  const original = config();
  const first = host.applyStageSettings(ctx, 'stage');
  const echo = structuredClone(config());
  const second = host.applyStageSettings(ctx, 'studio');
  runtime.sync({ config: echo });
  assert.equal(config().scene, 'studio');
  calls[0].reject(new Error('offline'));
  await first;
  calls[1].reject(new Error('offline'));
  await second;
  assert.deepEqual(config(), original);
});

function nativePage(t) {
  const restore = installDocument();
  const prevStudio = globalThis.OasisStudio;
  globalThis.OasisStudio = studioEmbedded;
  t.after(() => {
    if (prevStudio === undefined) delete globalThis.OasisStudio;
    else globalThis.OasisStudio = prevStudio;
    restore();
  });
  document.createElementNS = (_, tag) => Object.assign(new TestElement(tag), { clientWidth: 224 });
  const model = fixture(t);
  const { runtime, ctx } = model;
  const container = new TestElement('div');
  ctx.doc.body = document.body;
  ctx.doc.createElement = document.createElement;
  ctx.doc.createTextNode = document.createTextNode;
  ctx.anchors.findSidebar = () => null;
  ctx.anchors.mountShadowHost = () => ({ host: new TestElement('div'), container, setCss() {}, dispose() {} });
  runtime.register({ ...host.createNativePageModule((ctrl) => runtime.registerNativePageController(ctrl)), onRemountCheck: undefined });
  return { ...model, container };
}

test('opening Modes during a quick unmute cannot play native notes until the bridge confirms', async (t) => {
  const { calls, runtime, ctx, config, container } = nativePage(t);
  const state = structuredClone(config());
  Object.assign(state.sensory, { muted: true, acousticEngine: 'native-grand', pianoMode: 'piano', pianoTypingMode: 'keymap' });
  runtime.sync({ config: state });
  const unmute = host.applyStageSettings(ctx, { sensory: { muted: false } });
  runtime.openNativePage('stage');
  const base = page.buildFallbackSnapshot(ctx);
  base.sensory.nativeAudioAvailable = true;
  calls.find((call) => call.method === 'studio.getSnapshot').resolve(base);
  for (let i = 0; i < 60 && !container.by('class', 'oasis-stage-keys'); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(container.by('class', 'oasis-stage-keys'));
  const play = () => container.by('class', 'oasis-btn primary oasis-stage-listen').fire('click');
  const notes = () => calls.filter((call) => call.method === 'sensory.pianoNotes').length;
  await play();
  assert.equal(notes(), 0);
  calls.find((call) => call.method === 'settings.patch').resolve({ ok: true });
  await unmute;
  await play();
  assert.equal(notes(), 1);
});

test('Modes and quick controls preserve click order across slow writes, including failure rollback', async (t) => {
  const { calls, runtime, ctx, config, container } = nativePage(t);
  runtime.sync({});
  runtime.openNativePage('stage');
  const scene = (id) => container.by('data-scene', id);
  const selected = (id) => {
    assert.equal(config().scene, id);
    assert.equal(scene(id).getAttribute('aria-pressed'), 'true');
  };
  const writes = () => calls.filter((call) => call.method === 'settings.setScene');
  await scene('stage').fire('click');
  await scene('studio').fire('click');
  selected('studio');
  ctx.setScene('zen');
  selected('zen');
  for (const [index, id] of ['stage', 'studio', 'zen'].entries()) {
    assert.equal(writes().length, index + 1);
    assert.equal(writes()[index].params.scene, id);
    writes()[index].resolve({ ok: true });
    await new Promise(setImmediate);
    selected('zen');
  }
  await scene('stage').fire('click');
  assert.equal(host.awaitingSound(ctx), true);
  writes()[3].reject(new Error('offline'));
  await new Promise(setImmediate);
  selected('zen');
  assert.equal(config().sensory.muted, true);
  assert.match(container.by('role', 'alert').textContent, /offline/);
});

test('a newly audible volume or voice waits for confirmation while ordinary level edits do not', async (t) => {
  const { calls, ctx, config } = fixture(t, 'stage');
  const write = async (sensory, pending, accepted = true) => {
    const action = host.applyStageSettings(ctx, { sensory });
    assert.equal(host.awaitingSound(ctx), pending);
    calls.at(-1).resolve({ ok: accepted });
    await action;
    assert.equal(host.awaitingSound(ctx), false);
  };
  await write({ acousticEngine: 'native-grand' }, true, false);
  assert.equal(config().sensory.acousticEngine, 'felt');
  await write({ volume: .4 }, false);
  await write({ volume: 0 }, false);
  await write({ volume: .3 }, true);
});

test('palette separates Stage from Modes and never previews songs during an unconfirmed switch', async (t) => {
  const { ctx, calls } = fixture(t, 'zen');
  const commands = () => host.buildCommandPaletteItems(ctx);
  const find = (id) => commands().find((entry) => entry.id === id);
  const stage = find('scene:stage');
  assert.ok(host.scorePaletteQuery('stage', stage) > host.scorePaletteQuery('stage', find('tab:stage')));
  assert.equal(stage.subtitle, ctx.t('oasis.mode.stageHint'));
  const previews = [];
  ctx.previewMelodyTrack = (id) => previews.push(id);
  ctx.patchConfig = () => {};
  const pending = host.applyStageSettings(ctx, 'stage');
  const track = find('track:nocturne');
  track.run();
  assert.equal(previews.length, 0);
  calls[0].resolve({ ok: true });
  await pending;
  track.run();
  assert.deepEqual(previews, ['nocturne']);
  const mute = host.applyStageSettings(ctx, { sensory: { muted: true } });
  const current = find('scene:stage');
  assert.equal(current.active, true);
  assert.ok(current.subtitle.includes(ctx.t('oasis.stage.muted')));
  current.run();
  calls[1].resolve({ ok: true });
  await mute;
  assert.equal(calls.length, 2);
});

test('cold page retries once, offers recovery, and ignores a previous mount resolving late', async t => {
  const { runtime, container, calls } = nativePage(t);
  delete globalThis.OasisStudio;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const loads = () => calls.filter(c => c.params?.event === 'loadNativeStudio');
  const flush = () => new Promise(setImmediate);
  runtime.sync({});
  runtime.openNativePage('stage');
  assert.equal(loads().length, 1);
  assert.ok(container.by('role', 'status'));
  runtime.closeNativePage(false);
  assert.equal(container.childNodes.length, 0);
  runtime.openNativePage('stage');
  assert.equal(loads().length, 2);
  loads()[0].resolve({ loaded: true });
  loads()[1].reject(new Error('host is starting'));
  await flush();
  t.mock.timers.tick(600);
  assert.equal(loads().length, 3);
  loads()[2].resolve({ ok: false, loaded: false });
  await flush();
  t.mock.timers.tick(60000);
  assert.equal(loads().length, 3);
  const [retry, close] = container.all(n => n.tagName === 'button');
  assert.ok(retry && close);
  await retry.fire('click');
  assert.equal(loads().length, 4);
  globalThis.OasisStudio = studioEmbedded;
  loads()[3].resolve({ ok: true, loaded: true });
  await flush();
  assert.ok(container.by('data-layout', 'full'));
  assert.equal(container.by('data-page', 'stage').getAttribute('aria-current'), 'page');
  runtime.closeNativePage(false);
});

test('a stalled Studio bridge never traps the user behind a blank page', async t => {
  const { runtime, container, calls } = nativePage(t);
  delete globalThis.OasisStudio;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  runtime.sync({});
  runtime.openNativePage('live');
  t.mock.timers.tick(15000);
  const buttons = container.all(n => n.tagName === 'button');
  assert.equal(buttons.length, 2);
  await buttons[1].fire('click');
  globalThis.OasisStudio = studioEmbedded;
  calls.find(c => c.params?.event === 'loadNativeStudio').resolve({ loaded: true });
  await new Promise(setImmediate);
  assert.equal(container.childNodes.length, 0);
});
