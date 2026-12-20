import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const { buildStudioSessions } = await loadWorkspaceModule('daemon', 'snapshot-sessions');
const { buildConversations, countActiveSubagents } = await loadWorkspaceModule('daemon', 'rpc/session-metrics');
const { TelemetryAggregator } = await loadWorkspaceModule('telemetry');
const minute = 60_000;

function fixture(t) {
  const home = makeTempDir('oasis-status-');
  t.after(() => rmTempDir(home));
  const paths = { appDataDir: path.join(home, 'app'), cliDataDir: path.join(home, 'cli') };
  const acp = path.join(home, 'acp');
  const aggregator = new TelemetryAggregator({ ...paths, home, env: {}, extraAcpDirs: [acp] });
  const now = Date.now();
  const metric = (conversationId, updatedAt = now - minute, source = 'app') => ({
    conversationId, updatedAt, source, context: {}, turnCount: 1, orbMode: 'working', isActive: true, isWaitingUser: false,
  });
  const hook = (conversationId, orbMode, updatedAt = now, source = 'app') => ({
    conversationId, orbMode, updatedAt, source, model: 'antigravity', stepCount: 1,
  });
  const seed = (rows, dir = paths.appDataDir) => {
    fs.mkdirSync(path.join(dir, 'conversations'), { recursive: true });
    const db = new DatabaseSync(path.join(dir, 'conversation_summaries.db'));
    try {
      db.exec(`CREATE TABLE conversation_summaries (
        conversation_id TEXT PRIMARY KEY, status TEXT, last_modified_time INTEGER,
        parent_conversation_id TEXT, not_fully_idle INTEGER, killed INTEGER
      )`);
      const insert = db.prepare('INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?)');
      for (const [id, status, time = now, parent = '', active = 0, killed = 0] of rows) {
        insert.run(id, 'CASCADE_RUN_STATUS_' + status, time, parent, active, killed);
      }
    } finally { db.close(); }
  };
  const settings = { enabled: true, includeCli: true, includeAcp: true };
  const opts = { paths, aggregator, liveSessions: [], metricsList: [], allWorkers: [] };
  const deps = {
    paths, aggregator, settings: { getConfig: () => ({ telemetry: settings }) },
    hookReceiver: { getLiveSessions: () => opts.liveSessions },
    db: { listExternalWorkers: () => opts.allWorkers },
  };
  aggregator.toConversationMetricsList = () => opts.metricsList;
  return { seed, metric, hook, now, opts, deps, settings, acp };
}

test('Studio and telemetry recover user waits and terminal states, and prefer newer hooks', (t) => {
  const { seed, metric, hook, now, opts, deps } = fixture(t);
  seed([
    ['pending', 'WAITING_FOR_USER'], ['finished', 'IDLE'], ['killed', 'RUNNING', now, '', 1, 1],
    ['resumed', 'WAITING_FOR_USER', now - 1000], ['settled', 'IDLE'], ['old', 'WAITING_FOR_USER', now - 6 * minute],
  ]);
  opts.metricsList = ['pending', 'finished', 'killed', 'resumed', 'settled'].map((id) => metric(id));
  opts.metricsList.push({ ...metric('old', now - 6 * minute), isActive: false, orbMode: 'idle' });
  opts.liveSessions = [hook('resumed', 'searching'), hook('settled', 'breathing', now - 2000)];
  const byId = (rows) => Object.fromEntries(rows.map((row) => [row.conversationId, row]));
  const studio = byId(buildStudioSessions(opts).sessions);
  const rpc = byId(buildConversations(deps));
  assert.equal(studio.pending.orbState, 'waiting');
  assert.equal(studio.pending.updatedAt, now);
  assert.equal(rpc.pending.isWaitingUser, true);
  assert.equal(rpc.pending.isActive, true);
  assert.equal(rpc.pending.orbMode, 'breathing');
  assert.equal(studio.resumed.orbState, 'searching');
  for (const id of ['finished', 'killed', 'settled', 'old']) {
    assert.equal(studio[id].orbState, 'idle', id);
    assert.equal(rpc[id].isActive, false, id);
    assert.equal(rpc[id].isWaitingUser, false, id);
  }
});

test('missing or stale parents cannot keep old child waits alive indefinitely', (t) => {
  const { seed, metric, now, opts, deps } = fixture(t);
  const old = now - 31 * minute;
  seed([
    ['stale', 'RUNNING', old, '', 1], ['recent', 'RUNNING', now, '', 1],
    ['a', 'WAITING_FOR_USER', old, 'missing'], ['b', 'RUNNING', old, 'stale'],
    ['c', 'WAITING_FOR_USER', old, 'recent'], ['d', 'WAITING_FOR_USER', now, 'missing'],
  ]);
  opts.metricsList = ['missing', 'recent', 'stale'].map((id) => metric(id));
  const children = buildStudioSessions(opts).sessions.flatMap((s) => s.subagents);
  assert.deepEqual(Object.fromEntries(children.map((c) => [c.id, c.status])), {
    a: 'done', b: 'done', c: 'waiting', d: 'waiting',
  });
  assert.equal(countActiveSubagents(deps, true), 2);
});

test('recent child activity survives the 20-session cut without pinning historical errors', (t) => {
  const { seed, metric, now, opts } = fixture(t);
  const old = now - 86_400_000;
  seed([['ask', 'WAITING_FOR_USER', now, 'parent'], ['archived', 'FAILED', old, 'history']]);
  opts.metricsList = [
    ...Array.from({ length: 20 }, (_, i) => metric('item-' + i, now - 1000 - i)),
    metric('parent', old), metric('history', old), metric('external', old),
  ];
  opts.allWorkers = ['timeout', 'stale', 'completed', 'aborted'].map((status) => ({
    workerId: status, status, backend: 'codex', ownerConversationId: 'external', updatedAtMs: now - 100,
  }));
  const { sessions } = buildStudioSessions(opts);
  assert.equal(sessions.length, 20);
  assert.equal(sessions[0].conversationId, 'parent');
  assert.equal(sessions[0].subagents[0].status, 'waiting');
  assert.equal(sessions[1].conversationId, 'external');
  assert.deepEqual(sessions[1].subagents.map((c) => c.status), ['error', 'error', 'done', 'done']);
  assert.equal(sessions.some((s) => s.conversationId === 'history'), false);
});

test('native child rows follow CLI and ACP visibility even before the next index scan', (t) => {
  const { seed, metric, hook, now, opts, settings, acp } = fixture(t);
  seed([['cli-child', 'WAITING_FOR_USER', now, 'parent']], opts.paths.cliDataDir);
  seed([['acp-child', 'WAITING_FOR_USER', now, 'parent']], acp);
  opts.aggregator.discoverSources();
  opts.metricsList = [metric('parent'), metric('cli', now, 'cli'), metric('other', now, 'orca')];
  opts.liveSessions = [hook('cli-live', 'breathing', now, 'cli'), hook('acp-live', 'breathing', now, 'acp')];
  const visible = buildStudioSessions({ ...opts, ...settings }).sessions;
  const children = visible.find((s) => s.conversationId === 'parent').subagents;
  assert.deepEqual(children.map((s) => s.id).sort(), ['acp-child', 'cli-child']);
  const hidden = buildStudioSessions({ ...opts, includeCli: false, includeAcp: false }).sessions;
  assert.deepEqual(hidden.map((s) => s.conversationId), ['parent']);
  assert.deepEqual(hidden[0].subagents, []);
});

test('StudioSnapshot keeps a newer child Stop under its parent while the native index catches up', async (t) => {
  const [daemon, protocol, store] = await Promise.all(['daemon', 'protocol', 'store'].map((name) => loadWorkspaceModule(name)));
  const { seed, opts, now } = fixture(t);
  seed([
    ['parent', 'WAITING_FOR_USER', now - 1000],
    ['child', 'RUNNING', now - 1000, 'parent'],
  ]);
  const home = path.dirname(opts.paths.appDataDir);
  const env = {
    HOME: home, USERPROFILE: home, AGY_OASIS_VAULT: 'memory', AGY_OASIS_SKIP_QUOTA_EXEC: '1',
    AGY_OASIS_HOME: path.join(home, 'oasis'), AGY_APP_HOME: opts.paths.appDataDir, AGY_CLI_HOME: opts.paths.cliDataDir,
  };
  const paths = protocol.getOasisPaths(env);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const packs = new store.PackManager({ db, settingsStore: settings, packsDir: paths.packsDir });
    const rulesEngine = new store.RulesEngine();
    const hookReceiver = new daemon.HookReceiver({ paths, db, settings, rulesEngine, enableSocket: false });
    const aggregator = new TelemetryAggregator({ ...opts.paths, home, env });
    const deps = { paths, db, settings, packs, rulesEngine, hookReceiver, aggregator, getTargetManager: () => null,
      startedAtMs: now, baseDir: paths.oasisHome };
    hookReceiver.ingestObject({ v: 2, tsMs: now - 2000, hookEventName: 'PreInvocation', conversationId: 'parent' });
    const stop = (fullyIdle, tsMs) => hookReceiver.ingestObject({
      v: 2, tsMs, hookEventName: 'Stop', conversationId: 'child', fullyIdle,
    });
    const { registerTelemetrySettingsGitRuntimeRpcs } = await loadWorkspaceModule('daemon', 'rpc/telemetry-settings-rpc');
    const handlers = {};
    registerTelemetrySettingsGitRuntimeRpcs({ register: (method, spec) => { handlers[method] = spec.handler; } }, deps);
    const overview = () => handlers['telemetry.getOverview']({ conversationId: 'parent' });
    stop(false, now - 500);
    const first = daemon.buildStudioSnapshot(deps);
    assert.equal(first.activeOrbState, 'waiting');
    assert.deepEqual(first.sessions.map((s) => s.conversationId), ['parent']);
    assert.equal(first.sessions[0].subagents[0].status, 'waiting');
    assert.equal(countActiveSubagents(deps, true), 1);
    const waiting = overview();
    assert.equal(waiting.orbMode, 'breathing');
    assert.equal(waiting.subagents[0].status, 'waiting');
    stop(true, now);
    assert.equal(daemon.buildStudioSnapshot(deps).sessions[0].subagents[0].status, 'done');
    assert.equal(countActiveSubagents(deps, true), 0);
    assert.equal(overview().subagents[0].status, 'done');
    settings.updateConfig({ telemetry: { enabled: false } });
    assert.deepEqual(daemon.buildStudioSnapshot(deps).sessions, []);
  } finally { db.close(); }
});

test('ACP transcript hooks stay out of App sessions when the source is disabled', async (t) => {
  const { HookReceiver } = await loadWorkspaceModule('daemon', 'hook-receiver');
  const { opts, settings, deps, now } = fixture(t);
  const recorded = [];
  const receiver = new HookReceiver({
    paths: { ...opts.paths, spoolPath: path.join(opts.paths.appDataDir, 'spool') },
    settings: deps.settings, db: { insertHookEvent: (row) => recorded.push(row) },
    rulesEngine: { evaluate: () => [] }, enableSocket: false,
  });
  const hook = (conversationId, transcriptPath) => ({
    v: 2, hookEventName: 'Stop', fullyIdle: false, conversationId, transcriptPath, tsMs: now,
  });
  const acp = hook('acp', '/profile/antigravity-acp/brain/acp/logs/transcript.jsonl');
  const app = hook('app', '/profile/antigravity/brain/app/logs/transcript.jsonl');
  const cli = hook('cli', '/profile/antigravity-cli/brain/cli/logs/transcript.jsonl');
  settings.includeCli = settings.includeAcp = false;
  for (const event of [app, cli, acp]) receiver.ingestObject(event, { silent: true });
  assert.deepEqual(recorded.map((r) => r.conversationId), ['app']);
  settings.includeAcp = true;
  receiver.ingestObject(acp, { silent: true });
  assert.equal(receiver.getLiveSessions().find((row) => row.conversationId === 'acp').source, 'acp');
  settings.includeAcp = false;
  assert.deepEqual(receiver.getLiveSessions().map((row) => row.conversationId), ['app']);
});

test('sessionDataDirs filters empty cliDataDir and ACP dirs so empty paths never probe cwd', async () => {
  const { sessionDataDirs } = await loadWorkspaceModule('daemon', 'session-state');
  const fakeAgg = { getAcpDataDirs: () => ['', '/tmp/acp-a', ''] };
  assert.deepEqual(
    sessionDataDirs({ appDataDir: '/tmp/app', cliDataDir: '' }, fakeAgg, { includeCli: true, includeAcp: true }),
    ['/tmp/app', '/tmp/acp-a'],
  );
  assert.deepEqual(
    sessionDataDirs({ appDataDir: '', cliDataDir: '' }, { getAcpDataDirs: () => [] }, { includeCli: true, includeAcp: true }),
    [],
  );
});

test('countActiveSubagents honors includeCli override and returns 0 immediately when telemetry is disabled', (t) => {
  const { seed, hook, now, opts, deps, settings } = fixture(t);
  seed([['cli-child', 'RUNNING', now, 'parent']], opts.paths.cliDataDir);
  opts.allWorkers = [{ workerId: 'ext-1', status: 'running', backend: 'codex', ownerConversationId: 'parent', updatedAtMs: now }];
  opts.liveSessions = [
    hook('app-sub', 'working', now, 'app'),
    hook('cli-sub', 'working', now, 'cli'),
  ];
  opts.aggregator.isSubagent = (id) => id === 'app-sub' || id === 'cli-sub';

  const seenCfgs = [];
  deps.hookReceiver = {
    getLiveSessions: (cfg) => {
      seenCfgs.push(cfg);
      return opts.liveSessions.filter((s) => s.source !== 'cli' || cfg?.includeCli !== false);
    },
  };

  settings.includeCli = false;
  // Calling with includeCli=true must pass { ...telemetry, includeCli: true } to getLiveSessions and include CLI subagents.
  assert.equal(countActiveSubagents(deps, true), 4);
  assert.equal(seenCfgs.at(-1)?.includeCli, true);
  assert.equal(seenCfgs.at(-1)?.enabled, true);

  // Calling with includeCli=false must exclude CLI subagents and pass includeCli: false.
  settings.includeCli = true;
  assert.equal(countActiveSubagents(deps, false), 2);
  assert.equal(seenCfgs.at(-1)?.includeCli, false);

  // Disabled telemetry must return 0 immediately without querying hooks or workers.
  const callsBefore = seenCfgs.length;
  settings.enabled = false;
  assert.equal(countActiveSubagents(deps, true), 0);
  assert.equal(seenCfgs.length, callsBefore);
});

test('telemetry.getOverview preserves summary-derived error orbMode after daemon restart without live hooks', async (t) => {
  const [daemon, protocol, store] = await Promise.all(['daemon', 'protocol', 'store'].map((name) => loadWorkspaceModule(name)));
  const { seed, opts, now } = fixture(t);
  seed([['crashed-conv', 'FAILED', now - 1000]]);
  const home = path.dirname(opts.paths.appDataDir);
  const env = {
    HOME: home, USERPROFILE: home, AGY_OASIS_VAULT: 'memory', AGY_OASIS_SKIP_QUOTA_EXEC: '1',
    AGY_OASIS_HOME: path.join(home, 'oasis'), AGY_APP_HOME: opts.paths.appDataDir, AGY_CLI_HOME: opts.paths.cliDataDir,
  };
  const paths = protocol.getOasisPaths(env);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const packs = new store.PackManager({ db, settingsStore: settings, packsDir: paths.packsDir });
    const rulesEngine = new store.RulesEngine();
    const hookReceiver = new daemon.HookReceiver({ paths, db, settings, rulesEngine, enableSocket: false });
    const aggregator = new TelemetryAggregator({ ...opts.paths, home, env });
    const deps = {
      paths, db, settings, packs, rulesEngine, hookReceiver, aggregator,
      getTargetManager: () => null, startedAtMs: now, baseDir: paths.oasisHome,
    };
    const { registerTelemetrySettingsGitRuntimeRpcs } = await loadWorkspaceModule('daemon', 'rpc/telemetry-settings-rpc');
    const handlers = {};
    registerTelemetrySettingsGitRuntimeRpcs({ register: (method, spec) => { handlers[method] = spec.handler; } }, deps);
    const overview = handlers['telemetry.getOverview']({ conversationId: 'crashed-conv' });
    assert.equal(overview.orbMode, 'error');
  } finally {
    db.close();
  }
});
