import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';
import { loadWorkspaceModule } from './_helpers.mjs';

const [protocol, themeEngine, i18n, sensory, pianoDark, pianoLight, shikiMod, daemonHelpers] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('sensory-engine', 'piano-palettes-dark'),
  loadWorkspaceModule('sensory-engine', 'piano-palettes-light'),
  loadWorkspaceModule('stage-ui', 'modules/shiki-harmonizer'),
  loadWorkspaceModule('daemon', 'desktop-pet-helpers'),
]);

describe('v2.27.x-v2.28.0 APCA v2 Perceptual Engine, 42 Curated Themes (incl. Oasis Prism, Celadon & Aperture), Spatial Liquid Glass & Studio Workshop 2.0', () => {
  it('Phase A: enforces APCA-W3 perceptual contrast, bidirectional light elevation, geodesic hue drift, inkWarmth & status separation across all 56 variants', () => {
    assert.equal(protocol.THEME_PRESET_IDS.length, 42);
    assert.equal(themeEngine.THEME_PRESETS.length, 42);

    // APCA-W3 polarity sign & perceptual asymmetry
    const lightOnDark = themeEngine.apcaContrast('#f0f0f0', '#101216');
    const darkOnLight = themeEngine.apcaContrast('#101216', '#f0f0f0');
    assert.ok(lightOnDark < -85, `expected negative Lc on dark bg, got ${lightOnDark}`);
    assert.ok(darkOnLight > 90, `expected positive Lc on light bg, got ${darkOnLight}`);

    // All 56 variants (42 presets + 14 adaptive dark counterparts)
    for (const preset of themeEngine.THEME_PRESETS) {
      const modes = preset.adaptive ? ['light', 'dark'] : [preset.mode];
      for (const mode of modes) {
        const seed = themeEngine.resolvePresetSeedForMode(preset.id, mode);
        const tokens = themeEngine.generateThemeTokens(seed);
        const { s0, s1, s2, s3, s4 } = tokens.surfaces;
        // Zero #FFFFFF surface collapse on light presets
        if (mode === 'light') {
          assert.notEqual(s2, s4, `${preset.id}:light s2 and s4 must stay distinct`);
          assert.notEqual(s1, s4, `${preset.id}:light s1 and s4 must stay distinct`);
        }
        // APCA + WCAG dual contrast reports
        assert.ok(tokens.contrastReport.foregroundOnS1 >= 7.0, `${preset.id}:${mode} fg WCAG AAA`);
        assert.ok(Math.abs(tokens.contrastReport.foregroundOnS1Lc) >= 75, `${preset.id}:${mode} fg APCA Lc >= 75`);
        assert.ok(tokens.contrastReport.mutedOnS1 >= 4.5, `${preset.id}:${mode} muted WCAG >= 4.5`);
        assert.ok(Math.abs(tokens.contrastReport.primaryForegroundOnPrimaryLc) >= 50, `${preset.id}:${mode} primary btn APCA`);
        assert.ok(themeEngine.contrastRatio(tokens.accent.destructiveForeground, tokens.status.error) >= 4.5, `${preset.id}:${mode} destructiveForeground contrast`);
        // 16-color contrast-solved ANSI palette + cursor + selectionBg
        assert.ok(tokens.ansi && Object.keys(tokens.ansi).length === 18, `${preset.id}:${mode} 16 ANSI colors + cursor + selectionBg`);
        for (const k of ['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan']) {
          assert.ok(themeEngine.contrastRatio(tokens.ansi[k], s0) >= 3.2, `${preset.id}:${mode} ansi.${k} readable on s0`);
        }
        // 42/42 curated syntax palettes readable on s1
        const syn = themeEngine.resolvePresetSyntax(preset.id, mode === 'dark', tokens.syntax);
        for (const [k, hex] of Object.entries(syn)) {
          const minR = k === 'comment' ? 3.5 : 4.2;
          assert.ok(themeEngine.contrastRatio(hex, s1) >= minR, `${preset.id}:${mode} syn.${k} >= ${minR}`);
        }
      }
    }

    // Kanagawa Dark warm Fuji parchment inkWarmth
    const kanagawaDark = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('kanagawa', 'dark'));
    const kInk = themeEngine.hexToOklch(kanagawaDark.inks.foreground);
    assert.ok(kInk.c >= 0.01 && kInk.h >= 60 && kInk.h <= 120, `Kanagawa dark ink should carry warm parchment tint, got ${kanagawaDark.inks.foreground}`);

    // Onyx defaults to flat borderless with muted in [5.0, 7.5]
    assert.equal(themeEngine.getThemePreset('onyx').flat, true);
    const onyx = themeEngine.generatePresetTokens('onyx');
    assert.ok(onyx.contrastReport.mutedOnS1 >= 5.0 && onyx.contrastReport.mutedOnS1 <= 7.8, `onyx muted ${onyx.contrastReport.mutedOnS1}`);

    // Monochrome beamOrb stays achromatic on Monolith & Titanium
    for (const monoId of ['monolith', 'titanium']) {
      const t = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode(monoId, 'dark'));
      for (const stop of t.beamOrb.stops) {
        assert.ok(themeEngine.hexToOklch(stop).c <= 0.055, `${monoId} beamOrb stop ${stop} stays crisp metallic`);
      }
    }

    // Flexoki, Kanagawa, Rams, Velvet dual-polarity seamless flat flagships + piano palettes + 13 locales
    for (const id of ['flexoki', 'kanagawa', 'rams', 'velvet', 'prism', 'celadon', 'aperture']) {
      const p = themeEngine.getThemePreset(id);
      assert.equal(p.adaptive, true);
      assert.equal(p.flat, true, `${id} defaults to seamless flat monolithic`);
      assert.equal(p.school, 'flagship');
      assert.ok(pianoDark.DARK_PIANO_PALETTES[id], `${id} dark piano palette`);
      assert.ok(pianoLight.LIGHT_PIANO_PALETTES[id], `${id} light piano palette`);
    }
    const newKeys = [
      'oasis.theme.flexoki', 'oasis.theme.kanagawa', 'oasis.theme.rams', 'oasis.theme.velvet',
      'oasis.theme.prism', 'oasis.theme.celadon', 'oasis.theme.aperture',
      'oasis.theme.surfaceStyle', 'oasis.theme.surfaceLayered', 'oasis.theme.surfaceHairline',
      'oasis.theme.surfaceFramed', 'oasis.theme.surfaceFlat',
      'oasis.theme.glassMaterial', 'oasis.theme.glassOpaque', 'oasis.theme.glassSubtle', 'oasis.theme.glassLiquid',
      'oasis.theme.ambientWash', 'oasis.theme.washOff', 'oasis.theme.washSubtle', 'oasis.theme.washLuminous',
      'oasis.theme.syntaxStyle', 'oasis.theme.syntaxPreset', 'oasis.theme.syntaxCalm', 'oasis.theme.syntaxMono',
      'oasis.theme.craftDrawer', 'oasis.theme.polarity', 'oasis.theme.surfaceChroma',
      'oasis.theme.radiusScale', 'oasis.theme.userBubbleTint', 'oasis.theme.shareCode', 'oasis.theme.importCode',
      'oasis.theme.copiedCode', 'oasis.theme.importedCode', 'oasis.theme.invalidCode',
      'oasis.theme.searchPresets',
      'oasis.theme.composerFocus', 'oasis.theme.focusAuto', 'oasis.theme.focusRing',
      'oasis.theme.focusLine', 'oasis.theme.focusNone',
    ];
    for (const loc of i18n.SUPPORTED_LOCALES) {
      const tr = i18n.createOasisI18n(loc);
      for (const key of newKeys) {
        assert.ok(tr.tOasis(key) && tr.tOasis(key) !== key, `${loc} missing ${key}`);
      }
    }
  });

  it('Phase B: compiles 4-way surface styles, glass/wash/syntax controls, 16 ANSI + Monaco/Diff + Shiki vars, CJK micro-typography & Shiki harmonizer', () => {
    const baseSeed = themeEngine.resolvePresetSeedForMode('flexoki', 'dark');
    const cssHairline = themeEngine.compileSeedToCss(baseSeed, {
      themeId: 'flexoki', surfaceStyle: 'hairline', glassMaterial: 'subtle', ambientWash: 'luminous', syntaxStyle: 'calm',
      monoFontFamily: 'FiraCode Nerd Font Mono', italicFontFamily: 'Maple Mono NF CN', italicComments: true,
    }).css;

    // 16 ANSI + Monaco/Diff/Gutter + Shiki vars + destructive-foreground + dialog glass + CodeMirror
    for (const needle of [
      '--vscode-terminal-ansiBlack:', '--vscode-terminal-ansiBrightCyan:', '--vscode-editorLineNumber-foreground:',
      '--vscode-gitDecoration-modifiedResourceForeground:', '--shiki-token-keyword:', '--destructive-foreground:',
      '[data-oasis-syn="keyword"]', '.tok-comment', '[role="dialog"]', 'accent-color:var(--primary)',
      'font-synthesis-weight:auto', 'text-wrap:balance', 'text-autospace:normal',
      'backdrop-filter:blur(10px) saturate(120%)!important', '10.5%', '7.4%',
      'mask-image:linear-gradient(to bottom,transparent 0,#000 var(--oasis-ft-t,18px),#000 calc(100% - var(--oasis-ft-b,14px)),transparent 100%)!important',
    ]) {
      assert.ok(cssHairline.includes(needle), `compiled CSS missing ${needle}`);
    }
    // Seamless flat mode dissolves --oasis-chrome-b1, --border, aux-pane/side-panel-body (even with iframe), valid ::before/::after rims & mutually exclusive composer ring vs bottom bar
    const cssVelvetFlat = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('velvet', 'dark'), {
      themeId: 'velvet', surfaceStyle: 'flat', flatBorderless: true,
    }).css;
    assert.ok(cssVelvetFlat.includes('--oasis-chrome-b1:transparent!important'));
    assert.ok(cssVelvetFlat.includes('--border:transparent!important;--color-border:transparent!important'));
    assert.ok(cssVelvetFlat.includes('[data-testid="overview-panel"]'));
    assert.ok(cssVelvetFlat.includes('[data-testid="side-panel-body"]'));
    assert.ok(!cssVelvetFlat.includes(':is(::before,::after)'), 'must never emit invalid Selectors Level 4 :is(::before,::after)');
    assert.ok(cssVelvetFlat.includes(')::before,') && cssVelvetFlat.includes(')::after{'), 'valid separate ::before and ::after pane rim dissolution');
    assert.ok(cssVelvetFlat.includes('[data-oasis-ring] .surface-composer-card:focus-within{background-image:none!important}'), 'suppresses bottom bar when iridescent perimeter ring or none mode is active');
    assert.ok(cssVelvetFlat.includes(':not([data-selected="true"]):not([aria-selected="true"]):not([data-testid="user-message-bubble"])'));
    assert.ok(cssVelvetFlat.includes('[data-oasis-scroll-feather="1"]'), 'native CSS mask-image scroll feathering enabled');
    assert.ok(cssVelvetFlat.includes('.surface-composer-card{background-color:var(--oasis-s3)!important}'), 'Dark flat composer preserves solid matte S3 elevation (no fake transparency)');
    assert.ok(!cssVelvetFlat.includes('inset 0 1px 0 color-mix(in srgb,#fff 12%'), 'Dark mode emits zero colliding white top hairline on composer');
    assert.ok(!cssVelvetFlat.includes('inset 0 1px 0 color-mix(in srgb,#fff 7%'), 'Dark mode emits zero stray white top hairline on active sidebar row');
    assert.ok(!cssVelvetFlat.includes('inset 0 1px 0 color-mix(in srgb,#fff 5%'), 'Dark flat inline code stays zero-border silk capsule');
    assert.ok(cssVelvetFlat.includes('[data-oasis-sb-running="true"]{animation:none!important;box-shadow:none!important;border-color:transparent!important}'), 'Flat mode strips boxy 4-sided frame from Running sidebar rows while keeping left pulse rail');
    assert.ok(cssVelvetFlat.includes('box-shadow:inset 2px 0 0 var(--primary)!important'));
    // Default auto mode enables whisper multicolored bottom bar when outer ring is absent (both flat & layered)
    assert.ok(cssVelvetFlat.includes(':not([data-oasis-ring]) .surface-composer-card{background-image:linear-gradient(90deg,transparent var(--oasis-r-xl,16px),color-mix(in srgb,var(--oasis-beam-0) 48%,transparent)'), 'flat auto enables whisper multicolored bottom bar when outer ring absent');
    assert.ok(cssVelvetFlat.includes(':not([data-oasis-ring]) .surface-composer-card:focus-within{border-color:transparent!important;background-image:linear-gradient(90deg,transparent var(--oasis-r-xl,16px),var(--oasis-beam-0) 14%,var(--oasis-beam-1) 38%,var(--oasis-beam-2) 66%,var(--oasis-beam-3) 86%,transparent calc(100% - var(--oasis-r-xl,16px)))!important'), 'flat auto enables full prismatic bottom bar on focus when outer ring absent');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('.oasis-pr-wrap[data-flat="1"][data-mood="idle"]:not([data-focused="1"]):not([data-spotlight="1"])'));
    assert.ok(sensory.PERIMETER_RING_CSS.includes('.oasis-pr-wrap[data-focused="1"] .oasis-pr-prog'));

    // Configurable composerFocusStyle (default auto, plus ring / line / none)
    assert.equal(protocol.OasisConfigSchema.parse({}).theme.params.composerFocusStyle, 'auto');
    const cssFlatRing = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('velvet', 'dark'), {
      themeId: 'velvet', surfaceStyle: 'flat', flatBorderless: true, composerFocusStyle: 'ring',
    }).css;
    assert.ok(cssFlatRing.includes('.surface-composer-card:focus-within{background-image:none!important}'));
    const cssFlatNone = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('velvet', 'dark'), {
      themeId: 'velvet', surfaceStyle: 'flat', flatBorderless: true, composerFocusStyle: 'none',
    }).css;
    assert.ok(cssFlatNone.includes('.surface-composer-card:focus-within{background-image:none!important;box-shadow:none!important}'));
    const cssLayeredNone = themeEngine.compileSeedToCss(baseSeed, {
      themeId: 'flexoki', surfaceStyle: 'layered', composerFocusStyle: 'none',
    }).css;
    assert.ok(cssLayeredNone.includes('.surface-composer-card:focus-within{background-image:none!important;border-color:var(--oasis-b2)!important;box-shadow:var(--oasis-hi),var(--oasis-card-shadow)!important}'));
    const cssLayeredAuto = themeEngine.compileSeedToCss(baseSeed, {
      themeId: 'flexoki', surfaceStyle: 'layered', composerFocusStyle: 'auto',
    }).css;
    assert.ok(cssLayeredAuto.includes(':not([data-oasis-ring]) .surface-composer-card{background-image:linear-gradient(90deg,transparent var(--oasis-r-xl,16px),color-mix(in srgb,var(--oasis-beam-0) 48%,transparent)'), 'layered auto also enables multicolored bottom bar when outer ring absent');
    assert.ok(cssLayeredAuto.includes('[data-oasis-ring] .surface-composer-card:focus-within{background-image:none!important}'), 'strict mutual exclusion when outer ring active');
    const cssLayeredLine = themeEngine.compileSeedToCss(baseSeed, {
      themeId: 'flexoki', surfaceStyle: 'layered', composerFocusStyle: 'line',
    }).css;
    assert.ok(cssLayeredLine.includes('background-image:linear-gradient(90deg,transparent var(--oasis-r-xl,16px),var(--oasis-beam-0) 14%,var(--oasis-beam-1) 38%,var(--oasis-beam-2) 66%,var(--oasis-beam-3) 86%,transparent calc(100% - var(--oasis-r-xl,16px)))!important'));
    assert.ok(cssLayeredLine.includes('[data-oasis-ring="1"] .surface-composer-card:focus-within{border-color:var(--oasis-b2)!important;box-shadow:var(--oasis-hi),var(--oasis-card-shadow)!important}'));

    // Hairline surface rules applied
    assert.ok(cssHairline.includes('box-shadow:none!important'), 'hairline strips heavy shadows');

    // Opaque glass disables backdrop-filter blur & native scroll feathering
    const cssOpaque = themeEngine.compileSeedToCss(baseSeed, { themeId: 'flexoki', glassMaterial: 'opaque', ambientWash: 'off' }).css;
    assert.ok(cssOpaque.includes('backdrop-filter:none!important'));
    assert.ok(!cssOpaque.includes('ellipse 68% 220px') && !cssOpaque.includes('ellipse 58% 240px'), 'ambientWash:off omits canvas caustic washes');
    assert.ok(!cssOpaque.includes('data-oasis-scroll-feather'));
    const cssOpaqueMatte = themeEngine.compileSeedToCss(baseSeed, { themeId: 'flexoki', glassMaterial: 'opaque', ambientWash: 'off', userBubbleStyle: 'matte' }).css;
    assert.ok(!cssOpaqueMatte.includes('radial-gradient('), 'opaque + off wash + matte bubble emits zero radial gradients');

    // v2.28.1 Native CSS mask-image Scroll Feathering + Dual-Focal Mesh + Light Porcelain Code Chips + Velvet Prism Dark + Light Vibe Band Ink
    const cssPrismLight = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'light'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, glassMaterial: 'liquid', ambientWash: 'subtle',
    }).css;
    assert.ok(cssPrismLight.includes('radial-gradient(ellipse 68% 220px at 26% -30px'), 'Light mode subtle emits dual-focal atmospheric mesh');
    assert.ok(cssPrismLight.includes('radial-gradient(ellipse 58% 240px at 82% 96%'), 'Dual-focal lower-right counter-glow emitted');
    assert.ok(cssPrismLight.includes('mask-image:linear-gradient(to bottom,transparent 0,#000 var(--oasis-ft-t,18px),#000 calc(100% - var(--oasis-ft-b,14px)),transparent 100%)!important'), 'Native CSS mask-image top/bottom scroll feathering');
    assert.ok(cssPrismLight.includes('color-mix(in srgb,#fff 82%,var(--oasis-s1))!important'), 'Light porcelain floating composer dock');
    assert.ok(cssPrismLight.includes('inset 0 1px 0 rgba(255,255,255,.80)!important'), 'Light flat micro-porcelain highlight');
    assert.ok(cssPrismLight.includes('[data-oasis-scheme="light"]'), 'Light porcelain inline code chip styling emitted');
    const prismDarkTokens = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('prism', 'dark'));
    assert.ok(themeEngine.hexToOklch(prismDarkTokens.surfaces.s1).l >= 0.19, `Prism dark S1 must be velvety charcoal-slate, got ${prismDarkTokens.surfaces.s1}`);
    assert.ok(themeEngine.hexToOklch(prismDarkTokens.accent.primary).c <= 0.09, `Prism dark primary must be restrained platinum-ice blue, got ${prismDarkTokens.accent.primary}`);
    const lightBandPal = sensory.resolveMelodyHopPalette(false, '#0F62FE');
    const [lr, lg, lb] = lightBandPal.accent.split(',').map(Number);
    const maxCh = Math.max(lr, lg, lb);
    assert.ok(maxCh < 175, `Light-mode Vibe Band accent must be deep fountain-pen ink, got rgb(${lightBandPal.accent})`);

    // applySyntaxStyle calm & mono
    const baseTokens = themeEngine.generateThemeTokens(baseSeed);
    const monoSyn = themeEngine.applySyntaxStyle(baseTokens.syntax, 'mono', baseTokens.surfaces.s1, baseTokens.inks.foreground, baseTokens.inks.mutedForeground, baseTokens.accent.primary, true);
    assert.equal(monoSyn.fn, baseTokens.inks.foreground);
    assert.equal(monoSyn.type, baseTokens.inks.foreground);

    // Shiki harmonizer classifies inline colored spans accurately
    assert.equal(shikiMod.classifyShikiSpan('#6a737d', '// comment', true), 'comment');
    assert.equal(shikiMod.classifyShikiSpan('#c792ea', 'const'), 'keyword');
    assert.equal(shikiMod.classifyShikiSpan('#98c379', "'hello'"), 'string');
    assert.equal(shikiMod.classifyShikiSpan('#d19a66', '42'), 'number');
    assert.equal(shikiMod.classifyShikiSpan('#61afef', 'render'), 'fn');
    assert.equal(shikiMod.classifyShikiSpan('#61afef', 'ThemeConfig'), 'type');
    assert.equal(shikiMod.classifyShikiSpan('#abb2bf', '=>'), 'punct');

    // Monochrome perimeter ring preserves silver/graphite on Monolith
    const monoTokens = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('monolith', 'dark'));
    const monoIdle = sensory.resolvePerimeterStops('monolith', true, 40, monoTokens.accent.primary, 'idle', monoTokens.beamOrb.stops, 0);
    const monoFast = sensory.resolvePerimeterStops('monolith', true, 40, monoTokens.accent.primary, 'working', monoTokens.beamOrb.stops, 240);
    assert.equal(monoIdle.c1, monoTokens.beamOrb.stops[0]);
    assert.equal(monoIdle.c3, monoTokens.beamOrb.stops[2]);
    assert.notEqual(monoFast.c3, monoIdle.c3);
    assert.ok(themeEngine.hexToOklch(monoFast.c3).c <= 0.055, 'monolith fast prism stays silver/achromatic');

    // DesktopPet CSS parser supports oklch(), rgb(), and hex host vars + returns surfaceHex & fgHex
    const cfgOff = protocol.OasisConfigSchema.parse({ theme: { applyToHost: false, preset: 'ocean' } });
    const petFromOklch = daemonHelpers.resolvePetThemePalette(cfgOff, {
      isDark: true,
      vars: { '--primary': 'oklch(72% 0.14 210)', '--background': 'rgb(15, 17, 26)', '--foreground': '#eeffff' },
    }, true);
    assert.match(petFromOklch.accentHex, /^#[0-9a-f]{6}$/i);
    assert.equal(petFromOklch.surfaceHex, '#0f111a');
    assert.equal(petFromOklch.fgHex, '#eeffff');

    const cfgLightHost = protocol.OasisConfigSchema.parse({ theme: { applyToHost: true, preset: 'flexoki', params: { mode: 'light' } } });
    const petFromOasis = daemonHelpers.resolvePetThemePalette(cfgLightHost, { isDark: true }, false);
    assert.match(petFromOasis.surfaceHex, /^#[0-9a-f]{6}$/i);
    assert.match(petFromOasis.fgHex, /^#[0-9a-f]{6}$/i);
    assert.ok(themeEngine.hexToOklch(petFromOasis.surfaceHex).l > 0.85, 'light Flexoki pet pill surface is light');
  });

  it('Phase C: Studio Workshop 2.0 (Craft Drawer, Share/Import code, Preset Search, Live Syntax/APCA Preview, UI Font & Code Size)', async (t) => {
    const { render, h, createDefaultSnapshot, createOasisI18n, OasisApp } = await loadStudio();
    const { encodeThemeShareCode, decodeThemeShareCode } = await loadWorkspaceModule('studio-ui', 'components/AtelierCraftDrawer');
    const en = createOasisI18n('en');

    // Share code roundtrip + malformed rejection
    const sample = {
      ...createDefaultSnapshot().theme,
      preset: 'kanagawa', mode: 'dark', hue: 224, chroma: 0.12, lightness: 0.21, contrast: 1.05,
      warmth: 0.25, surfaceChroma: 0.012, radiusScale: 1.15, surfaceStyle: 'hairline',
      glassMaterial: 'subtle', ambientWash: 'luminous', syntaxStyle: 'calm', composerFocusStyle: 'ring',
    };
    const code = encodeThemeShareCode(sample);
    assert.ok(code.startsWith('oasis1:'));
    const decoded = decodeThemeShareCode(code);
    assert.equal(decoded?.preset, 'kanagawa');
    assert.equal(decoded?.mode, 'dark');
    assert.equal(decoded?.surfaceStyle, 'hairline');
    assert.equal(decoded?.glassMaterial, 'subtle');
    assert.equal(decoded?.ambientWash, 'luminous');
    assert.equal(decoded?.syntaxStyle, 'calm');
    assert.equal(decoded?.composerFocusStyle, 'ring');
    assert.equal(decoded?.radiusScale, 1.15);
    assert.equal(decodeThemeShareCode('bad:code'), null);
    assert.equal(decodeThemeShareCode('oasis1:not-json'), null);

    // Mount Appearance Workshop 2.0
    const cleanup = installDocument();
    const root = new TestElement('div');
    const writes = [];
    const snapshot = createDefaultSnapshot();
    snapshot.language = 'en';
    snapshot.hostAppearance = { isDark: true };
    render(h(OasisApp, {
      layoutMode: 'full',
      initialSection: 'atelier',
      transport: { updateTheme: async (patch) => { writes.push(patch); return { ok: true }; } },
      externalSnapshot: snapshot,
    }), root);
    t.after(() => { render(null, root); cleanup(); });

    // Live Preview badge shows APCA Lc
    const badge = root.by('class', 'oasis-preview-badge');
    assert.match(badge.textContent, /WCAG (AAA|AA) · \d+\.\d:1 · Lc \d+/);

    // Preset search filters live down to matching theme (e.g. "Kanagawa")
    const presetSearch = root.by('aria-label', en.tOasis('oasis.theme.searchPresets'));
    assert.ok(presetSearch, 'preset search input present');
    presetSearch.value = 'kanagawa';
    await presetSearch.fire('input');
    const filteredCards = root.all((el) => el.getAttribute('data-preset'));
    assert.equal(filteredCards.length, 1);
    assert.equal(filteredCards[0].getAttribute('data-preset'), 'kanagawa');
    presetSearch.value = '';
    await presetSearch.fire('input');
    assert.equal(root.all((el) => el.getAttribute('data-preset')).length, 42);

    // Craft Drawer toggles open, switches surfaceStyle -> hairline & glassMaterial -> subtle
    const craftToggle = root.by('class', 'oasis-craft-toggle');
    assert.equal(craftToggle.getAttribute('aria-expanded'), 'false');
    await craftToggle.fire('click');
    assert.equal(craftToggle.getAttribute('aria-expanded'), 'true');

    const hairlineBtn = root.all((el) => el.tagName === 'button' && el.textContent === en.tOasis('oasis.theme.surfaceHairline'))[0];
    assert.ok(hairlineBtn, 'Hairline surface button visible inside Craft Drawer');
    await hairlineBtn.fire('click');
    assert.equal(writes.at(-1)?.surfaceStyle, 'hairline');
    assert.equal(writes.at(-1)?.flatBorderless, false);

    const subtleGlassBtn = root.all((el) => el.tagName === 'button' && el.textContent === en.tOasis('oasis.theme.glassSubtle'))[0];
    assert.ok(subtleGlassBtn, 'Subtle glass button visible inside Craft Drawer');
    await subtleGlassBtn.fire('click');
    assert.equal(writes.at(-1)?.glassMaterial, 'subtle');

    const ringFocusBtn = root.all((el) => el.tagName === 'button' && el.textContent === en.tOasis('oasis.theme.focusRing'))[0];
    assert.ok(ringFocusBtn, 'Prism Ring composer focus button visible inside Craft Drawer');
    await ringFocusBtn.fire('click');
    assert.equal(writes.at(-1)?.composerFocusStyle, 'ring');
    const lineFocusBtn = root.all((el) => el.tagName === 'button' && el.textContent === en.tOasis('oasis.theme.focusLine'))[0];
    assert.ok(lineFocusBtn, 'Bottom Bar composer focus button visible inside Craft Drawer');
    await lineFocusBtn.fire('click');
    assert.equal(writes.at(-1)?.composerFocusStyle, 'line');

    // Typography card exposes UI Font and Code Font Size controls
    assert.ok(root.textContent.includes('UI Sans Font Stack'), 'UI font control present');
    assert.ok(root.textContent.includes('Code Size'), 'Code font size slider present');
  });

  it('v2.28.1: syncScrollFeatherMarker tags only the message scroll container and clears cleanly when disabled', async () => {
    const seamMod = await loadWorkspaceModule('stage-ui', 'modules/flat-shell-seam');
    const makeEl = (tag, attrs = {}, parent = null) => {
      const el = {
        tagName: tag.toUpperCase(),
        attrs: { ...attrs },
        children: [],
        parentElement: parent,
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        removeAttribute(k) { delete this.attrs[k]; },
        closest(sel) {
          for (let cur = this; cur; cur = cur.parentElement) {
            if (sel.includes('[data-oasis-root]') && cur.getAttribute('data-oasis-root')) return cur;
          }
          return null;
        },
        querySelector(sel) {
          const stack = [...this.children];
          while (stack.length) {
            const n = stack.shift();
            if (sel.includes('planner-response-text') && n.getAttribute('data-testid') === 'planner-response-text') return n;
            if (sel.includes('agent-input-box') && n.getAttribute('data-testid') === 'agent-input-box') return n;
            if (sel.includes('conversation-header') && n.getAttribute('data-testid') === 'conversation-header') return n;
            stack.push(...n.children);
          }
          return null;
        },
      };
      if (parent) parent.children.push(el);
      return el;
    };
    const body = makeEl('body');
    const view = makeEl('div', { 'data-testid': 'conversation-view' }, body);
    const hdr = makeEl('header', { 'data-testid': 'conversation-header' }, view);
    const scroller = makeEl('div', {}, view);
    makeEl('article', { 'data-testid': 'planner-response-text' }, scroller);
    const comp = makeEl('div', { 'data-testid': 'agent-input-box' }, view);
    const all = [view, hdr, scroller, comp];
    const doc = {
      documentElement: makeEl('html'),
      body,
      querySelectorAll(sel) {
        if (sel.includes('data-oasis-scroll-feather')) return all.filter((e) => e.getAttribute('data-oasis-scroll-feather') !== null);
        if (sel.includes('conversation-view')) return [view];
        return [];
      },
    };
    const win = { getComputedStyle: (el) => ({ overflowY: el === scroller ? 'auto' : 'visible' }) };

    seamMod.syncScrollFeatherMarker(doc, win, true);
    assert.equal(scroller.getAttribute('data-oasis-scroll-feather'), '1', 'scroll viewport tagged for native mask-image feather');
    assert.equal(view.getAttribute('data-oasis-scroll-feather'), null, 'outer view containing header+composer is never masked');
    assert.equal(hdr.getAttribute('data-oasis-scroll-feather'), null, 'header is never masked');
    assert.equal(comp.getAttribute('data-oasis-scroll-feather'), null, 'composer is never masked');

    seamMod.syncScrollFeatherMarker(doc, win, false);
    assert.equal(scroller.getAttribute('data-oasis-scroll-feather'), null, 'scroll feather marker clears cleanly when disabled');
  });
});
