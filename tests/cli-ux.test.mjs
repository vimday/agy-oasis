import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { setImmediate as nextTick } from 'node:timers/promises';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [cli, store, daemon, protocol] = await Promise.all(
  ['cli', 'store', 'daemon', 'protocol'].map((name) => loadWorkspaceModule(name)),
);

function fixture(t) {
  const root = makeTempDir('oasis-cli-ux-');
  t.after(() => rmTempDir(root));
  const env = {
    HOME: root, USERPROFILE: root,
    AGY_APP_HOME: path.join(root, 'app'), AGY_CLI_HOME: path.join(root, 'cli'),
    AGY_OASIS_HOME: path.join(root, 'oasis'), PLUGIN_DATA: path.join(root, 'plugin'),
    AGY_OASIS_SKIP_QUOTA_EXEC: '1',
  };
  const paths = protocol.getOasisPaths(env, 'cli');
  const run = async (...args) => {
    let out = '';
    let err = '';
    const code = await cli.runCli(args, { env, stdout: (s) => { out += s; }, stderr: (s) => { err += s; } });
    return { code, out, err };
  };
  const json = async (...args) => {
    const { code, out, err } = await run(...args, '--json');
    assert.equal(code, 0, err);
    return JSON.parse(out);
  };
  return { env, paths, run, json };
}

test('help is scoped to the command and invalid invocations leave the store untouched', async (t) => {
  const { paths, run } = fixture(t);
  const overview = (await run('--help')).out;
  assert.deepEqual([...overview.matchAll(/^  (\w+)/gm)].map((m) => m[1]), [
    'status', 'tui', 'usage', 'journal', 'recap', 'search', 'scene', 'piano', 'pet',
    'theme', 'locale', 'packs', 'doctor', 'relaunch', 'update', 'validate', 'install', 'uninstall', 'version', 'completion',
  ]);
  assert.ok(overview.split('\n').every((line) => line.length <= 80));
  const help = (await run('piano', '--help')).out;
  assert.equal(help, (await run('help', 'piano')).out);
  assert.match(help, /clair-de-lune/);
  assert.doesNotMatch(help, /uninstall/);
  for (const args of [
    ['usage', '--days'], ['usage', '--days=0'], ['journal', '--days', '2.5'],
    ['usage', '--days', '-2'], ['usage', '--days=7', '--days=1'],
    ['unknown'], ['--bogus'], ['theme', 'junk'], ['piano', 'canon', 'mute'],
    ['scene', 'studio', '--dry-run'], ['status', '--once'], ['packs', 'nonsense'],
  ]) {
    const result = await run(...args);
    assert.equal(result.code, 1, args.join(' '));
    assert.equal(result.out, '');
    assert.match(result.err, /--help/);
  }
  assert.equal(fs.existsSync(paths.oasisHome), false);
});

test('scene and piano commands preserve pending events, honor silence and restore an audible voice', async (t) => {
  const { paths, run, json } = fixture(t);
  fs.mkdirSync(paths.oasisHome, { recursive: true });
  const event = JSON.stringify({ v: 2, hookEventName: 'SessionStart', tsMs: Date.now(), conversationId: 'c1' }) + '\n';
  fs.writeFileSync(paths.spoolPath, event);
  const initial = await json('piano');
  assert.equal(initial.soundEnabled, false);
  assert.equal(initial.pianoMode, 'band');
  assert.equal(initial.pianoMelodyTrack, 'clair-de-lune');
  await json('piano', 'mute');
  assert.match((await run('piano', 'canon')).out, /piano unmute/);
  assert.equal((await json('piano')).muted, true);
  assert.equal((await json('piano', 'unmute')).acousticEngine, 'felt');
  await json('scene', 'zen');
  assert.equal((await json('piano')).soundEnabled, false);
  assert.equal((await json('piano', 'unmute')).acousticEngine, 'felt');
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    new store.SettingsStore({ db, configPath: paths.configPath }).updateConfig({ sensory: { acousticEngine: 'rain' } });
  } finally {
    db.close();
  }
  await json('piano', 'mute');
  assert.equal((await json('piano', 'unmute')).acousticEngine, 'rain');
  assert.equal(fs.readFileSync(paths.spoolPath, 'utf8'), event);
  assert.equal((await json('status')).state, 'SessionStart');
  assert.equal(fs.existsSync(paths.spoolPath), false);
});

test('CLI reports silent playback at zero volume without changing the mute switch', async (t) => {
  const { paths, run, json } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    new store.SettingsStore({ db, configPath: paths.configPath }).updateConfig({ sensory: { volume: 0 } });
  } finally { db.close(); }
  for (const result of [await json('scene', 'stage'), await json('piano'), await json('status')]) {
    assert.equal(result.muted, false);
    assert.equal(result.soundEnabled, false);
  }
  assert.match((await run('piano', 'canon')).out, /volume is 0%/);
});

test('a connected sidecar reloads the committed setting once, without replaying the scene patch', async (t) => {
  const { paths, json } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  const settings = new store.SettingsStore({ db, configPath: paths.configPath });
  const sidecar = daemon.writeServerInfo(paths, {
    host: '127.0.0.1', port: 32345, token: 'fixture-sidecar-token', pid: process.pid,
    startedAt: new Date().toISOString(), owner: 'sidecar', version: protocol.OASIS_PROTOCOL_VERSION,
  });
  const requests = [];
  const notifications = [];
  settings.onChange((cfg) => notifications.push(cfg.scene));
  t.mock.method(globalThis, 'fetch', async (target, options) => {
    const url = new URL(target);
    const method = options.method ?? 'GET';
    requests.push([method, url.pathname]);
    if (options.headers['X-Sidecar-Token'] !== sidecar.token) return new Response('', { status: 401 });
    const response = {
      writeHead(status) { this.status = status; },
      end(text) { this.text = text; },
    };
    await daemon.handleAuthenticatedRoute({ method }, response, url, {
      settings, scheduleBroadcastDiff() {}, broadcastStage() {},
      buildSnapshot: () => ({
        sessions: [
          { conversationId: 'current', source: 'app', orbState: 'solving', updatedAt: Date.now(), ctxPercent: 0, contextKnown: false },
          { conversationId: 'past', source: 'cli', orbState: 'idle', updatedAt: Date.now() - 99999, ctxPercent: 82 },
        ], quota: { fiveHourRemaining: null, sevenDayRemaining: 0 },
        chronometer: { todayMinutes: 16, dailyGoalMinutes: 90, terrariumStage: 2 },
      }),
    });
    return new Response(response.text, { status: response.status });
  });
  try {
    await json('scene', 'stage');
    assert.deepEqual(requests, [['POST', '/api/settings/reload']]);
    assert.deepEqual(notifications, ['stage']);
    const status = await json('status');
    assert.equal(status.daemonPort, sidecar.port);
    assert.equal(status.focusMinutes, 16);
    assert.equal(status.ctxPct, null);
    assert.equal(status.activeSessions, 1);
    assert.equal(status.terrariumTier, 'sprout');
    assert.equal(status.quota5hPct, null);
    assert.equal(status.quota7dPct, 0);
  } finally {
    db.close();
  }
});

test('journal uses local calendar days and usage and recap use the same cached exchange rate', async (t) => {
  const { paths, run, json } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ telemetry: { currency: 'CNY' } });
    db.setSetting('fx_rates_v1', { rates: { CNY: 7.3 }, updatedAt: Date.now(), source: 'test' });
    db.upsertRequestEvents([{
      id: 'today', source: 'cli', conversationId: 'local', model: 'test', timestampMs: Date.now(),
      inputTokens: 20, cacheReadTokens: 0, outputTokens: 12, costUsd: 2, status: 'recorded',
    }]);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const dateKey = [yesterday.getFullYear(), yesterday.getMonth() + 1, yesterday.getDate()]
      .map((n) => String(n).padStart(2, '0')).join('-');
    db.upsertFocusDaily({ dateKey, activeSeconds: 600, turns: 12, hourly: {}, updatedAtMs: +yesterday });
  } finally {
    db.close();
  }
  const today = await json('journal', '--days=1');
  assert.equal(today.entries.length, 1);
  assert.equal(today.totalTurns, 1);
  assert.equal((await json('journal', '--days', '2')).totalTurns, 13);
  assert.equal((await json('usage', '--days=1')).costLocal, 14.6);
  assert.match((await run('usage')).out, /¥14\.60/);
  const recap = await json('recap');
  assert.equal(recap.costUsdToday, 2);
  assert.equal(recap.costLocalToday, 14.6);
  assert.match(recap.markdown, /CNY 14\.60/);
});

test('empty CLI output distinguishes unknown readings from zero and hides inert controls', async (t) => {
  const { env, run } = fixture(t);
  const empty = (await run('tui', '--once')).out;
  assert.doesNotMatch(empty, /\x1b|Quit|Team|100%|0%/);
  assert.match(empty, /Start a chat/);
  assert.ok(empty.trimEnd().split('\n').every((line) => line.length === 58));
  assert.match((await run('usage')).out, /No requests/);
  env.COLUMNS = '30';
  const piped = (await run('tui')).out;
  assert.ok(piped.trimEnd().split('\n').every((line) => line.length === 30));
  assert.doesNotMatch(piped, /\x1b|Quit/);
});

const state = {
  scene: 'studio', muted: true, daemonAlive: true, orbState: 'composing',
  ctxPct: 0, quota5hPct: null, quota7dPct: 100, activeSessions: 2,
  focusMinutes: 125, dailyGoalMinutes: 120, terrariumStage: 3,
  recentEvents: [{ event: 'Tool', tool: '编译🦙e\u0301\n\x1b[2J' + '测'.repeat(50), ts: Date.now() }],
};

test('TUI measures wide and combining graphemes, strips control characters and adapts to small panes', () => {
  for (const columns of [16, 25, 26, 30, 42, 58]) {
    const frame = cli.renderTuiFrame(state, 0, { columns, color: false });
    assert.doesNotMatch(frame, /\x1b|\ufffd/);
    const lines = frame.split('\n');
    if (columns >= 26) assert.equal(lines.length, 13);
    for (const line of lines) {
      const size = [...line].reduce((n, c) => n + (/[编译测🦙]/u.test(c) ? 2 : c === '\u0301' ? 0 : 1), 0);
      assert.ok(size <= columns, line);
      if (line.startsWith('│')) assert.equal(size, columns, line);
    }
  }
  const frame = cli.renderTuiFrame(state, 0, { color: false });
  assert.match(frame, /Context used.* 0%/);
  assert.match(frame, /7d left.*100%/);
  assert.match(frame, /编译🦙e\u0301/);
  const short = cli.renderTuiFrame(state, 0, { columns: 80, rows: 5 });
  assert.equal(short.split('\n').length, 5);
  assert.match(short, /q Quit/);
});

function fakeTerminal(t) {
  const term = process.env.TERM;
  process.env.TERM = 'xterm';
  t.after(() => {
    if (term === undefined) delete process.env.TERM;
    else process.env.TERM = term;
  });
  const writes = [];
  const stdout = { isTTY: true, columns: 38, rows: 16, write(s) { writes.push(s); return true; } };
  const stdin = Object.assign(new EventEmitter(), {
    isTTY: true, isRaw: false, readableFlowing: false,
    setRawMode(value) { this.isRaw = value; },
    pause() { this.readableFlowing = false; },
    resume() { this.readableFlowing = true; },
  });
  return { stdin, stdout, writes };
}

test('live TUI serializes changes, restores the terminal and waits for an in-flight read on quit', async (t) => {
  const terminal = fakeTerminal(t);
  const order = [];
  const slow = Promise.withResolvers();
  let reads = 0;
  const done = cli.runLiveTui({
    ...terminal,
    loadState: () => (++reads === 3 ? slow.promise : state),
    onScene: async (scene) => { order.push(scene); await nextTick(); order.push('done'); },
    onToggleMute: () => { order.push('mute'); },
  });
  await nextTick();
  terminal.stdin.emit('data', Buffer.from('2'));
  terminal.stdin.emit('data', 'm');
  await nextTick();
  await nextTick();
  assert.deepEqual(order, ['studio', 'done', 'mute']);
  assert.equal(reads, 3);
  terminal.stdin.emit('data', 'q');
  const writesAtQuit = terminal.writes.length;
  slow.resolve(state);
  await done;
  assert.equal(terminal.writes.length, writesAtQuit);
  assert.equal(terminal.stdin.isRaw, false);
  assert.equal(terminal.stdin.readableFlowing, false);
  assert.equal(terminal.stdin.listenerCount('data'), 0);
  assert.match(terminal.writes.at(-1), /\x1b\[\?1049l/);
});

test('live TUI reports action failures and cleans up input without leaking a timer', async (t) => {
  const terminal = fakeTerminal(t);
  const done = cli.runLiveTui({
    ...terminal, loadState: () => state, onScene() {},
    onToggleMute: async () => { throw new Error('storage offline'); },
  });
  await nextTick();
  terminal.stdin.emit('data', 'm');
  await assert.rejects(done, /storage offline/);
  assert.equal(terminal.stdin.isRaw, false);
  assert.equal(terminal.stdin.listenerCount('data'), 0);
});

test('usage ranks costs by model or source with calendar and rolling windows', async (t) => {
  const { env, paths, run, json } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  try {
    db.upsertRequestEvents([
      ['a', 'cli', 'Gemini Neon (High)', 1, +day],
      ['b', 'cli', 'Gemini Neon (Low)', 2, +day],
      ['c', 'cli', 'Model B', 8, +day],
      ['d', 'orca', 'Model B', 15, +day],
      ['e', 'app', 'Yesterday', 45, +day - 1],
      ['f', 'cli', 'Future', 40, +day + 2 * 86400000],
    ].map(([id, source, model, costUsd, timestampMs]) => ({
      id, source, model, costUsd, timestampMs, conversationId: id, inputTokens: 10, outputTokens: 20, cacheReadTokens: 10,
    })));
  } finally { db.close(); }
  const models = await json('usage', '--source=cli', '--today', '--by', 'model');
  assert.equal(models.requests, 3);
  assert.equal(models.costUsd, 11);
  assert.equal(models.startMs, +day);
  assert.equal(models.cacheHitPct, 50);
  assert.deepEqual(models.bySource, { cli: 3 });
  assert.deepEqual(models.breakdown.map((r) => [r.key, r.requests, r.costUsd]), [['model-b', 1, 8], ['gemini-neon', 2, 3]]);
  const bySource = await json('usage', '--by=source', '--today');
  assert.deepEqual(bySource.breakdown.map((r) => r.key), ['orca', 'cli']);
  assert.equal(bySource.costUsd, 26);
  assert.equal((await json('recap')).costUsdToday, bySource.costUsd);
  assert.equal((await json('usage', '--days', '2')).costUsd, 71);
  const wide = (await run('usage', '--by=model', '--today')).out;
  assert.match(wide, /Model +Reqs +Tokens +Est. cost/);
  assert.match(wide, /model-b +2 +80 +\$23.00/);
  assert.doesNotMatch(wide, /yesterday|future/);
  env.COLUMNS = '29';
  const narrow = (await run('usage', '--by', 'source', '--today')).out;
  assert.ok(narrow.split('\n\n')[1].split('\n').every((line) => line.length <= 29));
  assert.match((await run('usage', '--source', 'ssh')).out, /No requests from ssh/);
  const settingsDb = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    const settings = new store.SettingsStore({ db: settingsDb, configPath: paths.configPath });
    settings.updateConfig({ telemetry: { includeAcp: false } });
    assert.equal((await json('usage', '--today')).costUsd, 11);
    assert.equal((await json('recap')).costUsdToday, 11);
    settings.updateConfig({ telemetry: { includeCli: false } });
    assert.equal((await json('usage', '--source', 'cli')).requests, 0);
    assert.equal((await json('recap')).requestsToday, 0);
    settings.updateConfig({ telemetry: { enabled: false } });
    assert.equal((await json('usage')).requests, 0);
    assert.equal((await json('journal')).entries.length, 0);
    assert.equal((await json('recap')).focusMinutes, 0);
  } finally { settingsDb.close(); }
});

test('bad usage options fail before opening the database', async (t) => {
  const { paths, run } = fixture(t);
  for (const args of [
    ['--today', '--days=2'], ['--source', 'bad'], ['--by'], ['--by=cost'], ['--source', '--json'],
    ['--source', 'cli', '--source=app'], ['--by', 'source', '--by=model'],
  ]) assert.equal((await run('usage', ...args)).code, 1, args.join(' '));
  assert.match((await run('usage', '--help')).out, /--today.*--source.*--by/);
  assert.equal(fs.existsSync(paths.oasisHome), false);
});

test('status and terminal distinguish idle, waiting, continuing and hidden telemetry', async (t) => {
  const { paths, json, run } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const event = { tsMs: Date.now() - 500, conversationId: 'agent', eventName: 'Stop', toolName: 'my-tool' };
    for (const [details, active, mode] of [
      [{}, 0, 'idle'], [{ fullyIdle: false }, 1, 'waiting'], [{ continuationActive: true }, 1, 'working'],
      [{ terminationReason: 'USER_CANCELED', fullyIdle: false }, 0, 'idle'],
    ]) {
      db.insertHookEvent({ ...event, ...details });
      const status = await json('status');
      assert.equal(status.orbState, mode);
      assert.equal(status.activeSessions, active);
      assert.equal(status.ctxPct, null);
    }
    settings.updateConfig({ telemetry: { focusChronometer: false } });
    assert.equal((await json('status')).focusEnabled, false);
    settings.updateConfig({ telemetry: { enabled: false } });
    const status = await json('status');
    assert.equal(status.telemetryEnabled, false);
    assert.equal(status.state, 'idle');
    const out = (await run('tui', '--once')).out;
    assert.match(out, /Telemetry +Off/);
    assert.doesNotMatch(out, /my-tool|Recent activity|Start a chat/);
  } finally { db.close(); }
});

test('usage and recap distinguish zero charges from unpriced requests and partial totals', async (t) => {
  const { paths, run, json } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  const timestampMs = Date.now();
  try {
    db.upsertRequestEvents([
      ['free', 'app', 'Explicit Zero', 0], ['unknown', 'cli', 'Unknown Model', null],
      ['paid', 'app', 'Partial Price', 3], ['missing', 'app', 'Partial Price', null],
      ['missing2', 'app', 'Partial Price', null],
    ].map(([id, source, model, costUsd]) => ({
      id, source, model, costUsd, timestampMs, conversationId: id, inputTokens: 10, outputTokens: 20, cacheReadTokens: 10,
    })));
  } finally { db.close(); }
  const usage = await json('usage', '--today', '--by=model');
  assert.equal(usage.unpricedRequests, 3);
  assert.equal(usage.costUsd, 3);
  assert.equal(usage.breakdown.find((r) => r.key === 'partial-price').unpricedRequests, 2);
  assert.equal(usage.bySourceDetailed.find((r) => r.key === 'app').unpricedRequests, 2);
  const recap = await json('recap');
  assert.equal(recap.unpricedRequests, 3);
  assert.match(recap.markdown, /≥ \$3\.00 USD ref · 3 unpriced/);
  assert.match(recap.markdown, /explicit-zero.*\$0\.00/);
  assert.match(recap.markdown, /unknown-model.*—/);
  assert.match(recap.markdown, /partial-price.*≥ \$3\.00/);
  const onlyUnknown = (await run('usage', '--source=cli', '--today', '--by=model')).out;
  assert.match(onlyUnknown, /1 unpriced/);
  assert.doesNotMatch(onlyUnknown, /\$0/);
});

test('--days edge values clamp safely in cmdUsage and cmdJournal', async (t) => {
  const { env } = fixture(t);
  const runCmd = async (fn, val) => {
    let out = '';
    const code = await fn(['--days', val], new Set(['--json']), { env, stdout: (s) => { out += s; }, stderr() {} });
    assert.equal(code, 0);
    return JSON.parse(out);
  };
  for (const [raw, expected] of [['0', 7], ['-5', 7], ['abc', 7], ['Infinity', 7], ['999999', 3650]]) {
    assert.equal((await runCmd(cli.cmdUsage, raw)).days, expected, `usage --days ${raw}`);
    assert.equal((await runCmd(cli.cmdJournal, raw)).days, expected, `journal --days ${raw}`);
  }
});

test('completion outputs zsh/bash/fish scripts and --no-color is accepted', async (t) => {
  const { run } = fixture(t);
  const zsh = await run('completion', 'zsh');
  assert.equal(zsh.code, 0, zsh.err);
  assert.match(zsh.out, /#compdef agy-oasis/);
  assert.match(zsh.out, /'status:/);
  assert.match(zsh.out, /completion\) compadd -- zsh bash fish/);
  const bash = await run('completion', 'bash');
  assert.equal(bash.code, 0, bash.err);
  assert.match(bash.out, /complete -F _agy_oasis_completions agy-oasis/);
  const fish = await run('completion', 'fish');
  assert.equal(fish.code, 0, fish.err);
  assert.match(fish.out, /complete -c agy-oasis/);
  assert.equal((await run('completion')).code, 1);
  assert.equal((await run('status', '--no-color')).code, 0);
});

test('includeCli: false over-fetches hooks and excludes transcriptPath-inferred CLI hooks', async (t) => {
  const { paths, json } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ telemetry: { includeCli: false } });
    const now = Date.now();
    // Insert an older app hook followed by 10 newer CLI hooks identifiable only via transcriptPath
    db.insertHookEvent({
      eventName: 'PreToolUse', conversationId: 'app-conv', toolName: 'app-tool',
      transcriptPath: '/Users/u/.gemini/antigravity/brain/app-conv/transcript.jsonl',
      tsMs: now - 20_000, raw: {},
    });
    for (let i = 0; i < 10; i++) {
      db.insertHookEvent({
        eventName: 'PreToolUse', conversationId: `cli-conv-${i}`, toolName: `cli-tool-${i}`,
        transcriptPath: `/Users/u/.gemini/antigravity-cli/brain/cli-conv-${i}/transcript.jsonl`,
        tsMs: now - 10_000 + i * 100, raw: {},
      });
    }
    const status = await json('status');
    assert.equal(status.state, 'PreToolUse');
    assert.equal(status.activeSessions, 1);
    const packs = new store.PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
    const executor = new daemon.OasisToolExecutor({ db, settings, packs, rulesEngine: new store.RulesEngine() });
    const mcpRes = await executor.callTool('oasis_status', {});
    assert.equal(mcpRes.structuredContent.recentHookCount, 1);
  } finally {
    db.close();
  }
});

test('narrow reports retain amounts, groups, totals and use one summary for one filtered source', async (t) => {
  const { env, paths, run } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  try {
    db.upsertRequestEvents([{
      id: 'narrow', source: 'cli', model: 'Gemini Neon', timestampMs: Date.now(), conversationId: 'narrow',
      inputTokens: 10, outputTokens: 15, cacheReadTokens: 10, costUsd: 1234.25,
    }]);
  } finally { db.close(); }
  env.COLUMNS = '24';
  for (const args of [['--help'], ['usage', '--help'], ['journal', '--days', '1'], ['usage', '--today', '--by', 'model']]) {
    const { out } = await run(...args);
    assert.ok(out.split('\n').every((line) => line.length <= 24), out);
    assert.doesNotMatch(out, /\x1b/);
  }
  const model = (await run('usage', '--today', '--by', 'model')).out;
  assert.match(model, /gemini-neon/);
  assert.match(model, /35 tok/);
  assert.doesNotMatch(model, /…/);
  const filtered = (await run('usage', '--today', '--by', 'source', '--source', 'cli')).out;
  assert.equal(filtered.match(/\bcli\b/g)?.length, 1);
  assert.equal(filtered.match(/1 req/g)?.length, 1);
});

test('disabled telemetry never prints cached measurements, even after resizing', async (t) => {
  const terminal = fakeTerminal(t);
  const stdout = Object.assign(new EventEmitter(), terminal.stdout);
  const hidden = { ...state, telemetryEnabled: false, quota5hPct: 39, ctxPct: 73, activeSessions: 8 };
  const done = cli.runLiveTui({ ...terminal, stdout, loadState: () => hidden, onScene() {}, onToggleMute() {} });
  try {
    await nextTick();
    for (const columns of [58, 38, 23]) {
      stdout.columns = columns;
      stdout.emit('resize');
      await nextTick();
      const frame = terminal.writes.at(-1);
      assert.match(frame, /Telemetry/);
      assert.doesNotMatch(frame, /%|5h left|Focus|8 active|Tool|composing/);
    }
  } finally {
    terminal.stdin.emit('data', 'q');
    await done;
  }
  assert.equal(stdout.listenerCount('resize'), 0);
});

test('dumb terminals and redirected stdin see one plain snapshot without raw controls', async (t) => {
  for (const [term, isTTY] of [['dumb', true], ['xterm', false]]) {
    const terminal = fakeTerminal(t);
    terminal.stdin.isTTY = isTTY;
    await cli.runLiveTui({ ...terminal, env: { TERM: term }, loadState: () => state, onScene() {}, onToggleMute() {} });
    assert.equal(terminal.writes.length, 1);
    assert.doesNotMatch(terminal.writes[0], /\x1b|Quit|Refresh/);
    assert.equal(terminal.stdin.isRaw, false);
  }
});

test('theme list shows one selected preset and uses real swatches only on truecolor terminals', async (t) => {
  const { env, run, json } = fixture(t);
  env.COLORTERM = 'truecolor';
  await json('theme', 'latte');
  const plain = (await run('theme', 'list')).out;
  assert.match(plain, /Light · 23/);
  assert.match(plain, /Dark · 19/);
  assert.match(plain, /✓ latte/);
  assert.doesNotMatch(plain, /\x1b/);
  const terminal = { isTTY: true, columns: 24 };
  for (const args of [[], ['--no-color']]) {
    let out = '';
    const code = await cli.runCli(['theme', 'list', ...args], { env, terminal, stdout(s) { out += s; }, stderr() {} });
    assert.equal(code, 0);
    assert.equal(out.match(/\x1b\[48;2;/g)?.length ?? 0, args.length ? 0 : 42 * 4);
    assert.equal(out.match(/✓/g)?.length, 1);
    assert.ok(out.replace(/\x1b\[[\d;]+m/g, '').split('\n').every((line) => line.length <= 24));
  }
  assert.equal((await json('theme')).preset, 'latte');
});

test('theme list safely clamps edge COLUMNS values and completion guards bare "=" when opt is empty', async (t) => {
  const { spawnSync } = await import('node:child_process');
  const { env, run } = fixture(t);
  env.COLORTERM = 'truecolor';
  for (const [cols, expectSwatches] of [['5', false], ['-10', false], ['0', true], ['abc', true], ['Infinity', true]]) {
    let out = '';
    const code = await cli.runCli(['theme', 'list'], {
      env: { ...env, COLUMNS: cols },
      terminal: { isTTY: true },
      stdout(s) { out += s; },
      stderr() {},
    });
    assert.equal(code, 0, `COLUMNS=${cols}`);
    const hasSwatches = /\x1b\[48;2;/.test(out);
    assert.equal(hasSwatches, expectSwatches, `COLUMNS=${cols} swatches`);
  }

  const bashScript = (await run('completion', 'bash')).out;
  const zshScript = (await run('completion', 'zsh')).out;
  assert.match(bashScript, /if \[ -n "\$opt" \] && \[ "\$cur" = "=" \]; then cur=""; fi/);
  assert.match(zshScript, /if \[ -n "\$opt" \] && \[ "\$cur" = "=" \]; then cur=""; fi/);

  if (!spawnSync('bash', ['--norc', '-c', 'exit 0']).error) {
    const completeBash = (argsText) => {
      const shim = `
        candidates() {
          COMP_WORDS=(agy-oasis "$@")
          COMP_CWORD=$#
          _agy_oasis_completions
          printf '%s' "\${COMPREPLY[*]}"
        }
      `;
      const res = spawnSync('bash', ['--norc'], {
        input: [shim, bashScript, 'candidates ' + argsText].join('\n'),
        encoding: 'utf8',
      });
      assert.equal(res.status, 0, res.stderr);
      return res.stdout.trim();
    };
    assert.equal(completeBash('theme ='), '');
    assert.equal(completeBash('usage --source ='), 'app cli t3 orca acp ssh');
  }
});
