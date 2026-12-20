import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { createDefaultSnapshot, createOasisI18n, OasisApp, render, h, presetPatch } = await loadStudio();
const en = createOasisI18n('en');
const label = (key) => en.tOasis(key);

function mount(t, save) {
  const cleanup = installDocument();
  const root = new TestElement('div');
  const snapshot = createDefaultSnapshot();
  snapshot.language = 'en';
  snapshot.theme = { ...snapshot.theme, ...presetPatch('mist'), hue: 257, applyToHost: true, enabled: true };
  const writes = [];
  const transport = { updateTheme: (patch) => { writes.push(patch); return save?.(patch); } };
  const show = (externalSnapshot) => render(h(OasisApp, { layoutMode: 'full', initialSection: 'atelier', transport, externalSnapshot }), root);
  show(snapshot);
  t.after(() => { render(null, root); cleanup(); });
  const button = (key) => root.all((node) => node.tagName === 'button' && node.textContent.startsWith(label(key)))[0];
  return {
    root, writes, button, show, snapshot,
    start: () => button('oasis.theme.compare').fire('click'),
    preset: (id) => root.by('data-preset', id),
    apply: () => button('oasis.action.apply'),
    panels: () => root.all((node) => node.getAttribute('class') === 'oasis-compare-card'),
    tune: async (hue) => {
      const slider = root.by('class', 'oasis-hue-range');
      slider.value = String(hue);
      await slider.fire('input');
      await slider.fire('focusout');
    },
  };
}

test('Compare pins tuned colors, previews all 14 palettes and cancels without writing', async (t) => {
  const { root, start, writes, preset, apply, button, panels, tune } = mount(t);
  const original = root.by('class', 'oasis-preview-composer').textContent;
  await start();
  const [baseline, initial] = panels().map((panel) => panel.textContent);
  assert.ok(baseline.startsWith(label('oasis.theme.baseline')));
  assert.ok(baseline.includes(original.slice(0, 7)));
  assert.notEqual(apply().getAttribute('disabled'), null);
  const cards = root.all((el) => el.getAttribute('data-preset'));
  assert.equal(cards.length, 14);
  for (const card of cards) {
    await card.fire('focusin');
    assert.ok(panels()[1].textContent.includes(card.textContent));
    await card.fire('focusout');
    assert.equal(panels()[1].textContent, initial);
    assert.equal(panels()[0].textContent, baseline);
  }
  await preset('vesper').fire('click');
  await tune(42);
  assert.equal(panels()[0].textContent, baseline);
  assert.equal(apply().getAttribute('disabled'), null);
  await preset('mist').fire('click');
  assert.equal(panels()[1].textContent, initial);
  assert.notEqual(apply().getAttribute('disabled'), null);
  await button('oasis.theme.resetPreset').fire('click');
  assert.notEqual(panels()[1].textContent, initial);
  await button('oasis.action.cancel').fire('click');
  assert.equal(root.by('class', 'oasis-preview-composer').textContent, original);
  assert.deepEqual(writes, []);
});

test('comparison edits survive navigation and commit once without changing host opt-in or CSS', async (t) => {
  const { root, start, writes, preset, apply, button, panels, tune } = mount(t);
  await start();
  await preset('vesper').fire('click');
  await tune(317);
  const selected = panels()[1].textContent;
  await preset('moss').fire('mouseenter');
  assert.ok(panels()[1].textContent.includes(label('oasis.theme.moss')));
  assert.ok(apply().textContent.includes(label('oasis.theme.vesper')));
  await preset('moss').fire('mouseleave');
  assert.equal(panels()[1].textContent, selected);
  await root.by('data-page', 'general').fire('click');
  await root.by('data-page', 'atelier').fire('click');
  assert.equal(panels()[1].textContent, selected);
  assert.deepEqual(writes, []);
  await apply().fire('click');
  assert.deepEqual(writes, [{ ...presetPatch('vesper'), hue: 317 }]);
  assert.equal(panels().length, 0);
  await button('oasis.studio.undo').fire('click');
  assert.deepEqual(writes[1], { ...presetPatch('mist'), hue: 257 });
});

test('failed apply preserves a same-preset draft for retry, Escape discards only the next comparison', async (t) => {
  let finish;
  const { root, start, writes, apply, button, panels, tune } = mount(t, () =>
    writes.length === 1 ? new Promise((resolve) => { finish = resolve; }) : { ok: true });
  await start();
  await tune(189);
  const draft = panels()[1].textContent;
  await apply().fire('click');
  assert.notEqual(apply().getAttribute('disabled'), null);
  finish({ ok: false });
  await wait(0);
  assert.equal(panels()[1].textContent, draft);
  assert.equal(button('oasis.studio.undo'), undefined);
  assert.equal(apply().getAttribute('disabled'), null);
  await apply().fire('click');
  assert.deepEqual(writes, Array(2).fill({ ...presetPatch('mist'), hue: 189 }));
  await start();
  await tune(122);
  await root.by('data-comparing', 'true').fire('keydown', { key: 'Escape' });
  assert.equal(panels().length, 0);
  assert.equal(Number(root.by('class', 'oasis-hue-range').value), 189);
  await button('oasis.studio.undo').fire('click');
  assert.equal(writes[2].hue, 257);
});

test('a refreshed host theme does not move the baseline or override the comparison draft', async (t) => {
  const { snapshot, show, panels, start, tune, writes, apply, button } = mount(t);
  await start();
  await tune(57);
  const before = panels().map((panel) => panel.textContent);
  show({ ...snapshot, theme: { ...snapshot.theme, ...presetPatch('moss'), applyToHost: false, customCssTheme: 'paper' } });
  await wait(0);
  assert.deepEqual(panels().map((panel) => panel.textContent), before);
  assert.deepEqual(writes, []);
  await apply().fire('click');
  await button('oasis.studio.undo').fire('click');
  assert.deepEqual(writes, [{ ...presetPatch('mist'), hue: 57 }, presetPatch('moss')]);
});
