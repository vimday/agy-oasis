import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [store, rowsMod, telemetry] = await Promise.all([
  loadWorkspaceModule('store'),
  loadWorkspaceModule('store', 'oasis-db-rows'),
  loadWorkspaceModule('telemetry'),
]);

function localDateKey(d) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
}

test('upsertFocusDaily sanitizes NaN/Infinity/undefined without NOT NULL errors and preserves >2^31 64-bit tokens', (t) => {
  const dir = makeTempDir('oasis-store-usage-');
  t.after(() => rmTempDir(dir));
  const db = new store.OasisDb({ dbPath: path.join(dir, 'oasis.db') });
  try {
    const bigTokens = 3_500_000_000; // > 2^31 (would overflow signed 32-bit | 0)
    db.upsertFocusDaily({
      dateKey: '2026-04-01',
      keystrokes: Number.NaN,
      typedChars: Number.POSITIVE_INFINITY,
      inputTokens: Number.NEGATIVE_INFINITY,
      cacheTokens: bigTokens,
      outputTokens: Number.NaN,
      activeSeconds: Number.POSITIVE_INFINITY,
      turns: undefined,
      hourly: undefined,
      updatedAtMs: Number.NaN,
    });
    const row = db.getFocusDaily('2026-04-01');
    assert.ok(row);
    assert.equal(row.keystrokes, 0);
    assert.equal(row.typedChars, 0);
    assert.equal(row.inputTokens, 0);
    assert.equal(row.cacheTokens, bigTokens);
    assert.equal(row.outputTokens, 0);
    assert.equal(row.activeSeconds, 0);
    assert.equal(row.turns, 0);
    assert.equal(row.updatedAtMs, 0);
    assert.deepEqual(row.hourly, {});
  } finally {
    db.close();
  }
});

test('mapFocusDailyRow safely guards nullish, primitive, array, and malformed hourly_json entries', () => {
  const base = {
    date_key: '2026-04-02',
    keystrokes: 10,
    typed_chars: 50,
    input_tokens: 100,
    cache_tokens: 200,
    output_tokens: 30,
    active_seconds: 120,
    turns: 2,
    updated_at_ms: 1_775_000_000_000,
  };

  for (const hourly_json of [null, undefined, '', 'null', '42', '"bad"', 'true', '[]', '{broken']) {
    const mapped = rowsMod.mapFocusDailyRow({ ...base, hourly_json });
    assert.deepEqual(mapped.hourly, {}, `expected empty hourly for ${String(hourly_json)}`);
  }

  const mixedJson = JSON.stringify({
    '2026-04-02-09': null,
    '2026-04-02-10': 'corrupt',
    '2026-04-02-11': [1, 2, 3],
    '2026-04-02-12': {
      keystrokes: 3, typedChars: 9, inputTokens: 10, cacheTokens: 20, outputTokens: 5,
      activeSeconds: 45, turns: 1, activeSpans: [[100, 145]],
    },
  });

  const stripped = rowsMod.mapFocusDailyRow({ ...base, hourly_json: mixedJson }, false);
  assert.equal('activeSpans' in stripped.hourly['2026-04-02-12'], false);
  assert.equal(stripped.hourly['2026-04-02-12'].activeSeconds, 45);

  const preserved = rowsMod.mapFocusDailyRow({ ...base, hourly_json: mixedJson }, true);
  assert.deepEqual(preserved.hourly['2026-04-02-12'].activeSpans, [[100, 145]]);
});

test('FocusChronometer seedBatch does not clobber prevTs or drop active intervals on backfilled events with ts < maxTs', (t) => {
  const dir = makeTempDir('oasis-focus-backfill-');
  t.after(() => rmTempDir(dir));
  const db = new store.OasisDb({ dbPath: path.join(dir, 'oasis.db') });
  try {
    const baseMs = +new Date(2026, 3, 2, 12, 10, 0);
    const dateKey = localDateKey(new Date(baseMs));
    const clock = new telemetry.FocusChronometer({ db });
    const req = (id, timestampMs) => ({
      id, conversationId: 'conv-backfill', source: 'app', model: 'test-model',
      timestampMs, inputTokens: 10, cacheReadTokens: 0, outputTokens: 5,
      thinkingTokens: 0, responseTokens: 5, status: 'recorded',
    });

    // Seed a newer event at T first so cursor.lastTsMs = T (credits [T-25s, T] = 25s).
    db.upsertRequestEvents([req('latest', baseMs)]);
    assert.equal(clock.seedFromDatabase(), 1);
    assert.equal(db.getFocusDaily(dateKey).activeSeconds, 25);

    // Backfill two earlier events: e1 at T-100s (outside overlap) and e2 at T-30s (inside [T-60s, T)).
    // Without the ts < maxTs guard, e2's prevTs gets clobbered with maxTs (T), dropping the 70s [T-100s, T-30s] interval.
    db.upsertRequestEvents([
      req('backfill-1', baseMs - 100_000),
      req('backfill-2', baseMs - 30_000),
    ]);
    assert.equal(clock.seedFromDatabase(), 2);
    const day = db.getFocusDaily(dateKey);
    assert.equal(day.turns, 3);
    // [T-125s, T-100s] (25s) + [T-100s, T-30s] (70s) + [T-25s, T] (25s) = 120s
    assert.equal(day.activeSeconds, 120);
  } finally {
    db.close();
  }
});
