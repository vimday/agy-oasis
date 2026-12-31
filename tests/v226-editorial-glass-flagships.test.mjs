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
    assert.equal(protocol.THEME_PRESET_IDS.length, 42);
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

    // Selective Tahoe Liquid Glass on floating overlays ONLY + Dark Ambient Top Wash + browser-hole isolation
    assert.ok(monoDark.includes('--oasis-glass-bg:color-mix(in srgb,'), 'mode-calibrated glass background token');
    assert.ok(monoDark.includes('background-color:var(--oasis-glass-bg)!important;backdrop-filter:blur(20px) saturate(145%)!important'), 'Tahoe Liquid Glass overlays');
    assert.ok(monoDark.includes('backdrop-filter:none!important;-webkit-backdrop-filter:none!important'), 'browser-hole clears backdrop-filter');
    assert.ok(monoDark.includes(':not(.agy-sheet *)):not([data-has-browser-hole="true"])'), 'non-stacked Dark Ambient Top Wash');
    assert.ok(monoDark.includes('radial-gradient(ellipse 68% 220px at 26% -30px,color-mix(in srgb,var(--primary) 6.2%,transparent)'), 'Dark dual-focal atmospheric mesh');
    assert.ok(monoDark.includes('radial-gradient(ellipse 58% 240px at 82% 96%,color-mix(in srgb,var(--oasis-theme-week) 4.4%,transparent)'), 'Dark secondary atmospheric glow');
    assert.ok(!monoDark.includes(':is(th,thead){background-color:'), 'no double-composited thead+th tint');
    assert.ok(monoDark.includes('tbody tr:last-child td{border-bottom:0!important}'), 'no double bottom table border');
    assert.ok(monoDark.includes(':is(pre,.shiki,.hljs,[data-language]) code{background:transparent!important'), 'fenced code blocks never receive inline code pill borders');

    // Light mode uses brighter frosted glass opacity (88%) + gentle dual-focal atmospheric mesh (suppressible via ambientWash: 'off')
    const kansoLight = themeEngine.compileSeedToCss(themeEngine.getThemePreset('kanso').seeds.light, {
      themeId: 'kanso',
      flatBorderless: true,
    }).css;
    assert.ok(kansoLight.includes('radial-gradient(ellipse 68% 220px at 26% -30px,color-mix(in srgb,var(--primary) 4.2%,transparent)'), 'light mode emits gentle dual-focal atmospheric mesh for spatial glass depth');
    assert.ok(kansoLight.includes('88%, transparent);'), 'light glass opacity tuned to 88%');
    const kansoLightOff = themeEngine.compileSeedToCss(themeEngine.getThemePreset('kanso').seeds.light, {
      themeId: 'kanso',
      flatBorderless: true,
      ambientWash: 'off',
    }).css;
    assert.ok(!kansoLightOff.includes('radial-gradient(ellipse 68% 220px'), 'ambientWash=off keeps pure matte without atmospheric mesh');

    // Curated low-fatigue syntax across flagship + classic themes
    for (const [id, isDark, expectedKw] of [
      ['monolith', true, '#a5b8e8'],
      ['monolith', false, '#354c8c'],
      ['kanso', true, '#8ac4a8'],
      ['kanso', false, '#2d6650'],
      ['atelier', true, '#a99df9'],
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
    assert.match(dividers[0].textContent, /Dual-Polarity Flagships · 14/);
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

  it('v2.26.1: accents nested Running/Reading/Explored/Edited/Executed rows, hardens Studio flat mode & style self-healing', async () => {
    const thoughtCursive = await loadWorkspaceModule('stage-ui', 'modules/thought-cursive');
    const studioStyles = await loadWorkspaceModule('studio-ui', 'styles');
    const { createDefaultSnapshot } = await loadStudio();

    // 1. Studio flat mode parity fallback + clean borders + focus rings
    const flatFallback = studioTheme.resolveStudioThemeState(
      { ...createDefaultSnapshot().theme, preset: 'ocean', flatBorderless: undefined, applyToHost: true, enabled: true },
      true,
    );
    assert.equal(flatFallback.flat, true, 'flat preset defaults to flat studio mode when flatBorderless is omitted');
    assert.ok(studioStyles.STUDIO_STYLES.includes('.oasis-shell[data-flat="1"] .oasis-seg { background: transparent; border: 0; border-bottom: 1px solid var(--oasis-b1); border-radius: 0; box-shadow: none; padding: 0; }'));
    assert.ok(studioStyles.STUDIO_STYLES.includes('.oasis-shell[data-flat="1"] .oasis-rail-item[aria-current]:focus-visible'));
    assert.ok(studioStyles.STUDIO_STYLES.includes('.oasis-shell[data-flat="1"] .oasis-seg button[data-active="true"]:focus-visible'));

    // 2. Cursive tagging across nested flex live focus headers & Reading/Running/Explored/Edited/Executed rows
    class El {
      constructor(tag, attrs = {}, text = '') {
        this.tagName = tag.toUpperCase(); this.attrs = new Map(Object.entries(attrs));
        this._text = text; this.children = []; this.childNodes = []; this.parentElement = null;
        if (text) this.childNodes.push({ nodeType: 3, textContent: text });
      }
      get childElementCount() { return this.children.length; }
      get textContent() { return this.childNodes.length ? this.childNodes.map((n) => n.textContent).join('') : this._text; }
      set textContent(v) { this._text = v; this.children = []; this.childNodes = v ? [{ nodeType: 3, textContent: v }] : []; }
      appendChild(c) { c.parentElement = this; this.children.push(c); this.childNodes.push(c); return c; }
      appendText(t) { this.childNodes.push({ nodeType: 3, textContent: t }); }
      getAttribute(k) { return this.attrs.get(k) ?? null; }
      hasAttribute(k) { return this.attrs.has(k); }
      setAttribute(k, v) { this.attrs.set(k, String(v)); }
      removeAttribute(k) { this.attrs.delete(k); }
      contains(o) { for (let c = o; c; c = c.parentElement) if (c === this) return true; return false; }
      matches(sel) {
        return sel.split(',').some((s) => {
          const t = s.trim();
          if (t === 'div:has(>svg):has(>span)') return this.tagName === 'DIV' && this.children.some(c => c.tagName === 'SVG') && this.children.some(c => c.tagName === 'SPAN');
          if (t === 'div:has(>span>svg)') return this.tagName === 'DIV' && this.children.some(c => c.tagName === 'SPAN' && c.children.some(g => g.tagName === 'SVG'));
          if (t === 'div:has(>div>svg)') return this.tagName === 'DIV' && this.children.some(c => c.tagName === 'DIV' && c.children.some(g => g.tagName === 'SVG'));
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

    const view = new El('div', { 'data-testid': 'conversation-view' });
    // Nested flex header with a live activity label and a separate clock
    const focusBtn = view.appendChild(new El('button', { 'aria-expanded': 'true' }));
    const leftWrap = focusBtn.appendChild(new El('div'));
    leftWrap.appendChild(new El('span')).appendChild(new El('svg')); // decorative icon wrap
    const focusCap = leftWrap.appendChild(new El('span', { class: 'text-muted-foreground' }, 'Running search existing S029 tests for instruction_id'));
    const rightWrap = focusBtn.appendChild(new El('div'));
    const focusClock = rightWrap.appendChild(new El('span', { class: 'text-muted-foreground' }, '23s'));
    rightWrap.appendChild(new El('svg'));

    // 3-part live reading row with clock kept upright
    const readRow = view.appendChild(new El('button'));
    const readVerb = readRow.appendChild(new El('span', {}, 'Reading'));
    const readFile = readRow.appendChild(new El('span', {}, 'test_s029_pipeline.py'));
    const readClock = readRow.appendChild(new El('span', {}, '4s'));

    // Nested flex Edited / Executed / Explored rows
    const editRow = view.appendChild(new El('div', { class: 'cursor-pointer' }));
    const editLeft = editRow.appendChild(new El('div'));
    const editVerb = editLeft.appendChild(new El('span', {}, 'Edited'));
    editLeft.appendChild(new El('svg'));
    const editFile = editLeft.appendChild(new El('span', {}, 'ScenePicker.tsx'));
    const editStats = editRow.appendChild(new El('div'));
    editStats.appendChild(new El('span', {}, '+4'));
    editStats.appendChild(new El('span', {}, '-3'));

    const execRow = view.appendChild(new El('button'));
    const execVerb = execRow.appendChild(new El('span', {}, 'Executed'));
    const execCode = execRow.appendChild(new El('code', {}, 'pytest tests/s029'));

    const exploreBtn = view.appendChild(new El('button'));
    const exploreSpan = exploreBtn.appendChild(new El('span', {}, 'Explored 4 files, executed 2 commands, edited 1 file'));
    exploreBtn.appendChild(new El('svg'));

    const readPhase = view.appendChild(new El('div', { role: 'status' }, 'Reading…'));

    // GitLab MR !2555 technical token + standalone Rebasing / Checking live focus footer rows
    const rebaseHdr = view.appendChild(new El('button', { 'aria-expanded': 'true' }));
    const rebaseCap = rebaseHdr.appendChild(new El('span', {}, 'Rebasing MR !2555 cleanly onto main and pushing'));
    const rebaseClock = rebaseHdr.appendChild(new El('span', {}, '1m 57s'));
    rebaseHdr.appendChild(new El('svg'));
    const checkedBtn = view.appendChild(new El('button', {}, 'Checked task Rebase !2555 onto main and push'));
    const finishedMrBtn = view.appendChild(new El('button', {}, 'Rebase !2555 onto main and push finished'));
    const rebaseFooter = view.appendChild(new El('div', { class: 'text-muted-foreground' }, 'Rebasing MR !2555 cleanly onto main and pushing'));
    const checkingFooter = view.appendChild(new El('div', { role: 'status' }, 'Checking CI pipeline status'));
    const proseExclaim = view.appendChild(new El('div', { role: 'status' }, 'Checking this out!'));

    // Mixed direct text node + child clock
    const mixedBtn = view.appendChild(new El('button'));
    mixedBtn.appendText('Reading test_s029_pipeline ');
    const mixedClock = mixedBtn.appendChild(new El('span', {}, '9s'));
    mixedBtn.appendChild(new El('svg'));

    // Streaming prose block (EXCLUDED)
    const prose = view.appendChild(new El('div', { 'data-testid': 'planner-response-text' }));
    const proseChunk = prose.appendChild(new El('span', {}, 'Running tests now...'));

    const doc = { querySelector: (s) => (s.includes('conversation-view') ? view : null), querySelectorAll: (s) => view.querySelectorAll(s) };
    const origMO = globalThis.MutationObserver;
    let notify;
    globalThis.MutationObserver = class {
      constructor(fn) { notify = fn; }
      observe() {}
      disconnect() {}
    };
    try {
      thoughtCursive.syncThoughtCursiveMarkers(doc, true, view);
      for (const el of [focusCap, readVerb, readFile, editVerb, editFile, execVerb, exploreSpan, readPhase, rebaseCap, checkedBtn, finishedMrBtn, rebaseFooter, checkingFooter, mixedBtn]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), '1', `expected cursive on ${el.textContent}`);
      }
      for (const el of [focusClock, readClock, execCode, mixedClock, proseChunk, rebaseClock, proseExclaim]) {
        assert.equal(el.getAttribute('data-oasis-cursive'), null, `expected upright on ${el.textContent}`);
      }
      // Clock tick on nested .text-muted-foreground leaf must climb to outer <button> and preserve focusCap mark!
      focusClock.textContent = '24s';
      notify([{ type: 'characterData', target: { nodeType: 3, parentElement: focusClock }, addedNodes: [] }]);
      assert.equal(focusCap.getAttribute('data-oasis-cursive'), '1', 'clock tick must preserve nested caption cursive');
      assert.equal(focusClock.getAttribute('data-oasis-cursive'), null, 'clock stays upright after tick');

      // Streaming mutation inside excluded prose block must short-circuit without rescanning
      const origQ = view.querySelectorAll.bind(view);
      view.querySelectorAll = () => assert.fail('excluded streaming mutation must short-circuit');
      proseChunk.textContent = 'Running tests now... done.';
      notify([{ type: 'characterData', target: { nodeType: 3, parentElement: proseChunk }, addedNodes: [] }]);
      view.querySelectorAll = origQ;
      thoughtCursive.clearThoughtCursiveMarkers(doc);
    } finally {
      if (origMO) globalThis.MutationObserver = origMO;
      else delete globalThis.MutationObserver;
    }

    // 3. Detached <style> self-healing in applyThemeToDocument & syncStandaloneTypography
    let appends = 0;
    const styleEl = {
      attrs: new Map(), textContent: '', isConnected: true, parentNode: { removeChild() { styleEl.isConnected = false; } },
      setAttribute(k, v) { this.attrs.set(k, v); },
    };
    const htmlAttrs = new Map();
    const fakeDoc = {
      documentElement: {
        getAttribute: (k) => htmlAttrs.get(k) ?? null,
        hasAttribute: (k) => htmlAttrs.has(k),
        setAttribute: (k, v) => htmlAttrs.set(k, v),
        removeAttribute: (k) => htmlAttrs.delete(k),
      },
      head: { appendChild(el) { appends += 1; el.isConnected = true; } },
      querySelector: () => (styleEl.isConnected ? styleEl : null),
      querySelectorAll: () => (styleEl.isConnected ? [styleEl] : []),
      createElement: () => styleEl,
    };
    const handle = themeEngine.applyThemeToDocument(fakeDoc, 'body{color:red}', { themeId: 'monolith', scheme: 'dark' });
    assert.equal(appends, 0); // already connected
    styleEl.isConnected = false;
    htmlAttrs.delete('data-oasis-theme');
    handle.update('body{color:red}', { themeId: 'monolith', scheme: 'dark' });
    assert.equal(appends, 1, 'detached <style> automatically re-appended on update');
    assert.equal(htmlAttrs.get('data-oasis-theme'), 'monolith', 'stripped data-oasis-theme restored');
  });
});
