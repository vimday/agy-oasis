import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [themeEngine, sensory, i18n, protocol, stageActions, sceneArtMod, usageStylesMod, updateLabelsMod, powerLabelsMod] = await Promise.all([
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('stage-ui', 'modules/command-palette-actions'),
  loadWorkspaceModule('studio-ui', 'components/scene-art'),
  loadWorkspaceModule('studio-ui', 'styles-usage'),
  loadWorkspaceModule('studio-ui', 'components/update-labels'),
  loadWorkspaceModule('studio-ui', 'components/power-labels'),
]);

const studio = await loadStudio();

function createMockCanvas2d() {
  let roundRectCalls = 0;
  let clipCalls = 0;
  let drawCalls = 0;
  const grad = { addColorStop() {} };
  const ctx = {
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, setLineDash() {},
    arc() { drawCalls++; }, ellipse() { drawCalls++; }, stroke() { drawCalls++; }, fill() { drawCalls++; },
    fillRect() { drawCalls++; }, fillText() { drawCalls++; }, clearRect() {},
    createLinearGradient() { return grad; }, createRadialGradient() { return grad; },
    roundRect() { roundRectCalls++; }, clip() { clipCalls++; },
  };
  return {
    ctx,
    stats: () => ({ roundRectCalls, clipCalls, drawCalls }),
  };
}

describe('Atelier Precision v1.1.0 regression suite', () => {
  it('redesigned sceneArt produces 3 unique clean SVG data URIs with zero 4-point AI sparkles and crisp geometry', () => {
    const uris = ['zen', 'studio', 'stage'].map((scene) => [scene, sceneArtMod.sceneArt(scene)]);
    assert.equal(new Set(uris.map(([, uri]) => uri)).size, 3);
    // Repeated lookup returns cached string
    assert.equal(sceneArtMod.sceneArt('zen'), uris[0][1]);

    const decoded = Object.fromEntries(uris.map(([scene, uri]) => {
      assert.match(uri, /^data:image\/svg\+xml;charset=utf-8,/);
      const svg = decodeURIComponent(uri.slice('data:image/svg+xml;charset=utf-8,'.length));
      assert.match(svg, /^<svg\b[^>]*viewBox="0 0 320 150"[^>]*>/);
      assert.ok(svg.endsWith('</svg>'));
      // Zero 4-point AI sparkles (diamond quadratic star glyphs) and zero polygon clipart
      assert.doesNotMatch(svg, /\bq\s*-?\d/i, `${scene} SVG must not contain 4-point sparkle quadratic curves`);
      assert.doesNotMatch(svg, /<polygon\b/i, `${scene} SVG must not contain polygon clipart`);
      assert.ok(svg.length < 6144, `${scene} SVG should remain lean (<6 KB), got ${svg.length}`);
      return [scene, svg];
    }));
    const sceneArtSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/scene-art.ts'), 'utf8');
    assert.ok(Buffer.byteLength(sceneArtSrc, 'utf8') < 6500, 'scene-art.ts source stays compact');

    // Architectural geometry checks
    assert.ok((decoded.zen.match(/<circle\b/g)?.length ?? 0) >= 4, 'zen renders concentric breath rings');
    assert.match(decoded.studio, /<path\b[^>]*d="[^"]*C\d/, 'studio renders smooth cubic telemetry wave');
    assert.ok((decoded.stage.match(/<rect\b/g)?.length ?? 0) >= 20, 'stage renders orthographic rectilinear keys & bars');

    // Preserve SCENE_PICKER_STYLES contract
    assert.ok(studio.SCENE_PICKER_STYLES.includes('background: var(--oasis-accent)'));
    assert.ok(!studio.SCENE_PICKER_STYLES.includes('#10b981'));
  });

  it('AreaSparkline renders non-squashed point indicator outside preserveAspectRatio="none" SVG and smooth cubic curve', (t) => {
    const cleanup = installDocument();
    const root = new TestElement('div');
    const now = Date.now();
    const snap = {
      ...studio.createDefaultSnapshot(),
      language: 'en',
      hostAppearance: { isDark: true },
      requests: [
        { id: 'r1', model: 'm1', ts: now - 3000, source: 'app', inputTokens: 100, cacheReadTokens: 50, outputTokens: 30, costUsd: 0.01, anomalies: [], tps: 42, ttftMs: 180 },
        { id: 'r2', model: 'm1', ts: now - 2000, source: 'app', inputTokens: 100, cacheReadTokens: 150, outputTokens: 40, costUsd: 0.02, anomalies: [], tps: 68, ttftMs: 140 },
        { id: 'r3', model: 'm1', ts: now - 1000, source: 'app', inputTokens: 100, cacheReadTokens: 300, outputTokens: 50, costUsd: 0.03, anomalies: [], tps: 91, ttftMs: 110 },
      ],
    };
    studio.render(studio.h(studio.OasisApp, { layoutMode: 'full', initialSection: 'stats', transport: {}, externalSnapshot: snap }), root);
    t.after(() => { studio.render(null, root); cleanup(); });

    const wraps = root.all((el) => el.getAttribute('class') === 'oasis-spark-wrap');
    assert.equal(wraps.length, 3, 'renders cache, speed, and TTFT AreaSparklines');
    for (const wrap of wraps) {
      const svg = wrap.all((el) => el.tagName === 'svg')[0];
      assert.ok(svg, 'sparkline contains svg');
      assert.equal(svg.getAttribute('preserveAspectRatio'), 'none');
      assert.equal(svg.all((el) => el.tagName === 'circle').length, 0, 'must never place <circle> inside preserveAspectRatio="none" SVG');

      const strokePaths = svg.all((el) => el.tagName === 'path' && el.getAttribute('fill') === 'none');
      assert.ok(strokePaths.length >= 1, 'renders stroked sparkline curve');
      assert.match(strokePaths[0].getAttribute('d') ?? '', /\bC-?\d/, 'uses smooth cubic Bézier segments');
      assert.equal(strokePaths[0].getAttribute('vector-effect'), 'non-scaling-stroke');

      const cursor = wrap.by('class', 'oasis-spark-cursor');
      assert.ok(cursor, 'renders circular CSS cursor overlay outside SVG');
      assert.match(String(cursor.style.left ?? cursor.style.getPropertyValue('left')), /%$/);
      assert.match(String(cursor.style.top ?? cursor.style.getPropertyValue('top')), /%$/);
    }
  });

  it('styles-usage.ts Level-0 heatmap cell does not equal --oasis-s1 and keeps inset visibility', () => {
    const css = usageStylesMod.USAGE_STYLES;
    const match = css.match(/\.oasis-heat-cell\[data-level="0"\]\s*\{([^}]*)\}/);
    assert.ok(match, 'Level-0 heatmap rule must exist');
    const body = match[1];
    assert.doesNotMatch(body, /background\s*:\s*var\(--oasis-s1\)\s*;/, 'Level-0 heatmap cell must not equal --oasis-s1');
    assert.match(body, /background\s*:\s*color-mix\(/, 'Level-0 heatmap cell uses visible color-mix contrast tint');
    assert.match(body, /box-shadow\s*:\s*inset\b/, 'Level-0 heatmap cell includes hairline inset border');
  });

  it('all 4 new OKLCH themes (porcelain, matcha, carbon, verdigris) pass WCAG contrast, slider-stop alignment, and Grand Piano palettes', () => {
    const newThemes = [
      { id: 'porcelain', mode: 'light', beam: 'porcelain-cobalt' },
      { id: 'matcha', mode: 'light', beam: 'matcha-studio' },
      { id: 'carbon', mode: 'dark', beam: 'carbon-vermilion' },
      { id: 'verdigris', mode: 'dark', beam: 'verdigris-copper' },
    ];
    const sliderStops = [
      ['accentHue', 1],
      ['accentChroma', 0.001],
      ['baseL', 0.001],
      ['contrast', 0.01],
    ];

    for (const { id, mode, beam } of newThemes) {
      assert.equal(protocol.ThemePresetIdSchema.safeParse(id).success, true, `${id} in protocol schema`);
      const preset = themeEngine.getThemePreset(id);
      assert.equal(preset.id, id);
      assert.equal(preset.mode, mode);
      assert.equal(preset.beamPaletteId, beam);

      const tokens = themeEngine.generatePresetTokens(id);
      const fgOnS1 = themeEngine.contrastRatio(tokens.inks.foreground, tokens.surfaces.s1);
      const primaryOnS1 = themeEngine.contrastRatio(tokens.accent.primary, tokens.surfaces.s1);
      const primaryBtn = themeEngine.contrastRatio(tokens.accent.primaryForeground, tokens.accent.primary);
      assert.ok(fgOnS1 >= 7.0, `${id}: fg/s1 ${fgOnS1.toFixed(2)} < 7.0`);
      assert.ok(primaryOnS1 >= 4.5, `${id}: primary/s1 ${primaryOnS1.toFixed(2)} < 4.5`);
      assert.ok(primaryBtn >= 4.5, `${id}: primaryFg/primary ${primaryBtn.toFixed(2)} < 4.5`);

      for (const [field, step] of sliderStops) {
        const val = preset.seed[field];
        const ratio = val / step;
        assert.ok(Math.abs(ratio - Math.round(ratio)) < 1e-6, `${id}.${field}=${val} not aligned to step ${step}`);
      }

      // Grand Piano palette entry + polarity-aware resolution
      assert.ok(sensory.PIANO_PALETTES[id], `${id} missing from PIANO_PALETTES`);
      assert.equal(sensory.resolvePianoPalette(id, mode === 'dark'), sensory.PIANO_PALETTES[id]);
    }
  });

  it('all 3 new visualizers (caustic, kintsugi, murmur) pass dark/light draw, zero roundRect/clip, pointer chime midi >= 48, hooks, 0fps settle <= 700ms, and search wiring', () => {
    assert.ok(sensory.SETTLE_IDLE_MS <= 700, `SETTLE_IDLE_MS (${sensory.SETTLE_IDLE_MS}) must be <= 700ms`);
    const physics = new sensory.PianoPhysicsEngine();
    const expected = [
      { id: 'caustic', action: 'focus', bonusOffset: 12, terms: ['caustic', '焦散'] },
      { id: 'kintsugi', action: 'mend', bonusOffset: 7, terms: ['kintsugi', '金缮'] },
      { id: 'murmur', action: 'vortex', bonusOffset: 14, terms: ['murmur', '椋鸟'] },
    ];

    const enI18n = i18n.createOasisI18n('en');
    const enT = (k) => enI18n.tOasis(k);
    const config = protocol.createDefaultOasisConfig('studio');
    const paletteCtx = {
      getState: () => ({ config }),
      t: enT,
      doc: { documentElement: { lang: 'en' } },
      patchConfig() {},
    };
    const paletteItems = stageActions.buildCommandPaletteItems(paletteCtx, []);

    for (const { id, action, bonusOffset, terms } of expected) {
      assert.equal(protocol.PianoModeSchema.safeParse(id).success, true, `${id} in PianoModeSchema`);
      assert.ok(sensory.EXTRA_STAGE_IDS.includes(id), `${id} in EXTRA_STAGE_IDS`);
      assert.equal(sensory.isExtraStageMode(id), true);

      const stage = physics.extras[id];
      assert.equal(stage.height, 56);

      // Rest draw before activity
      const mock = createMockCanvas2d();
      stage.reset();
      stage.draw(mock.ctx, 520, 56, 20, true, '#79DFBE');
      stage.draw(mock.ctx, 520, 56, 20, false, '#2864B4');
      assert.ok(mock.stats().drawCalls > 0, `${id} draws cleanly at rest`);

      // Key, space, backspace, send pulses
      physics.applyPulse({ kind: 'key', xRatio: 0.25, midi: 64, intensity: 0.85 }, id, 1000, 0.25);
      physics.applyPulse({ kind: 'key', special: 'space', xRatio: 0.5, midi: 67, intensity: 0.8 }, id, 1020, 0.5);
      physics.applyPulse({ kind: 'key', special: 'backspace', xRatio: 0.4, midi: 60, intensity: 0.7 }, id, 1040, 0.4);
      physics.applyPulse({ kind: 'send', xRatio: 0.72, midi: 72, intensity: 1.0 }, id, 1060, 0.72);

      // Pointer chime
      const hit = stage.triggerPointer(0.55, 1080);
      assert.equal(hit.action, action);
      assert.ok(typeof hit.midi === 'number' && hit.midi >= 48, `${id} pointer midi >= 48`);
      assert.equal(hit.bonusMidi, hit.midi + bonusOffset);

      // AI working + hook event reactions
      stage.setAiWorking(true, 'working');
      stage.triggerHookEvent('reading', 'read_file', 1100);
      stage.triggerHookEvent('error', 'run_command', 1120);
      stage.triggerHookEvent('happy', 'done', 1140);
      const activeStep = physics.step(28, id, 1168);
      assert.equal(activeStep.settled, false, `${id} stays active while AI working`);

      // Active dark + light draws with zero roundRect/clip
      stage.draw(mock.ctx, 520, 56, 20, true, '#F97316');
      stage.draw(mock.ctx, 520, 56, 20, false, '#2563EB');
      assert.equal(mock.stats().roundRectCalls, 0, `${id} must never call roundRect`);
      assert.equal(mock.stats().clipCalls, 0, `${id} must never call clip`);

      // Idle settle within <= 700ms
      stage.setAiWorking(false);
      const settled = physics.step(28, id, 1168 + 700);
      assert.equal(settled.settled, true, `${id} must settle to 0fps within <= 700ms`);

      // Navigation & Command Palette searchability in EN + ZH
      for (const term of terms) {
        assert.ok(studio.findPages(term, enT).some((p) => p.id === 'stage'), `Studio search finds stage for "${term}"`);
        const matches = stageActions.paletteResults(paletteItems, term, [], '');
        assert.ok(matches.some((m) => m.id === 'vis:' + id), `Command Palette finds vis:${id} for "${term}"`);
      }
    }
  });

  it('has zero English fallback leaks in update-labels.ts, zero dead id/it keys in power-labels.ts, and full 13-locale v1.1.0 i18n parity', () => {
    const updateSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/update-labels.ts'), 'utf8');
    const powerSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/power-labels.ts'), 'utf8');

    assert.doesNotMatch(updateSrc, /\.\.\.EN\b/, 'update-labels.ts must not use ...EN fallback spreads');
    assert.doesNotMatch(powerSrc, /^\s*(?:['"]?(?:id|it)['"]?)\s*:/m, 'power-labels.ts must not contain dead id/it locale keys');

    const enUpdate = updateLabelsMod.getUpdateUiLabels('en');
    const strictlyTranslatedKeys = [
      'checking', 'upToDate', 'updateAvailable', 'installNow', 'downloading',
      'verifying', 'installing', 'restarting', 'updated', 'releaseNotes',
      'checkFailed', 'installFailed', 'manualHint',
    ];
    for (const locale of i18n.SUPPORTED_LOCALES) {
      const labels = updateLabelsMod.getUpdateUiLabels(locale);
      const power = powerLabelsMod.getPowerDiagLabels(locale);
      for (const key of Object.keys(enUpdate)) {
        assert.ok(labels[key]?.trim().length > 0, `update-labels ${locale}.${key} missing`);
      }
      for (const key of Object.keys(power)) {
        assert.ok(power[key]?.trim().length > 0, `power-labels ${locale}.${key} missing`);
      }
      if (locale !== 'en') {
        for (const key of strictlyTranslatedKeys) {
          assert.notEqual(labels[key], enUpdate[key], `update-labels ${locale}.${key} leaked English fallback`);
        }
      }

      // Verify all 7 new v1.1.0 keys in every locale catalog
      const catalog = i18n.getMessageCatalog(locale).oasis;
      for (const key of [
        'oasis.theme.porcelain', 'oasis.theme.matcha', 'oasis.theme.carbon', 'oasis.theme.verdigris',
        'oasis.stage.caustic', 'oasis.stage.kintsugi', 'oasis.stage.murmur',
      ]) {
        assert.ok(catalog[key]?.trim().length > 0, `${locale} missing ${key}`);
        assert.notEqual(catalog[key], key);
      }
      if (locale !== 'en') {
        const enCatalog = i18n.getMessageCatalog('en').oasis;
        for (const stageKey of ['oasis.stage.caustic', 'oasis.stage.kintsugi', 'oasis.stage.murmur']) {
          assert.notEqual(catalog[stageKey], enCatalog[stageKey], `${locale}.${stageKey} leaked English fallback`);
        }
      }
    }
  });
});
