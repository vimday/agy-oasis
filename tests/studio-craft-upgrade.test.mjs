import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [themeEngine, pianoMeta, usageStyles, pageStyles, fullStyles, controlStyles, sceneStyles, stageStyles, appearanceStyles, settingsStyles] = await Promise.all([
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('studio-ui', 'components/piano-playground-meta'),
  loadWorkspaceModule('studio-ui', 'styles-usage'),
  loadWorkspaceModule('studio-ui', 'styles-pages'),
  loadWorkspaceModule('studio-ui', 'styles-full'),
  loadWorkspaceModule('studio-ui', 'styles-controls'),
  loadWorkspaceModule('studio-ui', 'styles-scenes'),
  loadWorkspaceModule('studio-ui', 'styles-stage'),
  loadWorkspaceModule('studio-ui', 'styles-appearance'),
  loadWorkspaceModule('studio-ui', 'styles-settings'),
]);

const studio = await loadStudio();
const { h, render, OasisApp, createDefaultSnapshot, createOasisI18n, resolveStudioThemeState, presetPatch, STUDIO_STYLES } = studio;
const en = createOasisI18n('en');
const tr = (key) => en.tOasis(key);

let docRefCount = 0;
let restoreDoc = null;
function mountApp(t, initialSection, snapshotPatch = {}, transport = {}) {
  if (docRefCount++ === 0) restoreDoc = installDocument();
  const root = new TestElement('div');
  const snap = { ...createDefaultSnapshot(), language: 'en', hostAppearance: { isDark: true }, ...snapshotPatch };
  render(h(OasisApp, { layoutMode: 'full', initialSection, externalSnapshot: snap, transport }), root);
  t.after(() => {
    render(null, root);
    if (--docRefCount === 0 && restoreDoc) { restoreDoc(); restoreDoc = null; }
  });
  return root;
}

describe('Studio Craft Upgrade — 9 P0/P1 Proposals', () => {
  it('[P0 #1] PowerHealthSection renders canonical checkbox role="switch" + .oasis-switch-track inside label.oasis-pref-row', async (t) => {
    const writes = [];
    const root = mountApp(t, 'health', {
      health: { ...createDefaultSnapshot().health, autoRelaunchHost: false },
    }, {
      getDiagnostics: async () => ({ events: [], gauges: {}, capacity: 50, uptimeSec: 0 }),
      updateSettings: async (patch) => { writes.push(patch); return { ok: true }; },
    });

    const switches = root.all((el) => el.tagName === 'input' && el.getAttribute('role') === 'switch');
    assert.equal(switches.length, 1, 'auto-relaunch renders an <input type="checkbox" role="switch">');
    const input = switches[0];
    assert.equal(input.getAttribute('type'), 'checkbox');
    assert.equal(input.parentNode.getAttribute('class'), 'oasis-switch');
    assert.ok(input.parentNode.by('class', 'oasis-switch-track'), 'renders .oasis-switch-track');
    assert.equal(input.parentNode.parentNode.tagName, 'label');
    assert.equal(input.parentNode.parentNode.getAttribute('class'), 'oasis-pref-row');
    // Must not render an empty <button class="oasis-switch"> stub
    assert.equal(root.all((el) => el.tagName === 'button' && el.getAttribute('class') === 'oasis-switch').length, 0);

    input.checked = true;
    await input.fire('change');
    assert.deepEqual(writes, [{ autoRelaunchHost: true }]);
  });

  it('[P0 #2] all 42 OKLCH presets preserve non-inverted hover/track elevation, light s2 tint, bevel or flat chrome, crisp Studio radii, and harmonized --oasis-theme-week', () => {
    assert.equal(themeEngine.THEME_PRESETS.length, 42);
    for (const preset of themeEngine.THEME_PRESETS) {
      const tokens = themeEngine.generatePresetTokens(preset.id);
      const isDark = preset.mode === 'dark';

      // token-generator hoverSolid must never invert below card s2 on dark themes
      const lS2 = themeEngine.hexToOklch(tokens.surfaces.s2).l;
      const lS3 = themeEngine.hexToOklch(tokens.surfaces.s3).l;
      const lHover = themeEngine.hexToOklch(tokens.interactions.hoverSolid).l;
      if (isDark) {
        assert.ok(lHover > lS3, `${preset.id}: dark hoverSolid L=${lHover.toFixed(3)} must exceed s3 L=${lS3.toFixed(3)}`);
      } else {
        assert.ok(lHover < lS2 && lS2 - lHover < 0.075, `${preset.id}: light hoverSolid L=${lHover.toFixed(3)} smooth step below s2 L=${lS2.toFixed(3)}`);
      }

      const theme = { ...createDefaultSnapshot().theme, ...presetPatch(preset.id), applyToHost: true, enabled: true, radiusScale: 1.0 };
      const st = resolveStudioThemeState(theme, isDark);
      assert.equal(st.isDark, isDark);
      if (preset.flat) {
        assert.equal(st.flat, true, `${preset.id}: studio flat flag`);
        assert.equal(st.vars['--oasis-rail-bg'], tokens.surfaces.s1, `${preset.id}: monolithic flat rail matches canvas s1`);
        assert.equal(st.vars['--oasis-s0'], tokens.surfaces.s1, `${preset.id}: monolithic flat page matches canvas s1`);
        if (isDark) {
          assert.match(st.vars['--oasis-s1'], /^color-mix\(in srgb, #[0-9A-F]{6} 3\.2%, #[0-9A-F]{6}\)$/i, `${preset.id}: dark whisper-flat card surface`);
        } else {
          assert.match(st.vars['--oasis-s1'], /^color-mix\(in srgb, #fff (?:76|54)%, #[0-9A-F]{6}\)$/i, `${preset.id}: light porcelain flat card lift`);
        }
        assert.equal(st.vars['--oasis-card-shadow'], 'none', `${preset.id}: flat preset clears card shadow`);
        assert.equal(st.vars['--oasis-card-border'], 'transparent', `${preset.id}: flat preset clears card border`);
        assert.equal(st.vars['--oasis-hi-edge'], '0 0 0 0 transparent', `${preset.id}: valid CSS shadow token prevents IACVT`);
        assert.equal(st.vars['--oasis-b1'], tokens.borders.b1, `${preset.id}: preserves --oasis-b1 for charts & controls`);
      } else {
        const lightHighKey = !isDark && themeEngine.hexToOklch(tokens.surfaces.s2).l < themeEngine.hexToOklch(tokens.surfaces.s1).l;
        assert.equal(st.vars['--oasis-s0'], lightHighKey ? tokens.surfaces.s2 : tokens.surfaces.s1);
        assert.equal(st.vars['--oasis-s1'], lightHighKey ? tokens.surfaces.s3 : tokens.surfaces.s2);
        if (isDark) {
          assert.equal(st.vars['--oasis-s2'], tokens.surfaces.s3);
          assert.match(st.vars['--oasis-s4'], /^color-mix\(in srgb, #[0-9A-F]{6} 11%, #[0-9A-F]{6}\)$/i);
          assert.equal(st.vars['--oasis-seg-thumb-bg'], tokens.surfaces.s3);
        } else {
          assert.ok(themeEngine.hexToOklch(st.vars['--oasis-s1']).l >= themeEngine.hexToOklch(st.vars['--oasis-s0']).l, `${preset.id}: light card must lift above canvas`);
          assert.equal(st.vars['--oasis-s2'], lightHighKey ? tokens.surfaces.s1 : `color-mix(in srgb, ${tokens.inks.foreground} 4.5%, ${tokens.surfaces.s2})`);
          assert.match(st.vars['--oasis-s4'], /^color-mix\(in srgb, #[0-9A-F]{6} 9%, #[0-9A-F]{6}\)$/i);
          assert.equal(st.vars['--oasis-seg-thumb-bg'], tokens.surfaces.s4);
        }
        assert.ok(st.vars['--oasis-card-shadow'].includes('inset 0 1px 0'), `${preset.id}: card shadow must preserve specular bevel`);
        assert.equal(st.vars['--oasis-card-shadow'], `${tokens.borders.hi}, ${tokens.interactions.cardShadow}`);
      }

      // Antigravity-aligned Studio radii at radiusScale = 1.0 (7 / 9 / 12 / 14px)
      assert.equal(st.vars['--oasis-theme-r-sm'], '7px');
      assert.equal(st.vars['--oasis-theme-r-md'], '9px');
      assert.equal(st.vars['--oasis-theme-r-lg'], '12px');
      assert.equal(st.vars['--oasis-theme-r-xl'], '14px');

      // Theme-harmonized --oasis-theme-week meets AA contrast >= 4.5 on card & canvas
      const week = st.vars['--oasis-theme-week'];
      assert.match(week, /^#[0-9A-F]{6}$/i);
      const ratioCard = themeEngine.contrastRatio(week, tokens.surfaces.s2);
      const ratioCanvas = themeEngine.contrastRatio(week, tokens.surfaces.s1);
      assert.ok(ratioCard >= 4.5, `${preset.id}: week ${week} contrast on s2 ${ratioCard.toFixed(2)} < 4.5`);
      assert.ok(ratioCanvas >= 4.5, `${preset.id}: week ${week} contrast on s1 ${ratioCanvas.toFixed(2)} < 4.5`);
    }
  });

  it('[P0 #3] Overview fixes: market price alignment + pin indicator, precision Focus chronometer dial stage 0..5 + overtime lap, unified session seg control', (t) => {
    const css = pageStyles.STUDIO_PAGE_STYLES;
    // (a) No margin-left: auto on .oasis-market-price
    const priceMatch = css.match(/\.oasis-market-price\s*\{([^}]*)\}/);
    assert.ok(priceMatch);
    assert.doesNotMatch(priceMatch[1], /margin-left\s*:\s*auto/);
    // (b) Precision matte Focus chronometer uses theme tokens without legacy landscape masks
    assert.match(css, /\.oasis-focus-dial\s*\{[^}]*aspect-ratio:\s*1/s);
    assert.doesNotMatch(css, /\.oasis-landscape/);
    // (d) No solid accent override on .oasis-sessions .oasis-seg
    assert.doesNotMatch(css, /\.oasis-sessions\s+\.oasis-seg\s+button\[data-active="true"\]/);

    // Render Overview with Market items + progressive stages 0..5
    const now = Date.now();
    const market = {
      updatedAt: now,
      items: [
        { symbol: 'NVDA', label: 'NVDA', kind: 'equity', currency: 'USD', price: 140, change: 2, changePct: 1.4, source: 'demo', updatedAt: now },
        { symbol: 'BTC', label: 'BTC', kind: 'crypto', currency: 'USD', price: 96000, change: -500, changePct: -0.5, source: 'demo', updatedAt: now },
      ],
    };
    const root0 = mountApp(t, 'live', {
      market,
      chronometer: { todayMinutes: 10, dailyGoalMinutes: 120, streakDays: 1, terrariumStage: 0, terrariumLabel: 'Seed', completedTasks: 1 },
    });
    const tiles = root0.all((el) => el.getAttribute('class') === 'oasis-market-tile');
    assert.equal(tiles.length, 2);
    assert.equal(tiles[0].getAttribute('data-pin'), '1');
    assert.ok(tiles[0].by('class', 'oasis-market-pin'), 'pinned tile shows subtle pin glyph');
    assert.equal(tiles[1].by('class', 'oasis-market-pin'), undefined);

    // (c) FocusChronometerDial responds progressively to stage 0..5 and switches to overtime lap ring above 100%
    for (let stage = 0; stage <= 5; stage++) {
      const darkRoot = mountApp(t, 'live', {
        hostAppearance: { isDark: true },
        chronometer: { todayMinutes: stage * 20, dailyGoalMinutes: 120, streakDays: 2, terrariumStage: stage, terrariumLabel: 'Stage', completedTasks: stage * 3 },
      });
      const dial = darkRoot.by('class', 'oasis-focus-dial');
      assert.equal(dial.getAttribute('data-stage'), String(stage));
      assert.equal(dial.getAttribute('data-tone'), 'night');
      assert.equal(dial.all((el) => el.tagName === 'path' && el.getAttribute('data-lit') === 'true').length, stage);
      assert.equal(darkRoot.by('class', 'oasis-focus-stage').all((el) => el.getAttribute('data-lit') === 'true').length, stage);

      const lightRoot = mountApp(t, 'live', {
        hostAppearance: { isDark: false },
        chronometer: { todayMinutes: stage * 20, dailyGoalMinutes: 120, streakDays: 2, terrariumStage: stage, terrariumLabel: 'Stage', completedTasks: stage * 3 },
      });
      assert.equal(lightRoot.by('class', 'oasis-focus-dial').getAttribute('data-tone'), 'dawn');
    }
    const overRoot = mountApp(t, 'live', {
      hostAppearance: { isDark: true },
      chronometer: { todayMinutes: 230, dailyGoalMinutes: 120, streakDays: 17, terrariumStage: 5, terrariumLabel: 'Zen', completedTasks: 639 },
    });
    const overDial = overRoot.by('class', 'oasis-focus-dial');
    assert.equal(overDial.getAttribute('data-over'), 'true');
    assert.equal(overDial.getAttribute('aria-hidden'), 'true');
    assert.equal(overDial.by('class', 'oasis-focus-dial-readout').textContent, '192%');
    assert.equal(overRoot.by('role', 'progressbar').getAttribute('aria-valuetext'), '192%');
    // Boundary guards: ratio 1.004 (rounds to 100%) stays non-overtime; goal=0 stays 0%; 1250% compacts
    const edgeRoot = mountApp(t, 'live', {
      chronometer: { todayMinutes: 251, dailyGoalMinutes: 250, streakDays: 1, terrariumStage: 4, terrariumLabel: 'L4', completedTasks: 9 },
    });
    assert.equal(edgeRoot.by('class', 'oasis-focus-dial').getAttribute('data-over'), 'false');
    const zeroGoalRoot = mountApp(t, 'live', {
      chronometer: { todayMinutes: 60, dailyGoalMinutes: 0, streakDays: 0, terrariumStage: 0, terrariumLabel: '', completedTasks: 0 },
    });
    assert.equal(zeroGoalRoot.by('class', 'oasis-focus-dial-readout').textContent, '0%');
    const hugeRoot = mountApp(t, 'live', {
      chronometer: { todayMinutes: 1500, dailyGoalMinutes: 120, streakDays: 3, terrariumStage: 5, terrariumLabel: 'L5', completedTasks: 99 },
    });
    assert.equal(hugeRoot.by('class', 'oasis-focus-dial-readout').getAttribute('data-compact'), 'true');
    assert.equal(hugeRoot.by('class', 'oasis-focus-dial-readout').textContent, '1250%');
  });

  it('[P1 #4 & #5] Narrow sidecar layout fixes, scoped @container content, 3-weight ladder, and zero ALL-CAPS micro-noise', () => {
    const full = fullStyles.STUDIO_FULL_LAYOUT_STYLES;
    assert.match(full, /padding-right:\s*28px/);
    assert.doesNotMatch(full, /padding-right:\s*18px/);
    assert.match(full, /\.oasis-connection(?:,\s*\.oasis-connection\[data-online="true"\])?\s*\{[^}]*width:\s*20px;\s*height:\s*20px;\s*padding:\s*0/s);
    assert.match(full, /\.oasis-rail-item\s*\{[^}]*padding:\s*7px 4px/s);
    assert.match(full, /\.oasis-settings-picker-bar\s*\{[^}]*border-top:\s*1px solid var\(--oasis-b1\)/s);
    assert.match(STUDIO_STYLES, /@container content \(max-width: 440px\)/);
    assert.doesNotMatch(STUDIO_STYLES, /@container\s*\(/, 'no unnamed @container rules');
    assert.doesNotMatch(STUDIO_STYLES, /text-transform:\s*uppercase/, 'no ALL-CAPS micro-noise');
    assert.doesNotMatch(STUDIO_STYLES, /font(?:-weight)?:\s*(450|480|520|530|540|550|560|570|580|590|620|640|650)\b/, 'consolidated 400/500/600 weights');
  });

  it('[P1 #6] Usage craft: KPI numerals use --oasis-fg, sparkline hover-preview vs click-pin, stepped heatmap fills without ::after bars, structured noMatches CTA', async (t) => {
    const css = usageStyles.USAGE_STYLES;
    assert.doesNotMatch(css, /\.oasis-heat-cell::after/, 'removed crowding ::after heatmap bars');
    assert.match(css, /\.oasis-heat-cell\[data-level="1"\][^}]*10%/s);
    assert.match(css, /\.oasis-heat-cell\[data-level="2"\][^}]*24%/s);
    assert.match(css, /\.oasis-heat-cell\[data-level="3"\][^}]*34%/s);
    assert.match(css, /\.oasis-spark-bounds span\s*\{[^}]*background:\s*color-mix\(/s);

    const now = Date.now();
    const requests = [
      { id: 'r1', model: 'Alpha', ts: now - 3000, source: 'app', inputTokens: 100, cacheReadTokens: 10, outputTokens: 20, costUsd: 0.01, anomalies: [], tps: 50, ttftMs: 200 },
      { id: 'r2', model: 'Beta', ts: now - 2000, source: 'app', inputTokens: 100, cacheReadTokens: 20, outputTokens: 20, costUsd: 0.02, anomalies: [], tps: 70, ttftMs: 180 },
      { id: 'r3', model: 'Gamma', ts: now - 1000, source: 'app', inputTokens: 100, cacheReadTokens: 30, outputTokens: 20, costUsd: 0.03, anomalies: [], tps: 90, ttftMs: 160 },
    ];
    const root = mountApp(t, 'stats', { requests });
    // KPI numerals have no inline semantic color override
    const kpiVals = root.all((el) => el.getAttribute('class') === 'oasis-kv-val');
    assert.equal(kpiVals.length, 5);
    for (const val of kpiVals) assert.equal(val.style.getPropertyValue('color'), '');

    // Sparkline hover-preview returns to latest on pointerleave unless clicked to pin
    const slider = root.all((el) => el.getAttribute('role') === 'slider')[0];
    slider.getBoundingClientRect = () => ({ left: 0, width: 300, top: 0, height: 72 });
    const moveEvt = slider.listeners.has('pointermove') ? 'pointermove' : 'PointerMove';
    assert.equal(slider.getAttribute('aria-valuenow'), '3');
    await slider.fire('pointerenter');
    await slider.fire(moveEvt, { pointerType: 'mouse', clientX: 6 });
    assert.equal(slider.getAttribute('aria-valuenow'), '1', 'hover previews point 1');
    await slider.fire('pointerleave');
    assert.equal(slider.getAttribute('aria-valuenow'), '3', 'pointerleave returns to latest when unpinned');
    await slider.fire('click', { clientX: 6 });
    assert.equal(slider.getAttribute('aria-valuenow'), '1', 'click pins point 1');
    await slider.fire('pointerleave');
    assert.equal(slider.getAttribute('aria-valuenow'), '1', 'pinned point survives pointerleave');

    // noMatches renders structured .oasis-empty-box with Clear filters CTA
    const filterInput = root.by('aria-label', tr('oasis.dashboard.filterModel'));
    filterInput.value = 'nonexistent-model-xyz';
    await filterInput.fire('input');
    const emptyBox = root.by('class', 'oasis-empty-box oasis-col');
    assert.ok(emptyBox, 'renders structured .oasis-empty-box for noMatches');
    const clearBtn = emptyBox.all((el) => el.tagName === 'button')[0];
    assert.equal(clearBtn.textContent, tr('oasis.studio.clearFilters'));
    await clearBtn.fire('click');
    assert.equal(root.by('class', 'oasis-empty-box oasis-col'), undefined);
  });

  it('[P1 #7] Appearance craft: ThemeSwatch surface hierarchy, Light/Dark dividers in All view, preview-only hint, contrast slider + moz-thumb, sticky shadow', (t) => {
    const root = mountApp(t, 'atelier', {
      theme: { ...createDefaultSnapshot().theme, preset: 'mist', applyToHost: false },
    });
    // Quiet preview-only hint when !applyToHost
    const hint = root.by('class', 'oasis-preview-hint');
    assert.ok(hint, 'renders inline preview-only hint when applyToHost is off');

    // Curated 4-school section dividers in All view + 35 cards with clean textContent
    const dividers = root.all((el) => el.getAttribute('class') === 'oasis-preset-group-label');
    assert.equal(dividers.length, 4, 'All view shows 4 curated aesthetic school dividers');
    const atelierCard = root.by('data-preset', 'atelier');
    assert.equal(atelierCard.textContent, tr('oasis.theme.atelier'));
    const firstCard = root.by('data-preset', 'mist');
    assert.equal(firstCard.textContent, tr('oasis.theme.mist'));

    // ThemeSwatch hierarchy: canvas=s1, rail=s0, main card=s2 AND Light preset keeps Light polarity even when selected in Dark host with mode:"auto"
    const mistMeta = themeEngine.getPresetMeta().find((p) => p.id === 'mist');
    const mistSvg = firstCard.by('class', 'oasis-palette-chip');
    assert.equal(mistSvg.style.background || mistSvg.style.getPropertyValue('background'), mistMeta.preview.s1, 'selected Light preset mist keeps Light swatch under Dark host mode:auto');
    const mistRects = mistSvg.all((el) => el.tagName === 'rect');
    assert.equal(mistRects[0].getAttribute('fill'), mistMeta.preview.s0, 'mist rail uses s0');
    assert.equal(mistRects[5].getAttribute('fill'), mistMeta.preview.s2, 'mist main card uses s2');
    assert.ok(mistSvg.all((el) => el.tagName === 'path').length >= 1, 'selected mist swatch still renders checkmark');

    const alabasterMeta = themeEngine.getPresetMeta().find((p) => p.id === 'alabaster');
    const svg = root.by('data-preset', 'alabaster').by('class', 'oasis-palette-chip');
    assert.equal(svg.style.background || svg.style.getPropertyValue('background'), alabasterMeta.preview.s1);
    const rects = svg.all((el) => el.tagName === 'rect');
    assert.equal(rects[0].getAttribute('fill'), alabasterMeta.preview.s0, 'rail uses s0');
    assert.equal(rects[5].getAttribute('fill'), alabasterMeta.preview.s2, 'main card uses s2');

    // Contrast range has dedicated class & CSS has ::-moz-range-thumb + sticky shadow
    assert.ok(root.by('class', 'oasis-contrast-range'), 'contrast slider has .oasis-contrast-range class');
    assert.match(fullStyles.STUDIO_FULL_LAYOUT_STYLES, /\.oasis-contrast-range/);
    assert.match(fullStyles.STUDIO_FULL_LAYOUT_STYLES, /::-moz-range-thumb/);
    assert.match(appearanceStyles.APPEARANCE_STYLES, /position:\s*sticky;[^}]*box-shadow:/s);
  });

  it('[P1 #8] Stage & Piano harmonization: theme-derived dark piano palette, matching .sm buttons, blur hover mode-check, deduplicated data-interactive CSS', (t) => {
    // Dark piano palette adapts to warm vs cool themes (no hardcoded #13161f/#eef1f7)
    const gruvTokens = themeEngine.generatePresetTokens('gruvbox');
    const tokyoTokens = themeEngine.generatePresetTokens('tokyonight');
    const gruvPal = pianoMeta.buildPlaygroundPianoPalette(gruvTokens, true);
    const tokyoPal = pianoMeta.buildPlaygroundPianoPalette(tokyoTokens, true);
    assert.notEqual(gruvPal.chassis.toLowerCase(), '#13161f');
    assert.notEqual(gruvPal.restTop.toLowerCase(), '#eef1f7');
    assert.notEqual(gruvPal.chassis, tokyoPal.chassis, 'warm vs cool dark presets have distinct chassis');
    assert.equal(gruvPal.chassis, gruvTokens.piano.woodFrame);

    // Mode check sits cleanly inline inside .oasis-mode-label (never floating over artwork)
    assert.match(sceneStyles.SCENE_PICKER_STYLES, /\.oasis-mode-check\s*\{[^}]*opacity:\s*0;/s);
    assert.doesNotMatch(sceneStyles.SCENE_PICKER_STYLES, /\.oasis-mode-check\s*\{[^}]*position:\s*absolute/s);
    assert.doesNotMatch(sceneStyles.SCENE_PICKER_STYLES, /--mode-ink:/);
    // Deduplicated visualizer CSS uses data-interactive="true"
    assert.match(stageStyles.STAGE_STYLES, /\.oasis-piano-stage\[data-interactive="true"\]/);
    assert.doesNotMatch(stageStyles.STAGE_STYLES, /\[data-visualizer="melodyhop"\]/);

    // StageControlsTab mute button uses .sm + PianoPlayground emits data-interactive
    const root = mountApp(t, 'stage');
    const muteBtn = root.all((el) => el.tagName === 'button' && (el.textContent === tr('oasis.audio.mute') || el.textContent === tr('oasis.audio.unmute')))[0];
    assert.equal(muteBtn.getAttribute('class'), 'oasis-btn sm');
    const stageDiv = root.by('class', 'oasis-piano-stage');
    if (stageDiv) assert.equal(stageDiv.getAttribute('data-interactive'), 'true');
  });

  it('[P1 #9] Interaction, A11y & Settings consistency: button guards, unified focus-ring, ARIA group, reduced-motion ring, switches & hairline rows, <=350 LOC', async (t) => {
    const ctrl = controlStyles.STUDIO_CONTROL_STYLES;
    const focusCss = controlStyles.STUDIO_FOCUS_STYLES;
    assert.match(ctrl, /\.oasis-btn\s*\{[^}]*text-decoration:\s*none/s);
    assert.match(ctrl, /\.oasis-select\s*\{[^}]*appearance:\s*none[^}]*white-space:\s*nowrap/s);
    assert.match(ctrl, /\.oasis-select::picker-icon\s*\{[^}]*display:\s*none/s);
    assert.doesNotMatch(fullStyles.STUDIO_FULL_LAYOUT_STYLES, /\.oasis-settings-picker\s*\{[^}]*display:\s*block/s);
    assert.match(ctrl, /\.oasis-btn:hover:not\(:disabled\)/);
    assert.match(ctrl, /\.oasis-btn\.primary:hover:not\(:disabled\)/);
    for (const sel of ['.oasis-session-summary', '.oasis-request-row', '.oasis-model', '.oasis-heat-cell', '.oasis-market-tile', '.oasis-scene-picker button[data-scene]', '.oasis-piano-toggle']) {
      assert.ok(focusCss.includes(`${sel}:focus-visible`), `missing unified --oasis-focus-ring for ${sel}`);
    }
    // Focus-visible cascade in styles-scenes.ts must appear AFTER [aria-pressed="true"] and :enabled:hover
    const pressedIdx = sceneStyles.SCENE_PICKER_STYLES.indexOf('button[data-scene][aria-pressed="true"] {');
    const focusIdx = sceneStyles.SCENE_PICKER_STYLES.indexOf('button[data-scene][aria-pressed="true"]:focus-visible');
    assert.ok(pressedIdx > 0 && focusIdx > pressedIdx, 'scene focus-visible rule must win over aria-pressed & hover');

    // PowerPreviewSection sheet picker uses role="group" (not role="tablist")
    const prevRoot = mountApp(t, 'preview', { preview: { recentFiles: ['/a.xlsx'], localHtmlEnabled: false } }, {
      listOfficeFiles: async () => ({ ok: true, files: [{ path: '/a.xlsx', name: 'a.xlsx' }] }),
      previewSpreadsheet: async () => ({ ok: true, sheets: [{ name: 'S1' }, { name: 'S2' }], columns: ['A'], rows: [['1']], totalRows: 1 }),
    });
    const picker = prevRoot.by('aria-label', tr('oasis.power.selectFile'));
    picker.value = '/a.xlsx';
    await picker.fire('change');
    assert.equal(prevRoot.all((el) => el.getAttribute('role') === 'tablist').length, 0);
    assert.ok(prevRoot.all((el) => el.getAttribute('role') === 'group' && el.getAttribute('class') === 'oasis-seg').length >= 1);

    // QuotaCard passes prefers-reduced-motion into DualQuotaRing quiet mode (no canvas ParticleOrb)
    const origWindow = globalThis.window;
    globalThis.window = { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) };
    try {
      const qRoot = mountApp(t, 'live', { scene: 'studio' });
      const gauge = qRoot.by('class', 'oasis-gauge');
      assert.equal(gauge.all((el) => el.tagName === 'canvas').length, 0, 'reduced motion renders quiet compass reticle without ParticleOrb canvas');
    } finally {
      if (origWindow === undefined) delete globalThis.window;
      else globalThis.window = origWindow;
    }

    // Settings booleans use .oasis-switch and rows use hairline .oasis-item (no card-in-card .box)
    const aiRoot = mountApp(t, 'ai', {
      aiProviders: [{ id: 'p1', name: 'OpenAI', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4.1-mini', hasApiKey: true }],
      externalWorkers: [{ id: 'w1', target: 'codex', kind: 'cli', status: 'ready' }],
    });
    assert.equal(aiRoot.all((el) => el.tagName === 'input' && el.getAttribute('role') === 'switch').length, 2);
    assert.equal(aiRoot.all((el) => el.getAttribute('class')?.includes('oasis-item box')).length, 0);

    const packsRoot = mountApp(t, 'packs', {
      packs: [{ id: 'pk1', name: 'Zen Pack', kind: 'theme', version: '1.0.0', enabled: true }],
    });
    assert.equal(packsRoot.all((el) => el.tagName === 'input' && el.getAttribute('role') === 'switch').length, 1);
    assert.equal(packsRoot.all((el) => el.getAttribute('class')?.includes('oasis-item box')).length, 0);

    const rulesRoot = mountApp(t, 'rules', {
      rules: [{ id: 'r1', event: 'Stop', action: 'chime', value: 'done', enabled: true }],
    });
    assert.equal(rulesRoot.all((el) => el.tagName === 'input' && el.getAttribute('role') === 'switch').length, 1);
    assert.equal(rulesRoot.all((el) => el.getAttribute('class')?.includes('oasis-item box')).length, 0);

    assert.match(settingsStyles.SETTINGS_STYLES, /\.oasis-diag-dot/);

    // Hard constraint: every file in packages/studio-ui/src and token-generator.ts strictly <= 350 LOC
    const checkDir = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) checkDir(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          const loc = fs.readFileSync(full, 'utf8').split('\n').length;
          assert.ok(loc <= 350, `${path.relative(ROOT, full)} is ${loc} LOC (> 350)`);
        }
      }
    };
    checkDir(path.join(ROOT, 'packages/studio-ui/src'));
    const tokLoc = fs.readFileSync(path.join(ROOT, 'packages/theme-engine/src/token-generator.ts'), 'utf8').split('\n').length;
    assert.ok(tokLoc <= 350, `token-generator.ts is ${tokLoc} LOC (> 350)`);
  });

  it('[Antigravity Native Design] harmonizes host tokens, matte tonal surfaces, quiet rail/status, pill search, and frosted popovers', async () => {
    const stageUi = await loadWorkspaceModule('stage-ui');
    const rpcSrc = fs.readFileSync(path.join(ROOT, 'packages/daemon/src/rpc/telemetry-settings-rpc.ts'), 'utf8');
    for (const token of ['--font-sans', '--font-mono', '--radius', '--success', '--warning', '--error', '--popover-foreground']) {
      assert.ok(rpcSrc.includes(`'${token}'`), `ALLOWED_APPEARANCE_VARS must forward ${token}`);
    }
    assert.match(STUDIO_STYLES, /--oasis-s2:\s*var\(--secondary,/);
    assert.match(STUDIO_STYLES, /--oasis-s3:\s*var\(--popover,\s*color-mix\(in srgb,\s*var\(--foreground,/);
    assert.match(STUDIO_STYLES, /\.oasis-topbar-search\s+\.oasis-input[^}]*border-radius:\s*999px/s);
    assert.doesNotMatch(fullStyles.STUDIO_FULL_LAYOUT_STYLES, /\.oasis-rail-item\[aria-current\]::before/);
    assert.match(fullStyles.STUDIO_FULL_LAYOUT_STYLES, /\.oasis-connection\[data-online="true"\][^}]*background:\s*transparent/s);
    assert.match(pageStyles.STUDIO_PAGE_STYLES, /\.oasis-card\.oasis-focus\s*\{[^}]*--meter:\s*var\(--oasis-accent\)/s);
    assert.match(stageUi.POPOVER_CSS, /border-radius:14px/);
    assert.match(stageUi.POPOVER_CSS, /backdrop-filter:var\(--oasis-pop-filter\)/);
    assert.match(stageUi.POPOVER_CSS, /blur\(20px\)/);
    assert.match(stageUi.COMMAND_PALETTE_CSS, /backdrop-filter:var\(--oasis-pop-filter\)/);
    assert.doesNotMatch(stageUi.COMMAND_PALETTE_CSS, /text-transform:\s*uppercase/);
    assert.doesNotMatch(stageUi.COMMAND_PALETTE_CSS, /box-shadow:\s*inset 2px 0 0/);
    // Architectural aesthetic upgrade invariants: unified non-neon mode plates, zero box-in-box nesting, authentic preview chrome
    const artSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/scene-art.ts'), 'utf8');
    assert.doesNotMatch(artSrc, /radialGradient/i, 'mode plates avoid blurry radial neon glow halos');
    assert.match(stageUi.POPOVER_CSS, /\.oasis-quick-field,\.oasis-quiet-tools\{[^}]*border-top:1px solid/s);
    assert.match(stageUi.POPOVER_CSS, /\.oasis-pop-tel\{[^}]*border-top:1px solid/s);
    assert.match(appearanceStyles.APPEARANCE_STYLES, /\.oasis-preview-chrome/);
    assert.match(appearanceStyles.APPEARANCE_STYLES, /\.oasis-preview-composer[^}]*border-radius:\s*999px/s);
    assert.match(pageStyles.STUDIO_PAGE_STYLES, /\.oasis-page\s+\.oasis-explorer\s+\.oasis-query\s*\{[^}]*border:\s*0/s);
    assert.match(pageStyles.STUDIO_PAGE_STYLES, /\.oasis-market-chg\s*\{[^}]*border-radius:\s*999px/s);
  });
});
