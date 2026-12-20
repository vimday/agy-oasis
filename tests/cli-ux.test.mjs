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
    'status', 'tui', 'usage', 'journal', 'recap', 'scene', 'piano',
    'theme', 'locale', 'packs', 'doctor', 'validate', 'install', 'uninstall',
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
  assert.equal((await json('piano')).soundEnabled, false);
  assert.match((await run('piano', 'canon')).out, /piano unmute/);
  assert.equal((await json('piano')).muted, true);
  assert.equal((await json('piano', 'unmute')).acousticEngine, 'felt');
  await json('scene', 'studio');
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
        sessions: [], quota: { fiveHourRemaining: null, sevenDayRemaining: 0 },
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
