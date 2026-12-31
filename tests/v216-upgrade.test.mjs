import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const themeEngine = await loadWorkspaceModule('theme-engine', 'index');
const themeNode = await loadWorkspaceModule('theme-engine', 'node');
const bandPhysicsMod = await loadWorkspaceModule('sensory-engine', 'band-physics');
const bandQuipsMod = await loadWorkspaceModule('sensory-engine', 'band-quips');
const protocol = await loadWorkspaceModule('protocol', 'index');

describe('v2.16.0 Vibe Band interactive choreography & token-speed musical groove', () => {
  it('assigns musical glyphs to musicians and never stamps 0x on the drummer', () => {
    for (let q = 0; q < 24; q++) {
      assert.notEqual(bandQuipsMod.bandRoleGlyph('drums', q, false), '0x');
      assert.notEqual(bandQuipsMod.bandRoleGlyph('guitar', q, false), '0x');
      assert.notEqual(bandQuipsMod.bandRoleGlyph('bass', q, false), '0x');
      assert.notEqual(bandQuipsMod.bandRoleGlyph('sax', q, false), '0x');
    }
    const keysGlyphs = Array.from({ length: 12 }, (_, q) => bandQuipsMod.bandRoleGlyph('keys', q, false));
    assert.ok(keysGlyphs.includes('</>') || keysGlyphs.includes('{}') || keysGlyphs.includes('=>'));
  });

  it('scales tempo tiers & generative Dmaj9 groove chords with live token speed', () => {
    assert.equal(bandQuipsMod.bandTempoTier(0, false), 0);
    assert.equal(bandQuipsMod.bandTempoTier(15, true), 1);
    assert.equal(bandQuipsMod.bandTempoTier(65, true), 2);
    assert.equal(bandQuipsMod.bandTempoTier(180, true), 3);

    const band = new bandPhysicsMod.BandPhysics();
    band.setAiWorking(true, 'working');
    band.setLiveTelemetry(3, 180, true);
    assert.equal(band.activeCount, 6);
    assert.equal(band.members[5].enter, 1, 'snap mode prevents stuck half-entered ghosts');
    let beat = null;
    for (let i = 0; i < 40 && !beat; i++) {
      band.step(28);
      beat = band.consumeBeat();
    }
    assert.ok(beat, 'active AI streaming emits generative band groove beats');
    assert.equal(beat.tier, 3);
    assert.ok(beat.midi >= 36 && beat.midi <= 96 && beat.intensity > 0);
  });

  it('supports hover spotlight, role-specific solo clicks, glide sweep, and full reset', () => {
    const band = new bandPhysicsMod.BandPhysics();
    const drummerX = band.members[3].x;
    assert.equal(band.setHover(drummerX), true);
    assert.equal(band.hoverIdx, 3);
    const clickRes = band.triggerPointer(drummerX, 1000, false);
    assert.equal(clickRes.action, 'solo');
    assert.equal(clickRes.role, 'drums');
    assert.ok(clickRes.midi >= 36 && typeof clickRes.bonusMidi === 'number', 'clicking drummer fires crisp rim+fill chord');
    assert.equal(band.interaction.kind, 'wave', 'clicking drummer triggers cascading crowd wave');
    const glideRes = band.triggerPointer(band.members[0].x, 1040, true);
    assert.equal(glideRes.action, 'glide');
    assert.equal(glideRes.role, 'keys');
    const beatsBeforeReset = band.beats;
    band.reset();
    assert.equal(band.hoverIdx, -1);
    assert.equal(band.energy, 0);
    assert.equal(band.beats, beatsBeforeReset, 'band beat counter persists across idle rests');
    assert.equal(band.lastNoteLabel, '');
  });
});

describe('v2.16.0 Dual-Polarity Atelier Theme & Ghostty/Neovim Typography Engine', () => {
  it('refines Atelier Light & Atmospheric Inkslate Dark with WCAG AAA body & calibrated dark muted ink', () => {
    const preset = themeEngine.getThemePreset('atelier');
    assert.equal(preset.adaptive, true);
    const lightTokens = themeEngine.generateThemeTokens(preset.seeds.light);
    const darkTokens = themeEngine.generateThemeTokens(preset.seeds.dark);

    assert.ok(lightTokens.contrastReport.foregroundOnS1 >= 7.0, `Atelier Light AAA: ${lightTokens.contrastReport.foregroundOnS1}`);
    assert.ok(darkTokens.contrastReport.foregroundOnS1 >= 7.0, `Atelier Dark AAA: ${darkTokens.contrastReport.foregroundOnS1}`);
    assert.ok(lightTokens.contrastReport.primaryOnS1 >= 4.5, `Atelier Light accent AA: ${lightTokens.contrastReport.primaryOnS1}`);
    assert.ok(darkTokens.contrastReport.primaryOnS1 >= 4.5, `Atelier Dark accent AA: ${darkTokens.contrastReport.primaryOnS1}`);
    assert.ok(darkTokens.contrastReport.mutedOnS1 >= 4.5 && darkTokens.contrastReport.mutedOnS1 <= 7.8,
      `Atelier Dark muted calibrated: ${darkTokens.contrastReport.mutedOnS1}`);
    // Cool-dark piano chassis stays architectural obsidian rather than muddy brown
    const wood = themeEngine.hexToOklch(darkTokens.piano.woodFrame);
    assert.ok(wood.h > 180 && wood.h < 290, `Dark Atelier woodFrame hue stays cool obsidian (got ${wood.h.toFixed(1)})`);

    // Dual-polarity Folio (archival vellum Light + Japanese sumi-carbon & champagne-bronze Dark)
    const folio = themeEngine.getThemePreset('folio');
    assert.equal(folio.adaptive, true);
    for (const [label, seed] of [['light', folio.seeds.light], ['dark', folio.seeds.dark]]) {
      const ft = themeEngine.generateThemeTokens(seed);
      assert.ok(ft.contrastReport.foregroundOnS1 >= 7.0, `folio:${label} AAA`);
      assert.ok(ft.contrastReport.primaryOnS1 >= 4.5, `folio:${label} accent AA`);
      assert.ok(ft.contrastReport.mutedOnS1 >= 4.5 && ft.contrastReport.mutedOnS1 <= 7.8, `folio:${label} muted calibrated`);
      const rgb = themeEngine.parseHexColor(ft.accent.primary);
      assert.ok(rgb.r > 0 && rgb.g > 0 && rgb.b > 0, `folio:${label} primary ${ft.accent.primary} unclipped`);
    }

    // Dual-polarity Inkslate & Nocturne (Ghostty + Neovim dark glass + daylight polarities + curated syntax token CSS)
    for (const id of ['inkslate', 'nocturne']) {
      const p = themeEngine.getThemePreset(id);
      assert.equal(p.adaptive, true, `${id} must be adaptive`);
      for (const [label, seed] of [['light', p.seeds.light], ['dark', p.seeds.dark]]) {
        const itok = themeEngine.generateThemeTokens(seed);
        assert.ok(itok.contrastReport.foregroundOnS1 >= 7.0, `${id}:${label} AAA (${itok.contrastReport.foregroundOnS1})`);
        assert.ok(itok.contrastReport.primaryOnS1 >= 4.5, `${id}:${label} accent AA (${itok.contrastReport.primaryOnS1})`);
        assert.ok(itok.contrastReport.mutedOnS1 >= 4.5 && itok.contrastReport.mutedOnS1 <= 7.8, `${id}:${label} muted calibrated (${itok.contrastReport.mutedOnS1})`);
        const compiled = themeEngine.compileSeedToCss(seed, { themeId: id });
        assert.ok(compiled.css.includes('.hljs-keyword'), `${id}:${label} emits Ghostty/Neovim syntax tokens`);
        if (id === 'nocturne') {
          assert.ok(compiled.css.includes(label === 'dark' ? '#f284a2' : '#b52f58'), `nocturne:${label} emits coral-rose keyword token`);
        }
      }
    }
  });

  it('sanitizes OpenType features and emits Ghostty/Neovim cursive italic & ligature CSS safely', () => {
    const clean = themeEngine.parseOpenTypeFeatures('calt, liga, ss01, ;}body{display:none}, zero=1, -dlig', true);
    assert.ok(clean.featureSettings.includes('"calt" 1'));
    assert.ok(clean.featureSettings.includes('"ss01" 1'));
    assert.ok(clean.featureSettings.includes('"zero" 1'));
    assert.ok(clean.featureSettings.includes('"dlig" 0'));
    assert.ok(!clean.featureSettings.includes('display'));
    assert.ok(!clean.featureSettings.includes('{'));

    const off = themeEngine.parseOpenTypeFeatures('calt, liga', false);
    assert.equal(off.variantLigatures, 'none');
    assert.ok(off.featureSettings.includes('"calt" 0') && off.featureSettings.includes('"liga" 0'));

    const css = themeEngine.compileStandaloneTypographyCss({
      monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
      italicFontFamily: 'Maple Mono NF CN',
      ligatures: true,
      fontFeatures: 'calt, liga',
      italicComments: true,
      italicKeywords: true,
      fontThicken: true,
    });
    assert.ok(css.includes('html[data-oasis-typography="1"]'));
    assert.ok(css.includes("@font-face{font-family:'OasisGhosttyMono';font-style:normal;font-weight:400;"));
    assert.ok(css.includes("@font-face{font-family:'OasisGhosttyMono';font-style:italic;font-weight:400;src:local('Maple Mono NF CN Italic'),local('MapleMono-NF-CN-Italic')"));
    assert.ok(css.includes('--vscode-editor-font-family:'));
    assert.ok(css.includes('.monaco-editor .view-lines'));
    assert.ok(css.includes("'OasisGhosttyMono', 'FiraCode Nerd Font Mono', 'Maple Mono NF CN'"));
    assert.ok(css.includes("--oasis-font-italic:'OasisGhosttyItalic', 'Maple Mono NF CN'"));
    assert.ok(css.includes(':where(:is(pre,code,'), 'Base code surfaces use :where() so italic rules always win cascade');
    assert.ok(css.includes('.hljs-comment'));
    assert.ok(css.includes('.hljs-keyword'));
    assert.ok(!css.includes('blockquote,blockquote p,.italic'), 'Prose keeps the host emphasis style');
    assert.ok(css.includes(':not(.codicon)'));
    assert.ok(css.includes('letter-spacing:0!important'), 'Must reset letter-spacing to 0 so HarfBuzz calt/liga ligatures never break inside inherited prose');
    assert.ok(css.includes('.monaco-editor .view-line'));
    assert.ok(css.includes('--monaco-monospace-font:'));
    assert.ok(css.includes('subpixel-antialiased'));
  });

  it('prevents Toggle Sidebar (Cmd+B) flicker: no positional sidebar-split width:1px rule, idempotent style writes, and sticky sidebar locale', async () => {
    const stageUi = await loadWorkspaceModule('stage-ui', 'index');
    const daemonInjector = await loadWorkspaceModule('daemon', 'stage-injector');

    // 1. Compiled host theme CSS must NEVER target positional `>div:nth-child(2)` or crush split panes to width:1px
    const cfg = protocol.OasisConfigSchema.parse({
      theme: {
        applyToHost: true,
        preset: 'inkslate',
        params: {
          monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
          italicFontFamily: 'Maple Mono NF CN',
          italicComments: true,
          italicKeywords: true,
        },
      },
    });
    const compiled = themeEngine.compileFromThemeConfig(cfg.theme, { systemMode: 'dark' });
    assert.ok(!compiled.css.includes('>div:nth-child(2)'), 'Must never apply positional :nth-child(2) rule to sidebar-split/aux-pane-split');
    assert.ok(!compiled.css.includes('width:1px!important'), 'Must never force width:1px!important on split children');
    assert.ok(compiled.css.includes('[role="separator"],[data-panel-resize-handle-id]'));

    // 2. applyThemeToDocument & applyTypographyToDocument must be strictly idempotent (zero redundant DOM writes)
    let attrWrites = 0;
    let textWrites = 0;
    const attrs = new Map();
    let cssText = '';
    const styleEl = {
      attrs: new Map(),
      setAttribute(k, v) { this.attrs.set(k, v); },
      get textContent() { return cssText; },
      set textContent(v) { textWrites += 1; cssText = v; },
      parentNode: { removeChild() {} },
    };
    const fakeDoc = {
      documentElement: {
        getAttribute: (k) => attrs.get(k) ?? null,
        setAttribute: (k, v) => { attrWrites += 1; attrs.set(k, v); },
        removeAttribute: (k) => { attrWrites += 1; attrs.delete(k); },
      },
      head: { appendChild() {} },
      querySelector: () => styleEl,
      querySelectorAll: () => [styleEl],
      createElement: () => styleEl,
    };
    const handle = themeEngine.applyThemeToDocument(fakeDoc, compiled.css, { themeId: 'inkslate', scheme: 'dark' });
    const writesAfterInit = { attrWrites, textWrites };
    handle.update(compiled.css, { themeId: 'inkslate', scheme: 'dark' });
    assert.equal(attrWrites, writesAfterInit.attrWrites, 'Repeated identical theme update must not mutate html attributes');
    assert.equal(textWrites, writesAfterInit.textWrites, 'Repeated identical theme update must not rewrite style.textContent');

    // 3. detectNativeHostLang remembers sidebar UI language when sidebar collapses (Cmd+B)
    let sidebarOpen = true;
    const langDoc = {
      documentElement: { lang: 'en' },
      querySelectorAll: () => (sidebarOpen ? [{ textContent: '新建会话' }, { textContent: '设置' }] : []),
    };
    assert.equal(stageUi.detectNativeHostLang(langDoc), 'zh-CN');
    sidebarOpen = false;
    assert.equal(stageUi.detectNativeHostLang(langDoc), 'zh-CN', 'Collapsing sidebar must not flip detected UI locale');

    // 4. Swarm/IDE windows also receive standalone typography when applyTypographyToHost=true and applyToHost=false
    const typoOnlyCfg = protocol.OasisConfigSchema.parse({
      theme: {
        applyToHost: false,
        applyTypographyToHost: true,
        params: { monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN', italicFontFamily: 'Maple Mono NF CN' },
      },
    });
    const swarmSrc = daemonInjector.buildSwarmInjectionSource(typoOnlyCfg, '', 'dark');
    assert.ok(swarmSrc.includes('data-oasis-typography'));
    assert.ok(swarmSrc.includes('OasisGhosttyMono'));
  });

  it('discovers Ghostty + Neovim typography and installed coding fonts purely via read-only fs', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-fonts-'));
    try {
      const ghosttyDir = path.join(tmp, '.config', 'ghostty');
      const nvimDir = path.join(tmp, '.config', 'nvim', 'lua');
      const fontDir = path.join(tmp, 'Fonts');
      fs.mkdirSync(ghosttyDir, { recursive: true });
      fs.mkdirSync(nvimDir, { recursive: true });
      fs.mkdirSync(fontDir, { recursive: true });
      fs.writeFileSync(path.join(ghosttyDir, 'config'), [
        '# user config',
        'font-family = FiraCode Nerd Font Mono',
        'font-family-italic = Maple Mono NF CN',
        'font-family = Maple Mono NF CN',
        'font-size = 19',
        'font-thicken = true',
        'font-feature = calt',
        'font-feature = liga',
      ].join('\n'));
      fs.writeFileSync(path.join(nvimDir, 'chadrc.lua'), `
        hl_override = {
          Comment = { italic = true },
          ["@keyword"] = { italic = true },
        }
      `);
      fs.writeFileSync(path.join(fontDir, 'FiraCodeNerdFontMono-Regular.ttf'), '');
      fs.writeFileSync(path.join(fontDir, 'MapleMono-NF-CN-Italic.ttf'), '');

      const disc = themeNode.discoverLocalTypography({
        homeDir: tmp,
        platform: 'linux',
        extraFontDirs: [fontDir],
        bypassCache: true,
      });
      assert.equal(disc.ghostty.found, true);
      assert.deepEqual(disc.ghostty.families, ['FiraCode Nerd Font Mono', 'Maple Mono NF CN']);
      assert.equal(disc.ghostty.italicFamily, 'Maple Mono NF CN');
      assert.equal(disc.ghostty.fontThicken, true);
      assert.equal(disc.nvim.found, true);
      assert.equal(disc.nvim.italicComments, true);
      assert.equal(disc.nvim.italicKeywords, true);
      assert.equal(disc.recommended?.source, 'ghostty+nvim');
      assert.equal(disc.recommended?.monoFontFamily, 'FiraCode Nerd Font Mono, Maple Mono NF CN');
      assert.equal(disc.recommended?.italicFontFamily, 'Maple Mono NF CN');
      assert.ok(disc.installedCodingFonts.includes('FiraCode Nerd Font Mono'));
      assert.ok(disc.installedCodingFonts.includes('Maple Mono NF CN'));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('parses backward-compatible typography config defaults cleanly', () => {
    const cfg = protocol.OasisConfigSchema.parse({});
    assert.equal(cfg.theme.applyToHost, false);
    assert.equal(cfg.theme.applyTypographyToHost, false);
    assert.equal(cfg.theme.params.ligatures, true);
    assert.equal(cfg.theme.params.fontFeatures, 'calt, liga');
    assert.equal(cfg.theme.params.italicComments, true);
    assert.equal(cfg.theme.params.italicKeywords, false);
    assert.equal(cfg.theme.params.fontThicken, false);
    assert.equal(cfg.theme.params.applyMonoToUi, false);
  });

  it('v2.19.0 holistic default theme cohesion, sidebar s0 shell parity, and whole-page UI ligatures', () => {
    // 1. Default atelier theme emits harmonized OKLCH syntax tokens + full Antigravity chrome + s0 outer shell
    const atelierCfg = protocol.OasisConfigSchema.parse({ theme: { applyToHost: true, preset: 'atelier' } });
    for (const systemMode of ['dark', 'light']) {
      const compiled = themeEngine.compileFromThemeConfig(atelierCfg.theme, { systemMode });
      assert.ok(compiled.tokens.syntax?.keyword && compiled.tokens.syntax?.fn && compiled.tokens.syntax?.string);
      assert.ok(compiled.css.includes('--oasis-syn-keyword:'), `${systemMode} atelier must emit --oasis-syn-*`);
      assert.ok(compiled.css.includes('[data-testid="pane-titlebar-toolbar"]'), 'Must style titlebar');
      assert.ok(compiled.css.includes('[data-testid="aux-pane-tab-bar"]'), 'Must style aux tab bar');
      assert.ok(compiled.css.includes('[data-testid="review-changes-bar"]'), 'Must style review changes bar');
      // Outer shell & html/body unified on --oasis-s0 (matching sidebar) with browser-hole ancestor guards so Cmd+B never flashes
      assert.ok(compiled.css.includes('.agy-shell:not([data-has-browser-hole="true"]):not(.browser-hole-ancestor){background-color:var(--oasis-s0)!important'));
      assert.ok(compiled.css.includes(':is([data-testid="side-panel-body"],[data-testid="aux-pane"]):not([data-has-browser-hole="true"]):not(.browser-hole-ancestor):not(:has([data-has-browser-hole="true"],iframe,webview))'));
      assert.ok(compiled.css.includes('html[data-oasis-theme="atelier"][data-has-browser-hole="true"],html[data-oasis-theme="atelier"].browser-hole-ancestor'));
      assert.ok(compiled.css.includes(':not(.agy-shell):not(.agy-sheet):not(.agy-inset-shell):not(.bg-sidebar):not(aside)'));
      // No non-zero letter-spacing breaking HarfBuzz ligatures in conversation prose
      assert.ok(!compiled.css.includes('letter-spacing:.003em'));
    }

    // 2. applyMonoToUi applies configured ligature & cursive stack across entire Antigravity chat & UI page
    const uiLigCfg = protocol.OasisConfigSchema.parse({
      theme: {
        applyToHost: true,
        preset: 'inkslate',
        params: {
          monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
          italicFontFamily: 'Maple Mono NF CN',
          ligatures: true,
          fontFeatures: 'calt, liga',
          italicComments: true,
          italicKeywords: true,
          fontThicken: true,
          applyMonoToUi: true,
        },
      },
    });
    const compiledUi = themeEngine.compileFromThemeConfig(uiLigCfg.theme, { systemMode: 'dark' });
    assert.ok(compiledUi.css.includes("--oasis-font:'OasisGhosttyMono'"), 'applyMonoToUi must route --oasis-font through OasisGhosttyMono');
    assert.ok(compiledUi.css.includes("--oasis-font-italic:'OasisGhosttyItalic'"), 'italic stack must route through OasisGhosttyItalic');
    assert.ok(compiledUi.css.includes('--font-sans:'), 'applyMonoToUi must override --font-sans');
    assert.ok(compiledUi.css.includes('--vscode-font-family:'), 'applyMonoToUi must override --vscode-font-family');
    assert.ok(compiledUi.css.includes('[data-testid="conversation-view"]'), 'applyMonoToUi must cover main conversation view');
    assert.ok(compiledUi.css.includes('[data-oasis-cursive="1"]'), 'Must style verified short status labels');
    assert.ok(compiledUi.css.includes(':not(.codicon):not([class*="codicon-"]):not(svg):not(svg *)'), 'Must exclude icons');
    assert.ok(compiledUi.css.includes("local('MapleMono-NF-CN-Italic')"), 'Must map exact macOS Maple Mono PS italic name');

    // 3. Default UI keeps body text native and allows accents only on verified labels and syntax tokens
    const codeOnly = themeEngine.compileStandaloneTypographyCss({
      monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
      italicFontFamily: 'Maple Mono NF CN',
      applyMonoToUi: false,
    });
    assert.ok(!codeOnly.includes('--font-sans:'), 'Default Claude-Code mode must preserve native outer UI sans font');
    assert.ok(codeOnly.includes('OasisGhosttyMono'));
    assert.ok(codeOnly.includes('OasisGhosttyItalic'));
    assert.ok(codeOnly.includes('[data-oasis-cursive="1"]'));
    assert.ok(codeOnly.includes('[data-testid="conversation-view"] [data-oasis-cursive="1"]'));
    for (const unsafe of ['[data-oasis-cursive="1"] *', '[data-testid="step-plan"]', '[data-testid*="thought"]', '[data-testid*="agent-message"]', 'blockquote']) {
      assert.ok(!codeOnly.includes(unsafe), `No subtree/prose cursive rule for ${unsafe}`);
    }
    const disabled = themeEngine.compileStandaloneTypographyCss({ italicComments: false });
    assert.ok(!disabled.includes('[data-oasis-cursive') && !disabled.includes('.hljs-comment'));
  });

  it('v2.20.0 token-reactive perimeter prism, queued-message footer HUD, and selective thought cursive tagger', async () => {
    const sensory = await loadWorkspaceModule('sensory-engine', 'index');
    const stageUi = await loadWorkspaceModule('stage-ui', 'index');

    // 1. Token-speed-reactive perimeter prism keeps theme anchor (c1/c2) while enriching harmonic c3/c4 & speed tiers
    assert.equal(sensory.computePerimeterSpeedTier(0, 'idle'), 0);
    assert.equal(sensory.computePerimeterSpeedTier(25, 'working'), 1);
    assert.equal(sensory.computePerimeterSpeedTier(95, 'working'), 2);
    assert.equal(sensory.computePerimeterSpeedTier(240, 'working'), 3);
    const inkCfg = protocol.OasisConfigSchema.parse({ theme: { applyToHost: true, preset: 'inkslate' } });
    const { tokens } = themeEngine.compileFromThemeConfig(inkCfg.theme, { systemMode: 'dark' });
    const idleStops = sensory.resolvePerimeterStops('inkslate', true, 40, tokens.accent.primary, 'idle', tokens.beamOrb.stops, 0);
    const fastStops = sensory.resolvePerimeterStops('inkslate', true, 40, tokens.accent.primary, 'working', tokens.beamOrb.stops, 260);
    assert.equal(idleStops.c1, tokens.beamOrb.stops[0]);
    assert.equal(idleStops.c2, tokens.beamOrb.stops[1]);
    assert.notEqual(idleStops.c3, idleStops.c1);
    assert.notEqual(fastStops.c3, idleStops.c3, 'High token speed should subtly shift prismatic hue & sheen');
    assert.ok(sensory.PERIMETER_RING_CSS.includes('[data-speed-tier="3"]'));

    // 2. Queued-messages card must NOT detach or hide Footer HUD from composer bottom toolbar
    const prevHTMLElement = globalThis.HTMLElement;
    class MockEl {
      constructor(tag, attrs = {}, text = '') {
        this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = new Map(Object.entries(attrs));
        this.children = []; this.parentElement = null; this.isConnected = true; this._text = text;
        this.style = { display: '', top: '', left: '', width: '', height: '', position: '' };
        this.scrollTop = 0; this.scrollLeft = 0; this._rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      }
      get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
      set textContent(v) { this._text = String(v ?? ''); }
      get childElementCount() { return this.children.length; }
      get nextElementSibling() {
        if (!this.parentElement) return null;
        const i = this.parentElement.children.indexOf(this);
        return i >= 0 ? (this.parentElement.children[i + 1] ?? null) : null;
      }
      get previousElementSibling() {
        if (!this.parentElement) return null;
        const i = this.parentElement.children.indexOf(this);
        return i > 0 ? (this.parentElement.children[i - 1] ?? null) : null;
      }
      appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
      remove() {
        if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((x) => x !== this);
        this.parentElement = null; this.isConnected = false;
      }
      getAttribute(k) { return this.attrs.get(k) ?? null; }
      setAttribute(k, v) { this.attrs.set(k, String(v)); }
      hasAttribute(k) { return this.attrs.has(k); }
      removeAttribute(k) { this.attrs.delete(k); }
      getBoundingClientRect() { return this._rect; }
      contains(other) { for (let c = other; c; c = c.parentElement) if (c === this) return true; return false; }
      matches(sel) {
        return sel.split(',').some((s) => {
          const t = s.trim();
          if (t === 'div:has(>svg):has(>span)') {
            return this.tagName === 'DIV' && this.children.some(c => c.tagName === 'SVG') && this.children.some(c => c.tagName === 'SPAN');
          }
          if (t === 'div:has(>span>svg)') {
            return this.tagName === 'DIV' && this.children.some(c => c.tagName === 'SPAN' && c.children.some(g => g.tagName === 'SVG'));
          }
          const sub = /^\[([a-z0-9-]+)\*="([^"]+)"\]$/i.exec(t);
          if (sub) return (this.getAttribute(sub[1]) || '').includes(sub[2]);
          const m = /^\[([a-z0-9-]+)="([^"]+)"\]$/i.exec(t);
          if (m) return this.getAttribute(m[1]) === m[2];
          const am = /^\[([a-z0-9-]+)\]$/i.exec(t);
          if (am) return this.hasAttribute(am[1]);
          if (t.startsWith('.')) return (this.getAttribute('class') || '').split(/\s+/).includes(t.slice(1));
          return this.tagName.toLowerCase() === t.toLowerCase();
        });
      }
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; }
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } };
        walk(this); return out;
      }
      querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
    }
    globalThis.HTMLElement = MockEl;
    try {
      const rect = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });
      const body = new MockEl('body');
      const view = body.appendChild(new MockEl('div', { 'data-testid': 'conversation-view' }));
      const groupWrap = view.appendChild(new MockEl('div'));
      const workedBtn = groupWrap.appendChild(new MockEl('button', { 'aria-expanded': 'true' }, 'Worked for 17s'));
      const stepsPanel = groupWrap.appendChild(new MockEl('div'));
      stepsPanel.appendChild(new MockEl('button', {}, 'Run Swift PetWalkProbe finished'));
      stepsPanel.appendChild(new MockEl('button', {}, 'Ran build native, install v2.19.0'));
      const outerProse = view.appendChild(new MockEl('div', { 'data-testid': 'planner-response-text' }, '外层中文正文保持原生无衬线字体。'));
      const userStep = view.appendChild(new MockEl('div', { 'data-testid': 'user-input-step' }));
      const userBubble = userStep.appendChild(new MockEl('div', { 'data-testid': 'user-message-bubble' }, '用户消息气泡'));

      const stack = view.appendChild(new MockEl('div'));
      const queued = stack.appendChild(new MockEl('div', { 'data-testid': 'queued-messages-card' }));
      const box = stack.appendChild(new MockEl('div', { 'data-testid': 'agent-input-box', class: 'surface-composer-card' }));
      const editor = box.appendChild(new MockEl('div', { role: 'textbox', contenteditable: 'true' }, 'Draft'));
      const toolbar = box.appendChild(new MockEl('div', { 'data-testid': 'input-box-bottom-toolbar' }));
      const leftBtn = toolbar.appendChild(new MockEl('button', {}, 'Gemini Neon'));
      const rightBtn = toolbar.appendChild(new MockEl('button', { 'data-testid': 'permissions-selector-trigger' }, 'Turbo'));
      stack._rect = rect(100, 500, 680, 220); queued._rect = rect(100, 500, 680, 90);
      box._rect = rect(100, 600, 680, 120); editor._rect = rect(112, 612, 656, 56);
      toolbar._rect = rect(100, 680, 680, 36); leftBtn._rect = rect(112, 684, 140, 28); rightBtn._rect = rect(640, 684, 128, 28);

      const doc = {
        body, documentElement: new MockEl('html'),
        querySelector: (s) => body.querySelector(s),
        querySelectorAll: (s) => body.querySelectorAll(s),
        getElementById: () => null,
      };
      const win = { innerWidth: 1280, getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', overflowX: 'visible', overflowY: 'visible', position: 'relative', borderTopWidth: '0px', borderLeftWidth: '0px', borderTopLeftRadius: '14px', backgroundColor: 'rgb(20, 24, 30)' }) };
      const anchors = new stageUi.AnchorRegistry({ doc, win });
      anchors.mountShadowHost = (id, parent) => {
        const host = parent.appendChild(new MockEl('div', { 'data-oasis-root': id }));
        const container = new MockEl('div');
        return { id, host, shadow: host, container, styleEl: new MockEl('style'), setCss() {}, dispose: () => host.remove() };
      };

      assert.equal(anchors.findComposerCard(), box, 'Perimeter ring must stay anchored to the real composer card, never hijack onto queued-messages-card');
      assert.equal(anchors.findComposerTopStackCard(box), queued, 'Top stack helper locates queued-messages-card above the composer for Vibe Band lift');
      assert.equal(anchors.findOuterComposerCard(), box);
      assert.equal(anchors.findComposerBottomToolbar(), toolbar);

      const { createFooterHostDock } = await loadWorkspaceModule('stage-ui', 'modules/footer-hud-overlay');
      const dock = createFooterHostDock();
      const fakeCtx = { anchors, doc, win };
      assert.equal(dock.ensure(fakeCtx, toolbar, '', false, () => {}), 'mounted');
      assert.equal(dock.isOverlay, true);
      assert.equal(dock.handle.host.parentElement, stack, 'Footer HUD must stay mounted on composer stack containing toolbar');
      assert.equal(dock.handle.host.style.display, '');
      assert.equal(dock.handle.host.style.top, '180px');

      // Shift toolbar further down when a 2nd queued message arrives; remountOnly must re-align top!
      toolbar._rect = rect(100, 740, 680, 36); leftBtn._rect = rect(112, 744, 140, 28); rightBtn._rect = rect(640, 744, 128, 28);
      dock.ensure(fakeCtx, toolbar, '', true, () => {});
      assert.equal(dock.handle.host.style.top, '240px');
      dock.clear(() => {});

      // 3. Accent agent-activity chrome (thought duration, status phases, expanded tool summaries,
      // Message from, Started role, live focus caption + multi-unit clock, active step) while keeping
      // prose, filenames, inline code, non-active checklist items, and user bubbles strictly upright.
      const headerWrap = view.appendChild(new MockEl('div'));
      const headerInner = headerWrap.appendChild(new MockEl('div'));
      const worked18 = headerInner.appendChild(new MockEl('button', {}, 'Worked for 18m'));
      const exploredRow = view.appendChild(new MockEl('div'));
      exploredRow.appendChild(new MockEl('svg'));
      const exploredSpan = exploredRow.appendChild(new MockEl('span', {}, 'Explored files, ran commands, edited files'));
      const startedRow = view.appendChild(new MockEl('div'));
      const startedVerb = startedRow.appendChild(new MockEl('span', {}, 'Started '));
      const startedIco = startedRow.appendChild(new MockEl('span'));
      startedIco.appendChild(new MockEl('svg'));
      const startedRole = startedRow.appendChild(new MockEl('span', {}, 'Hologram v8.5 Armpit & Stability Visual Auditor'));
      const finishedRow = view.appendChild(new MockEl('button', {}, 'Validate dist plugin and run full test suite finished'));
      const plainProse = view.appendChild(new MockEl('div', {}, '正在等待视觉 QA 审核与全量测试结果返回。'));
      const mdProse = view.appendChild(new MockEl('div', { class: 'markdown-body' }, '已完成 Worked for 展开子树的精准连笔规则升级。'));
      const msgFromRow = view.appendChild(new MockEl('div'));
      const msgFromSpan = msgFromRow.appendChild(new MockEl('span', {}, 'Message from Hologram v8.5 Armpit & Stability Visual Auditor (research)'));
      msgFromRow.appendChild(new MockEl('svg'));
      const liveChecklist = view.appendChild(new MockEl('div'));
      for (const item of ['Verify cursive tree build and probe Joi masks', 'Build Hologram Joi v8.6 with smooth left arch', 'Run visual QA on Joi v8.6 and cursive tree']) {
        const li = liveChecklist.appendChild(new MockEl('div'));
        li.appendChild(new MockEl('svg'));
        li.appendChild(new MockEl('span', {}, item));
      }
      const focusRow = view.appendChild(new MockEl('div'));
      const focusSpan = focusRow.appendChild(new MockEl('span', {}, 'Probing Joi underarm masks and testing cursive build '));
      const focusClock = focusRow.appendChild(new MockEl('span', {}, '51s'));
      focusRow.appendChild(new MockEl('svg'));
      const diagRow = view.appendChild(new MockEl('div'));
      const diagSpan = diagRow.appendChild(new MockEl('span', {}, 'Diagnosing Stage-to-Studio white screen, Hologram smoothness...'));
      const diagClock = diagRow.appendChild(new MockEl('span', {}, '19m 31s'));
      diagRow.appendChild(new MockEl('svg'));
      const thinkingPlain = view.appendChild(new MockEl('div', { role: 'status' }, 'Thinking...'));
      const thinkingEm = view.appendChild(new MockEl('em', {}, 'Thinking...'));
      const workingPlain = view.appendChild(new MockEl('span', {}, 'Working on compositor stability'));
      const subagentsPlain = view.appendChild(new MockEl('div', {}, '3 subagents running'));
      const collapsedWorked = view.appendChild(new MockEl('button', { 'aria-expanded': 'false' }, 'Worked for 1m'));
      const afterCollapsedProse = view.appendChild(new MockEl('div', {}, '另一段外部中文正文。'));

      const reply = view.appendChild(new MockEl('div', { 'data-testid': 'agent-response' }));
      const short = reply.appendChild(new MockEl('button', { 'aria-expanded': 'false' }));
      const label = short.appendChild(new MockEl('span', {}, 'Worked for 4m 12s'));
      short.appendChild(new MockEl('svg'));
      const text = reply.appendChild(new MockEl('p', {}, '已完成并通过自动化测试'));
      const inline = text.appendChild(new MockEl('code', { 'data-oasis-cursive': '1' }, 'Working...'));
      const nextReply = view.appendChild(new MockEl('div', { 'data-testid': 'agent-response' }, 'Working on a fix'));
      nextReply.appendChild(new MockEl('button', {}, 'Copy'));
      const zhStatus = view.appendChild(new MockEl('span', { role: 'status' }, '正在思考…'));
      const plan = view.appendChild(new MockEl('div', { 'data-testid': 'step-plan' }));
      const nested = plan.appendChild(new MockEl('button', {}, 'Worked for 1m'));
      const activeStep = plan.appendChild(new MockEl('div', { 'data-status': 'in_progress' }));
      const activeStepTitle = activeStep.appendChild(new MockEl('span', {}, 'Check interaction states'));
      const command = view.appendChild(new MockEl('button', {}, 'Worked for 4m: run tests'));
      const quoted = view.appendChild(new MockEl('blockquote')).appendChild(new MockEl('summary', {}, 'Working...'));
      const inlineBtn = view.appendChild(new MockEl('button'));
      inlineBtn.appendChild(new MockEl('code', {}, 'Worked for 1m'));
      stageUi.syncThoughtCursiveMarkers(doc, true);
      for (const el of [
        workedBtn, ...stepsPanel.children, worked18, exploredSpan, startedVerb, startedRole,
        finishedRow, msgFromSpan, focusSpan, diagSpan, thinkingPlain, thinkingEm,
        collapsedWorked, zhStatus, label, activeStepTitle,
      ]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), '1', el.textContent);
      }
      for (const el of [
        stepsPanel, exploredRow, startedRow, startedIco, msgFromRow, liveChecklist,
        focusRow, focusClock, diagRow, diagClock, workingPlain, subagentsPlain,
        plainProse, mdProse, afterCollapsedProse, outerProse, userBubble, reply, short, text,
        inline, nextReply, nested, activeStep, command, quoted, inlineBtn,
      ]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), null, el.textContent);
      }
      assert.equal(body.querySelectorAll('[data-oasis-cursive="1"]').length, 17);
      // Accent short activity fragments while keeping tool arguments upright.
      const waiting = view.appendChild(new MockEl('div', { 'aria-live': 'polite' }, 'Waiting…'));
      const agents = view.appendChild(new MockEl('span', { class: 'text-muted-foreground' }, '3 subagents running'));
      const progress = view.appendChild(new MockEl('button'));
      const duration = progress.appendChild(new MockEl('span', {}, 'Worked for 7m'));
      progress.appendChild(new MockEl('svg'));
      const steps = progress.appendChild(new MockEl('span', {}, '3/4 steps'));
      const combined = view.appendChild(new MockEl('summary', {}, 'Worked for 7m · 3/4 steps'));
      const chinese = view.appendChild(new MockEl('span', { role: 'status' }, '正在搜索…'));
      const reading = view.appendChild(new MockEl('button'));
      const verb = reading.appendChild(new MockEl('span', {}, 'Read '));
      const filename = reading.appendChild(new MockEl('span', {}, 'Working'));
      const tool = view.appendChild(new MockEl('button'));
      const ran = tool.appendChild(new MockEl('span', {}, 'Ran '));
      const cmd = tool.appendChild(new MockEl('code', {}, 'npm test'));
      const ignored = mdProse.appendChild(new MockEl('span', { class: 'text-muted-foreground' }, 'Planning…'));
      const commentary = view.appendChild(new MockEl('div', { role: 'status' }, 'Waiting for the user to review'));
      stageUi.syncThoughtCursiveMarkers(doc, true);
      for (const el of [waiting, agents, duration, steps, combined, chinese, verb, filename, ran]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), '1', el.textContent);
      }
      for (const el of [reading, tool, cmd, ignored, commentary, progress]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), null, el.textContent);
      }
      label.textContent = 'Worked for 4m then copied the result';
      zhStatus.textContent = '正在思考下一步的实现。';
      stageUi.syncThoughtCursiveMarkers(doc, true);
      for (const el of [label, zhStatus]) assert.equal(el.getAttribute('data-oasis-cursive'), null);
      stageUi.syncThoughtCursiveMarkers(doc, false);
      assert.equal(workedBtn.getAttribute('data-oasis-cursive'), null);
      assert.equal(stepsPanel.getAttribute('data-oasis-cursive'), null);
      assert.equal(exploredRow.getAttribute('data-oasis-cursive'), null);
      assert.equal(liveChecklist.getAttribute('data-oasis-cursive'), null);
      assert.equal(focusRow.getAttribute('data-oasis-cursive'), null);
      assert.equal(thinkingPlain.getAttribute('data-oasis-cursive'), null);
      assert.equal(workingPlain.getAttribute('data-oasis-cursive'), null);

      const stray = view.appendChild(new MockEl('span', { 'data-oasis-cursive': '1' }, 'stale'));
      stageUi.clearThoughtCursiveMarkers(doc);
      stray.setAttribute('data-oasis-cursive', '1');
      const previousDoc = { querySelectorAll: s => body.querySelectorAll(s) };
      stageUi.syncThoughtCursiveMarkers(previousDoc, false);
      assert.equal(stray.hasAttribute('data-oasis-cursive'), false, 'clean up marks left by a previous injection');

      const split = view.appendChild(new MockEl('button'));
      const prefix = split.appendChild(new MockEl('span', {}, 'Worked for '));
      const time = split.appendChild(new MockEl('span', {}, '18m'));
      split.appendChild(new MockEl('svg'));
      const active = plan.appendChild(new MockEl('div', { 'aria-current': 'step' }));
      const caption = active.appendChild(new MockEl('span', {}, 'Probing host layout'));
      const elapsed = active.appendChild(new MockEl('span', {}, '51s'));
      const originalMO = globalThis.MutationObserver;
      let notify, disconnected = false;
      globalThis.MutationObserver = class {
        constructor(fn) { notify = fn; }
        observe(el, opts) { assert.equal(el, view); assert.ok(opts.characterData && opts.attributeFilter.includes("class")); }
        disconnect() { disconnected = true; }
      };
      try {
        stageUi.syncThoughtCursiveMarkers(doc, true);
        const live = view.appendChild(new MockEl('div', { class: 'cursor-pointer' }, 'Worked for 2m'));
        notify([{ type: 'childList', target: view, addedNodes: [live] }]);
        assert.equal(live.getAttribute('data-oasis-cursive'), '1');
        const originalQuery = view.querySelectorAll;
        view.querySelectorAll = () => assert.fail('no transcript scan on telemetry or a single changed label');
        stageUi.syncThoughtCursiveMarkers(doc, true);
        for (const el of [prefix, time, caption]) assert.equal(el.getAttribute('data-oasis-cursive'), '1', el.textContent);
        for (const el of [elapsed, active, split]) assert.equal(el.hasAttribute('data-oasis-cursive'), false);
        const updateClass = (el, name) => {
          const oldValue = el.getAttribute('class');
          el.setAttribute('class', name);
          notify([{ type: 'attributes', target: el, attributeName: 'class', oldValue }]);
        };
        updateClass(live, 'text');
        assert.equal(live.hasAttribute('data-oasis-cursive'), false);
        updateClass(live, 'cursor-pointer');
        assert.equal(live.getAttribute('data-oasis-cursive'), '1');
        updateClass(split, 'markdown-body');
        assert.equal(prefix.hasAttribute('data-oasis-cursive'), false);
        updateClass(split, '');
        assert.equal(time.getAttribute('data-oasis-cursive'), '1');
        time.textContent = 'project results';
        notify([{ type: 'characterData', target: { nodeType: 3, parentElement: time }, addedNodes: [] }]);
        assert.equal(prefix.hasAttribute('data-oasis-cursive'), false);
        live.textContent = 'Worked for 2m and finished the build';
        notify([{ type: 'characterData', target: { nodeType: 3, parentElement: live }, addedNodes: [] }]);
        assert.equal(live.getAttribute('data-oasis-cursive'), null);
        view.querySelectorAll = originalQuery;
        stageUi.syncThoughtCursiveMarkers(doc, false);
        assert.ok(disconnected);
        notify([{ type: 'childList', target: view, addedNodes: [workedBtn] }]);
        assert.equal(body.querySelectorAll('[data-oasis-cursive="1"]').length, 0);
      } finally {
        if (originalMO) globalThis.MutationObserver = originalMO;
        else delete globalThis.MutationObserver;
      }

      // 4. Out-of-the-box zero-dependency resilience: empty fonts & missing home dir never crash and keep cross-platform fallbacks
      const bareCss = themeEngine.compileStandaloneTypographyCss({});
      assert.ok(bareCss.includes("'Cascadia Code'") && bareCss.includes("'SF Mono'") && bareCss.includes("'Consolas'"));
      assert.ok(bareCss.includes('[data-oasis-cursive="1"]'), 'Fresh machines without custom fonts still render clean italic activity rows');
      const freshDisc = themeNode.discoverLocalTypography({ homeDir: '/nonexistent-fresh-oasis-home', extraFontDirs: [], bypassCache: true });
      assert.equal(freshDisc.recommended, null);
      assert.deepEqual(freshDisc.installedCodingFonts, []);
      const hostDisc = themeNode.discoverLocalTypography({ homeDir: '/nonexistent-fresh-oasis-home', bypassCache: true });
      assert.equal(hostDisc.recommended, null);
      assert.ok(Array.isArray(hostDisc.installedCodingFonts));

      // 5. Sidepanel flicker elimination: zero backdrop-filter in sidecar & pet stage, stable sidecar top-nav layout
      const studioUi = await loadWorkspaceModule('studio-ui', 'index');
      assert.ok(studioUi.STUDIO_CSS.includes('.oasis-shell[data-layout="sidecar"] :is(.oasis-header,.oasis-matches,.oasis-toast-bar){backdrop-filter:none!important'));
      assert.ok(!studioUi.STUDIO_CSS.includes('backdrop-filter: blur(14px)'), 'Pet quip pill must not trigger WebContentsView backdrop-filter realloc');
      assert.ok(!studioUi.STUDIO_CSS.includes('backdrop-filter:blur(8px)'), 'Pet market pill must not trigger WebContentsView backdrop-filter realloc');
    } finally {
      globalThis.HTMLElement = prevHTMLElement;
    }
  });

  it('routes agy-oasis theme font CLI subcommands cleanly', async () => {
    const cli = await loadWorkspaceModule('cli', 'entry');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-cli-font-'));
    try {
      let out = '';
      let err = '';
      const code = await cli.runCli(['theme', 'font', 'status', '--json'], {
        stdout: (s) => { out += s; },
        stderr: (s) => { err += s; },
        env: { ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') },
      });
      assert.equal(code, 0, err);
      const parsed = JSON.parse(out);
      assert.equal(parsed.applyTypographyToHost, false);
      assert.equal(parsed.ligatures, true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
