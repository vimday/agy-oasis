import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, TestElement } from './_studio-dom.mjs';

const [palette, actions, protocol, i18n, themes] = await Promise.all([
  loadWorkspaceModule('stage-ui', 'modules/command-palette'),
  loadWorkspaceModule('stage-ui', 'modules/command-palette-actions'),
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('theme-engine'),
]);

function setup(t) {
  const restore = installDocument();
  const make = (tag) => Object.assign(new TestElement(tag), { onmousemove: null, focus() {}, scrollIntoView() {} });
  document.createElement = make;
  document.createElementNS = (_, tag) => make(tag);
  const root = make('div');
  const options = () => root.all((node) => node.getAttribute('role') === 'option');
  const current = () => root.by('aria-selected', 'true');
  root.querySelector = current;
  const config = protocol.createDefaultOasisConfig('stage');
  const state = { config };
  const calls = [];
  const labels = i18n.createOasisI18n('en');
  let controller;
  let close;
  const ctx = {
    doc: document, bridge: {}, isDark: () => false, syncPartial() {}, getState: () => state,
    t: (key) => labels.t(key), openNativePage: (page) => calls.push(page), setScene: (id) => calls.push(id),
    patchConfig: (patch) => calls.push(patch), toggleMute: () => calls.push('mute'), togglePopover: () => calls.push('controls'),
    anchors: { mountShadowHost: () => ({ container: root, host: make('div'), dispose() {} }) },
    floating: {
      register: ({ onClose }) => { close = onClose; return () => {}; },
      hasOpenModal: () => false, closeAll() {}, open() {}, close: () => close(),
    },
  };
  const mod = palette.createCommandPaletteModule((ctrl) => { controller = ctrl; });
  mod.mount(ctx);
  t.after(() => { mod.dispose(); restore(); });
  return {
    root, mod, ctx, config, state, calls, options, current,
    open: (query) => controller.toggle(query),
    key: (key, flags) => root.firstChild.fire('keydown', { key, ...flags }),
    input: () => root.by('role', 'combobox'),
    search: async (value) => {
      const input = root.by('role', 'combobox');
      input.value = value;
      await input.fire('input');
    },
  };
}

test('recent navigation is bounded to three unique Studio page IDs, scoped to the window and cleared on disposal', async (t) => {
  const { open, key, ctx, root, mod, calls, options, current, input, search } = setup(t);
  for (const [query, page] of [['live', 'live'], ['sync', 'sync'], ['stats', 'stats'], ['Appearance', 'atelier'], ['sync', 'sync']]) {
    open(query);
    await key('Enter');
    assert.equal(calls.at(-1), page);
    assert.equal(root.childNodes.length, 0);
  }
  open('Obsidian');
  await key('Enter');
  assert.equal(calls.at(-1).theme.preset, 'obsidian');
  open('private user text');
  await key('Escape');
  open();
  assert.equal(input().value, '');
  const recent = () => root.by('aria-label', ctx.t('oasis.palette.recent'));
  assert.deepEqual(recent().all((el) => el.getAttribute('role') === 'option').map((el) => el.title || el.getAttribute('title')),
    ['Sync', 'Appearance', 'Usage']);
  assert.equal(current().getAttribute('title'), 'Sync');
  assert.equal(options().filter((el) => el.getAttribute('title') === 'Sync').length, 1);
  await search('webdav ssh');
  assert.equal(recent(), undefined);
  assert.equal(current().getAttribute('title'), 'Sync');
  await search('  ');
  assert.ok(recent());
  mod.dispose();
  mod.mount(ctx);
  open();
  assert.equal(recent(), undefined);
});

test('groups preserve the best hit and present each command once, with exact preset colors and localized aliases', async (t) => {
  const { open, ctx, root, search, current, options, input } = setup(t);
  open('Ｏｂｓｉｄｉａｎ');
  assert.equal(current().getAttribute('title'), 'Obsidian');
  const chip = current().by('class', 'oasis-cp-chip');
  const { preview } = themes.getPresetMeta('obsidian');
  assert.equal(chip.style.background, preview.s1);
  assert.equal(chip.style.color, preview.primary);
  assert.equal(input().getAttribute('aria-activedescendant'), current().getAttribute('id'));
  await search('赛博朋克');
  const groups = root.all((node) => node.getAttribute('role') === 'group').map((node) => node.getAttribute('aria-label'));
  assert.ok(groups.length >= 3);
  assert.equal(groups.length, new Set(groups).size);
  assert.ok(options().filter((node) => node.getAttribute('title').includes('Cyberpunk')).length >= 2);
  const all = actions.buildCommandPaletteItems(ctx, Array.from({ length: 8 }, (_, i) => ({
    source: 'app', conversationId: 'session' + i, title: 'Same title',
  })));
  const hits = actions.paletteResults([...all, ...all], '', ['conv:session1', 'theme:mist', 'action:recap'], 'History');
  assert.equal(hits.length, new Set(hits.map((item) => item.id)).size);
  assert.equal(hits.filter((item) => item.id.startsWith('conv:')).length, 4);
  assert.ok(!hits.some((item) => item.group === 'History'));
});

test('IME, repeat, modified Enter and synthetic pointer movement cannot trigger or move the keyboard selection', async (t) => {
  const { open, key, input, options, current, search, calls } = setup(t);
  open();
  const first = current();
  for (const flags of [{ isComposing: true }, { keyCode: 229 }, { defaultPrevented: true },
    { repeat: true }, { altKey: true }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }]) await key('Enter', flags);
  await key('Escape', { isComposing: true });
  await key('ArrowDown', { keyCode: 229 });
  assert.equal(current(), first);
  await key('ArrowUp');
  assert.equal(current(), options().at(-1));
  await first.fire('mousemove', { movementX: 0, movementY: 0 });
  assert.equal(current(), options().at(-1));
  await key('ArrowDown');
  assert.equal(current(), first);
  await search('No hits anywhere 94911');
  assert.equal(input().getAttribute('aria-activedescendant'), null);
  await key('Enter');
  assert.deepEqual(calls, []);
});

test('a changed toggle or removed row cannot turn Enter into a new action, including between host updates', async (t) => {
  const { open, mod, ctx, key, calls, config, current, search } = setup(t);
  Object.assign(config.sensory, { acousticEngine: 'felt', muted: false });
  open('mute');
  assert.equal(current().getAttribute('title'), ctx.t('oasis.audio.mute'));
  config.sensory.muted = true;
  await key('Enter');
  assert.equal(current(), undefined);
  assert.deepEqual(calls, []);
  await key('ArrowDown');
  assert.equal(current().getAttribute('title'), ctx.t('oasis.audio.unmute'));
  config.sensory.muted = false;
  mod.update(ctx);
  await key('Enter');
  assert.equal(current(), undefined);
  assert.deepEqual(calls, []);
  await search('stats');
  await key('Enter');
  assert.deepEqual(calls, ['stats']);
});

test('late session data never steals selection or reappears after closing or disabling telemetry', async (t) => {
  const { open, mod, ctx, key, root, config, current, options } = setup(t);
  const requests = [];
  ctx.bridge.rpc = () => new Promise((resolve) => requests.push(resolve));
  const finish = async (index, title) => {
    requests[index]({ conversations: [{ source: 'app', conversationId: 'session', title }] });
    await new Promise(setImmediate);
  };
  open('webdav');
  await key('Escape');
  open('webdav');
  await finish(0, 'Webdav abandoned');
  assert.ok(!root.textContent.includes('abandoned'));
  config.telemetry.enabled = false;
  mod.update(ctx);
  config.telemetry.enabled = true;
  mod.update(ctx);
  await finish(1, 'Webdav disabled');
  assert.ok(!root.textContent.includes('disabled'));
  await finish(2, 'Webdav');
  assert.equal(options()[0].getAttribute('title'), 'Webdav');
  assert.equal(current().getAttribute('title'), 'Sync');
  await key('ArrowUp');
  assert.equal(current().getAttribute('title'), 'Webdav');
  config.telemetry.enabled = false;
  mod.update(ctx);
  assert.equal(current(), undefined);
  assert.ok(!root.textContent.includes('Webdav'));
  await key('Enter');
  assert.ok(root.firstChild);
});

test('compact and export do not follow an active conversation switch, and mirrored audio stays unavailable', async (t) => {
  const { open, state, config, ctx, mod, key, calls, current, search } = setup(t);
  ctx.triggerCompact = () => calls.push('compact');
  ctx.exportActiveMarkdown = () => calls.push('export');
  state.activeConversation = { conversationId: 'a' };
  open('compact');
  assert.equal(current().getAttribute('title'), ctx.t('oasis.telemetry.compactNow'));
  state.activeConversation = { conversationId: 'b' };
  await key('Enter');
  assert.equal(current(), undefined);
  await search('exportMd');
  assert.equal(current().getAttribute('title'), ctx.t('oasis.session.exportMd'));
  state.activeConversation = { conversationId: 'c' };
  mod.update(ctx);
  await key('Enter');
  assert.equal(current(), undefined);
  config.sensory.autoMuteOnMirror = true;
  state.isScreenMirrored = true;
  await search('mute');
  assert.equal(current().getAttribute('aria-disabled'), 'true');
  await key('Enter');
  assert.ok(current());
  assert.deepEqual(calls, []);
});
