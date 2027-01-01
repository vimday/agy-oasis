import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [protocol, themeEngine, fontDisc, i18n, flatSeamMod, nativePageMod, rpcPatchMod] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('theme-engine', 'font-discovery'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('stage-ui', 'modules/flat-shell-seam'),
  loadWorkspaceModule('stage-ui', 'modules/native-page-state'),
  loadWorkspaceModule('stage-ui', 'modules/stage-rpc-patches'),
]);

function hueDist(a, b) {
  const d = Math.abs(themeEngine.normalizeHue(a) - themeEngine.normalizeHue(b));
  return d > 180 ? 360 - d : d;
}

describe('v2.33.0 Editorial Dual-Tone Optics, Surface Grain & Magazine Typography', () => {
  it('solves APCA |Lc|>=65 & WCAG >=4.6:1 prose tokens with zero failures across all 56 theme variants and preserves monochrome purity', () => {
    const metas = themeEngine.getPresetMeta();
    const variants = [];
    for (const m of metas) {
      if (m.adaptive) {
        variants.push({ id: m.id, mode: 'light' });
        variants.push({ id: m.id, mode: 'dark' });
      } else {
        variants.push({ id: m.id, mode: m.mode });
      }
    }
    assert.equal(variants.length, 56, 'expected 42 presets + 14 adaptive dark = 56 total variants');

    for (const { id, mode } of variants) {
      const seed = themeEngine.resolvePresetSeedForMode(id, mode);
      const tokens = themeEngine.generateThemeTokens(seed);
      const syn = themeEngine.resolvePresetSyntax(id, mode === 'dark', tokens.syntax);
      const okP = themeEngine.hexToOklch(tokens.accent.primary);
      const isMono = okP.c < 0.055;

      for (const proseAccent of ['balanced', 'editorial']) {
        const pt = themeEngine.solveProseAccentTokens(tokens, syn, tokens.beamOrb.stops[1], proseAccent);
        for (const [key, hex] of Object.entries(pt)) {
          assert.match(hex, /^#[0-9a-f]{6}$/i, `${id}/${mode}/${proseAccent}.${key} must be valid 6-digit hex`);
        }
        const s1Rgb = themeEngine.parseHexColor(tokens.surfaces.s1);
        for (const [key, hex] of [['codeInk', pt.codeInk], ['thoughtInk', pt.thoughtInk], ['headingTint', pt.headingTint], ['markerInk', pt.markerInk]]) {
          const rgb = themeEngine.parseHexColor(hex);
          const wcag = themeEngine.contrastRatio(rgb, s1Rgb);
          const lc = Math.abs(themeEngine.apcaContrast(rgb, s1Rgb));
          assert.ok(wcag >= 4.6, `${id}/${mode}/${proseAccent}.${key} WCAG ${wcag.toFixed(2)} < 4.6`);
          assert.ok(lc >= 65, `${id}/${mode}/${proseAccent}.${key} APCA |Lc| ${lc.toFixed(1)} < 65`);
        }
        if (isMono) {
          assert.ok(themeEngine.hexToOklch(pt.codeInk).c <= 0.055, `${id}/${mode} monochrome codeInk must stay silver-slate`);
          assert.ok(themeEngine.hexToOklch(pt.thoughtInk).c <= 0.03, `${id}/${mode} monochrome thoughtInk must stay neutral`);
        } else {
          const railDist = hueDist(okP.h, themeEngine.hexToOklch(pt.railEnd).h);
          assert.ok(railDist >= 20, `${id}/${mode}/${proseAccent} chromatic railEnd hue distance ${railDist.toFixed(1)}° < 20°`);
        }
      }
    }
  });

  it('compiles proseAccent minimal/balanced/editorial cleanly while honoring every v2.32.2 Dark CJK redline', () => {
    const prismDark = themeEngine.resolvePresetSeedForMode('prism', 'dark');
    const minimalCss = themeEngine.compileSeedToCss(prismDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'minimal', fontThicken: true,
    }).css;
    assert.ok(!minimalCss.includes('color:var(--oasis-code-ink)!important'), 'minimal mode emits zero prose accent overrides');
    assert.ok(!minimalCss.includes('color:var(--oasis-thought-ink)!important'), 'minimal mode leaves thought color untouched');

    const balancedCss = themeEngine.compileSeedToCss(prismDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'balanced', fontThicken: true,
    }).css;
    for (const v of ['--oasis-code-ink:', '--oasis-thought-ink:', '--oasis-heading-tint:', '--oasis-marker-ink:', '--oasis-rail-end:']) {
      assert.ok(balancedCss.includes(v), `balanced mode emits ${v}`);
    }
    assert.ok(balancedCss.includes('background-clip:padding-box,padding-box,border-box!important'), 'default prism user bubble has diagonal border-box optical corner rim');
    assert.ok(balancedCss.includes('border-radius:calc(var(--oasis-r-lg,12px) + 2px) calc(var(--oasis-r-lg,12px) + 2px) 4px calc(var(--oasis-r-lg,12px) + 2px)!important'), 'default prism user bubble has asymmetric bottom-right chat tail');
    assert.ok(balancedCss.includes('background-image:linear-gradient(180deg,color-mix(in srgb,var(--primary) 68%,transparent)'), 'dual-tone 2px vertical blockquote rail emitted');
    assert.ok(balancedCss.includes('background-image:linear-gradient(90deg,color-mix(in srgb,var(--primary) 42%,transparent)'), 'gradient H1/H2 fade rule emitted');
    assert.ok(balancedCss.includes('color:var(--oasis-code-ink)!important'), 'jewel inline code token applied');
    assert.ok(balancedCss.includes('color:var(--oasis-thought-ink)!important;opacity:1!important'), 'cool-warm thought counterpoint applied');
    // Hard v2.32.2 redlines must never regress
    assert.ok(!balancedCss.includes('var(--foreground) 92%,var(--oasis-s1)'), 'Dark prose p, li never dimmed');
    assert.ok(balancedCss.includes(':is(strong,b){font-weight:600;'), 'Dark strong maintains 600 bone weight');
    assert.ok(balancedCss.includes('text-rendering:auto;-webkit-font-smoothing:subpixel-antialiased;'), 'fontThicken remains faithful');

    const editorialCss = themeEngine.compileSeedToCss(prismDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'editorial', fontThicken: true,
    }).css;
    assert.ok(editorialCss.includes('background-size:2px 68%,100% 1px!important'), 'editorial mode adds H2 dual-tone accent tick');
    assert.ok(editorialCss.includes('tbody td:first-child{font-weight:500;color:var(--foreground)}'), 'editorial mode emphasizes table first column');
    assert.ok(editorialCss.includes('var(--oasis-thought-ink) 40%,#fff 60%'), 'editorial Dark strong gets subtle warm-ivory highlight at 600 weight');
  });

  it('stacks 0-FPS static SVG surfaceGrain with wide-viewport caustic wash and preserves flat-shell-seam unity', () => {
    const darkGrain = themeEngine.buildSurfaceGrainDataUri(true);
    const lightGrain = themeEngine.buildSurfaceGrainDataUri(false);
    assert.ok(darkGrain.includes('oasis-grain') && darkGrain.includes('userSpaceOnUse') && darkGrain.includes('0.020'));
    assert.ok(lightGrain.includes('oasis-grain') && lightGrain.includes('0.014'));
    assert.ok(!darkGrain.includes('https://') && !/http:\/\/(?!www\.w3\.org\/2000\/svg)/.test(darkGrain));

    const prismDark = themeEngine.resolvePresetSeedForMode('prism', 'dark');
    const cssGrainWash = themeEngine.compileSeedToCss(prismDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, ambientWash: 'subtle', surfaceGrain: true,
    }).css;
    assert.ok(cssGrainWash.includes('oasis-grain'), 'surfaceGrain SVG data URI injected');
    assert.ok(cssGrainWash.includes('radial-gradient(ellipse 68% 220px at 26% -30px'), 'preserves flagship primary caustic prefix');
    assert.ok(cssGrainWash.includes('radial-gradient(ellipse 74% 52% at 86% 12%'), 'adds wide-viewport upper-right caustic layer');
    assert.ok(cssGrainWash.includes('radial-gradient(ellipse 72% 54% at 14% 84%'), 'adds wide-viewport lower-left caustic layer');
    assert.ok(cssGrainWash.includes('background-repeat:repeat,no-repeat'), 'tiles grain while keeping caustics non-repeating');
    assert.ok(cssGrainWash.includes('data-has-browser-hole="true"'), 'browser-hole isolation remains active');

    const cssGrainOnly = themeEngine.compileSeedToCss(prismDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, ambientWash: 'off', surfaceGrain: true,
    }).css;
    assert.ok(cssGrainOnly.includes('oasis-grain') && cssGrainOnly.includes('background-size:160px 160px'), 'surfaceGrain works even with ambientWash:off');

    // flat-shell-seam preserves Oasis wash, grain+wash, and grain-only while still stripping foreign gradients/SVGs
    const mk = (tag, attrs = {}, styles = {}) => {
      const a = new Map(Object.entries(attrs));
      return {
        tagName: tag.toUpperCase(), _styles: styles, children: [], parentElement: null,
        getAttribute: (k) => a.get(k) ?? null,
        setAttribute: (k, v) => a.set(k, String(v)),
        removeAttribute: (k) => a.delete(k),
        getBoundingClientRect: () => ({ left: 425, top: 44, right: 1920, bottom: 1080, width: 1495, height: 1036 }),
        appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
      };
    };
    const body = mk('body');
    const grainWashNode = mk('div', { 'data-testid': 'conversation-view' }, {
      backgroundImage: `${darkGrain}, radial-gradient(ellipse 68% 220px at 26% -30px, rgba(131,194,232,0.06), transparent 72%)`,
    });
    const grainOnlyNode = mk('div', {}, { backgroundImage: darkGrain, borderTopLeftRadius: '10px' });
    const foreignSvgNode = mk('div', {}, { backgroundImage: 'url("data:image/svg+xml,%3Csvg%3E%3C/svg%3E")', borderTopLeftRadius: '10px' });
    const foreignGradNode = mk('div', {}, { backgroundImage: 'linear-gradient(180deg, #fff, #000)', borderTopLeftRadius: '10px' });
    body.appendChild(foreignGradNode);
    foreignGradNode.appendChild(foreignSvgNode);
    foreignSvgNode.appendChild(grainOnlyNode);
    grainOnlyNode.appendChild(grainWashNode);
    const all = [foreignGradNode, foreignSvgNode, grainOnlyNode, grainWashNode];
    for (const el of all) {
      el.closest = () => null;
      el.querySelector = () => null;
    }
    const fakeDoc = {
      documentElement: mk('html'), body,
      querySelectorAll: (sel) => sel.includes('conversation-view') ? [grainWashNode] : [],
      querySelector: (sel) => sel.includes('conversation-view') ? grainWashNode : null,
      elementsFromPoint: () => [grainWashNode, grainOnlyNode, foreignSvgNode, foreignGradNode, body],
    };
    const fakeWin = {
      innerWidth: 1920, innerHeight: 1080,
      getComputedStyle: (el, pseudo) => pseudo ? { content: 'none' } : {
        borderTopLeftRadius: '0px', borderTopRightRadius: '0px', borderBottomLeftRadius: '0px', borderBottomRightRadius: '0px',
        borderTopWidth: '0px', borderTopStyle: 'none', borderTopColor: 'rgba(0,0,0,0)',
        borderRightWidth: '0px', borderRightStyle: 'none', borderRightColor: 'rgba(0,0,0,0)',
        borderBottomWidth: '0px', borderBottomStyle: 'none', borderBottomColor: 'rgba(0,0,0,0)',
        borderLeftWidth: '0px', borderLeftStyle: 'none', borderLeftColor: 'rgba(0,0,0,0)',
        borderImageSource: 'none', boxShadow: 'none', outlineStyle: 'none', outlineWidth: '0px', outlineColor: 'rgba(0,0,0,0)',
        backgroundImage: 'none', backgroundColor: 'rgba(0,0,0,0)', pointerEvents: 'auto', position: 'static', filter: 'none',
        ...el._styles,
      },
    };
    flatSeamMod.syncFlatShellSeamMarkers(fakeDoc, fakeWin, true);
    assert.equal(grainWashNode.getAttribute('data-oasis-flat-bg'), null, 'grain + caustic wash preserved');
    assert.equal(grainOnlyNode.getAttribute('data-oasis-flat-bg'), null, 'grain-only background preserved');
    assert.equal(foreignSvgNode.getAttribute('data-oasis-flat-bg'), '1', 'foreign non-grain SVG still stripped');
    assert.equal(foreignGradNode.getAttribute('data-oasis-flat-bg'), '1', 'foreign linear-gradient still stripped');
  });

  it('contrasts editorialHeadings display typography, detects local UI/CJK fonts, and wires protocol/RPC/i18n/oasis1:/Studio', async (t) => {
    // 1. Editorial headings contrast serif over sans & sans over serif
    const sansHeadingCss = themeEngine.buildEditorialHeadingsCss('html[data-oasis-theme]', true, "'Inter', 'IBM Plex Sans SC', sans-serif");
    assert.ok(sansHeadingCss.includes("'Newsreader'") && sansHeadingCss.includes("'Songti SC'"), 'sans prose pairs with display serif headings');
    const serifHeadingCss = themeEngine.buildEditorialHeadingsCss('html[data-oasis-theme]', true, "'Newsreader', 'Songti SC', ui-serif, serif");
    assert.ok(serifHeadingCss.includes("'Inter Display'") && serifHeadingCss.includes("'IBM Plex Sans SC'"), 'serif prose pairs with tight display sans headings');
    assert.equal(themeEngine.buildEditorialHeadingsCss('html[data-oasis-theme]', false), '');

    const bookPreset = themeEngine.TYPOGRAPHY_PRESETS.find((p) => p.id === 'editorial-book');
    assert.equal(bookPreset?.editorialHeadings, true, 'editorial-book preset activates display headings');

    // 2. Local font scanner populates installedUiFonts + platform
    const scanned = fontDisc.discoverLocalTypography({ bypassCache: true });
    assert.ok(Array.isArray(scanned.installedUiFonts), 'discoverLocalTypography returns installedUiFonts');
    assert.equal(scanned.platform, process.platform);
    if (process.platform === 'darwin') {
      assert.ok(scanned.installedUiFonts.includes('PingFang SC'), 'macOS seeds built-in PingFang SC (AssetsV2 safe)');
      assert.ok(scanned.installedUiFonts.includes('Hiragino Sans GB'), 'macOS seeds built-in Hiragino Sans GB');
    }

    // 3. Protocol defaults + native-page-state + stage-rpc-patches
    const parsedCfg = protocol.OasisConfigSchema.parse({});
    assert.equal(parsedCfg.theme.params.proseAccent, 'balanced');
    assert.equal(parsedCfg.theme.params.surfaceGrain, false);
    assert.equal(parsedCfg.theme.params.editorialHeadings, false);

    const cfgWithEd = protocol.OasisConfigSchema.parse({
      theme: { preset: 'prism', params: { proseAccent: 'editorial', surfaceGrain: true, editorialHeadings: true } },
    });
    const fb = nativePageMod.buildFallbackSnapshot({
      getState: () => ({ config: cfgWithEd }),
      isDark: () => true,
      doc: { documentElement: { lang: 'zh-CN' } },
    });
    assert.equal(fb.theme.proseAccent, 'editorial');
    assert.equal(fb.theme.surfaceGrain, true);
    assert.equal(fb.theme.editorialHeadings, true);

    const rpcPatch = rpcPatchMod.buildThemeConfigPatch(
      { proseAccent: 'minimal', surfaceGrain: true, editorialHeadings: true },
      cfgWithEd.theme.params,
      cfgWithEd.theme.preset,
    );
    assert.equal(rpcPatch.theme.params.proseAccent, 'minimal');
    assert.equal(rpcPatch.theme.params.surfaceGrain, true);
    assert.equal(rpcPatch.theme.params.editorialHeadings, true);

    // 4. All 13 locales contain all 10 new keys
    const newKeys = [
      'oasis.theme.proseAccent', 'oasis.theme.proseMinimal', 'oasis.theme.proseBalanced', 'oasis.theme.proseEditorial', 'oasis.theme.surfaceGrain',
      'oasis.typo.editorialHeadings', 'oasis.typo.fontReady', 'oasis.typo.fontMissing', 'oasis.typo.copyInstall', 'oasis.typo.installCopied',
    ];
    for (const loc of i18n.SUPPORTED_LOCALES) {
      for (const k of newKeys) {
        const val = i18n.translateOasisKey(loc, k);
        assert.ok(val && val !== k, `locale ${loc} missing translation for ${k}`);
      }
    }

    // 5. Studio UI: oasis1: roundtrip + Craft Drawer + ThemePreview + Typography font readiness & Homebrew hint
    const studioMod = await loadStudio();
    const { render, h, createDefaultSnapshot, OasisApp } = studioMod;
    const craftMod = await loadWorkspaceModule('studio-ui', 'components/AtelierCraftDrawer');
    const fontStatusMod = await loadWorkspaceModule('studio-ui', 'components/typography-font-status');

    const baseTheme = createDefaultSnapshot().theme;
    const shareCode = craftMod.encodeThemeShareCode({
      ...baseTheme, preset: 'prism', proseAccent: 'editorial', surfaceGrain: true, editorialHeadings: true,
    });
    const decoded = craftMod.decodeThemeShareCode(shareCode);
    assert.equal(decoded?.proseAccent, 'editorial');
    assert.equal(decoded?.surfaceGrain, true);
    assert.equal(decoded?.editorialHeadings, true);

    // Legacy v2.27 oasis1: without pa/sg/eh still decodes cleanly
    const legacyB64 = Buffer.from(JSON.stringify({ v: 1, p: 'prism', m: 'dark' })).toString('base64url');
    const legacyDecoded = craftMod.decodeThemeShareCode(`oasis1:${legacyB64}`);
    assert.equal(legacyDecoded?.preset, 'prism');
    assert.equal(legacyDecoded?.proseAccent, 'balanced', 'old code restores the source default');

    // resolvePresetFontStatus builds minimal Homebrew cask command when missing, clean when ready
    const missingStatus = fontStatusMod.resolvePresetFontStatus('ibm-plex-cn', {
      platform: 'darwin',
      installedCodingFonts: ['FiraCode Nerd Font Mono'],
      installedUiFonts: ['SF Pro Text', 'PingFang SC'],
      recommended: null,
      sources: [],
    });
    assert.equal(missingStatus.ready, false);
    assert.deepEqual(missingStatus.missing, ['IBM Plex Sans SC', 'Inter']);
    assert.equal(missingStatus.brewCmd, 'brew install --cask font-ibm-plex-sans-sc font-inter');

    const linuxMissing = fontStatusMod.resolvePresetFontStatus('wenkai-studio', {
      platform: 'linux', installedCodingFonts: [], installedUiFonts: [], recommended: null, sources: [],
    });
    assert.equal(linuxMissing.ready, false);
    assert.equal(linuxMissing.brewCmd, null, 'non-macOS omits Homebrew cask command');

    // Interactive Studio DOM test
    const cleanup = installDocument();
    const root = new TestElement('div');
    const writes = [];
    const snap = createDefaultSnapshot();
    snap.language = 'en';
    snap.hostAppearance = { isDark: true };
    const plexPreset = themeEngine.TYPOGRAPHY_PRESETS.find((p) => p.id === 'ibm-plex-cn');
    snap.theme = {
      ...snap.theme,
      preset: 'prism',
      proseAccent: 'balanced',
      surfaceGrain: false,
      editorialHeadings: false,
      fontFamily: plexPreset.uiFontFamily,
      monoFontFamily: plexPreset.monoFontFamily,
      italicFontFamily: plexPreset.italicFontFamily,
    };
    render(h(OasisApp, {
      layoutMode: 'full',
      initialSection: 'atelier',
      transport: {
        updateTheme: async (patch) => { writes.push(patch); return { ok: true }; },
        discoverFonts: async () => ({
          platform: 'darwin',
          installedCodingFonts: ['FiraCode Nerd Font Mono'],
          installedUiFonts: ['PingFang SC', 'Hiragino Sans GB'],
          recommended: null,
          sources: [],
        }),
      },
      externalSnapshot: snap,
    }), root);
    t.after(() => { render(null, root); cleanup(); });
    await new Promise((r) => setTimeout(r, 20));

    // Open Craft Drawer and verify Prose Optics + Matte Grain controls
    const craftToggle = root.by('class', 'oasis-craft-toggle');
    await craftToggle.fire('click');
    const editorialBtn = root.all((el) => el.tagName === 'button' && el.textContent === 'Editorial')[0];
    assert.ok(editorialBtn, 'Editorial proseAccent button rendered in Craft Drawer');
    await editorialBtn.fire('click');
    assert.equal(writes.at(-1)?.proseAccent, 'editorial');

    const grainLabel = root.all((el) => el.tagName === 'label' && el.textContent.includes('Matte Grain'))[0];
    assert.ok(grainLabel, 'Matte Grain switch rendered in Craft Drawer');
    const grainInput = grainLabel.all((el) => el.tagName === 'input')[0];
    grainInput.checked = true;
    await grainInput.fire('change');
    assert.equal(writes.at(-1)?.surfaceGrain, true);

    // Display Headings toggle + Missing font Homebrew hint rendered
    const headingsLabel = root.all((el) => el.tagName === 'label' && el.textContent.includes('Display Headings'))[0];
    assert.ok(headingsLabel, 'Display Headings toggle rendered in Typography card');
    const headingsInput = headingsLabel.all((el) => el.tagName === 'input')[0];
    headingsInput.checked = true;
    await headingsInput.fire('change');
    assert.equal(writes.at(-1)?.editorialHeadings, true);

    const missingBar = root.by('class', 'oasis-typo-missing');
    assert.ok(missingBar.textContent.includes('brew install --cask font-ibm-plex-sans-sc font-inter'), 'renders exact Homebrew cask command for missing UI fonts');
  });
});
