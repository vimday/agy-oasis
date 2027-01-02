import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const protocol = await loadWorkspaceModule('protocol');
const themeEngine = await loadWorkspaceModule('theme-engine');
const cliThemes = await loadWorkspaceModule('theme-engine', 'agy-cli-themes');
const i18n = await loadWorkspaceModule('i18n');
const sensory = await loadWorkspaceModule('sensory-engine');
const pianoPalettes = await loadWorkspaceModule('sensory-engine', 'piano-palettes');
const studioTheme = await loadWorkspaceModule('studio-ui', 'studio-theme');

const FLAT_IDS = ['ocean', 'palenight', 'oceanic', 'darker'];

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbDist(a, b) {
  const [ar, ag, ab] = hexRgb(a);
  const [br, bg, bb] = hexRgb(b);
  return Math.hypot(ar - br, ag - bg, ab - bb);
}

describe('v2.24.0 Flat Borderless Material-inspired Theme Suite', () => {
  it('registers ocean (adaptive), palenight, oceanic, and darker with exact target surfaces, WCAG contrast, piano palettes, rings, and 13 locales', () => {
    assert.equal(protocol.THEME_PRESET_IDS.length, 42);
    assert.equal(themeEngine.THEME_PRESETS.length, 42);

    const targets = {
      oceanDark: { hex: '#0F111A', pri: '#80CBC4', maxDist: 2, minFg: 14.5, minPri: 9.5, minMut: 5.0 },
      oceanLight: { hex: '#FAFAFA', pri: '#01796B', maxDist: 4, minFg: 16.0, minPri: 5.0, minMut: 5.5 },
      palenight: { hex: '#292D3E', pri: '#C792EA', maxDist: 2, minFg: 10.5, minPri: 5.5, minMut: 4.5 },
      oceanic: { hex: '#263238', pri: '#80CBC4', maxDist: 2, minFg: 10.0, minPri: 7.0, minMut: 4.5 },
      darker: { hex: '#212121', pri: '#80CBC4', maxDist: 2, minFg: 12.5, minPri: 8.5, minMut: 4.7 },
    };

    for (const id of FLAT_IDS) {
      assert.ok(protocol.THEME_PRESET_IDS.includes(id), `${id} in protocol`);
      const preset = themeEngine.getThemePreset(id);
      assert.equal(preset.flat, true, `${id} marked flat`);
      assert.ok(pianoPalettes.DARK_PIANO_PALETTES[id], `${id} dark piano palette`);
      const ring = sensory.resolvePerimeterStops(id, true, 0);
      assert.match(ring.c1, /^#[0-9a-f]{6}$/i, `${id} perimeter ring c1`);
      for (const locale of protocol.LocaleCodeSchema.options) {
        const t = i18n.createOasisI18n(locale);
        const label = t.tOasis(`oasis.theme.${id}`);
        assert.ok(label && !label.startsWith('oasis.theme.'), `${locale}:${id} translated`);
        const flatLabel = t.tOasis('oasis.theme.flatBorderless');
        assert.ok(flatLabel && !flatLabel.startsWith('oasis.theme.'), `${locale}:flatBorderless translated`);
      }
    }
    assert.ok(pianoPalettes.LIGHT_PIANO_PALETTES.ocean, 'ocean light piano palette');

    const oceanPreset = themeEngine.getThemePreset('ocean');
    assert.equal(oceanPreset.adaptive, true);
    assert.ok(oceanPreset.seeds?.dark && oceanPreset.seeds?.light, 'ocean has explicit dark and light seeds');
    const oceanDark = themeEngine.generateThemeTokens(oceanPreset.seeds.dark);
    const oceanLight = themeEngine.generateThemeTokens(oceanPreset.seeds.light);
    assert.ok(rgbDist(oceanDark.surfaces.s1, targets.oceanDark.hex) <= targets.oceanDark.maxDist, `ocean dark s1=${oceanDark.surfaces.s1}`);
    assert.ok(rgbDist(oceanDark.accent.primary, targets.oceanDark.pri) <= 3, `ocean dark pri=${oceanDark.accent.primary}`);
    assert.ok(oceanDark.contrastReport.foregroundOnS1 >= targets.oceanDark.minFg);
    assert.ok(oceanDark.contrastReport.primaryOnS1 >= targets.oceanDark.minPri);
    assert.ok(oceanDark.contrastReport.mutedOnS1 >= targets.oceanDark.minMut);

    assert.ok(rgbDist(oceanLight.surfaces.s1, targets.oceanLight.hex) <= targets.oceanLight.maxDist, `ocean light s1=${oceanLight.surfaces.s1}`);
    assert.ok(rgbDist(oceanLight.accent.primary, targets.oceanLight.pri) <= 3, `ocean light pri=${oceanLight.accent.primary}`);
    assert.ok(oceanLight.contrastReport.foregroundOnS1 >= targets.oceanLight.minFg);
    assert.ok(oceanLight.contrastReport.primaryOnS1 >= targets.oceanLight.minPri);
    assert.ok(oceanLight.contrastReport.mutedOnS1 >= targets.oceanLight.minMut);

    for (const id of ['palenight', 'oceanic', 'darker']) {
      const tokens = themeEngine.generatePresetTokens(id);
      const spec = targets[id];
      assert.ok(rgbDist(tokens.surfaces.s1, spec.hex) <= spec.maxDist, `${id} s1=${tokens.surfaces.s1} vs ${spec.hex}`);
      assert.ok(rgbDist(tokens.accent.primary, spec.pri) <= 3, `${id} pri=${tokens.accent.primary} vs ${spec.pri}`);
      assert.ok(tokens.contrastReport.foregroundOnS1 >= spec.minFg, `${id} fg=${tokens.contrastReport.foregroundOnS1}`);
      assert.ok(tokens.contrastReport.primaryOnS1 >= spec.minPri, `${id} pri=${tokens.contrastReport.primaryOnS1}`);
      assert.ok(tokens.contrastReport.mutedOnS1 >= spec.minMut, `${id} mut=${tokens.contrastReport.mutedOnS1}`);
    }

    // Darker must be zero-cast neutral matte charcoal
    const darkerS1 = hexRgb(themeEngine.generatePresetTokens('darker').surfaces.s1);
    assert.ok(Math.max(...darkerS1) - Math.min(...darkerS1) <= 2, `darker s1 neutral RGB=${darkerS1.join(',')}`);
  });

  it('compiles curated soft-pastel Material syntax, italic JSX attrs, flat borderless CSS, and High-Contrast toggle cleanly', () => {
    const palenight = themeEngine.getThemePreset('palenight');
    const flatCss = themeEngine.compileSeedToCss(palenight.seed, {
      themeId: 'palenight',
      italicFontFamily: 'Maple Mono NF CN',
      italicKeywords: true,
    }).css;

    // Soft-pastel Material syntax tokens
    for (const hex of ['#c792ea', '#89ddff', '#82aaff', '#c3e88d', '#f78c6c', '#ffcb6b', '#f07178']) {
      assert.ok(flatCss.includes(hex), `palenight CSS includes ${hex}`);
    }
    // Italic HTML/JSX attributes under italicKeywords + Prism syntax color mapping
    assert.ok(flatCss.includes('.hljs-attr') && flatCss.includes('.token.attr-name'), 'italic JSX/HTML attribute selectors');
    // Flat borderless structural rules (valid zero-shadow prevents IACVT, straight left sidebar bar + matching --oasis-row-bg, straight inset composer underline)
    assert.ok(flatCss.includes('--sidebar:var(--oasis-s1)!important'), 'monolithic flat sidebar matches canvas S1');
    assert.ok(flatCss.includes('--vscode-sideBar-background:var(--oasis-s1)!important'), 'monolithic flat VS Code/Monaco sidebar matches canvas S1');
    assert.ok(flatCss.includes('--oasis-hi:0 0 0 0 transparent!important'), 'valid CSS shadow token (never none) preserves floating drop shadows');
    assert.ok(!flatCss.includes('--oasis-b1:transparent!important'), 'never zeroes --oasis-b1 globally (preserves tables/controls/charts)');
    assert.ok(flatCss.includes('box-shadow:inset 0 -2px 0 var(--primary)!important'), 'active tab 2px bottom accent underline');
    assert.ok(flatCss.includes('border-radius:8px!important;box-shadow:inset 3px 0 0 var(--primary),inset 0 0 0 1px color-mix(in srgb,var(--primary) 26%,transparent)!important'), 'crisp 3px left sidebar accent bar + hairline rim on 8px active pill');
    assert.ok(flatCss.includes('--oasis-row-bg:color-mix(in srgb,var(--primary) 13%,var(--oasis-s2))!important'), 'selected sidebar row uses distinct 13% primary velvet step on s2');
    assert.ok(flatCss.includes('background-image:linear-gradient(90deg,transparent var(--oasis-r-xl,16px),var(--oasis-beam-0) 14%,var(--oasis-beam-1) 38%,var(--oasis-beam-2) 66%,var(--oasis-beam-3) 86%,transparent calc(100% - var(--oasis-r-xl,16px)))!important'), 'prismatic inset composer focus underline when outer ring absent');

    // High-Contrast bordered override on flat preset cleanly omits THEME_FLAT_CSS
    const borderedCss = themeEngine.compileSeedToCss(palenight.seed, {
      themeId: 'palenight',
      flatBorderless: false,
    }).css;
    assert.ok(!borderedCss.includes('--oasis-hi:0 0 0 0 transparent!important'), 'flatBorderless:false restores borders');

    // Opt-in flat borderless mode on any classic preset (e.g. nocturne)
    const nocturneFlat = themeEngine.compileSeedToCss(themeEngine.getThemePreset('nocturne').seed, {
      themeId: 'nocturne',
      flatBorderless: true,
    }).css;
    assert.ok(nocturneFlat.includes('--oasis-hi:0 0 0 0 transparent!important'), 'classic preset can opt into flatBorderless');

    // Dark menuHover must stay lighter than s4 even on lighter dark presets (oceanic/palenight)
    for (const id of ['oceanic', 'palenight']) {
      const t = themeEngine.generatePresetTokens(id);
      assert.ok(themeEngine.hexToOklch(t.interactions.menuHover).l > themeEngine.hexToOklch(t.surfaces.s4).l + 0.02, `${id} menuHover brighter than s4`);
    }

    // Ocean Light curated pastel syntax & visible CLI border (s0, not s2 white-on-white)
    const oceanLightCss = themeEngine.compileSeedToCss(themeEngine.getThemePreset('ocean').seed, {
      themeId: 'ocean',
    }).css;
    for (const hex of ['#7c4dff', '#4d7c22', '#2e5be0', '#007c8a']) {
      assert.ok(oceanLightCss.includes(hex), `ocean light CSS includes ${hex}`);
    }
    const cliOcean = cliThemes.buildAgyCliPresetTheme('ocean');
    assert.equal(cliOcean.colors.border, themeEngine.generateThemeTokens(themeEngine.getThemePreset('ocean').seeds.light).surfaces.s0);

    // agy CLI export inherits curated Material syntax and subtle flat border
    const cliPalenight = cliThemes.buildAgyCliPresetTheme('palenight');
    assert.equal(cliPalenight.code.keyword, '#c792ea');
    assert.equal(cliPalenight.code.string, '#c3e88d');
    assert.equal(cliPalenight.code.function, '#82aaff');
    assert.equal(cliPalenight.code.number, '#f78c6c');
    assert.equal(cliPalenight.code.type, '#ffcb6b');
  });

  it('syncs flatBorderless across Studio theme state, Appearance preset selection, toggle switch, Reset, and Undo', async (t) => {
    const { createDefaultSnapshot, createOasisI18n, OasisApp, render, h, presetPatch } = await loadStudio();
    const en = createOasisI18n('en');

    const flatTheme = { ...createDefaultSnapshot().theme, ...presetPatch('palenight'), applyToHost: true, enabled: true };
    const flatStudio = studioTheme.resolveStudioThemeState(flatTheme, true);
    assert.equal(flatStudio.flat, true);
    assert.equal(flatStudio.vars['--oasis-rail-bg'], flatStudio.vars['--oasis-s0']);
    assert.equal(flatStudio.vars['--oasis-card-border'], 'transparent');
    assert.equal(flatStudio.vars['--oasis-card-shadow'], 'none');
    assert.equal(flatStudio.vars['--oasis-hi-edge'], '0 0 0 0 transparent');
    assert.notEqual(flatStudio.vars['--oasis-b1'], 'transparent');

    const borderedStudio = studioTheme.resolveStudioThemeState({ ...flatTheme, flatBorderless: false }, true);
    assert.equal(borderedStudio.flat, false);
    assert.notEqual(borderedStudio.vars['--oasis-card-border'], 'transparent');
    assert.ok(borderedStudio.vars['--oasis-card-shadow'].includes('inset 0 1px 0'));

    const cleanup = installDocument();
    const root = new TestElement('div');
    const writes = [];
    const snapshot = createDefaultSnapshot();
    snapshot.language = 'en';
    snapshot.theme = { ...snapshot.theme, ...presetPatch('atelier'), applyToHost: true, enabled: true };
    render(h(OasisApp, {
      layoutMode: 'full',
      initialSection: 'atelier',
      transport: { updateTheme: async (patch) => { writes.push(patch); return { ok: true }; } },
      externalSnapshot: snapshot,
    }), root);
    t.after(() => { render(null, root); cleanup(); });

    // Choosing Palenight sets flatBorderless: true
    await root.by('data-preset', 'palenight').fire('click');
    assert.equal(writes.at(-1)?.preset, 'palenight');
    assert.equal(writes.at(-1)?.flatBorderless, true);

    const flatSwitch = root.by('aria-label', en.tOasis('oasis.theme.flatBorderless'));
    assert.equal(flatSwitch.getAttribute('checked'), 'true');

    // Toggling off Flat Borderless switches to bordered High-Contrast and enables Reset
    flatSwitch.checked = false;
    await flatSwitch.fire('change');
    assert.deepEqual(writes.at(-1), { flatBorderless: false, surfaceStyle: 'layered' });

    const resetBtn = root.all((n) => n.tagName === 'button' && n.textContent.trim() === en.tOasis('oasis.theme.resetPreset'))[0];
    assert.equal(resetBtn.getAttribute('disabled'), null, 'Reset enabled after toggling flatBorderless');

    // Undo restores flatBorderless: true
    const undoBtn = root.all((n) => n.tagName === 'button' && n.textContent.startsWith(en.tOasis('oasis.studio.undo')))[0];
    await undoBtn.fire('click');
    assert.equal(writes.at(-1)?.flatBorderless, true);
  });
});
