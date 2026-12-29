import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [daemon, protocol, store, telemetry] = await Promise.all(
  ['daemon', 'protocol', 'store', 'telemetry'].map((name) => loadWorkspaceModule(name)),
);

function fixture(t) {
  const dir = makeTempDir('oasis-service-');
  const env = {
    HOME: dir, USERPROFILE: dir, AGY_OASIS_VAULT: 'memory', AGY_OASIS_SKIP_QUOTA_EXEC: '1',
    AGY_OASIS_HOME: path.join(dir, 'oasis'), AGY_APP_HOME: path.join(dir, 'app'), PLUGIN_DATA: path.join(dir, 'plugin'),
  };
  const paths = protocol.getOasisPaths(env);
  const connections = [];
  t.after(() => {
    for (const db of connections) db.close();
    rmTempDir(dir);
  });
  const connect = () => {
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    connections.push(db);
    return { db, settings: new store.SettingsStore({ db, configPath: paths.configPath }) };
  };
  return { env, paths, connect };
}

function studioFixture(t) {
  const { connect, paths } = fixture(t);
  const { db, settings } = connect();
  const packs = new store.PackManager({ db, settingsStore: settings, packsDir: paths.packsDir });
  const rulesEngine = new store.RulesEngine();
  const hookReceiver = new daemon.HookReceiver({ paths, db, settings, rulesEngine, enableSocket: false });
  const buildSnapshot = (quota = null) => daemon.buildStudioSnapshot({
    paths, db, settings, packs, rulesEngine, hookReceiver, getTargetManager: () => null,
    getQuotaSnapshot: () => quota, startedAtMs: Date.now(), baseDir: paths.oasisHome,
  });
  return { db, settings, connect, paths, packs, rulesEngine, hookReceiver, buildSnapshot };
}

async function http(ctx, method, route, body = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = method;
  const res = { writeHead(status) { this.status = status; }, end(raw) { this.data = JSON.parse(raw); } };
  await daemon.handleAuthenticatedRoute(req, res, new URL(route, 'http://localhost'), ctx);
  return res;
}

function request(id, timestampMs, overrides = {}) {
  return {
    id, conversationId: 'test', source: 'app', model: 'claude-sonnet-4-6', timestampMs,
    inputTokens: 30, cacheReadTokens: 20, outputTokens: 10, thinkingTokens: 0, responseTokens: 0,
    status: 'recorded', ...overrides,
  };
}

function localKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

test('App and CLI merge against committed settings, including presets and section resets', (t) => {
  const { connect, paths } = fixture(t);
  const app = connect();
  const cli = connect();
  assert.equal(app.settings.getConfig().scene, 'studio');
  assert.equal(cli.settings.getConfig().scene, 'studio');
  app.settings.updateConfig({ telemetry: { currency: 'CNY' }, theme: { params: { accentHue: 98 } } });
  cli.settings.applyScenePreset('stage');
  app.settings.updateConfig({ sensory: { pianoMelodyTrack: 'canon' } });
  cli.settings.resetSection('locale');
  const current = app.settings.getConfig();
  assert.equal(current.scene, 'stage');
  assert.equal(current.sensory.pianoMode, 'piano');
  assert.equal(current.sensory.pianoMelodyTrack, 'canon');
  assert.equal(current.theme.params.accentHue, 98);
  assert.equal(current.telemetry.currency, 'CNY');
  assert.deepEqual(cli.settings.getConfig(), current);
  assert.deepEqual(JSON.parse(fs.readFileSync(paths.configPath, 'utf8')), current);
  const notifications = [];
  app.settings.onChange((cfg) => { cfg.scene = 'zen'; });
  app.settings.onChange((cfg) => notifications.push(cfg.scene));
  app.settings.reloadConfig();
  assert.deepEqual(notifications, ['stage']);
  assert.equal(app.settings.getConfig().scene, 'stage');
  app.db.setSetting = () => { throw new Error('save failed'); };
  assert.throws(() => app.settings.applyScenePreset('zen'), /save failed/);
  assert.deepEqual(app.settings.getConfig(), current);
  assert.deepEqual(notifications, ['stage']);
});

test('snapshot distinguishes unknown, exhausted and full quota without fabricated activity', (t) => {
  const { buildSnapshot } = studioFixture(t);
  let quota = null;
  const snapshot = () => buildSnapshot(quota);
  const cold = snapshot();
  assert.equal(cold.quota.fiveHourRemaining, null);
  assert.equal(cold.quota.sevenDayRemaining, null);
  assert.equal(cold.quota.updatedAt, 0);
  assert.equal(cold.chronometer.streakDays, 0);
  assert.deepEqual(cold.heatmap, []);
  assert.equal(cold.todayUsage.totalRequests, 0);
  quota = telemetry.parseAgyUsageJson({ command: { data: { groups: [
    { name: 'Gemini', buckets: [{ id: '5h', remaining_fraction: 0 }] },
  ] } } }, 12345);
  assert.equal(snapshot().quota.fiveHourRemaining, 0);
  assert.equal(snapshot().quota.sevenDayRemaining, null);
  quota = telemetry.parseAgyUsageJson({ command: { data: { groups: [
    { name: 'Gemini', buckets: [{ id: 'weekly', remaining_fraction: 1 }] },
  ] } } }, 56789);
  assert.equal(snapshot().quota.fiveHourRemaining, null);
  assert.equal(snapshot().quota.sevenDayRemaining, 1);
  assert.equal(snapshot().quota.buckets[0].window, '7d');
  assert.equal(snapshot().quota.updatedAt, 56789);
});

test('request explorer shows newest 150 while daily usage covers all of today and no other day', (t) => {
  const app = studioFixture(t);
  const midnight = new Date().setHours(0, 0, 0, 0);
  const now = Date.now();
  const today = Array.from({ length: 175 }, (_, i) =>
    request('req-' + i, midnight + Math.floor((now - midnight) * (i / 175)), {
      source: i % 2 ? 'cli' : 'app', costUsd: i % 3 ? null : (i % 2 ? 0.25 : 0),
      model: i % 7 ? 'claude-sonnet-4-6' : 'gemini-4-neon',
      ...(i === 174 ? { retries: 2, error: '429' } : {}),
    }),
  );
  app.db.upsertRequestEvents([request('old', midnight - 1), ...today, request('future', now + 86_400_000)]);
  const snap = app.buildSnapshot();
  assert.equal(snap.requests.length, 150);
  assert.equal(snap.requests[0].id, 'req-174');
  assert.equal(snap.requests.at(-1).id, 'req-25');
  assert.deepEqual(snap.requests[0].anomalies, ['429-retry']);
  const daily = telemetry.buildUsageSummary(today, { window: 'today', nowMs: now });
  for (const field of ['totalRequests', 'totalInputTokens', 'totalCacheReadTokens', 'totalOutputTokens', 'totalCostUsd']) {
    assert.equal(snap.todayUsage[field], daily[field], field);
  }
  assert.deepEqual(snap.todayUsage.byModel.map((m) => m.key), daily.byModel.map((m) => m.key));
  assert.ok(Math.abs(snap.todayUsage.byModel[0].costUsd - daily.byModel[0].costUsd) < 1e-8);
  assert.equal(snap.fxRates.CNY, protocol.CURRENCY_META.CNY.fallback);
  assert.equal(telemetry.buildUsageSummary(today, { currency: 'CNY' }).fxRate, snap.fxRates.CNY);
});

test('reload notifies Studio from SQLite without replaying stale commands, invalid edits fail atomically', async (t) => {
  const { SidecarSseHub } = await loadWorkspaceModule('daemon', 'sidecar-sse-hub');
  const app = studioFixture(t);
  let builds = 0;
  let stageRequests = 0;
  const hub = new SidecarSseHub(() => { builds++; return app.buildSnapshot(); });
  const stream = new EventEmitter();
  const frames = [];
  stream.writeHead = () => {};
  stream.write = (chunk) => frames.push(JSON.parse(chunk.slice(6)));
  stream.end = () => stream.emit('close');
  const ctx = {
    ...app,
    scheduleBroadcastDiff: () => hub.scheduleDiff(),
    broadcastStage: () => stageRequests++,
  };
  const post = (route, body) => http(ctx, 'POST', route, body);
  try {
    const cli = app.connect();
    await post('/api/settings/reload', {});
    assert.equal(builds, 0);
    const incoming = new EventEmitter();
    hub.attach(incoming, stream);
    incoming.emit('close');
    assert.equal(hub.size, 1, 'the completed GET leaves the SSE response open');
    assert.equal(frames[0].payload.scene, 'studio');
    cli.settings.applyScenePreset('stage');
    cli.settings.updateConfig({ sensory: { muted: true }, telemetry: { dailyGoalMinutes: 95 } });
    assert.equal((await post('/api/settings/reload', {})).status, 200);
    assert.equal((await post('/api/settings/reload', {})).status, 200);
    await delay(180);
    assert.equal(builds, 2, 'one initial snapshot, one coalesced refresh');
    assert.equal(stageRequests, 3);
    const update = frames[1];
    assert.equal(update.type, 'diff');
    assert.equal(update.payload.scene, 'stage');
    assert.equal(update.payload.muted, true);
    assert.equal(update.payload.chronometer.dailyGoalMinutes, 95);
    await assert.rejects(post('/api/settings', { muted: false, pianoMode: 'bogus' }), { name: 'ZodError' });
    await assert.rejects(post('/api/theme', { preset: 'bogus' }), { name: 'ZodError' });
    assert.equal(app.settings.getConfig().sensory.muted, true);
  } finally {
    hub.close();
  }
});

test('focus days include calendar gaps, respect day boundaries and start at zero', () => {
  const now = new Date(2026, 2, 10, 12);
  const today = localKey(now);
  const previous = new Date(now);
  previous.setDate(now.getDate() - 2);
  const clock = new telemetry.FocusChronometer();
  assert.equal(clock.getJournalStats(today, now).streakDays, 0);
  clock.recordHookActivity({ nowMs: +previous, toolExecuted: true });
  assert.equal(clock.getJournalStats(today, now).toolsExecuted, 0);
  clock.recordTypingBatch(2, 2, +now);
  assert.equal(clock.getJournalStats(today, now).streakDays, 1);
  const days = telemetry.buildFocusHeatmap([
    { dateKey: localKey(previous), turns: 2, activeSeconds: 60 },
    { dateKey: today, turns: 0, activeSeconds: 120 },
  ], now);
  assert.equal(days.length, 35);
  assert.equal(days.at(-3).date, localKey(previous));
  assert.equal(days.at(-2).level, 0);
  assert.equal(days.at(-1).date, today);
  assert.ok(days.at(-1).level > 0);
});

test('Studio edits only its own simple rules and preserves advanced bindings and disabled packs', async (t) => {
  const { saveStudioRules, listStudioRules } = await loadWorkspaceModule('daemon', 'rpc/rules-helper');
  const { packs, rulesEngine, buildSnapshot, settings, hookReceiver } = studioFixture(t);
  const external = {
    schemaVersion: 1, kind: 'rules', meta: { id: 'third-party', version: '1.0.0', name: 'External' },
    rules: [{ id: 'foreign', name: 'External', when: { event: 'Stop' }, then: [{ type: 'chime' }] }],
  };
  const existing = {
    ...external, meta: { ...external.meta, id: 'studio-rules', name: 'Studio Rules' },
    rules: [
      { id: 'advanced', name: 'Advanced', when: { event: '*' }, then: [{ type: 'pulse' }, { type: 'chime' }] },
      { id: 'notifier', name: 'Label', cooldownMs: 9900, when: { event: 'Stop' }, then: [{ type: 'notify', title: 'Finished', body: 'Done.' }] },
    ],
  };
  const externalFile = packs.savePack(external).manifestPath;
  const externalText = fs.readFileSync(externalFile, 'utf8');
  const old = packs.savePack(existing).pack;
  packs.togglePack('studio-rules', false);
  const views = listStudioRules(packs);
  assert.deepEqual(views, [{ id: 'notifier', event: 'Stop', action: 'notify', value: 'Done.', enabled: true }]);
  assert.deepEqual(buildSnapshot().rules, views);
  const scene = { id: 'focus', enabled: true, event: 'PostToolUse', matchTool: 'run_*|grep', action: 'scene', value: 'stage' };
  saveStudioRules(packs, rulesEngine, [{ ...views[0], enabled: false }, scene]);
  assert.deepEqual(rulesEngine.getPacks().map((p) => p.meta.id), ['third-party']);
  const saved = packs.getPack('rules', 'studio-rules').pack;
  assert.equal(saved.rules.length, 3);
  assert.deepEqual(saved.rules.find((r) => r.id === 'advanced'), old.rules[0]);
  assert.deepEqual(saved.rules.find((r) => r.id === 'notifier'), { ...old.rules[1], enabled: false });
  assert.equal(fs.readFileSync(externalFile, 'utf8'), externalText);
  assert.throws(() => saveStudioRules(packs, rulesEngine, undefined));
  assert.throws(() => saveStudioRules(packs, rulesEngine, [{ ...scene, action: 'log' }]));
  assert.throws(() => saveStudioRules(packs, rulesEngine, [{ ...scene, value: 'bad-scene' }]));
  assert.deepEqual(packs.getPack('rules', 'studio-rules').pack, saved);
  packs.togglePack('studio-rules', true);
  rulesEngine.setPacks(packs.getValidPacks('rules'));
  const hook = { v: 2, tsMs: Date.now(), hookEventName: 'PostToolUse', conversationId: 'scene-test' };
  hookReceiver.ingestObject({ ...hook, toolName: 'read_file' });
  assert.equal(settings.getConfig().scene, 'studio');
  hookReceiver.ingestObject({ ...hook, toolName: 'RUN_command' });
  assert.equal(settings.getConfig().scene, 'stage');
});

test('the sidecar and CLI share focus history without overwriting each other or re-reading all requests', (t) => {
  const { connect } = fixture(t);
  const app = connect();
  const cli = connect();
  const a = new telemetry.FocusChronometer({ db: app.db });
  const b = new telemetry.FocusChronometer({ db: cli.db });
  const now = +new Date(2026, 5, 18, 13);
  const date = localKey(new Date(now));
  const first = request('first', now - 90000);
  const second = request('second', now);
  cli.db.upsertRequestEvents([first, second, request('skewed-clock', Date.now() + 86_400_000)]);
  assert.equal(b.seedFromDatabase(), 2);
  assert.equal(a.getJournalStats(date).turnsCompleted, 2);
  a.recordTypingBatch(150, 170, now + 1000);
  b.recordHookActivity({ nowMs: now + 2000, toolExecuted: true });
  const daily = cli.db.getFocusDaily(date);
  assert.equal(daily.keystrokes, 150);
  assert.equal(daily.turns, 2);
  assert.equal(a.seedFromDatabase(), 0);
  const fresh = request('third', now + 3000);
  assert.equal(a.seedFromRequestEvents([fresh, fresh]), 1);
  assert.equal(b.getJournalStats(date).turnsCompleted, 3);
  const memory = new telemetry.FocusChronometer();
  assert.equal(memory.seedFromRequestEvents([first, second]), 2);
  assert.equal(memory.seedFromRequestEvents([first, second]), 0);
  const burst = Array.from({ length: 4001 }, (_, i) => request('burst-' + i, now + i));
  assert.equal(memory.seedFromRequestEvents(burst), burst.length);
  assert.equal(memory.seedFromRequestEvents(burst), 0);
});

test('native Studio restores actual built-in CSS and both transports clear a deleted selection', async (t) => {
  const { RpcRegistry } = await loadWorkspaceModule('host-bridge');
  const { registerThemeSensoryPacksRpcs } = await loadWorkspaceModule('daemon', 'rpc/theme-sensory-packs-rpc');
  const ctx = { ...studioFixture(t), scheduleBroadcastDiff() {}, broadcastStage() {} };
  const registry = new RpcRegistry();
  registerThemeSensoryPacksRpcs(registry, { ...ctx, onStateChanged() {}, onBroadcastStage() {} });
  const call = (method, params) => registry.dispatch('theme.' + method, params, { targetId: 'test', origin: 'test' });
  const original = (await call('listCustomCss', { id: 'mist' })).data;
  assert.equal(original.builtin, true);
  assert.ok(original.css.length > 100);
  const css = 'body { color: red; }';
  assert.equal((await call('saveCustomCss', { id: 'mist', css })).ok, true);
  assert.equal((await http(ctx, 'GET', '/api/theme/css')).data.css.trim(), css);
  const restored = await call('saveCustomCss', { id: 'mist', css: '', reset: true });
  assert.equal(restored.data.css.trim(), original.css.trim());
  assert.equal((await http(ctx, 'GET', '/api/theme/css')).data.css, restored.data.css);
  assert.equal((await call('deleteCustomCss', { id: 'mist' })).ok, false);
  const id = 'user-custom';
  await http(ctx, 'POST', '/api/theme/css', { themeId: id, css });
  assert.equal((await call('listCustomCss', { id })).data.builtin, false);
  assert.equal((await call('saveCustomCss', { id, css: '', reset: true })).ok, false);
  assert.equal((await call('listCustomCss', { id })).data.css.trim(), css);
  assert.equal(ctx.buildSnapshot().theme.customCssTheme, id);
  ctx.settings.updateConfig({ theme: { params: { customCssThemeId: id } } });
  assert.equal((await call('deleteCustomCss', { id })).ok, true);
  assert.equal(ctx.buildSnapshot().theme.customCssTheme, 'default');
  assert.equal((await call('saveCustomCss', { id, css })).ok, true);
  assert.equal((await http(ctx, 'DELETE', '/api/theme/css?id=' + id)).status, 200);
  assert.equal(ctx.buildSnapshot().theme.customCssTheme, 'default');
  assert.equal(ctx.buildSnapshot().theme.applyToHost, false);

  const { collectStageSyncPayload } = await loadWorkspaceModule('daemon', 'sidecar-lifecycle');
  const stage = () => collectStageSyncPayload({
    ...ctx, aggregator: { toConversationMetricsList: () => [] }, getWorkspaceRoots: () => [],
    focusChronometer: new telemetry.FocusChronometer({ db: ctx.db }), quotaService: { getLatest: () => null },
    audioBridge: { isScreenMirrored: () => false },
  });
  await call('saveCustomCss', { id: 'default', css });
  assert.equal((await stage()).customCss, '');
  ctx.settings.updateConfig({ theme: { applyToHost: true } });
  assert.equal((await stage()).customCss.trim(), css);
  ctx.settings.updateConfig({ theme: { customCssThemeId: null } });
  assert.equal((await stage()).customCss, '');
});

test('quota refresh ignores expired windows and other accounts and recovers from a synchronous failure', async (t) => {
  const { db } = studioFixture(t);
  const sample = (reset_time) => JSON.stringify({ command: { data: { groups: [
    { name: 'Gemini', buckets: [{ id: '5h', remaining_fraction: 0.3, reset_time }] },
  ] } } });
  let attempts = 0;
  const service = new telemetry.OfficialQuotaService({ db, binaryPath: 'stub', runner: () => {
    if (++attempts === 1) throw new Error('not available');
    return sample(attempts === 2 ? new Date(0).toISOString() : undefined);
  } });
  assert.equal(await service.refreshIfNeeded({ force: true }), null);
  assert.equal(await service.refreshIfNeeded({ force: true }), null);
  assert.equal(new telemetry.OfficialQuotaService({ db }).getLatest(), null);
  assert.equal((await service.refreshIfNeeded({ force: true })).primary5h.remainingFraction, 0.3);
  assert.equal(new telemetry.OfficialQuotaService({ db, accountEmail: 'other' }).getLatest(), null);
  assert.equal(new telemetry.OfficialQuotaService({ db }).getLatest().primary5h.remainingFraction, 0.3);
});

test('MCP recap defaults to local today and honors a requested multi-day interval', async (t) => {
  const { buildMcpFocusRecapResult } = await loadWorkspaceModule('daemon', 'mcp-focus-recap');
  const { db, settings, packs } = studioFixture(t);
  const midnight = new Date().setHours(0, 0, 0, 0);
  db.upsertRequestEvents([request('yesterday', midnight - 1), request('today', midnight)]);
  const recap = (days) => buildMcpFocusRecapResult({ args: { days }, db, cfg: settings.getConfig(), packs }).structuredContent;
  assert.equal(recap().days, 1);
  assert.equal(recap().totalRequests, 1);
  assert.equal(recap().totalTokens, 60);
  assert.equal(recap(2).totalRequests, 2);
});

test('anomaly tags stay on the same request in newest-first display order, including ties', () => {
  const requests = [
    request('1', 10, { responseModel: 'a', inputTokens: 2000, cacheReadTokens: 8000 }),
    request('2', 10, { responseModel: 'b', inputTokens: 10000, cacheReadTokens: 0 }),
  ];
  const forward = telemetry.classifyRequestAnomalies(requests);
  assert.deepEqual(forward.get('2'), ['cache_drop', 'model_switch']);
  assert.deepEqual(telemetry.classifyRequestAnomalies(requests.reverse()), forward);
});

test('an open sidecar picks up sessions that the CLI indexed first without reparsing the source', (t) => {
  const { connect, env, paths } = fixture(t);
  const app = connect();
  const cli = connect();
  const index = new telemetry.TelemetryAggregator({ db: app.db, env, includeCli: false, includeAcp: false });
  const conversationId = 'session-shared';
  const dbPath = path.join(paths.appDataDir, 'conversations', conversationId + '.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sourceKey = telemetry.canonicalPathIdentity(paths.appDataDir).canonPath + '::' + conversationId;
  for (const title of ['First scan', 'CLI refreshed']) {
    fs.writeFileSync(dbPath, title);
    const stamp = telemetry.fileStamp(dbPath) + '|';
    const summary = { conversationId, source: 'app', title, context: {}, dbPath };
    cli.db.setScanWatermark({ sourceKey, stamp, lastScannedAtMs: Date.now(), extra: { summary } });
    const scan = index.scanIncremental();
    assert.equal(scan.databasesReparsed, 0);
    assert.equal(scan.summariesChanged, true);
    assert.equal(index.scanIncremental().summariesChanged, false);
    assert.equal(index.listConversations()[0]?.title, title);
  }
});

test('a late spool event cannot reopen a stopped session and the orb follows the active session', (t) => {
  const { hookReceiver, buildSnapshot } = studioFixture(t);
  const now = Date.now();
  const send = (conversationId, hookEventName, delta, data = {}) =>
    hookReceiver.ingestObject({ v: 2, conversationId, hookEventName, tsMs: now + delta, ...data });
  send('old', 'PreInvocation', -305000);
  send('running', 'PreInvocation', -30, { source: 'cli' });
  send('done', 'Stop', -10);
  send('done', 'PreToolUse', -20);
  send('error', 'Stop', -5, { terminationReason: 'ERROR' });
  const snap = buildSnapshot();
  const byId = new Map(snap.sessions.map((s) => [s.conversationId, s]));
  assert.equal(byId.get('done').orbState, 'idle');
  assert.equal(byId.get('error').orbState, 'idle');
  assert.equal(byId.get('old').orbState, 'idle');
  assert.equal(byId.get('running').orbState, 'solving');
  assert.equal(byId.get('running').contextKnown, false);
  assert.equal(snap.activeOrbState, 'solving');
  send('running', 'Stop', -4, { fullyIdle: false });
  assert.equal(buildSnapshot().activeOrbState, 'waiting');
  send('running', 'Stop', -3, { continuationActive: true });
  assert.equal(buildSnapshot().activeOrbState, 'working');
  send('running', 'Stop', -2, { fullyIdle: true });
  assert.equal(buildSnapshot().activeOrbState, 'idle');
});

test('privacy settings withdraw activity and prevent new hook persistence without deleting history', (t) => {
  const { db, settings, hookReceiver, buildSnapshot } = studioFixture(t);
  const now = Date.now();
  db.upsertRequestEvents([request('app', now), request('cli', now, { source: 'cli' }), request('t3', now, { source: 't3' })]);
  const event = { v: 2, conversationId: 'private', hookEventName: 'PreInvocation', tsMs: now };
  hookReceiver.ingestObject(event);
  settings.updateConfig({ telemetry: { includeCli: false, includeAcp: false } });
  assert.deepEqual(buildSnapshot().requests.map((r) => r.id), ['app']);
  assert.equal(buildSnapshot().todayUsage.totalRequests, 1);
  settings.updateConfig({ telemetry: { enabled: false } });
  hookReceiver.ingestObject({ ...event, conversationId: 'private-new' });
  assert.equal(db.listHookEvents(5).length, 1);
  for (const method of ['queryRequestEvents', 'queryUsageGroups', 'listFocusDaily']) {
    db[method] = () => assert.fail('unexpected ' + method);
  }
  const snap = buildSnapshot();
  assert.equal(snap.telemetryEnabled, false);
  assert.equal(snap.focusEnabled, false);
  assert.deepEqual(snap.sessions, []);
  assert.deepEqual(snap.requests, []);
  assert.deepEqual(snap.heatmap, []);
  assert.equal(snap.todayUsage.totalRequests, 0);
  assert.equal(snap.quota.planKind, 'unknown');
});

test('session links and unpriced requests distinguish a genuine zero from missing pricing', (t) => {
  const { db, buildSnapshot } = studioFixture(t);
  const now = Date.now();
  const model = 'unpriced-model-xyz';
  db.upsertRequestEvents([
    request('missing', now, { conversationId: 'alpha', model }),
    request('free', now, { conversationId: 'beta', model, costUsd: 0 }),
    request('paid', now, { conversationId: 'beta', model, costUsd: 0.2 }),
  ]);
  const snap = buildSnapshot();
  assert.equal(snap.todayUsage.unpricedRequests, 1);
  assert.equal(snap.todayUsage.totalCostUsd, 0.2);
  assert.equal(snap.requests.find((r) => r.id === 'missing').costKnown, false);
  assert.equal(snap.requests.find((r) => r.id === 'free').costKnown, true);
  assert.equal(snap.requests.find((r) => r.id === 'paid').conversationId, 'beta');
  assert.equal(db.countRequestEvents({ conversationId: 'beta' }), 2);
  assert.equal(db.queryRequestEvents({ conversationId: 'beta', limit: 1, offset: 1 })[0].id, 'paid');
});

test('SSE maintains separate baselines for late clients, clears old data and coalesces idle ticks', async (t) => {
  const { SidecarSseHub } = await loadWorkspaceModule('daemon', 'sidecar-sse-hub');
  const snapshot = { sessions: [], requests: [], health: { uptimeSec: 0, cdpConnected: true } };
  const hub = new SidecarSseHub(() => snapshot);
  t.after(() => hub.close());
  const connect = () => {
    const frames = [];
    const stream = new EventEmitter();
    stream.writeHead = () => {};
    stream.write = (chunk) => frames.push(JSON.parse(chunk.slice(6)));
    stream.end = () => stream.emit('close');
    hub.attach(new EventEmitter(), stream);
    return frames;
  };
  const first = connect();
  snapshot.sessions.push({ conversationId: 'active' });
  const second = connect();
  hub.broadcastDiff(snapshot);
  hub.broadcastDiff(snapshot);
  assert.equal(first.length, 2);
  assert.deepEqual(first.at(-1).payload, { sessions: snapshot.sessions });
  assert.equal(second.length, 1);
  snapshot.sessions.length = 0;
  hub.broadcastDiff(snapshot);
  snapshot.health.uptimeSec = 15;
  hub.broadcastDiff(snapshot);
  assert.deepEqual(first.at(-1).payload, { sessions: [] });
  assert.deepEqual(second.at(-1).payload, { sessions: [] });
  snapshot.health.cdpConnected = false;
  hub.broadcastDiff(snapshot);
  assert.deepEqual(first.at(-1).payload, { health: snapshot.health });
  snapshot.health.uptimeSec = 75;
  hub.broadcastDiff(snapshot);
  assert.equal(second.at(-1).payload.health.uptimeSec, 75);
});

test('focus off keeps usage visible without reading a journal or sending a recap', async (t) => {
  const { buildMcpFocusRecapResult } = await loadWorkspaceModule('daemon', 'mcp-focus-recap');
  const { registerTelemetrySettingsGitRuntimeRpcs } = await loadWorkspaceModule('daemon', 'rpc/telemetry-settings-rpc');
  const app = studioFixture(t);
  app.db.upsertRequestEvents([request('visible', Date.now())]);
  app.settings.updateConfig({ telemetry: { focusChronometer: false, trackSafetyLogs: false } });
  for (const method of ['listFocusDaily', 'getFocusDaily']) app.db[method] = () => assert.fail('unexpected ' + method);
  const snap = app.buildSnapshot();
  assert.equal(snap.telemetryEnabled, true);
  assert.equal(snap.focusEnabled, false);
  assert.equal(snap.chronometer.todayMinutes, 0);
  assert.deepEqual(snap.heatmap, []);
  assert.equal(snap.todayUsage.totalRequests, 1);
  const recap = buildMcpFocusRecapResult({ ...app, args: {}, cfg: app.settings.getConfig() });
  assert.equal(recap.structuredContent.focusEnabled, false);
  assert.equal(recap.structuredContent.focusMinutes, undefined);
  const methods = {};
  const registry = { register: (key, { handler }) => { methods[key] = handler; } };
  const { registerThemeSensoryPacksRpcs } = await loadWorkspaceModule('daemon', 'rpc/theme-sensory-packs-rpc');
  registerThemeSensoryPacksRpcs(registry, app);
  await methods['stage.emit']({ event: 'typing', payload: { keystrokes: 42 } }, {});
  registerTelemetrySettingsGitRuntimeRpcs(registry, {
    ...app, aggregator: { toConversationMetricsList: () => [], isSubagent: () => false }, quotaService: { getLatest: () => null },
  });
  const rpc = await methods['telemetry.getSnapshot']({});
  assert.equal(rpc.focus.activeMinutes, 0);
  assert.deepEqual(rpc.heatmap, []);
  assert.equal(rpc.usage.totalRequests, 1);
  app.settings.updateConfig({ telemetry: { enabled: false } });
  const hidden = await methods['telemetry.getSnapshot']({});
  assert.equal(hidden.usage.totalRequests, 0);
  assert.deepEqual(await methods['telemetry.getRequests']({ limit: 1, offset: 0 }), { items: [], total: 0 });
});

test('focus seeding and both shared-folder exports respect disabled sources and telemetry', async (t) => {
  const { registerAccountsProxySyncRpcs } = await loadWorkspaceModule('daemon', 'rpc/accounts-proxy-sync-rpc');
  const app = studioFixture(t);
  const cfg = app.settings.updateConfig({
    telemetry: { includeCli: false, includeAcp: false },
    sync: { usageSyncTarget: app.paths.oasisHome },
  });
  const now = Date.now();
  app.db.upsertRequestEvents(['app', 'cli', 'acp', 't3', 'orca'].map((source) => request(source, now, { source })));
  const focus = new telemetry.FocusChronometer({ db: app.db });
  assert.equal(focus.seedFromDatabase(cfg.telemetry), 1);
  const exports = [];
  const methods = {};
  const remoteSync = {
    ensureDeviceIdentity: () => ({}),
    exportUsageToSharedFolder({ records }) {
      exports.push(records.map((r) => r.id));
      return { exportedCount: records.length };
    },
  };
  registerAccountsProxySyncRpcs({ register: (key, { handler }) => { methods[key] = handler; } }, { ...app, power: { remoteSync } });
  assert.equal((await methods['sync.run']({ target: 'usage' })).ok, true);
  assert.equal(methods['sync.usageExport']({}).ok, true);
  app.settings.updateConfig({ telemetry: { enabled: false } });
  assert.equal((await methods['sync.run']({ target: 'usage' })).ok, false);
  assert.equal(methods['sync.usageExport']({}).ok, false);
  assert.deepEqual(exports, [['app'], ['app']]);
});

test('local calendar ranges do not count midnight twice, including reversed dates and DST', (t) => {
  const { db } = studioFixture(t);
  const midnight = +new Date(2026, 2, 9);
  db.upsertRequestEvents([request('prior', midnight - 1), request('next', midnight)]);
  const { start, end } = telemetry.dateRange('yesterday', midnight);
  assert.equal(start, +new Date(2026, 2, 8));
  assert.equal(end, midnight - 1);
  assert.deepEqual(db.queryRequestEvents({ startMs: start, endMs: end }).map((r) => r.id), ['prior']);
  const dates = { start: '2026-03-08', end: '2026-03-07' };
  assert.deepEqual(telemetry.dateRange('custom', midnight, dates), { start: +new Date(2026, 2, 7), end });
  assert.deepEqual(telemetry.dateRange('custom', midnight, { start: dates.end, end: dates.start }), { start: +new Date(2026, 2, 7), end });
});

test('normalized model keys match between recent requests and daily model groups', (t) => {
  const { db, buildSnapshot } = studioFixture(t);
  const now = Date.now();
  db.upsertRequestEvents(['High', 'Low'].map((level) =>
    request(level, now, { model: 'Gemini Neon (' + level + ')', costUsd: 0.25 })));
  const snap = buildSnapshot();
  assert.equal(snap.todayUsage.byModel.length, 1);
  assert.equal(snap.todayUsage.byModel[0].key, 'gemini-neon');
  assert.deepEqual(snap.requests.map((r) => r.modelId), ['gemini-neon', 'gemini-neon']);
  assert.match(snap.requests[0].model, /^Gemini Neon \(/);
});

test('unpriced requests survive RPC serialization, shared folder round trips and the MCP recap', async (t) => {
  const { registerAccountsProxySyncRpcs } = await loadWorkspaceModule('daemon', 'rpc/accounts-proxy-sync-rpc');
  const { registerTelemetrySettingsGitRuntimeRpcs } = await loadWorkspaceModule('daemon', 'rpc/telemetry-settings-rpc');
  const { buildMcpFocusRecapResult } = await loadWorkspaceModule('daemon', 'mcp-focus-recap');
  const sync = await loadWorkspaceModule('power-services', 'remote-sync/usage-sync');
  const app = studioFixture(t);
  const syncDir = path.join(app.paths.oasisHome, 'records');
  const cfg = app.settings.updateConfig({ sync: { usageSyncTarget: syncDir } });
  const now = Date.now();
  app.db.upsertRequestEvents([request('unknown', now, { model: 'custom-unknown' }),
    request('free', now, { model: 'custom-unknown', costUsd: 0 })]);
  const methods = {};
  const registry = { register: (key, { handler }) => { methods[key] = handler; } };
  const remoteSync = { ...sync, ensureDeviceIdentity: () => ({ deviceId: 'test-device', deviceName: 'Test' }) };
  registerAccountsProxySyncRpcs(registry, { ...app, power: { remoteSync } });
  registerTelemetrySettingsGitRuntimeRpcs(registry, app);
  const check = (rows) => {
    assert.equal(rows.find((r) => r.id === 'free').costKnown, true);
    assert.equal(rows.find((r) => r.id === 'unknown').costKnown, false);
  };
  const rpc = await methods['telemetry.getRequests']({ limit: 10, offset: 0 });
  check(rpc.items.map((row) => protocol.TurnRecordSchema.parse(row)));
  assert.ok(methods['sync.usageExport']({}).ok);
  check(sync.importUsageFromSharedFolder({ syncDir }).records);
  const recap = buildMcpFocusRecapResult({ ...app, cfg, args: {} }).structuredContent;
  assert.equal(recap.unpricedRequests, 1);
  assert.match(recap.markdown, /1 unpriced/);
});

test('session summaries distinguish unknown cost, partial totals and explicit zero pricing', async (t) => {
  const { paths } = fixture(t);
  const { buildConversationSummary, summaryToConversationMetrics } = await loadWorkspaceModule('telemetry', 'aggregator-helpers');
  const { buildStudioSessions } = await loadWorkspaceModule('daemon', 'snapshot-sessions');
  const ts = Date.now();
  const row = (events) => {
    const summary = buildConversationSummary({
      cid: 'test', source: 'app', sourceLabel: 'App', dataDir: paths.appDataDir, dbPath: '', mtimeMs: ts,
      decoded: { generations: [], checkpointSteps: [] }, events,
    });
    const metrics = protocol.ConversationMetricsSchema.parse(summaryToConversationMetrics(summary));
    return buildStudioSessions({ paths, liveSessions: [], metricsList: [metrics], allWorkers: [] }).sessions[0];
  };
  const unknown = request('n/a', ts, { model: 'custom-unknown', costUsd: null });
  const free = request('free', ts, { model: 'custom-unknown', costUsd: 0 });
  assert.equal(row([unknown]).costStatus, 'unknown');
  assert.equal(row([free]).costStatus, 'known');
  const mixed = row([unknown, free, request('paid', ts, { costUsd: 0.21 })]);
  assert.equal(mixed.costStatus, 'partial');
  assert.equal(mixed.costUsd, 0.21);
});

test('a backfill and independently enabled sources enter shared focus once, even after the overlap window', (t) => {
  const { connect } = fixture(t);
  const app = connect(), cli = connect();
  const one = new telemetry.FocusChronometer({ db: app.db });
  const two = new telemetry.FocusChronometer({ db: cli.db });
  const noon = +new Date(2026, 2, 4, 12);
  const date = localKey(new Date(noon));
  const backup = request('late', noon - 3_600_000);
  app.db.upsertRequestEvents([request('new', noon), request('cli', noon - 1_800_000, { source: 'cli' }),
    request('acp', noon - 900_000, { source: 'orca' })]);
  assert.equal(one.seedFromDatabase({ includeCli: false, includeAcp: false }), 1);
  cli.db.upsertRequestEvents([backup]);
  assert.equal(two.seedFromDatabase({ includeCli: false, includeAcp: false }), 1);
  assert.equal(one.seedFromDatabase({ includeCli: true, includeAcp: false }), 1);
  cli.db.upsertRequestEvents([backup]);
  assert.equal(two.seedFromDatabase(), 1);
  assert.equal(one.seedFromDatabase(), 0);
  assert.equal(app.db.getFocusDaily(date).turns, 4);
  assert.equal(app.db.getFocusDaily(date).inputTokens, 120);
});

test('focus counts overlapping typing, hook and request time once across midnight and instances', (t) => {
  const { connect } = fixture(t);
  const app = connect(), cli = connect();
  const a = new telemetry.FocusChronometer({ db: app.db });
  const b = new telemetry.FocusChronometer({ db: cli.db });
  const start = +new Date(2026, 2, 8, 23, 59, 30);
  const end = start + 90_000;
  const first = localKey(new Date(start)), last = localKey(new Date(end));
  a.recordTypingBatch(4, 7, start);
  a.recordHookActivity({ nowMs: end });
  cli.db.upsertRequestEvents([request('a', start), request('b', end)]);
  assert.equal(b.seedFromDatabase(), 2);
  const yesterday = app.db.getFocusDaily(first), today = app.db.getFocusDaily(last);
  assert.equal(yesterday.activeSeconds, 55);
  assert.equal(today.activeSeconds, 60);
  assert.equal(yesterday.hourly[first + '-23'].activeSeconds, 55);
  assert.equal(today.hourly[last + '-00'].activeSeconds, 60);
  assert.equal(yesterday.keystrokes, 4);
  assert.equal(today.turns, 1);
  assert.equal(a.getJournalStats(last).activeMinutes, 1);
});

test('focus migration keeps prior totals and still accepts unseen IDs in the legacy overlap', (t) => {
  const { paths, connect } = fixture(t);
  const ts = +new Date(2026, 2, 4, 12);
  const date = localKey(new Date(ts));
  fs.mkdirSync(path.dirname(paths.dbPath), { recursive: true });
  const legacy = store.openSqliteDatabase(paths.dbPath);
  try {
    legacy.exec('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at_ms INTEGER)');
    for (const migration of store.OASIS_DB_MIGRATIONS.filter((m) => m.version <= 2)) {
      legacy.exec(migration.sql);
      legacy.prepare('INSERT INTO schema_migrations VALUES (?,?,?)').run(migration.version, migration.name, ts);
    }
    legacy.prepare('INSERT INTO settings VALUES (?,?,?)').run('focus_seed_cursor_v1',
      JSON.stringify({ lastTsMs: ts, ids: ['b'], times: [ts] }), ts);
    legacy.prepare('INSERT INTO focus_daily (date_key, turns, active_seconds, updated_at_ms) VALUES (?,?,?,?)')
      .run(date, 2, 145, ts);
    for (const [id, time] of [['a', ts - 120000], ['b', ts], ['c', ts - 500]]) {
      legacy.prepare('INSERT INTO request_events (id,conversation_id,timestamp_ms) VALUES (?,?,?)').run(id, 'test', time);
    }
  } finally { legacy.close(); }
  const { db } = connect();
  const clock = new telemetry.FocusChronometer({ db });
  assert.equal(clock.seedFromDatabase(), 1);
  assert.equal(clock.seedFromDatabase(), 0);
  assert.equal(db.getFocusDaily(date).turns, 3);
  assert.equal(db.getFocusDaily(date).activeSeconds, 145);
});

test('focus progress and time roll back together, and a burst drains once without publishing activity intervals', (t) => {
  const { connect } = fixture(t);
  const { db } = connect();
  const ts = +new Date(2026, 2, 4, 12);
  const clock = new telemetry.FocusChronometer({ db });
  db.upsertRequestEvents(Array.from({ length: 2250 }, (_, i) => request('burst-' + i, ts + 10 * i)));
  const persist = db.upsertFocusDaily.bind(db);
  db.upsertFocusDaily = () => { throw new Error('interrupted update'); };
  assert.throws(() => clock.seedFromDatabase(), /interrupted update/);
  db.upsertFocusDaily = persist;
  assert.equal(db.listFocusDaily().length, 0);
  assert.equal(clock.getJournalStats(localKey(new Date(ts))).sessionsCount, 0);
  assert.equal(clock.seedFromDatabase(), 2250);
  assert.equal(clock.seedFromDatabase(), 0);
  const [day] = db.listFocusDaily();
  assert.equal(day.turns, 2250);
  assert.equal(day.activeSeconds, 47);
  assert.doesNotMatch(JSON.stringify(day), /activeSpans/);
});

test('a failed directory watcher keeps one spool poller alive and cannot close a replacement', (t) => {
  const dir = makeTempDir('oasis-tailer-');
  const file = path.join(dir, 'events.jsonl');
  const watchers = [], received = [];
  t.mock.timers.enable({ apis: ['setInterval'] });
  const watch = t.mock.method(fs, 'watch', () => {
    const watcher = Object.assign(new EventEmitter(), { close: t.mock.fn() });
    watchers.push(watcher);
    return watcher;
  });
  const tailer = new daemon.SpoolTailer(file, (lines) => received.push(...lines));
  t.after(() => {
    tailer.close();
    watch.mock.restore();
    syncBuiltinESMExports();
    rmTempDir(dir);
  });
  syncBuiltinESMExports();
  tailer.start();
  tailer.start();
  assert.equal(watchers.length, 1);
  watchers[0].emit('error', Object.assign(new Error('watch limit'), { code: 'EMFILE' }));
  assert.equal(watchers[0].close.mock.callCount(), 1);
  fs.writeFileSync(file, 'once\n');
  t.mock.timers.tick(1500);
  assert.deepEqual(received, ['once']);
  tailer.close();
  tailer.start();
  watchers[0].emit('error', new Error('late error'));
  assert.equal(watchers[1].close.mock.callCount(), 0);
  tailer.close();
  fs.writeFileSync(file, 'pending\n');
  t.mock.timers.tick(3000);
  assert.deepEqual(received, ['once']);
});

test('large daily cache totals retain their value across SQLite batches', (t) => {
  const { connect } = fixture(t);
  const { db } = connect();
  const now = new Date(2026, 3, 1, 12);
  const clock = new telemetry.FocusChronometer({ db });
  for (let batch = 0; batch < 3; batch++) {
    db.upsertRequestEvents(Array.from({ length: 750 }, (_, i) =>
      request('large-' + batch + '-' + i, +now + 1000 * (batch * 750 + i), { cacheReadTokens: 1_000_000 })));
    assert.equal(clock.seedFromDatabase(), 750);
  }
  assert.equal(db.getFocusDaily(localKey(now)).cacheTokens, 2_250_000_000);
});
