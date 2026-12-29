import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [store, telemetry, protocol, native, loops] = await Promise.all([
  loadWorkspaceModule('store'), loadWorkspaceModule('telemetry'), loadWorkspaceModule('protocol'),
  loadWorkspaceModule('stage-ui', 'modules/native-page-state'), loadWorkspaceModule('daemon', 'daemon-loops'),
]);

test('one usage query preserves partial UTC pricing days, exact boundaries and source filters', (t) => {
  const db = new store.OasisDb(':memory:');
  t.after(() => db.close());
  const now = Date.UTC(2026, 5, 14, 20, 5);
  const week = now - 7 * 86_400_000;
  const midnight = Date.UTC(2026, 5, 14, 16); // Local midnight in UTC+8.
  const month = midnight - 29 * 86_400_000;
  const times = [month - 1, month, week - 1, week, midnight - 1, midnight, now, now + 1];
  db.upsertRequestEvents(['app', 'cli', 'acp'].flatMap((source) =>
    times.flatMap((timestampMs, i) => [0, 0.25, null].map((costUsd, j) => ({
      id: [source, i, j].join('-'), conversationId: 'test', source, model: 'unknown-price',
      timestampMs, inputTokens: 5, cacheReadTokens: 2, outputTokens: i, costUsd, status: 'ok',
    })))));
  for (const includeCli of [true, false]) for (const includeAcp of [true, false]) {
    const filters = { includeCli, includeAcp };
    const groups = db.queryUsageGroups(month, now, filters, [week, midnight]);
    for (const [start, buckets] of [[month, 6], [week, 4], [midnight, 2]]) {
      const summary = telemetry.summarizeUsageGroups(groups.filter((g) => g.timestampMs >= start));
      assert.deepEqual(summary, telemetry.summarizeUsageGroups(db.queryUsageGroups(start, now, filters)));
      assert.equal(summary.unpricedRequests, buckets * (1 + Number(includeCli) + Number(includeAcp)));
      assert.equal(summary.totalRequests, summary.unpricedRequests * 3);
      assert.equal(summary.totalCostUsd, summary.unpricedRequests * 0.25);
    }
  }
});

test('native telemetry opt-out immediately removes the entire cached usage history', () => {
  const config = protocol.createDefaultOasisConfig('studio');
  const ctx = { getState: () => ({ config }), doc: { documentElement: { lang: 'en' } }, isDark: () => false };
  const cached = native.buildFallbackSnapshot(ctx);
  cached.externalWorkers = [{ id: 'old' }];
  cached.todayUsage = { totalRequests: 2 };
  cached.usageWindows = { today: cached.todayUsage, days7: { totalRequests: 5 }, days30: { totalRequests: 12 } };
  const live = native.resolveNativeSnapshot(ctx, cached, false, null);
  config.telemetry.enabled = false;
  const off = native.resolveNativeSnapshot(ctx, cached, false, live);
  assert.equal(off.todayUsage, undefined);
  assert.deepEqual(off.externalWorkers, []);
  assert.equal(off.usageWindows, undefined);
  assert.equal(cached.usageWindows.days30.totalRequests, 12);
});

test('manual usage import seeds eligible focus activity before notifying both views and remains idempotent', async (t) => {
  const { registerAccountsProxySyncRpcs } = await loadWorkspaceModule('daemon', 'rpc/accounts-proxy-sync-rpc');
  const db = new store.OasisDb(':memory:');
  t.after(() => db.close());
  const config = protocol.createDefaultOasisConfig('studio');
  Object.assign(config.telemetry, { enabled: true, focusChronometer: true, includeCli: false });
  const focusChronometer = new telemetry.FocusChronometer({ db });
  const records = ['app', 'cli'].map((source) => ({
    id: source, source, model: 'unknown', timestampMs: Date.now() - 1000,
    inputTokens: 8, cacheReadTokens: 0, outputTokens: 4, costKnown: false,
  }));
  const remoteSync = {
    ensureDeviceIdentity: () => ({ deviceId: 'local' }),
    importUsageFromSharedFolder: () => ({ peers: [{ deviceId: 'peer', recordCount: records.length }], records }),
  };
  const notices = [];
  const methods = {};
  registerAccountsProxySyncRpcs({ register: (key, { handler }) => { methods[key] = handler; } }, {
    db, settings: { getConfig: () => config }, paths: {}, power: { remoteSync }, focusChronometer,
    onBroadcastStage: () => notices.push(['stage', db.pendingFocusRequests(Date.now()).length]),
    onStateChanged: () => notices.push(['studio', db.pendingFocusRequests(Date.now()).length]),
  });
  const run = () => methods['sync.usageImport']({ source: 'fixture' });
  assert.equal(run().records, 2);
  assert.deepEqual(notices, [['stage', 1], ['studio', 1]]);
  assert.equal(db.pendingFocusRequests(Date.now())[0].id, 'sync:cli');
  run();
  assert.equal(db.listFocusDaily().reduce((sum, day) => sum + day.inputTokens, 0), 8);
  config.telemetry.focusChronometer = false;
  config.telemetry.includeCli = true;
  run();
  assert.equal(db.pendingFocusRequests(Date.now()).length, 1);
});

test('Studio follows asynchronously populated usage windows until the reader selects a period', async (t) => {
  const { h, render, OasisApp, createDefaultSnapshot, createOasisI18n } = await loadStudio();
  const restore = installDocument();
  const root = new TestElement('div');
  t.after(() => { render(null, root); restore(); });
  const en = createOasisI18n('en');
  const transport = {};
  const empty = telemetry.summarizeUsageGroups([]);
  const show = (today, days7, days30, telemetryEnabled = true) => {
    const externalSnapshot = { ...createDefaultSnapshot(), language: 'en', focusEnabled: false,
      telemetryEnabled, todayUsage: today, usageWindows: { today, days7, days30 } };
    render(h(OasisApp, { layoutMode: 'full', initialSection: 'stats', externalSnapshot, transport }), root);
  };
  const card = () => root.by('class', 'oasis-card oasis-models');
  const button = (name) => card().all((el) => el.tagName === 'button' && el.textContent === en.tOasis('oasis.usage.' + name))[0];
  const history = { ...empty, totalRequests: 15, totalInputTokens: 42 };
  show(empty, empty, empty);
  assert.equal(card(), undefined);
  show(empty, empty, history);
  assert.equal(button('last30d').getAttribute('aria-pressed'), 'true');
  assert.match(card().textContent, /42/);
  show(empty, history, history);
  assert.equal(button('last7d').getAttribute('aria-pressed'), 'true');
  await button('today').fire('click');
  show(empty, history, history);
  assert.equal(button('today').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(card().textContent, /42/);
  show(history, history, history, false);
  assert.equal(card(), undefined);
});

test('quiet scans keep the heartbeat alive and refresh only when the visible usage changes', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: +new Date(2026, 5, 1, 23, 59, 40) });
  const config = protocol.createDefaultOasisConfig('studio');
  config.desktopPet.enabled = true;
  Object.assign(config.telemetry, { enabled: true, focusChronometer: true, trackSafetyLogs: false });
  const events = [];
  const slices = [];
  const firstWeek = telemetry.dateRange('7d').start;
  let owner = true;
  const timer = loops.startDaemonBackgroundLoops({
    settings: { getConfig: () => config },
    audioBridge: { isAvailable: () => false, isScreenMirrored: () => false },
    quotaService: { getLatest: () => null, refreshIfNeeded: async () => null },
    aggregator: { scanIncremental: () => { events.push('scan'); return { databasesReparsed: 0, eventsPersisted: 0 }; } },
    focusChronometer: { seedFromDatabase: () => events.push('focus') },
    onTick: () => events.push('refresh'), onStageOnly: () => {},
    onUsageSync: () => { events.push('import'); return true; },
    hasExpiredUsage: (range) => { slices.push(range); return range.startMs === firstWeek + 75_000; },
    checkStillOwner: () => { events.push('owner'); return owner; },
    onPetTick: () => events.push('pet'),
  });
  t.after(() => clearInterval(timer));
  const tick = () => {
    t.mock.timers.tick(15_000);
    assert.equal(events.shift(), 'owner');
    return events.splice(0);
  };
  assert.deepEqual(tick(), ['scan', 'pet']);
  assert.deepEqual(slices, [{ startMs: firstWeek, endMs: firstWeek + 14_999, includeCli: true, includeAcp: true }]);
  assert.deepEqual(tick(), ['scan', 'focus', 'pet', 'refresh']);
  assert.deepEqual(tick(), ['scan', 'pet']);
  Object.assign(config.sync, { usageSyncEnabled: true, usageSyncTarget: 'fixture' });
  assert.deepEqual(tick(), ['scan', 'import', 'focus', 'pet', 'refresh']);
  assert.deepEqual(tick(), ['scan', 'pet']);
  assert.deepEqual(tick(), ['scan', 'pet', 'refresh']);
  config.telemetry.includeCli = false;
  assert.deepEqual(tick(), ['scan', 'focus', 'pet', 'refresh']);
  assert.deepEqual(tick(), ['scan', 'pet']);
  assert.equal(slices.at(-1).includeCli, false);
  config.telemetry.enabled = false;
  assert.deepEqual(tick(), ['pet', 'refresh']);
  assert.deepEqual(tick(), ['pet']);
  config.desktopPet.enabled = false;
  config.telemetry.enabled = true;
  owner = false;
  assert.deepEqual(tick(), []);
});

test('a failed scan or pet tick cannot suppress a recovery, metadata-only update or completed FX refresh', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: +new Date(2026, 5, 1, 12) });
  const config = protocol.createDefaultOasisConfig('studio');
  config.desktopPet.enabled = true;
  Object.assign(config.telemetry, { enabled: true, focusChronometer: false, trackSafetyLogs: false });
  const errors = [];
  let scans = 0, updates = 0, stale = true;
  const timer = loops.startDaemonBackgroundLoops({
    settings: { getConfig: () => config },
    audioBridge: { isAvailable: () => false, isScreenMirrored: () => false },
    quotaService: { getLatest: () => null, refreshIfNeeded: async () => null },
    aggregator: { scanIncremental() {
      if (++scans === 1) throw new Error('busy');
      return { databasesReparsed: 0, eventsPersisted: 0, summariesChanged: scans === 3 };
    } },
    diagnostics: { record: (_level, _category, code) => errors.push(code) },
    fxCache: { isStale: () => stale, refresh: async () => { if (scans === 4) stale = false; } },
    onTick: () => { updates++; }, onStageOnly: () => {},
    onPetTick() { if (scans === 3) throw new Error('unavailable'); },
  });
  t.after(() => clearInterval(timer));
  for (const expected of [0, 1, 2, 3, 3]) {
    t.mock.timers.tick(15_000);
    await new Promise(setImmediate);
    assert.equal(updates, expected);
  }
  assert.deepEqual(errors, ['TELEMETRY_SCAN_ERROR', 'PET_TICK_ERROR']);
});
