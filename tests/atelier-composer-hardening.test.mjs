import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const [protocol, themeEngine, sensory, stageUi, footerViews, hostBridge, cdpReload, i18n] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('stage-ui'),
  loadWorkspaceModule('stage-ui', 'modules/footer-hud-views'),
  loadWorkspaceModule('host-bridge'),
  loadWorkspaceModule('host-bridge', 'cdp-reload'),
  loadWorkspaceModule('i18n'),
]);

describe('Composer stability hardening & Atelier flagship dual-polarity theme', () => {
  it('ignores subframe Runtime.executionContextCreated while still reloading main frame', async () => {
    const handlers = new Set();
    const fakeSession = {
      onEvent(fn) { handlers.add(fn); return () => handlers.delete(fn); },
      onClose() { return () => {}; },
    };
    let mainFrameId = null; // The initial Page.getFrameTree probe may time out.
    let reloads = 0;
    const unbind = cdpReload.bindTargetSessionEvents({
      session: fakeSession,
      targetId: 'hub-1',
      kind: 'hub',
      origin: 'http://127.0.0.1:4100',
      bindingName: '__agyOasisHost',
      debounceMs: 10,
      getMainFrameId: () => mainFrameId,
      onMainFrameId: (id) => { mainFrameId = id; },
      isStale: () => false,
      isCurrentAttached: () => true,
      onBindingCall() {},
      onReload: async () => { reloads += 1; },
      onSessionClosed() {},
    });
    const context = (frameId) => {
      for (const h of handlers) {
        h({ method: 'Runtime.executionContextCreated', params: { context: { auxData: { isDefault: true, type: 'default', frameId } } } });
      }
    };
    try {
      context('sidecar');
      for (const h of handlers) {
        h({ method: 'Page.frameNavigated', params: { frame: { id: 'sidecar', parentId: 'main-frame-1' } } });
      }
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(reloads, 0, 'Sidecar must not reload a Hub with an unknown main frame');
      for (const h of handlers) {
        h({ method: 'Page.frameNavigated', params: { frame: { id: 'main-frame-1' } } });
      }
      assert.equal(mainFrameId, 'main-frame-1');
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(reloads, 1, 'A top-level navigation must recover even after a probe timeout');
      context('sidecar');
      context(undefined);
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(reloads, 1, 'Child and unidentified contexts must not reload the Hub');

      context(mainFrameId);
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(reloads, 2, 'Main-frame context creation must trigger Hub reload');
    } finally {
      unbind();
    }
  });

  it('probeClosureScope with allowDebuggerPause=false never enables V8 Debugger or calls createFileRoute', async () => {
    const sent = [];
    const client = {
      async send(method, params) {
        sent.push({ method, params });
        if (method === 'Runtime.evaluate' && String(params?.expression || '').includes('hasCreateFileRoute')) {
          return { result: { value: { anchorKind: 'createFileRoute', hasCreateFileRoute: true, clientVersion: '2.0.0' } } };
        }
        return { result: {} };
      },
      onEvent() { return () => {}; },
    };
    const res = await hostBridge.probeClosureScope(client, { origin: 'http://127.0.0.1:4100', allowDebuggerPause: false });
    assert.equal(res.mode, 'degraded-sidecar-only');
    assert.equal(sent.some((c) => c.method === 'Debugger.enable'), false, 'Must never call Debugger.enable on passive attach');
    assert.equal(sent.some((c) => String(c.params?.expression || '').includes('__oasis_scope_probe')), false, 'Must never invoke createFileRoute probe');
  });

  it('measureToolbarFreeSlot accurately measures free horizontal gap including flex-1 left wrapper', () => {
    const mkRect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
    const permBtn = { getBoundingClientRect: () => mkRect(600, 500, 90, 28) };
    const leftBtn1 = { getBoundingClientRect: () => mkRect(108, 502, 28, 24) };
    const leftBtn2 = { getBoundingClientRect: () => mkRect(142, 502, 130, 24) };
    const rightGroup = {
      parentElement: null,
      children: [permBtn],
      childElementCount: 1,
      textContent: 'Turbo',
      getBoundingClientRect: () => mkRect(600, 500, 140, 28),
    };
    permBtn.parentElement = rightGroup;
    const leftStretchGroup = {
      parentElement: null,
      children: [leftBtn1, leftBtn2],
      childElementCount: 2,
      textContent: '+ Gemini',
      getBoundingClientRect: () => mkRect(104, 500, 496, 28),
      querySelectorAll: () => [leftBtn1, leftBtn2],
    };
    const toolbar = {
      children: [leftStretchGroup, rightGroup],
      getBoundingClientRect: () => mkRect(100, 498, 650, 32),
      querySelector: (sel) => (sel.includes('permissions-selector-trigger') ? permBtn : null),
    };
    rightGroup.parentElement = toolbar;
    leftStretchGroup.parentElement = toolbar;

    const slot = stageUi.measureToolbarFreeSlot(toolbar);
    assert.ok(slot);
    assert.equal(slot.toolbarW, 650);
    assert.equal(slot.left, 280); // leftBtn2.right (272) + 8
    assert.equal(slot.width, 314); // (600 - 6) - 280
    assert.equal(slot.height, 32);

    const layout = footerViews.resolveFooterHudLayout({
      toolbarW: 650, availW: slot.width, hasCtx: true, hasCache: true, hasQuota5h: true, hasQuota7d: true,
      hasSpeed: true, hasMarket: true, hasMarketDelta: true, hasCompact: false, hasExport: false, hasSubagent: false,
    });
    assert.ok(layout.density === 'normal' || layout.density === 'compact');
  });

  it('Atelier flagship preset is default, adaptive dual-polarity Light/Dark, passes WCAG AAA/AA, and harmonizes Piano, Ring, Beam, CSS & 13 locales', () => {
    const cfg = protocol.createDefaultOasisConfig('studio');
    assert.equal(cfg.theme.preset, 'atelier');
    assert.equal(cfg.theme.applyToHost, false);
    assert.equal(cfg.theme.params.mode, 'auto');

    const preset = themeEngine.getThemePreset('atelier');
    assert.equal(preset.adaptive, true);
    assert.ok(preset.seeds?.light && preset.seeds?.dark);
    const meta = themeEngine.getPresetMeta('atelier');
    assert.equal(meta.adaptive, true);
    assert.ok(meta.previewDark?.s1);

    const lightSeed = themeEngine.seedFromOklchParams(cfg.theme.params, { presetId: 'atelier', systemMode: 'light' });
    const darkSeed = themeEngine.seedFromOklchParams(cfg.theme.params, { presetId: 'atelier', systemMode: 'dark' });
    assert.equal(lightSeed.mode, 'light');
    assert.equal(darkSeed.mode, 'dark');
    assert.equal(lightSeed.surfaceHue, 80);
    assert.equal(darkSeed.surfaceHue, 266);

    for (const [label, seed] of [['light', lightSeed], ['dark', darkSeed]]) {
      const tokens = themeEngine.generateThemeTokens(seed);
      assert.ok(tokens.contrastReport.foregroundOnS1 >= 7.0, `atelier:${label} fg/s1 AAA`);
      assert.ok(tokens.contrastReport.sidebarOnS0 >= 7.0, `atelier:${label} sidebar/s0 AAA`);
      assert.ok(tokens.contrastReport.mutedOnS1 >= 4.5, `atelier:${label} muted/s1 AA`);
      assert.ok(tokens.contrastReport.primaryOnS1 >= 4.5, `atelier:${label} pri/s1 AA`);
      assert.ok(tokens.contrastReport.primaryForegroundOnPrimary >= 4.5, `atelier:${label} onPri AA`);
      // Unclipped sRGB primary pigment check (no channel crushed to 00)
      const rgb = themeEngine.parseHexColor(tokens.accent.primary);
      assert.ok(rgb.r > 0 && rgb.g > 0 && rgb.b > 0, `atelier:${label} primary ${tokens.accent.primary} must not clip RGB channels`);

      const css = themeEngine.compileThemeCss(tokens, { themeId: 'atelier' });
      assert.ok(css.includes('--oasis-theme-week:'), 'CSS must emit --oasis-theme-week');
      assert.ok(css.includes('--card:var(--oasis-s2)!important;'), 'CSS must unify --card to s2');
      assert.ok(css.includes('.surface-composer-card:focus-within'), 'CSS must style composer focus state');

      const ringStops = sensory.resolvePerimeterStops('atelier', label === 'dark', 32, tokens.accent.primary, 'idle', tokens.beamOrb.stops);
      assert.equal(ringStops.c1, tokens.beamOrb.stops[0]);
      assert.equal(ringStops.c2, tokens.beamOrb.stops[1]);

      const beamStops = sensory.resolveBeamColors('oasis', undefined, undefined, label === 'dark', [
        [0.4, 0.7, 0.8, 1], [0.5, 0.7, 0.9, 1],
      ]);
      assert.equal(beamStops[0][0], 0.4);
    }

    // Preserves user tuning delta across Light -> Dark polarity switch
    const tunedDark = themeEngine.seedFromOklchParams({ ...cfg.theme.params, accentHue: 244, contrast: 1.1 }, { presetId: 'atelier', systemMode: 'dark' });
    assert.equal(tunedDark.accentHue, 246);
    assert.equal(tunedDark.contrast, 1.1);

    // Anti-mud guard prevents warm light presets (mist) from turning muddy khaki in auto-dark
    const mistDark = themeEngine.seedFromOklchParams({ ...protocol.createDefaultOklchThemeParams(), ...themeEngine.PRESET_SEEDS.mist, mode: 'auto' }, { presetId: 'mist', systemMode: 'dark' });
    assert.equal(mistDark.mode, 'dark');
    assert.ok(mistDark.surfaceChroma <= 0.0055);
    assert.ok(mistDark.stepDeltaL >= 0.030);

    // Dual-polarity Grand Piano palettes & token harmonization preserve curated palette
    const lightPiano = sensory.resolvePianoPalette('atelier', false);
    const darkPiano = sensory.resolvePianoPalette('atelier', true);
    assert.notEqual(lightPiano.chassis, darkPiano.chassis);
    const darkTokens = themeEngine.generateThemeTokens(darkSeed);
    const harmonized = sensory.pianoPaletteFromThemeTokens(darkTokens.piano, true, 'atelier');
    assert.equal(harmonized.chassis, darkPiano.chassis);
    assert.equal(harmonized.hammerCore, darkPiano.hammerCore);

    // Sidebar beam oasis palette inherits --oasis-beam-0..3
    assert.ok(['--oasis-beam-0', '--oasis-beam-1', '--oasis-beam-2', '--oasis-beam-3'].every((v) => sensory.SIDEBAR_BEAM_PALETTES.oasis.some((s) => s.includes(v))));

    // All 13 locales include oasis.theme.atelier
    for (const locale of i18n.SUPPORTED_LOCALES) {
      const msg = i18n.getMessageCatalog(locale).oasis['oasis.theme.atelier'];
      assert.equal(typeof msg, 'string', `Missing oasis.theme.atelier in ${locale}`);
      assert.ok(msg.length > 0);
    }
  });
});
