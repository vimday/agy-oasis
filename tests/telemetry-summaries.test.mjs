import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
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

function createSummaryDb(dbPath, rows, { wal = false } = {}) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  if (wal) db.exec('PRAGMA journal_mode=WAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversation_summaries (
      conversation_id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT "",
      preview TEXT NOT NULL DEFAULT "",
      step_count INTEGER NOT NULL DEFAULT 0,
      last_modified_time DATETIME NOT NULL,
      workspace_uris TEXT NOT NULL DEFAULT "[]",
      status TEXT NOT NULL DEFAULT "",
      source TEXT NOT NULL DEFAULT "",
      project_id TEXT NOT NULL DEFAULT "",
      agent_name TEXT NOT NULL DEFAULT "",
      parent_conversation_id TEXT NOT NULL DEFAULT "",
      nesting_depth INTEGER NOT NULL DEFAULT 0,
      not_fully_idle NUMERIC NOT NULL DEFAULT 0,
      killed NUMERIC NOT NULL DEFAULT 0,
      app_data_dir TEXT NOT NULL DEFAULT ""
    );
  `);
  const insert = db.prepare(`
    INSERT OR REPLACE INTO conversation_summaries (
      conversation_id, title, step_count, last_modified_time, status, source,
      agent_name, parent_conversation_id, nesting_depth, not_fully_idle, killed, app_data_dir
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const r of rows) {
    insert.run(
      r.conversation_id,
      r.title ?? '',
      r.step_count ?? 0,
      r.last_modified_time ?? '2026-12-19 07:00:00.000000+00:00',
      r.status ?? 'CASCADE_RUN_STATUS_IDLE',
      r.source ?? '',
      r.agent_name ?? '',
      r.parent_conversation_id ?? '',
      r.nesting_depth ?? 0,
      r.not_fully_idle ?? 0,
      r.killed ?? 0,
      r.app_data_dir ?? 'antigravity',
    );
  }
  return db;
}

function populateConversationDb(dbPath, { requestId = 'req-1', inputTokens = 10000, empty = false } = {}) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
    CREATE TABLE IF NOT EXISTS steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);
    CREATE TABLE IF NOT EXISTS trajectory_metadata_blob (id TEXT PRIMARY KEY, data BLOB);
  `);
  if (!empty) {
    const usage = pbMessage([
      pbFieldVarint(2, inputTokens),
      pbFieldVarint(3, 600),
      pbFieldVarint(5, 24000),
      pbFieldVarint(6, 1),
    ]);
    const reqEntry = pbMessage([pbFieldBytes(1, 'request_id'), pbFieldBytes(2, requestId)]);
    const ctxMeta = pbMessage([pbFieldVarint(1, inputTokens + 24000), pbFieldVarint(4, 1_000_000)]);
    const chat = pbMessage([
      pbFieldVarint(3, 1525),
      pbFieldBytes(4, usage),
      pbFieldBytes(9, pbMessage([pbFieldBytes(10, ctxMeta)])),
      pbFieldBytes(20, reqEntry),
    ]);
    const genBlob = pbMessage([pbFieldBytes(1, chat), pbFieldVarint(2, 1), pbFieldBytes(4, 'exec-1')]);
    db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(0, genBlob);
    const ts = pbMessage([pbFieldVarint(1, Math.floor(Date.now() / 1000) - 20), pbFieldVarint(2, 0)]);
    const stepMeta = pbMessage([pbFieldBytes(1, ts), pbFieldBytes(8, ts)]);
    db.prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)').run(
      1,
      15,
      3,
      stepMeta,
      Buffer.alloc(0),
    );
  }
  db.close();
}

describe('V5.0 conversation_summaries.db, SYSTEM_SDK Filtering & Authoritative Subagent Status', () => {
  it('reads App + CLI conversation_summaries.db strictly read-only with WAL stamp caching and 30m staleness guard', () => {
    const tmp = makeTempDir('oasis-summaries-');
    let walDb;
    try {
      telemetry.clearConversationSummariesCache();
      const appDir = path.join(tmp, 'antigravity');
      const cliDir = path.join(tmp, 'antigravity-cli');
      const nowMs = Date.UTC(2026, 11, 19, 8, 0, 0);

      // Clean CLI DB (no WAL) -> verify zero-write
      const cliDbPath = path.join(cliDir, 'conversation_summaries.db');
      const cliDb = createSummaryDb(cliDbPath, [
        {
          conversation_id: 'cli-conv-1',
          title: 'Agy CLI And App Quota',
          step_count: 5,
          last_modified_time: '2026-12-19 07:30:00.123456+00:00',
          status: 'CASCADE_RUN_STATUS_IDLE',
          app_data_dir: 'antigravity-cli',
        },
        {
          conversation_id: 'phantom-zero-1',
          title: '',
          step_count: 0,
          last_modified_time: '0001-01-01 00:00:00+00:00',
          status: 'CASCADE_RUN_STATUS_IDLE',
          app_data_dir: 'antigravity-cli',
        },
      ]);
      cliDb.close();
      const cliMtimeBefore = fs.statSync(cliDbPath).mtimeMs;

      // Active WAL-mode App DB kept open so -wal has live data
      const appDbPath = path.join(appDir, 'conversation_summaries.db');
      walDb = createSummaryDb(
        appDbPath,
        [
          {
            conversation_id: 'parent-active',
            title: 'Redesigning Antigravity Prismpet Plugin',
            step_count: 832,
            last_modified_time: '2026-12-19 07:55:00.000000+00:00',
            status: 'CASCADE_RUN_STATUS_IDLE',
            not_fully_idle: 1,
          },
          {
            conversation_id: 'child-running',
            agent_name: 'architect',
            parent_conversation_id: 'parent-active',
            nesting_depth: 1,
            status: 'CASCADE_RUN_STATUS_RUNNING',
            last_modified_time: '2026-12-19 07:58:00.000000+00:00',
            not_fully_idle: 1,
          },
          {
            conversation_id: 'child-waiting',
            agent_name: 'verifier',
            parent_conversation_id: 'parent-active',
            nesting_depth: 1,
            status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
            last_modified_time: '2026-12-19 07:57:00.000000+00:00',
          },
          {
            conversation_id: 'child-killed',
            agent_name: 'helper-old',
            parent_conversation_id: 'parent-active',
            nesting_depth: 1,
            status: 'CASCADE_RUN_STATUS_RUNNING',
            killed: 1,
            last_modified_time: '2026-12-19 07:59:00.000000+00:00',
          },
          {
            conversation_id: 'child-idle',
            agent_name: 'monitor',
            parent_conversation_id: 'parent-active',
            nesting_depth: 1,
            status: 'CASCADE_RUN_STATUS_IDLE',
            last_modified_time: '2026-12-19 07:56:00.000000+00:00',
          },
          // Idle parent (not_fully_idle = 0) with stale (>30m) RUNNING child + fresh (<30m) RUNNING child
          {
            conversation_id: 'parent-idle',
            title: 'Finished Feature Wave',
            step_count: 100,
            last_modified_time: '2026-12-19 07:00:00.000000+00:00',
            status: 'CASCADE_RUN_STATUS_IDLE',
            not_fully_idle: 0,
          },
          {
            conversation_id: 'child-stale-run',
            agent_name: 'stale-worker',
            parent_conversation_id: 'parent-idle',
            nesting_depth: 1,
            status: 'CASCADE_RUN_STATUS_RUNNING',
            last_modified_time: '2026-12-19 07:10:00.000000+00:00', // 50m old -> stale!
          },
          {
            conversation_id: 'child-fresh-run',
            agent_name: 'fresh-worker',
            parent_conversation_id: 'parent-idle',
            nesting_depth: 1,
            status: 'CASCADE_RUN_STATUS_RUNNING',
            last_modified_time: '2026-12-19 07:50:00.000000+00:00', // 10m old -> still running
          },
        ],
        { wal: true },
      );

      const merged = telemetry.readConversationSummaries([appDir, cliDir]);
      assert.equal(merged.get('parent-active')?.title, 'Redesigning Antigravity Prismpet Plugin');
      assert.equal(merged.get('cli-conv-1')?.title, 'Agy CLI And App Quota');
      assert.equal(merged.get('phantom-zero-1')?.lastModifiedTimeMs, 0);
      assert.ok((merged.get('parent-active')?.lastModifiedTimeMs ?? 0) > 0);

      // Zero-write check on clean CLI DB
      assert.equal(fs.existsSync(`${cliDbPath}-wal`), false, 'Must never create -wal on clean DB');
      assert.equal(fs.statSync(cliDbPath).mtimeMs, cliMtimeBefore, 'Must never mutate mtime');

      // Warm cache hit check (<2ms)
      const t0 = performance.now();
      const warmMerged = telemetry.readConversationSummaries([appDir, cliDir]);
      const warmMs = performance.now() - t0;
      assert.equal(warmMerged.size, merged.size);
      assert.ok(warmMs < 5, `Warm WAL-stamp cache hit should be <5ms (got ${warmMs.toFixed(3)}ms)`);

      // Authoritative child status mapping for active parent
      const activeChildren = telemetry.readChildSubagentsForParent([appDir, cliDir], 'parent-active', { nowMs });
      const byName = new Map(activeChildren.map((c) => [c.name, c.status]));
      assert.equal(byName.get('architect'), 'running');
      assert.equal(byName.get('verifier'), 'waiting');
      assert.equal(byName.get('helper-old'), 'done', 'killed=1 must force done');
      assert.equal(byName.get('monitor'), 'done', 'CASCADE_RUN_STATUS_IDLE must resolve to done');

      // 30m staleness guard when parent has not_fully_idle === 0
      const idleChildren = telemetry.readChildSubagentsForParent([appDir, cliDir], 'parent-idle', { nowMs });
      const idleByName = new Map(idleChildren.map((c) => [c.name, c.status]));
      assert.equal(idleByName.get('stale-worker'), 'done', 'RUNNING >30m on idle parent must resolve to done');
      assert.equal(idleByName.get('fresh-worker'), 'running', 'RUNNING <30m stays running');
    } finally {
      try { walDb?.close(); } catch { /* ignore */ }
      rmTempDir(tmp);
    }
  });

  it('classifies SYSTEM_SDK + nesting_depth > 0 subagents, refreshes real titles without reparsing DBs, and filters phantom rows', () => {
    const tmp = makeTempDir('oasis-agg-summaries-');
    const oasisDb = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
    try {
      telemetry.clearConversationSummariesCache();
      const appDir = path.join(tmp, 'antigravity');

      // 1. Direct SYSTEM_SDK classifier checks (including spoofed content)
      assert.equal(
        telemetry.classifyPrimaryTranscriptHeader(
          '{"step_index":0,"source":"SYSTEM_SDK","type":"SYSTEM_MESSAGE","content":"\\"source\\":\\"USER_EXPLICIT\\""}\n',
        ),
        'subagent',
      );
      assert.equal(
        telemetry.classifyPrimaryTranscriptHeader(
          '{"step_index":0,"source": "SYSTEM_SDK","type":"USER_INPUT","content":"hello"}\n',
        ),
        'subagent',
      );

      // 2. Build 4 conversation DBs:
      //    - main-1: primary user conversation with verbose <USER_REQUEST> transcript
      //    - sub-sdk-1: SDK subagent (SYSTEM_SDK transcript header, NOT in summaries DB)
      //    - sub-depth-1: child subagent (nesting_depth=1 in summaries DB, normal transcript)
      //    - phantom-empty-1: 0 generations / 0 tokens empty DB
      populateConversationDb(path.join(appDir, 'conversations', 'main-1.db'), { requestId: 'r-main', inputTokens: 15000 });
      populateConversationDb(path.join(appDir, 'conversations', 'sub-sdk-1.db'), { requestId: 'r-sdk', inputTokens: 8000 });
      populateConversationDb(path.join(appDir, 'conversations', 'sub-depth-1.db'), { requestId: 'r-depth', inputTokens: 6000 });
      populateConversationDb(path.join(appDir, 'conversations', 'phantom-empty-1.db'), { empty: true });

      const writeTranscript = (cid, firstLineObj) => {
        const logs = path.join(appDir, 'brain', cid, '.system_generated', 'logs');
        fs.mkdirSync(logs, { recursive: true });
        fs.writeFileSync(path.join(logs, 'transcript.jsonl'), `${JSON.stringify(firstLineObj)}\n`);
      };
      writeTranscript('main-1', {
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        content: '<USER_REQUEST>Long raw user prompt that should be replaced by Antigravity title</USER_REQUEST>',
      });
      writeTranscript('sub-sdk-1', {
        step_index: 0,
        source: 'SYSTEM_SDK',
        type: 'SYSTEM_MESSAGE',
        content: 'SDK browser worker session',
      });
      writeTranscript('sub-depth-1', {
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        content: 'Worker prompt',
      });

      const sumDbPath = path.join(appDir, 'conversation_summaries.db');
      const s1 = createSummaryDb(sumDbPath, [
        {
          conversation_id: 'main-1',
          title: 'Redesigning Antigravity Prismpet Plugin',
          step_count: 120,
          last_modified_time: '2026-12-19 07:00:00.000000+00:00',
        },
        {
          conversation_id: 'sub-depth-1',
          title: '',
          agent_name: 'research',
          parent_conversation_id: 'main-1',
          nesting_depth: 1,
          last_modified_time: '2026-12-19 07:01:00.000000+00:00',
        },
      ]);
      s1.close();

      const agg = new telemetry.TelemetryAggregator({
        db: oasisDb,
        appDataDir: appDir,
        includeCli: false,
        includeT3: false,
        includeOrca: false,
        includeAcp: false,
        scanProcesses: false,
      });

      const scan1 = agg.scanIncremental();
      assert.equal(scan1.databasesReparsed, 4);

      assert.equal(agg.isSubagent('main-1'), false);
      assert.equal(agg.isSubagent('sub-sdk-1'), true, 'SYSTEM_SDK transcript must be classified as subagent');
      assert.equal(agg.isSubagent('sub-depth-1'), true, 'nesting_depth > 0 / parent_conversation_id must be classified as subagent');

      // toConversationMetricsList filters subagents AND empty phantom rows!
      const metrics = agg.toConversationMetricsList();
      assert.equal(metrics.length, 1, `Expected only 1 primary non-phantom conversation, got ${metrics.length}`);
      assert.equal(metrics[0].conversationId, 'main-1');
      assert.equal(metrics[0].title, 'Redesigning Antigravity Prismpet Plugin');

      // Now update ONLY conversation_summaries.db with a renamed title (main-1.db mtime unchanged!)
      const s2 = createSummaryDb(sumDbPath, [
        {
          conversation_id: 'main-1',
          title: 'Oasis V5.0 Gold Master Launch',
          step_count: 125,
          last_modified_time: '2026-12-19 07:10:00.000000+00:00',
        },
        {
          conversation_id: 'sub-depth-1',
          agent_name: 'research',
          parent_conversation_id: 'main-1',
          nesting_depth: 1,
          last_modified_time: '2026-12-19 07:01:00.000000+00:00',
        },
      ]);
      s2.close();
      // Bump mtime explicitly so fast filesystems observe a new stamp
      const future = new Date(Date.now() + 2000);
      fs.utimesSync(sumDbPath, future, future);

      const scan2 = agg.scanIncremental();
      assert.equal(scan2.databasesReparsed, 0, 'Individual conversation .db files must NOT be reparsed');
      assert.equal(scan2.summariesChanged, true, 'a rename needs a push even without new requests');
      assert.equal(agg.scanIncremental().summariesChanged, false, 'a stable summary must not keep publishing');
      const metrics2 = agg.toConversationMetricsList();
      assert.equal(metrics2[0].title, 'Oasis V5.0 Gold Master Launch', 'Title must refresh from conversation_summaries.db even on 0-reparse scan');
    } finally {
      oasisDb.close();
      rmTempDir(tmp);
    }
  });

  it('readConversationOverview uses authoritative conversation_summaries children and never leaves idle swarm stuck in waiting', () => {
    const tmp = makeTempDir('oasis-ov-summaries-');
    try {
      telemetry.clearConversationOverviewCache();
      telemetry.clearConversationSummariesCache();
      const appDir = path.join(tmp, 'antigravity');
      const cid = 'conv-swarm-idle';
      populateConversationDb(path.join(appDir, 'conversations', `${cid}.db`), { requestId: 'r-sw-1' });

      const logsDir = path.join(appDir, 'brain', cid, '.system_generated', 'logs');
      fs.mkdirSync(logsDir, { recursive: true });
      fs.writeFileSync(
        path.join(logsDir, 'transcript.jsonl'),
        [
          JSON.stringify({ step_index: 0, type: 'USER_INPUT', source: 'USER_EXPLICIT', content: 'Launch swarm' }),
          JSON.stringify({
            step_index: 1,
            type: 'PLANNER_RESPONSE',
            tool_calls: [
              { name: 'swarm', args: { action: '"add"', name: '"architect"' } },
              { name: 'swarm', args: { action: '"add"', name: '"verifier"' } },
              { name: 'invoke_subagent', args: { Role: '"Code Auditor"' } },
            ],
          }),
        ].join('\n') + '\n',
      );

      // 1. No conversation_summaries.db, idle conversation (swarm add without kill) -> 0 running/waiting!
      const idleOv = telemetry.readConversationOverview(appDir, cid);
      assert.equal(idleOv.subagents.length, 3);
      const nonDone = idleOv.subagents.filter((s) => s.status !== 'done');
      assert.equal(nonDone.length, 0, `Idle swarm must have 0 running/waiting subagents, got: ${JSON.stringify(idleOv.subagents)}`);

      // 2. When actively running, transcript fallback still reports unkilled swarm members as running
      const runningOv = telemetry.readConversationOverview(appDir, cid, { isRunning: true });
      assert.ok(runningOv.subagents.some((s) => s.name === 'architect' && s.status === 'running'));

      // 3. When conversation_summaries.db exists, it becomes the authoritative primary source!
      const sumDb = createSummaryDb(path.join(appDir, 'conversation_summaries.db'), [
        {
          conversation_id: cid,
          title: 'Swarm Parent',
          status: 'CASCADE_RUN_STATUS_IDLE',
          not_fully_idle: 1,
          last_modified_time: new Date().toISOString(),
        },
        {
          conversation_id: 'child-arch',
          agent_name: 'architect',
          parent_conversation_id: cid,
          nesting_depth: 1,
          status: 'CASCADE_RUN_STATUS_RUNNING',
          not_fully_idle: 1,
          last_modified_time: new Date().toISOString(),
        },
        {
          conversation_id: 'child-ver',
          agent_name: 'verifier',
          parent_conversation_id: cid,
          nesting_depth: 1,
          status: 'CASCADE_RUN_STATUS_IDLE',
          not_fully_idle: 0,
          last_modified_time: new Date().toISOString(),
        },
      ]);
      sumDb.close();

      const authOv = telemetry.readConversationOverview(appDir, cid);
      assert.equal(authOv.subagents.length, 2, 'Authoritative DB children replace heuristic transcript list');
      const authMap = new Map(authOv.subagents.map((s) => [s.name, s.status]));
      assert.equal(authMap.get('architect'), 'running');
      assert.equal(authMap.get('verifier'), 'done');
    } finally {
      rmTempDir(tmp);
    }
  });
});
