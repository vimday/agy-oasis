import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const themeEngine = await loadWorkspaceModule('theme-engine');
const sensory = await loadWorkspaceModule('sensory-engine');
const pianoPalettes = await loadWorkspaceModule('sensory-engine', 'piano-palettes');
const store = await loadWorkspaceModule('store');
const daemonRules = await loadWorkspaceModule('daemon', 'rpc/rules-helper');
const daemonStageSync = await loadWorkspaceModule('daemon', 'stage-sync');

describe('v2.22.0 Nocturne Flagship Theme & Final Engineering Hardening', () => {
  it('registers Nocturne as an adaptive dual-polarity Ghostty/Neovim flagship with AAA contrast, curated syntax & piano palettes', () => {
    assert.ok(protocol.THEME_PRESET_IDS.includes('nocturne'));
    const preset = themeEngine.getThemePreset('nocturne');
    assert.equal(preset.id, 'nocturne');
    assert.equal(preset.adaptive, true);
    assert.equal(preset.zhName, '星夜琉璃');
    assert.ok(preset.seeds?.light && preset.seeds?.dark);

    for (const [label, seed] of [['light', preset.seeds.light], ['dark', preset.seeds.dark]]) {
      const tokens = themeEngine.generateThemeTokens(seed);
      assert.ok(tokens.contrastReport.foregroundOnS1 >= 7.0, `nocturne:${label} AAA (${tokens.contrastReport.foregroundOnS1})`);
      assert.ok(tokens.contrastReport.primaryOnS1 >= 4.5, `nocturne:${label} primary AA (${tokens.contrastReport.primaryOnS1})`);
      assert.ok(tokens.contrastReport.mutedOnS1 >= 4.5 && tokens.contrastReport.mutedOnS1 <= 7.8, `nocturne:${label} muted (${tokens.contrastReport.mutedOnS1})`);
      const compiled = themeEngine.compileSeedToCss(seed, { themeId: 'nocturne' });
      assert.ok(compiled.css.includes(label === 'dark' ? '#f284a2' : '#b52f58'), `nocturne:${label} keyword color`);
      assert.ok(compiled.css.includes(label === 'dark' ? '#68d6ec' : '#0c6b8a'), `nocturne:${label} fn color`);
    }

    assert.ok(pianoPalettes.DARK_PIANO_PALETTES.nocturne, 'nocturne dark piano palette');
    assert.ok(pianoPalettes.LIGHT_PIANO_PALETTES.nocturne, 'nocturne light piano palette');
    const ringDark = sensory.resolvePerimeterStops('nocturne', true, 0);
    const ringLight = sensory.resolvePerimeterStops('nocturne', false, 0);
    assert.match(ringDark.c1, /^#[0-9a-f]{6}$/i);
    assert.match(ringLight.c1, /^#[0-9a-f]{6}$/i);
  });

  it('registers Onyx (玄墨黑金) as a pitch-black luxury dark preset with AAA contrast, champagne-gold syntax & Steinway piano palette', () => {
    assert.ok(protocol.THEME_PRESET_IDS.includes('onyx'));
    const preset = themeEngine.getThemePreset('onyx');
    assert.equal(preset.id, 'onyx');
    assert.equal(preset.mode, 'dark');
    assert.equal(preset.zhName, '玄墨黑金');
    const tokens = themeEngine.generateThemeTokens(preset.seed);
    assert.ok(tokens.contrastReport.foregroundOnS1 >= 15.0, `onyx AAA fg (${tokens.contrastReport.foregroundOnS1})`);
    assert.ok(tokens.contrastReport.primaryOnS1 >= 7.0, `onyx AAA primary (${tokens.contrastReport.primaryOnS1})`);
    assert.ok(tokens.contrastReport.mutedOnS1 >= 5.0 && tokens.contrastReport.mutedOnS1 <= 7.5, `onyx muted (${tokens.contrastReport.mutedOnS1})`);
    const compiled = themeEngine.compileSeedToCss(preset.seed, { themeId: 'onyx' });
    assert.ok(compiled.css.includes('#d8b779'), 'onyx champagne-gold keyword token');
    assert.ok(compiled.css.includes('#b6cbe6'), 'onyx sterling-silver fn token');
    assert.ok(pianoPalettes.DARK_PIANO_PALETTES.onyx, 'onyx dark piano palette');
    const ring = sensory.resolvePerimeterStops('onyx', true, 0);
    assert.equal(ring.c1.toUpperCase(), '#BFA066');
  });

  it('keeps disabled rules packs excluded when saving Studio rules', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v222-rules-'));
    try {
      const paths = protocol.getOasisPaths({ AGY_OASIS_HOME: dir });
      const db = new store.OasisDb({ dbPath: paths.dbPath });
      const settings = new store.SettingsStore({ db, configPath: paths.configPath });
      const packs = new store.PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
      packs.savePack(protocol.RulesPackSchema.parse({
        schemaVersion: 1, kind: 'rules',
        meta: { id: 'disabled-custom-rules', name: 'Disabled Rules', version: '1.0.0' },
        rules: [{
          id: 'r-disabled', enabled: true, name: 'Should stay off',
          when: { event: 'Stop' }, then: [{ type: 'chime', slot: 'complete', gain: 0.5 }],
        }],
      }));
      packs.togglePack('disabled-custom-rules', false);
      assert.equal(packs.isPackEnabled('disabled-custom-rules'), false);

      let activePackIds = [];
      const rulesEngine = { setPacks(list) { activePackIds = list.map((p) => p.meta.id); } };
      const saved = daemonRules.saveStudioRules(packs, rulesEngine, [
        { id: 'r-studio', enabled: true, event: 'Stop', action: 'notify', value: 'Done!' },
      ]);
      assert.equal(saved.ok, true);
      assert.ok(activePackIds.includes('studio-rules'));
      assert.ok(!activePackIds.includes('disabled-custom-rules'), 'disabled rules pack must stay excluded');
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('deduplicates identical idle Hub CDP stage-sync evaluations per target', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v222-sync-'));
    try {
      const paths = protocol.getOasisPaths({ AGY_OASIS_HOME: dir });
      const db = new store.OasisDb({ dbPath: paths.dbPath });
      const settings = new store.SettingsStore({ db, configPath: paths.configPath });
      const packs = new store.PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
      let broadcastCalls = 0;
      let evalCalls = 0;
      const fakeTm = {
        getHealth: () => ({ connectedSwarms: 0 }),
        getAttachedHubIds: () => ['hub-1'],
        async broadcastEvaluate() { broadcastCalls += 1; },
        async evaluateTarget() { evalCalls += 1; },
      };
      const deps = {
        settings, paths, db, packs,
        hookReceiver: { getLiveSessions: () => [] },
        aggregator: {
          toConversationMetricsList: () => [],
          getLiveMetrics: () => ({ tokensPerSec: 0, totalTokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheHitRatio: 0 }),
        },
        focusChronometer: { getJournalStats: () => ({ activeMinutes: 0, todayMinutes: 0, streakDays: 0, sessionsToday: 0 }) },
        quotaService: { getLatest: () => null },
        marketBridge: { getLatest: () => null },
        audioBridge: { isScreenMirrored: () => false },
        getWorkspaceRoots: () => [],
        getHostSystemMode: () => 'dark',
      };
      const cascades = new Map();
      await daemonStageSync.dispatchStageSyncToHubs(fakeTm, deps, cascades);
      assert.equal(broadcastCalls + evalCalls, 1, 'initial sync evaluates once');
      await daemonStageSync.dispatchStageSyncToHubs(fakeTm, deps, cascades);
      assert.equal(broadcastCalls + evalCalls, 1, 'identical idle tick must not re-evaluate CDP');
      settings.updateConfig({ scene: 'zen' });
      await daemonStageSync.dispatchStageSyncToHubs(fakeTm, deps, cascades);
      assert.equal(broadcastCalls + evalCalls, 2, 'config change triggers fresh evaluation');
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
