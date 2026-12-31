import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const themeEngine = await loadWorkspaceModule('theme-engine', 'node');
const i18n = await loadWorkspaceModule('i18n', 'node');
const sensory = await loadWorkspaceModule('sensory-engine');
const stageUi = await loadWorkspaceModule('stage-ui');
const store = await loadWorkspaceModule('store');

/* ---------- Lightweight Mock DOM for Reversible TreeWalker & MutationObserver Tests ---------- */

function createMockDom() {
  class MockNode {
    constructor(nodeType) {
      this.nodeType = nodeType;
      this.parentElement = null;
      this.childNodes = [];
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
  }

  class MockText extends MockNode {
    constructor(value) {
      super(3);
      this.nodeValue = value;
    }
  }

  function matchSingleSelector(el, sel) {
    const s = sel.trim();
    if (!s) return false;
    if (s.startsWith('.')) {
      const cls = (el.attributes.get('class') || '').split(/\s+/);
      return cls.includes(s.slice(1));
    }
    const attrEq = s.match(/^\[([a-zA-Z0-9_-]+)(?:(\*|\^)?="([^"]*)")?\]$/);
    if (attrEq) {
      const [, attr, op, val] = attrEq;
      if (!el.attributes.has(attr)) return false;
      const cur = el.attributes.get(attr);
      if (val === undefined) return true;
      if (op === '*') return cur.includes(val);
      if (op === '^') return cur.startsWith(val);
      return cur === val;
    }
    const tagAttr = s.match(/^([a-zA-Z0-9]+)\[([a-zA-Z0-9_-]+)(\^)?="([^"]*)"\]$/);
    if (tagAttr) {
      const [, tag, attr, op, val] = tagAttr;
      if (el.tagName !== tag.toLowerCase()) return false;
      const cur = el.attributes.get(attr) || '';
      return op === '^' ? cur.startsWith(val) : cur === val;
    }
    return el.tagName === s.toLowerCase();
  }

  class MockElement extends MockNode {
    constructor(tagName, attrs = {}) {
      super(1);
      this.tagName = tagName.toLowerCase();
      this.attributes = new Map(Object.entries(attrs));
    }
    appendChild(child) {
      child.parentElement = this;
      this.childNodes.push(child);
      return child;
    }
    getAttribute(name) {
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    setAttribute(name, val) {
      this.attributes.set(name, String(val));
    }
    removeAttribute(name) {
      this.attributes.delete(name);
    }
    hasAttribute(name) {
      return this.attributes.has(name);
    }
    matches(selectorList) {
      return selectorList.split(',').some((s) => matchSingleSelector(this, s));
    }
    closest(selectorList) {
      let cur = this;
      while (cur) {
        if (cur.matches(selectorList)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selectorList) {
      const out = [];
      const visit = (node) => {
        for (const ch of node.childNodes) {
          if (ch.nodeType === 1) {
            if (ch.matches(selectorList)) out.push(ch);
            visit(ch);
          }
        }
      };
      visit(this);
      return out;
    }
  }

  const body = new MockElement('body');
  const doc = {
    nodeType: 9,
    body,
    documentElement: body,
    createTreeWalker(root, _whatToShow, filter) {
      const nodes = [];
      const walk = (parent) => {
        for (const ch of parent.childNodes) {
          const decision = filter && typeof filter.acceptNode === 'function' ? filter.acceptNode(ch) : 1;
          if (decision === 2) continue; // FILTER_REJECT skips subtree
          if (decision === 1) nodes.push(ch);
          if (ch.nodeType === 1) walk(ch);
        }
      };
      walk(root);
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < nodes.length ? nodes[idx] : null;
        },
      };
    },
  };

  return { doc, body, MockElement, MockText };
}

describe('Suite 4: @agy-oasis/theme-engine, @agy-oasis/i18n, @agy-oasis/sensory-engine & PrismPet Importer', () => {
  describe('OKLCH 5-Tier Elevation & WCAG Contrast Verification', () => {
    it('generates deterministic 5-tier elevation scales with WCAG AAA/AA contrast across all 42 curated presets', () => {
      assert.equal(themeEngine.THEME_PRESETS.length, 42);
      const ids = themeEngine.THEME_PRESETS.map((p) => p.id);
      assert.deepEqual(ids, ['atelier', 'folio', 'inkslate', 'nocturne', 'monolith', 'kanso', 'ocean', 'flexoki', 'kanagawa', 'rams', 'velvet', 'prism', 'celadon', 'aperture', 'mist', 'alabaster', 'latte', 'solarized', 'sakura', 'porcelain', 'matcha', 'washi', 'travertine', 'onyx', 'palenight', 'oceanic', 'darker', 'moss', 'obsidian', 'vesper', 'spacewalk', 'cyberpunk', 'dracula', 'tokyonight', 'nord', 'catppuccin', 'gruvbox', 'rosepine', 'carbon', 'verdigris', 'bordeaux', 'titanium']);
      assert.deepEqual(themeEngine.THEME_PRESET_IDS, ids);

      for (const preset of themeEngine.THEME_PRESETS) {
        const tokens = themeEngine.generatePresetTokens(preset.id);
        const { s0, s1, s2, s3, s4 } = tokens.surfaces;
        const lum = [s0, s1, s2, s3, s4].map((hex) => themeEngine.relativeLuminance(themeEngine.parseHexColor(hex)));

        // Every surface must be valid #rrggbb hex
        for (const hex of [s0, s1, s2, s3, s4]) {
          assert.match(hex, /^#[0-9a-f]{6}$/i);
        }

        // Foreground text on primary reading sheet (s1) and sidebar (s0) must meet >= 7.0 AAA contrast
        const fgOnS1 = themeEngine.contrastRatio(tokens.inks.foreground, s1);
        const sideOnS0 = themeEngine.contrastRatio(tokens.inks.sidebarForeground, s0);
        const mutedOnS1 = themeEngine.contrastRatio(tokens.inks.mutedForeground, s1);
        const primaryOnBg = themeEngine.contrastRatio(tokens.accent.primaryForeground, tokens.accent.primary);

        assert.ok(fgOnS1 >= 7.0, `${preset.id}: foreground on s1 contrast ${fgOnS1.toFixed(2)} < 7.0`);
        assert.ok(sideOnS0 >= 7.0, `${preset.id}: sidebarForeground on s0 contrast ${sideOnS0.toFixed(2)} < 7.0`);
        assert.ok(mutedOnS1 >= 4.5, `${preset.id}: mutedForeground on s1 contrast ${mutedOnS1.toFixed(2)} < 4.5`);
        assert.ok(primaryOnBg >= 4.5, `${preset.id}: primary button contrast ${primaryOnBg.toFixed(2)} < 4.5`);

        // 5-tier elevation surfaces should be distinct across frame -> reading sheet -> cards -> composer -> float
        assert.notEqual(s0, s1, `${preset.id}: s0 and s1 should be visually distinct`);
        assert.ok(lum.every((l) => l >= 0 && l <= 1));
      }
    });

    it('binds all 4 Antigravity CSS token namespaces and preserves [data-has-browser-hole="true"] transparency guard', () => {
      const compiled = themeEngine.compileSeedToCss(themeEngine.THEME_PRESETS[0].seed, {
        themeId: 'mist',
        customCss: 'body { background: red !important; } /* malicious override attempt */',
      });
      const css = compiled.css;

      // Oasis 5-tier tokens
      for (const tok of ['--oasis-s0', '--oasis-s1', '--oasis-s2', '--oasis-s3', '--oasis-s4', '--oasis-b1', '--oasis-b2']) {
        assert.ok(css.includes(tok), `Missing Oasis token: ${tok}`);
      }
      // Family 1: Host / shadcn
      for (const tok of ['--background:', '--foreground:', '--card:', '--popover:', '--sidebar:', '--border:', '--primary:', '--nux-radius-lg:']) {
        assert.ok(css.includes(tok), `Missing shadcn token: ${tok}`);
      }
      // Family 2: Tailwind v4
      for (const tok of ['--color-background:', '--color-sidebar:', '--color-card:', '--color-border:']) {
        assert.ok(css.includes(tok), `Missing Tailwind v4 token: ${tok}`);
      }
      // Family 3: Onyx / SDK
      for (const tok of ['--onyx-frame:', '--onyx-well:', '--onyx-raised:', '--shell-canvas:', '--sdk-color-surface:', '--glass:']) {
        assert.ok(css.includes(tok), `Missing Onyx/SDK token: ${tok}`);
      }
      // Family 4: VSCode / Monaco
      for (const tok of ['--vscode-editor-background:', '--vscode-sideBar-background:', '--vscode-panel-background:']) {
        assert.ok(css.includes(tok), `Missing VSCode/Monaco token: ${tok}`);
      }

      // Mandatory [data-has-browser-hole="true"] exclusion AND trailing transparent override after user CSS
      assert.ok(css.includes(':not([data-has-browser-hole="true"])'));
      // S4 popover/overlay rule must guard empty placeholders and composer descendants
      assert.ok(css.includes(':not(:empty)'));
      assert.ok(css.includes(':not([data-testid="agent-input-box"] *)'));
      assert.ok(css.includes(':not(.surface-composer-card *)'));
      const userCssIdx = css.indexOf('/* User Custom CSS */');
      const holeGuardIdx = css.lastIndexOf('[data-has-browser-hole="true"]');
      assert.ok(userCssIdx > 0 && holeGuardIdx > userCssIdx, 'Browser-hole transparent guard must appear AFTER user custom CSS');
      const tail = css.slice(holeGuardIdx);
      assert.ok(tail.includes('background: transparent !important;'));
    });

    it('detects Antigravity native polarity, adapts seedFromOklchParams auto mode, and clears host styles unconditionally', () => {
      // parseColorIsDark across hex, rgb/rgba, transparent, and oklch
      assert.equal(themeEngine.parseColorIsDark('#1A1B26'), true);
      assert.equal(themeEngine.parseColorIsDark('#F4F1E9'), false);
      assert.equal(themeEngine.parseColorIsDark('#111'), true);
      assert.equal(themeEngine.parseColorIsDark('rgb(26, 27, 38)'), true);
      assert.equal(themeEngine.parseColorIsDark('rgba(0, 0, 0, 0)'), null);
      assert.equal(themeEngine.parseColorIsDark('transparent'), null);
      assert.equal(themeEngine.parseColorIsDark('oklch(0.19 0.02 252)'), true);
      assert.equal(themeEngine.parseColorIsDark('oklch(96% 0.01 85)'), false);

      const lightMediaWin = {
        matchMedia: () => ({ matches: false }),
        getComputedStyle: () => ({ getPropertyValue: () => '', backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: '' }),
      };

      // Priority 1: Antigravity Tokyo Night body dark class beats light OS matchMedia
      const docClassDark = {
        documentElement: { className: '', style: { colorScheme: '', getPropertyValue: () => '' }, getAttribute: () => null },
        body: { className: 'theme-standalone dark dark-theme theme-dark', style: { getPropertyValue: () => '' }, getAttribute: () => null },
      };
      assert.equal(themeEngine.detectNativeHostIsDark(docClassDark, lightMediaWin), true);

      // Priority 2: Explicit inline html.style.colorScheme = 'dark' beats light OS matchMedia
      const docInlineScheme = {
        documentElement: { className: '', style: { colorScheme: 'dark', getPropertyValue: () => '' }, getAttribute: () => null },
        body: { className: '', style: { getPropertyValue: () => '' }, getAttribute: () => null },
      };
      assert.equal(themeEngine.detectNativeHostIsDark(docInlineScheme, lightMediaWin), true);

      // Priority 3: Inline html --background (#1A1B26) beats light computed override
      const docInlineVar = {
        documentElement: {
          className: '',
          style: { colorScheme: '', getPropertyValue: (k) => (k === '--background' ? '#1A1B26' : '') },
          getAttribute: () => null,
        },
        body: { className: '', style: { getPropertyValue: () => '' }, getAttribute: () => null },
      };
      const fakeLightComputedWin = {
        matchMedia: () => ({ matches: false }),
        getComputedStyle: () => ({ getPropertyValue: () => '#F4F1E9', backgroundColor: '#F4F1E9', colorScheme: 'light' }),
      };
      assert.equal(themeEngine.detectNativeHostIsDark(docInlineVar, fakeLightComputedWin), true);

      // Priority 4: Computed body background ignores transparent and falls through to computed colorScheme
      const docComputedFallback = {
        documentElement: { className: '', style: { colorScheme: '', getPropertyValue: () => '' }, getAttribute: () => null },
        body: { className: '', style: { getPropertyValue: () => '' }, getAttribute: () => null },
      };
      const computedSchemeDarkWin = {
        matchMedia: () => ({ matches: false }),
        getComputedStyle: () => ({ getPropertyValue: () => '', backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'dark' }),
      };
      assert.equal(themeEngine.detectNativeHostIsDark(docComputedFallback, computedSchemeDarkWin), true);

      // seedFromOklchParams('auto') prefers systemMode FIRST and adapts baseL across polarities
      const mistDarkAuto = themeEngine.seedFromOklchParams(
        {
          mode: 'auto',
          surfaceHue: 86,
          surfaceChroma: 0.011,
          baseL: 0.965,
          stepDeltaL: 0.026,
          accentHue: 186,
          accentChroma: 0.095,
          warmth: 0.14,
          contrast: 1.0,
          radiusScale: 1.0,
          fontWeightScale: 1.0,
          circadianWarmth: false,
          compactLayout: false,
          userBubbleTint: true,
          fontFamily: '',
          customCssThemeId: null,
        },
        { presetId: 'mist', systemMode: 'dark' },
      );
      assert.equal(mistDarkAuto.mode, 'dark');
      assert.ok(mistDarkAuto.baseL <= 0.24, `Expected dark-adapted baseL <= 0.24, got ${mistDarkAuto.baseL}`);

      const obsidianLightAuto = themeEngine.seedFromOklchParams(
        {
          mode: 'auto',
          surfaceHue: 68,
          surfaceChroma: 0.008,
          baseL: 0.188,
          stepDeltaL: 0.03,
          accentHue: 278,
          accentChroma: 0.132,
          warmth: 0.12,
          contrast: 1.0,
          radiusScale: 1.0,
          fontWeightScale: 1.0,
          circadianWarmth: false,
          compactLayout: false,
          userBubbleTint: true,
          fontFamily: '',
          customCssThemeId: null,
        },
        { presetId: 'obsidian', systemMode: 'light' },
      );
      assert.equal(obsidianLightAuto.mode, 'light');
      assert.ok(obsidianLightAuto.baseL >= 0.92, `Expected light-adapted baseL >= 0.92, got ${obsidianLightAuto.baseL}`);

      // clearThemeFromDocument removes all Oasis <style> nodes and data-oasis-* attrs when data-oasis-theme is present
      const htmlAttrs = new Map([
        ['data-oasis-theme', 'mist'],
        ['data-oasis-scheme', 'light'],
        ['data-oasis-cards', '1'],
        ['data-oasis-compact', '1'],
        ['lang', 'en'],
      ]);
      const removedStyles = [];
      const makeStyleNode = (id) => ({
        id,
        parentNode: { removeChild(el) { removedStyles.push(el.id); } },
      });
      const fakeDoc = {
        documentElement: {
          hasAttribute(name) { return htmlAttrs.has(name); },
          getAttribute(name) { return htmlAttrs.get(name) ?? null; },
          removeAttribute(name) { htmlAttrs.delete(name); },
        },
        querySelectorAll(sel) {
          return sel === 'style[data-oasis-theme-style="1"]' ? [makeStyleNode('s1'), makeStyleNode('s2')] : [];
        },
      };
      themeEngine.clearThemeFromDocument(fakeDoc);
      assert.deepEqual(removedStyles, ['s1', 's2']);
      assert.equal(htmlAttrs.has('data-oasis-theme'), false);
      assert.equal(htmlAttrs.has('data-oasis-scheme'), false);
      assert.equal(htmlAttrs.has('data-oasis-cards'), false);
      assert.equal(htmlAttrs.has('data-oasis-compact'), false);
      assert.equal(htmlAttrs.get('lang'), 'en');

      // V4.0: when data-oasis-theme is NOT present (applyToHost=false), preserve data-oasis-scheme!
      htmlAttrs.set('data-oasis-scheme', 'dark');
      htmlAttrs.set('data-oasis-cards', '1');
      removedStyles.length = 0;
      themeEngine.clearThemeFromDocument(fakeDoc);
      assert.deepEqual(removedStyles, ['s1', 's2']);
      assert.equal(htmlAttrs.get('data-oasis-scheme'), 'dark', 'data-oasis-scheme must survive when data-oasis-theme is absent');
      assert.equal(htmlAttrs.has('data-oasis-cards'), false);
    });

    it('sandboxes CustomCssThemeStore: rejects traversal, Windows reserved names, symlinks, and >256 KiB CSS', () => {
      const dir = makeTempDir('oasis-css-store-');
      try {
        const store = new themeEngine.CustomCssThemeStore(dir);
        const created = store.create({ name: 'Warm Ink', css: '/* ok */' });
        assert.ok(created.themeId);
        assert.equal(store.list().length >= 1, true);

        // Save valid CSS
        store.save(created.themeId, ':root { --x: 1; }');
        assert.equal(store.load(created.themeId).css.trim(), ':root { --x: 1; }');

        // Reject >256 KiB CSS
        assert.throws(() => store.save(created.themeId, 'a'.repeat(themeEngine.CUSTOM_CSS_MAX_BYTES + 1)));

        // Reject unsafe / reserved IDs
        for (const badId of ['../evil', 'con', 'nul', 'AUX', 'a/b', 'mist']) {
          assert.equal(themeEngine.isValidUserCustomCssThemeId(badId), false);
          assert.throws(() => store.create({ id: badId, name: 'Bad', css: '/* bad */' }));
        }

        // upsertThemeCss creates new 'custom' theme cleanly and updates existing theme in-place
        const upserted1 = store.upsert('custom', ':root { --oasis-custom: 1; }', 'My Custom');
        assert.equal(upserted1.themeId, 'custom');
        assert.equal(store.load('custom').css.trim(), ':root { --oasis-custom: 1; }');
        const upserted2 = themeEngine.upsertThemeCss(dir, 'custom', ':root { --oasis-custom: 2; }');
        assert.equal(upserted2.themeId, 'custom');
        assert.equal(store.load('custom').css.trim(), ':root { --oasis-custom: 2; }');
        assert.throws(() => store.upsert('con', '/* reserved */'));

        // Authentic 42 preset metadata check
        const metas = themeEngine.getPresetMeta();
        assert.equal(metas.length, 42);
        assert.equal(themeEngine.getPresetMeta('velvet').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('velvet').flat, true);
        for (const id of ['prism', 'celadon', 'aperture']) {
          assert.equal(themeEngine.getPresetMeta(id).adaptive, true);
          assert.equal(themeEngine.getPresetMeta(id).flat, true);
        }
        assert.equal(themeEngine.getPresetMeta('atelier').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('folio').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('inkslate').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('nocturne').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('monolith').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('monolith').flat, true);
        assert.equal(themeEngine.getPresetMeta('kanso').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('kanso').flat, true);
        assert.equal(themeEngine.getPresetMeta('ocean').adaptive, true);
        assert.equal(themeEngine.getPresetMeta('ocean').flat, true);
        assert.equal(themeEngine.getPresetMeta('onyx').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('palenight').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('palenight').flat, true);
        assert.equal(themeEngine.getPresetMeta('oceanic').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('oceanic').flat, true);
        assert.equal(themeEngine.getPresetMeta('darker').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('darker').flat, true);
        assert.equal(themeEngine.getPresetMeta('moss').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('vesper').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('spacewalk').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('cyberpunk').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('dracula').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('tokyonight').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('nord').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('catppuccin').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('gruvbox').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('rosepine').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('carbon').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('verdigris').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('bordeaux').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('titanium').mode, 'dark');
        assert.equal(themeEngine.getPresetMeta('sakura').mode, 'light');
        assert.equal(themeEngine.getPresetMeta('mist').mode, 'light');
        assert.equal(themeEngine.getPresetMeta('latte').mode, 'light');
        assert.equal(themeEngine.getPresetMeta('solarized').mode, 'light');
        assert.equal(themeEngine.getPresetMeta('porcelain').mode, 'light');
        assert.equal(themeEngine.getPresetMeta('matcha').mode, 'light');
        assert.equal(themeEngine.getPresetMeta('washi').mode, 'light');
        assert.equal(themeEngine.getPresetMeta('travertine').mode, 'light');
        assert.ok(themeEngine.PRESET_SEEDS.spacewalk.baseL === 0.145);
        assert.ok(themeEngine.PRESET_SEEDS.cyberpunk.baseL === 0.13);
        assert.ok(themeEngine.getPresetMeta('latte').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('solarized').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('spacewalk').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('cyberpunk').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('dracula').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('tokyonight').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('nord').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('catppuccin').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('gruvbox').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('rosepine').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('sakura').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('porcelain').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('matcha').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('washi').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('travertine').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('carbon').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('verdigris').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('bordeaux').contrastReport.foregroundOnS1 >= 7.0);
        assert.ok(themeEngine.getPresetMeta('titanium').contrastReport.foregroundOnS1 >= 7.0);

        // Reject symlink replacement on an existing user theme (never leaks outside secret!)
        const secretPath = path.join(dir, '..', 'outside-secret.txt');
        fs.writeFileSync(secretPath, 'TOP_SECRET');
        const targetCssPath = themeEngine.customCssThemePath(dir, created.themeId);
        fs.rmSync(targetCssPath, { force: true });
        fs.symlinkSync(secretPath, targetCssPath);
        const loadedSymlink = store.load(created.themeId);
        assert.equal(loadedSymlink.css.includes('TOP_SECRET'), false, 'Symlink target must never be read');
        assert.throws(() => store.delete(created.themeId), /symbolic link/i);
        fs.rmSync(targetCssPath, { force: true });
        fs.rmSync(secretPath, { force: true });
      } finally {
        rmTempDir(dir);
      }
    });
  });

  describe('13-Locale i18n Completeness & Reversible Zero-Observer DOM Translator', () => {
    it('provides 100% key completeness across all 13 locales, zh-TW conversion, and 3-form Russian plurals', () => {
      const locales = i18n.listSupportedLocales();
      assert.equal(locales.length, 13);
      const localeIds = locales.map((l) => l.id);
      assert.deepEqual(
        [...localeIds].sort(),
        ['de', 'en', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'ru', 'th', 'tr', 'vi', 'zh-CN', 'zh-TW'],
      );

      const enKeys = Object.keys(i18n.EN_OASIS_MESSAGES);
      const enHostKeys = Object.keys(i18n.EN_HOST_MESSAGES);
      assert.ok(enKeys.length >= 100, `Expected comprehensive Studio+Stage keys (>=100), got ${enKeys.length}`);
      assert.ok(enHostKeys.length >= 80);

      // Browser-safe createOasisI18n helper check
      const tZh = i18n.createOasisI18n('zh-CN');
      assert.equal(tZh.locale, 'zh-CN');
      assert.ok(tZh.tOasis(enKeys[0]).length > 0);

      for (const locale of localeIds) {
        const cat = i18n.getMessageCatalog(locale);
        for (const k of enKeys) {
          assert.ok(typeof cat.oasis[k] === 'string' && cat.oasis[k].length > 0, `Missing oasis key ${k} in ${locale}`);
        }
        for (const k of enHostKeys) {
          assert.ok(typeof cat.host[k] === 'string' && cat.host[k].length > 0, `Missing host key ${k} in ${locale}`);
        }
      }

      // zh-TW conversion check
      assert.notEqual(i18n.toZhTw('设置'), '设置');
      // V3.1 pure zh-CN copy (zero bilingual stutter) & host sidebar coverage
      assert.equal(tZh.tOasis('oasis.brand'), '绿洲');
      assert.equal(tZh.tOasis('oasis.tagline'), '智能工作台');
      assert.equal(tZh.tOasis('oasis.session.exportMd'), '导出文档');
      assert.equal(tZh.tOasis('oasis.stage.quickControls'), '快捷控制');
      assert.equal(tZh.tOasis('oasis.overview.title'), '工作概览');
      assert.equal(tZh.tOasis('oasis.audio.coreAudio'), '原生三角钢琴');
      assert.equal(tZh.tHost('Idle'), '空闲');
      assert.equal(tZh.tHost('Recent'), '最近');
      assert.equal(tZh.tHost('Pinned'), '已置顶');
      assert.equal(tZh.tHost('All'), '全部');
      assert.equal(i18n.createOasisI18n('zh-TW').tOasis('oasis.brand'), '綠洲');
      // V3.1 & V4.0 resolveEffectiveLocale('auto', hostLang) — never falls back to navigator.language!
      assert.equal(i18n.resolveEffectiveLocale('auto', 'zh-TW'), 'zh-TW');
      assert.equal(i18n.resolveEffectiveLocale('auto', 'zh-HK'), 'zh-TW');
      assert.equal(i18n.resolveEffectiveLocale('auto', 'zh-Hant'), 'zh-TW');
      assert.equal(i18n.resolveEffectiveLocale('auto', 'zh-CN'), 'zh-CN');
      assert.equal(i18n.resolveEffectiveLocale('auto', 'ja-JP'), 'ja');
      assert.equal(i18n.resolveEffectiveLocale('auto', 'ko-KR'), 'ko');
      assert.equal(i18n.resolveEffectiveLocale('auto', null), 'en');
      assert.equal(i18n.resolveEffectiveLocale('auto', ''), 'en');
      assert.equal(i18n.resolveEffectiveLocale('auto'), 'en');
      assert.equal(i18n.resolveEffectiveLocale('en', 'zh-CN'), 'en');
      assert.equal(i18n.resolveEffectiveLocale('zh-CN', 'en-US'), 'zh-CN');
      // V4.0 piano tracks & UX keys spot-check
      assert.equal(tZh.tOasis('oasis.piano.modeMelody'), '逐键名曲');
      assert.equal(tZh.tOasis('oasis.piano.track.nocturne'), '肖邦 · 降E大调夜曲');
      assert.equal(i18n.createOasisI18n('zh-TW').tOasis('oasis.piano.track.furElise'), '貝多芬 · 致愛麗絲');
      assert.equal(i18n.createOasisI18n('en').tOasis('oasis.piano.track.antigravity'), 'Antigravity — Zero-G Drift');
      // V5.0 visualizers, themes, concert queue, global command center & palette keys
      assert.equal(tZh.tOasis('oasis.stage.cyberrun'), '霓虹线框跑酷');
      assert.equal(i18n.createOasisI18n('en').tOasis('oasis.stage.cyberrun'), 'Vector Runner');
      assert.equal(i18n.createOasisI18n('en').tOasis('oasis.stage.vibeCyberrun'), 'Vector Runner · Cyber Overdrive');
      assert.equal(tZh.tOasis('oasis.stage.spacewalk'), '太空漫步星轨');
      assert.equal(tZh.tOasis('oasis.stage.cyberpunk'), '赛博朋克霓虹网格');
      assert.equal(tZh.tOasis('oasis.piano.track.preludeC'), '巴赫 · C大调前奏曲');
      assert.equal(tZh.tOasis('oasis.piano.track.gnossienne'), '萨蒂 · 格诺辛第一号');
      assert.equal(tZh.tOasis('oasis.piano.loopQueue'), '名曲连播');
      assert.equal(tZh.tOasis('oasis.global.subtitle'), '全局指挥中心');
      assert.equal(tZh.tOasis('oasis.global.copyRecap'), '复制每日总结');
      assert.equal(i18n.createOasisI18n('zh-TW').tOasis('oasis.stage.cyberpunk'), '賽博朋克霓虹網格');
      assert.equal(i18n.createOasisI18n('zh-TW').tOasis('oasis.global.subtitle'), '全局指揮中心');
      assert.equal(i18n.createOasisI18n('en').tOasis('oasis.palette.placeholder'), 'Type a command, track, theme, or session…');
      // Russian 3-form Slavic pluralizer (1 / 2-4 / 5-20 / 21)
      assert.equal(i18n.ruPlural(1, 'файл', 'файла', 'файлов'), 'файл');
      assert.equal(i18n.ruPlural(3, 'файл', 'файла', 'файлов'), 'файла');
      assert.equal(i18n.ruPlural(5, 'файл', 'файла', 'файлов'), 'файлов');
      assert.equal(i18n.ruPlural(11, 'файл', 'файла', 'файлов'), 'файлов');
      assert.equal(i18n.ruPlural(21, 'файл', 'файла', 'файлов'), 'файл');
    });

    it('disconnects MutationObserver completely in en mode (0% idle) and translates/reverses host DOM while skipping code/user/Oasis roots', () => {
      const { doc, body, MockElement, MockText } = createMockDom();
      let observeCalls = 0;
      let disconnectCalls = 0;
      class SpyObserver {
        constructor(cb) {
          this.cb = cb;
        }
        observe() {
          observeCalls += 1;
        }
        disconnect() {
          disconnectCalls += 1;
        }
      }

      // Host button (should translate)
      const btn = new MockElement('button', { 'aria-label': 'Settings' });
      const btnText = new MockText('Settings');
      btn.appendChild(btnText);
      body.appendChild(btn);

      // Excluded: [data-oasis-root]
      const oasisRoot = new MockElement('div', { 'data-oasis-root': 'hud' });
      const oasisText = new MockText('Settings');
      oasisRoot.appendChild(oasisText);
      body.appendChild(oasisRoot);

      // Excluded: <code>
      const codeEl = new MockElement('code');
      const codeText = new MockText('Settings');
      codeEl.appendChild(codeText);
      body.appendChild(codeEl);

      // Excluded: user message bubble
      const userBubble = new MockElement('div', { 'data-testid': 'user-message-bubble' });
      const userText = new MockText('Settings');
      userBubble.appendChild(userText);
      body.appendChild(userBubble);

      // Excluded: sidebar conversation title
      const sidebarRow = new MockElement('div', { 'data-testid': 'conversation-row-sidebar' });
      const titleSpan = new MockElement('span');
      const titleText = new MockText('Settings');
      titleSpan.appendChild(titleText);
      sidebarRow.appendChild(titleSpan);
      body.appendChild(sidebarRow);

      // Start in 'en': ZERO observer instantiation / observe calls!
      const tr = i18n.createDomTranslator({
        document: doc,
        root: body,
        locale: 'en',
        MutationObserverCtor: SpyObserver,
      });
      assert.equal(tr.isObserving, false);
      assert.equal(observeCalls, 0);
      assert.equal(btnText.nodeValue, 'Settings');

      // Switch to 'ja': translates host button & aria-label, skips all excluded subtrees, attaches observer
      tr.apply('ja');
      assert.equal(tr.isObserving, true);
      assert.equal(observeCalls, 1);
      assert.notEqual(btnText.nodeValue, 'Settings');
      assert.notEqual(btn.getAttribute('aria-label'), 'Settings');
      assert.equal(oasisText.nodeValue, 'Settings', '[data-oasis-root] must be skipped');
      assert.equal(codeText.nodeValue, 'Settings', '<code> must be skipped');
      assert.equal(userText.nodeValue, 'Settings', 'user-message-bubble must be skipped');
      assert.equal(titleText.nodeValue, 'Settings', 'sidebar conversation title must be skipped');

      // Switch back to 'en': disconnects observer & cleanly restores original DOM text + attributes!
      tr.apply('en');
      assert.equal(tr.isObserving, false);
      assert.equal(disconnectCalls, 1);
      assert.equal(btnText.nodeValue, 'Settings');
      assert.equal(btn.getAttribute('aria-label'), 'Settings');
      assert.equal(tr.trackedTextCount, 0);
      assert.equal(tr.trackedAttrCount, 0);
      tr.dispose();
    });
  });

  describe('Sensory Engine: Double-Escapement Piano Physics, 1D Collision Solver, Priority FSM & MotionClock', () => {
    it('simulates double-escapement hammer rebound, check-rail catch, and strict <=620ms settle-to-0-fps', () => {
      const physics = new sensory.PianoPhysicsEngine();
      const t0 = 10_000;
      physics.applyPulse({ kind: 'key', xRatio: 0.42, intensity: 0.96, midi: 60 }, 'piano', t0, 0.42);

      let sawRebound = false;
      let sawPeak = false;
      let settledAtMs = null;

      // Step in 28ms frames up to 1000ms
      for (let elapsed = 28; elapsed <= 1000; elapsed += 28) {
        const res = physics.step(28, 'piano', t0 + elapsed);
        for (let k = 0; k < sensory.NUM_WHITE_KEYS; k++) {
          if (physics.hammerLift[k] >= 0.99) sawPeak = true;
          if (physics.hammerVel[k] < 0) sawRebound = true;
        }
        if (res.settled) {
          settledAtMs = elapsed;
          assert.equal(res.maxActivity, 0);
          break;
        }
      }

      assert.equal(sawPeak, true, 'Expected hammer to reach apex (lift >= 1.0)');
      assert.equal(sawRebound, true, 'Expected double-escapement rebound (vel < 0)');
      assert.ok(
        settledAtMs !== null && settledAtMs <= 620,
        `Expected settle-to-0-fps within <=620ms, settled at ${settledAtMs}ms`,
      );
      // Verify all key & hammer states are zeroed at rest
      assert.equal(physics.whitePress.every((v) => v === 0), true);
      assert.equal(physics.hammerLift.every((v) => v === 0), true);
      assert.equal(physics.motes.length, 0);

      // Verify harmonic quantizer locks arbitrary MIDI notes to Dmaj9 scale degrees
      const q = sensory.quantizeMidiToScale(61, 'Dmaj9');
      assert.ok(Number.isInteger(q) && q >= 36 && q <= 95);
    });

    it('solves 1D non-overlapping relaxation with guaranteed safeGap and boundary clamping', () => {
      const clumped = [
        { idx: 0, xPct: 50 },
        { idx: 1, xPct: 50.2 },
        { idx: 2, xPct: 50.4 },
        { idx: 3, xPct: 91 },
        { idx: 4, xPct: 93 },
        { idx: 5, xPct: 94.5 },
      ];
      const minGap = 10;
      const minX = 5;
      const maxX = 95;
      const solved = sensory.relaxNonOverlapping1D(clumped, minGap, minX, maxX);
      const safeGap = Math.min(minGap, (maxX - minX) / (solved.length - 1));

      for (let i = 0; i < solved.length; i++) {
        assert.ok(
          solved[i].xPct >= minX - 1e-6 && solved[i].xPct <= maxX + 1e-6,
          `Actor ${i} out of bounds: ${solved[i].xPct}`,
        );
        if (i > 0) {
          const gap = solved[i].xPct - solved[i - 1].xPct;
          assert.ok(
            gap >= safeGap - 1e-6,
            `Overlap detected between ${i - 1} and ${i}: gap=${gap} < safeGap=${safeGap}`,
          );
        }
      }
    });

    it('enforces single-owner Priority FSM 0..3 arbitration and clean reset', async () => {
      const fsm = new sensory.PriorityFsm();
      const events = [];
      assert.equal(fsm.priority, 0);
      assert.equal(fsm.owner, 'rest');

      // Priority 1 (AI hook) succeeds from rest
      assert.equal(fsm.enter(1, 'ai-hook', () => events.push('p1'), 500), true);
      assert.equal(fsm.priority, 1);
      assert.equal(fsm.owner, 'ai-hook');

      // Priority 2 (social theater) preempts Priority 1
      assert.equal(fsm.enter(2, 'social', () => events.push('p2'), 500), true);
      assert.equal(fsm.priority, 2);
      assert.equal(fsm.owner, 'social');

      // Lower Priority 1 CANNOT preempt Priority 2
      assert.equal(fsm.enter(1, 'ai-hook-late', () => events.push('p1-late'), 500), false);
      assert.equal(fsm.owner, 'social');

      // Priority 3 (user click/drag) preempts Priority 2
      let resetFired = false;
      assert.equal(
        fsm.enter(3, 'user-drag', () => events.push('p3'), 40, () => {
          resetFired = true;
        }),
        true,
      );
      assert.equal(fsm.priority, 3);
      assert.equal(fsm.owner, 'user-drag');

      // Priority 2 CANNOT preempt Priority 3
      assert.equal(fsm.enter(2, 'social-blocked', () => events.push('p2-blocked'), 500), false);

      // Auto-resets back to priority 0 ('rest') once duration expires
      await new Promise((r) => setTimeout(r, 80));
      assert.equal(resetFired, true);
      assert.equal(fsm.priority, 0);
      assert.equal(fsm.owner, 'rest');
      assert.deepEqual(events, ['p1', 'p2', 'p3']);
      fsm.clearTimers();
    });

    it('OasisMotionClock stays at 0 fps when idle and stops cleanly on sleep/dispose', () => {
      const clock = new sensory.OasisMotionClock({ fpsCap: 30 });
      assert.equal(clock.isRunning(), false);
      assert.equal(clock.getDiagnostics().activeSubscribers, 0);

      clock.subscribe('test-sub', () => false);
      assert.equal(clock.isRunning(), false, 'Subscribing without wake must stay at 0 fps');
      clock.sleep('test-sub');
      assert.equal(clock.isRunning(), false);
      clock.dispose();
    });

    it('hitTestKey clicks black & white keys (black keys win at seams, custom padX works) and clears canvas on mode=off/muted', () => {
      const widthCss = 400;
      const padX = sensory.PAD_X;
      const usableW = widthCss - padX * 2;
      const keyW = usableW / sensory.NUM_WHITE_KEYS;
      const topY = sensory.PIANO_KEYBED_TOP;

      // Outer margin returns null
      assert.equal(sensory.hitTestPianoKey(4, topY + 5, widthCss), null);
      assert.equal(sensory.hitTestPianoKey(widthCss - 4, topY + 5, widthCss), null);

      // Click bottom half of first white key (C2 -> midi 36)
      const whiteHit = sensory.hitTestPianoKey(padX + keyW * 0.5, topY + 12, widthCss);
      assert.ok(whiteHit);
      assert.equal(whiteHit.isBlack, false);
      assert.equal(whiteHit.whiteIdx, 0);
      assert.equal(whiteHit.midi, 36);

      // Click elevated black key C#2 (seam between whiteIdx 0 and 1, upper region)
      const blackHit = sensory.hitTestPianoKey(padX + keyW * 1.0, topY + 4, widthCss);
      assert.ok(blackHit);
      assert.equal(blackHit.isBlack, true);
      assert.equal(blackHit.whiteIdx, 0);
      assert.equal(blackHit.midi, 37);

      // Dynamic padX (e.g. matching composer border-radius inset) shifts hit-test boundary
      assert.equal(sensory.hitTestPianoKey(20, topY + 12, widthCss, 24), null);
      const paddedHit = sensory.hitTestPianoKey(24 + ((widthCss - 48) / sensory.NUM_WHITE_KEYS) * 0.5, topY + 12, widthCss, 24);
      assert.equal(paddedHit?.whiteIdx, 0);

      // PianoVisualizerEngine.setConfig({ mode: 'off' }) and { muted: true } call ctx.clearRect() immediately
      let clearCalls = 0;
      const mockCtx = {
        clearRect: () => { clearCalls += 1; },
        setTransform: () => {},
        scale: () => {},
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        arc: () => {},
        roundRect: () => {},
        fill: () => {},
        stroke: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        fillText: () => {},
        createLinearGradient: () => ({
          addColorStop: (_off, col) => {
            if (/rgba\(\s*rgba?\(/i.test(String(col))) throw new SyntaxError(`Nested rgba color: ${col}`);
          },
        }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
      };
      const mockCanvas = {
        width: 400,
        height: 30,
        style: {},
        parentElement: null,
        getContext: () => mockCtx,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 30 }),
        addEventListener: () => {},
        removeEventListener: () => {},
      };
      const clock = new sensory.OasisMotionClock({ fpsCap: 30 });
      const engine = new sensory.PianoVisualizerEngine(clock, 'test-piano');
      engine.attach(mockCanvas);
      const afterAttach = clearCalls;
      assert.ok(afterAttach >= 1, 'Initial mode=off attach must clear canvas');

      engine.updateConfig({ mode: 'piano', muted: false });
      assert.equal(sensory.rgbTriplet('rgba(10, 14, 24, 0.58)', '0,0,0'), '10,14,24');
      assert.equal(sensory.rgbTriplet('10, 14, 24', '0,0,0'), '10,14,24');
      assert.equal(sensory.rgbTriplet('#7aa2f7', '0,0,0'), '122,162,247');
      // Defensive draw3DPiano must not throw SyntaxError on accidental rgba(...) sideShadow / stringLine / noteInk
      const badPalette = {
        ...sensory.resolvePianoPalette('obsidian', true),
        sideShadow: 'rgba(10, 14, 24, 0.58)',
        stringLine: 'rgb(100, 110, 120)',
        noteInk: '#7aa2f7',
      };
      engine.physics.applyPulse({ kind: 'key', xRatio: 0.5, intensity: 0.9 }, 'piano', 1000, 0.5);
      assert.doesNotThrow(() => sensory.draw3DPiano(mockCtx, engine.physics, 400, 30, badPalette));

      const beforeMute = clearCalls;
      engine.updateConfig({ muted: true });
      assert.ok(clearCalls > beforeMute, 'Switching to muted=true must immediately call clearRect');
      assert.equal(engine.isAnimating(), false);

      engine.updateConfig({ mode: 'piano', muted: false });
      const beforeOff = clearCalls;
      engine.updateConfig({ mode: 'off' });
      assert.ok(clearCalls > beforeOff, 'Switching to mode=off must immediately call clearRect');
      assert.equal(engine.isAnimating(), false);

      engine.detach();
      clock.dispose();
    });

    it('renders all 5 built-in pixel32 Oasis companions across all 6 poses, supports progress-orb archetype & origamiForm', () => {
      assert.deepEqual(
        [...sensory.BUILTIN_COMPANION_IDS],
        ['nyx', 'moss', 'kanso', 'lantern', 'bonsai'],
      );
      const poses = ['idle', 'walk', 'working', 'reading', 'sleep', 'dragged'];
      for (const id of sensory.BUILTIN_COMPANION_IDS) {
        for (const pose of poses) {
          const uri = sensory.renderBuiltinCompanionDataUri(id, pose);
          assert.ok(
            uri.startsWith('data:image/svg+xml'),
            `Expected SVG data URI for ${id}:${pose}`,
          );
          assert.ok(uri.includes('crispEdges'), `Expected crispEdges pixel rendering for ${id}:${pose}`);
        }
      }

      const builtinPack = sensory.createBuiltinCompanionPack();
      assert.equal(builtinPack.tier, 'pixel32');
      assert.equal(Object.keys(builtinPack.species).length, 5);

      // Verify ProgressOrbEngine initializes cleanly and supports setSize() + mode transitions
      const orbClock = new sensory.OasisMotionClock({ fpsCap: 30 });
      const orb = new sensory.ProgressOrbEngine(orbClock, 'test-orb');
      orb.setSize(32);
      orb.setMode('working');
      assert.equal(sensory.resolveProgressOrbMode({ status: 'running', phase: 'tool', phaseDetail: 'read_file' }), 'searching');
      assert.equal(sensory.resolveProgressOrbMode({ status: 'running', phase: 'streaming' }), 'composing');
      assert.equal(sensory.resolveProgressOrbMode({ status: 'idle' }), 'idle');
      orb.detach();
      orbClock.dispose();

      // Verify Kanso Origami builds distinct SVGs for cat, crane, and fox
      const { doc, MockElement } = createMockDom();
      doc.createElementNS = (_ns, tag) => new MockElement(tag);
      for (const form of ['cat', 'crane', 'fox']) {
        const svg = sensory.buildInstrumentSvg(doc, {
          archetype: 'kanso-origami',
          origamiForm: form,
          sizePx: 36,
          contextPct: 42,
          status: 'working',
          gazeX: 0.2,
          blinking: false,
          accentHex: '#4FD1B8',
          isDark: true,
        });
        assert.equal(svg.tagName, 'svg');
        assert.ok(svg.childNodes.length > 0, `Expected geometry nodes for origamiForm=${form}`);
      }
    });

    it('computes 7-day pace marker angle clockwise matching remaining arc (NOT mirrored 1-pace)', () => {
      // 0% -> 12 o'clock (-PI/2)
      assert.ok(Math.abs(stageUi.computePaceMarkerAngleRad(0) - -Math.PI / 2) < 1e-9);
      // 25% -> 3 o'clock (0 rad)
      assert.ok(Math.abs(stageUi.computePaceMarkerAngleRad(0.25) - 0) < 1e-9);
      // 65% remaining -> 0.65 * 2*PI - PI/2 = 0.8*PI rad (cos < 0, sin > 0; mirrored 35% would have cos > 0!)
      const angle65 = stageUi.computePaceMarkerAngleRad(0.65);
      const expected65 = 0.65 * 2 * Math.PI - Math.PI / 2;
      assert.ok(Math.abs(angle65 - expected65) < 1e-9);
      assert.ok(Math.cos(angle65) < 0 && Math.sin(angle65) > 0, '65% tick must sit in lower-left quadrant (clockwise past 6 oclock), not mirrored 35%');
    });
  });

  describe('PrismPet Sprite Importer (Store PackManager + Sensory EntityPack Descriptor)', () => {
    it('imports valid PNG PrismPet sprites into a validated EntityPack and rejects fake non-PNGs & symlinks', () => {
      const tmp = makeTempDir('oasis-prismpet-import-');
      const srcDir = path.join(tmp, 'prismpet-src', 'mochi');
      const packsDir = path.join(tmp, 'packs');
      fs.mkdirSync(srcDir, { recursive: true });

      // Minimal valid 8-byte PNG signature + dummy payload
      const validPng = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from('IHDR-dummy-png-body'),
      ]);

      try {
        fs.writeFileSync(path.join(srcDir, 'idle.png'), validPng);
        fs.writeFileSync(path.join(srcDir, 'working.png'), validPng);
        fs.writeFileSync(path.join(srcDir, 'sleep.png'), validPng);

        const pm = new store.PackManager({ packsDir });
        const imported = pm.importPrismPetSprites({
          sourceDir: path.join(tmp, 'prismpet-src'),
          species: 'mochi',
          tier: 'hd',
        });

        assert.equal(imported.pack.kind, 'entity');
        assert.equal(imported.pack.prismpetImported, true);
        assert.equal(imported.pack.tier, 'hd');
        assert.deepEqual(imported.importedStates.sort(), ['idle', 'sleep', 'working']);
        assert.equal(imported.pack.states.idle.sprite, 'sprites/idle.png');
        assert.ok(fs.existsSync(imported.manifestPath));

        // Reload via PackManager and confirm valid pack summary
        pm.reloadIfChanged();
        const summaries = pm.listSummaries('entity');
        assert.equal(summaries.length, 1);
        assert.equal(summaries[0].valid, true);

        // Sensory engine EntityPackDescriptor import check
        const desc = sensory.importPrismPetEntityPack(
          { mochi: { idle: 'sprites/idle.png', working: 'sprites/working.png' } },
          'hd',
        );
        assert.equal(desc.tier, 'hd');
        assert.equal(desc.species.mochi.idle, 'sprites/idle.png');

        // Reject bogus non-PNG masquerading as idle.png
        const badSrc = path.join(tmp, 'bad-src');
        fs.mkdirSync(badSrc, { recursive: true });
        fs.writeFileSync(path.join(badSrc, 'idle.png'), 'NOT_A_PNG_SCRIPT');
        assert.throws(
          () => pm.importPrismPetSprites({ sourceDir: badSrc, packId: 'bad-png' }),
          /Invalid PNG header/i,
        );

        // Reject symlinked sprite
        const symSrc = path.join(tmp, 'sym-src');
        fs.mkdirSync(symSrc, { recursive: true });
        fs.symlinkSync(path.join(srcDir, 'idle.png'), path.join(symSrc, 'idle.png'));
        assert.throws(() => pm.importPrismPetSprites({ sourceDir: symSrc, packId: 'sym-png' }));
      } finally {
        rmTempDir(tmp);
      }
    });

    it('batch-imports multi-species PrismPet assets + props/ PNGs, toggles packs, and jails asset resolution', () => {
      const tmp = makeTempDir('oasis-prismpet-batch-');
      const assetsDir = path.join(tmp, 'assets');
      const packsDir = path.join(tmp, 'packs');
      const validPng = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from('IHDR-batch-png'),
      ]);

      try {
        for (const sp of ['mochi', 'nyx', 'dragon']) {
          const spDir = path.join(assetsDir, 'sprites', sp);
          fs.mkdirSync(spDir, { recursive: true });
          for (const pose of ['idle.png', 'walk.png', 'working.png', 'reading.png', 'sleep.png', 'dragged.png']) {
            fs.writeFileSync(path.join(spDir, pose), validPng);
          }
        }
        const propsDir = path.join(assetsDir, 'props');
        fs.mkdirSync(propsDir, { recursive: true });
        for (const prop of ['book_1.png', 'book_2.png', 'plant_1.png', 'plant_2.png']) {
          fs.writeFileSync(path.join(propsDir, prop), validPng);
        }

        const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
        try {
          const pm = new store.PackManager({ packsDir, db });
          const res = pm.importPrismPetSprites({ sourceDir: assetsDir, tier: 'hd' });
          assert.equal(res.batch, true);
          assert.deepEqual([...res.speciesIds].sort(), ['dragon', 'mochi', 'nyx']);
          assert.equal(res.importedPacks?.length, 4); // 3 species packs + 1 props pack
          assert.ok(res.propsPack, 'Expected props pack to be imported');
          assert.deepEqual([...res.propsImported].sort(), ['book_1', 'book_2', 'plant_1', 'plant_2']);
          assert.equal(res.totalSpritesCopied, 3 * 6 + 4);

          // togglePack persists enabled state
          pm.togglePack('prismpet-mochi', false);
          assert.equal(pm.isPackEnabled('prismpet-mochi'), false);
          pm.togglePack('prismpet-mochi', true);
          assert.equal(pm.isPackEnabled('prismpet-mochi'), true);

          // resolvePackAssetFile serves valid sprite and rejects traversal (returns null)
          const resolved = pm.resolvePackAssetFile('prismpet-mochi', 'sprites/idle.png', 'entity');
          assert.ok(resolved && fs.existsSync(resolved));
          assert.equal(pm.resolvePackAssetFile('prismpet-mochi', '../../oasis.db', 'entity'), null);

          // readEntityPackDataUris returns base64 data:image/png URIs
          const uris = pm.readEntityPackDataUris('prismpet-mochi');
          assert.ok(uris.idle?.startsWith('data:image/png;base64,'));
        } finally {
          db.close();
        }
      } finally {
        rmTempDir(tmp);
      }
    });
  });

  describe('V2.0 FloatingLayerManager, Mute Decoupling, Audio Volume 0% & StageRuntime', () => {
    it('FloatingLayerManager enforces mutual exclusion, outside-click composedPath dismiss, anchor zero-reopen-race, Escape, zero idle listeners, and viewport clamping', () => {
      const makeBus = () => {
        const map = new Map();
        return {
          addEventListener(type, fn) {
            if (!map.has(type)) map.set(type, new Set());
            map.get(type).add(fn);
          },
          removeEventListener(type, fn) {
            map.get(type)?.delete(fn);
          },
          emit(type, evt) {
            for (const fn of [...(map.get(type) ?? [])]) fn(evt);
          },
          count() {
            let n = 0;
            for (const s of map.values()) n += s.size;
            return n;
          },
        };
      };

      const docBus = makeBus();
      const winBus = { ...makeBus(), innerWidth: 1000, innerHeight: 700 };
      const mgr = new stageUi.FloatingLayerManager(docBus, winBus);

      const mkNode = (name) => ({ name, contains: () => false });
      const gitHost = mkNode('git-host');
      const gitAnchor = mkNode('git-anchor');
      const ctxHost = mkNode('ctx-host');
      const ctxAnchor = mkNode('ctx-anchor');
      const sceneHost = mkNode('scene-host');
      const sceneAnchor = mkNode('scene-anchor');
      const outside = mkNode('outside');

      const closed = [];
      mgr.register({ id: 'gitBranchMenu', getHost: () => gitHost, getAnchor: () => gitAnchor, onClose: () => closed.push('gitBranchMenu') });
      mgr.register({ id: 'contextBreakdown', getHost: () => ctxHost, getAnchor: () => ctxAnchor, onClose: () => closed.push('contextBreakdown') });
      mgr.register({ id: 'scenePopover', getHost: () => sceneHost, getAnchor: () => sceneAnchor, onClose: () => closed.push('scenePopover') });

      // Zero idle listeners when nothing is open
      assert.equal(docBus.count() + winBus.count(), 0);

      // Mutual exclusion: opening scenePopover automatically closes contextBreakdown
      mgr.open('contextBreakdown');
      assert.equal(mgr.isOpen('contextBreakdown'), true);
      assert.ok(docBus.count() > 0 && winBus.count() > 0);
      mgr.open('scenePopover');
      assert.equal(mgr.isOpen('contextBreakdown'), false);
      assert.equal(mgr.isOpen('scenePopover'), true);
      assert.deepEqual(closed, ['contextBreakdown']);

      // Clicking the anchor button (composedPath includes sceneAnchor) MUST NOT close in capture phase (zero reopen race!)
      docBus.emit('pointerdown', { target: sceneAnchor, composedPath: () => [sceneAnchor, outside] });
      assert.equal(mgr.isOpen('scenePopover'), true, 'Anchor click must not dismiss before toggle handler runs');

      // Clicking inside the popover host MUST NOT close
      docBus.emit('pointerdown', { target: sceneHost, composedPath: () => [sceneHost, outside] });
      assert.equal(mgr.isOpen('scenePopover'), true);

      // Clicking outside both host & anchor dismisses and tears down all global listeners
      docBus.emit('pointerdown', { target: outside, composedPath: () => [outside] });
      assert.equal(mgr.isOpen('scenePopover'), false);
      assert.equal(mgr.hasAnyOpen(), false);
      assert.equal(docBus.count() + winBus.count(), 0, 'Must unbind all listeners when last layer closes');

      // Escape dismisses open layer and returns to zero listeners
      mgr.open('gitBranchMenu');
      assert.equal(mgr.isOpen('gitBranchMenu'), true);
      let prevented = false;
      docBus.emit('keydown', { key: 'Escape', preventDefault: () => { prevented = true; }, stopPropagation: () => {} });
      assert.equal(prevented, true);
      assert.equal(mgr.isOpen('gitBranchMenu'), false);
      assert.equal(docBus.count() + winBus.count(), 0);

      // clampPopoverPosition stays strictly inside [12, vw - 12] & flips below when anchor is near top
      const nearRightBottom = stageUi.clampPopoverPosition({
        anchorRect: { left: 960, right: 995, top: 640, bottom: 670 },
        width: 320,
        estimatedHeight: 280,
        win: winBus,
      });
      assert.ok(nearRightBottom.left >= 12 && nearRightBottom.left + 320 <= 1000 - 12);
      assert.equal(nearRightBottom.placement, 'above');

      const nearTopLeft = stageUi.clampPopoverPosition({
        anchorRect: { left: 4, right: 40, top: 20, bottom: 44 },
        width: 280,
        estimatedHeight: 260,
        preferAbove: true,
        align: 'left',
        win: winBus,
      });
      assert.equal(nearTopLeft.left, 12);
      assert.equal(nearTopLeft.placement, 'below');
      mgr.dispose();
    });

    it('decouples audio mute from stage visuals, preserves 0% audio volume without coercing to 85%, and exposes StageRuntime.triggerCompact', () => {
      const protocolMod = {
        defaultState: (sensoryPatch, isScreenMirrored = false) => ({
          config: {
            sensory: {
              muted: false,
              autoMuteOnMirror: true,
              pianoMode: 'piano',
              entityMode: 'origami',
              acousticEngine: 'felt',
              ...sensoryPatch,
            },
          },
          isScreenMirrored,
        }),
      };

      // Audio muted alone NEVER suppresses stage visuals (piano/pet remain active!)
      assert.equal(stageUi.isStageVisualSuppressed(protocolMod.defaultState({ muted: true, autoMuteOnMirror: true }, false)), false);
      // Screen mirrored with autoMuteOnMirror disabled does NOT suppress
      assert.equal(stageUi.isStageVisualSuppressed(protocolMod.defaultState({ muted: false, autoMuteOnMirror: false }, true)), false);
      // ONLY autoMuteOnMirror + isScreenMirrored suppresses visuals
      assert.equal(stageUi.isStageVisualSuppressed(protocolMod.defaultState({ muted: false, autoMuteOnMirror: true }, true)), true);

      // OasisAudioEngine volume 0% MUST stay 0 (never coerce 0 -> 0.85)
      const gainCalls = [];
      let createdMasterGain = null;
      const origAudioContext = globalThis.AudioContext;
      class FakeAudioContext {
        constructor() {
          this.state = 'running';
          this.currentTime = 1.0;
          this.sampleRate = 44100;
          this.destination = {};
        }
        createGain() {
          const g = {
            gain: {
              value: 1,
              setValueAtTime: () => {},
              linearRampToValueAtTime: () => {},
              exponentialRampToValueAtTime: () => {},
              setTargetAtTime: (val) => gainCalls.push(val),
              cancelScheduledValues: () => {},
            },
            connect: () => {},
            disconnect: () => {},
          };
          if (!createdMasterGain) createdMasterGain = g;
          return g;
        }
        createOscillator() {
          return {
            type: 'sine',
            frequency: { value: 440, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
            detune: { value: 0, setValueAtTime: () => {} },
            connect: () => {},
            start: () => {},
            stop: () => {},
            onended: null,
          };
        }
        createBiquadFilter() {
          return {
            type: 'lowpass',
            frequency: { value: 1000, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
            Q: { value: 1 },
            connect: () => {},
          };
        }
        createBuffer(_ch, len) {
          return { getChannelData: () => new Float32Array(len) };
        }
        createBufferSource() {
          return { buffer: null, connect: () => {}, start: () => {}, stop: () => {}, onended: null };
        }
        resume() { return Promise.resolve(); }
        suspend() { return Promise.resolve(); }
        close() { this.state = 'closed'; return Promise.resolve(); }
      }

      globalThis.AudioContext = FakeAudioContext;
      try {
        const engine = new sensory.OasisAudioEngine({ timbre: 'felt', volume: 0, muted: false });
        engine.triggerPulse({ kind: 'key', xRatio: 0.5, intensity: 0.8 }, 'piano', 0.5, 1000);
        assert.ok(createdMasterGain, 'Expected FakeAudioContext masterGain to be instantiated');
        assert.equal(createdMasterGain.gain.value, 0, 'Initial volume=0 must NOT be coerced to 0.85');

        engine.updateConfig({ volume: 0.5 });
        assert.ok(Math.abs(gainCalls.at(-1) - 0.5 * 0.88) < 1e-6);
        engine.updateConfig({ volume: 0 });
        assert.equal(gainCalls.at(-1), 0, 'Updating volume to 0 must set masterGain to 0 (not 0.85)');
        engine.dispose();
      } finally {
        if (origAudioContext === undefined) delete globalThis.AudioContext;
        else globalThis.AudioContext = origAudioContext;
      }

      // StageRuntime exposes triggerCompact and exportActiveMarkdown for daemon RPC & footer controls
      assert.equal(typeof stageUi.StageRuntime.prototype.triggerCompact, 'function');
      assert.equal(typeof stageUi.StageRuntime.prototype.exportActiveMarkdown, 'function');
    });

    it('AnchorRegistry.findSidebar ignores full-width [data-testid="sidebar-split"] wrapper and computes /oasis left+right insets cleanly', () => {
      const origHtmlEl = globalThis.HTMLElement;
      class FakeEl {
        constructor(tag, attrs, rect, style = {}) {
          this.tagName = tag;
          this.nodeType = 1;
          this.attrs = new Map(Object.entries(attrs));
          this._rect = rect;
          this._style = { display: 'flex', visibility: 'visible', opacity: '1', ...style };
          this.children = [];
          this.parentElement = null;
        }
        appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
        hasAttribute(k) { return this.attrs.has(k); }
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        closest() { return null; }
        getBoundingClientRect() { return this._rect; }
      }
      globalThis.HTMLElement = FakeEl;
      try {
        const splitWrap = new FakeEl('div', { 'data-testid': 'sidebar-split' }, { left: 0, right: 1400, top: 0, bottom: 828, width: 1400, height: 828 });
        const navSidebar = new FakeEl('div', { role: 'navigation', 'aria-label': 'Sidebar' }, { left: 0, right: 256, top: 0, bottom: 828, width: 256, height: 828 });
        const mainPane = new FakeEl('div', {}, { left: 256, right: 1400, top: 0, bottom: 828, width: 1144, height: 828 });
        splitWrap.appendChild(navSidebar);
        splitWrap.appendChild(mainPane);

        const sash = new FakeEl('div', { 'data-testid': 'side-panel-sash' }, { left: 618, right: 622, top: 0, bottom: 828, width: 4, height: 828 });
        let sashVisible = true;
        const win = {
          innerWidth: 1400,
          innerHeight: 828,
          getComputedStyle: (el) => el._style,
        };
        const doc = {
          querySelectorAll(sel) {
            if (sel.includes('[role="navigation"]')) return [navSidebar];
            return [];
          },
          querySelector(sel) {
            if (sel === '[data-testid="sidebar-split"]') return splitWrap;
            if (sel === '[data-testid="side-panel-sash"]') return sashVisible ? sash : null;
            return null;
          },
        };

        const anchors = new stageUi.AnchorRegistry({ doc, win });
        const sb = anchors.findSidebar();
        assert.equal(sb, navSidebar, 'findSidebar must pick 256px [role="navigation"] pane, NOT 1400px sidebar-split wrapper');

        // With Aux Pane open (sash at x=618): left=256, right=1400-618=782
        const withAux = stageUi.computeNativePageInsets(doc, win, sb);
        assert.deepEqual(withAux, { left: 256, right: 782 });

        // With Aux Pane closed: left=256, right=0
        sashVisible = false;
        const withoutAux = stageUi.computeNativePageInsets(doc, win, sb);
        assert.deepEqual(withoutAux, { left: 256, right: 0 });

        // Fallback when [role="navigation"] is absent: picks narrow 256px child of [data-testid="sidebar-split"], never full-width splitWrap
        const docFallback = {
          querySelectorAll: () => [],
          querySelector: (sel) => (sel === '[data-testid="sidebar-split"]' ? splitWrap : null),
        };
        const fallbackAnchors = new stageUi.AnchorRegistry({ doc: docFallback, win });
        assert.equal(fallbackAnchors.findSidebar(), navSidebar);
        const right = new FakeEl('aside', {}, { left: 980, right: 1400, width: 420, height: 828 });
        const collapsed = new stageUi.AnchorRegistry({ doc: { querySelectorAll: () => [right], querySelector: () => null }, win });
        assert.equal(collapsed.findSidebar(), null, 'a visible right pane cannot replace the collapsed left navigation');

        // A large right panel can leave the main pane narrower than half the window.
        // The collapsed navigation stays mounted at x=-256 until the animation ends.
        Object.assign(mainPane._rect, { left: 0, right: 430, width: 430 });
        Object.assign(navSidebar._rect, { left: -256, right: 0 });
        assert.equal(anchors.findSidebar(), null, 'an offscreen nav and a squeezed main pane are not left anchors');
        splitWrap.children = [mainPane];
        assert.equal(fallbackAnchors.findSidebar(), null, 'the single surviving main pane is not navigation');
        splitWrap.children = [navSidebar, mainPane];
        Object.assign(navSidebar._rect, { left: 0, right: 256 });
        Object.assign(sash._rect, { left: 430, right: 434 });
        sashVisible = true;
        assert.deepEqual(stageUi.computeNativePageInsets(doc, win, anchors.findSidebar()), { left: 256, right: 970 },
          'a 174px center must not cover the right panel while toggling the left nav');
        const rightPane = new FakeEl('section', { 'data-testid': 'side-panel-body' }, { left: 434, right: 1400, width: 966, height: 828 });
        const paneDoc = { ...doc, querySelectorAll: sel => sel.includes('side-panel-body') ? [rightPane] : doc.querySelectorAll(sel) };
        sash._style.opacity = '0';
        assert.deepEqual(stageUi.computeNativePageInsets(paneDoc, win, navSidebar), { left: 256, right: 970 },
          'an invisible hover handle still reserves its drag target next to an open panel');
        sashVisible = false;
        assert.deepEqual(stageUi.computeNativePageInsets(paneDoc, win, navSidebar), { left: 256, right: 966 },
          'a replaced sash must not expose the panel to the overlay');
        rightPane._style.visibility = 'hidden';
        sashVisible = true;
        sash._style.opacity = '1';
        assert.deepEqual(stageUi.computeNativePageInsets(paneDoc, win, navSidebar), { left: 256, right: 0 });
        win.innerWidth = 510;
        assert.deepEqual(stageUi.computeNativePageInsets(doc, win, anchors.findSidebar()), { left: 256, right: 80 },
          'the left nav must not disappear at 50% of a narrow viewport');
        Object.assign(navSidebar._rect, { right: 28, width: 28 });
        assert.deepEqual(stageUi.computeNativePageInsets(doc, win, anchors.findSidebar()), { left: 28, right: 80 },
          'the final 40 pixels of a left nav collapse must remain continuous');
      } finally {
        if (origHtmlEl === undefined) delete globalThis.HTMLElement;
        else globalThis.HTMLElement = origHtmlEl;
      }
    });

    it('V3.0 non-invasive host polarity: resolveStageIsDark follows native dark host when applyToHost=false and syncHostThemeAndLocale purges orphan style', () => {
      const baseCfg = protocol.createDefaultOasisConfig('zen');
      assert.equal(baseCfg.theme.applyToHost, false);
      assert.equal(baseCfg.theme.enabled, false);

      // Native Tokyo Night dark host document even when compiledTheme has stale light tokens
      const attrs = new Map([['data-oasis-theme', 'mist'], ['data-oasis-scheme', 'light']]);
      let orphanRemoved = false;
      const orphanStyle = {
        parentNode: { removeChild: (el) => { if (el === orphanStyle) orphanRemoved = true; } },
        remove() { orphanRemoved = true; },
      };
      const darkDoc = {
        documentElement: {
          className: 'dark tokyo-night',
          style: { colorScheme: 'dark', backgroundColor: 'rgb(26, 27, 38)', getPropertyValue: () => '' },
          getAttribute: (k) => attrs.get(k) ?? null,
          removeAttribute: (k) => { attrs.delete(k); },
          setAttribute: (k, v) => { attrs.set(k, v); },
        },
        body: { className: '', style: { backgroundColor: '' }, getAttribute: () => null },
        querySelectorAll: (sel) => (sel.includes('data-oasis-theme-style') ? [orphanStyle] : []),
      };
      const darkWin = {
        getComputedStyle: () => ({ colorScheme: 'dark', backgroundColor: 'rgb(26, 27, 38)', getPropertyValue: () => '' }),
        matchMedia: () => ({ matches: true }),
      };
      const state = {
        config: baseCfg,
        compiledTheme: { tokens: { mode: 'light' }, hash: 'stale' },
      };

      assert.equal(stageUi.resolveStageIsDark(state, darkDoc, darkWin), true, 'Must follow native dark host when applyToHost=false');

      const handles = { themeHandle: null, lastThemeHash: 'stale', domTranslator: null };
      stageUi.syncHostThemeAndLocale(darkDoc, state, null, handles, darkWin);
      assert.equal(state.compiledTheme, null);
      assert.equal(handles.themeHandle, null);
      assert.equal(orphanRemoved, true, 'syncHostThemeAndLocale must purge orphan data-oasis-theme-style when applyToHost=false');
      assert.equal(attrs.has('data-oasis-theme'), false);

      // Explicit applyToHost=true with preset seed sync + resetToNative parity
      const presetPatched = stageUi.applyConfigPatch(baseCfg, stageUi.buildPresetThemePatch('obsidian'));
      assert.equal(presetPatched.theme.preset, 'obsidian');
      assert.equal(presetPatched.theme.applyToHost, false, 'Selecting preset must not silently enable applyToHost');
      assert.equal(presetPatched.theme.params.mode, themeEngine.PRESET_SEEDS.obsidian.mode);
      assert.equal(presetPatched.theme.params.baseL, themeEngine.PRESET_SEEDS.obsidian.baseL);
      assert.equal(presetPatched.theme.params.accentHue, themeEngine.PRESET_SEEDS.obsidian.accentHue);

      const optedIn = stageUi.applyConfigPatch(presetPatched, { theme: { applyToHost: true, customCssThemeId: 'custom-1' } });
      assert.equal(optedIn.theme.applyToHost, true);
      assert.equal(optedIn.theme.enabled, true);
      const reset = stageUi.applyConfigPatch(optedIn, { theme: { resetToNative: true } });
      assert.equal(reset.theme.applyToHost, false);
      assert.equal(reset.theme.enabled, false);
      assert.equal(reset.theme.customCssThemeId, null);
      assert.equal(reset.theme.params.mode, 'auto');
      assert.equal(reset.theme.params.customCssThemeId, null);

      // computeNativePageTopPx prefers sidebar-navigation-items top=40 (preventing 6px jog at y=34), falls back to titlebar>=40 & cached fallback
      const tbHeader34 = { getBoundingClientRect: () => ({ top: 0, bottom: 34, height: 34 }) };
      const tbBtn = { closest: () => tbHeader34, parentElement: tbHeader34 };
      const navEl40 = { getBoundingClientRect: () => ({ top: 40, bottom: 320, height: 280 }) };
      const tbWin = { getComputedStyle: () => ({ display: 'flex', visibility: 'visible', opacity: '1' }) };
      const bothDoc = {
        querySelector: (sel) =>
          sel === '[data-testid="sidebar-navigation-items"]' ? navEl40 : sel.includes('toggle-overview-panel') ? tbBtn : null,
      };
      assert.equal(stageUi.computeNativePageTopPx(bothDoc, tbWin), 40, 'Must prefer sidebar-navigation-items y=40 over 34px inner toolbar');
      const tbOnlyDoc = { querySelector: (sel) => (sel.includes('toggle-overview-panel') ? tbBtn : null) };
      assert.equal(stageUi.computeNativePageTopPx(tbOnlyDoc, tbWin), 40, 'Titlebar fallback must clamp >= 40px to prevent 6px jog');
      const navFallbackDoc = {
        querySelector: (sel) => (sel === '[data-testid="sidebar-navigation-items"]' ? navEl40 : null),
      };
      assert.equal(stageUi.computeNativePageTopPx(navFallbackDoc, tbWin), 40, 'Must preserve 40px top inset via sidebar-navigation-items when /oasis unmounts titlebar toggle');
      assert.equal(stageUi.computeNativePageTopPx({ querySelector: () => null }, tbWin, 40), 40, 'Must preserve cached lastKnownTopPx fallback');
      assert.equal(stageUi.computeNativePageTopPx({ querySelector: () => null }, tbWin), 0);

      // V3.1 pure-language: translateHostUi=false keeps DomTranslator unmounted & locale='auto' resolves via doc.documentElement.lang
      const zhAutoCfg = protocol.createDefaultOasisConfig('zen');
      assert.equal(zhAutoCfg.locale.locale, 'auto');
      assert.equal(zhAutoCfg.locale.translateHostUi, false);
      assert.equal(zhAutoCfg.telemetry.hudShowExportMd, false);
      let disposedTranslator = false;
      const localeHandles = {
        themeHandle: null,
        lastThemeHash: '',
        domTranslator: { apply() {}, dispose() { disposedTranslator = true; } },
      };
      let appliedLocale = '';
      const fakeI18n = { setLocale(l) { appliedLocale = l; } };
      const zhDoc = { ...darkDoc, documentElement: { ...darkDoc.documentElement, lang: 'zh-CN' } };
      stageUi.syncHostThemeAndLocale(zhDoc, { config: zhAutoCfg }, null, localeHandles, darkWin, fakeI18n);
      assert.equal(appliedLocale, 'zh-CN', 'locale=auto must resolve via document.documentElement.lang');
      assert.equal(disposedTranslator, true, 'translateHostUi=false must dispose any active DomTranslator immediately');
      assert.equal(localeHandles.domTranslator, null);

      // V3.1 Footer HUD hides Export MD button when hudShowExportMd=false and shows it when true
      const origDoc = globalThis.document;
      class PreactNode {
        constructor(nodeType, tag) {
          this.nodeType = nodeType;
          this.tagName = tag;
          this.localName = tag;
          this.childNodes = [];
          this.parentNode = null;
          this.parentElement = null;
          this.style = {};
          this.attrs = new Map();
          this.data = '';
        }
        get firstChild() { return this.childNodes[0] ?? null; }
        get nextSibling() {
          const siblings = this.parentNode?.childNodes;
          if (!siblings) return null;
          const idx = siblings.indexOf(this);
          return idx >= 0 ? (siblings[idx + 1] ?? null) : null;
        }
        appendChild(ch) { return this.insertBefore(ch, null); }
        insertBefore(ch, ref) {
          if (ch.parentNode) ch.parentNode.removeChild(ch);
          ch.parentNode = this;
          ch.parentElement = this;
          const idx = ref ? this.childNodes.indexOf(ref) : -1;
          if (idx >= 0) this.childNodes.splice(idx, 0, ch);
          else this.childNodes.push(ch);
          return ch;
        }
        removeChild(ch) {
          const idx = this.childNodes.indexOf(ch);
          if (idx >= 0) this.childNodes.splice(idx, 1);
          ch.parentNode = null;
          ch.parentElement = null;
          return ch;
        }
        setAttribute(k, v) { this.attrs.set(k, String(v)); }
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        removeAttribute(k) { this.attrs.delete(k); }
        addEventListener() {}
        removeEventListener() {}
        querySelector() { return null; }
        getBoundingClientRect() { return { width: 800, height: 32, left: 0, top: 0, right: 800, bottom: 32 }; }
      }
      const hudDoc = {
        hidden: false,
        createElement: (tag) => new PreactNode(1, tag),
        createElementNS: (_ns, tag) => new PreactNode(1, tag),
        createTextNode: (txt) => { const n = new PreactNode(3, '#text'); n.data = String(txt); return n; },
        addEventListener() {},
        removeEventListener() {},
      };
      globalThis.document = hudDoc;
      try {
        const hudToolbar = hudDoc.createElement('div');
        const hudContainer = hudDoc.createElement('div');
        const hudHost = hudDoc.createElement('div');
        hudHost.isConnected = true;
        hudHost.parentElement = hudToolbar;
        const hudState = {
          config: protocol.createDefaultOasisConfig('zen'),
          activeConversation: {
            conversationId: 'c1', title: 'Test', isActive: false, isWaitingUser: false, orbMode: 'idle',
            avgDecodeTps: 42, cacheHitRate: 0.8, unreadCount: 0,
            context: { usagePct: 24, totalTokens: 12000, maxTokens: 512000, systemTokens: 0, rulesTokens: 0, skillsTokens: 0, historyTokens: 12000, toolsTokens: 0, attachmentsTokens: 0, compactionCount: 0, reconciled: true },
          },
        };
        const hudMod = stageUi.createFooterHudModule();
        const hudCtx = {
          doc: hudDoc,
          win: { addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 800 },
          anchors: {
            findComposerBottomToolbar: () => hudToolbar,
            mountShadowHost: () => ({ id: 'footer-hud', host: hudHost, shadow: hudHost, container: hudContainer, styleEl: hudDoc.createElement('style'), setCss() {}, dispose() {} }),
          },
          floating: { register: () => () => {}, open() {}, close() {} },
          getState: () => hudState,
          t: (k) => k,
          isDark: () => true,
          isPopoverOpen: () => false,
          setRingSpotlight() {},
          togglePopover() {},
          triggerCompact() {},
          exportActiveMarkdown: async () => {},
        };
        hudMod.mount(hudCtx);
        const countExportBtns = (node) => {
          let n = node.getAttribute?.('data-oasis-export') === '1' ? 1 : 0;
          for (const ch of node.childNodes || []) n += countExportBtns(ch);
          return n;
        };
        assert.equal(countExportBtns(hudContainer), 0, 'Footer Export MD button must be hidden by default (hudShowExportMd=false)');
        hudState.config = stageUi.applyConfigPatch(hudState.config, { telemetry: { hudShowExportMd: true } });
        hudMod.update(hudCtx);
        assert.equal(countExportBtns(hudContainer), 1, 'Footer Export MD button must appear when hudShowExportMd=true');
        hudMod.dispose();

        // Localized quota countdown formatting preserves default English and supports pure zh-CN units
        const in2h6m = new Date(Date.now() + (2 * 3600 + 6 * 60 + 30) * 1000).toISOString();
        assert.equal(stageUi.formatQuotaCountdown(in2h6m), '2h6m');
        assert.equal(stageUi.formatQuotaCountdown(in2h6m, { d: '天', h: '时', m: '分', resetting: '重置中' }), '2时6分');
      } finally {
        if (origDoc === undefined) delete globalThis.document;
        else globalThis.document = origDoc;
      }

      // readNativeHostAppearance captures live Tokyo Night inline CSS vars and sanitizes unsafe strings
      const tnVars = new Map([['--background', '#1A1B26'], ['--foreground', '#A9B1D6'], ['--primary', '#7AA2F7'], ['--border', 'bad;color:red']]);
      const tnDoc = {
        documentElement: {
          className: 'dark',
          style: { colorScheme: 'dark', backgroundColor: '#1A1B26', getPropertyValue: (k) => tnVars.get(k) ?? '' },
          getAttribute: () => null,
        },
        body: { className: '', style: { backgroundColor: '' }, getAttribute: () => null },
      };
      const ap = stageUi.readNativeHostAppearance(tnDoc, darkWin, false);
      assert.equal(ap.isDark, true);
      assert.equal(ap.vars['--background'], '#1A1B26');
      assert.equal(ap.vars['--foreground'], '#A9B1D6');
      assert.equal(ap.vars['--primary'], '#7AA2F7');
      assert.equal(ap.vars['--border'], undefined, 'Unsafe CSS token values containing semicolons must be rejected');
    });

    it('V3.0 detectComposerTopObstruction detects semantic menus & geometric bars while ignoring Oasis internal nodes and ancestors', () => {
      const origHtmlEl = globalThis.HTMLElement;
      class FakeEl {
        constructor(tag, attrs, rect, style = {}) {
          this.tagName = tag;
          this.nodeType = 1;
          this.attrs = new Map(Object.entries(attrs));
          this._rect = rect;
          this._style = { display: 'block', visibility: 'visible', opacity: '1', backgroundColor: 'rgb(30, 31, 38)', borderTopWidth: '1px', borderBottomWidth: '1px', boxShadow: 'none', ...style };
          this.parentElement = null;
          this.previousElementSibling = null;
          this._children = [];
        }
        appendChild(c) {
          c.parentElement = this;
          c.previousElementSibling = this._children[this._children.length - 1] ?? null;
          this._children.push(c);
          return c;
        }
        contains(other) {
          let cur = other;
          while (cur) { if (cur === this) return true; cur = cur.parentElement; }
          return false;
        }
        hasAttribute(k) { return this.attrs.has(k); }
        getAttribute(k) { return this.attrs.get(k) ?? null; }
        closest() { return null; }
        getBoundingClientRect() { return this._rect; }
      }
      globalThis.HTMLElement = FakeEl;
      try {
        const col = new FakeEl('div', {}, { left: 260, right: 980, top: 0, bottom: 800, width: 720, height: 800 });
        const card = new FakeEl('div', { 'data-testid': 'agent-input-box' }, { left: 300, right: 940, top: 640, bottom: 750, width: 640, height: 110 });
        col.appendChild(card);

        const win = { innerWidth: 1400, innerHeight: 800, getComputedStyle: (el) => el._style };
        let menus = [];
        let pointHits = [col];
        const doc = {
          body: col,
          documentElement: col,
          querySelectorAll: () => menus,
          elementsFromPoint: () => pointHits,
        };

        // 1. Unobstructed (ancestor column at probe point is ignored)
        assert.equal(stageUi.detectComposerTopObstruction(card, doc, win), false);

        // 2. Semantic listbox floating directly above composer -> yields
        const slashMenu = new FakeEl('div', { role: 'listbox' }, { left: 310, right: 560, top: 440, bottom: 636, width: 250, height: 196 });
        menus = [slashMenu];
        assert.equal(stageUi.detectComposerTopObstruction(card, doc, win), true);

        // 3. Oasis internal node is ignored
        const oasisNode = new FakeEl('div', { role: 'listbox', 'data-oasis-root': 'composer-stage' }, { left: 310, right: 560, top: 440, bottom: 636, width: 250, height: 196 });
        menus = [oasisNode];
        assert.equal(stageUi.detectComposerTopObstruction(card, doc, win), false);

        // 4. Geometric preceding sibling surface bar directly above composer -> yields
        menus = [];
        const floatingBar = new FakeEl('div', {}, { left: 304, right: 936, top: 598, bottom: 634, width: 632, height: 36 });
        card.previousElementSibling = floatingBar;
        assert.equal(stageUi.detectComposerTopObstruction(card, doc, win), true);

        // 5. Geometric hit-test via elementsFromPoint ignores normal flow blocks, yields only to floating overlays
        card.previousElementSibling = null;
        const flowMessage = new FakeEl('div', {}, { left: 340, right: 900, top: 602, bottom: 634, width: 560, height: 32 }, { position: 'static' });
        pointHits = [flowMessage, col];
        assert.equal(stageUi.detectComposerTopObstruction(card, doc, win), false);
        const pointBanner = new FakeEl('div', {}, { left: 340, right: 900, top: 602, bottom: 634, width: 560, height: 32 }, { position: 'fixed' });
        pointHits = [pointBanner, col];
        assert.equal(stageUi.detectComposerTopObstruction(card, doc, win), true);
      } finally {
        if (origHtmlEl === undefined) delete globalThis.HTMLElement;
        else globalThis.HTMLElement = origHtmlEl;
      }
    });

    it('V3.0 FloatingLayerManager respects canClose guard and clampPopoverPosition anchors above-placement via snug bottom', () => {
      const win = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} };
      const above = stageUi.clampPopoverPosition({
        anchorRect: { left: 900, right: 1100, top: 730, bottom: 756 },
        width: 316,
        estimatedHeight: 410,
        preferAbove: true,
        win,
      });
      assert.equal(above.placement, 'above');
      assert.equal(above.top, undefined, 'Above-placement popovers must anchor via bottom, not fixed estimated top');
      assert.equal(above.bottom, 800 - 730 + 8);

      const below = stageUi.clampPopoverPosition({
        anchorRect: { left: 900, right: 1100, top: 40, bottom: 64 },
        width: 316,
        estimatedHeight: 320,
        preferAbove: true,
        win,
      });
      assert.equal(below.placement, 'below');
      assert.equal(below.bottom, undefined);
      assert.equal(below.top, 72);

      // canClose guard blocks Escape/close while busy, then allows close once unlocked
      const docListeners = new Map();
      const doc = {
        addEventListener: (ev, fn) => docListeners.set(ev, fn),
        removeEventListener: (ev) => docListeners.delete(ev),
      };
      const fm = new stageUi.FloatingLayerManager(doc, win);
      let busy = true;
      let closed = 0;
      fm.register({
        id: 'editResendModal',
        isModal: true,
        getHost: () => null,
        canClose: () => !busy,
        onClose: () => { closed += 1; },
      });
      fm.open('editResendModal');
      const onKey = docListeners.get('keydown');
      onKey({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
      assert.equal(closed, 0, 'Escape must NOT close modal while canClose() returns false');
      assert.equal(fm.isOpen('editResendModal'), true);

      busy = false;
      onKey({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
      assert.equal(closed, 1, 'Escape must close modal once canClose() returns true');
      assert.equal(fm.isOpen('editResendModal'), false);
      fm.dispose();
    });

    it('V4.0/V5.0 Masterpiece Melody Repertoire (10 tracks in MIDI 36..95, ascending notes), MelodySequencer cursor/Backspace/8s-reset/preview & rolled chord physics', async () => {
      assert.deepEqual(
        [...sensory.MELODY_TRACK_IDS],
        ['nocturne', 'antigravity', 'clair-de-lune', 'gymnopedie', 'canon', 'fur-elise', 'moonlight', 'minuet', 'prelude-c', 'gnossienne'],
      );
      for (const id of sensory.MELODY_TRACK_IDS) {
        const track = sensory.MELODY_TRACKS[id];
        assert.ok(track && track.steps.length >= 48, `${id} must have >= 48 expressive steps`);
        assert.ok(track.tonicBassMidi >= 36 && track.tonicBassMidi <= 95, `${id} tonicBassMidi in 36..95`);
        assert.ok(track.previewStepCount >= 8 && track.previewStepCount <= track.steps.length, `${id} previewStepCount valid`);
        assert.ok(i18n.EN_OASIS_MESSAGES[track.i18nKey], `${id} i18nKey must exist in catalog`);
        for (const st of track.steps) {
          assert.ok(st.n.length >= 1);
          let prev = -1;
          for (const midi of st.n) {
            assert.ok(midi >= 36 && midi <= 95, `${id} MIDI ${midi} out of 36..95`);
            assert.ok(midi > prev, `${id} chord notes must be strictly ascending (${prev} -> ${midi})`);
            prev = midi;
          }
        }
      }

      // MelodySequencer cursor, loop, non-advancing Backspace tonic tap, and >8s idle reset
      const seq = new sensory.MelodySequencer('nocturne');
      const s0 = seq.nextStep(1000);
      assert.equal(s0.kind, 'melodyStep');
      assert.equal(s0.bypassQuantize, true);
      assert.equal(seq.getCursor(), 1);
      const s1 = seq.nextStep(1200);
      assert.equal(seq.getCursor(), 2);
      assert.ok(s1.notes && s1.notes.length >= 3, 'Nocturne step 1 should be a rolled Eb chord');

      // Backspace emits tonic bass without moving cursor
      const bs = seq.backspacePulse();
      assert.equal(bs.special, 'backspace');
      assert.equal(bs.bypassQuantize, true);
      assert.equal(bs.notes?.[0]?.midi, 39);
      assert.equal(bs.notes?.[0]?.vel, 0.24);
      assert.equal(seq.getCursor(), 2, 'Backspace must NOT move melody cursor');

      // Idle > 8000ms resets cleanly back to step 0
      const afterIdle = seq.nextStep(10_500);
      assert.equal(afterIdle.midi, s0.midi);
      assert.equal(seq.getCursor(), 1);

      // Preview emits kind='melodyPreview' and stopPreview cancels cleanly
      const previewEvents = [];
      seq.previewTrack('fur-elise', (ev) => previewEvents.push(ev));
      assert.equal(seq.isPreviewing(), true);
      assert.equal(previewEvents.length, 1);
      assert.equal(previewEvents[0].kind, 'melodyPreview');
      seq.stopPreview();
      assert.equal(seq.isPreviewing(), false);

      // PianoPhysicsEngine: authoritative pos.isBlack (Shift white key stays white) + rolled chord pendingRolls + <=620ms settle
      const phys = new sensory.PianoPhysicsEngine();
      phys.strikePianoAtRatio(0.5, true, 0.9, 60); // C4 is a white key (whiteIdx 14)
      assert.ok(phys.whitePress[14] > 0.8, 'midiOpt=60 must strike white key even if isBlack=true');
      assert.equal(Math.max(...phys.blackPress), 0, 'midiOpt=60 must NOT strike any black key');

      phys.reset();
      phys.applyPulse(s1, 'piano', 1000, 0.5);
      // After 28ms, rolled notes with delayMs>4 flush progressively; settled stays false while rolls pending
      const midStep = phys.step(28, 'piano', 1028);
      assert.equal(midStep.settled, false);
      let settledAt = -1;
      for (let t = 1056; t <= 1900; t += 28) {
        const res = phys.step(28, 'piano', t);
        if (res.settled) { settledAt = t; break; }
      }
      assert.ok(settledAt > 1056 && settledAt - 1060 <= 660, `Rolled chord must settle cleanly to 0 fps (settledAt=${settledAt})`);

      // AudioEngine: bypassQuantize preserves exact chromatic MIDI + forwards volume to nativeAudioRelay
      const relayed = [];
      const ae = new sensory.OasisAudioEngine({
        timbre: 'native-grand',
        scale: 'Dmaj9',
        volume: 0.62,
        muted: false,
        nativeRelay: (payload) => relayed.push(payload),
      });
      ae.triggerPulse(
        { kind: 'melodyStep', notes: [{ midi: 63, vel: 0.8, delayMs: 0, durationMs: 700 }, { midi: 75, vel: 0.9, delayMs: 18, durationMs: 700 }], bypassQuantize: true },
        'piano',
        0.5,
        2000,
      );
      assert.equal(relayed.length, 1);
      assert.equal(relayed[0].volume, 0.62);
      assert.equal(relayed[0].notes[0][0], 63, 'bypassQuantize must preserve Eb4=63 without quantizing into Dmaj9');
      assert.equal(relayed[0].notes[1][0], 75);
      assert.equal(relayed[0].notes[1][2], 18);
      ae.dispose();
    });

    it('V4.0 Chinese IME keydown/compositionend 45ms dedupe, 50ms send suppression & detectNativeHostLang chrome-first detection', async () => {
      // 1. mapKeyToSpatialPulse allows IME composing keys via physical e.code while matchesHostSendShortcut stays false
      const imeKeyEvt = { code: 'KeyN', key: 'Process', keyCode: 229, isComposing: true };
      const keymapPulse = sensory.mapKeyToSpatialPulse(imeKeyEvt);
      assert.ok(keymapPulse && keymapPulse.kind === 'key');
      assert.equal(sensory.matchesHostSendShortcut({ code: 'Enter', isComposing: true, keyCode: 229 }, 'enter'), false);

      // 2. createComposerStageInputController: IME keydown -> melodyStep, compositionend within 45ms deduped,
      //    mouse-clicked candidate (>45ms) fires 1 step, and Enter within 50ms of compositionend does NOT fire send!
      const docListeners = new Map();
      const composerEl = {
        closest: () => composerEl,
        textContent: '你好',
        querySelector: () => null,
      };
      const fakeDoc = {
        body: null,
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => docListeners.set(ev, fn),
        removeEventListener: (ev) => docListeners.delete(ev),
      };
      const pulses = [];
      let unlocks = 0;
      const cfg = protocol.createDefaultOasisConfig('stage');
      const ctrl = stageUi.createComposerStageInputController({
        onUnlockAudio: () => { unlocks += 1; },
        onYieldCheck: () => {},
      });
      const fakeCtx = {
        doc: fakeDoc,
        anchors: { findComposerEditor: () => composerEl },
        getState: () => ({ config: cfg, sendShortcut: 'enter' }),
        dispatchPulse: (ev) => pulses.push(ev),
        dispatchTypingColumn: () => {},
      };
      ctrl.sync(fakeCtx, { config: cfg }, false, false);

      const onKeydown = docListeners.get('keydown');
      const onCompEnd = docListeners.get('compositionend');
      const onPointerDown = docListeners.get('pointerdown');
      assert.ok(onKeydown && onCompEnd && onPointerDown);

      // Passive pointerdown unlocks AudioContext
      onPointerDown({ target: composerEl });
      assert.equal(unlocks, 1);

      // IME composing keydown triggers melodyStep immediately
      onKeydown({ target: composerEl, code: 'KeyN', key: 'Process', keyCode: 229, isComposing: true });
      assert.equal(pulses.length, 1);
      assert.equal(pulses[0].kind, 'melodyStep');

      // Immediate compositionend (<45ms after keydown) is deduped -> still 1 pulse!
      onCompEnd({ target: composerEl, data: '你' });
      assert.equal(pulses.length, 1, 'compositionend within 45ms of keydown must NOT double-trigger');

      // Enter immediately (<50ms) after compositionend must NOT fire VerifiedSendDetector even if draft clears!
      composerEl.textContent = '';
      onKeydown({ target: composerEl, code: 'Enter', key: 'Enter', isComposing: false, keyCode: 13 });
      await new Promise((r) => setTimeout(r, 60));
      assert.equal(pulses.filter((p) => p.kind === 'send').length, 0, 'Enter within 50ms of compositionend must NOT trigger send');

      // Mouse-clicked IME candidate (>45ms after last keydown) fires 1 melodyStep!
      onCompEnd({ target: composerEl, data: '世界' });
      assert.equal(pulses.length, 2, 'Mouse-clicked IME compositionend (>45ms) must trigger 1 melodyStep');
      assert.equal(pulses[1].kind, 'melodyStep');
      ctrl.dispose();

      // 3. detectNativeHostLang prefers real Antigravity sidebar chrome over <html lang> / navigator.language
      const mkNavEl = (text, oasis = false) => ({ textContent: text, closest: () => (oasis ? {} : null) });
      const enSidebarDoc = {
        documentElement: { lang: 'zh-CN' },
        querySelectorAll: () => [mkNavEl('New Conversation'), mkNavEl('Automations'), mkNavEl('Plugins')],
      };
      assert.equal(stageUi.detectNativeHostLang(enSidebarDoc), 'en', 'English sidebar chrome must win over html lang');
      assert.equal(stageUi.detectNativeHostLang(enSidebarDoc, { ignoreDomText: true }), 'zh-CN', 'ignoreDomText must fall back to html lang');

      const zhSidebarDoc = {
        documentElement: { lang: '' },
        querySelectorAll: () => [mkNavEl('新建会话'), mkNavEl('自动化'), mkNavEl('插件')],
      };
      assert.equal(stageUi.detectNativeHostLang(zhSidebarDoc), 'zh-CN');

      const emptyDoc = { documentElement: { lang: '' }, querySelectorAll: () => [] };
      assert.equal(stageUi.detectNativeHostLang(emptyDoc), 'en', 'Empty doc must default cleanly to en, never OS navigator.language');
    });

    it('V5.0 Prelude C (64) & Gnossienne (52), Concert Queue wrap-around + getProgress(), Spacewalk & Cyberpunk visualizers <=700ms settle-to-0-fps', () => {
      assert.equal(sensory.MELODY_TRACKS['prelude-c'].steps.length, 64);
      assert.equal(sensory.MELODY_TRACKS['prelude-c'].tonicBassMidi, 48);
      assert.equal(sensory.MELODY_TRACKS['prelude-c'].previewStepCount, 32);
      assert.equal(sensory.MELODY_TRACKS.gnossienne.steps.length, 52);
      assert.equal(sensory.MELODY_TRACKS.gnossienne.tonicBassMidi, 41);
      assert.equal(sensory.MELODY_TRACKS.gnossienne.previewStepCount, 28);

      // Concert Queue advances from last piece ('gnossienne') seamlessly back to 'nocturne'
      const seq = new sensory.MelodySequencer('gnossienne', 'queue');
      assert.equal(seq.getLoopMode(), 'queue');
      const advanced = [];
      seq.setOnTrackAdvance((next) => advanced.push(next));
      const p0 = seq.getProgress();
      assert.deepEqual(p0, { step: 0, total: 52, trackId: 'gnossienne', trackIndex: 9, trackCount: 10, loopMode: 'queue' });

      let tMs = 1000;
      for (let i = 0; i < 51; i++) { seq.nextStep(tMs); tMs += 150; }
      assert.equal(seq.getProgress().step, 51);
      assert.equal(advanced.length, 0);

      // 8s idle mid-piece resets cursor=0 WITHOUT changing track!
      seq.nextStep(tMs + 9000);
      assert.equal(seq.getTrack(), 'gnossienne');
      assert.equal(seq.getProgress().step, 1);

      // Play through remaining 51 steps to finish gnossienne -> wraps to nocturne!
      tMs += 9150;
      for (let i = 1; i < 52; i++) { seq.nextStep(tMs); tMs += 150; }
      assert.deepEqual(advanced, ['nocturne']);
      assert.equal(seq.getTrack(), 'nocturne');
      assert.equal(seq.getProgress().trackIndex, 0);
      assert.equal(seq.getProgress().step, 0);

      // Spacewalk & Cyberpunk palettes, perimeter stops, and companion top foot Y (-28)
      assert.ok(sensory.PIANO_PALETTES.spacewalk && sensory.PIANO_PALETTES.cyberpunk);
      assert.equal(sensory.resolvePerimeterStops('spacewalk', true, 40).c1, '#00BAC9');
      assert.equal(sensory.resolvePerimeterStops('cyberpunk', true, 40).c1, '#FF2A85');
      assert.equal(sensory.resolveStageTopFootY({ visualizerMode: 'cyberrun', muted: false }), -28);
      assert.equal(sensory.resolveStageTopFootY({ visualizerMode: 'spacewalk', muted: false }), -28);
      assert.equal(sensory.resolveStageTopFootY({ visualizerMode: 'cyberpunk', muted: false }), -28);

      // Spacewalk & Cyberpunk draw + strict <= 700ms settle-to-0-fps
      const mockCtx = {
        setTransform() {}, clearRect() {}, scale() {}, save() {}, restore() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
        roundRect() {}, clip() {}, fill() {}, stroke() {}, fillRect() {},
        createLinearGradient: () => ({ addColorStop() {} }),
      };
      for (const mode of ['spacewalk', 'cyberpunk']) {
        const phys = new sensory.PianoPhysicsEngine();
        phys.applyPulse({ kind: 'key', xRatio: 0.42, intensity: 0.95 }, mode, 1000, 0.42);
        assert.ok(phys.vibes.bursts.length >= 1 && phys.vibes.energy > 0.5);
        assert.doesNotThrow(() =>
          mode === 'spacewalk'
            ? sensory.drawSpacewalkStage(mockCtx, 420, 30, 18, phys.vibes, true)
            : sensory.drawCyberpunkStage(mockCtx, 420, 30, 18, phys.vibes, true),
        );
        let settledAt = -1;
        for (let t = 1028; t <= 1900; t += 28) {
          const res = phys.step(28, mode, t);
          if (res.settled) { settledAt = t; break; }
        }
        assert.ok(settledAt > 1028 && settledAt - 1000 <= 700, `${mode} must settle <=700ms (got ${settledAt - 1000}ms)`);
        assert.equal(phys.vibes.bursts.length, 0);
        assert.equal(phys.vibes.energy, 0);
      }

      // Vector Runner (`cyberrun`): borderless draw (dark & light), click jump/dash, hook relay gates, AI autopilot & <=700ms settle-to-0-fps
      let crRoundRects = 0;
      let crClips = 0;
      let crTexts = [];
      const crCtx = {
        setTransform() {}, clearRect() {}, scale() {}, save() {}, restore() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
        roundRect() { crRoundRects += 1; }, clip() { crClips += 1; },
        fill() {}, stroke() {}, fillRect() {},
        fillText(txt) { crTexts.push(String(txt)); },
        createLinearGradient: () => ({
          addColorStop(_o, col) {
            if (/rgba\(\s*rgba?\(/i.test(String(col))) throw new SyntaxError(`Nested rgba: ${col}`);
          },
        }),
      };
      const crListeners = new Map();
      const crCanvas = {
        width: 420, height: 30, style: {}, parentElement: null,
        getContext: () => crCtx,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 420, height: 30 }),
        addEventListener: (ev, fn) => crListeners.set(ev, fn),
        removeEventListener: (ev) => crListeners.delete(ev),
      };
      const crClock = new sensory.OasisMotionClock({ fpsCap: 30 });
      const crEngine = new sensory.PianoVisualizerEngine(crClock, 'test-cyberrun');
      const runnerActions = [];
      crEngine.attach(crCanvas, null, {
        onRunnerAction: (action, xRatio) => runnerActions.push({ action, xRatio }),
      });
      crEngine.updateConfig({ mode: 'cyberrun', isDark: true, accentHex: '#38f2e6', muted: false });
      assert.equal(crClock.isRunning(), false, 'Idle cyberrun must stay at 0 fps before interaction');

      // Direct pointer click: left/mid triggers jump, right triggers dash
      const onDown = crListeners.get('pointerdown');
      assert.ok(onDown, 'bindInteractivePointer must register pointerdown');
      onDown({ button: 0, clientX: 140, clientY: 16, preventDefault() {}, stopPropagation() {} });
      assert.equal(runnerActions[0]?.action, 'jump');
      assert.ok(crEngine.physics.cyberrun.jumpVy > 0);
      crEngine.physics.step(28, 'cyberrun', crEngine.physics.lastPulseAt + 28);
      assert.ok(crEngine.physics.cyberrun.jumpY > 0, 'Click jump must lift runner into parabolic arc');

      onDown({ button: 0, clientX: 360, clientY: 16, preventDefault() {}, stopPropagation() {} });
      assert.equal(runnerActions[1]?.action, 'dash');
      assert.ok(crEngine.physics.cyberrun.dash > 0.8);

      // AI hook relay gate & error hazard spike
      crEngine.triggerHookEvent('reading', 'read_file', 2000);
      assert.ok(crEngine.physics.cyberrun.obstacles.some((o) => o.kind === 'gate' && o.tag === 'READ'));
      crEngine.triggerHookEvent('error', 'cmd failed', 2020);
      assert.ok(crEngine.physics.cyberrun.obstacles.some((o) => o.kind === 'hazard' && o.tag === 'ERR'));

      // Pure Canvas 2D draw in both dark & light polarities (zero roundRect/clip, renders micro-HUD)
      sensory.drawCyberRunStage(crCtx, 420, 30, 18, crEngine.physics.cyberrun, true, '#38f2e6');
      sensory.drawCyberRunStage(crCtx, 420, 30, 18, crEngine.physics.cyberrun, false, '#1d4ed8');
      assert.equal(crRoundRects, 0, 'Borderless cyberrun must NOT call roundRect');
      assert.equal(crClips, 0, 'Borderless cyberrun must NOT call clip');
      assert.ok(crTexts.some((t) => /\d{4}m/.test(t)), 'Expected tabular meters micro-HUD');

      // AI working keeps cruising, then settles strictly <= 700ms once idle
      crEngine.updateConfig({ aiWorking: true, orbMode: 'working' });
      assert.equal(crEngine.physics.cyberrun.aiWorking, true);
      const midAi = crEngine.physics.step(28, 'cyberrun', crEngine.physics.lastPulseAt + 800);
      assert.equal(midAi.settled, false, 'Active AI auto-pilot must stay smoothly running');
      crEngine.updateConfig({ aiWorking: false, orbMode: 'idle' });
      const tIdle0 = crEngine.physics.lastPulseAt;
      let crSettledAt = -1;
      for (let t = tIdle0 + 28; t <= tIdle0 + 900; t += 28) {
        const res = crEngine.physics.step(28, 'cyberrun', t);
        if (res.settled) { crSettledAt = t; break; }
      }
      assert.ok(crSettledAt > tIdle0 && crSettledAt - tIdle0 <= 700, `cyberrun must settle <=700ms (got ${crSettledAt - tIdle0}ms)`);
      assert.equal(crEngine.physics.cyberrun.speed, 0);
      assert.equal(crEngine.physics.cyberrun.sparks.length, 0);
      assert.equal(crEngine.physics.cyberrun.jumpY, 0);
      assert.ok(crEngine.physics.cyberrun.meters > 0, 'Distance meters should persist across idle rests');
      crEngine.detach();
      crClock.dispose();
    });

    it('V5.0 FloatingLayerManager commandPalette zero-idle-listener lifecycle, fuzzy scoring, Global /oasis keyword search & Daily Focus Recap', () => {
      // 1. FloatingLayerManager commandPalette: 0 listeners before open and 0 listeners after close
      const docAdds = new Map();
      const winAdds = new Map();
      const fakeDoc = {
        addEventListener(ev, fn) { docAdds.set(ev, (docAdds.get(ev) || 0) + 1); this[`_${ev}`] = fn; },
        removeEventListener(ev) { docAdds.set(ev, Math.max(0, (docAdds.get(ev) || 0) - 1)); },
      };
      const fakeWin = {
        innerWidth: 1280, innerHeight: 800,
        addEventListener(ev) { winAdds.set(ev, (winAdds.get(ev) || 0) + 1); },
        removeEventListener(ev) { winAdds.set(ev, Math.max(0, (winAdds.get(ev) || 0) - 1)); },
      };
      const fm = new stageUi.FloatingLayerManager(fakeDoc, fakeWin);
      assert.equal(stageUi.FLOATING_Z_INDEX.commandPalette, 2147483175);
      let closed = 0;
      fm.register({ id: 'commandPalette', isModal: true, getHost: () => null, onClose: () => { closed += 1; } });
      assert.equal([...docAdds.values()].reduce((a, b) => a + b, 0), 0, '0 idle doc listeners before open');
      fm.open('commandPalette');
      assert.equal(fm.isOpen('commandPalette'), true);
      assert.equal(fm.hasOpenModal(), true);
      fakeDoc._keydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
      assert.equal(closed, 1);
      assert.equal(fm.isOpen('commandPalette'), false);
      assert.equal([...docAdds.values()].reduce((a, b) => a + b, 0), 0, '0 idle doc listeners after close');
      assert.equal([...winAdds.values()].reduce((a, b) => a + b, 0), 0, '0 idle win listeners after close');
      fm.dispose();

      // 2. Command Palette actions + fuzzy scoring
      const cfg = protocol.createDefaultOasisConfig('stage');
      const fakeCtx = {
        doc: fakeDoc, win: fakeWin,
        getState: () => ({
          config: cfg,
          telemetry: {
            conversations: [
              { conversationId: 'bc5f6fba-1111-2222-3333-444455556666', title: 'bc5f6fba-1111-2222-3333-444455556666', source: 'app', model: 'gemini', context: { usagePct: 0 } },
              { conversationId: 'conv-real-1', title: 'Build V5.0 Spacewalk Stage', source: 'app', model: 'gemini-3-pro', context: { usagePct: 42 } },
            ],
          },
        }),
        t: (k) => i18n.EN_OASIS_MESSAGES[k] || k,
        patchConfig() {}, setScene() {}, toggleMute() {}, stopMelodyPreview() {}, previewMelodyTrack() {},
        openNativePage() {}, closeNativePage() {}, triggerCompact() {}, exportActiveMarkdown: async () => {}, toast() {},
      };
      const items = stageUi.buildCommandPaletteItems(fakeCtx);
      assert.ok(items.some((i) => i.id === 'track:prelude-c'), 'Command palette includes Bach Prelude in C');
      assert.ok(items.some((i) => i.id === 'track:gnossienne'), 'Command palette includes Satie Gnossienne');
      assert.ok(items.some((i) => i.id === 'vis:cyberrun') && items.some((i) => i.id === 'vibe:cyberrun'));
      assert.ok(items.some((i) => i.id === 'theme:spacewalk') && items.some((i) => i.id === 'theme:cyberpunk'));
      assert.ok(items.some((i) => i.id === 'conv:conv-real-1'), 'Command palette includes real conversation title');
      assert.ok(!items.some((i) => i.id.includes('bc5f6fba')), 'Command palette must filter raw UUID-only conversation titles');
      const spaceHits = items.filter((i) => stageUi.scorePaletteQuery('spacewalk', i) > 0);
      assert.ok(spaceHits.length >= 3);

      // 3. Global /oasis keyword search (English & Chinese)
      const enT = (k) => i18n.EN_OASIS_MESSAGES[k] || k;
      assert.ok(stageUi.searchNativePageKeywords('cyberrun', enT).some((h) => h.section === 'stage'));
      assert.ok(stageUi.searchNativePageKeywords('gnossienne', enT).some((h) => h.section === 'stage'));
      assert.ok(stageUi.searchNativePageKeywords('赛博朋克', enT).some((h) => h.section === 'atelier' || h.section === 'stage'));
      assert.ok(stageUi.searchNativePageKeywords('heatmap', enT).some((h) => h.section === 'stats'));
      assert.ok(stageUi.searchNativePageKeywords('代理', enT).some((h) => h.section === 'proxy'));

      // 4. Daily Focus Recap Markdown builder + real-title UUID filter
      assert.equal(stageUi.isRealSessionTitle('bc5f6fba-1111-2222-3333-444455556666'), false);
      assert.equal(stageUi.isRealSessionTitle('Refactor Motion Clock'), true);
      const md = stageUi.buildStageRecapMarkdown({
        config: cfg,
        focus: { date: '2026-12-19', activeMinutes: 85, goalMinutes: 120, streakDays: 5, turnsCompleted: 14, terrariumTier: 'grove' },
        telemetry: {
          usage: { totalRequests: 18, totalInputTokens: 24000, totalOutputTokens: 6000, totalCacheReadTokens: 12000, cacheHitRate: 0.72, totalCostUsd: 0.42, currency: 'USD', byModel: [] },
          conversations: [
            { conversationId: 'c1', title: 'Build V5.0 Spacewalk Stage', source: 'app', model: 'gemini', context: { usagePct: 35 } },
          ],
        },
      });
      assert.ok(md.includes('# Oasis Daily Focus Recap — 2026-12-19'));
      assert.ok(md.includes('1h 25m / 2h goal'));
      assert.ok(md.includes('Build V5.0 Spacewalk Stage'));
    });

    it('V6.0 NATIVE_PAGE_CSS full-bleed .oasis-shadow-root, SHADOW_POLARITY_CSS native chaining & :host{all:initial} order, FooterHud zero mute icon / hudShowCompactButton:false, zero-width sash guard & cached StageRuntime context', async () => {
      const studioUi = await loadWorkspaceModule('studio-ui');
      const fullNativeCss = stageUi.buildNativePageCss(studioUi.STUDIO_CSS);
      // 1. NATIVE_PAGE_CSS full-bleed flex root + responsive rail + compact navigation (shared 1:1 with lazy STUDIO_CSS)
      assert.ok(
        fullNativeCss.includes('.oasis-shadow-root{flex:1 1 auto;width:100%;height:100%;min-width:0;display:flex}'),
        'NATIVE_PAGE_CSS must size .oasis-shadow-root to fill :host flex box (no right-side empty void)',
      );
      assert.match(fullNativeCss, /container:\s*studio\s*\/\s*inline-size/);
      assert.match(fullNativeCss, /@container studio \(max-width:\s*749px\)/);
      assert.match(fullNativeCss, /@container studio \(max-width:\s*749px\)[\s\S]*?\.oasis-settings-tab\s*\{\s*display:\s*flex/);
      assert.match(fullNativeCss, /\.oasis-nav\s*\{[^}]*grid-template-columns:\s*repeat\(5,/);
      assert.ok(fullNativeCss.includes('.oasis-shell[data-layout="full"]'), 'NATIVE_PAGE_CSS shares STUDIO_CSS full layout');
      assert.ok(fullNativeCss.includes('.oasis-rail'), 'NATIVE_PAGE_CSS shares STUDIO_CSS left rail');

      // 2. SHADOW_POLARITY_CSS chains Antigravity native --popover / --card / --secondary / --foreground vars
      assert.ok(stageUi.SHADOW_POLARITY_CSS.includes('var(--oasis-s4,var(--popover,var(--card,#ffffff)))'));
      assert.ok(stageUi.SHADOW_POLARITY_CSS.includes('var(--oasis-s4,var(--popover,color-mix(in srgb,var(--foreground,#e5e8f0) 8%,var(--background,#14161b))))'));
      assert.ok(stageUi.SHADOW_POLARITY_CSS.includes('var(--oasis-s2,var(--card,var(--background,'));
      assert.ok(stageUi.SHADOW_POLARITY_CSS.includes('var(--secondary,color-mix(in srgb,var(--foreground,#111827) 6%,transparent))'));

      // 3. :host{all:initial} MUST precede SHADOW_POLARITY_CSS (color-scheme:light) in every overlay stylesheet
      for (const [name, css] of [
        ['POPOVER_CSS', stageUi.POPOVER_CSS],
        ['CTX_POP_CSS', stageUi.CTX_POP_CSS],
        ['NATIVE_PAGE_CSS', stageUi.NATIVE_PAGE_CSS],
        ['COMMAND_PALETTE_CSS', stageUi.COMMAND_PALETTE_CSS],
      ]) {
        const idxInit = css.indexOf('all:initial');
        const idxScheme = css.indexOf('color-scheme:light');
        assert.ok(idxInit >= 0 && idxScheme > idxInit, `${name}: all:initial (${idxInit}) must appear BEFORE color-scheme:light (${idxScheme})`);
      }

      // 4. createMinimalDefaultConfig() defaults hudShowCompactButton to false
      const entryMod = await loadWorkspaceModule('stage-ui', 'entry');
      const minCfg = entryMod.createMinimalDefaultConfig();
      assert.equal(minCfg.telemetry.hudShowCompactButton, false, 'hudShowCompactButton must default to false');

      // 5. FooterHud renders ZERO mute SVG icon inside quota pill and ZERO /compact chip when hudShowCompactButton=false
      const origDoc = globalThis.document;
      class PreactEl {
        constructor(tag, isText = false, txt = '') {
          this.nodeType = isText ? 3 : 1;
          this.tagName = isText ? '#text' : tag.toLowerCase();
          this.childNodes = [];
          this.parentNode = null;
          this.parentElement = null;
          this.attributes = new Map();
          this.style = { setProperty() {} };
          this.className = '';
          this.data = txt;
          this.nodeValue = txt;
        }
        get firstChild() { return this.childNodes[0] ?? null; }
        get nextSibling() {
          const sibs = this.parentNode?.childNodes;
          if (!sibs) return null;
          const idx = sibs.indexOf(this);
          return idx >= 0 ? (sibs[idx + 1] ?? null) : null;
        }
        insertBefore(node, ref) {
          if (node.parentNode) node.parentNode.removeChild(node);
          node.parentNode = this;
          node.parentElement = this;
          const idx = ref ? this.childNodes.indexOf(ref) : -1;
          if (idx >= 0) this.childNodes.splice(idx, 0, node);
          else this.childNodes.push(node);
          return node;
        }
        appendChild(node) { return this.insertBefore(node, null); }
        removeChild(node) {
          const idx = this.childNodes.indexOf(node);
          if (idx >= 0) this.childNodes.splice(idx, 1);
          node.parentNode = null;
          node.parentElement = null;
          return node;
        }
        setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'class') this.className = String(v); }
        getAttribute(k) { return this.attributes.get(k) ?? null; }
        removeAttribute(k) { this.attributes.delete(k); }
        addEventListener() {}
        removeEventListener() {}
        querySelector() { return null; }
      }
      const domDoc = {
        hidden: false,
        hasFocus: () => true,
        createElement: (tag) => new PreactEl(tag),
        createElementNS: (_ns, tag) => new PreactEl(tag),
        createTextNode: (txt) => new PreactEl('#text', true, String(txt ?? '')),
        addEventListener() {},
        removeEventListener() {},
      };
      const toolbar = new PreactEl('div');
      toolbar.getBoundingClientRect = () => ({ left: 0, top: 0, width: 780, height: 32, right: 780, bottom: 32 });
      const footerShadowContainer = new PreactEl('div');
      const footerHost = new PreactEl('div');
      footerHost.isConnected = true;
      toolbar.appendChild(footerHost);
      globalThis.document = domDoc;
      try {
        const hudMod = stageUi.createFooterHudModule();
        const hudCfg = protocol.createDefaultOasisConfig('stage');
        hudCfg.sensory.muted = true;
        assert.equal(hudCfg.telemetry.hudShowCompactButton, false);
        const hudState = {
          config: hudCfg,
          activeConversation: { conversationId: 'c1', context: { usagePct: 92, totalTokens: 460_000, maxTokens: 500_000 }, avgDecodeTps: 65, cacheHitRate: 0.8 },
          quota: { primary5h: { remainingFraction: 0.72, resetTime: null }, primary7d: { remainingFraction: 0.84, resetTime: null, paceExpectedFraction: 0.5 } },
        };
        const fakeHudCtx = {
          doc: domDoc,
          win: { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} },
          anchors: {
            findComposerBottomToolbar: () => toolbar,
            mountShadowHost: () => ({ id: 'footer-hud', host: footerHost, container: footerShadowContainer, dispose() {} }),
          },
          floating: { register: () => () => {}, open() {}, close() {} },
          getState: () => hudState,
          t: (k) => i18n.EN_OASIS_MESSAGES[k] || k,
          isDark: () => true,
          setRingSpotlight() {},
          isPopoverOpen: () => false,
          togglePopover() {},
          triggerCompact() {},
          exportActiveMarkdown: async () => {},
        };
        hudMod.mount(fakeHudCtx);
        const collectNodes = (root, out = []) => {
          out.push(root);
          for (const ch of root.childNodes || []) collectNodes(ch, out);
          return out;
        };
        const nodes = collectNodes(footerShadowContainer);
        assert.ok(nodes.some((n) => n.tagName === 'button'), 'FooterHud must have rendered buttons into shadow container');
        const hasMuteIcon = nodes.some((n) => n.tagName === 'svg' && n.getAttribute?.('aria-label') === i18n.EN_OASIS_MESSAGES['oasis.stage.muted']);
        const hasCompactChip = nodes.some((n) => (n.className || '').includes('oasis-compact-chip'));
        assert.equal(hasMuteIcon, false, 'FooterHud quota pill must NOT render a redundant mute SVG icon');
        assert.equal(hasCompactChip, false, 'FooterHud must NOT render /compact chip by default even at 92% ctx');
        hudMod.dispose();
      } finally {
        if (origDoc === undefined) delete globalThis.document;
        else globalThis.document = origDoc;
      }

      // 6. computeNativePageInsets zero-width sash & edge-docked sash guards
      const mkRectEl = (rect) => ({ getBoundingClientRect: () => rect });
      const sidebar = mkRectEl({ left: 0, right: 240, width: 240, height: 800 });
      const win1400 = { innerWidth: 1400, getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }) };
      assert.deepEqual(
        stageUi.computeNativePageInsets({ querySelector: () => mkRectEl({ left: 960, width: 0, height: 800 }) }, win1400, sidebar),
        { left: 240, right: 0 },
        'Zero-width sash must be ignored',
      );
      assert.deepEqual(
        stageUi.computeNativePageInsets({ querySelector: () => mkRectEl({ left: 1384, width: 4, height: 800 }) }, win1400, sidebar),
        { left: 240, right: 0 },
        'Collapsed sash docked within 24px of right edge must be ignored',
      );
      assert.deepEqual(
        stageUi.computeNativePageInsets({ querySelector: () => mkRectEl({ left: 960, width: 4, height: 800 }) }, win1400, sidebar),
        { left: 240, right: 440 },
        'Visible open sash must reserve exact right inset',
      );

      // 7. StageRuntime caches bound context & records failed module mount without marking mounted
      const rtDoc = {
        documentElement: { className: '', style: { getPropertyValue: () => '' } },
        body: null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
      };
      const rtWin = {
        innerWidth: 1280, innerHeight: 800, location: { pathname: '/' },
        addEventListener() {}, removeEventListener() {},
      };
      const rt = new stageUi.StageRuntime({ config: protocol.createDefaultOasisConfig('zen') }, {}, rtDoc, rtWin);
      assert.strictEqual(rt.getContext(), rt.getContext(), 'StageRuntime.getContext() must return a cached bound object');
      rt.register({
        id: 'brokenMod',
        shouldEnable: () => true,
        mount() { throw new Error('boom-mount'); },
        update() {},
        dispose() {},
      });
      rt.sync({});
      const diag = rt.getDiagnostics();
      assert.equal(diag.mountedModules.includes('brokenMod'), false, 'Failed mount must NOT be added to mountedModules');
      assert.equal(diag.moduleErrors.brokenMod, 'boom-mount', 'Failed mount error must be recorded in moduleErrors');
      rt.teardownAll();
    });

    it('V7.0 borderless Spacewalk/Cyberpunk (zero clip/roundRect), Sidecar Launcher DOM paths & compact ScenePopover (zero idle timers)', async () => {
      // 1. Borderless Spacewalk & Cyberpunk: ZERO roundRect() and ZERO clip() calls
      let roundRectCalls = 0;
      let clipCalls = 0;
      const borderlessCtx = {
        setTransform() {}, clearRect() {}, scale() {}, save() {}, restore() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
        roundRect() { roundRectCalls += 1; },
        clip() { clipCalls += 1; },
        fill() {}, stroke() {}, fillRect() {},
        createLinearGradient: () => ({ addColorStop() {} }),
      };
      const vibes = new sensory.StageVibesPhysics();
      vibes.excite(0.5, 0.9);
      sensory.drawSpacewalkStage(borderlessCtx, 420, 30, 22, vibes, true);
      sensory.drawCyberpunkStage(borderlessCtx, 420, 30, 22, vibes, false);
      assert.equal(roundRectCalls, 0, 'Borderless Spacewalk/Cyberpunk must NOT call roundRect');
      assert.equal(clipCalls, 0, 'Borderless Spacewalk/Cyberpunk must NOT call clip');

      // 2. openAntigravitySidecarPane: tab-focus, plugins-card-submenu (ignoring mcp-app-item), chat-pill, sidecar-link fiber, and unavailable
      let clicked = 0;
      const tabDoc = {
        querySelector(sel) {
          if (sel === '[data-testid="toggle-aux-sidebar"]') return { getAttribute: () => 'true' };
          if (sel === 'button[data-tab-id][title="Oasis"]') return { click() { clicked += 1; } };
          return null;
        },
        querySelectorAll: () => [],
      };
      assert.deepEqual(await stageUi.openAntigravitySidecarPane(tabDoc, 0), { ok: true, method: 'tab-focus' });
      assert.equal(clicked, 1);

      const visibleTab = { getClientRects: () => [{}], click() { clicked += 1; } };
      const noAria = {
        querySelector(sel) {
          if (sel === '[data-testid="toggle-aux-sidebar"]') return { getAttribute: () => null, click() { assert.fail('pane already visible'); } };
          return sel.includes('[data-tab-id]') ? visibleTab : null;
        },
      };
      await Promise.all([stageUi.openAntigravitySidecarPane(noAria), stageUi.openAntigravitySidecarPane(noAria)]);
      assert.equal(clicked, 2, 'coalesced focus requests click the visible tab only once');

      // Collapsed aux sidebar -> click toggle -> click Plugins card -> click plugins-submenu-item ("Oasis"), NOT mcp-app-item
      const seqLog = [];
      let auxExpanded = false;
      let pluginsOpened = false;
      const mcpItem = {
        textContent: 'Oasis',
        closest: () => null,
        getAttribute: () => 'plugins-submenu-mcp-app-item',
        click() { seqLog.push('wrong-mcp-item'); },
      };
      const pluginSubItem = {
        textContent: '  Oasis  ',
        closest: () => null,
        getAttribute: () => 'plugins-submenu-item',
        click() { seqLog.push('plugin-oasis'); },
      };
      const pluginsCardDoc = {
        querySelector(sel) {
          if (sel === '[data-testid="toggle-aux-sidebar"]') {
            return {
              getAttribute: () => (auxExpanded ? 'true' : 'false'),
              click() { auxExpanded = true; seqLog.push('toggle-aux'); },
            };
          }
          if (sel === '[data-testid="new-tab-card-extensions"]' && auxExpanded) {
            return { click() { pluginsOpened = true; seqLog.push('plugins-card'); } };
          }
          return null;
        },
        querySelectorAll(sel) {
          if (sel === '[data-testid="plugins-submenu-item"]' && pluginsOpened) return [pluginSubItem];
          if (sel === '[data-testid="plugins-submenu-mcp-app-item"]' && pluginsOpened) return [mcpItem];
          return [];
        },
      };
      assert.deepEqual(await stageUi.openAntigravitySidecarPane(pluginsCardDoc, 0), { ok: true, method: 'plugins-card-submenu' });
      assert.deepEqual(seqLog, ['toggle-aux', 'plugins-card', 'plugin-oasis']);

      // Chat pill direct fallback when toggle-aux-sidebar is absent
      let pillClicks = 0;
      const chatPillDoc = {
        querySelector(sel) {
          if (sel === 'button[title="Oasis"]:not([data-tab-id])') {
            return { closest: () => null, click() { pillClicks += 1; } };
          }
          return null;
        },
        querySelectorAll: () => [],
      };
      assert.deepEqual(await stageUi.openAntigravitySidecarPane(chatPillDoc, 0), { ok: true, method: 'chat-pill' });
      assert.equal(pillClicks, 1);

      let sidecarUrl = '';
      const pillBtn = {
        closest: () => null,
        __reactFiber$abc: { memoizedProps: { onSidecarLinkClick: (u) => { sidecarUrl = u; } } },
      };
      const fiberDoc = {
        querySelector: () => null,
        querySelectorAll: () => [pillBtn],
      };
      assert.deepEqual(await stageUi.openAntigravitySidecarPane(fiberDoc, 0), { ok: true, method: 'sidecar-link' });
      assert.equal(sidecarUrl, 'sidecar://agy-oasis/oasis/');

      assert.deepEqual(
        await stageUi.openAntigravitySidecarPane({ querySelector: () => null, querySelectorAll: () => [] }, 0),
        { ok: false, method: 'unavailable' },
      );

      // 3. ScenePopoverView: quota refresh, scene presets, sound and a single link to Stage.
      const origDoc = globalThis.document;
      class PopEl {
        constructor(tag, isText = false, txt = '') {
          this.nodeType = isText ? 3 : 1;
          this.tagName = isText ? '#text' : tag.toLowerCase();
          this.childNodes = [];
          this.parentNode = null;
          this.attributes = new Map();
          this.style = {};
          this.className = '';
          this.data = txt;
          this.nodeValue = txt;
        }
        get firstChild() { return this.childNodes[0] ?? null; }
        get nextSibling() {
          const s = this.parentNode?.childNodes;
          return s ? (s[s.indexOf(this) + 1] ?? null) : null;
        }
        insertBefore(node, ref) {
          if (node.parentNode) node.parentNode.removeChild(node);
          node.parentNode = this;
          const idx = ref ? this.childNodes.indexOf(ref) : -1;
          if (idx >= 0) this.childNodes.splice(idx, 0, node); else this.childNodes.push(node);
          return node;
        }
        appendChild(node) { return this.insertBefore(node, null); }
        removeChild(node) {
          const idx = this.childNodes.indexOf(node);
          if (idx >= 0) this.childNodes.splice(idx, 1);
          node.parentNode = null;
          return node;
        }
        setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'class') this.className = String(v); }
        getAttribute(k) { return this.attributes.get(k) ?? null; }
        removeAttribute(k) { this.attributes.delete(k); }
        addEventListener() {}
        removeEventListener() {}
      }
      const pDoc = {
        body: new PopEl('body'),
        createElement: (tag) => new PopEl(tag),
        createElementNS: (_ns, tag) => new PopEl(tag),
        createTextNode: (txt) => new PopEl('#text', true, String(txt ?? '')),
        addEventListener() {},
        removeEventListener() {},
      };
      globalThis.document = pDoc;
      let popover;
      try {
        const popContainer = new PopEl('div');
        popContainer.querySelector = () => null;
        const popHost = new PopEl('div');
        let ctrl = null;
        const mod = popover = stageUi.createScenePopoverModule((c) => { ctrl = c; });
        const cfg = protocol.createDefaultOasisConfig('stage');
        const futureIso = new Date(Date.now() + 5 * 3600_000).toISOString();
        const st = {
          config: cfg,
          activeConversation: {
            conversationId: 'c1',
            context: { systemTokens: 12_000, rulesTokens: 4_000, skillsTokens: 2_000, toolsTokens: 6_000, historyTokens: 46_000, attachmentsTokens: 2_000, totalTokens: 72_000, maxTokens: 200_000, usagePct: 36 },
          },
          quota: {
            fetchedAt: Date.now() - 12_000,
            source: 'agy-cli',
            accountPlan: 'Pro',
            isInformational: false,
            summaryText: null,
            groups: [
              { id: 'gemini', label: 'Gemini Models', buckets: [{ id: 'g7', label: 'Weekly', window: '7d', remainingFraction: 0.78, usedFraction: 0.22, resetTime: futureIso }] },
            ],
            primary5h: null,
            primary7d: null,
          },
        };
        const tFn = (k, p) => {
          let s = i18n.EN_OASIS_MESSAGES[k] || k;
          if (p) for (const [pk, pv] of Object.entries(p)) s = s.replaceAll(`{${pk}}`, String(pv));
          return s;
        };
        let closeCallback = null;
        const fakeCtx = {
          doc: pDoc,
          win: { innerWidth: 1280, innerHeight: 800 },
          anchors: { mountShadowHost: () => ({ id: 'scene-popover', host: popHost, container: popContainer, dispose() {} }) },
          floating: { register: (entry) => { closeCallback = entry.onClose; return () => { closeCallback = null; }; }, open() {}, hasOpenModal: () => false, close() { closeCallback?.(); } },
          getState: () => st,
          t: tFn,
          isDark: () => true,
          syncPartial() {},
          patchConfig() {},
          setScene() {},
          toggleMute() {},
          openNativePage() {},
          openSidecarPane: async () => true,
          refreshQuota: async () => st.quota,
          exportActiveMarkdown: async () => {},
          stopMelodyPreview() {},
          previewMelodyTrack() {},
          isMelodyPreviewing: () => false,
          getMelodyProgress: () => ({ step: 0, total: 52, trackId: 'nocturne', trackIndex: 0, trackCount: 10, loopMode: 'repeat' }),
        };
        mod.mount(fakeCtx);
        ctrl.toggle(null);
        assert.equal(ctrl.isOpen(), true);
        const allText = [];
        const walk = (n) => {
          if (n.nodeType === 3) allText.push(n.data);
          for (const c of n.childNodes || []) walk(c);
        };
        walk(popContainer);
        const joined = allText.join(' ');
        assert.ok(!joined.includes('Context Window') && !joined.includes('36% used'), 'Context details belong only in the context HUD');
        assert.ok(joined.includes('Gemini Models') && joined.includes('78% left'), 'Must render Quota group buckets');
        assert.ok(joined.includes('Open Oasis') && joined.includes('Stage') && joined.includes('Sidecar') && joined.includes('×'), 'Provide direct Stage & Sidecar launch buttons and a close control');
        assert.ok(!joined.includes('Export MD'), 'No export button inside quick popover');
        assert.ok(stageUi.POPOVER_CSS.includes('@keyframes oasisPopIn') && /transform:scale\(\.9[678]\)/.test(stageUi.POPOVER_CSS), 'Popover CSS includes a short micro-entrance and tactile press scale');
        assert.ok(stageUi.HUD_CSS.includes('var(--oasis-motion-press) var(--oasis-motion-ease)') && stageUi.HUD_CSS.includes('transform:scale(.96)'), 'Footer HUD CSS includes Linear easing and tactile press scale');
        assert.ok(stageUi.CTX_POP_CSS.includes('@keyframes oasisPopIn') && stageUi.CTX_POP_CSS.includes('transition:width 320ms'), 'Context breakdown popover includes 140ms entrance and smooth bar fill transition');
        assert.ok(!joined.includes('Reset to Native'), 'Must NOT render redundant Reset to Native button pair');
        ctrl.toggle(null);
        assert.equal(ctrl.isOpen(), false, 'Closing popover stops the countdown cleanly');
        mod.dispose();
        popover = undefined;
        assert.equal(ctrl, null);
      } finally {
        popover?.dispose();
        if (origDoc === undefined) delete globalThis.document;
        else globalThis.document = origDoc;
      }
    });

    it('V7.0 Wave 2B Zero-Drift Parity: Full Oasis (/oasis) mounts shared OasisApp (layoutMode="full") over CDP-RPC StudioTransport with zero legacy forked views', async () => {
      const studioUi = await loadWorkspaceModule('studio-ui');

      // 1. Canonical feature parity catalog & removal of all 6 legacy forked native-page views
      assert.ok(Array.isArray(studioUi.OASIS_FEATURE_IDS) && studioUi.OASIS_FEATURE_IDS.length >= 18);
      for (const reqId of ['live', 'stats', 'atelier', 'stage', 'more', 'health', 'accounts-vault', 'non-tun-proxy', 'remote-sync', 'ai-assist', 'office-preview', 'local-html-jail', 'diagnostics']) {
        assert.ok(studioUi.OASIS_FEATURE_IDS.includes(reqId), `OASIS_FEATURE_IDS must include ${reqId}`);
      }
      for (const legacyFile of [
        'native-page-sections.tsx',
        'native-page-atelier.tsx',
        'native-page-sensory.tsx',
        'native-page-recap-card.tsx',
        'native-page-diagnostics.tsx',
        'native-page-styles.ts',
      ]) {
        const legacyUrl = new URL(`../packages/stage-ui/src/modules/${legacyFile}`, import.meta.url);
        assert.equal(fs.existsSync(legacyUrl), false, `Legacy forked view ${legacyFile} must be deleted`);
      }

      // 2. Legacy section alias normalization -> unified StudioSectionId
      assert.equal(stageUi.normalizeFullOasisSection('overview'), 'live');
      assert.equal(stageUi.normalizeFullOasisSection('dashboard'), 'stats');
      assert.equal(stageUi.normalizeFullOasisSection('atelier'), 'atelier');
      assert.equal(stageUi.normalizeFullOasisSection('sensory'), 'stage');
      assert.equal(stageUi.normalizeFullOasisSection('power'), 'more');
      assert.equal(stageUi.normalizeFullOasisSection('health'), 'health');

      // 3. Complete CDP-RPC StudioTransport (zero HTTP fetch / zero auth token)
      const calls = [];
      let mutatedCount = 0;
      const baseSnap = studioUi.createDefaultSnapshot();
      const mockRpc = async (method, params) => {
        calls.push({ method, params });
        if (method === 'studio.getSnapshot') return { ...baseSnap, prismpetDefaultDir: '/tmp/prismpet' };
        if (method === 'theme.listCustomCss') return { builtin: false, themes: [{ id: 'default', name: 'Default' }] };
        if (method === 'packs.importPrismpet') return { id: 'prismpet-imported' };
        if (method === 'rules.list') return { rules: [{ id: 'r1', event: 'Stop', action: 'chime', value: 'ok', enabled: true }] };
        if (method === 'proxy.detectSystem') return { detected: { mode: 'http', host: '127.0.0.1', port: 7890 }, source: 'env' };
        if (method === 'external.workerRun') return { id: 'wrk-1', status: 'running' };
        if (method === 'preview.officeList') return { ok: true, files: ['/ws/report.xlsx', '/ws/spec.docx'] };
        if (method === 'preview.officeOpen') {
          if (String(params.filePath).endsWith('.docx')) return { handleId: 'h-doc', paragraphs: ['Hello', 'World'], sizeBytes: 512 };
          return { handleId: 'h-xls', sheets: ['Sheet1', 'Summary'], columns: ['A', 'B'], rows: [['1', '2']], totalRows: 12 };
        }
        if (method === 'preview.officePage') return { handleId: 'h-xls', sheets: ['Sheet1', 'Summary'], columns: ['A', 'B'], rows: [['3', '4']], totalRows: 12 };
        if (method === 'preview.localHtmlRegister') return { url: 'http://127.0.0.1:4123/preview/tok', token: 'tok' };
        if (method === 'system.getVersionInfo') return { ok: true, currentVersion: '1.0.0', protocolVersion: '1.0.0', nodeVersion: '22.13.0', uptimeSec: 42 };
        if (method === 'system.relaunch') return { ok: true, message: 'Relaunch scheduled' };
        return { ok: true };
      };
      const cfg = protocol.createDefaultOasisConfig('studio');
      const rpcCtx = {
        bridge: { rpc: mockRpc },
        getState: () => ({ config: cfg, customCss: '/* user */', git: { repoRoot: '/ws' }, activeConversation: null }),
        isDark: () => true,
      };
      const transport = stageUi.createStageRpcTransport(rpcCtx, { onMutated: () => { mutatedCount += 1; } });

      const snap = await transport.getSnapshot();
      assert.equal(snap.hostAppearance?.isDark, true, 'getSnapshot injects live host polarity');
      assert.equal(mutatedCount, 0, 'Read-only getSnapshot must not trigger onMutated');

      await transport.setScene('stage');
      await transport.setMuted(true);
      await transport.setVoice('grand');
      await transport.setCurrency('CNY');
      await transport.setLanguage('zh-CN', true);
      await transport.setHudShowExportMd(true);
      await transport.setHudShowCompactButton(false);
      await transport.setSensory({ pianoMode: 'spacewalk', borderBeam: false, perimeterRing: true });
      await transport.updateTheme({ hue: 210, applyToHost: true });
      await transport.updateTheme({ resetToNative: true });
      const cssInfo = await transport.getCustomCss('default');
      assert.equal(cssInfo.css, '/* user */');
      await transport.saveCustomCss('custom', 'body{}');
      await transport.resetCustomCss('custom');
      await transport.deleteCustomCss('custom');
      await transport.togglePack('p1', true);
      const imp = await transport.importPrismPet();
      assert.equal(imp.packId, 'prismpet-imported');
      const rulesRes = await transport.listRules();
      assert.equal(rulesRes.rules.length, 1);
      await transport.saveRules(rulesRes.rules);
      await transport.captureAccount('Work', 'a@b.com');
      await transport.switchAccount('acc-1');
      await transport.deleteAccount('acc-1');
      await transport.updateAccountConfig({ autoSwitchEnabled: true, autoSwitchThresholdPct: 15, cooldownSec: 180 });
      await transport.saveProxy({ enabled: true, url: 'socks5://127.0.0.1:1080', bypassList: 'localhost', disableHttp2: true });
      await transport.probeProxy('socks5://127.0.0.1:1080');
      const sysProxy = await transport.detectSystemProxy();
      assert.equal(sysProxy.data?.detected?.port, 7890);
      await transport.runSync('webdav');
      await transport.setWebdavPassword('secret');
      await transport.previewWebdavRestore();
      await transport.applyWebdavRestore('tok-1');
      await transport.importUsage('/shared');
      await transport.saveAiProvider({ id: 'ds', name: 'DeepSeek', protocol: 'openai', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'sk-1' });
      await transport.deleteAiProvider('ds');
      await transport.updateTranslators({ thinkingEnabled: true, titleEnabled: true, intentPredictEnabled: false, promptEnhanceEnabled: true });
      const wrk = await transport.runExternalWorker('codex', 'audit');
      assert.equal(wrk.ok, true);
      assert.equal(wrk.worker?.id, 'wrk-1');
      await transport.cancelExternalWorker('wrk-1');
      const filesRes = await transport.listOfficeFiles();
      assert.equal(filesRes.files.length, 2);
      assert.equal(filesRes.files[1].kind, 'docx');
      const xls1 = await transport.previewSpreadsheet('/ws/report.xlsx');
      assert.equal(xls1.sheets?.[0]?.name, 'Sheet1');
      const xls2 = await transport.previewSpreadsheet('/ws/report.xlsx', { query: 'foo', sheetIndex: 1, rowOffset: 10, rowLimit: 20 });
      assert.equal(xls2.rows?.[0]?.[0], '3');
      const docxRes = await transport.previewDocx('/ws/spec.docx');
      assert.equal(docxRes.textPreview, 'Hello\n\nWorld');
      const htmlRes = await transport.registerLocalHtml('/ws/index.html');
      assert.equal(htmlRes.token, 'tok');
      await transport.revokeHtmlPreview('tok');
      await transport.refreshQuota();
      const ver = await transport.getVersionInfo();
      assert.equal(ver.currentVersion, '1.0.0');
      const rel = await transport.relaunch();
      assert.equal(rel.scheduled, true);
      await transport.openFullOasis('stage');
      await transport.compact('c1');

      const calledMethods = new Set(calls.map((c) => c.method));
      for (const expected of [
        'studio.getSnapshot', 'settings.setScene', 'sensory.setMuted', 'settings.patch',
        'theme.listCustomCss', 'theme.saveCustomCss', 'theme.deleteCustomCss',
        'packs.toggle', 'packs.importPrismpet', 'rules.list', 'rules.save',
        'accounts.captureCurrent', 'accounts.switch', 'accounts.remove', 'accounts.setAutoSwitch',
        'proxy.setConfig', 'proxy.probe', 'proxy.detectSystem',
        'sync.run', 'sync.webdavSetPassword', 'sync.webdavPreview', 'sync.webdavApply', 'sync.usageImport',
        'ai.saveProvider', 'ai.deleteProvider', 'external.workerRun', 'external.cancelWorker',
        'preview.officeList', 'preview.officeOpen', 'preview.officePage', 'preview.localHtmlRegister', 'preview.localHtmlRevoke',
        'telemetry.getQuota', 'system.getVersionInfo', 'system.relaunch', 'stage.emit', 'session.compact',
      ]) {
        assert.ok(calledMethods.has(expected), `StageRpcTransport must dispatch ${expected}`);
      }
      const proxyCall = calls.find((c) => c.method === 'proxy.setConfig');
      assert.equal(proxyCall.params.mode, 'socks5');
      assert.equal(proxyCall.params.host, '127.0.0.1');
      assert.equal(proxyCall.params.port, 1080);
      assert.ok(mutatedCount >= 15, 'Mutating RPCs trigger onMutated refresh callback');

      // 4. Mount createNativePageModule -> renders shared OasisApp in layoutMode="full" inside Shadow DOM with 0 idle listeners on close
      const origDoc = globalThis.document;
      const originalRO = globalThis.ResizeObserver;
      const observers = [];
      class FullEl {
        constructor(tag, isText = false, txt = '') {
          this.nodeType = isText ? 3 : 1;
          this.tagName = isText ? '#text' : tag.toLowerCase();
          this.childNodes = [];
          this.parentNode = null;
          this.attributes = new Map();
          const props = new Map();
          this.style = {
            setProperty(k, v) { props.set(k, v); },
            getPropertyValue(k) { return props.get(k) || ''; },
            removeProperty(k) { props.delete(k); },
          };
          this.className = '';
          this.data = txt;
          this.nodeValue = txt;
          this.isConnected = true;
          this.onclick = null;
        }
        get firstChild() { return this.childNodes[0] ?? null; }
        get nextSibling() { const s = this.parentNode?.childNodes; return s ? (s[s.indexOf(this) + 1] ?? null) : null; }
        insertBefore(node, ref) {
          if (node.parentNode) node.parentNode.removeChild(node);
          node.parentNode = this;
          const idx = ref ? this.childNodes.indexOf(ref) : -1;
          if (idx >= 0) this.childNodes.splice(idx, 0, node); else this.childNodes.push(node);
          return node;
        }
        appendChild(node) { return this.insertBefore(node, null); }
        removeChild(node) {
          const idx = this.childNodes.indexOf(node);
          if (idx >= 0) this.childNodes.splice(idx, 1);
          node.parentNode = null;
          return node;
        }
        setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'class') this.className = String(v); }
        getAttribute(k) { return this.attributes.get(k) ?? null; }
        removeAttribute(k) { this.attributes.delete(k); }
        addEventListener(type, fn) { if (type === 'click') this.onclick = fn; }
        removeEventListener(type) { if (type === 'click') this.onclick = null; }
        click() { this.onclick({ type: 'click' }); }
        querySelector() { return null; }
      }
      let docListeners = 0;
      let winListeners = 0;
      const npDoc = {
        body: new FullEl('body'),
        createElement: (tag) => new FullEl(tag),
        createElementNS: (_ns, tag) => new FullEl(tag),
        createTextNode: (txt) => new FullEl('#text', true, String(txt ?? '')),
        querySelector: () => null,
        addEventListener: () => { docListeners += 1; },
        removeEventListener: () => { docListeners -= 1; },
      };
      const npWin = {
        innerWidth: 1440,
        innerHeight: 900,
        location: { pathname: '/' },
        history: { length: 1, back() {} },
        addEventListener: () => { winListeners += 1; },
        removeEventListener: () => { winListeners -= 1; },
      };
      globalThis.document = npDoc;
      globalThis.ResizeObserver = class {
        targets = new Set();
        constructor(fire) { this.fire = fire; observers.push(this); }
        observe(el) { this.targets.add(el); }
        disconnect() { this.targets.clear(); }
      };
      const prevOasisStudio = globalThis.OasisStudio;
      try {
        const studioEntry = await loadWorkspaceModule('studio-ui', 'embedded');
        globalThis.OasisStudio = studioEntry;
        const npHost = new FullEl('div');
        const npContainer = new FullEl('div');
        let disposedHost = false;
        let npCtrl = null;
        const npMod = stageUi.createNativePageModule((c) => { npCtrl = c; });
        const npCtx = {
          doc: npDoc,
          win: npWin,
          bridge: { rpc: mockRpc },
          anchors: {
            findSidebar: () => null,
            mountShadowHost: () => ({ id: 'native-page', host: npHost, container: npContainer, setCss() {}, dispose() { disposedHost = true; } }),
          },
          floating: { closeAll() {}, hasAnyOpen: () => false },
          getState: () => ({ config: cfg, customCss: '', git: null, activeConversation: null }),
          isDark: () => true,
          toggleCommandPalette() {},
          previewMelodyTrack() {},
          openSidecarPane: async () => true,
          exportConversationMarkdown: async () => {},
        };
        npMod.mount(npCtx);
        npCtrl.open('power');
        assert.equal(npCtrl.isOpen(), true);
        assert.equal(npHost.getAttribute('data-oasis-scheme'), 'dark', 'Shadow host carries polarity attribute');
        assert.equal(npContainer.getAttribute('data-oasis-scheme'), 'dark', 'Shadow container carries polarity attribute for STUDIO_CSS');

        const findEl = (node, pred) => {
          if (pred(node)) return node;
          for (const ch of node.childNodes || []) {
            const hit = findEl(ch, pred);
            if (hit) return hit;
          }
          return null;
        };
        const shell = findEl(npContainer, (n) => n.nodeType === 1 && String(n.className).includes('oasis-shell'));
        assert.ok(shell, 'Full Oasis mounts shared OasisApp .oasis-shell');
        assert.equal(shell.getAttribute('data-layout'), 'full', 'OasisApp runs in layoutMode="full"');
        assert.equal(shell.getAttribute('data-oasis-scheme'), 'dark');
        const rail = findEl(npContainer, (n) => n.nodeType === 1 && String(n.className).includes('oasis-rail'));
        assert.ok(rail, 'Full Oasis renders shared OasisApp left .oasis-rail');

        const section = () => findEl(npContainer, (n) => n.tagName === 'main').getAttribute('data-section');
        const connection = () => findEl(npContainer, (n) => n.getAttribute('data-online') !== null);
        assert.equal(section(), 'general', 'legacy power link resolves to general settings');
        assert.equal(connection().getAttribute('data-online'), 'false', 'the startup snapshot is not a live connection');
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(connection().getAttribute('data-online'), 'true');
        findEl(rail, (n) => n.getAttribute('data-page') === 'proxy').click();
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(section(), 'proxy');
        // When the host rebuilds its body, keep the existing subtree and its
        // navigation state. An explicit deep link below must still work.
        const callsBeforeDetach = calls.length;
        npHost.isConnected = false;
        npMod.onRemountCheck(npCtx);
        assert.equal(npHost.parentNode, npDoc.body);
        npHost.isConnected = true;
        assert.equal(disposedHost, false);
        assert.equal(section(), 'proxy');
        assert.equal(calls.length, callsBeforeDetach);
        npCtrl.open('power');
        // Preact runs effects on the next paint, with a timer fallback in the test DOM.
        for (let i = 0; i < 50 && section() !== 'general'; i++) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        assert.equal(section(), 'general', 'a second identical deep link must override in-app navigation');

        // Verify onRemountCheck & unchanged update() do NOT storm re-renders or re-fetch snapshots
        const callsBeforeRemount = calls.length;
        npMod.onRemountCheck(npCtx);
        npMod.onRemountCheck(npCtx);
        npMod.update(npCtx);
        assert.equal(calls.length, callsBeforeRemount, 'onRemountCheck and unchanged update() must NOT re-fetch snapshots');

        const pane = new FullEl('aside');
        let x = 1040;
        const sash = { nextElementSibling: pane, getBoundingClientRect: () => ({ left: x, width: 4, height: 900 }) };
        npDoc.querySelector = s => s === '[data-testid="side-panel-sash"]' ? sash : null;
        npMod.onRemountCheck(npCtx);
        const observer = observers.find(o => o.targets.has(pane));
        assert.ok(observer, 'track a pane inserted after opening /oasis');
        assert.equal(npHost.style.getPropertyValue('--oasis-page-right'), '400px');
        x = 920;
        observer.fire();
        assert.equal(npHost.style.getPropertyValue('--oasis-page-right'), '520px', 'sash moves at constant width');
        npMod.onRemountCheck(npCtx);
        assert.ok(observer.targets.has(pane), 'stable panes retain the same observer');
        x = 815;
        npMod.onCardResize(null, npCtx);
        assert.equal(npHost.style.getPropertyValue('--oasis-page-right'), '625px', 'a position-only transition tracks the divider without a composer');
        const aux = { getBoundingClientRect: () => ({ left: x, right: 1440, width: 1440 - x, height: 900 }) };
        npDoc.querySelector = () => null;
        npDoc.querySelectorAll = s => s.includes('aux-pane') ? [aux] : [];
        npMod.onRemountCheck(npCtx);
        assert.equal(observer.targets.size, 0);
        const auxObserver = observers.find(o => o.targets.has(aux));
        assert.ok(auxObserver, 'track an aux pane with no sash');
        x = 710;
        auxObserver.fire();
        assert.equal(npHost.style.getPropertyValue('--oasis-page-right'), '730px');
        let left = 256;
        const nav = { getBoundingClientRect: () => ({ right: left, width: left, height: 900 }) };
        npCtx.anchors.findSidebar = () => nav;
        npMod.onRemountCheck(npCtx);
        const both = observers.find(o => o.targets.has(aux) && o.targets.has(nav));
        assert.ok(both);
        const observerCount = observers.length;
        const callsBeforeToggle = calls.length;
        for (let i = 0; i < 120; i++) {
          left = Math.round(128 + 128 * Math.cos(i / 5));
          x = 1100 - i;
          both.fire();
          npMod.onRemountCheck(npCtx);
          assert.equal(npHost.style.getPropertyValue('--oasis-page-left'), left + 'px');
          assert.equal(npHost.style.getPropertyValue('--oasis-page-right'), (1440 - x) + 'px');
        }
        assert.equal(calls.length, callsBeforeToggle, 'resizing both panes never reloads Studio');
        assert.equal(observers.length, observerCount, 'resizing does not allocate new observers');
        npDoc.querySelectorAll = () => [];
        npMod.onRemountCheck(npCtx);
        assert.equal(auxObserver.targets.size, 0);
        assert.equal(npHost.style.getPropertyValue('--oasis-page-right'), '0px');
        npCtrl.close();
        assert.ok(observers.every(o => !o.targets.has(npDoc.body)));
        assert.equal(npCtrl.isOpen(), false);
        assert.equal(disposedHost, true, 'Closing Full Oasis disposes Shadow host');
        assert.equal(docListeners, 0, '0 idle document listeners after close');
        assert.equal(winListeners, 0, '0 idle window listeners after close');
        npMod.dispose();
        assert.equal(npCtrl, null);
      } finally {
        if (prevOasisStudio === undefined) delete globalThis.OasisStudio;
        else globalThis.OasisStudio = prevOasisStudio;
        if (originalRO === undefined) delete globalThis.ResizeObserver;
        else globalThis.ResizeObserver = originalRO;
        if (origDoc === undefined) delete globalThis.document;
        else globalThis.document = origDoc;
      }
    });

    it('renders expressive 9x5 DotMatrixScreen across all 6 channels, typing/AI states, and click cycling', () => {
      const { doc, MockElement } = createMockDom();
      doc.createElementNS = (_ns, tag) => new MockElement(tag);
      const ctrl = new sensory.DotMatrixController();
      assert.equal(ctrl.channel, 'auto');
      const labels = [];
      for (let i = 0; i < sensory.DOT_MATRIX_CHANNELS.length; i++) {
        labels.push(ctrl.cycleChannel());
      }
      assert.equal(ctrl.channel, 'auto');
      assert.equal(new Set(labels).size, 6);

      const snapshots = new Set();
      for (const ch of sensory.DOT_MATRIX_CHANNELS) {
        for (const status of ['idle', 'working', 'reading', 'waiting', 'complete', 'error']) {
          const svg = sensory.buildInstrumentSvg(doc, {
            archetype: 'dot-matrix', origamiForm: 'cat', sizePx: 38, contextPct: 85,
            status, gazeX: 0.4, blinking: false, accentHex: '#79DFBE', isDark: true,
            matrixChannel: ch, matrixFrame: 3, typing: status === 'idle',
          });
          assert.equal(svg.getAttribute('viewBox'), '0 0 58 36');
          assert.ok(svg.childNodes.length > 45);
          snapshots.add(`${ch}:${status}:${svg.childNodes.length}`);
        }
      }
      assert.ok(snapshots.size >= 12);
      // Verify high-context warning stays on bezel corner LED while Matrix channel keeps emerald phosphor
      const matSvg = sensory.buildInstrumentSvg(doc, {
        archetype: 'dot-matrix', origamiForm: 'cat', sizePx: 38, contextPct: 88,
        status: 'idle', gazeX: 0, blinking: false, accentHex: '#79DFBE', isDark: true,
        matrixChannel: 'matrix', matrixFrame: 2, typing: false,
      });
      assert.equal(matSvg.childNodes[3]?.getAttribute('fill'), '#F59E0B');
      assert.ok(matSvg.childNodes.some((c) => c.getAttribute('fill') === '#4ADE80'));
      ctrl.onType();
      assert.equal(ctrl.typing, true);
      ctrl.onTypeEnd();
      assert.equal(ctrl.typing, false);
      ctrl.burst(2, 1000, () => {});
      ctrl.stop();
    });

    it('runs all 10 extra stages (Celestial, Koi, Arcade, Ferro, Caustic, Kintsugi, Murmur, Pendulum, Chladni, Origami) with zero roundRect/clip and strict 0fps idle settle', () => {
      const physics = new sensory.PianoPhysicsEngine();
      let roundRectCalls = 0;
      let clipCalls = 0;
      let drawCalls = 0;
      const grad = { addColorStop() {} };
      const fakeCtx = {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, setLineDash() {},
        arc() { drawCalls++; }, ellipse() { drawCalls++; }, stroke() { drawCalls++; }, fill() { drawCalls++; },
        fillRect() { drawCalls++; }, fillText() { drawCalls++; }, clearRect() {},
        createLinearGradient() { return grad; }, createRadialGradient() { return grad; },
        roundRect() { roundRectCalls++; }, clip() { clipCalls++; },
      };

      assert.deepEqual([...sensory.EXTRA_STAGE_IDS], ['celestial', 'koi', 'arcade', 'ferro', 'caustic', 'kintsugi', 'murmur', 'pendulum', 'chladni', 'origami']);
      for (const mode of sensory.EXTRA_STAGE_IDS) {
        const stage = physics.extras[mode];
        assert.equal(stage.height, 56);
        physics.applyPulse({ kind: 'key', xRatio: 0.35, midi: 69, intensity: 0.9 }, mode, 1000, 0.35);
        physics.applyPulse({ kind: 'send', xRatio: 0.65, intensity: 1.0 }, mode, 1020, 0.65);
        const hit = stage.triggerPointer(0.55, 1040);
        assert.ok(typeof hit.midi === 'number' && hit.midi >= 48);
        stage.setAiWorking(true, 'working');
        stage.triggerHookEvent('happy', 'done', 1060);
        const activeStep = physics.step(28, mode, 1088);
        assert.equal(activeStep.settled, false);
        stage.draw(fakeCtx, 520, 56, 20, true, '#79DFBE');
        stage.draw(fakeCtx, 520, 56, 20, false, '#D64B7B');

        // Turn off AI working and verify strict settle-to-0-fps after SETTLE_IDLE_MS
        stage.setAiWorking(false);
        const settled = physics.step(28, mode, 1088 + sensory.SETTLE_IDLE_MS + 50);
        assert.equal(settled.settled, true, `${mode} must settle to 0fps when idle`);
      }
      assert.equal(roundRectCalls, 0, 'Borderless stages must never call roundRect');
      assert.equal(clipCalls, 0, 'Borderless stages must never call clip');
      assert.ok(drawCalls > 100);
    });
  });
});
