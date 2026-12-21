import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { test } from 'node:test';
import { setImmediate as nextTick } from 'node:timers/promises';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const cli = await loadWorkspaceModule('cli');
const state = {
  scene: 'studio', muted: true, daemonAlive: true, orbState: 'working', activeSessions: 2,
  ctxPct: 60, quota5hPct: 50, quota7dPct: 40, focusMinutes: 12, dailyGoalMinutes: 120,
  terrariumStage: 1, recentEvents: [],
};

function fixture(t) {
  const home = makeTempDir('oasis-cli-modes-');
  t.after(() => rmTempDir(home));
  const env = {
    HOME: home, USERPROFILE: home, AGY_OASIS_SKIP_QUOTA_EXEC: '1',
    AGY_APP_HOME: path.join(home, 'app'), AGY_CLI_HOME: path.join(home, 'cli'),
    AGY_OASIS_HOME: path.join(home, 'oasis'), PLUGIN_DATA: path.join(home, 'plugin'),
  };
  return async (columns, ...args) => {
    let out = '', err = '';
    const code = await cli.runCli(args, {
      env, terminal: { isTTY: Boolean(columns), columns },
      stdout: (text) => { out += text; }, stderr: (text) => { err += text; },
    });
    assert.equal(code, 0, err);
    if (columns) assert.ok(out.split('\n').every((line) => line.length <= columns), out);
    return out;
  };
}

test('scene and tui guides explain each preset before selection and distinguish live sound from defaults', async (t) => {
  const run = fixture(t);
  for (const name of ['tui', 'scene']) {
    const help = await run(80, name, '--help');
    assert.match(help, /zen +Focus.*muted/i);
    assert.match(help, /studio +Track work.*Band.*progress.*speed.*muted/i);
    assert.match(help, /stage +Play.*piano.*companion.*sound on/i);
    for (const columns of [16, 24, 38]) await run(columns, name, '--help');
  }
  assert.match(await run(80, 'scene'), /Studio.*Track work.*Muted/);
  assert.match(await run(80, 'scene', 'stage'), /Stage.*Play.*sound on/i);
  await run(null, 'piano', 'mute');
  assert.match(await run(80, 'scene'), /Stage.*Play.*Muted/);
  assert.equal(await run(null, 'scene'), 'stage\n');
  assert.deepEqual(JSON.parse(await run(null, 'scene', '--json')), { scene: 'stage' });
  assert.deepEqual(JSON.parse(await run(null, 'scene', 'studio', '--json')), {
    ok: true, scene: 'studio', muted: true, soundEnabled: false,
  });
  for (const columns of [16, 24, 38]) {
    await run(columns, 'scene', 'stage');
    await run(columns, 'scene');
  }
});

test('the terminal names the current purpose and warns that key 3 turns on sound without overflowing a split view', () => {
  for (const [scene, label] of [['zen', 'Focus'], ['studio', 'Track work'], ['stage', 'Play']]) {
    const frame = cli.renderTuiFrame({ ...state, scene }, 0, { color: false });
    assert.ok(frame.includes(label));
    assert.match(frame, /3 Stage.*sound on/i);
    assert.match(frame, /Muted/);
    assert.match(frame, /2 active/);
    for (let columns = 8; columns <= 58; columns++) {
      for (const rows of [1, 5, 9, 10, 13, 24]) {
        const lines = cli.renderTuiFrame({ ...state, scene, muted: columns % 2 === 0 }, 0,
          { columns, rows, color: false }).split('\n');
        assert.ok(lines.length <= rows);
        assert.ok(lines.every((line) => line.length <= columns), lines.join('\n'));
      }
    }
  }
});

function terminal() {
  const writes = [];
  const stdout = Object.assign(new EventEmitter(), {
    isTTY: true, columns: 58, rows: 16, write: (text) => { writes.push(text); return true; },
  });
  const stdin = Object.assign(new EventEmitter(), {
    isTTY: true, setRawMode() {}, pause() {}, resume() {},
  });
  return { stdin, stdout, env: { TERM: 'xterm', NO_COLOR: '1' }, writes };
}

test('a blocked monitor read does not block scene writes or repaint over the latest pending action', async () => {
  const term = terminal();
  const first = Promise.withResolvers();
  const confirm = Promise.withResolvers();
  const changes = [];
  let reads = 0;
  const done = cli.runLiveTui({
    ...term,
    loadState: () => (++reads === 1 ? first.promise : { ...state, scene: 'stage', muted: false }),
    onScene: async (scene) => { changes.push(scene); await confirm.promise; },
    onToggleMute() {},
  });
  try {
    await nextTick();
    term.stdin.emit('data', '3');
    await nextTick();
    assert.deepEqual(changes, ['stage']);
    assert.match(term.writes.at(-1), /Stage.*sound on/i);
    first.resolve(state);
    await nextTick();
    assert.doesNotMatch(term.writes.at(-1), /STUDIO/);
    confirm.resolve();
    await nextTick();
    assert.match(term.writes.at(-1), /STAGE.*Play.*Sound on/);
    assert.equal(reads, 2);
    term.stdout.columns = 29;
    term.stdout.emit('resize');
    await nextTick();
    assert.equal(reads, 2);
    assert.ok(term.writes.at(-1).includes('STAGE'));
  } finally {
    term.stdin.emit('data', 'q');
    first.resolve(state);
    confirm.resolve();
    await done;
  }
});

test('rapid actions retain input order and use one follow-up snapshot after a stalled read', async () => {
  const term = terminal();
  const stale = Promise.withResolvers();
  const changes = [];
  let reads = 0;
  const done = cli.runLiveTui({
    ...term, onScene: (scene) => { changes.push(scene); }, onToggleMute: () => { changes.push('mute'); },
    loadState: () => (++reads === 1 ? stale.promise : { ...state, scene: 'zen', muted: true }),
  });
  try {
    await nextTick();
    for (const key of ['3', 'm', '1']) term.stdin.emit('data', key);
    await nextTick();
    assert.deepEqual(changes, ['stage', 'mute', 'zen']);
    assert.equal(reads, 1);
    assert.match(term.writes.at(-1), /Zen…/);
    stale.resolve({ ...state, scene: 'stage', muted: false });
    await nextTick();
    assert.equal(reads, 2);
    assert.ok(term.writes.every((frame) => !frame.includes('STAGE · Play')));
    assert.match(term.writes.at(-1), /ZEN.*Focus.*Muted/);
  } finally {
    stale.resolve(state);
    term.stdin.emit('data', 'q');
    await done;
  }
});

test('quitting while a read and write are in flight drains both without painting after terminal restoration', async () => {
  const term = terminal();
  const read = Promise.withResolvers();
  const write = Promise.withResolvers();
  let stopped = false;
  const done = cli.runLiveTui({
    ...term, loadState: () => read.promise, onScene() {}, onToggleMute: () => write.promise,
  }).then(() => { stopped = true; });
  await nextTick();
  term.stdin.emit('data', 'm');
  await nextTick();
  term.stdin.emit('data', 'q');
  assert.match(term.writes.at(-1), /\x1b\[\?1049l/);
  const length = term.writes.length;
  write.resolve();
  await nextTick();
  assert.equal(stopped, false);
  read.resolve(state);
  await done;
  assert.equal(stopped, true);
  assert.equal(term.writes.length, length);
});
