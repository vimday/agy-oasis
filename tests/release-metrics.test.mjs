import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [telemetry, aggregate, store] = await Promise.all([
  loadWorkspaceModule('telemetry'), loadWorkspaceModule('telemetry', 'aggregator-helpers'), loadWorkspaceModule('store'),
]);
const now = Date.parse('2026-12-21T12:00:00Z');
const row = (id, overrides = {}) => ({
  id, source: 'cli', conversationId: 'demo', timestampMs: now - 5000, model: 'Gemini 4 Neon',
  inputTokens: 100, cacheReadTokens: 0, outputTokens: 120, status: 'success', ...overrides,
});

test('a cached buffered burst and auxiliary rows cannot distort the session latency or decode curve', (t) => {
  const dataDir = makeTempDir('oasis-latency-');
  t.after(() => rmTempDir(dataDir));
  const events = [
    row('normal', { ttftMs: 500, streamingMs: 2000, tpsMode: 'stream', tps: 60 }),
    row('flush', { ttftMs: 3200, streamingMs: 120, tpsMode: 'stream', tpsDurationMs: 120, tps: 1500, outputTokens: 180 }),
    row('extra', { kind: 'compaction', ttftMs: 9000, tps: 100 }),
  ];
  const usage = telemetry.buildUsageSummary(events, { nowMs: now });
  const session = aggregate.buildConversationSummary({
    events, cid: 'demo', source: 'cli', sourceLabel: 'test', mtimeMs: now, dataDir, dbPath: '',
    decoded: { generations: [], checkpointSteps: [] },
  });
  assert.equal(usage.avgTtftMs, 500);
  assert.equal(session.avgTtftMs, usage.avgTtftMs);
  assert.equal(session.avgDecodeTps, 60);
  assert.deepEqual(telemetry.computeSparklineSeries(events).speedHistory, [60, 54.2]);
  assert.equal(session.requestCount, 3);
});

test('a short streaming sample cannot displace a reliable whole-request measurement', () => {
  const speed = telemetry.summarizeRequestSpeed([
    row('steady', { durationMs: 3000, tpsMode: 'whole' }),
    row('brief', { streamingMs: 500, tpsDurationMs: 500, tpsMode: 'stream' }),
  ]);
  assert.equal(speed.avgTps, 40);
  assert.equal(speed.peakTps, 40);
});

test('invalid quota readings cannot masquerade as empty or full buckets, including the TSV fallback', () => {
  const parse = (buckets) => telemetry.parseAgyUsageJson({ command: { data: { groups: [{ name: 'Gemini', buckets }] } } }, now);
  for (const value of [-1, 1.2, NaN, Infinity]) {
    assert.equal(parse([{ id: 'gemini-weekly', remaining_fraction: value }]), null);
  }
  const valid = parse([{ id: 'gemini-5h', remaining_fraction: 0 }, { id: 'weekly', remaining_fraction: 1 }]);
  assert.equal(valid.primary5h.remainingFraction, 0);
  assert.equal(valid.primary7d.remainingFraction, 1);
  assert.equal(valid.primary7d.resetTime, null);
  const tsv = (pct) => telemetry.parseAgyUsageJson({ response: 'Gemini Models\tWeekly Limit Remaining\t' + pct }, now);
  for (const invalid of ['150%', '-1%', 'N/A', '5%0%', '']) assert.equal(tsv(invalid), null);
  assert.equal(tsv('0%').primary7d.remainingFraction, 0);
  assert.equal(tsv('100%').primary7d.remainingFraction, 1);
});

test('TSV and structured weekly quotas report the same pace and reject malformed reset timestamps', () => {
  const quota = telemetry.parseAgyUsageJson({ response:
    'Gemini Models\tFive Hour Limit Remaining\t10%\tinvalid\nGemini Models\tWeekly Limit Remaining\t64.5%\t2026-12-25T00:00:00Z',
  }, now);
  assert.equal(quota.primary7d.paceExpectedFraction, .5);
  assert.equal(quota.primary7d.remainingFraction, .645);
  assert.equal(quota.primary5h.resetTime, null);
});

function database(t) {
  const dir = makeTempDir('oasis-counts-');
  const db = new store.OasisDb({ dbPath: join(dir, 'oasis.db') });
  t.after(() => { db.close(); rmTempDir(dir); });
  return db;
}

test('request counts survive a SQLite round trip above 32 bits and never become negative', (t) => {
  const db = database(t);
  db.upsertRequestEvents([row('large', { inputTokens: 3_500_000_000, cacheReadTokens: 5_000_000_000,
    outputTokens: -40, responseTokens: NaN, thinkingTokens: Infinity })]);
  const [saved] = db.queryRequestEvents();
  assert.equal(saved.inputTokens, 3_500_000_000);
  assert.equal(saved.cacheReadTokens, 5_000_000_000);
  assert.equal(saved.outputTokens, 0);
  assert.equal(saved.thinkingTokens, 0);
  assert.equal(saved.responseTokens, 0);
  assert.equal(db.queryUsageGroups(0, now)[0].cacheReadTokens, saved.cacheReadTokens);
});

test('re-scanning requests retains explicit costs and picks up newly identified execution roles', (t) => {
  const db = database(t);
  const initial = [row('free', { costUsd: 0 }), row('known', { costUsd: .14 }), row('routed', { model: 'Orchestrator (Neon)' })];
  db.upsertRequestEvents(initial);
  db.upsertRequestEvents([row('free'), row('known'), { ...initial[2], role: 'execution' }]);
  const expected = telemetry.buildUsageSummary([initial[0], initial[1], { ...initial[2], role: 'execution' }], { nowMs: now });
  const usage = telemetry.summarizeUsageGroups(db.queryUsageGroups(0, now));
  assert.equal(usage.totalRequests, 3);
  assert.equal(usage.totalCostUsd, expected.totalCostUsd);
  db.upsertRequestEvents([row('known', { costUsd: 0 })]);
  assert.equal(db.queryRequestEvents().find((e) => e.id === 'known').costUsd, 0);
});

test('historical model aliases aggregate with the decoded name without false routing alerts', () => {
  const name = 'Gemini 4 Neon (XHigh)';
  const alias = 'word/MODEL_PLACEHOLDER_M535';
  const events = [
    row('a', { model: alias, responseModel: alias }),
    row('b', { model: name, responseModel: name }),
    row('c', { model: name, responseModel: 'Gemini 4 Carbon (High)' }),
  ];
  assert.deepEqual(telemetry.modelIdentity(alias), { id: 'gemini-4-neon', effort: 'xhigh' });
  const usage = telemetry.buildUsageSummary(events, { nowMs: now });
  assert.equal(usage.byModel.length, 1);
  assert.equal(usage.byModel[0].requests, 3);
  assert.equal(usage.unpricedRequests, 0);
  assert.deepEqual(Array.from(telemetry.annotateModelRoutingSwitches(events).keys()), ['c']);
});

test('a reset hides only expired quota windows while still scheduling a refresh', () => {
  const fetched = Date.now() - 10_000;
  const expired = new Date(fetched + 1000).toISOString();
  const valid = new Date(fetched + 86_400_000).toISOString();
  const sample = (id, remaining, reset) => ({ id, remaining_fraction: remaining, reset_time: reset });
  const parse = (buckets) => telemetry.parseAgyUsageJson({ command: { data: { groups: [{ name: 'Gemini', buckets }] } } }, fetched);
  const cached = (official) => new telemetry.OfficialQuotaService({
    db: { listQuotaSnapshots: () => [{ accountEmail: '__official__', official }] },
    env: {}, binaryPath: null, lsQuotaFetcher: null, cooldownMs: 3_600_000,
  });
  const short = sample('5h', .2, expired);
  const week = sample('weekly', .7, valid);
  const service = cached(parse([short, week]));
  const quota = service.getLatest();
  assert.ok(quota);
  assert.equal(quota.primary5h, null);
  assert.equal(quota.primary7d.remainingFraction, .7);
  assert.deepEqual(quota.groups[0].buckets.map((b) => b.id), ['weekly']);
  assert.equal(service.shouldRefreshOnFocus(), true);
  quota.groups[0].buckets.length = 0;
  assert.equal(service.getLatest().groups[0].buckets.length, 1);
  assert.equal(cached(parse([short])).getLatest(), null);
  assert.equal(cached(parse([week])).shouldRefreshOnFocus(), false);
  assert.equal(cached({ fetchedAt: fetched, groups: 'invalid' }).getLatest(), null);
  assert.equal(cached({ fetchedAt: fetched }).shouldRefreshOnFocus(), true);
  assert.equal(cached({ fetchedAt: fetched, isInformational: true, summaryText: 'Team' }).getLatest().summaryText, 'Team');
});
