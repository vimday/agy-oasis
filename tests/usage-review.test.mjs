import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { h, render, OasisApp, createDefaultSnapshot, createOasisI18n } = await loadStudio();
const { serializeRequests, rankRequests, downloadRequests, localDateKey } = await loadWorkspaceModule('studio-ui', 'components/usage-data');
const { localDayUsage } = await loadWorkspaceModule('studio-ui', 'components/recap');
const en = createOasisI18n('en');
const request = (index, patch = {}) => ({
  id: 'req-' + index, model: 'model-' + index, ts: 1_700_000_000_000 + index * 1000,
  inputTokens: 50, cacheReadTokens: 50, outputTokens: 50, costUsd: 1 / (index + 1),
  tps: 100 - index, ttftMs: 300 + index, source: 'app', anomalies: [], ...patch,
});

function mount(t, requests, patch = {}) {
  const restore = installDocument();
  const root = new TestElement('div');
  const externalSnapshot = { ...createDefaultSnapshot(), requests, language: 'en', ...patch };
  render(h(OasisApp, { layoutMode: 'full', initialSection: 'stats', externalSnapshot, transport: {} }), root);
  t.after(() => { render(null, root); restore(); });
  return root;
}

const sorted = async (root, key) => {
  const field = root.by('aria-label', en.tOasis('oasis.usage.sortBy'));
  field.value = key;
  await field.fire('change');
};
const button = (root, key) => root.all((el) => el.tagName === 'button' && el.textContent === en.tOasis(key))[0];

test('charts retain their time axis after ranking and inspect finds the correct ranked page', async (t) => {
  const rows = Array.from({ length: 46 }, (_, i) => request(i));
  const root = mount(t, rows);
  const slider = root.by('role', 'slider');
  assert.match(slider.getAttribute('aria-valuetext'), /model-45 /);
  await sorted(root, 'cost');
  assert.match(root.by('class', 'oasis-request-row').textContent, /model-0/);
  assert.match(slider.getAttribute('aria-valuetext'), /model-45 /);
  await slider.fire('keydown', { key: 'Enter' });
  assert.match(root.by('class', 'oasis-item-detail oasis-col').textContent, /req-45/);
  await slider.fire('keydown', { key: 'Home' });
  assert.match(slider.getAttribute('aria-valuetext'), /model-14 /);
  await sorted(root, 'ttft');
  assert.match(root.by('class', 'oasis-request-row').textContent, /model-45.*TTFT/);
  assert.match(slider.getAttribute('aria-valuetext'), /model-14 /);
  await slider.fire('keydown', { key: 'Enter' });
  assert.match(root.by('class', 'oasis-item-detail oasis-col').textContent, /req-14/);
});

test('model, anomaly and source filters compose and export all matching pages in ranked order', async (t) => {
  const requests = Array.from({ length: 25 }, (_, i) => request(i, {
    modelId: i === 23 ? 'other' : 'neon', model: 'Gemini Neon', source: i === 24 ? 'app' : 'cli',
    anomalies: i === 22 ? [] : ['model-switch'],
  }));
  const todayUsage = localDayUsage({ requests }, localDateKey(new Date(requests[0].ts)));
  const root = mount(t, requests, { todayUsage });
  await sorted(root, 'tps');
  const cli = root.all((el) => el.tagName === 'button' && el.textContent === 'CLI')[0];
  const anomaly = button(root, 'oasis.dashboard.anomalies');
  await cli.fire('click');
  await anomaly.fire('click');
  await root.by('data-model', 'neon').fire('click');
  assert.equal(cli.getAttribute('aria-pressed'), 'true');
  assert.equal(anomaly.getAttribute('aria-pressed'), 'true');
  assert.equal(root.by('aria-label', en.tOasis('oasis.usage.sortBy')).value, 'tps');
  assert.equal(root.all((el) => el.getAttribute('class') === 'oasis-request-row').length, 20);
  assert.equal(root.by('class', 'oasis-export').firstChild.textContent, en.tOasis('oasis.usage.exportCount', { n: 22 }));
  await button(root, 'oasis.action.next').fire('click');
  assert.equal(root.all((el) => el.getAttribute('class') === 'oasis-request-row').length, 2);
  const blobs = [];
  t.mock.method(URL, 'createObjectURL', (blob) => { blobs.push(blob); return 'blob:sample'; });
  await button(root, 'oasis.usage.exportJson').fire('click');
  const rows = JSON.parse(await blobs[0].text());
  assert.deepEqual(rows.map((row) => row.id), requests.slice(0, 22).map((r) => r.id));
  assert.equal(rows[0].totalTokens, 150);
  await button(root, 'oasis.studio.clearFilters').fire('click');
  assert.equal(root.by('aria-label', en.tOasis('oasis.usage.sortBy')).value, 'tps');
  assert.equal(root.by('class', 'oasis-export').firstChild.textContent, en.tOasis('oasis.usage.exportCount', { n: 25 }));
});

test('unknown measurements sort last and remain missing in both export formats, unlike a measured zero cost', () => {
  const rows = [
    request(4, { costUsd: 0, costKnown: false, tps: 0, ttftMs: 0 }),
    request(3, { costUsd: Number.NaN, tps: Infinity, ttftMs: Infinity }),
    request(2, { costUsd: 0 }), request(1, { costUsd: 0.39 }),
  ];
  const ranked = rankRequests(rows, 'cost');
  assert.deepEqual(ranked.map((r) => r.id), ['req-1', 'req-2', 'req-4', 'req-3']);
  assert.equal(rankRequests(rows, 'tps')[0].id, 'req-1');
  assert.equal(rankRequests(rows, 'ttft')[0].id, 'req-2');
  assert.equal(rows[0].id, 'req-4');
  const json = JSON.parse(serializeRequests(ranked, 'json'));
  assert.equal(json[1].costUsd, 0);
  assert.ok(json[1].costKnown);
  for (const row of json.slice(2)) {
    assert.equal(row.costKnown, false);
    assert.equal(row.costUsd, null);
    assert.equal(row.tps, null);
    assert.equal(row.ttftMs, null);
  }
  const lines = serializeRequests(ranked, 'csv').split('\r\n');
  assert.match(lines[2], /,0,true,$/);
  assert.match(lines[3], /,150,,,,false,$/);
  assert.match(lines[4], /,150,,,,false,$/);
  const day = localDayUsage({ requests: rows }, localDateKey(new Date(rows[0].ts)));
  assert.equal(day.totalCostUsd, 0.39);
  assert.equal(day.unpricedRequests, 2);
});

test('spreadsheet cells preserve quoting and human-readable IDs without activating formulas', () => {
  const rows = [request(1, { id: '=3+5', model: '  @test,"镜像"\n新一行', conversationId: '+001', anomalies: ['cache-drop', 'compaction'] })];
  const csv = serializeRequests(rows, 'csv');
  assert.ok(csv.includes("\r\n'=3+5,"));
  assert.ok(csv.includes("\"'  @test,\"\"镜像\"\"\n新一行\""));
  assert.ok(csv.includes(",'+001,"));
  assert.ok(csv.endsWith(',cache-drop;compaction'));
  const [row] = JSON.parse(serializeRequests(rows, 'json'));
  assert.equal(row.id, rows[0].id);
  assert.equal(row.model, rows[0].model);
  assert.deepEqual(row.anomalies, rows[0].anomalies);
  assert.equal(localDateKey(new Date(2026, 1, 4, 0, 10)), '2026-02-04');
});

test('a failed download cleans up the temporary link and reports an error in the explorer', async (t) => {
  const rows = [request(7)];
  const root = mount(t, rows);
  const createElement = document.createElement;
  t.mock.method(document, 'createElement', (tag) => {
    const node = createElement(tag);
    if (tag === 'a') node.click = () => { throw Error('downloads disabled'); };
    return node;
  });
  assert.throws(() => downloadRequests(rows, 'csv'), /downloads disabled/);
  assert.equal(document.body.childNodes.length, 0);
  await button(root, 'oasis.usage.exportCsv').fire('click');
  assert.equal(root.by('role', 'alert').textContent, en.tOasis('oasis.atelier.exportFailed'));
});
