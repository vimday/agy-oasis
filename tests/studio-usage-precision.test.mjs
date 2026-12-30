import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [studio, insights, usage, format] = await Promise.all([
  loadStudio(), loadWorkspaceModule('studio-ui', 'components/UsageInsightsDeck'),
  loadWorkspaceModule('studio-ui', 'components/usage-data'), loadWorkspaceModule('protocol', 'formatters'),
]);
const base = {
  model: 'Neon', responseModel: 'neon', requestedModel: 'neon', source: 'app', modelEnum: 1535,
  inputTokens: 600, outputTokens: 100, cacheReadTokens: 300, costUsd: 0.1, ttftMs: 500, tps: 25, anomalies: [],
};
const request = (i, changes = {}) => ({ ...base, ts: 1700000000000 + i, id: 'req-' + i, ...changes });

test('only response fields identify backends, and enum labels cannot split a numeric identity', () => {
  const same = request(1, { modelEnumName: 'MODEL_PLACEHOLDER_M535' });
  const noResponse = request(2, { responseModel: ' ' });
  const { entries, swaps } = insights.summarizeExactModels([request(0), same, noResponse]);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].requests, 2);
  assert.equal(entries[0].enumTag, 'M535');
  assert.equal(entries[1].backendId, '');
  assert.equal(entries[1].requestedId, 'neon');
  assert.deepEqual(swaps, []);
  assert.equal(usage.backendKeyOf(same), usage.backendKeyOf(request(3, { responseModelFull: '  ' })));
  assert.notEqual(usage.backendKeyOf(same), usage.backendKeyOf(request(4, { modelEnum: 1536 })));
  for (const responseModelFull of ['v2', 'agent-2', 'neon-v1']) {
    assert.equal(insights.resolveExactModelId({ ...base, responseModelFull }).isVariant, false);
  }
});

test('a row click, KPI, trend, list and both downloads agree while typed search stays fuzzy', async t => {
  const restore = installDocument();
  const root = new TestElement('div');
  t.after(() => { studio.render(null, root); restore(); });
  const requests = Array.from({ length: 21 }, (_, i) => request(i, i < 17 ? {}
    : i === 20 ? { modelEnum: 1536 } : { responseModelFull: 'neon-control' }));
  const snapshot = { ...studio.createDefaultSnapshot(), language: 'en', requests };
  studio.render(studio.h(studio.OasisApp, { layoutMode: 'full', initialSection: 'stats', externalSnapshot: snapshot, transport: {} }), root);
  const byClass = name => root.all(el => (el.getAttribute('class') ?? '').split(' ').includes(name));
  const rows = () => byClass('oasis-matrix-row');
  assert.equal(rows().length, 3);
  await rows()[0].fire('click');
  assert.equal(rows().length, 1);
  assert.equal(rows()[0].getAttribute('aria-pressed'), 'true');
  assert.match(byClass('oasis-kpi-sub')[0].textContent, /^17\b/);
  assert.match(byClass('oasis-trend-meta')[0].textContent, /17/);
  assert.equal(byClass('oasis-request-row').length, 17);
  const exported = [];
  t.mock.method(URL, 'createObjectURL', blob => { exported.push(blob); return 'blob:mock'; });
  const buttons = byClass('oasis-export')[0].all(el => el.tagName === 'button');
  for (const button of buttons) await button.fire('click');
  const ids = requests.slice(0, 17).reverse().map(r => r.id);
  assert.deepEqual((await exported[0].text()).split('\r\n').slice(1).map(line => line.split(',')[0]), ids);
  assert.deepEqual(JSON.parse(await exported[1].text()).map(row => row.id), ids);
  await rows()[0].fire('click');
  assert.equal(rows().length, 3);
  const search = byClass('oasis-query')[0].all(el => el.tagName === 'input')[0];
  search.value = 'NEON';
  await search.fire('input');
  assert.equal(rows().length, 3);
  assert.ok(rows().every(row => row.getAttribute('aria-pressed') === 'false'));
  await rows()[2].fire('click');
  assert.equal(byClass('oasis-request-row').length, 1);
  await rows()[0].fire('click');
  assert.equal(search.value, 'NEON');
});

test('compact priced totals retain the currency, missing price and lower bound semantics', () => {
  assert.equal(format.formatCurrency(1999.99, 'USD', undefined, true), '$1.99K');
  assert.equal(format.formatCurrency(1140, 'USD', undefined, true), '$1.14K');
  assert.equal(format.formatCurrency(2300, 'USD', undefined, true), '$2.3K');
  assert.equal(format.formatCurrency(4600, 'USD', undefined, true), '$4.6K');
  assert.equal(format.formatCurrency(1140000, 'USD', undefined, true), '$1.14M');
  assert.equal(format.formatCurrency(1999.99), '$1999.99');
  assert.equal(format.formatCurrency(123, 'VND', { VND: 25000 }, true), '₫3.07M');
  assert.equal(format.formatUsageCost('$1.99K', 2, 1), '≥ $1.99K');
  assert.equal(format.formatUsageCost('$1.99K', 2, 2), '—');
});

test('whitespace-only metadata stays unconfirmed and enum-only routing shifts are detected', () => {
  const blank = { ...base, responseModel: ' ', requestedModel: ' ', modelEnum: undefined, modelEnumName: '  ' };
  assert.equal(insights.summarizeExactModels([blank]).entries[0].hasExactMeta, false);
  const preserved = insights.summarizeExactModels([
    request(0, { modelEnumName: 'MODEL_PLACEHOLDER_M535' }),
    request(1, { modelEnumName: '   ' }),
  ]);
  assert.equal(preserved.entries[0].enumTag, 'M535');
  const enumSwap = insights.summarizeExactModels([
    request(0, { model: 'Gemini Hydrogen (High)', responseModel: 'gemini-4-hydrogen', modelEnum: 1525 }),
    request(1, { model: 'Gemini Hydrogen (High)', responseModel: 'gemini-4-hydrogen', modelEnum: 1530 }),
  ]);
  assert.equal(enumSwap.swaps.length, 1);
  assert.deepEqual(enumSwap.swaps[0].enums.sort(), ['#1525', '#1530']);
});

test('copy acknowledges only a completed write and reports rejection or unavailable clipboard', async t => {
  const restore = installDocument();
  const root = new TestElement('div');
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  t.after(() => {
    studio.render(null, root); restore();
    if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
    else delete navigator.clipboard;
  });
  const snapshot = { ...studio.createDefaultSnapshot(), language: 'en', requests: [request(0)] };
  studio.render(studio.h(studio.OasisApp, { layoutMode: 'full', initialSection: 'stats', externalSnapshot: snapshot, transport: {} }), root);
  const copy = () => root.by('aria-label', 'Copy neon').fire('click');
  const toast = () => root.all(el => el.getAttribute('class')?.includes('oasis-toast-bar'))[0]?.textContent ?? '';
  const pending = Promise.withResolvers();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: value => { assert.equal(value, 'neon'); return pending.promise; },
  } });
  await copy();
  assert.doesNotMatch(toast(), /Copied/);
  pending.resolve();
  await new Promise(setImmediate);
  assert.match(toast(), /Copied.*neon/);
  navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
  await copy();
  assert.match(toast(), /Copy failed/);
  delete navigator.clipboard;
  await copy();
  assert.match(toast(), /Copy failed/);
});
