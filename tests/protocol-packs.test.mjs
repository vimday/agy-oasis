import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');

describe('Suite 1: @agy-oasis/protocol — Hooks v2, Config, Paths & Open Packs', () => {
  describe('Hook v2 input & wire envelope validation (all 6 events)', () => {
    const baseCommon = {
      conversationId: 'conv-1234',
      workspacePaths: ['/tmp/ws'],
      transcriptPath: '/Users/test/.gemini/antigravity/brain/conv-1234/.system_generated/logs/transcript.jsonl',
      artifactDirectoryPath: '/Users/test/.gemini/antigravity/brain/conv-1234',
      modelName: 'Gemini 4 Hydrogen (High)',
      cwd: '/tmp/ws',
    };

    const validInputs = [
      { ...baseCommon, hookEventName: 'SessionStart' },
      { ...baseCommon, hookEventName: 'PreInvocation', invocationNum: 1, initialNumSteps: 0 },
      { ...baseCommon, hookEventName: 'PreToolUse', toolCall: { id: 'tc-1', name: 'read_file', args: { Path: '/a' } }, stepIdx: 3 },
      { ...baseCommon, hookEventName: 'PostToolUse', toolCall: { id: 'tc-1', name: 'read_file' }, stepIdx: 3, error: null },
      { ...baseCommon, hookEventName: 'PostInvocation', invocationNum: 1, initialNumSteps: 4 },
      {
        ...baseCommon,
        hookEventName: 'Stop',
        executionNum: 2,
        terminationReason: 'NO_TOOL_CALL',
        error: false,
        fullyIdle: true,
        continuationActive: false,
      },
    ];

    it('accepts all 6 Hook v2 input payloads', () => {
      for (const payload of validInputs) {
        const parsed = protocol.HookInputSchema.parse(payload);
        assert.equal(parsed.hookEventName, payload.hookEventName);
      }
    });

    it('rejects unknown hookEventName and missing required toolCall on PreToolUse/PostToolUse', () => {
      assert.throws(() => protocol.HookInputSchema.parse({ hookEventName: 'UnknownHook' }));
      assert.throws(() => protocol.HookInputSchema.parse({ hookEventName: 'PreToolUse' }));
      assert.throws(() => protocol.HookInputSchema.parse({ hookEventName: 'PostToolUse', stepIdx: 1 }));
    });

    it('validates HookEventEnvelopeSchema v2 and rejects wrong schema version', () => {
      const env = protocol.HookEventEnvelopeSchema.parse({
        v: 2,
        tsMs: Date.now(),
        hookEventName: 'PostToolUse',
        conversationId: 'conv-1',
        toolCall: { id: 'tc-9', name: 'run_command' },
        stepIdx: 5,
        error: null,
      });
      assert.equal(env.v, 2);
      assert.equal(env.toolCall?.name, 'run_command');

      assert.throws(() =>
        protocol.HookEventEnvelopeSchema.parse({
          v: 1,
          tsMs: Date.now(),
          hookEventName: 'SessionStart',
        }),
      );
    });

    it('normalizes hook errors ignoring null, false, and empty/whitespace strings', () => {
      assert.equal(protocol.normalizeHookError(undefined), undefined);
      assert.equal(protocol.normalizeHookError(null), undefined);
      assert.equal(protocol.normalizeHookError(false), undefined);
      assert.equal(protocol.normalizeHookError(''), undefined);
      assert.equal(protocol.normalizeHookError('   '), undefined);
      assert.equal(protocol.normalizeHookError(true), 'error');
      assert.equal(protocol.normalizeHookError(' EACCES '), 'EACCES');
    });

    it('infers source product accurately across App, CLI, IDE, and unknown paths', () => {
      assert.equal(
        protocol.inferHookSourceProduct({ transcriptPath: '/home/u/.gemini/antigravity-cli/brain/c/t.jsonl' }),
        'cli',
      );
      assert.equal(
        protocol.inferHookSourceProduct({ transcriptPath: '/home/u/.gemini/antigravity/brain/c/t.jsonl' }),
        'app',
      );
      assert.equal(
        protocol.inferHookSourceProduct({ artifactDirectoryPath: '/home/u/.gemini/antigravity-ide/brain/c' }),
        'ide',
      );
      assert.equal(protocol.inferHookSourceProduct({}), 'unknown');
    });

    it('enforces strict camelCase protojson outputs and rejects unknown keys', () => {
      assert.deepEqual(protocol.EmptyHookOutputSchema.parse({}), {});
      assert.throws(() => protocol.EmptyHookOutputSchema.parse({ unexpected: true }));
      assert.deepEqual(
        protocol.PreToolUseOutputSchema.parse({ decision: 'allow', reason: 'safe' }),
        { decision: 'allow', reason: 'safe' },
      );
      assert.throws(() =>
        protocol.PreToolUseOutputSchema.parse({ snake_case_bad: true }),
      );
    });
  });

  describe('OasisConfig & Scene Presets', () => {
    it('constructs Quiet Luxury Studio default matching OasisConfigSchema.parse({}) and preserves Zen preset', () => {
      const cfg = protocol.createDefaultOasisConfig();
      const parsed = protocol.OasisConfigSchema.parse({});
      assert.deepEqual(cfg, parsed);
      assert.equal(cfg.version, 2);
      assert.equal(cfg.scene, 'studio');
      // Non-invasive invariants
      assert.equal(cfg.theme.applyToHost, false);
      assert.equal(cfg.theme.enabled, false);
      assert.equal(cfg.theme.params.mode, 'auto');
      assert.equal(cfg.locale.locale, 'auto');
      assert.equal(cfg.locale.translateHostUi, false);
      assert.equal(cfg.sensory.fpsCap, 0);
      assert.equal(cfg.sensory.muted, true);
      // Atelier-aligned OKLCH defaults
      assert.equal(cfg.theme.preset, 'atelier');
      assert.equal(cfg.theme.params.surfaceHue, 80);
      assert.equal(cfg.theme.params.surfaceChroma, 0.0045);
      assert.equal(cfg.theme.params.baseL, 0.964);
      assert.equal(cfg.theme.params.stepDeltaL, 0.022);
      assert.equal(cfg.theme.params.accentHue, 266);
      assert.equal(cfg.theme.params.accentChroma, 0.105);
      assert.equal(cfg.theme.params.warmth, 0.03);
      assert.equal(cfg.theme.params.contrast, 1.03);
      // Curated Studio defaults
      assert.equal(cfg.theme.borderBeamEnabled, false);
      assert.equal(cfg.theme.sidebarBeamStyle, 'sweep');
      assert.equal(cfg.theme.perimeterRingEnabled, true);
      assert.equal(cfg.sensory.entityMode, 'instrument');
      assert.equal(cfg.sensory.instrumentArchetype, 'progress-orb');
      assert.equal(cfg.sensory.pianoMode, 'band');
      assert.equal(cfg.sensory.acousticEngine, 'felt');
      assert.equal(cfg.sensory.volume, 0.45);
      assert.equal(cfg.sensory.pianoTypingMode, 'melody');
      assert.equal(cfg.sensory.pianoMelodyTrack, 'clair-de-lune');
      assert.equal(cfg.sensory.socialTheater, false);
      assert.equal(cfg.sensory.terrariumProps, false);
      assert.equal(cfg.sensory.crowns, false);
      assert.equal(cfg.telemetry.hudShowCtx, true);
      assert.equal(cfg.telemetry.hudShowQuota, true);
      assert.equal(cfg.telemetry.hudShowSpeed, true);
      assert.equal(cfg.telemetry.hudShowGitBar, false);

      // Explicit Zen preset remains quiet zero-clutter
      const zen = protocol.createDefaultOasisConfig('zen');
      assert.equal(zen.scene, 'zen');
      assert.equal(zen.theme.applyToHost, false);
      assert.equal(zen.theme.borderBeamEnabled, false);
      assert.equal(zen.theme.sidebarBeamStyle, 'off');
      assert.equal(zen.theme.perimeterRingEnabled, false);
      assert.equal(zen.sensory.entityMode, 'off');
      assert.equal(zen.sensory.pianoMode, 'off');
      assert.equal(zen.sensory.acousticEngine, 'off');
      assert.equal(zen.sensory.muted, true);
      assert.equal(zen.telemetry.hudShowSpeed, false);
      assert.equal(zen.telemetry.hudShowGitBar, false);
    });

    it('applies Studio, Stage, and Zen presets cleanly without losing unrelated settings', () => {
      const base = protocol.OasisConfigSchema.parse({
        telemetry: { currency: 'JPY', dailyGoalMinutes: 180 },
      });
      const studio = protocol.applyScenePreset(base, 'studio');
      assert.equal(studio.version, 2);
      assert.equal(studio.scene, 'studio');
      assert.equal(studio.theme.applyToHost, false);
      assert.equal(studio.theme.perimeterRingEnabled, true);
      assert.equal(studio.theme.borderBeamEnabled, false);
      assert.equal(studio.theme.sidebarBeamStyle, 'sweep');
      assert.equal(studio.sensory.pianoMode, 'band');
      assert.equal(studio.sensory.entityMode, 'instrument');
      assert.equal(studio.sensory.instrumentArchetype, 'progress-orb');
      assert.equal(studio.sensory.acousticEngine, 'felt');
      assert.equal(studio.sensory.muted, true);
      assert.equal(studio.sensory.terrariumProps, false);
      assert.equal(studio.sensory.crowns, false);
      assert.equal(studio.sensory.socialTheater, false);
      assert.equal(studio.telemetry.currency, 'JPY');
      assert.equal(studio.telemetry.hudShowSpeed, true);
      assert.equal(studio.telemetry.hudShowGitBar, false);

      const stage = protocol.applyScenePreset(studio, 'stage');
      assert.equal(stage.scene, 'stage');
      assert.equal(stage.theme.applyToHost, false);
      assert.equal(stage.sensory.pianoMode, 'piano');
      assert.equal(stage.sensory.entityMode, 'companion');
      assert.equal(stage.sensory.acousticEngine, 'felt');
      assert.equal(stage.sensory.muted, false);
      assert.equal(stage.theme.borderBeamEnabled, true);
      assert.equal(stage.theme.sidebarBeamStyle, 'pulse-outside');
      assert.equal(stage.theme.perimeterRingEnabled, true);
      assert.equal(stage.sensory.socialTheater, true);
      assert.equal(stage.sensory.terrariumProps, true);
      assert.equal(stage.sensory.crowns, false);
      assert.equal(stage.telemetry.dailyGoalMinutes, 180);

      const zen = protocol.applyScenePreset(stage, 'zen');
      assert.equal(zen.scene, 'zen');
      assert.equal(zen.sensory.acousticEngine, 'off');
      assert.equal(zen.sensory.muted, true);
      assert.equal(zen.telemetry.dailyGoalMinutes, 180);
    });

    it('validates all 13 locales, 42 theme presets, 20 piano modes, 10 melody tracks, 16 currencies, origamiForm, loop mode & partial OKLCH patches', () => {
      assert.equal(protocol.LocaleCodeSchema.options.length, 13);
      assert.equal(protocol.ThemePresetIdSchema.options.length, 42);
      assert.deepEqual(protocol.ThemePresetIdSchema.options, [
        'atelier', 'folio', 'inkslate', 'nocturne', 'monolith', 'kanso', 'ocean', 'flexoki', 'kanagawa', 'rams', 'velvet', 'prism', 'celadon', 'aperture', 'mist', 'alabaster', 'latte', 'solarized', 'sakura', 'porcelain', 'matcha', 'washi', 'travertine',
        'onyx', 'palenight', 'oceanic', 'darker', 'moss', 'obsidian', 'vesper', 'spacewalk', 'cyberpunk',
        'dracula', 'tokyonight', 'nord', 'catppuccin', 'gruvbox', 'rosepine', 'carbon', 'verdigris', 'bordeaux', 'titanium',
      ]);
      assert.deepEqual(protocol.PianoModeSchema.options, [
        'off', 'melodyhop', 'band', 'caustic', 'kintsugi', 'murmur', 'pendulum', 'chladni', 'origami', 'celestial', 'koi', 'arcade', 'ferro', 'duel', 'cyberrun', 'piano', 'spectrum', 'pulse', 'spacewalk', 'cyberpunk',
      ]);
      assert.equal(protocol.CurrencyCodeSchema.options.length, 16);
      assert.deepEqual(protocol.OrigamiFormSchema.options, ['cat', 'crane', 'fox']);
      assert.deepEqual(protocol.PianoMelodyLoopModeSchema.options, ['repeat', 'queue']);
      assert.throws(() => protocol.OasisConfigSchema.parse({ scene: 'invalid-scene' }));
      assert.throws(() =>
        protocol.OasisConfigSchema.parse({ theme: { params: { baseL: 1.5 } } }),
      );

      const defaults = protocol.OasisConfigSchema.parse({});
      assert.equal(defaults.locale.locale, 'auto');
      assert.equal(defaults.locale.translateHostUi, false);
      assert.equal(defaults.telemetry.hudShowCompactButton, false);
      assert.equal(defaults.telemetry.hudShowExportMd, false);
      assert.equal(defaults.sensory.origamiForm, 'cat');
      assert.equal(defaults.sensory.pianoTypingMode, 'melody');
      assert.equal(defaults.sensory.pianoMelodyTrack, 'clair-de-lune');
      assert.equal(defaults.sensory.pianoMelodyLoop, 'repeat');
      assert.equal(defaults.theme.customCssThemeId, null);
      assert.deepEqual(defaults.enabledPackIds, {});
      assert.equal(defaults.composer.showSidebarNavEntry, true);
      assert.equal(defaults.composer.pinOverviewPanel, false);
      assert.equal(defaults.composer.showOverviewQuota, true);
      assert.equal(protocol.LocalePreferenceSchema.parse('auto'), 'auto');
      assert.equal(protocol.LocalePreferenceSchema.parse('zh-CN'), 'zh-CN');
      assert.deepEqual(protocol.PianoTypingModeSchema.options, ['keymap', 'melody']);
      assert.deepEqual(protocol.PianoMelodyTrackSchema.options, [
        'nocturne', 'antigravity', 'clair-de-lune', 'gymnopedie',
        'canon', 'fur-elise', 'moonlight', 'minuet', 'prelude-c', 'gnossienne',
      ]);

      // Scene presets must NEVER opt-in or mutate theme.applyToHost
      for (const preset of ['zen', 'studio', 'stage']) {
        assert.equal(
          protocol.SCENE_PRESET_PATCHES[preset].theme?.applyToHost,
          undefined,
          `SCENE_PRESET_PATCHES.${preset}.theme.applyToHost must remain undefined`,
        );
      }

      // Scene preset switches must preserve user's chosen pianoTypingMode, pianoMelodyTrack & pianoMelodyLoop
      const customTrack = protocol.OasisConfigSchema.parse({
        sensory: { pianoTypingMode: 'keymap', pianoMelodyTrack: 'prelude-c', pianoMelodyLoop: 'queue' },
      });
      for (const preset of ['zen', 'studio', 'stage']) {
        const applied = protocol.applyScenePreset(customTrack, preset);
        assert.equal(applied.sensory.pianoTypingMode, 'keymap');
        assert.equal(applied.sensory.pianoMelodyTrack, 'prelude-c');
        assert.equal(applied.sensory.pianoMelodyLoop, 'queue');
      }

      // Partial OKLCH patch + applyToHost / enabled / resetToNative / locale / hudShowExportMd / piano melody
      const patch = protocol.OasisConfigPatchSchema.parse({
        locale: { locale: 'auto', translateHostUi: false },
        telemetry: { hudShowExportMd: true },
        theme: {
          preset: 'cyberpunk',
          applyToHost: true,
          enabled: true,
          resetToNative: false,
          customCssThemeId: 'custom',
          params: { accentHue: 240 },
        },
        sensory: {
          origamiForm: 'fox',
          pianoMode: 'spacewalk',
          pianoTypingMode: 'melody',
          pianoMelodyTrack: 'gnossienne',
          pianoMelodyLoop: 'queue',
        },
        enabledPackIds: { 'prismpet-pack': true },
      });
      assert.equal(patch.locale?.locale, 'auto');
      assert.equal(patch.locale?.translateHostUi, false);
      assert.equal(patch.telemetry?.hudShowExportMd, true);
      assert.equal(patch.theme?.preset, 'cyberpunk');
      assert.equal(patch.theme?.params?.accentHue, 240);
      assert.equal(patch.theme?.customCssThemeId, 'custom');
      assert.equal(patch.sensory?.origamiForm, 'fox');
      assert.equal(patch.sensory?.pianoMode, 'spacewalk');
      assert.equal(patch.sensory?.pianoTypingMode, 'melody');
      assert.equal(patch.sensory?.pianoMelodyTrack, 'gnossienne');
      assert.equal(patch.sensory?.pianoMelodyLoop, 'queue');
      assert.equal(patch.enabledPackIds?.['prismpet-pack'], true);
      assert.equal(protocol.OasisConfigPatchSchema.parse({ sensory: { pianoMode: 'cyberrun' } }).sensory?.pianoMode, 'cyberrun');
    });
  });

  describe('All 5 Open Pack Schemas + Path-Traversal & Size Guards', () => {
    const validMeta = {
      id: 'kanso-pack-1',
      name: 'Kanso Pack',
      version: '1.0.0',
      author: 'Oasis',
    };

    it('validates EntityPack, SoundPack, ThemePack, ScenePack, and RulesPack', () => {
      const entity = protocol.AnyPackSchema.parse({
        kind: 'entity',
        meta: validMeta,
        archetype: 'companion',
        tier: 'pixel32',
        states: {
          idle: { sprite: 'sprites/idle.png', frames: 4, loop: true },
          working: { sprite: 'sprites/work.webp', frames: 8, loop: true },
        },
      });
      assert.equal(entity.kind, 'entity');

      const sound = protocol.AnyPackSchema.parse({
        kind: 'sound',
        meta: { ...validMeta, id: 'felt-pack' },
        engine: 'felt',
        harmonicScale: 'Dmaj9',
        samples: {
          complete: { file: 'audio/chime.wav', gain: 0.8 },
        },
      });
      assert.equal(sound.kind, 'sound');

      const theme = protocol.AnyPackSchema.parse({
        kind: 'theme',
        meta: { ...validMeta, id: 'mist-custom' },
        params: { mode: 'light', surfaceHue: 210, baseL: 0.96 },
        customCssFile: 'styles/overrides.css',
      });
      assert.equal(theme.kind, 'theme');

      const scene = protocol.AnyPackSchema.parse({
        kind: 'scene',
        meta: { ...validMeta, id: 'night-focus' },
        basePreset: 'studio',
        overrides: { sensory: { muted: true } },
      });
      assert.equal(scene.kind, 'scene');

      const rules = protocol.AnyPackSchema.parse({
        kind: 'rules',
        meta: { ...validMeta, id: 'calm-rules' },
        rules: [
          {
            id: 'notify-stop',
            name: 'Chime on Stop',
            when: { event: 'Stop', minDurationMs: 5000 },
            then: [
              { type: 'chime', slot: 'complete', gain: 0.5 },
              { type: 'setMood', mood: 'happy', durationMs: 2000 },
            ],
          },
        ],
      });
      assert.equal(rules.kind, 'rules');
    });

    it('rejects path traversal, absolute paths, Windows backslashes, null bytes, and reserved names', () => {
      const unsafePaths = [
        '../secret.png',
        'sprites/../../etc/passwd.png',
        '/etc/passwd.png',
        'C:\\Windows\\evil.png',
        'sprites\\idle.png',
        'sprites/idle\0.png',
        './sprites/idle.png',
        'sprites//idle.png',
        'CON.png',
        'nul.png',
        'sprites/AUX.png',
        'sprites/con.tar.png',
      ];
      for (const bad of unsafePaths) {
        assert.equal(
          protocol.isSafeRelativePath(bad),
          false,
          `Expected isSafeRelativePath(${JSON.stringify(bad)}) to be false`,
        );
        assert.throws(() =>
          protocol.EntityPackSchema.parse({
            kind: 'entity',
            meta: validMeta,
            states: { idle: { sprite: bad } },
          }),
          `Expected EntityPackSchema to reject ${JSON.stringify(bad)}`,
        );
      }

      for (const badId of ['../evil', 'UpperCase', 'con', 'nul.1', 'a/b', 'a..b', '']) {
        assert.equal(
          protocol.isSafePackId(badId),
          false,
          `Expected isSafePackId(${JSON.stringify(badId)}) to be false`,
        );
      }
    });

    it('rejects disallowed extensions and unknown keys in strict pack schemas', () => {
      assert.throws(() =>
        protocol.EntityPackSchema.parse({
          kind: 'entity',
          meta: validMeta,
          states: { idle: { sprite: 'sprites/script.js' } },
        }),
      );
      assert.throws(() =>
        protocol.SoundPackSchema.parse({
          kind: 'sound',
          meta: validMeta,
          samples: { bad: { file: 'audio/payload.sh' } },
        }),
      );
      assert.throws(() =>
        protocol.ThemePackSchema.parse({
          kind: 'theme',
          meta: validMeta,
          params: {},
          extraInjectedField: true,
        }),
      );
    });

    it('enforces 256 KiB JSON and custom CSS size limits', () => {
      const okPayload = 'a'.repeat(protocol.PACK_MAX_JSON_BYTES);
      assert.doesNotThrow(() => protocol.assertPackJsonByteLimit(okPayload));

      const oversized = 'a'.repeat(protocol.PACK_MAX_JSON_BYTES + 1);
      assert.throws(() => protocol.assertPackJsonByteLimit(oversized));

      // Multibyte UTF-8 exceeding 256 KiB byte cap
      const multiByteOver = '中'.repeat(Math.ceil(protocol.PACK_MAX_JSON_BYTES / 3) + 10);
      assert.throws(() => protocol.assertPackJsonByteLimit(multiByteOver));

      assert.throws(() =>
        protocol.ThemePackSchema.parse({
          kind: 'theme',
          meta: validMeta,
          params: {},
          customCssInline: 'x'.repeat(protocol.CUSTOM_CSS_MAX_BYTES + 1),
        }),
      );

      // Multibyte UTF-8 customCssInline exceeding 256 KiB byte cap despite fewer UTF-16 chars
      assert.throws(() =>
        protocol.ThemePackSchema.parse({
          kind: 'theme',
          meta: validMeta,
          params: {},
          customCssInline: '/* ' + '中'.repeat(Math.ceil(protocol.CUSTOM_CSS_MAX_BYTES / 3) + 10) + ' */',
        }),
      );
    });
  });

  describe('Shared Paths & Product-Split $PLUGIN_DATA Resolution', () => {
    it('separates shared ~/.gemini/oasis from product-local $PLUGIN_DATA', () => {
      const fakeHome = path.resolve('/fake/home');
      const appPaths = protocol.getOasisPaths(
        { HOME: '/fake/home' },
        'app',
      );
      const cliPaths = protocol.getOasisPaths(
        { HOME: '/fake/home' },
        'cli',
      );

      assert.equal(appPaths.oasisHome, path.join(fakeHome, '.gemini', 'oasis'));
      assert.equal(cliPaths.oasisHome, path.join(fakeHome, '.gemini', 'oasis'));
      assert.equal(appPaths.dbPath, cliPaths.dbPath);
      assert.equal(
        appPaths.serverInfoPath,
        path.join(fakeHome, '.gemini', 'antigravity', 'plugin_data', 'agy-oasis', 'server_info.json'),
      );
      assert.equal(
        cliPaths.serverInfoPath,
        path.join(fakeHome, '.gemini', 'antigravity-cli', 'plugin_data', 'agy-oasis', 'server_info.json'),
      );
      // Never points at ~/.gemini/config/config.json
      assert.notEqual(appPaths.configPath, path.join(fakeHome, '.gemini', 'config', 'config.json'));
    });

    it('respects AGY_OASIS_HOME and PLUGIN_DATA overrides', () => {
      const p = protocol.getOasisPaths({
        HOME: '/fake/home',
        AGY_OASIS_HOME: '/custom/oasis',
        PLUGIN_DATA: '/custom/pdata',
      });
      assert.equal(p.oasisHome, path.resolve('/custom/oasis'));
      assert.equal(p.serverInfoPath, path.join(path.resolve('/custom/pdata'), 'server_info.json'));
    });
  });

  describe('RPC Schema Map completeness', () => {
    it('covers all canonical domains and includes V2.0 RPCs (80 RPCs incl. host.bridgeScope & rollbackStepIndex=-1)', () => {
      const methods = Object.keys(protocol.RpcSchemaMap);
      assert.ok(methods.length >= 80, `Expected >=80 canonical RPCs, got ${methods.length}`);
      const domains = new Set(methods.map((m) => m.split('.')[0]));
      for (const expected of [
        'telemetry', 'settings', 'theme', 'sensory', 'packs', 'stage', 'host',
        'accounts', 'proxy', 'sync', 'ai', 'external',
        'preview', 'session', 'git', 'runtime',
      ]) {
        assert.ok(domains.has(expected), `Missing RPC domain: ${expected}`);
      }
      for (const reqMethod of [
        'telemetry.getSnapshot', 'telemetry.getDiagnostics', 'sensory.pianoNotes', 'stage.emit',
        'packs.toggle', 'accounts.captureCurrent', 'accounts.setAutoSwitch', 'sync.run',
        'sync.webdavSetPassword', 'preview.officeList', 'studio.getSnapshot', 'rules.list',
        'rules.save', 'system.relaunch', 'system.getVersionInfo', 'host.bridgeScope', 'host.reportAppearance',
      ]) {
        assert.ok(reqMethod in protocol.RpcSchemaMap, `Missing required RPC: ${reqMethod}`);
      }
      assert.deepEqual(
        protocol.RpcSchemaMap['accounts.setAutoSwitch'].params.parse({ enabled: true, thresholdPct: 15 }),
        { enabled: true, thresholdPct: 15 },
      );
      assert.deepEqual(
        protocol.RpcSchemaMap['sync.webdavSetPassword'].result.parse({ ok: true, hasPassword: true }),
        { ok: true, hasPassword: true },
      );
      assert.deepEqual(
        protocol.RpcSchemaMap['preview.officeList'].result.parse({ ok: true, files: ['report.xlsx'] }),
        { ok: true, files: ['report.xlsx'] },
      );
      assert.deepEqual(
        protocol.RpcSchemaMap['rules.save'].result.parse({ ok: true, count: 2 }),
        { ok: true, count: 2 },
      );
      assert.deepEqual(
        protocol.RpcSchemaMap['system.getVersionInfo'].result.parse({
          ok: true,
          currentVersion: '1.0.0',
          protocolVersion: '1.0.0',
          nodeVersion: 'v22.13.0',
          uptimeSec: 42,
        }),
        { ok: true, currentVersion: '1.0.0', protocolVersion: '1.0.0', nodeVersion: 'v22.13.0', uptimeSec: 42 },
      );
      assert.deepEqual(
        protocol.RpcSchemaMap['accounts.captureCurrent'].params.parse({ label: 'Work' }),
        { label: 'Work' },
      );
      assert.deepEqual(
        protocol.RpcSchemaMap['accounts.captureCurrent'].result.parse({ ok: true }),
        { ok: true },
      );
      assert.ok(
        protocol.RpcSchemaMap['sensory.pianoNotes'].params.parse({ notes: [[60, 90, 0, 320]], volume: 0.8 }),
      );
      assert.ok(protocol.RpcSchemaMap['stage.emit'].params.parse({ event: 'pulse', payload: { x: 0.5 } }));
      assert.deepEqual(
        protocol.RpcSchemaMap['stage.emit'].result.parse({ ok: true, opened: true, targetId: 'hub-1', reason: 'navigated' }),
        { ok: true, opened: true, targetId: 'hub-1', reason: 'navigated' },
      );
      assert.deepEqual(
        protocol.RpcSchemaMap['telemetry.getDiagnostics'].params.parse({ limit: 50, category: 'cdp' }),
        { limit: 50, category: 'cdp' },
      );
      assert.ok(protocol.RpcSchemaMap['packs.toggle'].params.parse({ id: 'my-pack', enabled: false }));
      assert.ok(protocol.RpcSchemaMap['sync.run'].params.parse({ target: 'webdav' }));
      assert.ok(protocol.RpcSchemaMap['host.bridgeScope'].params.parse({ force: true }));
      assert.deepEqual(
        protocol.RpcSchemaMap['host.reportAppearance'].params.parse({
          isDark: true,
          vars: { '--background': '#1A1B26', '--primary': '#7AA2F7' },
          lang: 'en',
        }),
        { isDark: true, vars: { '--background': '#1A1B26', '--primary': '#7AA2F7' }, lang: 'en' },
      );
      assert.throws(() =>
        protocol.RpcSchemaMap['host.reportAppearance'].params.parse({
          isDark: true,
          vars: {},
          lang: 'xx-INVALID',
        }),
      );
      assert.ok(
        protocol.RpcSchemaMap['session.editResend'].params.parse({
          conversationId: 'conv-1',
          rollbackStepIndex: -1,
          text: 'Turn 1 edited',
        }),
      );
      assert.ok(
        protocol.RpcSchemaMap['session.exportMarkdown'].result.parse({
          ok: true,
          filename: 'conv-1.md',
          markdown: '# Title',
          turnCount: 2,
          bytes: 7,
        }),
      );
    });
  });

  describe('V5.0 TelemetrySnapshot extensions, Daily Focus Recap & Store migration', () => {
    it('accepts optional usage, heatmap, and activeSubagentCount on TelemetrySnapshotSchema', () => {
      const baseSnap = {
        tsMs: Date.now(),
        conversations: [],
        quota: { fetchedAt: Date.now() },
        safety: {},
        focus: { date: '2026-12-19' },
      };
      // Backward-compatible without optional V5 fields
      assert.equal(protocol.TelemetrySnapshotSchema.parse(baseSnap).usage, undefined);

      // With V5 fields populated
      const richSnap = protocol.TelemetrySnapshotSchema.parse({
        ...baseSnap,
        usage: { window: '7d', totalRequests: 42, totalInputTokens: 120_000, totalCostUsd: 1.85 },
        heatmap: [{ date: '2026-12-19', turns: 18, focusMinutes: 95, level: 3 }],
        activeSubagentCount: 2,
      });
      assert.equal(richSnap.usage?.totalRequests, 42);
      assert.equal(richSnap.heatmap?.[0]?.level, 3);
      assert.equal(richSnap.activeSubagentCount, 2);
      assert.throws(() =>
        protocol.TelemetrySnapshotSchema.parse({
          ...baseSnap,
          heatmap: [{ date: '2026-12-19', turns: 1, focusMinutes: 5, level: 9 }],
        }),
      );
    });

    it('formats paste-ready Daily Focus Recap Markdown via formatDailyFocusRecapMarkdown', () => {
      const md = protocol.formatDailyFocusRecapMarkdown({
        date: '2026-12-19',
        scene: 'studio',
        focusMinutes: 95,
        goalMinutes: 120,
        streakDays: 6,
        terrariumTier: 'grove',
        turnsCompleted: 28,
        totalRequests: 44,
        totalTokens: 1_250_000,
        cacheHitRate: 0.84,
        costUsd: 2.34,
        quota5hRemainingPct: 88,
        quota7dRemainingPct: 79,
        topModels: [{ model: 'Gemini 4 Hydrogen', requests: 30, tokens: 950_000, costUsd: 1.9 }],
        activeSessions: [{ title: 'Ship V5.0 Gold Master', source: 'app', model: 'Gemini 4', ctxPct: 42 }],
      });
      assert.match(md, /^# Oasis Daily Focus Recap — 2026-12-19/m);
      assert.match(md, /\*\*Scene\*\*: Studio/);
      assert.match(md, /1h 35m \/ 2h goal.*6d streak/);
      assert.match(md, /1\.3M tokens · 44 requests · \$2\.34 USD ref · 84% cache hit/);
      assert.match(md, /5h 88% remaining · 7d 79% remaining/);
      assert.match(md, /## Top Models\n- Gemini 4 Hydrogen/);
      assert.match(md, /## Active Sessions\n- Ship V5\.0 Gold Master/);
    });

    it('migrates pre-V5 configs to include sensory.pianoMelodyLoop="repeat" idempotently', async () => {
      const store = await loadWorkspaceModule('store');
      const preV5 = {
        version: 2,
        theme: { applyToHost: false },
        locale: { locale: 'auto', translateHostUi: false },
        telemetry: { hudShowExportMd: false },
        sensory: { pianoTypingMode: 'melody', pianoMelodyTrack: 'canon' },
      };
      const first = store.migrateRawConfig(preV5);
      assert.equal(first.migrated, true);
      assert.equal(first.value.sensory.pianoMelodyLoop, 'repeat');
      assert.equal(first.value.sensory.pianoMelodyTrack, 'canon');
      assert.equal(store.migrateRawConfig(first.value).migrated, false);
    });
  });
});
