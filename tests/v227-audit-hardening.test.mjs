import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';
import { loadWorkspaceModule } from './_helpers.mjs';

const ROOT = process.cwd();
const [protocol, themeEngine, sensory, shikiMod, i18n, codexMod, storeMod, nativePageMod, rpcPatchMod] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('stage-ui', 'modules/shiki-harmonizer'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('power-services', 'external-agents/codex-backend'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('stage-ui', 'modules/native-page-state'),
  loadWorkspaceModule('stage-ui', 'modules/stage-rpc-patches'),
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
    assert.ok(okArgs.includes('model_reasoning_effort="xhigh"'));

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
});
