import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { createDefaultSnapshot, createOasisI18n, OasisApp, render, h, presetPatch } = await loadStudio();
const en = createOasisI18n('en');
const label = (key) => en.tOasis(key);

function setup(t, updateTheme = async () => ({ ok: true })) {
  const cleanup = installDocument();
  document.createElementNS = (_, tag) => Object.assign(new TestElement(tag), { checked: false });
  const root = new TestElement('div');
  const base = createDefaultSnapshot();
  const theme = { ...base.theme, ...presetPatch('mist'), applyToHost: true, enabled: true };
  const transport = { updateTheme };
  const show = (patch = {}, target = transport) => {
    const externalSnapshot = { ...base, theme: { ...theme, ...patch }, language: 'en' };
    render(h(OasisApp, { layoutMode: 'full', initialSection: 'atelier', transport: target, externalSnapshot }), root);
  };
  show();
  t.after(() => { render(null, root); cleanup(); });
  return { root, show, theme, shell: () => root.by('class', 'oasis-shell'),
    select: (id) => root.by('data-preset', id).fire('click'),
    page: (id) => root.by('data-page', id).fire('click'),
    button: (key) => root.all((el) => el.tagName === 'button' && el.textContent.startsWith(label(key)))[0],
  };
}

test('Appearance offers one way to opt into host styling and leaves it off while browsing', async (t) => {
  const writes = [];
  const { show, button, root } = setup(t, async (patch) => writes.push(patch));
  show({ applyToHost: false, enabled: false });
  await root.by('data-preset', 'moss').fire('mouseenter');
  assert.equal(Boolean(button('oasis.theme.applyEverywhere')), false);
  const host = root.by('aria-label', label('oasis.theme.applyToHost'));
  assert.equal(host.checked, false);
  host.checked = true;
  await host.fire('change');
  assert.deepEqual(writes, [{ applyToHost: true, enabled: true }]);
});

test('theme sliders preview a long drag locally, save on release once and support undo', async (t) => {
  const writes = [];
  const { root, shell, theme, button } = setup(t, async (patch) => writes.push(patch));
  const hue = root.by('class', 'oasis-hue-range');
  const original = shell().style.getPropertyValue('--oasis-accent');
  hue.value = '50';
  await hue.fire('input');
  assert.notEqual(shell().style.getPropertyValue('--oasis-accent'), original);
  await wait(190);
  hue.value = '310';
  await hue.fire('input');
  assert.deepEqual(writes, []);
  await hue.fire('change');
  await hue.fire('focusout');
  assert.deepEqual(writes, [{ hue: 310 }]);
  await button('oasis.studio.undo').fire('click');
  assert.equal(writes.length, 2);
  assert.equal(writes[1].hue, theme.hue);
  assert.equal(shell().style.getPropertyValue('--oasis-accent'), original);
});

test('a delayed palette save respects a fresh host opt-out on another page', async (t) => {
  const action = Promise.withResolvers();
  const { show, select, shell, page, root } = setup(t, () => action.promise);
  await select('moss');
  await page('live');
  show({ enabled: false, applyToHost: false, customCssTheme: 'other' });
  action.resolve({ ok: true });
  await wait(0);
  assert.equal(shell().getAttribute('data-native'), 'true');
  await page('atelier');
  assert.equal(root.by('data-preset', 'moss').getAttribute('aria-pressed'), 'true');
  assert.equal(root.by('aria-label', label('oasis.theme.applyToHost')).checked, false);
});

test('replacing the host clears preview history and ignores completion from the previous host', async (t) => {
  const action = Promise.withResolvers();
  const { show, select, shell, button, root } = setup(t, () => action.promise);
  await select('vesper');
  show(presetPatch('solarized'), { updateTheme: async () => ({ ok: true }) });
  await wait(0);
  assert.equal(shell().getAttribute('data-oasis-theme'), 'solarized');
  action.resolve({ ok: true });
  await wait(0);
  assert.equal(root.by('data-preset', 'solarized').getAttribute('aria-pressed'), 'true');
  assert.equal(Boolean(button('oasis.studio.undo')), false);
});

test('filter tabs and comparison leave IME and modified shortcuts alone', async (t) => {
  const { root, button } = setup(t);
  const all = root.by('role', 'tab');
  for (const mods of [{ isComposing: true }, { keyCode: 229 }, { altKey: true }, { ctrlKey: true }]) {
    await all.fire('keydown', { key: 'ArrowRight', ...mods });
    assert.equal(all.getAttribute('aria-selected'), 'true');
  }
  await button('oasis.theme.compare').fire('click');
  const appearance = root.by('data-comparing', 'true');
  await appearance.fire('keydown', { key: 'Escape', keyCode: 229 });
  assert.equal(appearance.getAttribute('data-comparing'), 'true');
});

test('a rejected palette disappears even while a later independent host switch is still saving', async (t) => {
  const palette = Promise.withResolvers();
  const hostChange = Promise.withResolvers();
  const { root, select } = setup(t, (patch) => patch.preset ? palette.promise : hostChange.promise);
  await select('moss');
  const host = root.by('aria-label', label('oasis.theme.applyToHost'));
  host.checked = false;
  await host.fire('change');
  palette.resolve({ ok: false });
  await wait(0);
  assert.equal(root.by('data-preset', 'mist').getAttribute('aria-pressed'), 'true');
  assert.equal(host.checked, false);
  hostChange.resolve({ ok: true });
  await wait(0);
  assert.equal(host.checked, false);
});

test('the selected swatch follows live tuning, including comparison drafts, with no host write on cancel', async (t) => {
  const writes = [];
  const { root, button } = setup(t, async (patch) => writes.push(patch));
  const activeChip = () => root.by('data-preset', 'mist').by('class', 'oasis-palette-chip');
  const original = root.by('class', 'oasis-preview-composer').textContent.slice(0, 7);
  await button('oasis.theme.compare').fire('click');
  const hue = root.by('class', 'oasis-hue-range');
  hue.value = '320';
  await hue.fire('input');
  const candidate = root.all((el) => el.getAttribute('class') === 'oasis-compare-accent oasis-mono')[1].textContent;
  assert.notEqual(candidate, original);
  assert.ok(activeChip().by('fill', candidate));
  await button('oasis.action.cancel').fire('click');
  assert.ok(activeChip().by('fill', original));
  assert.equal(writes.length, 0);
});

test('all preset channel values match actual slider stops, including Obsidian chroma', async (t) => {
  const { root, select } = setup(t);
  for (const card of root.all((el) => el.getAttribute('data-preset'))) {
    const id = card.getAttribute('data-preset');
    await select(id);
    for (const field of ['hue', 'chroma', 'lightness']) {
      const input = root.by('class', 'oasis-' + field + '-range');
      const value = presetPatch(id)[field];
      const interval = (value - Number(input.getAttribute('min'))) / Number(input.getAttribute('step'));
      assert.ok(Math.abs(interval - Math.round(interval)) < 1e-6, id + ' ' + field);
    }
  }
});
