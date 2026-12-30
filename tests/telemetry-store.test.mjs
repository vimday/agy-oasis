import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import {
  loadWorkspaceModule,
  makeTempDir,
  pbFieldBytes,
  pbFieldVarint,
  pbMessage,
  rmTempDir,
} from './_helpers.mjs';

const store = await loadWorkspaceModule('store');
const telemetry = await loadWorkspaceModule('telemetry');

/**
 * Independently builds a synthetic Antigravity conversation protobuf `gen_metadata` blob
 * matching verified Antigravity 2.31+ field tags.
 */
function buildSyntheticGenMetadata({
  executionId = 'exec-1',
  stepIndices = [1, 2],
  modelEnum = 1525, // Gemini 4 Hydrogen (High)
  modelName = '',
  requestId = 'req-abc-1',
  inputTokens = 12000,
  cacheReadTokens = 48000,
  outputTokens = 1500,
  thinkingTokens = 400,
  responseTokens = 1100,
  usedTokens = 60000,
  maxTokens = 1_000_000,
  ttftSec = 1,
  ttftNanos = 250_000_000,
  streamSec = 3,
  streamNanos = 500_000_000,
  executionModelEnum = 1525,
} = {}) {
  const usage = pbMessage([
    pbFieldVarint(2, inputTokens),
    pbFieldVarint(3, outputTokens),
    pbFieldVarint(5, cacheReadTokens),
    pbFieldVarint(6, 1),
    pbFieldVarint(9, thinkingTokens),
    pbFieldVarint(10, responseTokens),
    pbFieldBytes(13, 'standard'),
  ]);
  const reqMapEntry = pbMessage([
    pbFieldBytes(1, 'request_id'),
    pbFieldBytes(2, requestId),
  ]);
  const group0 = pbMessage([
    pbFieldBytes(1, 'System Prompt'),
    pbFieldVarint(4, 15000),
    pbFieldBytes(5, pbMessage([pbFieldBytes(1, 'Core Instructions'), pbFieldVarint(3, 15000)])),
  ]);
  const group1 = pbMessage([
    pbFieldBytes(1, 'Conversation History'),
    pbFieldVarint(4, 45000),
  ]);
  const breakdown = pbMessage([pbFieldBytes(1, group0), pbFieldBytes(1, group1)]);
  const ctxMeta = pbMessage([
    pbFieldVarint(1, usedTokens),
    pbFieldBytes(3, breakdown),
    pbFieldVarint(4, maxTokens),
  ]);
  const chatStart = pbMessage([pbFieldBytes(10, ctxMeta)]);
  const ttft = pbMessage([pbFieldVarint(1, ttftSec), pbFieldVarint(2, ttftNanos)]);
  const streaming = pbMessage([pbFieldVarint(1, streamSec), pbFieldVarint(2, streamNanos)]);

  const chatParts = [
    pbFieldVarint(3, modelEnum),
    pbFieldBytes(4, usage),
    pbFieldBytes(9, chatStart),
    pbFieldBytes(11, ttft),
    pbFieldBytes(12, streaming),
    pbFieldBytes(20, reqMapEntry),
  ];
  if (modelName) chatParts.push(pbFieldBytes(21, modelName));
  const chat = pbMessage(chatParts);

  const planExec = pbMessage([pbFieldVarint(1, executionModelEnum)]);
  const plannerCfg = pbMessage([pbFieldBytes(60, planExec)]);

  const parts = [
    pbFieldBytes(1, chat),
    ...stepIndices.map((idx) => pbFieldVarint(2, idx)),
    pbFieldBytes(3, plannerCfg),
    pbFieldBytes(4, executionId),
  ];
  return pbMessage(parts);
}

function buildSyntheticStepMetadata(createdSec, completedSec, toolCallId = '') {
  const createdTs = pbMessage([pbFieldVarint(1, createdSec), pbFieldVarint(2, 0)]);
  const completedTs = pbMessage([pbFieldVarint(1, completedSec), pbFieldVarint(2, 0)]);
  const parts = [pbFieldBytes(1, createdTs), pbFieldBytes(8, completedTs)];
  if (toolCallId) {
    parts.push(pbFieldBytes(4, pbMessage([pbFieldBytes(1, toolCallId)])));
  }
  return pbMessage(parts);
}

function buildSyntheticCheckpointPayload(summaryText) {
  const cp = summaryText
    ? pbMessage([pbFieldBytes(5, summaryText)])
    : pbMessage([pbFieldBytes(4, 'early-title-only')]);
  return pbMessage([pbFieldBytes(30, cp)]);
}

function buildSyntheticPlannerStepPayload(toolCallIds) {
  const calls = toolCallIds.map((id) => pbFieldBytes(7, pbMessage([pbFieldBytes(1, id)])));
  return pbMessage([pbFieldBytes(20, pbMessage(calls))]);
}

function buildSyntheticWorkspaceBlob(uri) {
  const ws = pbMessage([pbFieldBytes(1, uri)]);
  return pbMessage([pbFieldBytes(1, ws)]);
}

function populateSyntheticConversationDb(dbPath, { walMode = false, workspaceUri = 'file:///Users/dev/project-alpha', requestId = 'req-1', inputTokens = 10000 } = {}) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  if (walMode) {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;');
  }
  db.exec(`
    CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);
    CREATE TABLE trajectory_metadata_blob (id TEXT PRIMARY KEY, data BLOB);
  `);
  db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(
    0,
    buildSyntheticGenMetadata({ requestId, inputTokens, stepIndices: [1, 2] }),
  );
  // Planner step (step_type=15)
  db.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)').run(
    1,
    15,
    3,
    buildSyntheticStepMetadata(1_730_000_000, 1_730_000_005),
    buildSyntheticPlannerStepPayload(['tc-alpha', 'tc-beta']),
  );
  // Non-compaction checkpoint (step_type=23, no field 5 summary)
  db.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)').run(
    2,
    23,
    3,
    buildSyntheticStepMetadata(1_730_000_006, 1_730_000_007),
    buildSyntheticCheckpointPayload(''),
  );
  // Real compaction checkpoint (step_type=23, has field 5 summary)
  db.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)').run(
    3,
    23,
    3,
    buildSyntheticStepMetadata(1_730_000_010, 1_730_000_012),
    buildSyntheticCheckpointPayload('Compacted summary of prior turns and workspace state for continuation.'),
  );
  db.prepare("INSERT INTO trajectory_metadata_blob (id, data) VALUES ('main', ?)").run(
    buildSyntheticWorkspaceBlob(workspaceUri),
  );
  return db;
}

describe('Suite 3: @agy-oasis/store & @agy-oasis/telemetry', () => {
  describe('oasis.db WAL Migrations, SettingsStore, PackManager & RulesEngine', () => {
    it('creates WAL-mode oasis.db with 0o600 permissions, runs migrations, and persists all core tables', () => {
      const tmp = makeTempDir('oasis-db-test-');
      const dbPath = path.join(tmp, 'oasis.db');
      const db = new store.OasisDb({ dbPath });
      try {
        assert.ok(db.getMigrationVersion() >= 1);
        if (process.platform !== 'win32') {
          const mode = fs.statSync(dbPath).mode & 0o777;
          assert.equal(mode, 0o600, `Expected oasis.db mode 0600, got ${mode.toString(8)}`);
        }

        db.setSetting('scene', 'studio');
        assert.equal(db.getSetting('scene'), 'studio');

        const inserted = db.upsertRequestEvents([
          {
            id: 'evt-1',
            conversationId: 'conv-1',
            source: 'app',
            model: 'Gemini 4 Hydrogen (High)',
            timestampMs: 1_730_000_000_000,
            inputTokens: 5000,
            cacheReadTokens: 20000,
            outputTokens: 800,
            status: 'recorded',
          },
          {
            id: 'evt-2',
            conversationId: 'conv-2',
            source: 'cli',
            model: 'Claude Sonnet 4.6 (Thinking)',
            timestampMs: 1_730_000_060_000,
            inputTokens: 3000,
            cacheReadTokens: 10000,
            outputTokens: 600,
            status: 'recorded',
          },
        ]);
        assert.equal(inserted, 2);
        assert.equal(db.queryRequestEvents({ source: 'cli' }).length, 1);
        assert.equal(db.queryRequestEvents({}).length, 2);

        // SettingsStore preset switching + secret-stripped export
        const settings = new store.SettingsStore({ db, configPath: path.join(tmp, 'config.json') });
        assert.equal(settings.getConfig().scene, 'studio');
        settings.applyScenePreset('stage');
        assert.equal(settings.getConfig().scene, 'stage');
        assert.equal(settings.getConfig().sensory.pianoMode, 'piano');
        const exported = settings.exportConfig();
        assert.equal(exported.schema, 'agy-oasis-config/v1');
        assert.equal(exported.config.scene, 'stage');
        assert.equal(exported.config.version, 2);
        assert.equal(exported.config.theme.applyToHost, false);
      } finally {
        db.close();
        rmTempDir(tmp);
      }
    });

    it('migrates persisted v1 config to v2 idempotently, stopping host theme hijacking while preserving user settings', () => {
      const tmp = makeTempDir('oasis-v2-migrate');
      const dbPath = path.join(tmp, 'oasis.db');
      const configPath = path.join(tmp, 'config.json');
      const db = new store.OasisDb({ dbPath });
      assert.equal(db.dbPath, dbPath);
      try {
        const legacyV1 = {
          version: 1,
          scene: 'studio',
          locale: { locale: 'zh-CN', translateHostUi: true, customI18nEnabled: true },
          theme: {
            enabled: true,
            preset: 'mist',
            params: { mode: 'light', surfaceHue: 215, accentHue: 170 },
            customCssThemeId: 'my-custom',
          },
          sensory: { volume: 0.72 },
        };
        db.setSetting('oasis_config_v1', legacyV1);

        const settings = new store.SettingsStore({ db, configPath });
        const loaded = settings.getConfig();
        assert.equal(loaded.version, 2);
        assert.equal(loaded.theme.applyToHost, false);
        assert.equal(loaded.theme.enabled, false);
        assert.equal(loaded.theme.preset, 'mist');
        assert.equal(loaded.theme.params.mode, 'auto');
        assert.equal(loaded.theme.params.surfaceHue, 215);
        assert.equal(loaded.theme.params.accentHue, 170);
        assert.equal(loaded.theme.customCssThemeId, 'my-custom');
        assert.equal(loaded.scene, 'studio');
        assert.equal(loaded.locale.locale, 'zh-CN');
        assert.equal(loaded.sensory.volume, 0.72);

        // Persisted back to SQLite + mirrored config.json once on first load
        const storedInDb = db.getSetting('oasis_config_v1');
        assert.equal(storedInDb.version, 2);
        assert.equal(storedInDb.theme.applyToHost, false);
        const mirrored = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        assert.equal(mirrored.version, 2);
        assert.equal(mirrored.theme.applyToHost, false);

        // Idempotent: second call reports migrated: false and respects explicit opt-in
        assert.equal(store.migrateRawConfig(storedInDb).migrated, false);
        settings.updateConfig({ theme: { applyToHost: true } });
        const optedIn = settings.getConfig(true);
        assert.equal(optedIn.theme.applyToHost, true);
        assert.equal(optedIn.theme.enabled, true);

        // resetToNative cleanly disables host injection & resets mode to auto
        const nativeReset = settings.updateConfig({ theme: { resetToNative: true } });
        assert.equal(nativeReset.theme.applyToHost, false);
        assert.equal(nativeReset.theme.enabled, false);
        assert.equal(nativeReset.theme.customCssThemeId, null);
        assert.equal(nativeReset.theme.params.mode, 'auto');

        // importConfig also migrates legacy v1 exports safely
        const imported = settings.importConfig({ schema: 'agy-oasis-config/v1', config: legacyV1 });
        assert.equal(imported.version, 2);
        assert.equal(imported.theme.applyToHost, false);
        assert.equal(imported.theme.enabled, false);
        assert.equal(imported.theme.params.mode, 'auto');
        assert.equal(imported.locale.locale, 'zh-CN');
        assert.equal(imported.telemetry.hudShowExportMd, false);

        // Existing v2 config missing translateHostUi, hudShowExportMd & V4 piano fields gets defaults idempotently
        const preV31 = {
          version: 2,
          scene: 'studio',
          theme: { applyToHost: true, enabled: true, preset: 'obsidian' },
          locale: { locale: 'ja' },
          telemetry: { currency: 'JPY' },
        };
        const m1 = store.migrateRawConfig(preV31);
        assert.equal(m1.migrated, true);
        assert.equal(m1.value.theme.applyToHost, true);
        assert.equal(m1.value.locale.locale, 'ja');
        assert.equal(m1.value.locale.translateHostUi, false);
        assert.equal(m1.value.telemetry.hudShowExportMd, false);
        assert.equal(m1.value.sensory.pianoTypingMode, 'melody');
        assert.equal(m1.value.sensory.pianoMelodyTrack, 'clair-de-lune');
        assert.equal(store.migrateRawConfig(m1.value).migrated, false);

        // Existing V4 sensory track choice is preserved cleanly on migration
        const preV4WithTrack = {
          version: 2,
          theme: { applyToHost: false },
          locale: { locale: 'en', translateHostUi: false },
          telemetry: { hudShowExportMd: false },
          sensory: { pianoMelodyTrack: 'moonlight' },
        };
        const m2 = store.migrateRawConfig(preV4WithTrack);
        assert.equal(m2.migrated, true);
        assert.equal(m2.value.sensory.pianoTypingMode, 'melody');
        assert.equal(m2.value.sensory.pianoMelodyTrack, 'moonlight');
        assert.equal(store.migrateRawConfig(m2.value).migrated, false);

        // OasisDb transaction() retries transient SQLITE_BUSY up to 3 times cleanly
        let attempts = 0;
        const txResult = db.transaction(() => {
          attempts++;
          if (attempts < 3) {
            const busyErr = new Error('database is locked');
            busyErr.code = 'SQLITE_BUSY';
            throw busyErr;
          }
          db.setSetting('busy_retry_ok', true);
          return 'ok';
        });
        assert.equal(txResult, 'ok');
        assert.equal(attempts, 3);
        assert.equal(db.getSetting('busy_retry_ok'), true);

        // Regression: bare string path constructor never falls back to ~/.gemini/oasis/oasis.db
        const strCompatPath = path.join(tmp, 'str-compat.db');
        const strDb = new store.OasisDb(strCompatPath);
        const memDb = new store.OasisDb(':memory:');
        try {
          assert.equal(strDb.dbPath, strCompatPath);
          assert.ok(strDb.dbPath.startsWith(tmp));
          assert.equal(memDb.dbPath, ':memory:');
        } finally {
          strDb.close();
          memDb.close();
        }
      } finally {
        db.close();
        rmTempDir(tmp);
      }
    });

    it('evaluates RulesEngine with tool-pattern match, cooldown, and overnight quiet-hours guard', () => {
      const engine = new store.RulesEngine();
      engine.setPacks([
        {
          schemaVersion: 1,
          kind: 'rules',
          meta: { id: 'r1', name: 'Build Chime', version: '1.0.0' },
          rules: [
            {
              id: 'build-alert',
              name: 'Build Complete',
              enabled: true,
              cooldownMs: 5000,
              when: {
                event: 'PostToolUse',
                toolNamePattern: 'run_*',
                quietHours: { startHour: 22, endHour: 7 },
              },
              then: [{ type: 'chime', slot: 'complete', gain: 0.6 }],
            },
          ],
        },
      ]);

      // Quiet hours check (23:30 should be suppressed, 14:00 allowed)
      const daytime = new Date(2026, 5, 1, 14, 0, 0).getTime();
      const nighttime = new Date(2026, 5, 1, 23, 30, 0).getTime();
      assert.equal(store.isWithinQuietHours(nighttime, { startHour: 22, endHour: 7 }), true);
      assert.equal(store.isWithinQuietHours(daytime, { startHour: 22, endHour: 7 }), false);

      const first = engine.evaluate({
        event: { v: 2, tsMs: daytime, hookEventName: 'PostToolUse', toolCall: { name: 'run_command' } },
        nowMs: daytime,
      });
      assert.equal(first.length, 1);
      assert.equal(first[0].ruleId, 'build-alert');

      // Cooldown suppresses immediate second trigger
      const suppressed = engine.evaluate({
        event: { v: 2, tsMs: daytime + 1000, hookEventName: 'PostToolUse', toolCall: { name: 'run_command' } },
        nowMs: daytime + 1000,
      });
      assert.equal(suppressed.length, 0);

      // Quiet-hour night trigger is suppressed even after cooldown
      const quiet = engine.evaluate({
        event: { v: 2, tsMs: nighttime, hookEventName: 'PostToolUse', toolCall: { name: 'run_command' } },
        nowMs: nighttime,
      });
      assert.equal(quiet.length, 0);
    });
  });

  describe('Zero-Write RO SQLite/WAL Snapshot & Synthetic Protobuf Decoding', () => {
    it('reads a checkpointed WAL database without recreating its sidecars, including on Node 22.14', () => {
      const tmp = makeTempDir('oasis-ro-checkpointed-');
      try {
        const file = path.join(tmp, '会话 #1.db');
        const writer = populateSyntheticConversationDb(file, { walMode: true, requestId: 'closed-wal' });
        writer.close();
        const before = fs.readFileSync(file);
        const timestamp = fs.statSync(file).mtimeMs;
        assert.deepEqual(fs.readdirSync(tmp), [path.basename(file)]);
        const decoded = telemetry.readConversationDatabaseFile(file);
        assert.equal(decoded?.generations[0]?.requestId, 'closed-wal');
        assert.deepEqual(fs.readdirSync(tmp), [path.basename(file)]);
        assert.equal(fs.statSync(file).mtimeMs, timestamp);
        assert.deepEqual(fs.readFileSync(file), before);
      } finally {
        rmTempDir(tmp);
      }
    });

    it('reads clean conversation DB strictly read-only without creating -wal/-shm or altering mtime', () => {
      const tmp = makeTempDir('oasis-ro-clean-');
      try {
        telemetry.clearConversationDbCache();
        const dbPath = path.join(tmp, 'conv-clean.db');
        const writer = populateSyntheticConversationDb(dbPath, { walMode: false });
        writer.close();

        const beforeStat = fs.statSync(dbPath);
        const beforeFiles = fs.readdirSync(tmp).sort();

        const decoded = telemetry.readConversationDatabaseFile(dbPath, {
          toolCallOwnerStepIndices: [1],
        });
        assert.ok(decoded, 'Expected decoded conversation DB');
        assert.equal(decoded.generations.length, 1);
        assert.equal(decoded.generations[0].modelName, 'Gemini 4 Hydrogen (High)');
        assert.equal(decoded.generations[0].requestId, 'req-1');
        assert.equal(decoded.generations[0].inputTokens, 10000);
        assert.equal(decoded.generations[0].cacheReadTokens, 48000);
        assert.equal(decoded.generations[0].outputTokens, 1500);
        assert.equal(decoded.generations[0].ttftMs, 1250);
        assert.equal(decoded.generations[0].streamingMs, 3500);
        assert.equal(decoded.generations[0].context?.maxTokens, 1_000_000);
        assert.equal(decoded.generations[0].context?.categories.length, 2);

        // Compaction checkpoint step 3 detected; non-compaction step 2 NOT counted as compaction
        assert.deepEqual(decoded.checkpointSteps, [3]);
        assert.ok((decoded.latestCheckpoint?.summaryTokens ?? 0) >= 500);

        // Planner step 15 toolCall IDs decoded
        assert.deepEqual(decoded.plannerToolCallIds.get(1), ['tc-alpha', 'tc-beta']);

        // Workspace URI decoded
        assert.equal(decoded.workspace?.path, '/Users/dev/project-alpha');
        assert.equal(decoded.workspace?.name, 'project-alpha');

        // Strictly ZERO side-effect files or mtime writes!
        assert.deepEqual(fs.readdirSync(tmp).sort(), beforeFiles);
        assert.equal(fs.statSync(dbPath).mtimeMs, beforeStat.mtimeMs);
      } finally {
        rmTempDir(tmp);
      }
    });

    it('reads live WAL-mode conversation DB via bounded atomic temp snapshot without checkpointing source WAL', () => {
      const tmp = makeTempDir('oasis-ro-wal-');
      let writer = null;
      try {
        telemetry.clearConversationDbCache();
        const dbPath = path.join(tmp, 'conv-wal.db');
        writer = populateSyntheticConversationDb(dbPath, {
          walMode: true,
          workspaceUri: 'vscode-remote://ssh-remote+box/home/dev/repo',
          requestId: 'req-wal-live',
          inputTokens: 22222,
        });
        // Keep writer open so WAL stays uncheckpointed (> 0 bytes)
        const walPath = `${dbPath}-wal`;
        assert.ok(fs.existsSync(walPath) && fs.statSync(walPath).size > 0, 'Expected active non-empty -wal file');
        const walSizeBefore = fs.statSync(walPath).size;

        const decoded = telemetry.readConversationDatabaseFile(dbPath);
        assert.ok(decoded, 'Expected WAL temp snapshot decode to succeed');
        assert.equal(decoded.generations[0].requestId, 'req-wal-live');
        assert.equal(decoded.generations[0].inputTokens, 22222);
        assert.equal(decoded.workspace?.path, '/home/dev/repo');

        // Source WAL was NOT checkpointed/truncated!
        assert.equal(fs.statSync(walPath).size, walSizeBefore);
      } finally {
        try { writer?.close(); } catch { /* ignore */ }
        rmTempDir(tmp);
      }
    });
  });

  describe('Monotonic-Stack Transcript Branch Resolution & Subagent Isolation', () => {
    it('resolves branched transcript.jsonl cleanly via monotonic step_index stack', () => {
      const rawSteps = [
        { step_index: 0, type: 'USER_INPUT', content: 'start' },
        { step_index: 1, type: 'PLANNER_RESPONSE', content: 'branch-A-1' },
        { step_index: 2, type: 'TOOL_RESULT', content: 'branch-A-2' },
        { step_index: 3, type: 'PLANNER_RESPONSE', content: 'branch-A-3' },
        // Rewind / edit at step_index 1 -> drops A-1, A-2, A-3!
        { step_index: 1, type: 'PLANNER_RESPONSE', content: 'branch-B-1' },
        { step_index: 2, type: 'PLANNER_RESPONSE', content: 'branch-B-2' },
      ];
      const active = telemetry.resolveActiveTranscriptSteps(rawSteps);
      assert.deepEqual(
        active.map((s) => s.content),
        ['start', 'branch-B-1', 'branch-B-2'],
      );
    });

    it('isolates subagents even when subagent content spoofs "source":"USER_EXPLICIT"', () => {
      const tmp = makeTempDir('oasis-transcript-iso-');
      try {
        const primaryPath = path.join(tmp, 'brain', 'conv-main', '.system_generated', 'logs', 'transcript.jsonl');
        const subagentPath = path.join(tmp, 'brain', 'conv-sub', '.system_generated', 'logs', 'transcript.jsonl');
        fs.mkdirSync(path.dirname(primaryPath), { recursive: true });
        fs.mkdirSync(path.dirname(subagentPath), { recursive: true });

        fs.writeFileSync(
          primaryPath,
          [
            JSON.stringify({ step_index: 0, type: 'USER_INPUT', source: 'USER_EXPLICIT', content: 'Build Oasis' }),
            JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', input_tokens: 15000, cache_read_tokens: 50000, output_tokens: 900 }),
          ].join('\n') + '\n',
        );

        // Subagent whose content contains a spoofed "source":"USER_EXPLICIT" string!
        fs.writeFileSync(
          subagentPath,
          [
            JSON.stringify({
              step_index: 0,
              type: 'SYSTEM_MESSAGE',
              source: 'SUBAGENT',
              content: 'Analyzing code that mentions "source":"USER_EXPLICIT" in a fixture',
            }),
            JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', input_tokens: 999999, cache_read_tokens: 0, output_tokens: 400 }),
          ].join('\n') + '\n',
        );

        assert.equal(telemetry.isPrimaryUserTranscript(primaryPath), true);
        assert.equal(telemetry.isPrimaryUserTranscript(subagentPath), false);

        const reader = new telemetry.IncrementalTranscriptReader();
        const r1 = reader.readIncremental(primaryPath);
        assert.equal(r1.isPrimaryConversation, true);
        assert.equal(r1.displayMetrics?.conversationId, 'conv-main');
        assert.equal(r1.displayMetrics?.contextUsedTokens, 65000);

        // Reading subagent preserves main conversation displayMetrics (never hijacks ctx%!)
        // while STILL reporting raw subagent token attribution!
        const r2 = reader.readIncremental(subagentPath);
        assert.equal(r2.isPrimaryConversation, false);
        assert.equal(r2.displayMetrics?.conversationId, 'conv-main');
        assert.equal(r2.displayMetrics?.contextUsedTokens, 65000);
        assert.equal(r2.rawHookInputTokens, 999999);
        assert.equal(r2.rawHookOutputTokens, 400);
      } finally {
        rmTempDir(tmp);
      }
    });
  });

  describe('Official `agy usage --json` Quota Parsing (Full 1.0 Omitted reset_time & Workspace Team Fallback)', () => {
    it('parses consumer 5h + weekly buckets including omitted reset_time on 1.0 full bucket and 7-day pace marker', () => {
      const nowMs = Date.parse('2026-12-18T12:00:00Z');
      const raw = JSON.stringify({
        command: {
          data: {
            plan: 'Google AI Pro',
            groups: [
              {
                name: 'Gemini Models',
                buckets: [
                  { id: 'gemini-5h', window: '5h', remaining_fraction: 1.0 }, // reset_time omitted when full!
                  {
                    id: 'gemini-weekly',
                    window: 'weekly',
                    remaining_fraction: 0.72,
                    reset_time: '2026-12-22T00:00:00Z',
                  },
                ],
              },
            ],
          },
        },
      });
      const parsed = telemetry.parseAgyUsageJson(raw, nowMs);
      assert.ok(parsed);
      assert.equal(parsed.isInformational, false);
      assert.equal(parsed.primary5h?.remainingFraction, 1);
      assert.equal(parsed.primary5h?.resetTime, null);
      assert.equal(parsed.primary7d?.remainingFraction, 0.72);
      assert.equal(parsed.primary7d?.resetTime, '2026-12-22T00:00:00Z');
      assert.ok(
        typeof parsed.primary7d?.paceExpectedFraction === 'number' &&
          parsed.primary7d.paceExpectedFraction > 0 &&
          parsed.primary7d.paceExpectedFraction < 1,
      );
    });

    it('handles Workspace Team / PAYG informational summaries gracefully without failing', () => {
      const raw = JSON.stringify({
        command: {
          data: {
            plan_name: 'Google Workspace Team Premium (PAYG)',
            groups: [],
            summary: 'Metered Workspace Team PAYG usage billed via AI credits.',
          },
        },
      });
      const parsed = telemetry.parseAgyUsageJson(raw);
      assert.ok(parsed);
      assert.equal(parsed.isInformational, true);
      assert.equal(parsed.groups.length, 0);
      assert.match(parsed.summaryText ?? '', /PAYG|Workspace Team/i);
    });

    it('supports TSV response fallback when structured groups are absent', () => {
      const raw = JSON.stringify({
        response: 'Gemini Models\tFive Hour Limit Remaining\t91%\t2026-12-18T18:00:00Z\nGemini Models\tWeekly Limit Remaining\t84%\t2026-12-24T00:00:00Z',
      });
      const parsed = telemetry.parseAgyUsageJson(raw);
      assert.ok(parsed);
      assert.equal(parsed.primary5h?.remainingFraction, 0.91);
      assert.equal(parsed.primary7d?.remainingFraction, 0.84);
    });
  });

  describe('App + CLI Dual Aggregation & Deduplication', () => {
    it('respects real times and IDs while keeping distinct generations separate when timing is absent', () => {
      const row = { modelName: 'm', executionId: 'exec', inputTokens: 42, stepIndices: [4], index: 0 };
      const inferredDates = {};
      const extract = (generations, fallbackTimestampMs, times = new Map()) => telemetry.extractRequestEvents(
        { generations, times, checkpointRequests: [] }, 'cid', { inferredDates, fallbackTimestampMs });
      const original = extract([row], 100)[0];
      assert.deepEqual(extract([row], 200)[0], original);
      const actual = extract([row], 300, new Map([[4, { createdMs: 12 }]]))[0];
      assert.equal(actual.timestampMs, 12);
      assert.equal(actual.id, original.id);
      const updated = extract([{ ...row, executionId: 'other' }], 400)[0];
      assert.equal(updated.timestampMs, 400);
      assert.notEqual(updated.id, original.id);
      assert.equal(extract([{ ...row, requestId: 'real-request' }], 500)[0].id, 'real-request');
      const anonymous = { modelName: 'm', stepIndices: [] };
      const pair = extract([anonymous, anonymous], 600);
      assert.notEqual(pair[0].id, pair[1].id);
      assert.equal(extract([row], 700, new Map([[4, { createdMs: 99 }]]))[0].id, 'app:cid:exec:0:99:m');
    });

    it('keeps untimed generations stable through repeated scans, upgrade, restart and pruning', t => {
      const home = makeTempDir('oasis-undated-');
      const app = path.join(home, 'app'), cid = 'conv-undated-1';
      const file = path.join(app, 'conversations', cid + '.db');
      const env = { HOME: home, USERPROFILE: home, AGY_APP_HOME: app, AGY_CLI_HOME: path.join(home, 'cli') };
      let now = 1_760_000_000_000;
      t.mock.method(Date, 'now', () => now);
      const db = new store.OasisDb({ memory: true, retentionDays: 30 });
      t.after(() => { db.close(); rmTempDir(home); });
      const raw = populateSyntheticConversationDb(file, { requestId: '', inputTokens: 100 });
      raw.exec('DELETE FROM steps; INSERT INTO gen_metadata SELECT 1, data FROM gen_metadata WHERE idx=0');
      raw.close();
      const clock = new telemetry.FocusChronometer({ db });
      const decoded = telemetry.readConversationDatabaseFile(file, { force: true });
      const read = () => telemetry.extractRequestEvents(decoded, cid, { fallbackTimestampMs: now });
      const [first, second] = read();
      assert.notEqual(first.id, second.id);
      const legacy = 'app:' + cid + ':exec-1:0:' + now + ':' + first.model;
      db.upsertRequestEvents([{ ...first, id: legacy }]);
      assert.equal(clock.seedFromDatabase(), 1);
      const scan = () => {
        fs.utimesSync(file, new Date(now), new Date(now));
        const collector = new telemetry.TelemetryAggregator({ db, env, scanProcesses: false, includeCli: false, includeAcp: false });
        return collector.scanIncremental({ force: true });
      };
      for (let i = 0; i < 3; i++) {
        now += 100_000;
        assert.equal(read()[0].id, first.id);
        assert.equal(scan().eventsPersisted, 2);
        assert.equal(clock.seedFromDatabase(), i === 0 ? 1 : 0);
        assert.deepEqual(db.queryRequestEvents().map(e => e.id), [legacy, second.id]);
        assert.equal(db.listFocusDaily()[0].inputTokens, 200);
      }
      now += 31 * 86_400_000;
      db.pruneRetention();
      assert.equal(scan().eventsPersisted, 0);
      assert.equal(clock.seedFromDatabase(), 0);
      assert.equal(db.listFocusDaily()[0].turns, 2);
    });

    it('allows a one-day file scan grace but never reimports expired requests on CLI or daemon rescans', async (t) => {
      const day = 86_400_000;
      const timestamp = 1_730_000_000_000; // Synthetic first step.
      let now = timestamp + 30 * day;
      t.mock.method(Date, 'now', () => now);
      const home = makeTempDir('oasis-scan-retention-');
      const app = path.join(home, 'app');
      const file = path.join(app, 'conversations', 'conv-retention-1.db');
      const env = { HOME: home, USERPROFILE: home, AGY_APP_HOME: app, AGY_CLI_HOME: path.join(home, 'cli'),
        AGY_OASIS_HOME: path.join(home, 'oasis'), PLUGIN_DATA: path.join(home, 'plugin') };
      const { openCliContext, syncTelemetryAndFocus } = await loadWorkspaceModule('cli', 'cli-context');
      const ctx = openCliContext(env);
      t.after(() => { ctx.db.close(); rmTempDir(home); });
      populateSyntheticConversationDb(file, { requestId: 'retain-at-boundary' }).close();
      const stamp = new Date(timestamp - day / 2);
      fs.utimesSync(file, stamp, stamp);
      syncTelemetryAndFocus(ctx);
      assert.equal(ctx.db.queryRequestEvents()[0].id, 'retain-at-boundary');
      const journal = ctx.db.listFocusDaily();
      assert.equal(journal[0].turns, 1);
      now++;
      ctx.db.pruneRetention();
      const collector = new telemetry.TelemetryAggregator({ db: ctx.db, env });
      for (const source of [collector, ctx.aggregator]) {
        const stats = source.scanIncremental({ force: true });
        assert.equal(stats.databasesReparsed, 1);
        assert.equal(stats.eventsPersisted, 0);
        assert.equal(ctx.chronometer.seedFromDatabase(), 0);
        assert.deepEqual(ctx.db.listFocusDaily(), journal);
      }
      const standalone = new telemetry.TelemetryAggregator({ env, retentionDays: 30 });
      assert.equal(standalone.scanIncremental().eventsPersisted, 0);
      assert.equal(standalone.scanIncremental({ force: true, nowMs: now + day }).databasesInspected, 0);
    });

    it('aggregates Antigravity App and agy CLI DBs into oasis.db, deduplicates symlinks, and skips unchanged DBs on rescan', () => {
      const tmp = makeTempDir('oasis-dual-agg-');
      const appDir = path.join(tmp, 'antigravity');
      const cliDir = path.join(tmp, 'antigravity-cli');
      const acpDupLink = path.join(tmp, 'cli-symlink-dup');
      const oasisDb = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });

      try {
        const w1 = populateSyntheticConversationDb(path.join(appDir, 'conversations', 'conv-app-1.db'), {
          requestId: 'req-app-1',
          inputTokens: 11000,
        });
        w1.close();

        const w2 = populateSyntheticConversationDb(path.join(cliDir, 'conversations', 'conv-cli-1.db'), {
          requestId: 'req-cli-1',
          inputTokens: 22000,
        });
        w2.close();

        // Symlink pointing at cliDir should be deduplicated by realpath+dev:ino
        fs.symlinkSync(cliDir, acpDupLink);

        const agg = new telemetry.TelemetryAggregator({
          db: oasisDb,
          appDataDir: appDir,
          cliDataDir: cliDir,
          includeCli: true,
          includeT3: false,
          includeOrca: false,
          includeAcp: true,
          extraAcpDirs: [acpDupLink],
          scanProcesses: false,
        });

        const first = agg.scanIncremental();
        assert.equal(first.sourcesScanned, 2, 'Duplicate symlink source must be deduplicated');
        assert.equal(first.databasesReparsed, 2);
        assert.ok(first.eventsPersisted >= 2);

        const appEvents = oasisDb.queryRequestEvents({ source: 'app' });
        const cliEvents = oasisDb.queryRequestEvents({ source: 'cli' });
        assert.ok(appEvents.length >= 1);
        assert.ok(cliEvents.length >= 1);

        // Second incremental scan with unchanged files must reparse ZERO DBs!
        const second = agg.scanIncremental();
        assert.equal(second.databasesReparsed, 0);

        // Warm restart with a brand new aggregator hydrates conversations from scan_watermarks with 0 reparses
        const warmAgg = new telemetry.TelemetryAggregator({
          db: oasisDb,
          appDataDir: appDir,
          cliDataDir: cliDir,
          includeCli: true,
          includeT3: false,
          includeOrca: false,
          includeAcp: false,
          scanProcesses: false,
        });
        const warmScan = warmAgg.scanIncremental();
        assert.equal(warmScan.databasesReparsed, 0);
        const convList = warmAgg.toConversationMetricsList();
        assert.equal(convList.length, 2, 'Warm restart must hydrate both conversations from scan_watermarks');

        // FocusChronometer.seedFromRequestEvents is idempotent and yields real non-zero activity
        const chrono = new telemetry.FocusChronometer({ db: oasisDb });
        const events = oasisDb.queryRequestEvents({});
        const eventDate = new Date(events[0].timestampMs);
        const dateKey = `${eventDate.getFullYear()}-${String(eventDate.getMonth() + 1).padStart(2, '0')}-${String(eventDate.getDate()).padStart(2, '0')}`;
        chrono.seedFromRequestEvents(events);
        const s1 = chrono.getJournalStats(dateKey, eventDate);
        chrono.seedFromRequestEvents(events);
        const s2 = chrono.getJournalStats(dateKey, eventDate);
        assert.ok(s1.turnsCompleted >= 2);
        assert.equal(s2.turnsCompleted, s1.turnsCompleted, 'seedFromRequestEvents must be strictly idempotent');
      } finally {
        oasisDb.close();
        rmTempDir(tmp);
      }
    });
  });

  describe('V2.0 Overview Loader & Sparkline Series', () => {
    it('readConversationOverview returns populated steps, focusText, toolCounts & subagents strictly read-only with stamp cache', () => {
      const tmp = makeTempDir('oasis-overview-v2-');
      try {
        telemetry.clearConversationOverviewCache();
        const cid = 'conv-ov-1';
        const dbPath = path.join(tmp, 'conversations', `${cid}.db`);
        const w = populateSyntheticConversationDb(dbPath, { requestId: 'req-ov-1', inputTokens: 12000 });
        w.close();

        const brainDir = path.join(tmp, 'brain', cid);
        const logsDir = path.join(brainDir, '.system_generated', 'logs');
        fs.mkdirSync(logsDir, { recursive: true });
        fs.writeFileSync(
          path.join(brainDir, 'task.md'),
          '- [x] Audit architecture\n- [/] Build overview loader\n- [ ] Run final gate\n',
        );
        fs.writeFileSync(
          path.join(logsDir, 'transcript.jsonl'),
          [
            JSON.stringify({ step_index: 0, type: 'USER_INPUT', source: 'USER_EXPLICIT', content: 'Implement overview' }),
            JSON.stringify({
              step_index: 1,
              type: 'PLANNER_RESPONSE',
              content: 'Inspecting files',
              tool_calls: [
                { id: 'c1', name: 'read_file', args: { Path: '/tmp/a.ts' } },
                { id: 'c2', name: 'update_focus', args: { focus: 'Implementing V2 overview loader' } },
                { id: 'c3', name: 'invoke_subagent', args: { Name: 'researcher', Description: 'Audit DOM' } },
              ],
            }),
          ].join('\n') + '\n',
        );

        const ov1 = telemetry.readConversationOverview(tmp, cid);
        assert.ok(ov1.steps.length >= 3, `Expected >=3 steps from task.md, got ${ov1.steps.length}`);
        assert.equal(ov1.focusText, 'Implementing V2 overview loader');
        assert.ok((ov1.toolCounts.read_file ?? 0) >= 1, 'Expected read_file in toolCounts');
        assert.ok(ov1.subagents.length >= 1, 'Expected subagent derived from invoke_subagent');

        // Cached second call returns identical result with zero writes
        const ov2 = telemetry.readConversationOverview(tmp, cid);
        assert.deepEqual(ov2.steps, ov1.steps);
        assert.equal(ov2.focusText, ov1.focusText);
      } finally {
        rmTempDir(tmp);
      }
    });

    it('computeSparklineSeries returns chronological TPS/cache curves, excludes auxiliary compaction rows, and falls back globally', () => {
      const tmp = makeTempDir('oasis-spark-v2-');
      const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
      try {
        const base = Date.now() - 10_000;
        db.upsertRequestEvents([
          {
            id: 'sp-1',
            conversationId: 'conv-a',
            source: 'app',
            model: 'Gemini 4 Hydrogen (High)',
            timestampMs: base + 1000,
            inputTokens: 1000,
            cacheReadTokens: 9000, // 90% cache
            outputTokens: 500,
            tps: 120,
            status: 'recorded',
          },
          {
            id: 'sp-aux',
            conversationId: 'conv-a',
            source: 'app',
            kind: 'compaction',
            model: 'Gemini 4 Hydrogen (High)',
            timestampMs: base + 2000,
            inputTokens: 5000,
            cacheReadTokens: 0,
            outputTokens: 100,
            tps: 999, // auxiliary compaction must be excluded!
            status: 'recorded',
          },
          {
            id: 'sp-2',
            conversationId: 'conv-a',
            source: 'app',
            model: 'Gemini 4 Hydrogen (High)',
            timestampMs: base + 3000,
            inputTokens: 2000,
            cacheReadTokens: 8000, // 80% cache
            outputTokens: 600,
            tps: 185,
            status: 'recorded',
          },
        ]);

        const series = telemetry.computeSparklineSeries(db, { conversationId: 'conv-a', limit: 24 });
        assert.deepEqual(series.speedHistory, [120, 185]);
        assert.deepEqual(series.cacheHistory, [90, 80]);

        // Unmatched conversation falls back to global series
        const globalFallback = telemetry.computeSparklineSeries(db, { conversationId: 'conv-empty', limit: 24 });
        assert.deepEqual(globalFallback.speedHistory, [120, 185]);
      } finally {
        db.close();
        rmTempDir(tmp);
      }
    });
  });
});
