import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { render, h, createDefaultSnapshot, createOasisI18n, OasisApp } = await loadStudio();
const locale = createOasisI18n('en');
const label = (key) => locale.tOasis(key);

async function waitForEditor(root) {
  for (let i = 0; i < 100; i++) {
    if (root.by('class', 'oasis-css-editor')?.getAttribute('aria-busy') === 'false') return;
    await wait(10);
  }
  assert.fail('CSS editor did not become ready');
}

function mount(t, transport) {
  const cleanup = installDocument();
  const root = new TestElement('div');
  const snapshot = createDefaultSnapshot();
  snapshot.language = 'en';
  snapshot.theme.customCssThemes = ['default', 'user'];
  snapshot.hostAppearance = { isDark: true };
  render(h(OasisApp, { layoutMode: 'full', initialSection: 'atelier', transport, externalSnapshot: snapshot }), root);
  t.after(() => { render(null, root); cleanup(); });
  return {
    root,
    field: (key) => root.by('aria-label', label(key)),
    button: (text) => root.all((e) => e.tagName === 'button' && e.textContent.startsWith(text))[0],
    open: async () => {
      const details = root.all((el) => el.tagName === 'details')[0];
      details.open = true;
      await details.fire(details.listeners.has('toggle') ? 'toggle' : 'Toggle');
      await waitForEditor(root);
    },
  };
}

const getCustomCss = async (id) => ({
  ok: true, themeId: id, css: '/* ' + id + ' */',
  themes: [{ id: 'default', name: 'Default' }, { id: 'user', name: 'User' }],
});

test('CSS drafts survive browsing and leaving Appearance, no write until save', async (t) => {
  const writes = [];
  const { root, field, open } = mount(t, {
    getCustomCss,
    updateTheme: async (patch) => writes.push(patch),
    saveCustomCss: async (id, css) => { writes.push([id, css]); return { ok: true, css }; },
  });
  await open();
  const editor = () => field('oasis.theme.customCss');
  const select = async (id) => {
    const picker = field('oasis.atelier.customCssAria');
    picker.value = id;
    await picker.fire('change');
    await waitForEditor(root);
  };
  editor().value = 'body { color: gold; }';
  await editor().fire('input');
  await select('user');
  assert.equal(editor().value, '/* user */');
  await select('default');
  assert.equal(editor().value, 'body { color: gold; }');
  await root.by('data-page', 'general').fire('click');
  await root.by('data-page', 'atelier').fire('click');
  await waitForEditor(root);
  assert.equal(editor().value, 'body { color: gold; }');
  assert.deepEqual(writes, []);
  await editor().fire('keydown', { key: 's', metaKey: true });
  assert.deepEqual(writes, [['default', 'body { color: gold; }']]);
  assert.ok(!root.textContent.includes(label('oasis.studio.unsaved')));
});

test('a duplicate ID or oversized UTF-8 text cannot overwrite existing CSS; failed save keeps draft', async (t) => {
  let attempts = 0;
  const { root, field, open } = mount(t, {
    getCustomCss, saveCustomCss: async () => { attempts++; return { ok: false }; },
  });
  await open();
  const input = field('oasis.atelier.newIdPlaceholder');
  const css = field('oasis.theme.customCss');
  input.value = 'user';
  await input.fire('input');
  await css.fire('keydown', { key: 's', ctrlKey: true });
  assert.ok(root.textContent.includes(label('oasis.studio.duplicateId')));
  input.value = '';
  await input.fire('input');
  css.value = '林'.repeat(90000);
  await css.fire('input');
  await css.fire('keydown', { key: 's', ctrlKey: true });
  assert.equal(attempts, 0);
  css.value = '/* pending */';
  await css.fire('input');
  await css.fire('keydown', { key: 's', ctrlKey: true });
  assert.equal(attempts, 1);
  assert.equal(css.value, '/* pending */');
  assert.ok(root.textContent.includes(label('oasis.atelier.cssSaveFailed')));
});

test('clicking the current palette keeps tuning and undo restores customized colors', async (t) => {
  const writes = [];
  const { root, button } = mount(t, { updateTheme: async (patch) => writes.push(patch) });
  const hue = root.by('class', 'oasis-hue-range');
  hue.value = '245';
  await hue.fire('input');
  await button(label('oasis.theme.atelier')).fire('click');
  assert.deepEqual(writes, []);
  await button(label('oasis.theme.vesper')).fire('click');
  assert.equal(writes[0].preset, 'vesper');
  await button(label('oasis.studio.undo')).fire('click');
  assert.equal(writes[1].preset, 'atelier');
  assert.equal(writes[1].hue, 245);
  assert.equal(writes[1].applyToHost, undefined);
});

test('built-in reset requires a second explicit action, and can be cancelled', async (t) => {
  const calls = [];
  const { root, button, field, open } = mount(t, {
    getCustomCss,
    resetCustomCss: async (id) => { calls.push(id); return { ok: true, css: '' }; },
  });
  await open();
  const exact = (text) => root.all((el) => el.tagName === 'button' && el.textContent === text)[0];
  await exact(label('oasis.action.reset')).fire('click');
  await button(label('oasis.action.cancel')).fire('click');
  assert.deepEqual(calls, []);
  await exact(label('oasis.action.reset')).fire('click');
  await button(label('oasis.action.reset') + ' · default').fire('click');
  assert.deepEqual(calls, ['default']);
  assert.equal(field('oasis.theme.customCss').value, '');
});

test('Appearance filters 38 presets by All/Light/Dark and hover/focus previews with zero writes', async (t) => {
  const writes = [];
  const { root } = mount(t, { updateTheme: async (patch) => writes.push(patch) });
  const cards = () => root.all((el) => el.getAttribute('class') === 'oasis-preset-card');
  const tabs = root.all((el) => el.getAttribute('role') === 'tab');
  assert.equal(cards().length, 38);
  assert.equal(tabs.length, 3);
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.atelier'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.folio'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.inkslate'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.nocturne'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.monolith'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.kanso'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.ocean'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.latte'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.solarized'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.sakura'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.porcelain'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.matcha'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.washi'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.travertine'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.rosepine'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.carbon'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.verdigris'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.bordeaux'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.titanium'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.onyx'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.palenight'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.oceanic'))));
  assert.ok(cards().some((el) => el.textContent.includes(label('oasis.theme.darker'))));
  await tabs[1].fire('click');
  assert.equal(cards().length, 19);
  assert.ok(cards().every((el) => el.getAttribute('data-mode') === 'light'));
  await tabs[2].fire('click');
  assert.equal(cards().length, 29);
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'inkslate'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'nocturne'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'monolith'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'kanso'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'ocean'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'onyx'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'palenight'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'oceanic'));
  assert.ok(cards().some((el) => el.getAttribute('data-preset') === 'darker'));
  await tabs[0].fire('click');
  assert.equal(cards().length, 38);
  const solarized = cards().find((el) => el.textContent.includes(label('oasis.theme.solarized')));
  await solarized.fire('mouseenter');
  assert.ok(root.textContent.includes('solarized'));
  await solarized.fire('mouseleave');
  await solarized.fire('focusin');
  assert.ok(root.textContent.includes('solarized'));
  await solarized.fire('focusout');
  assert.deepEqual(writes, []);
});

test('filter keys move focus and switching pages does not discard the current filter', async (t) => {
  const writes = [];
  const { root } = mount(t, { updateTheme: async (patch) => writes.push(patch) });
  const tabs = () => root.all((el) => el.getAttribute('role') === 'tab');
  const cards = () => root.all((el) => el.getAttribute('class') === 'oasis-preset-card');
  let focused;
  tabs().forEach((tab, index) => { tab.focus = () => { focused = index; }; });
  await tabs()[0].fire('keydown', { key: 'ArrowLeft' });
  assert.equal(focused, 2);
  assert.equal(cards().length, 29);
  assert.equal(root.by('role', 'tabpanel').getAttribute('aria-labelledby'), tabs()[2].getAttribute('id'));
  await cards()[0].fire('mouseenter');
  await tabs()[2].fire('keydown', { key: 'Home' });
  assert.equal(focused, 0);
  assert.equal(cards().length, 38);
  assert.match(root.by('class', 'oasis-workbench').textContent, /agy-oasis theme atelier/);
  await tabs()[0].fire('keydown', { key: 'ArrowRight' });
  await root.by('data-page', 'general').fire('click');
  await root.by('data-page', 'atelier').fire('click');
  assert.equal(tabs()[1].getAttribute('aria-selected'), 'true');
  assert.equal(cards().length, 19);
  assert.deepEqual(writes, []);
});

test('hovering the current preset preserves tuned colors and disabling host styling keeps CSS and mode', async (t) => {
  const writes = [];
  const { root, button, field } = mount(t, { updateTheme: async (patch) => writes.push(patch) });
  const hue = root.by('class', 'oasis-hue-range');
  hue.value = '297';
  await hue.fire('input');
  await hue.fire('focusout');
  const sample = () => root.by('class', 'oasis-preview-composer').textContent;
  const tuned = sample();
  await button(label('oasis.theme.atelier')).fire('mouseenter');
  assert.equal(sample(), tuned);
  await button(label('oasis.theme.vesper')).fire('mouseenter');
  assert.notEqual(sample(), tuned);
  await button(label('oasis.theme.vesper')).fire('mouseleave');
  const host = field('oasis.theme.applyToHost');
  for (const enabled of [true, false]) {
    host.checked = enabled;
    await host.fire('change');
    assert.deepEqual(writes.at(-1), { enabled, applyToHost: enabled });
    assert.equal(sample(), tuned);
  }
});

test('optimistic preset survives a round trip, failed writes never become undo targets, failed undo can retry', async (t) => {
  const calls = [];
  let reject, failUndo = true;
  const { root, button } = mount(t, { updateTheme: (patch) => {
    calls.push(patch);
    if (patch.preset === 'vesper') return new Promise((_, fail) => { reject = fail; });
    return { ok: !failUndo || patch.preset !== 'atelier' };
  } });
  const active = () => root.all((el) => el.getAttribute('class') === 'oasis-preset-card' &&
    el.getAttribute('aria-pressed') === 'true')[0].textContent;
  await button(label('oasis.theme.vesper')).fire('click');
  await root.by('data-page', 'general').fire('click');
  await root.by('data-page', 'atelier').fire('click');
  assert.equal(active(), label('oasis.theme.vesper'));
  await button(label('oasis.theme.moss')).fire('click');
  assert.equal(calls.length, 1);
  reject(new Error('offline'));
  await wait(0);
  assert.equal(active(), label('oasis.theme.moss'));
  const undo = () => button(label('oasis.studio.undo'));
  assert.ok(undo().textContent.includes(label('oasis.theme.atelier')));
  await undo().fire('click');
  assert.equal(active(), label('oasis.theme.moss'));
  failUndo = false;
  await undo().fire('click');
  assert.equal(active(), label('oasis.theme.atelier'));
  assert.equal(undo(), undefined);
});

test('reopening CSS waits for the pending save and reads the committed file', async (t) => {
  let data = '/* load */', commit;
  const reads = [];
  const { root, open, field } = mount(t, {
    getCustomCss: async (id) => {
      reads.push(data);
      return { ...await getCustomCss(id), css: data };
    },
    saveCustomCss: (_, css) => new Promise((resolve) => { commit = () => { data = css; resolve({ ok: true, css }); }; }),
  });
  await open();
  const input = field('oasis.theme.customCss');
  input.value = '/* saved text */';
  await input.fire('input');
  await input.fire('keydown', { key: 's', metaKey: true });
  await root.by('data-page', 'general').fire('click');
  await root.by('data-page', 'atelier').fire('click');
  await wait(120);
  assert.deepEqual(reads, ['/* load */']);
  commit();
  await waitForEditor(root);
  assert.equal(field('oasis.theme.customCss').value, data);
  assert.deepEqual(reads, ['/* load */', data]);
});
