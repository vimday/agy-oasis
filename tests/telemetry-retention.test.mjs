import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [store, telemetry, sync, rpc] = await Promise.all([
  loadWorkspaceModule('store'), loadWorkspaceModule('telemetry'),
  loadWorkspaceModule('power-services', 'remote-sync/usage-sync'),
  loadWorkspaceModule('daemon', 'rpc/accounts-proxy-sync-rpc'),
]);
const day = 86_400_000;
const request = (id, timestampMs) => ({
  id, timestampMs, source: 'app', model: 'sample', conversationId: 'fixture',
  inputTokens: 100, outputTokens: 25, cacheReadTokens: 10, status: 'recorded',
});

test('replaying a shared envelope after pruning preserves each day exactly once', (t) => {
  const syncDir = realpathSync(makeTempDir('oasis-retention-'));
  const db = new store.OasisDb({ memory: true, retentionDays: store.TELEMETRY_RETENTION_DAYS });
  t.after(() => { db.close(); rmTempDir(syncDir); });
  const focus = new telemetry.FocusChronometer({ db });
  let now = +new Date(2026, 11, 10, 12);
  t.mock.method(Date, 'now', () => now);
  const identity = { deviceId: 'peer-device', deviceName: 'Peer' };
  const records = [request('earlier', now - 29 * day), request('recent', now - 1000)];
  sync.exportUsageToSharedFolder({ syncDir, identity, records });
  const config = { telemetry: { enabled: true }, sync: { usageSyncTarget: syncDir } };
  const remoteSync = { ...sync, ensureDeviceIdentity: () => ({ deviceId: 'own-device' }) };
  const run = () => rpc.runUsageFolderSync({
    db, settings: { getConfig: () => config }, paths: {}, power: { remoteSync },
  }, { importOnly: true });
  assert.equal(run().records, 2);
  assert.equal(focus.seedFromDatabase(), 2);
  const journal = db.listFocusDaily();
  assert.deepEqual(journal.map(({ turns, inputTokens }) => [turns, inputTokens]), [[1, 100], [1, 100]]);
  now += 3 * day;
  for (let i = 0; i < 3; i++) {
    db.pruneRetention();
    assert.equal(run().records, 1);
    assert.equal(db.getSetting('sync.lastUsageImport').peers[0].records, 1);
    assert.equal(focus.seedFromDatabase(), 0);
    assert.deepEqual(db.queryRequestEvents().map((r) => r.id), ['sync:recent']);
    assert.deepEqual(db.listFocusDaily(), journal);
  }
  // A previous client may still send an unfiltered envelope.
  remoteSync.importUsageFromSharedFolder = () => ({ peers: [], records });
  assert.equal(run().records, 1);
  assert.equal(focus.seedFromDatabase(), 0);
  assert.deepEqual(db.listFocusDaily(), journal);
  config.telemetry.enabled = false;
  remoteSync.ensureDeviceIdentity = () => assert.fail('telemetry disabled');
  assert.equal(run().records, 0);
});

test('live stores reject stale writes and skip expired pending rows before boot maintenance', (t) => {
  const home = makeTempDir('oasis-pending-retention-');
  const dbPath = path.join(home, 'events.db');
  const now = +new Date(2026, 10, 10, 12);
  t.mock.method(Date, 'now', () => now);
  const cutoff = now - 30 * day;
  const legacy = new store.OasisDb(dbPath);
  legacy.upsertRequestEvents([request('legacy', cutoff - 1)]);
  legacy.close();
  const db = new store.OasisDb({ dbPath, retentionDays: store.TELEMETRY_RETENTION_DAYS });
  t.after(() => { db.close(); rmTempDir(home); });
  const inputTokens = 3_500_000_000, cacheReadTokens = 5_000_000_000, outputTokens = 2 ** 32;
  assert.equal(db.upsertRequestEvents([request('expired', cutoff - 1),
    { ...request('boundary', cutoff), inputTokens, cacheReadTokens, outputTokens }]), 1);
  const clock = new telemetry.FocusChronometer({ db });
  assert.equal(clock.seedFromDatabase(), 1);
  const [row] = db.listFocusDaily();
  assert.deepEqual([row.inputTokens, row.cacheTokens, row.outputTokens], [inputTokens, cacheReadTokens, outputTokens]);
  assert.equal(Object.values(row.hourly).find((hour) => hour.turns === 1).inputTokens, inputTokens);
  db.pruneRetention();
  assert.deepEqual(db.queryRequestEvents().map((r) => r.id), ['boundary']);
  assert.equal(clock.seedFromDatabase(), 0);
});

test('hook payload limit is 4096 serialized UTF-8 bytes, including multibyte and escaped characters', (t) => {
  const db = new store.OasisDb(':memory:');
  t.after(() => db.close());
  const full = { x: '语'.repeat(1360) + '🌊' + '\n\n' };
  assert.equal(Buffer.byteLength(JSON.stringify(full)), 4096);
  const raws = [full, { x: full.x + 'a' }, { x: '字'.repeat(3000) }];
  raws.forEach((raw, i) => db.insertHookEvent({ tsMs: i + 1, eventName: 'PostToolUse', raw }));
  assert.deepEqual(db.listHookEvents().map((row) => row.raw), [
    { _truncated: true, bytes: 9008 }, { _truncated: true, bytes: 4097 }, full,
  ]);
});

test('a failed prune rolls back earlier deletions and reaches the boot diagnostic', async (t) => {
  const loops = await loadWorkspaceModule('daemon', 'daemon-loops');
  const home = makeTempDir('oasis-atomic-retention-');
  const dbPath = path.join(home, 'events.db');
  const db = new store.OasisDb(dbPath);
  t.after(() => { db.close(); rmTempDir(home); });
  db.upsertRequestEvents([request('old', Date.now() - 31 * day)]);
  db.insertHookEvent({ tsMs: Date.now(), eventName: 'PostToolUse' });
  const raw = store.openSqliteDatabase(dbPath);
  try {
    raw.exec("CREATE TRIGGER interrupted BEFORE DELETE ON request_events BEGIN SELECT RAISE(ABORT, 'interrupted'); END;");
  } finally { raw.close(); }
  assert.throws(() => db.pruneRetention(0), /interrupted/);
  assert.equal(db.listHookEvents().length, 1);
  const diagnostics = [];
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const timer = loops.startDaemonMaintenanceLoop({
    db, isClosing: () => false, diagnostics: { record: (...args) => diagnostics.push(args) },
  });
  t.mock.timers.tick(15_000);
  clearInterval(timer);
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0][2], 'DB_MAINTENANCE_ERROR');
  assert.match(diagnostics[0][3], /interrupted/);
});

test('undated checkpointRequests pin their inferred date and do not resurrect after 30-day prune', (t) => {
  const db = new store.OasisDb({ memory: true, retentionDays: store.TELEMETRY_RETENTION_DAYS });
  t.after(() => db.close());
  const focus = new telemetry.FocusChronometer({ db });
  const start = +new Date(2026, 10, 1, 12);
  let now = start;
  t.mock.method(Date, 'now', () => now);
  const inferredDates = {};
  const decoded = {
    generations: [],
    times: new Map(),
    checkpointRequests: [{
      requestId: 'cp-req-undated-1', stepIndex: 4, modelName: 'gemini-4-neon',
      inputTokens: 120, cacheReadTokens: 30, outputTokens: 40, durationMs: 800,
      timestampMs: null, isCompaction: false,
    }],
  };
  const first = telemetry.extractRequestEvents(decoded, 'conv-cp', { fallbackTimestampMs: start, inferredDates });
  assert.equal(first.length, 1);
  assert.equal(first[0].timestampMs, start);
  assert.equal(inferredDates['cp:4']?.ms, start);
  assert.equal(db.upsertRequestEvents(first), 1);
  assert.equal(focus.seedFromDatabase(), 1);
  const baseline = db.listFocusDaily();
  assert.equal(baseline.length, 1);
  // Advance past 30 days and prune; touching the DB file (new mtime = now) must NOT resurrect the checkpoint.
  now = start + 32 * day;
  db.pruneRetention();
  assert.equal(db.queryRequestEvents().length, 0);
  const rescan = telemetry.extractRequestEvents(decoded, 'conv-cp', { fallbackTimestampMs: now, inferredDates });
  assert.equal(rescan[0].timestampMs, start);
  assert.equal(db.upsertRequestEvents(rescan), 0);
  assert.equal(focus.seedFromDatabase(), 0);
  assert.deepEqual(db.listFocusDaily(), baseline);
});
