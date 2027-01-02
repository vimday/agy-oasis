import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';
import { loadWorkspaceModule } from './_helpers.mjs';

const ROOT = process.cwd();
const [protocol, themeEngine, sensory, shikiMod, i18n, codexMod, storeMod, nativePageMod, rpcPatchMod, flatSeamMod] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('stage-ui', 'modules/shiki-harmonizer'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('power-services', 'external-agents/codex-backend'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('stage-ui', 'modules/native-page-state'),
  loadWorkspaceModule('stage-ui', 'modules/stage-rpc-patches'),
  loadWorkspaceModule('stage-ui', 'modules/flat-shell-seam'),
]);

describe('v2.27.4 Full-Stack Engineering, Aesthetic & Cross-Platform Hardening Audit', () => {
  it('propagates Dark dual-polarity surfaceChroma delta, protects CJK italics on UI font, fixes Shiki yellow fns & flat diff/Monaco exemptions', () => {
    // 1. Surface Chroma delta works on Dark Dual-Polarity Flagships (e.g. Kanagawa)
    const baseParams = protocol.OasisConfigSchema.parse({
      theme: { preset: 'kanagawa', params: { mode: 'auto', ...themeEngine.PRESET_SEEDS.kanagawa } },
    }).theme.params;
    const seedBase = themeEngine.seedFromOklchParams(baseParams, { presetId: 'kanagawa', systemMode: 'dark' });
    const seedBoost = themeEngine.seedFromOklchParams(
      { ...baseParams, surfaceChroma: baseParams.surfaceChroma + 0.015 },
      { presetId: 'kanagawa', systemMode: 'dark' },
    );
    assert.ok(seedBoost.surfaceChroma > seedBase.surfaceChroma + 0.01, `expected dark surfaceChroma boost, got ${seedBase.surfaceChroma} -> ${seedBoost.surfaceChroma}`);

    // 2. Setting UI Sans Font without applyMonoToUi never forces font-synthesis-style:none on CJK prose
    const typoUiOnly = themeEngine.compileTypographyRules('html[data-oasis-theme]', {
      fontFamily: 'PingFang SC',
      applyMonoToUi: false,
      italicComments: true,
    });
    const uiRuleLine = typoUiOnly.split('\n').find((l) => l.includes('blockquote') && l.includes('var(--oasis-font)'));
    assert.ok(uiRuleLine, 'UI font rule emitted');
    assert.ok(!uiRuleLine.includes('font-synthesis-style:none'), 'UI sans font must not kill synthetic CJK italics');

    // 3. Flat mode preserves diff stripes, <dialog>, Monaco widgets, and Radix checkboxes
    const flatCss = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('velvet', 'dark'), {
      themeId: 'velvet', surfaceStyle: 'flat', flatBorderless: true,
    }).css;
    assert.ok(flatCss.includes(':not(.monaco-hover):not(.monaco-hover *):not(.suggest-widget)'), 'exempts Monaco floating widgets');
    assert.ok(flatCss.includes(':not(dialog):not(dialog *)'), 'exempts native <dialog>');
    assert.ok(flatCss.includes(':not([role="checkbox"]):not([role="radio"]):not([role="switch"])'), 'exempts Radix form controls');
    assert.ok(flatCss.includes('html[data-oasis-theme="velvet"][data-oasis-theme] :is(.hljs-addition,.token.inserted'), 'diff stripe beats flat specificity');

    // 4. Shiki harmonizer: yellow function names -> fn, pure '//' operator -> punct (not comment)
    assert.equal(shikiMod.classifyShikiSpan('#DCDCAA', 'renderChart'), 'fn');
    assert.equal(shikiMod.classifyShikiSpan('#F9E2AF', 'computeDelta'), 'fn');
    assert.equal(shikiMod.classifyShikiSpan('#abb2bf', '//'), 'punct');
    assert.equal(shikiMod.classifyShikiSpan('rgb(106 115 125)', '// real comment', true), 'comment');

    // 5. Refactored plurals formatDuration retains exact 12-locale formatting
    assert.equal(i18n.formatDuration('2d 3h 15m', 'zh-CN', true), '2天3小时15分钟');
    assert.equal(i18n.formatDuration('2d 3h 15m', 'zh-TW', false), '2 天 3 小時 15 分鐘');
    assert.equal(i18n.formatDuration('1 day, 2 hours', 'de', false), '1 Tag 2 Stunden');
    assert.equal(i18n.formatDuration('2 days 5 hours', 'ru', false), '2 дня 5 часов');

    // 6. clearThemeFromDocument clears data-oasis-ring
    const attrs = new Map([['data-oasis-theme', 'velvet'], ['data-oasis-ring', '1'], ['data-oasis-scheme', 'dark']]);
    const mockDoc = {
      querySelectorAll: () => [],
      documentElement: {
        hasAttribute: (k) => attrs.has(k),
        removeAttribute: (k) => attrs.delete(k),
      },
    };
    themeEngine.clearThemeFromDocument(mockDoc);
    assert.equal(attrs.has('data-oasis-ring'), false);
  });

  it('preserves typing pulse in PerimeterRing, forwards applyMonoToUi + pet market in Full Oasis, and preserves Craft prefs on preset switch', async (t) => {
    // 1. PerimeterRing preserves typing mood on update() while typing timer is active
    const cleanup = installDocument();
    const makeEl = () => {
      const attrs = new Map();
      const props = new Map();
      const el = {
        className: '',
        textContent: '',
        style: { setProperty: (k, v) => props.set(k, v), stroke: '' },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k) ?? null,
        removeAttribute: (k) => attrs.delete(k),
        appendChild: (c) => c,
        append: () => {},
        remove: () => {},
      };
      return el;
    };
    const ringDoc = { createElement: makeEl, createElementNS: () => makeEl() };
    const ring = new sensory.PerimeterRingController(ringDoc, 'audit');
    t.after(() => ring.dispose());
    ring.update({ pct: 35, themeSlug: 'velvet', isDark: true, flat: true, focused: true, mood: 'idle' });
    ring.pulse(0.6);
    assert.equal(ring.element.getAttribute('data-mood'), 'typing');
    ring.update({ pct: 36, themeSlug: 'velvet', isDark: true, flat: true, focused: true, mood: 'idle' });
    assert.equal(ring.element.getAttribute('data-mood'), 'typing', 'idle telemetry tick must not clobber active typing pulse');

    // 2. Full Oasis native-page-state forwards applyMonoToUi & preserves market when desktopPet.showMarketTicker is on
    const cfg = protocol.OasisConfigSchema.parse({
      theme: { applyToHost: true, preset: 'velvet', params: { applyMonoToUi: true } },
      telemetry: { enabled: false, marketTickerEnabled: false },
      desktopPet: { showMarketTicker: true },
    });
    const fakeCtx = {
      getState: () => ({ config: cfg, market: { updatedAt: 123, items: [{ symbol: 'BTC', price: 95000 }] } }),
      isDark: () => true,
      doc: document,
    };
    const fb = nativePageMod.buildFallbackSnapshot(fakeCtx);
    assert.equal(fb.theme.applyMonoToUi, true);
    assert.equal(fb.market?.items?.length, 1);

    // 3. stage-rpc-patches clears x/y when anchor != custom and never clobbers explicit surfaceStyle
    const p1 = rpcPatchMod.buildSettingsConfigPatch({ desktopPet: { anchor: 'bottomRight', x: 100, y: 200 } });
    assert.equal(p1.desktopPet.x, null);
    assert.equal(p1.desktopPet.y, null);
    const p2 = rpcPatchMod.buildThemeConfigPatch({ surfaceStyle: 'hairline', flatBorderless: true });
    assert.equal(p2.theme.params.surfaceStyle, 'hairline');
    assert.equal(p2.theme.params.flatBorderless, false);

    // 4. Studio Appearance preset switch preserves user's Craft Drawer preferences (e.g. composerFocusStyle)
    const { render, h, createDefaultSnapshot, OasisApp } = await loadStudio();
    const root = new TestElement('div');
    const writes = [];
    const snap = createDefaultSnapshot();
    snap.language = 'en';
    snap.hostAppearance = { isDark: true };
    snap.theme.composerFocusStyle = 'ring';
    snap.theme.glassMaterial = 'subtle';
    render(h(OasisApp, {
      layoutMode: 'full',
      initialSection: 'atelier',
      transport: { updateTheme: async (patch) => { writes.push(patch); return { ok: true }; } },
      externalSnapshot: snap,
    }), root);
    t.after(() => { render(null, root); cleanup(); });
    await root.by('data-preset', 'kanagawa').fire('click');
    assert.equal(writes.at(-1)?.preset, 'kanagawa');
    assert.equal(writes.at(-1)?.composerFocusStyle, undefined, 'preset click must not wipe user composerFocusStyle');
    assert.equal(writes.at(-1)?.glassMaterial, undefined, 'preset click must not wipe user glassMaterial');
  });

  it('hardens Codex reasoningEffort validation, Windows .cmd launch, PackManager overwrite:false, standalone installers & Swift/C guards', () => {
    // 1. Codex reasoningEffort injection rejected
    assert.throws(
      () => codexMod.buildCodexExecArgs({ prompt: 'hi', cwd: ROOT, permission: 'read-only', reasoningEffort: 'high"\nsandbox_mode="danger' }),
      (e) => e?.code === 'INVALID_REASONING_EFFORT',
    );
    const okArgs = codexMod.buildCodexExecArgs({ prompt: 'hi', cwd: ROOT, permission: 'read-only', reasoningEffort: 'xhigh' });
    assert.ok(okArgs.includes("model_reasoning_effort='xhigh'"));

    // 2. Windows .cmd launcher wraps with ComSpec
    const winLaunch = codexMod.resolveWinCmdLaunch('C:\\npm\\codex.cmd', ['--version'], 'win32', { ComSpec: 'C:\\Windows\\System32\\cmd.exe' });
    assert.equal(winLaunch.file, 'C:\\Windows\\System32\\cmd.exe');
    assert.deepEqual(winLaunch.args, ['/d', '/s', '/c', 'C:\\npm\\codex.cmd', '--version']);

    // 3. PackManager respects overwrite: false
    const tmp = mkdtempSync(join(tmpdir(), 'oasis-pack-ovw-'));
    try {
      const pm = new storeMod.PackManager({ packsDir: tmp });
      const pack = {
        kind: 'rules',
        meta: { id: 'dup-rule', name: 'Dup', version: '1.0.0' },
        rules: [],
      };
      pm.savePack(pack, { overwrite: false });
      assert.throws(() => pm.savePack(pack, { overwrite: false }), (e) => e?.code === 'PACK_EXISTS');
      pm.savePack(pack, { overwrite: true });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }

    // 4. Standalone prebuilt installers & uninstallers parity
    const instSh = readFileSync(join(ROOT, 'scripts/install.sh'), 'utf8');
    const instPs1 = readFileSync(join(ROOT, 'scripts/install.ps1'), 'utf8');
    const uninstSh = readFileSync(join(ROOT, 'scripts/uninstall.sh'), 'utf8');
    const uninstPs1 = readFileSync(join(ROOT, 'scripts/uninstall.ps1'), 'utf8');
    assert.match(instSh, /\$\{REPO_ROOT\}\/plugin\.json/);
    assert.match(instPs1, /Join-Path \$RepoRoot 'plugin\.json'/);
    assert.match(uninstSh, /\/usr\/share\/antigravity\/resources\/bin\/agy-node/);
    assert.match(uninstPs1, /ErrorActionPreference = 'Continue'/);

    // 5. Swift safety & compliance invariants
    const atlasSw = readFileSync(join(ROOT, 'native/audio-macos/OasisDesktopPetAtlas.swift'), 'utf8');
    const layoutSw = readFileSync(join(ROOT, 'native/audio-macos/OasisDesktopPetLayout.swift'), 'utf8');
    const lifeSw = readFileSync(join(ROOT, 'native/audio-macos/OasisDesktopPetLife.swift'), 'utf8');
    const physSw = readFileSync(join(ROOT, 'native/audio-macos/OasisDesktopPetPhysics.swift'), 'utf8');
    assert.match(atlasSw, /Int\(exactly: d\.rounded\(\)\)/);
    assert.match(layoutSw, /guard !st\.zenMode, !st\.mirrored else \{ return \}/);
    assert.match(lifeSw, /canvas\?\.isMetalHologramReady == true/);
    assert.match(physSw, /clampAndSnap\(origin:.*metrics: metrics/);
  });

  it('dissolves multi-level inset rims via full-depth flat CSS & runtime seam detector without touching floating popovers or ambientWash', () => {
    // 1. Pure CSS uses full-depth descendant :has(...), scopes .surface-opaque/.surface-glass to non-pane popovers, and wires flat-shell/bg/rim hooks
    const flatCss = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('kanagawa', 'dark'), {
      themeId: 'kanagawa', surfaceStyle: 'flat', flatBorderless: true,
    }).css;
    assert.ok(flatCss.includes(':is(div,section,main):has([data-testid="conversation-view"],[data-testid="side-panel-body"],[data-testid="overview-panel"],[data-testid="aux-pane-split"],.agy-sheet,.agy-inset-shell)'));
    assert.ok(flatCss.includes('[data-oasis-flat-shell="1"]'));
    assert.ok(flatCss.includes('[data-oasis-flat-bg="1"]'));
    assert.ok(flatCss.includes('[data-oasis-flat-rim="1"]'));
    assert.ok(!flatCss.includes(':not(.surface-opaque):not(.surface-opaque *)'), 'must not blanket-exempt descendants of a .surface-opaque pane shell');
    assert.ok(flatCss.includes(':not(:is(.surface-glass,.surface-opaque):not([data-oasis-flat-shell]):not(:has([data-testid="conversation-view"]'));

    // 2. Runtime seam detector catches multi-level ancestors, elementsFromPoint inner shells, gradient wrappers, pointer-events:none / SVG overlays & stays stable on pass 2
    const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
    const mk = (tag, attrs = {}, r = rect(0, 0, 0, 0), styles = {}) => {
      const el = new TestElement(tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      el.getBoundingClientRect = () => r;
      el._styles = styles;
      Object.defineProperty(el, 'parentElement', { get: () => el.parentNode ?? null, configurable: true });
      Object.defineProperty(el, 'children', { get: () => el.childNodes.filter((n) => n.nodeType === 1), configurable: true });
      return el;
    };
    const body = mk('body', {}, rect(0, 0, 1920, 1080));
    const outerOpaque = mk('div', { class: 'surface-opaque' }, rect(425, 44, 1489, 1030), { borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: 'rgba(255,255,255,0.04)', borderTopLeftRadius: '10px', backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.02), rgba(255,255,255,0.04))' });
    const grandparent = mk('div', {}, rect(426, 45, 1487, 1028), { borderTopLeftRadius: '10px' });
    const parent = mk('div', {}, rect(426, 45, 1487, 1028), {});
    const convView = mk('div', { 'data-testid': 'conversation-view' }, rect(426, 45, 1487, 1028), { backgroundImage: 'radial-gradient(68% 220px at 26% -30px, rgba(15,98,254,0.042), transparent 72%), radial-gradient(58% 240px at 82% 96%, rgba(80,140,220,0.032), transparent 74%)' });
    const innerRimWrap = mk('div', {}, rect(426, 45, 1487, 1028), { borderLeftWidth: '1px', borderLeftStyle: 'solid', borderLeftColor: 'rgba(255,255,255,0.03)', borderTopLeftRadius: '10px' });
    const svgRimOverlay = mk('div', {}, rect(425, 44, 1489, 1030), { pointerEvents: 'none', position: 'absolute', borderTopLeftRadius: '10px', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.03)' });
    const floatingMenu = mk('div', { role: 'menu', class: 'surface-opaque' }, rect(500, 100, 260, 320), { borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: 'rgba(255,255,255,0.12)', borderTopLeftRadius: '10px' });
    const composer = mk('div', { class: 'surface-composer-card', 'data-testid': 'agent-input-box' }, rect(500, 900, 800, 120), { borderTopLeftRadius: '12px' });

    body.appendChild(outerOpaque);
    outerOpaque.appendChild(grandparent);
    grandparent.appendChild(parent);
    grandparent.appendChild(svgRimOverlay);
    parent.appendChild(convView);
    convView.appendChild(innerRimWrap);
    innerRimWrap.appendChild(composer);
    body.appendChild(floatingMenu);

    const allNodes = [outerOpaque, grandparent, parent, convView, innerRimWrap, svgRimOverlay, floatingMenu, composer];
    const matchesSel = (el, sel) => sel.split(',').some((raw) => {
      const s = raw.trim();
      if (!s) return false;
      if (s.startsWith('[') && s.endsWith(']')) {
        const inner = s.slice(1, -1);
        const eq = inner.indexOf('=');
        if (eq < 0) return el.getAttribute(inner) !== null;
        return el.getAttribute(inner.slice(0, eq)) === inner.slice(eq + 1).replace(/^"|"$/g, '');
      }
      if (s.startsWith('.')) return (el.getAttribute('class') || '').split(/\s+/).includes(s.slice(1));
      return (el.tagName || '').toLowerCase() === s.toLowerCase();
    });
    for (const el of allNodes) {
      el.closest = (sel) => {
        for (let c = el; c; c = c.parentElement) if (matchesSel(c, sel)) return c;
        return null;
      };
      el.querySelector = () => null;
    }
    const fakeDoc = {
      documentElement: mk('html'),
      body,
      querySelectorAll: (sel) => allNodes.filter((el) => matchesSel(el, sel)),
      querySelector: (sel) => allNodes.find((el) => matchesSel(el, sel)) ?? null,
      elementsFromPoint: (x, y) => {
        if (x >= 424 && x <= 430 && y >= 44 && y <= 1074) return [innerRimWrap, convView, parent, grandparent, outerOpaque, floatingMenu, composer, body];
        return [body];
      },
    };
    const fakeWin = {
      innerWidth: 1920,
      innerHeight: 1080,
      getComputedStyle: (el, pseudo) => {
        if (pseudo) return { content: 'none' };
        return {
          borderTopLeftRadius: '0px', borderTopRightRadius: '0px', borderBottomLeftRadius: '0px', borderBottomRightRadius: '0px',
          borderTopWidth: '0px', borderTopStyle: 'none', borderTopColor: 'rgba(0, 0, 0, 0)',
          borderRightWidth: '0px', borderRightStyle: 'none', borderRightColor: 'rgba(0, 0, 0, 0)',
          borderBottomWidth: '0px', borderBottomStyle: 'none', borderBottomColor: 'rgba(0, 0, 0, 0)',
          borderLeftWidth: '0px', borderLeftStyle: 'none', borderLeftColor: 'rgba(0, 0, 0, 0)',
          borderImageSource: 'none', boxShadow: 'none', outlineStyle: 'none', outlineWidth: '0px', outlineColor: 'rgba(0, 0, 0, 0)',
          backgroundImage: 'none', backgroundColor: 'rgba(0, 0, 0, 0)', pointerEvents: 'auto', position: 'static', filter: 'none',
          ...(el._styles || {}),
        };
      },
    };

    flatSeamMod.syncFlatShellSeamMarkers(fakeDoc, fakeWin, true);
    assert.equal(outerOpaque.getAttribute('data-oasis-flat-shell'), '1');
    assert.equal(outerOpaque.getAttribute('data-oasis-flat-bg'), '1', 'gradient bezel wrapper tagged for bg-image reset');
    assert.equal(grandparent.getAttribute('data-oasis-flat-shell'), '1');
    assert.equal(convView.getAttribute('data-oasis-flat-shell'), '1');
    assert.equal(convView.getAttribute('data-oasis-flat-bg'), null, 'Oasis ambientWash radial-gradient preserved');
    assert.equal(innerRimWrap.getAttribute('data-oasis-flat-shell'), '1', 'inner pane wrapper detected via elementsFromPoint');
    assert.equal(svgRimOverlay.getAttribute('data-oasis-flat-rim'), '1', 'pointer-events:none overlay detected via child scan');
    assert.equal(floatingMenu.getAttribute('data-oasis-flat-shell'), null, 'floating menu untouched');
    assert.equal(composer.getAttribute('data-oasis-flat-shell'), null, 'composer card untouched');

    // Pass 2 after CSS zeroes borders/radius must keep existing shell/rim tags sticky (zero oscillation)
    innerRimWrap._styles = {};
    svgRimOverlay._styles = { pointerEvents: 'none', position: 'absolute' };
    outerOpaque._styles = {};
    flatSeamMod.syncFlatShellSeamMarkers(fakeDoc, fakeWin, true);
    assert.equal(innerRimWrap.getAttribute('data-oasis-flat-shell'), '1');
    assert.equal(svgRimOverlay.getAttribute('data-oasis-flat-rim'), '1');
    assert.equal(outerOpaque.getAttribute('data-oasis-flat-bg'), '1');

    // clearThemeFromDocument & disabled sync strip all flat markers cleanly
    themeEngine.clearThemeFromDocument(fakeDoc);
    for (const el of allNodes) {
      assert.equal(el.getAttribute('data-oasis-flat-shell'), null);
      assert.equal(el.getAttribute('data-oasis-flat-bg'), null);
      assert.equal(el.getAttribute('data-oasis-flat-rim'), null);
    }
  });

  it('Flat seam markers never strip full-height AI/Markdown blockquote rails, pre blocks, tables, or artifact descendants while still stripping outer host shells', async () => {
    const [flatSeamMod, themeEngine] = await Promise.all([
      loadWorkspaceModule('stage-ui', 'modules/flat-shell-seam'),
      loadWorkspaceModule('theme-engine', 'index'),
    ]);
    const paneRect = { left: 420, top: 40, right: 1500, bottom: 1060, width: 1080, height: 1020 };
    const mk = (tag, attrs = {}, styles = {}, rect = paneRect) => {
      const map = new Map(Object.entries(attrs));
      return {
        tagName: tag.toUpperCase(),
        parentElement: null,
        children: [],
        textContent: '',
        _styles: styles,
        getAttribute: (k) => (map.has(k) ? map.get(k) : null),
        setAttribute: (k, v) => map.set(k, String(v)),
        removeAttribute: (k) => map.delete(k),
        getBoundingClientRect: () => rect,
      };
    };
    const append = (p, c) => { c.parentElement = p; p.children.push(c); return c; };

    const body = mk('body');
    const outerHostShell = append(body, mk('div', { class: 'surface-opaque' }, {
      backgroundImage: 'linear-gradient(180deg, rgba(16,20,30,0.9), rgba(10,12,18,0.95))',
      borderTopLeftRadius: '14px',
    }));
    const convView = append(outerHostShell, mk('div', { 'data-testid': 'conversation-view' }, { overflowY: 'auto' }));
    const scrollWrap = append(convView, mk('div', {}, { overflowY: 'auto' }));
    const plannerResp = append(scrollWrap, mk('div', { 'data-testid': 'planner-response-text' }));
    const longBlockquote = append(plannerResp, mk('blockquote', {}, {
      backgroundImage: 'linear-gradient(180deg, color-mix(in srgb, var(--primary) 88%, transparent) 0%, transparent 100%)',
      borderTopRightRadius: '7px',
    }));
    longBlockquote.textContent = 'Long quoted section spanning more than one viewport height';
    const longPre = append(plannerResp, mk('pre', {}, {
      backgroundImage: 'linear-gradient(180deg, rgba(20,24,32,0.8), rgba(20,24,32,0.8))',
      borderTopLeftRadius: '8px',
    }));
    longPre.textContent = 'const x = 1;';
    const quoteOverlay = append(plannerResp, mk('div', {}, { pointerEvents: 'none', position: 'absolute', backgroundColor: 'rgba(100,140,255,0.2)' }));
    const agentResp = append(scrollWrap, mk('div', { 'data-testid': 'agent-response' }));
    const longTable = append(agentResp, mk('table', {}, { borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: 'rgba(255,255,255,0.1)' }));
    const proseBox = append(scrollWrap, mk('div', { class: 'prose' }));
    const proseMain = append(proseBox, mk('main', {}, { backgroundImage: 'linear-gradient(90deg, #111, #222)' }));
    const artView = append(outerHostShell, mk('div', { 'data-testid': 'artifact-view' }));
    const artInnerQuote = append(artView, mk('div', {}, { backgroundImage: 'linear-gradient(180deg, #48f, #24c)' }));

    const allNodes = [outerHostShell, convView, scrollWrap, plannerResp, longBlockquote, longPre, quoteOverlay, agentResp, longTable, proseBox, proseMain, artView, artInnerQuote];
    const matchesAtom = (el, raw) => {
      const s = raw.trim();
      if (!s) return false;
      if (s.startsWith('[') && s.endsWith(']')) {
        const inner = s.slice(1, -1);
        const eq = inner.indexOf('=');
        if (eq < 0) return el.getAttribute(inner) !== null;
        return el.getAttribute(inner.slice(0, eq)) === inner.slice(eq + 1).replace(/^"|"$/g, '');
      }
      if (s.startsWith('.')) return (el.getAttribute('class') || '').split(/\s+/).includes(s.slice(1));
      return (el.tagName || '').toLowerCase() === s.toLowerCase();
    };
    const matchesSel = (el, sel) => sel.split(',').some((s) => matchesAtom(el, s));
    const walkDesc = (root, out = []) => {
      for (const ch of root.children) { out.push(ch); walkDesc(ch, out); }
      return out;
    };
    for (const el of allNodes) {
      el.closest = (sel) => {
        for (let c = el; c; c = c.parentElement) if (matchesSel(c, sel)) return c;
        return null;
      };
      el.querySelectorAll = (sel) => walkDesc(el).filter((d) => matchesSel(d, sel));
      el.querySelector = (sel) => walkDesc(el).find((d) => matchesSel(d, sel)) ?? null;
    }

    const fakeDoc = {
      documentElement: mk('html'),
      body,
      querySelectorAll: (sel) => allNodes.filter((el) => matchesSel(el, sel)),
      querySelector: (sel) => allNodes.find((el) => matchesSel(el, sel)) ?? null,
      elementsFromPoint: () => [longBlockquote, longPre, quoteOverlay, longTable, proseMain, artInnerQuote, plannerResp, agentResp, convView, outerHostShell, body],
    };
    const fakeWin = {
      innerWidth: 1920,
      innerHeight: 1080,
      getComputedStyle: (el, pseudo) => (pseudo ? { content: 'none' } : {
        borderTopLeftRadius: '0px', borderTopRightRadius: '0px', borderBottomLeftRadius: '0px', borderBottomRightRadius: '0px',
        borderTopWidth: '0px', borderTopStyle: 'none', borderTopColor: 'rgba(0, 0, 0, 0)',
        borderRightWidth: '0px', borderRightStyle: 'none', borderRightColor: 'rgba(0, 0, 0, 0)',
        borderBottomWidth: '0px', borderBottomStyle: 'none', borderBottomColor: 'rgba(0, 0, 0, 0)',
        borderLeftWidth: '0px', borderLeftStyle: 'none', borderLeftColor: 'rgba(0, 0, 0, 0)',
        borderImageSource: 'none', boxShadow: 'none', outlineStyle: 'none', outlineWidth: '0px', outlineColor: 'rgba(0, 0, 0, 0)',
        backgroundImage: 'none', backgroundColor: 'rgba(0, 0, 0, 0)', pointerEvents: 'auto', position: 'static', filter: 'none', overflowY: 'visible',
        ...(el._styles || {}),
      }),
    };

    flatSeamMod.syncFlatShellSeamMarkers(fakeDoc, fakeWin, true);
    for (const protectedEl of [plannerResp, longBlockquote, longPre, quoteOverlay, agentResp, longTable, proseBox, proseMain, artInnerQuote]) {
      assert.equal(protectedEl.getAttribute('data-oasis-flat-shell'), null, `${protectedEl.tagName} must never receive flat-shell`);
      assert.equal(protectedEl.getAttribute('data-oasis-flat-bg'), null, `${protectedEl.tagName} must never receive flat-bg`);
      assert.equal(protectedEl.getAttribute('data-oasis-flat-rim'), null, `${protectedEl.tagName} must never receive flat-rim`);
    }
    assert.equal(outerHostShell.getAttribute('data-oasis-flat-shell'), '1', 'outer host shell still stripped');
    assert.equal(outerHostShell.getAttribute('data-oasis-flat-bg'), '1', 'outer host gradient bezel still stripped');

    // findConversationScrollViewports remains unaffected and still resolves the conversation viewport
    const viewports = flatSeamMod.findConversationScrollViewports(fakeDoc, fakeWin);
    assert.ok(viewports.includes(convView), 'findConversationScrollViewports still finds conversation scroll viewport');

    // Defense-in-depth CSS excludes blockquote/pre/table/response containers from flat-bg and flat-shell overrides
    const flatCss = themeEngine.compileThemeCss(themeEngine.generateThemeTokens(themeEngine.getThemePreset('atelier').seed), { flatBorderless: true });
    assert.ok(flatCss.includes('[data-oasis-flat-bg="1"]:not(.agy-sheet):not([data-testid="conversation-view"]):not(blockquote):not(pre):not(table):not([data-testid="planner-response-text"]):not([data-testid="agent-response"])'));
    assert.ok(flatCss.includes('[data-oasis-flat-shell="1"]:not(.agy-sheet):not([data-testid="conversation-view"]):not(blockquote):not(pre):not(table):not([data-testid="planner-response-text"]):not([data-testid="agent-response"])'));
  });
});
