import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [cli, store, protocol, periods] = await Promise.all([
  loadWorkspaceModule('cli'), loadWorkspaceModule('store'), loadWorkspaceModule('protocol'),
  loadWorkspaceModule('cli', 'usage-comparison'),
]);
const day = 86_400_000;

function fixture(t, now) {
  const root = makeTempDir('oasis-cli-compare-');
  t.after(() => rmTempDir(root));
  t.mock.method(Date, 'now', () => now);
  const env = {
    HOME: root, USERPROFILE: root, AGY_OASIS_SKIP_QUOTA_EXEC: '1', PLUGIN_DATA: path.join(root, 'plugin'),
    AGY_APP_HOME: path.join(root, 'app'), AGY_CLI_HOME: path.join(root, 'cli'), AGY_OASIS_HOME: path.join(root, 'oasis'),
  };
  const paths = protocol.getOasisPaths(env, 'cli');
  const write = (rows, telemetry = {}) => {
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    try {
      const settings = new store.SettingsStore({ db, configPath: paths.configPath });
      settings.updateConfig({ telemetry: { currency: 'CNY', ...telemetry } });
      db.setSetting('fx_rates_v1', { rates: { CNY: 7 }, updatedAt: now, source: 'test' });
      db.upsertRequestEvents(rows.map(([id, timestampMs, source, costUsd, hit = 50]) => ({
        id, timestampMs, source, model: 'fixture-model', costUsd, conversationId: id,
        inputTokens: 100 - hit, cacheReadTokens: hit, outputTokens: 20, status: 'recorded',
      })));
    } finally {
      db.close();
    }
  };
  const run = async (...args) => {
    let out = '', error = '';
    const code = await cli.runCli(['usage', ...args], { env, stdout: (s) => { out += s; }, stderr: (s) => { error += s; } });
    assert.equal(code, 0, error);
    return out;
  };
  const json = async (...args) => JSON.parse(await run('--json', ...args));
  return { write, run, json, env };
}

test('today compares through the same local instant yesterday and keeps all original fields', async (t) => {
  const now = +new Date(2026, 4, 15, 11, 32, 22, 345);
  const { write, json, run, env } = fixture(t, now);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  write([
    ['older', midnight - day - 1, 'cli', 30], ['start', midnight - day, 'cli', 1, 10],
    ['same-time', now - day, 'cli', 2, 20], ['too-late', now - day + 1, 'cli', 40],
    ['other', now - day - 1, 'app', 20], ['today', midnight, 'cli', 6, 80], ['future', now + 1, 'cli', 90],
  ]);
  const flags = ['--today', '--source=cli', '--by=model'];
  assert.match(await run('--help'), /--compare shows the preceding window/);
  const current = await json(...flags);
  const { comparison, ...measured } = await json(...flags, '--compare');
  assert.deepEqual(measured, current);
  assert.equal(measured.requests, 1);
  assert.equal(comparison.previous.startMs, midnight - day);
  assert.equal(comparison.previous.endMs, now - day);
  assert.equal(comparison.previous.requests, 2);
  assert.equal(comparison.previous.breakdown[0].requests, 2);
  assert.equal(comparison.previous.costLocal, 21);
  assert.equal(comparison.delta.costUsd, 3);
  assert.equal(comparison.delta.costLocal, 21);
  assert.equal(comparison.delta.costPct, 100);
  assert.equal(comparison.delta.cacheHitPp, 65);
  assert.equal(comparison.delta.tokensPct, -50);
  const text = await run(...flags, '--compare');
  assert.match(text, /vs yesterday through 11:32/);
  assert.match(text, /¥42\.00 +¥21\.00 +\+100%/);
  env.COLUMNS = '24';
  const narrow = await run(...flags, '--compare');
  assert.ok(narrow.split('\n').every((line) => line.length <= 24), narrow);
  assert.match(narrow, /vs yesterday · 11:32/);
  assert.match(narrow, /¥21\.00 → ¥42\.00/);
  env.COLUMNS = '14';
  assert.match(await run(...flags, '--compare'), /Prev ¥21\.00\nNow ¥42\.00/);
});

test('rolling compare preserves 24-hour days and never counts an endpoint twice', async (t) => {
  const now = +new Date(2026, 2, 8, 12);
  const { json, write } = fixture(t, now);
  write([
    ['old', now - 2 * day - 1, 'app', 50], ['a', now - 2 * day, 'app', 1],
    ['b', now - day - 1, 'app', 1], ['c', now - day, 'app', 2], ['d', now, 'app', 2],
  ]);
  const result = await json('--days', '1', '--by=source', '--compare');
  assert.equal(result.startMs, now - day);
  assert.equal(result.requests, 2);
  assert.equal(result.costUsd, 4);
  assert.equal(result.comparison.previous.endMs + 1, result.startMs);
  assert.equal(result.comparison.previous.costUsd, 2);
  assert.equal(result.comparison.previous.breakdown[0].key, 'app');
  assert.equal(result.comparison.delta.requests, 0);
  assert.equal((await json('--compare')).comparison.previous.startMs, now - 14 * day);
});

test('comparison never treats pruned history as a zero baseline or a full prior period', async (t) => {
  const now = +new Date(2026, 5, 10, 12);
  const { json, write, run } = fixture(t, now);
  write([
    ['outside', now - 30 * day - 1, 'app', 100], ['boundary', now - 30 * day, 'app', 1],
    ['recent', now - day, 'app', 3],
  ]);
  const valid = await json('--days', '15', '--compare');
  assert.equal(valid.comparison.previous.costUsd, 1);
  assert.equal(valid.comparison.delta.costUsd, 2);
  for (const days of [16, 30, 60]) {
    const args = ['--days', String(days), '--compare'];
    const limited = await json(...args);
    assert.equal(limited.comparison, null);
    assert.equal(limited.comparisonUnavailable, 'retention');
    assert.equal(limited.retentionDays, 30);
    assert.equal(limited.days, days);
    assert.equal(limited.effectiveDays, Math.min(30, days));
    assert.equal(limited.startMs, now - limited.effectiveDays * day);
    assert.equal(limited.costUsd, days < 30 ? 3 : 4);
    const text = await run(...args);
    assert.match(text, /Comparison unavailable/);
    assert.doesNotMatch(text, /vs previous/);
  }
  assert.match(await run('--days', '90'), /Oasis Usage · 30d/);
  assert.match(await run('--days', '30', '--compare', '--source=cli'), /Comparison unavailable/);
});

test('local yesterday follows both DST changes while rolling windows remain elapsed time', (t) => {
  const previousZone = process.env.TZ;
  t.after(() => {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  });
  process.env.TZ = 'America/Los_Angeles';
  const tzHonored =
    new Date(2026, 2, 8, 12, 34).getTimezoneOffset() === 420 &&
    new Date(2026, 2, 7, 12, 34).getTimezoneOffset() === 480;
  for (const [month, date, hours] of [[2, 8, 23], [10, 1, 25]]) {
    const endMs = +new Date(2026, month, date, 12, 34);
    const previous = periods.previousPeriod({ startMs: new Date(endMs).setHours(0, 0, 0, 0), endMs }, true);
    assert.equal(previous.startMs, +new Date(2026, month, date - 1));
    assert.equal(previous.endMs, +new Date(2026, month, date - 1, 12, 34));
    assert.equal(new Date(previous.startMs).getHours(), 0);
    assert.equal(new Date(previous.startMs).getMinutes(), 0);
    assert.equal(new Date(previous.endMs).getHours(), 12);
    assert.equal(new Date(previous.endMs).getMinutes(), 34);
    // Windows MSVC CRT does not honor in-process process.env.TZ mutations; only assert the
    // America/Los_Angeles 23h/25h elapsed-hour deltas when the runtime actually switched TZ.
    if (tzHonored) {
      assert.equal(endMs - previous.endMs, hours * 3_600_000);
    } else {
      const offsetDeltaMs = (new Date(endMs).getTimezoneOffset() - new Date(previous.endMs).getTimezoneOffset()) * 60_000;
      assert.equal(endMs - previous.endMs, day + offsetDeltaMs);
    }
    const rolling = periods.previousPeriod({ startMs: endMs - day, endMs }, false);
    assert.equal(rolling.endMs - rolling.startMs + 1, day);
  }
});

test('unknown prices, true zeros, empty windows and disabled sources remain distinct', async (t) => {
  const now = +new Date(2026, 4, 15, 15);
  const { json, write, run } = fixture(t, now);
  write([['not-priced', now, 'cli', null], ['free', now - day, 'cli', 0], ['paid', now, 'app', 1.5]]);
  const mixed = await json('--today', '--compare');
  assert.equal(mixed.comparison.delta.costUsd, null);
  assert.equal(mixed.comparison.delta.costLocal, null);
  assert.equal(mixed.comparison.delta.costPct, null);
  assert.equal(mixed.comparison.previous.costUsd, 0);
  const empty = await json('--today', '--compare', '--source=app');
  assert.equal(empty.comparison.previous.requests, 0);
  assert.equal(empty.comparison.delta.requestsPct, null);
  assert.equal(empty.comparison.delta.costPct, null);
  assert.equal(empty.comparison.delta.costUsd, 1.5);
  assert.equal(empty.comparison.delta.cacheHitPp, null);
  assert.match(await run('--today', '--compare'), /≥ ¥10\.50 +¥0\.00 +—/);
  write([['prior-only', now - day, 'orca', 2], ['unpriced-prior', now - day, 'app', null]]);
  const unknownPrior = await json('--today', '--compare', '--source=app');
  assert.equal(unknownPrior.comparison.previous.unpricedRequests, 1);
  assert.equal(unknownPrior.comparison.delta.costUsd, null);
  assert.match(await run('--today', '--compare', '--source=app'), /1 unpriced in prior period/);
  assert.match(await run('--today', '--source=orca', '--compare'), /-100%/);
  write([], { includeCli: false });
  assert.equal((await json('--today', '--compare', '--source=cli')).comparison, null);
  write([], { enabled: false });
  assert.equal((await json('--today', '--compare')).comparison, null);
  assert.equal(await run('--today', '--compare'), 'Telemetry is turned off.\n');
});
