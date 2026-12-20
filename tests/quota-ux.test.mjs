import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { weeklyPaceSummary } = await loadWorkspaceModule('telemetry', 'quota-burn');
const { quotaView } = await loadWorkspaceModule('studio-ui', 'components/QuotaCard');
const { createDefaultSnapshot, createOasisI18n, h, render, OasisApp } = await loadStudio();
const hour = 3_600_000;

function quotaAt(now, weekly = .675) {
  const reset = now + 84 * hour;
  const pace = weeklyPaceSummary({ window: 'weekly', remainingFraction: weekly, resetTimeMs: reset }, now);
  return {
    ...createDefaultSnapshot().quota, accountLabel: 'Demo', updatedAt: now,
    fiveHourRemaining: .72, sevenDayRemaining: weekly, sevenDayPaceExpected: pace?.expectedRemainingFraction ?? null,
    buckets: [
      { id: 'short', group: 'Gemini', window: '5h', remainingFraction: .72, resetTime: new Date(now + hour).toISOString() },
      { id: 'long', group: 'Gemini', window: '7d', remainingFraction: weekly, resetTime: new Date(reset).toISOString() },
    ],
  };
}

test('weekly comparison uses the remaining target when sampled and reports percentage points', () => {
  const now = Date.now();
  for (const [value, points] of [[.675, 17.5], [.498, -.2], [.5005, .1], [.5, 0], [0, -50], [1, 50]]) {
    const quota = quotaAt(now, value);
    assert.deepEqual(quotaView(quota, now).pace, { expected: .5, points });
    assert.deepEqual(quotaView(quota, now + 24 * hour).pace, { expected: .5, points });
  }
});

test('missing, malformed and out-of-range data cannot produce an invented pace', () => {
  const now = Date.now();
  for (const value of [null, NaN, Infinity, -1, 1.2]) {
    const invalid = quotaView(quotaAt(now, value), now);
    assert.equal(invalid.week.value, null);
    assert.equal(invalid.pace, null);
    assert.equal(invalid.extra.length, 0);
    assert.equal(quotaView({ ...quotaAt(now), sevenDayPaceExpected: value }, now).pace, null);
  }
  const quota = quotaAt(now);
  quota.buckets[1].resetTime = 'unparseable';
  assert.equal(quotaView(quota, now).pace, null);
  assert.equal(quotaView({ ...quota, buckets: [] }, now).pace, null);
});

test('at reset, equal balances in other plans cannot replace the expired primary bucket', () => {
  const now = Date.now();
  const quota = quotaAt(now);
  quota.buckets[1].window = 'weekly';
  const other = { ...quota.buckets[1], group: 'Claude', resetTime: new Date(now + 100 * hour).toISOString() };
  quota.buckets.unshift(other);
  const before = quotaView(quota, now + 84 * hour - 1);
  assert.equal(before.five.value, null);
  assert.equal(before.week.value, .675);
  const after = quotaView(quota, now + 84 * hour);
  assert.equal(after.week.value, null);
  assert.equal(after.pace, null);
  assert.deepEqual(after.extra, [other]);
  assert.deepEqual(quotaView(quota, now + 100 * hour).extra, []);
});

function mount(t, quota, transport = {}) {
  const restore = installDocument();
  const root = new TestElement('div');
  const externalSnapshot = { ...createDefaultSnapshot(), language: 'en', quota };
  t.after(() => { render(null, root); restore(); });
  render(h(OasisApp, { layoutMode: 'full', initialSection: 'live', externalSnapshot, transport }), root);
  return root.by('class', 'oasis-card oasis-quota');
}

test('the two local reset times include dates, exact instants and full timezone detail', (t) => {
  const quota = quotaAt(Date.now());
  const card = mount(t, quota);
  const times = card.all((node) => node.tagName === 'time');
  assert.equal(times.length, 2);
  const short = new Intl.DateTimeFormat('en', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const full = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'long' });
  for (const [i, el] of times.entries()) {
    const date = new Date(quota.buckets[i].resetTime);
    assert.equal(el.getAttribute('dateTime'), date.toISOString());
    assert.ok(el.textContent.includes(short.format(date)));
    assert.ok(el.getAttribute('aria-label').includes(full.format(date)));
  }
  assert.match(card.textContent, /67\.5%/);
  assert.match(card.by('class', 'oasis-pace').textContent, /50%.*17\.5 pp above pace/);
});

test('refresh keeps a newer reading and accepts a fresh one, including a true zero', async (t) => {
  const now = Date.now();
  let next = quotaAt(now - hour, .35);
  const card = mount(t, quotaAt(now), {
    refreshQuota: async () => ({ ok: true }),
    getSnapshot: async () => ({ quota: next }),
  });
  const refresh = card.by('aria-label', createOasisI18n('en').tOasis('oasis.popover.refreshQuota'));
  await refresh.fire('click');
  assert.match(card.textContent, /67\.5%/);
  next = quotaAt(now + 1, 0);
  await refresh.fire('click');
  assert.match(card.by('class', 'oasis-pace').textContent, /50 pp below pace/);
  assert.ok(card.all((node) => node.tagName === 'strong').some((el) => el.textContent === '0%'));
});

test('a pending refresh cannot duplicate the request or repaint after leaving Overview', async (t) => {
  const restore = installDocument();
  const root = new TestElement('div');
  t.after(() => { render(null, root); restore(); });
  let resolveRefresh;
  let reads = 0;
  let refreshes = 0;
  const transport = {
    refreshQuota: () => { refreshes++; return new Promise((resolve) => { resolveRefresh = resolve; }); },
    getSnapshot: async () => { reads++; return { quota: quotaAt(Date.now()) }; },
  };
  const externalSnapshot = { ...createDefaultSnapshot(), language: 'en', quota: quotaAt(Date.now()) };
  render(h(OasisApp, { layoutMode: 'full', initialSection: 'live', externalSnapshot, transport }), root);
  const refresh = root.by('aria-label', createOasisI18n('en').tOasis('oasis.popover.refreshQuota'));
  await refresh.fire('click');
  await refresh.fire('click');
  assert.equal(refreshes, 1);
  render(null, root);
  resolveRefresh({ ok: true });
  await new Promise(setImmediate);
  assert.equal(reads, 0);
});
