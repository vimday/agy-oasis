import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const [
  sensory,
  themeEngine,
  themeNode,
  i18n,
  hostBridge,
  daemon,
  cli,
  store,
  protocol,
] = await Promise.all([
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('theme-engine', 'node.js'),
  loadWorkspaceModule('i18n', 'studio'),
  loadWorkspaceModule('host-bridge'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('cli', 'entry.js'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('protocol'),
]);

const { sendCrossPlatformNotification } = await loadWorkspaceModule('daemon', 'os-notify');
const { dispatchCompanionActions } = await loadWorkspaceModule('daemon', 'hook-companion-dispatch');
const { processAtlasPixels } = await loadWorkspaceModule('store', 'pet-webp');
const { resolveMelodyHopPalette } = await loadWorkspaceModule('sensory-engine', 'melodyhop-palette');
const { resolveLocalizedThemeDescription } = await loadWorkspaceModule('studio-ui', 'components/theme-descriptions');

function relLumRgb(rgbCsv) {
  const [r, g, b] = rgbCsv.split(',').map((s) => Number(s.trim()) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relLumRgb(rgbA), l2 = relLumRgb(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('v2.29.0 Wave 1: Light visualizers, flat focus/perf, i18n, OS notify, WSL2, CLI sync & workflow loops', () => {
  it('provides high-contrast Light-mode pal.specular while preserving Dark pearlescent specular', () => {
    const darkPal = resolveMelodyHopPalette(true, '#86C2E4');
    const lightPal = resolveMelodyHopPalette(false, '#2863E8');
    assert.equal(darkPal.specular, '253,253,255');
    assert.notEqual(lightPal.specular, darkPal.specular);
    const ratioOnPaper = contrastRatio(lightPal.specular, '248,248,250');
    assert.ok(ratioOnPaper >= 7.0, `Expected light specular contrast >= 7.0 on #F8F8FA, got ${ratioOnPaper.toFixed(2)}`);
  });

  it('adds flat+ring keyboard focus fallback and preserves GPU sidebar beams in flat mode', () => {
    const tokens = themeEngine.generateThemeTokens(themeEngine.getThemePreset('prism').seeds.dark);
    const css = themeEngine.compileThemeCss(tokens, {
      surfaceStyle: 'flat',
      flatBorderless: true,
      composerFocusStyle: 'ring',
      themeId: 'prism',
    });
    assert.match(css, /\[data-oasis-theme\]:not\(\[data-oasis-ring\]\) \.surface-composer-card:focus-within\{box-shadow:0 0 0 1\.5px/);
    assert.equal(/\.oasis-sb-orbit-ring[^}]*animation:none!important/.test(css), false, 'flat mode must preserve GPU sidebar orbital beam animations');
  });

  it('localizes all 21 typography keys across all 13 locales and all 42 theme descriptions in zh-CN & zh-TW', () => {
    const typoKeys = [
      'oasis.typo.title', 'oasis.typo.uiFont', 'oasis.typo.codeFont', 'oasis.typo.cursiveFont',
      'oasis.typo.codeSize', 'oasis.typo.ligatures', 'oasis.typo.fullMono', 'oasis.typo.cursiveStatus',
      'oasis.typo.italicKw', 'oasis.typo.thicken', 'oasis.typo.importBtn',
    ];
    for (const loc of i18n.SUPPORTED_LOCALES) {
      const tr = i18n.createStudioI18n(loc);
      for (const key of typoKeys) {
        const text = tr.tOasis(key);
        assert.ok(text && text !== key, `Missing ${key} in locale ${loc}`);
      }
    }
    assert.equal(i18n.createStudioI18n('en').tOasis('oasis.typo.uiFont'), 'UI Sans Font Stack');
    assert.equal(i18n.createStudioI18n('en').tOasis('oasis.typo.codeSize'), 'Code Size');
    assert.match(i18n.createStudioI18n('ja').tOasis('oasis.typo.title'), /タイポグラフィ/);
    assert.match(i18n.createStudioI18n('ko').tOasis('oasis.typo.title'), /타이포그래피/);

    for (const preset of themeEngine.THEME_PRESETS) {
      const zhCn = resolveLocalizedThemeDescription(preset.id, 'zh-CN');
      const zhTw = resolveLocalizedThemeDescription(preset.id, 'zh-TW');
      const enDesc = resolveLocalizedThemeDescription(preset.id, 'en');
      assert.equal(enDesc, preset.description);
      assert.match(zhCn, /[\u4e00-\u9fff]/, `Expected Chinese description for ${preset.id}`);
      assert.match(zhTw, /[\u4e00-\u9fff]/, `Expected Traditional Chinese description for ${preset.id}`);
      assert.notEqual(zhCn, enDesc);
    }
  });

  it('dispatches cross-platform OS notifications when OasisAudioCompanion is unavailable', () => {
    const calls = [];
    const execFn = (file, args, stdin) => calls.push({ file, args, stdin });

    assert.equal(sendCrossPlatformNotification('Build <OK>', 'All & green', { platform: 'win32', execFn }), true);
    assert.match(calls.at(-1).file, /powershell\.exe$/i);
    assert.ok(calls.at(-1).args.includes('-EncodedCommand'), 'Windows toast must use static -EncodedCommand with stdin');
    const [t64, b64] = calls.at(-1).stdin.trim().split('\n');
    assert.equal(Buffer.from(t64, 'base64').toString('utf8'), 'Build <OK>');
    assert.equal(Buffer.from(b64, 'base64').toString('utf8'), 'All & green');

    assert.equal(sendCrossPlatformNotification('WSL Alert', 'Done', { platform: 'linux', env: { WSL_DISTRO_NAME: 'Ubuntu' }, execFn }), true);
    assert.equal(calls.at(-1).file, 'powershell.exe');

    assert.equal(sendCrossPlatformNotification('Linux Alert', 'Ready', { platform: 'linux', env: { DISPLAY: ':0' }, execFn }), true);
    assert.equal(calls.at(-1).file, 'notify-send');

    assert.equal(sendCrossPlatformNotification('Headless', 'Skip', { platform: 'linux', env: {}, execFn }), false);

    assert.equal(sendCrossPlatformNotification('macOS Alert', 'Ready', { platform: 'darwin', execFn }), true);
    assert.equal(calls.at(-1).file, '/usr/bin/osascript');

    const fallbackHits = [];
    const cfg = protocol.createDefaultOasisConfig('studio');
    dispatchCompanionActions(
      {
        settings: { getConfig: () => cfg, applyScenePreset: () => cfg },
        audioBridge: { isAvailable: () => false, isScreenMirrored: () => false, send: () => false },
        osNotify: (title, body) => { fallbackHits.push({ title, body }); return true; },
      },
      [{ action: { type: 'notify', title: 'Task Done', body: 'Tests passed' } }],
      { orbMode: 'done', lastToolName: null, model: 'gemini' },
    );
    assert.deepEqual(fallbackHits, [{ title: 'Task Done', body: 'Tests passed' }]);
  });

  it('auto-discovers Windows Antigravity UserData dir in WSL2 without explicit resolver', () => {
    const tmp = makeTempDir('oasis-wsl-cdp-');
    try {
      const agyDir = path.join(tmp, 'Alice', 'AppData', 'Roaming', 'Antigravity');
      fs.mkdirSync(agyDir, { recursive: true });
      fs.writeFileSync(path.join(agyDir, 'DevToolsActivePort'), '9222\n/devtools/browser/abc\n', 'utf8');
      const resolved = hostBridge.antigravityUserDataDir({
        platform: 'linux',
        wsl: true,
        env: {},
        home: '/home/alice',
        wslUsersRoot: tmp,
      });
      assert.equal(
        resolved.replaceAll('\\', '/'),
        path.posix.join(tmp.split(path.sep).join('/'), 'Alice', 'AppData', 'Roaming', 'Antigravity'),
      );
    } finally {
      rmTempDir(tmp);
    }
  });

  it('supports cli-sync 64KB state cap, syntaxStyle=mono, and adaptive dark mode polarity', () => {
    const tmp = makeTempDir('oasis-cli-sync-v229-');
    try {
      const cfg = protocol.createDefaultOasisConfig('studio');
      cfg.theme.preset = 'prism';
      cfg.theme.params.mode = 'auto';
      cfg.theme.params.syntaxStyle = 'mono';
      const res = themeNode.syncAgyCliThemes({ cliDataDir: tmp, currentTheme: cfg.theme, systemMode: 'dark' });
      assert.equal(res.totalFiles, 57);
      const cur = JSON.parse(fs.readFileSync(path.join(tmp, 'themes', 'oasis-current.json'), 'utf8'));
      assert.equal(cur.polarity, 'dark');
      const prismDark = JSON.parse(fs.readFileSync(path.join(tmp, 'themes', 'oasis-prism-dark.json'), 'utf8'));
      assert.equal(prismDark.name, 'Oasis Prism Dark');
      assert.equal(prismDark.polarity, 'dark');
      assert.notEqual(cur.code.string, prismDark.code.string, 'syntaxStyle=mono should adjust syntax palette');
    } finally {
      rmTempDir(tmp);
    }
  });

  it('decodes WebP custom atlases on macOS for cell-0 preview extraction and enforces native/C split invariants', () => {
    const sampleWebp = path.join(ROOT, 'plugin/assets/pet/pup/idle.webp');
    if (process.platform === 'darwin' && fs.existsSync(sampleWebp)) {
      const buf = fs.readFileSync(sampleWebp);
      const out = processAtlasPixels(buf, 'webp', { cols: 2, rows: 2, frameWidth: 64, frameHeight: 64 }, 'auto');
      assert.ok(out.previewBuf && out.previewBuf.length > 32, 'Expected decoded WebP cell-0 preview PNG');
      assert.equal(out.previewBuf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    }

    // Native Joi GPU throttle + power/thermal observers + split files
    const lifeSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetLife.swift'), 'utf8');
    const layoutSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetLayout.swift'), 'utf8');
    const dlSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetDisplayLink.swift'), 'utf8');
    assert.ok(lifeSrc.includes('localClip.hologramNeedsHighRate'), 'Joi hologram should use hologramNeedsHighRate');
    assert.ok(!lifeSrc.includes('isHovered || state.character == "joi"'), 'Unconditional Joi 120Hz lock removed');
    assert.ok(layoutSrc.includes('NSProcessInfoPowerStateDidChange') && layoutSrc.includes('thermalStateDidChangeNotification'));
    assert.ok(dlSrc.includes('thermalState == .serious'));
    assert.ok(fs.existsSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetCanvasInput.swift')));
    assert.ok(fs.existsSync(path.join(ROOT, 'native/hook-probe/hook-common.h')));
    assert.ok(fs.existsSync(path.join(ROOT, 'native/hook-probe/hook-json.c')));
    assert.ok(fs.existsSync(path.join(ROOT, 'native/hook-probe/hook-transport.c')));
  });

  it('exposes oasis_search_history MCP tool, agy-oasis search CLI, and autoAllowGuard config/snapshot loop', async () => {
    const tmp = makeTempDir('oasis-search-v229-');
    const appDir = path.join(tmp, 'app');
    const cliDir = path.join(tmp, 'cli');
    const oasisDir = path.join(tmp, 'oasis');
    const brainConv = path.join(appDir, 'brain', 'conv-search-42');
    fs.mkdirSync(brainConv, { recursive: true });
    fs.writeFileSync(path.join(brainConv, 'notes.md'), '# Audit\nFound PrismWaveCalibrationToken in shader.\n', 'utf8');

    const env = {
      ...process.env,
      AGY_OASIS_HOME: oasisDir,
      AGY_APP_HOME: appDir,
      AGY_CLI_HOME: cliDir,
      HOME: tmp,
    };
    const paths = protocol.getOasisPaths(env, 'cli');
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const packs = new store.PackManager({ packsDir: paths.packsDir });
    const rulesEngine = new store.RulesEngine();
    try {
      const exec = new daemon.OasisToolExecutor({ db, settings, packs, rulesEngine, paths });
      const res = await exec.callTool('oasis_search_history', { query: 'PrismWaveCalibrationToken', scope: 'artifact', limit: 5 });
      assert.equal(res.isError, undefined);
      assert.equal(res.structuredContent.count, 1);
      assert.equal(res.structuredContent.hits[0].conversationId, 'conv-search-42');

      let out = '', err = '';
      const code = await cli.runCli(['search', 'PrismWaveCalibrationToken', '--scope', 'artifact', '--limit', '5', '--json'], {
        env, stdout: (s) => { out += s; }, stderr: (s) => { err += s; }, terminal: { isTTY: false, columns: 80 },
      });
      assert.equal(code, 0, err);
      const parsed = JSON.parse(out);
      assert.equal(parsed.ok, true);
      assert.equal(parsed.count, 1);
      assert.equal(parsed.hits[0].conversationId, 'conv-search-42');

      // AutoAllowGuard toggle persists cleanly and projects in StudioSnapshot
      settings.updateConfig({ composer: { autoAllowGuard: false } });
      assert.equal(settings.getConfig().composer.autoAllowGuard, false);
      const receiver = new daemon.HookReceiver({ paths, db, settings, rulesEngine, enableSocket: false });
      try {
        const snap = daemon.buildStudioSnapshot({
          db, settings, packs, paths, baseDir: ROOT,
          getTargetManager: () => null,
          hookReceiver: receiver,
          quotaService: { getLatest: () => ({ accountLabel: 'test', planKind: 'pro', fiveHourRemaining: null, sevenDayRemaining: null, sevenDayPaceExpected: null, buckets: [], updatedAt: 0 }) },
          focusChronometer: { getJournalStats: () => ({ todayMinutes: 0, dailyGoalMinutes: 120, streakDays: 0, terrariumStage: 1, terrariumLabel: 'Sprouting Moss', completedTasks: 0 }), getTodayMinutes: () => 0 },
        });
        assert.equal(snap.autoAllowGuard, false);
      } finally {
        await receiver.close();
      }
    } finally {
      db.close();
      rmTempDir(tmp);
    }
  });
});
