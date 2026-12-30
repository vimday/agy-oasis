import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { createDefaultSnapshot, createOasisI18n, OasisApp, render, h, presetPatch } = await loadStudio();
const en = createOasisI18n('en');
const label = (key) => en.tOasis(key);

function mount(t, save, initial = {}) {
  const cleanup = installDocument();
  const root = new TestElement('div');
  const snapshot = createDefaultSnapshot();
  snapshot.language = 'en';
  snapshot.theme = { ...snapshot.theme, ...presetPatch('mist'), hue: 257, applyToHost: true, enabled: true, ...initial };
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

test('Compare pins tuned colors, previews all 42 palettes and cancels without writing', async (t) => {
  const { root, start, writes, preset, apply, button, panels, tune } = mount(t);
  const original = root.by('class', 'oasis-preview-composer').textContent;
  await start();
  const [baseline, initial] = panels().map((panel) => panel.textContent);
  assert.ok(baseline.startsWith(label('oasis.theme.baseline')));
  assert.ok(baseline.includes(original.slice(0, 7)));
  assert.notEqual(apply().getAttribute('disabled'), null);
  const cards = root.all((el) => el.getAttribute('data-preset'));
  assert.equal(cards.length, 42);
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

const { encodeThemeShareCode: encode, decodeThemeShareCode: decode, paletteOf } =
  await loadWorkspaceModule('studio-ui', 'components/theme-palette');
const { getPresetMeta } = await loadWorkspaceModule('theme-engine');
const { resolvePreviewSeed, resolvePreviewTokens } = await loadWorkspaceModule('studio-ui', 'host-theme-detect');
const legacyCode = payload => 'oasis1:' + Buffer.from(JSON.stringify(payload)).toString('base64url');

test('every palette reproduces the same preview on every other same-polarity preset, including old share codes', () => {
  let count = 0;
  for (const dark of [true, false]) {
    const presets = getPresetMeta().filter(p => p.adaptive || dark === (p.mode === 'dark')).map(p => presetPatch(p.id));
    for (const source of presets) {
      const patch = decode(encode(source));
      const original = resolvePreviewTokens(source, dark);
      const seed = resolvePreviewSeed(source, dark);
      // Previous releases sent values from the visible sliders only.
      const old = decode(legacyCode({
        v: 1, p: source.preset, m: source.mode, l: seed.baseL, h: seed.accentHue, c: seed.accentChroma,
        k: seed.contrast, sc: seed.surfaceChroma, w: seed.warmth, s: source.surfaceStyle,
      }));
      assert.deepEqual(resolvePreviewTokens(old, dark), original, source.preset);
      for (const target of presets) {
        if (source.preset === target.preset) continue;
        const result = { ...target, ...patch };
        assert.deepEqual(result, source);
        assert.deepEqual(resolvePreviewTokens(result, dark), original);
        count++;
      }
    }
  }
  assert.equal(count, 1562);
});

test('sharing preserves full numeric precision and explicit defaults without including host settings or fonts', () => {
  const local = { applyToHost: true, applyTypographyToHost: true, enabled: true, monoFontFamily: 'Local', customCssTheme: 'local' };
  const palette = {
    ...presetPatch('prism'), stepDeltaL: 0.02483, surfaceHue: 263.7234, inkWarmth: -0.034678, hue: 214.6,
    surfaceChroma: 0.00125, contrast: 1.03445, chroma: 0.1291, lightness: 0.90123456,
  };
  const code = encode({ ...palette, ...local });
  assert.deepEqual(decode(code), palette);
  assert.deepEqual(paletteOf({ ...palette, ...local }), palette);
  const payload = JSON.parse(Buffer.from(code.split(':')[1], 'base64url'));
  assert.deepEqual([payload.sg, payload.eh, payload.cw, payload.bt, payload.cl], [0, 0, 0, 1, 0]);
  assert.ok(!JSON.stringify(payload).includes('Local'));
  assert.deepEqual(decode(legacyCode({ ...payload, ...local })), palette);
  for (const bad of [{ v: 2 }, { h: '42' }, { iw: {} }, { m: 'unknown' }, { cw: 2 }, { p: 'other' }]) {
    assert.equal(decode(legacyCode({ ...payload, ...bad })), null);
  }
});

async function pasteTheme(root, code) {
  if (!root.by('aria-label', label('oasis.theme.importCode'))) await root.by('class', 'oasis-craft-toggle').fire('click');
  const input = root.by('aria-label', label('oasis.theme.importCode'));
  input.value = code;
  await input.fire('input');
  return input;
}

test('the same specimen and complete imported palette survive compare, apply, reopen and undo', async t => {
  const original = { ...presetPatch('prism'), compactLayout: true, surfaceGrain: true, userBubbleTint: false };
  const source = { ...presetPatch('nocturne'), editorialHeadings: true, syntaxStyle: 'mono', surfaceHue: 7.12 };
  const { root, writes, start, apply, panels, button, show, snapshot } = mount(t, undefined, original);
  const specimen = root.by('class', 'oasis-specimen').textContent;
  for (const sample of ['Reviewing', 'git diff src/ui.ts', '18', '// colors', '+14', '−3']) assert.ok(specimen.includes(sample));
  await start();
  const input = await pasteTheme(root, encode(source));
  await input.fire('keydown', { key: 'Enter', isComposing: true });
  assert.notEqual(apply().getAttribute('disabled'), null);
  await button('oasis.theme.importCode').fire('click');
  assert.deepEqual(writes, []);
  assert.ok(!root.textContent.includes(label('oasis.theme.importedCode')));
  const [base, candidate] = panels();
  assert.equal(base.by('class', 'oasis-specimen').textContent, candidate.by('class', 'oasis-specimen').textContent);
  assert.ok(!base.by('class', 'oasis-truncate').style.fontFamily);
  assert.match(candidate.by('class', 'oasis-truncate').style.fontFamily, /Newsreader/);
  await apply().fire('click');
  assert.deepEqual(writes, [source]);
  show({ ...snapshot, theme: { ...snapshot.theme, ...writes[0] } });
  await root.by('data-page', 'general').fire('click');
  await root.by('data-page', 'atelier').fire('click');
  await button('oasis.studio.undo').fire('click');
  assert.deepEqual(writes[1], original);
});

test('direct import waits for the host reply and preserves the code for a retry after rejection', async t => {
  let complete;
  const { root, writes, button } = mount(t, () => new Promise(resolve => { complete = resolve; }));
  const code = encode({ ...presetPatch('prism'), editorialHeadings: true });
  const input = await pasteTheme(root, code);
  await button('oasis.theme.importCode').fire('click');
  assert.ok(!root.textContent.includes(label('oasis.theme.importedCode')));
  complete({ ok: false });
  await wait(0);
  assert.equal(input.value, code);
  assert.ok(root.textContent.includes(label('oasis.atelier.themeUpdateFailed')));
  await button('oasis.theme.importCode').fire('click');
  complete({ ok: true });
  await wait(0);
  assert.ok(root.textContent.includes(label('oasis.theme.importedCode')));
  assert.deepEqual(writes, [decode(code), decode(code)]);
});

test('sharing uses saved parameters, waits for clipboard success and offers manual copy on denial', async t => {
  const source = { ...presetPatch('atelier'), mode: 'dark', circadianWarmth: true };
  const { root, button } = mount(t, undefined, source);
  const old = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const browser = {};
  Object.defineProperty(globalThis, 'navigator', { value: browser, configurable: true });
  t.after(() => { if (old) Object.defineProperty(globalThis, 'navigator', old); else delete globalThis.navigator; });
  const input = await pasteTheme(root, '');
  const share = () => button('oasis.theme.shareCode').fire('click');
  await share();
  assert.deepEqual(decode(input.value), source);
  assert.ok(root.textContent.includes(label('oasis.studio.copyFailed')));
  browser.clipboard = { writeText: async () => { throw new Error('Denied'); } };
  await root.all(el => el.tagName === 'button' && el.textContent === 'CSS Vars')[0].fire('click');
  assert.ok(root.textContent.includes(label('oasis.studio.copyFailed')));
  assert.match(root.by('aria-label', label('oasis.theme.exportTitle')).value, /--/);
  let finish;
  browser.clipboard.writeText = () => new Promise(resolve => { finish = resolve; });
  await share();
  assert.ok(!root.textContent.includes(label('oasis.theme.copiedCode')));
  finish();
  await wait(0);
  assert.ok(root.textContent.includes(label('oasis.theme.copiedCode')));
});

test('auto preview follows the host even when the active theme forces the opposite polarity', async t => {
  const { preset, panels, show, snapshot, root } = mount(t);
  show({ ...snapshot, language: 'auto', hostAppearance: { isDark: true, lang: 'zh-CN' } });
  await wait(0);
  assert.match(root.by('class', 'oasis-specimen').textContent, /对照两种配色/);
  await root.by('class', 'oasis-compare-start').fire('click');
  await preset('atelier').fire('click');
  const dark = resolvePreviewTokens(presetPatch('atelier'), true);
  const [, candidate] = panels();
  assert.equal(candidate.style.backgroundColor, dark.surfaces.s1);
  await root.by('class', 'oasis-compare-actions').by('class', 'oasis-btn sm primary').fire('click');
  assert.equal(root.by('class', 'oasis-workbench').style.backgroundColor, dark.surfaces.s1);
});

test('tuning a flipped adaptive preset uses visible hue and preserves the unshifted warmth through undo', async t => {
  const source = { ...presetPatch('atelier'), mode: 'dark', circadianWarmth: true };
  const { root, writes, tune, button } = mount(t, undefined, source);
  const expected = resolvePreviewSeed({ ...source, circadianWarmth: false }, false);
  await tune(60);
  assert.equal(writes[0].warmth, expected.warmth);
  assert.equal(writes[0].lightness, expected.baseL);
  assert.equal(Number(root.by('class', 'oasis-hue-range').value), 60);
  await root.by('class', 'oasis-craft-toggle').fire('click');
  const slider = root.by('class', 'oasis-craft-body').all(el => el.getAttribute('type') === 'range')[0];
  assert.equal(Number(slider.value), expected.warmth);
  for (const tick of ['0.15', '0.25', '0.35']) {
    slider.value = tick;
    await slider.fire('input');
  }
  assert.equal(writes.length, 1);
  await slider.fire('change');
  await slider.fire('focusout');
  assert.equal(writes[1].warmth, 0.35);
  await button('oasis.studio.undo').fire('click');
  assert.equal(writes[2].warmth, expected.warmth);
});
