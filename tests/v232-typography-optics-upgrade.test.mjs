import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [protocol, themeEngine, sensory] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('sensory-engine'),
]);

describe('v2.32.0 Typography & Optical Theme Craft Upgrade', () => {
  it('upgrades unmodified legacy preset configs cleanly without false slider-delta chroma inflation while preserving real user slider edits', () => {
    // Exact v2.28.0 cached Oasis Prism light params (previously inflated Dark chroma by +77% to #70C1FF!)
    const legacyPrismParams = {
      ...protocol.createDefaultOklchThemeParams(),
      mode: 'auto',
      surfaceHue: 258,
      surfaceChroma: 0.0045,
      baseL: 0.976,
      stepDeltaL: 0.017,
      accentHue: 263,
      accentChroma: 0.21,
      warmth: -0.02,
      contrast: 1.04,
      inkWarmth: 0,
    };

    const resolvedDark = themeEngine.seedFromOklchParams(legacyPrismParams, { presetId: 'prism', systemMode: 'dark' });
    const canonicalDark = themeEngine.resolvePresetSeedForMode('prism', 'dark');
    assert.equal(resolvedDark.accentHue, canonicalDark.accentHue, 'legacy prism Dark must resolve to canonical 236° hue');
    assert.equal(resolvedDark.accentChroma, canonicalDark.accentChroma, 'legacy prism Dark must resolve to canonical 0.084 chroma (no +77% drift)');
    assert.equal(resolvedDark.baseL, canonicalDark.baseL);
    const darkTokens = themeEngine.generateThemeTokens(resolvedDark);
    assert.equal(darkTokens.accent.primary.toLowerCase(), '#83c2e8', 'legacy prism Dark primary must be #83C2E8 platinum-ice');
    assert.equal(darkTokens.surfaces.s1.toLowerCase(), '#111419', 'legacy prism Dark S1 must be #111419 velvet obsidian');

    const resolvedLight = themeEngine.seedFromOklchParams(legacyPrismParams, { presetId: 'prism', systemMode: 'light' });
    const canonicalLight = themeEngine.resolvePresetSeedForMode('prism', 'light');
    assert.equal(resolvedLight.accentHue, canonicalLight.accentHue);
    assert.equal(resolvedLight.accentChroma, canonicalLight.accentChroma);
    const lightTokens = themeEngine.generateThemeTokens(resolvedLight);
    assert.equal(lightTokens.accent.primary.toLowerCase(), '#1b5daf', 'legacy prism Light primary must upgrade to #1B5DAF Zeiss sapphire');

    // Genuine user slider edit on top of prism MUST still preserve user customization!
    const customPrism = { ...legacyPrismParams, accentHue: 280, contrast: 1.12 };
    const customDark = themeEngine.seedFromOklchParams(customPrism, { presetId: 'prism', systemMode: 'dark' });
    assert.notEqual(customDark.accentHue, canonicalDark.accentHue, 'explicit user hue tweak must be preserved');
    assert.ok(customDark.contrast > canonicalDark.contrast, 'explicit user contrast tweak must be preserved');

    // Legacy v2.30 flexoki & nocturne also upgrade cleanly in both polarities
    const legacyFlexoki = {
      ...protocol.createDefaultOklchThemeParams(),
      mode: 'auto',
      surfaceHue: 96, surfaceChroma: 0.014, baseL: 0.982, stepDeltaL: 0.02,
      accentHue: 192, accentChroma: 0.095, warmth: 0.12, contrast: 1.04, inkWarmth: 0,
    };
    assert.equal(
      themeEngine.seedFromOklchParams(legacyFlexoki, { presetId: 'flexoki', systemMode: 'dark' }).baseL,
      themeEngine.resolvePresetSeedForMode('flexoki', 'dark').baseL,
    );
    assert.equal(
      themeEngine.seedFromOklchParams(legacyFlexoki, { presetId: 'flexoki', systemMode: 'light' }).inkWarmth,
      themeEngine.resolvePresetSeedForMode('flexoki', 'light').inkWarmth,
    );
  });

  it('honors fontThicken unconditionally across Dark & Light displays, preserves crisp Dark CJK bone structure, and emits local zero-FOUT CJK metric overrides', () => {
    const prismDarkSeed = themeEngine.resolvePresetSeedForMode('prism', 'dark');
    const css = themeEngine.compileSeedToCss(prismDarkSeed, {
      themeId: 'prism',
      surfaceStyle: 'flat',
      flatBorderless: true,
      monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
      italicFontFamily: 'Maple Mono NF CN',
      italicComments: true,
      italicKeywords: true,
      fontThicken: true,
    }).css;

    // fontThicken: true faithfully activates subpixel-antialiased on Dark Retina too (never silently disabled)
    assert.ok(css.includes('text-rendering:auto;-webkit-font-smoothing:subpixel-antialiased;'), 'fontThicken:true activates subpixel-antialiased on code surfaces');
    assert.ok(css.includes('data-testid="agent-response"],[data-testid="artifact-view"]){-webkit-font-smoothing:subpixel-antialiased}'), 'fontThicken:true preserves crisp CJK prose strokes');
    const cssThin = themeEngine.compileSeedToCss(prismDarkSeed, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, fontThicken: false,
    }).css;
    assert.ok(cssThin.includes('-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;'), 'fontThicken:false switches cleanly to grayscale antialiasing');

    // Local zero-FOUT CJK optical alignment @font-face (Regular 400, Medium 500, Semibold 600-700 + Serif)
    assert.ok(css.includes("font-family:'OasisEditorialCJK'"), 'emits local OasisEditorialCJK sans face');
    assert.ok(css.includes("font-family:'OasisEditorialCJKSerif'"), 'emits local OasisEditorialCJKSerif face');
    assert.ok(css.includes('size-adjust:95%;ascent-override:88%;descent-override:12%;line-gap-override:0%'), 'emits CJK optical metric overrides');
    assert.ok(!css.includes('http://') && !css.includes('https://'), 'zero external font CDN URLs');

    // Editorial CJK punctuation squeeze, pure full-luminance Dark prose & 600 luminous strong hierarchy
    assert.ok(css.includes('text-spacing-trim:normal'), 'enables CSS text-spacing-trim for CJK punctuation');
    assert.ok(css.includes('font-kerning:normal'), 'enables OpenType kerning');
    assert.ok(!css.includes('var(--foreground) 92%,var(--oasis-s1)'), 'Dark prose keeps full 100% foreground luminance without washed-out dimming');
    assert.ok(css.includes(':is(strong,b){font-weight:600;color:color-mix(in srgb,var(--foreground) 94%,#fff 6%)}'), 'Dark strong restores crisp 600 weight + subtle luminous lift');

    // Inline <code> tight margin (zero double gap inside full-width CJK parens), clone wrapping & crisp 96% fg luminance
    assert.ok(css.includes('margin-inline:.08em!important'), 'tight inline code horizontal margin inside CJK parens');
    assert.ok(css.includes('padding:.08em .32em!important'), 'tight refined inline code padding');
    assert.ok(css.includes('font-size:.855em'), 'crisp .855em inline code size');
    assert.ok(css.includes('box-decoration-break:clone'), 'clean multi-line inline code wrapping');
    assert.ok(css.includes('color:color-mix(in srgb,var(--foreground) 96%,var(--primary) 4%)!important'), 'crisp high-luminance inline code ink');
    assert.ok(css.includes('color-mix(in srgb,var(--foreground) 5.2%,var(--oasis-s1))'), 'balanced flat-dark inline code fill');
    assert.ok(css.includes("font-family:'OasisPlexCJK'"), 'emits calibrated IBM Plex Sans SC CJK face');
    assert.ok(css.includes("font-family:'OasisWenKaiCJK'"), 'emits calibrated LXGW WenKai CJK face');
    assert.ok(css.includes("font-family:'OasisHiraginoCJK'"), 'emits calibrated Hiragino Sans GB W3/W6 CJK face');

    // Calmer active sidebar tint + thought-cursive gentle recession
    assert.ok(css.includes('color-mix(in srgb,var(--primary) 13%,var(--oasis-s2))'), 'clear 13% primary flat active sidebar pill on s2');
    assert.ok(css.includes('[data-oasis-cursive="1"]'), 'thought-cursive selector present');
    assert.ok(css.includes('color:var(--oasis-thought-ink,var(--muted-foreground))'), 'thought-cursive recedes via calibrated --oasis-thought-ink without double-dimming opacity');
  });

  it('elevates active Perimeter Ring luminous cadence, softens Vibe Band rain near composer edge, and wires 3 curated local-first typography suites', async (t) => {
    // Refined static hairline guide + GPU elliptical C1 clockwise orbital liquid ripple (0 fps at rest)
    assert.ok(sensory.PERIMETER_RING_CSS.includes('[data-mood="working"] .oasis-pr-prog{stroke-width:1.18;opacity:.34;'), 'working ring rests at calibrated 1.18px hairline guide');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('[data-mood="working"][data-speed-tier="3"] .oasis-pr-prog{stroke-width:1.30;opacity:.42;'), 'tier 3 working ring swells cleanly to 1.30px without static neon bloom');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('@keyframes oasis-pr-orbit'), 'active ring includes GPU clockwise orbital wave animation');

    // Curated complete typography suites (incl. 3 Chinese editorial flagships)
    const ids = themeEngine.TYPOGRAPHY_PRESETS.map((p) => p.id);
    for (const expected of [
      'native', 'fira-maple', 'ibm-plex-cn', 'wenkai-studio', 'hiragino-editorial',
      'swiss-workbench', 'editorial-book', 'apple-studio', 'maple-cn', 'jetbrains-mono', 'monaspace', 'iosevka',
    ]) {
      assert.ok(ids.includes(expected), `missing typography preset ${expected}`);
    }
    const plex = themeEngine.TYPOGRAPHY_PRESETS.find((p) => p.id === 'ibm-plex-cn');
    assert.ok(plex?.uiFontFamily?.includes('IBM Plex Sans SC'));
    const wenkai = themeEngine.TYPOGRAPHY_PRESETS.find((p) => p.id === 'wenkai-studio');
    assert.ok(wenkai?.uiFontFamily?.includes('LXGW WenKai'));
    const hiragino = themeEngine.TYPOGRAPHY_PRESETS.find((p) => p.id === 'hiragino-editorial');
    assert.ok(hiragino?.uiFontFamily?.includes('Hiragino Sans GB'));
    const swiss = themeEngine.TYPOGRAPHY_PRESETS.find((p) => p.id === 'swiss-workbench');
    assert.ok(swiss?.uiFontFamily?.includes('OasisEditorialCJK'));
    const editorial = themeEngine.TYPOGRAPHY_PRESETS.find((p) => p.id === 'editorial-book');
    assert.ok(editorial?.uiFontFamily?.includes('OasisEditorialCJKSerif'));
    assert.ok(editorial?.uiFontFamily?.includes('Songti SC'));
    assert.equal(editorial?.fontFeatures, 'calt, liga');
    const editorialVars = themeEngine.resolveTypographyVars({ fontFamily: editorial.uiFontFamily });
    assert.ok(editorialVars['--oasis-font'].includes("'Songti SC'"), 'editorial serif stack keeps Songti SC CJK serif');
    assert.ok(!editorialVars['--oasis-font'].includes('PingFang SC'), 'editorial serif stack must never leak sans-serif PingFang fallback');

    // Studio AtelierTypographyCard applies uiFontFamily on suite click & keeps Dark specimen antialiased
    const { render, h, createDefaultSnapshot, OasisApp } = await loadStudio();
    const cleanup = installDocument();
    const root = new TestElement('div');
    const writes = [];
    const snap = createDefaultSnapshot();
    snap.language = 'en';
    snap.hostAppearance = { isDark: true };
    snap.theme = { ...snap.theme, preset: 'prism', fontThicken: true };
    render(h(OasisApp, {
      layoutMode: 'full',
      initialSection: 'atelier',
      transport: { updateTheme: async (patch) => { writes.push(patch); return { ok: true }; } },
      externalSnapshot: snap,
    }), root);
    t.after(() => { render(null, root); cleanup(); });

    const specimen = root.by('class', 'oasis-typo-specimen');
    assert.equal(specimen.style.WebkitFontSmoothing, 'subpixel-antialiased', 'Dark mode Studio specimen honors user fontThicken=true faithfully');

    const swissBtn = root.all((el) => el.tagName === 'button' && el.textContent === 'Swiss Workbench')[0];
    assert.ok(swissBtn, 'Swiss Workbench suite button rendered in Studio');
    await swissBtn.fire('click');
    assert.ok(writes.at(-1)?.fontFamily?.includes('OasisEditorialCJK'), 'clicking Swiss Workbench persists OasisEditorialCJK UI stack');
    assert.equal(writes.at(-1)?.applyTypographyToHost, true);
  });
});
