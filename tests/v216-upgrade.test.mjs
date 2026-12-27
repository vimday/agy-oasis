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

    // Dual-polarity Inkslate (Ghostty + Neovim blue-graphite Dark + glacial drafting Light + syntax token CSS)
    const inkslate = themeEngine.getThemePreset('inkslate');
    assert.equal(inkslate.adaptive, true);
    for (const [label, seed] of [['light', inkslate.seeds.light], ['dark', inkslate.seeds.dark]]) {
      const itok = themeEngine.generateThemeTokens(seed);
      assert.ok(itok.contrastReport.foregroundOnS1 >= 7.0, `inkslate:${label} AAA`);
      assert.ok(itok.contrastReport.primaryOnS1 >= 4.5, `inkslate:${label} accent AA`);
      assert.ok(itok.contrastReport.mutedOnS1 >= 4.5 && itok.contrastReport.mutedOnS1 <= 7.8, `inkslate:${label} muted calibrated`);
      const compiled = themeEngine.compileSeedToCss(seed, { themeId: 'inkslate' });
      assert.ok(compiled.css.includes('.hljs-keyword'), `inkslate:${label} emits Ghostty/Neovim syntax tokens`);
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
    assert.ok(css.includes('--oasis-font-italic:\'Maple Mono NF CN\''));
    assert.ok(css.includes(':where(:is(pre,code,'), 'Base code surfaces use :where() so italic rules always win cascade');
    assert.ok(css.includes('.hljs-comment'));
    assert.ok(css.includes('.hljs-keyword'));
    assert.ok(css.includes('blockquote,blockquote p,.italic'));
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
      // Outer shell & html/body unified on --oasis-s0 (matching sidebar) so Cmd+B never flashes s1 behind sidebar
      assert.ok(compiled.css.includes('.agy-shell:not([data-has-browser-hole="true"]){background-color:var(--oasis-s0)!important'));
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
    assert.ok(compiledUi.css.includes('--font-sans:'), 'applyMonoToUi must override --font-sans');
    assert.ok(compiledUi.css.includes('--vscode-font-family:'), 'applyMonoToUi must override --vscode-font-family');
    assert.ok(compiledUi.css.includes('[data-testid="conversation-view"]'), 'applyMonoToUi must cover main conversation view');
    assert.ok(compiledUi.css.includes(':not(.codicon):not([class*="codicon-"]):not(svg):not(svg *)'), 'Must exclude icons');
    assert.ok(compiledUi.css.includes("local('MapleMono-NF-CN-Italic')"), 'Must map exact macOS Maple Mono PS italic name');

    // 3. When applyMonoToUi is false (default) and fontFamily is empty, UI prose is NOT forced to monospace
    const codeOnly = themeEngine.compileStandaloneTypographyCss({
      monoFontFamily: 'FiraCode Nerd Font Mono, Maple Mono NF CN',
      italicFontFamily: 'Maple Mono NF CN',
      applyMonoToUi: false,
    });
    assert.ok(!codeOnly.includes('--font-sans:'), 'Default code-only mode must preserve native UI sans font');
    assert.ok(codeOnly.includes('OasisGhosttyMono'));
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
