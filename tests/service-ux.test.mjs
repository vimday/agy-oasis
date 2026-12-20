import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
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
  assert.equal(app.settings.getConfig().scene, 'zen');
  assert.equal(cli.settings.getConfig().scene, 'zen');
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
    assert.equal(frames[0].payload.scene, 'zen');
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
  assert.equal(settings.getConfig().scene, 'zen');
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
    assert.equal(index.scanIncremental().databasesReparsed, 0);
    assert.equal(index.listConversations()[0]?.title, title);
  }
});
