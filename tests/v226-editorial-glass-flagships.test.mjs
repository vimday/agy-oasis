import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const protocol = await loadWorkspaceModule('protocol');
const themeEngine = await loadWorkspaceModule('theme-engine');
const i18n = await loadWorkspaceModule('i18n');
const sensory = await loadWorkspaceModule('sensory-engine');
const pianoPalettes = await loadWorkspaceModule('sensory-engine', 'piano-palettes');
const studioTheme = await loadWorkspaceModule('studio-ui', 'studio-theme');
const appearanceStyles = await loadWorkspaceModule('studio-ui', 'styles-appearance');

describe('v2.26.0 Architectural Flagships (Monolith & Kanso), Editorial Markdown & Selective Tahoe Liquid Glass', () => {
  it('registers Monolith & Kanso dual-polarity flat flagships with AAA contrast, optical hue shift, soft semantics, pianos, rings, and 13 locales', () => {
    assert.equal(protocol.THEME_PRESET_IDS.length, 35);
    for (const id of ['monolith', 'kanso']) {
      const p = themeEngine.getThemePreset(id);
      assert.equal(p.adaptive, true, `${id} adaptive`);
      assert.equal(p.flat, true, `${id} flat`);
      assert.equal(p.school, 'flagship', `${id} flagship school`);
      assert.ok(p.seeds?.light && p.seeds?.dark);
      assert.ok(pianoPalettes.DARK_PIANO_PALETTES[id], `${id} dark piano`);
      assert.ok(pianoPalettes.LIGHT_PIANO_PALETTES[id], `${id} light piano`);
      assert.match(sensory.resolvePerimeterStops(id, true, 0).c1, /^#[0-9a-f]{6}$/i);
      assert.match(sensory.resolvePerimeterStops(id, false, 0).c1, /^#[0-9a-f]{6}$/i);

      for (const [label, seed] of [['light', p.seeds.light], ['dark', p.seeds.dark]]) {
        const t = themeEngine.generateThemeTokens(seed);
        assert.ok(t.contrastReport.foregroundOnS1 >= 14.0, `${id}:${label} AAA fg=${t.contrastReport.foregroundOnS1}`);
        assert.ok(t.contrastReport.primaryOnS1 >= 5.5, `${id}:${label} primary=${t.contrastReport.primaryOnS1}`);
        assert.ok(t.contrastReport.mutedOnS1 >= 5.0, `${id}:${label} muted=${t.contrastReport.mutedOnS1}`);
        // Low-fatigue semantic chroma envelope (no neon plastic badges) while preserving >= 4.5 AA contrast
        for (const [k, hex] of Object.entries(t.status)) {
          assert.ok(themeEngine.contrastRatio(hex, t.surfaces.s1) >= 4.5, `${id}:${label}:${k} AA`);
          assert.ok(themeEngine.hexToOklch(hex).c <= 0.16, `${id}:${label}:${k} low-fatigue chroma`);
        }
      }

      for (const locale of protocol.LocaleCodeSchema.options) {
        const tr = i18n.createOasisI18n(locale);
        for (const key of [
          `oasis.theme.${id}`, 'oasis.theme.groupFlagship', 'oasis.theme.groupLight',
          'oasis.theme.groupFlatDark', 'oasis.theme.groupClassicDark',
        ]) {
          const val = tr.tOasis(key);
          assert.ok(val && !val.startsWith('oasis.theme.'), `${locale}:${key} translated`);
        }
      }
    }

    // Optical micro-hue drift preserves s1 exact while gently cooling s0 vs warming s4 on chromatic themes
    const pal = themeEngine.generatePresetTokens('palenight');
    const h0 = themeEngine.hexToOklch(pal.surfaces.s0).h;
    const h4 = themeEngine.hexToOklch(pal.surfaces.s4).h;
    assert.notEqual(Math.round(h0), Math.round(h4), 'optical hue drift between recessed s0 and lifted s4');
  });

  it('compiles Editorial Markdown typography, Selective Tahoe Liquid Glass on overlays only, Dark Ambient Top Wash, and curated dev syntax', () => {
    const monoDark = themeEngine.compileSeedToCss(themeEngine.getThemePreset('monolith').seeds.dark, {
      themeId: 'monolith',
      flatBorderless: true,
    }).css;

    // Editorial Markdown: headings, luminous strong, accent markers, magazine blockquote, Swiss vertical-borderless tables, tinted inline code
    assert.ok(monoDark.includes('letter-spacing:-0.02em'), 'editorial heading tracking');
    assert.ok(monoDark.includes('li::marker'), 'accent list markers');
    assert.ok(monoDark.includes('border-left:0!important;border-right:0!important'), 'Swiss vertical-borderless tables');
    assert.ok(monoDark.includes('tbody tr:hover td'), 'subtle table row hover');
    assert.ok(monoDark.includes('padding:7px 13px!important;border-radius:0 7px 7px 0!important'), 'magazine blockquote');
    assert.ok(monoDark.includes('--vscode-diffEditor-insertedTextBackground'), 'harmonized diff tints');

    // Selective Tahoe Liquid Glass on floating overlays ONLY + Dark Ambient Top Wash
    assert.ok(monoDark.includes('background-color:color-mix(in srgb,var(--oasis-s4) 82%,transparent)!important;backdrop-filter:blur(20px) saturate(145%)!important'), 'Tahoe Liquid Glass overlays');
    assert.ok(monoDark.includes('radial-gradient(ellipse 75% 180px at 50% -40px,color-mix(in srgb,var(--primary) 3.8%,transparent)'), 'Dark ambient top wash');

    // Light mode omits dark ambient top wash
    const kansoLight = themeEngine.compileSeedToCss(themeEngine.getThemePreset('kanso').seeds.light, {
      themeId: 'kanso',
      flatBorderless: true,
    }).css;
    assert.ok(!kansoLight.includes('radial-gradient(ellipse 75% 180px'), 'light mode keeps pure matte without dark top wash');

    // Curated low-fatigue syntax across flagship + classic themes
    for (const [id, isDark, expectedKw] of [
      ['monolith', true, '#a5b8e8'],
      ['monolith', false, '#354c8c'],
      ['kanso', true, '#8ac4a8'],
      ['kanso', false, '#2d6650'],
      ['atelier', true, '#a6b7e8'],
      ['folio', true, '#c89b6a'],
      ['tokyonight', true, '#bb9af7'],
      ['catppuccin', true, '#cba6f7'],
      ['nord', true, '#81a1c1'],
      ['rosepine', true, '#c4a7e7'],
      ['gruvbox', true, '#fb8272'],
    ]) {
      const p = themeEngine.getThemePreset(id);
      const seed = p.seeds ? (isDark ? p.seeds.dark : p.seeds.light) : p.seed;
      const syn = themeEngine.resolvePresetSyntax(id, isDark, themeEngine.generateThemeTokens(seed).syntax);
      assert.equal(syn.keyword, expectedKw, `${id} (${isDark ? 'dark' : 'light'}) curated keyword`);
    }
  });

  it('syncs Studio typography specimen colors to the active/hovered theme and renders 4 curated aesthetic school groups', async (t) => {
    const { createDefaultSnapshot, OasisApp, render, h, presetPatch } = await loadStudio();

    // Appearance stylesheet consumes --oasis-syn-* vars rather than hardcoded hex-only rules
    assert.match(appearanceStyles.APPEARANCE_STYLES, /\.oasis-typo-kw\s*\{\s*color:\s*var\(--oasis-syn-keyword/);
    assert.match(appearanceStyles.APPEARANCE_STYLES, /\.oasis-typo-fn\s*\{\s*color:\s*var\(--oasis-syn-fn/);

    const st = studioTheme.resolveStudioThemeState(
      { ...createDefaultSnapshot().theme, ...presetPatch('kanso'), mode: 'dark', applyToHost: true, enabled: true },
      true,
    );
    assert.equal(st.vars['--oasis-syn-keyword'], '#8ac4a8');
    assert.equal(st.vars['--oasis-syn-string'], '#c4ba84');

    const cleanup = installDocument();
    const root = new TestElement('div');
    const snap = createDefaultSnapshot();
    snap.language = 'en';
    snap.hostAppearance = { isDark: true };
    snap.theme = { ...snap.theme, ...presetPatch('monolith'), applyToHost: false };
    render(h(OasisApp, {
      layoutMode: 'full',
      initialSection: 'atelier',
      transport: { updateTheme: async () => ({ ok: true }) },
      externalSnapshot: snap,
    }), root);
    t.after(() => { render(null, root); cleanup(); });

    const dividers = root.all((el) => el.getAttribute('class') === 'oasis-preset-group-label');
    assert.equal(dividers.length, 4);
    assert.match(dividers[0].textContent, /Dual-Polarity Flagships · 7/);
    assert.match(dividers[1].textContent, /Light Editorial · 9/);
    assert.match(dividers[2].textContent, /Flat & Luxury Dark · 4/);
    assert.match(dividers[3].textContent, /Classic Dark · 15/);

    // Typography specimen receives live --oasis-syn-keyword for Monolith Dark even when applyToHost is false
    const specimen = root.by('class', 'oasis-typo-specimen');
    assert.equal(specimen.style.getPropertyValue('--oasis-syn-keyword'), '#a5b8e8');

    // Hovering Palenight immediately updates the typography specimen syntax live
    await root.by('data-preset', 'palenight').fire('mouseenter');
    assert.equal(root.by('class', 'oasis-typo-specimen').style.getPropertyValue('--oasis-syn-keyword'), '#c792ea');
  });
});
