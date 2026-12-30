import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const studio = await loadStudio();
const { createDefaultSnapshot, STUDIO_DESTINATIONS, findPages, h, render, OasisApp } = studio;
function translator(lang) {
  const i18n = studio.createOasisI18n(lang);
  return (key) => i18n.tOasis(key);
}
const tEn = translator('en');

function request(model, ts) {
  return { id: model, model, ts, source: 'app', inputTokens: 100, cacheReadTokens: 300,
    outputTokens: 20, costUsd: 0.2, anomalies: [], tps: 43, ttftMs: 250 };
}

test('each destination is addressable by its localized title and its old links', () => {
  const ids = STUDIO_DESTINATIONS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const lang of studio.SUPPORTED_LOCALES) {
    const t = translator(lang);
    for (const { id, labelKey } of STUDIO_DESTINATIONS) {
      const title = t(labelKey);
      assert.notEqual(title, labelKey);
      assert.ok(findPages(title, t).some((p) => p.id === id), lang + ' ' + title);
    }
  }
  for (const [query, id] of Object.entries({ 代理: 'proxy', 钢琴: 'stage', 日报: 'stats', 'theme css': 'atelier', webdav: 'sync' })) {
    assert.deepEqual(findPages(query, tEn).map((p) => p.id), [id]);
  }
  for (const [link, dest] of Object.entries({ dashboard: 'stats', sensory: 'stage', power: 'general', more: 'general', companion: 'live', unknown: 'live' })) {
    assert.equal(studio.resolvePage(link), dest);
  }
});

test('no fake quota or streak while offline and a color choice never opts into host theming', () => {
  const s = createDefaultSnapshot();
  assert.equal(s.quota.fiveHourRemaining, null);
  assert.equal(s.quota.sevenDayRemaining, null);
  assert.equal(s.chronometer.streakDays, 0);
  assert.ok(studio.CURRENCIES.includes('TRY'));
  assert.ok(!studio.CURRENCIES.includes('RUB'));
  assert.equal(studio.presetPatch('spacewalk').applyToHost, undefined);
});

test('daily recap uses all-day totals, or local dates on legacy snapshots, excluding idle sessions', () => {
  const now = new Date(2026, 7, 18, 0, 1);
  const s = createDefaultSnapshot();
  s.sessions = [{ title: 'Inactive', source: 'app', orbState: 'idle' }];
  s.requests = [request('Today', +now), request('Yesterday', +now - 120000)];
  const legacy = studio.studioRecap(s, now);
  assert.match(legacy, /Today/);
  assert.doesNotMatch(legacy, /Yesterday|Inactive/);
  assert.match(legacy, /75(\.0)?%/);
  s.todayUsage = { totalRequests: 421, totalInputTokens: 42100, totalCacheReadTokens: 0, totalOutputTokens: 42,
    totalCostUsd: 0.5, byModel: [{ key: 'FullDay', inputTokens: 42100, cacheReadTokens: 0, outputTokens: 42, requests: 421, costUsd: 0.5 }] };
  const complete = studio.studioRecap(s, now);
  assert.match(complete, /FullDay/);
  assert.match(complete, /421/);
  assert.doesNotMatch(complete, /Yesterday/);
});

function mount(t, initialSection, transport = {}, snapshot = {}) {
  const root = new TestElement('div');
  const externalSnapshot = { ...createDefaultSnapshot(), language: 'en', hostAppearance: { isDark: true }, ...snapshot };
  render(h(OasisApp, { layoutMode: 'full', initialSection, transport, externalSnapshot }), root);
  t.after(() => render(null, root));
  return root;
}

test('mounted Studio respects IME, navigates by search and exposes one recap, with paged newest-first requests', async (t) => {
  const restore = installDocument();
  const requests = Array.from({ length: 21 }, (_, i) => request('Model-' + (100 + i), Date.now() + i));
  const root = mount(t, 'general', {}, { requests });
  t.after(restore);
  const search = root.by('role', 'combobox');
  search.value = '日报';
  await search.fire('input');
  await search.fire('keydown', { key: 'Enter', isComposing: true });
  assert.ok(root.by('data-section', 'general'));
  await search.fire('keydown', { key: 'Enter' });
  const stats = root.by('data-section', 'stats');
  assert.ok(stats, root.textContent.slice(0, 230));
  assert.equal(search.value, '');
  assert.equal(stats.all((el) => el.tagName === 'h3' && el.textContent === tEn('oasis.global.recapTitle')).length, 1);
  assert.match(stats.textContent, /Model-120/);
  assert.doesNotMatch(stats.textContent, /Model-100/);
  await stats.all((el) => el.tagName === 'button' && el.textContent === tEn('oasis.action.next'))[0].fire('click');
  assert.match(stats.textContent, /Model-100/);
  assert.doesNotMatch(stats.textContent, /Model-120/);
  await root.by('data-page', 'live').fire('click');
  assert.ok(root.by('data-section', 'live'));
  assert.ok(!root.textContent.includes(tEn('oasis.global.recapTitle')));
  await root.by('data-page', 'more').fire('click');
  assert.ok(root.by('data-section', 'general'));
});

test('two mounted Studios route edits to their own transports without replacing the default transport', async (t) => {
  const restore = installDocument();
  const initial = studio.getStudioTransport();
  const calls = [];
  const first = mount(t, 'power', { setCurrency: async (c) => calls.push('first ' + c) });
  const second = mount(t, 'power', { setCurrency: async (c) => calls.push('second ' + c) });
  t.after(restore);
  for (const root of [first, second]) {
    const currency = root.all((el) => el.tagName === 'select' && el.value === 'USD')[0];
    currency.value = 'CNY';
    await currency.fire('change');
    assert.equal(currency.value, 'CNY');
  }
  assert.deepEqual(calls, ['first CNY', 'second CNY']);
  assert.equal(studio.getStudioTransport(), initial);
});

test('switching pages immediately flushes the last theme slider input once and does not open the CSS editor', async (t) => {
  const restore = installDocument();
  const writes = [];
  const root = mount(t, 'atelier', { updateTheme: async (patch) => writes.push(patch) });
  t.after(restore);
  const hue = root.by('class', 'oasis-hue-range');
  for (const value of ['192', '214', '252']) {
    hue.value = value;
    await hue.fire('input');
  }
  assert.deepEqual(writes, []);
  await root.by('data-page', 'general').fire('click');
  assert.equal(writes.length, 1);
  const { resolvePreviewSeed } = await loadWorkspaceModule('studio-ui', 'host-theme-detect');
  const theme = createDefaultSnapshot().theme;
  const before = resolvePreviewSeed(theme, true);
  const saved = resolvePreviewSeed({ ...theme, ...writes[0] }, true);
  assert.deepEqual(saved, { ...before, accentHue: 252 });
  assert.equal(writes[0].applyToHost, undefined);
});

test('tool filter is offered only for tool events and its value survives a failed save', async (t) => {
  const restore = installDocument();
  const saved = [];
  const root = mount(t, 'rules', { saveRules: async (rules) => { saved.push(rules); return { ok: false }; } });
  t.after(restore);
  const filter = () => root.by('aria-label', tEn('oasis.atelier.toolRegexPlaceholder'));
  const hook = root.by('aria-label', tEn('oasis.atelier.hookEventAria'));
  const add = root.all((el) => el.tagName === 'button' && el.textContent === tEn('oasis.atelier.addRule'))[0];
  assert.equal(filter(), undefined);
  hook.value = 'PostToolUse';
  await hook.fire('change');
  filter().value = 'read_*|grep';
  await filter().fire('input');
  await add.fire('click');
  assert.equal(filter().value, 'read_*|grep');
  assert.equal(saved[0][0].matchTool, 'read_*|grep');
  hook.value = 'Stop';
  await hook.fire('change');
  await add.fire('click');
  assert.equal('matchTool' in saved[1][0], false);
});

test('all Studio destinations can be opened in sequence with no real host', async (t) => {
  const restore = installDocument();
  const root = mount(t, 'general', {
    listOfficeFiles: async () => ({ ok: true, files: [] }),
    getDiagnostics: async () => ({ events: [], gauges: {}, capacity: 50, uptimeSec: 0 }),
  });
  t.after(restore);
  for (const { id } of STUDIO_DESTINATIONS) {
    await root.by('data-page', id).fire('click');
    const main = root.by('data-section', id);
    assert.ok(main?.textContent.length > 0, id);
    assert.equal(root.all((el) => el.getAttribute('role') === 'combobox').length, 1);
    assert.ok(!main.textContent.includes('oasis.'), id);
  }
});

test('all 42 Studio previews match native RPC theme compilation in light and dark hosts', async () => {
  const [{ createStageRpcTransport }, { resolvePreviewTokens }, engine, protocol] = await Promise.all([
    loadWorkspaceModule('stage-ui', 'modules/stage-rpc-transport'),
    loadWorkspaceModule('studio-ui', 'host-theme-detect'),
    loadWorkspaceModule('theme-engine'),
    loadWorkspaceModule('protocol', 'browser'),
  ]);
  const transport = createStageRpcTransport({ bridge: { rpc: async (_, patch) => patch.theme } });
  const initial = protocol.createDefaultOasisConfig('zen').theme;
  assert.equal(engine.THEME_PRESET_IDS.length, 42);
  for (const preset of engine.THEME_PRESET_IDS) {
    for (const systemMode of ['light', 'dark']) {
      for (const auto of [false, true]) {
        const patch = studio.presetPatch(preset);
        if (auto) patch.mode = 'auto';
        const native = await transport.updateTheme(patch);
        assert.equal(native.applyToHost, undefined);
        const params = { ...initial.params, ...native.params };
        assert.equal(params.stepDeltaL, engine.PRESET_SEEDS[preset].stepDeltaL);
        const config = { ...initial, ...native, params };
        const expected = engine.compileFromThemeConfig(config, { systemMode }).tokens;
        const preview = resolvePreviewTokens(patch, systemMode === 'dark');
        assert.deepEqual(preview.surfaces, expected.surfaces, preset + '/' + systemMode);
        assert.deepEqual(preview.accent, expected.accent);
        assert.deepEqual(preview.inks, expected.inks);
      }
    }
  }
});

test('a scene already in use cannot reset custom sound or piano settings on a repeated click', async (t) => {
  const restore = installDocument();
  const changes = [];
  const root = mount(t, 'stage', { setScene: async (scene) => changes.push(scene) });
  t.after(restore);
  const group = root.by('aria-label', tEn('oasis.scene'));
  const buttons = group.all((el) => el.tagName === 'button');
  // Default snapshot starts in 'studio' (buttons[1]); clicking it is a no-op, transitioning to 'zen' (buttons[0]) fires once.
  assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');
  await buttons[1].fire('click');
  await buttons[0].fire('click');
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'true');
  await buttons[0].fire('click');
  assert.deepEqual(changes, ['zen']);
});

test('a silent EventSource falls back to one poll at a time and ignores late snapshots on disposal', async (t) => {
  const { subscribeStudioStream } = await loadWorkspaceModule('studio-ui', 'api-client');
  const original = { window: globalThis.window, EventSource: globalThis.EventSource };
  const restore = installDocument();
  t.after(() => {
    restore();
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  let stream;
  let reads = 0;
  let finish;
  const responses = [];
  globalThis.EventSource = class {
    constructor() { stream = this; }
    close() { this.closed = true; }
  };
  globalThis.window = { location: { protocol: 'https:' }, sidecar: {
    fetch: () => { reads++; return new Promise((resolve) => { finish = resolve; }); },
  } };
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const unsubscribe = subscribeStudioStream((patch) => responses.push(patch));
  assert.equal(reads, 0);
  t.mock.timers.tick(3500);
  assert.ok(stream.closed);
  assert.equal(reads, 1);
  t.mock.timers.tick(6000);
  assert.equal(reads, 1);
  unsubscribe();
  finish({ ok: true, json: async () => ({ scene: 'stage' }) });
  stream.onmessage({ data: JSON.stringify({ payload: { scene: 'studio' } }) });
  await new Promise(setImmediate);
  t.mock.timers.tick(60000);
  assert.equal(reads, 1);
  assert.deepEqual(responses, []);
});

function sceneSession(id, title, state = 'working') {
  return { conversationId: id, title, source: 'app', model: 'Neon', stepCount: 2, orbState: state, ctxPercent: 0,
    contextKnown: false, tokensTotal: 3200, costUsd: 0.13, updatedAt: Date.now(), subagents: [] };
}

test('search reveals a session, links to matching requests and preserves scope across pages', async (t) => {
  const restore = installDocument();
  const root = mount(t, 'general', {}, {
    sessions: [sceneSession('first', '渲染地图', 'idle'), sceneSession('second', '修改渲染器')],
    requests: [{ ...request('Only-first', 1), conversationId: 'first' }, { ...request('Only-second', 2), conversationId: 'second' }],
  });
  t.after(restore);
  const search = root.by('role', 'combobox');
  search.value = '渲染地图';
  await search.fire('input');
  await search.fire('keydown', { key: 'Enter', isComposing: true });
  assert.ok(root.by('data-section', 'general'));
  await search.fire('keydown', { key: 'Enter' });
  assert.equal(root.by('class', 'oasis-session-summary').getAttribute('aria-expanded'), 'true');
  assert.match(root.by('class', 'oasis-session-ctx').textContent, /—/);
  const action = (key) => root.all((el) => el.tagName === 'button' && el.textContent.includes(tEn('oasis.studio.' + key)))[0];
  await action('sessionUsage').fire('click');
  assert.match(root.by('data-section', 'stats').textContent, /Only-first/);
  assert.doesNotMatch(root.textContent, /Only-second/);
  await action('sessionBack').fire('click');
  assert.ok(root.by('data-section', 'live'));
  await root.by('data-page', 'stats').fire('click');
  assert.doesNotMatch(root.textContent, /Only-second/);
  await action('clearFilters').fire('click');
  assert.match(root.textContent, /Only-second/);
});

test('keyboard selection synchronizes both metrics and opens the selected request on its own page', async (t) => {
  const restore = installDocument();
  const requests = Array.from({ length: 35 }, (_, i) => request('Fast-' + (100 + i), i));
  requests[3].tps = 0;
  const root = mount(t, 'stats', {}, { requests });
  t.after(restore);
  const sliders = root.all((el) => el.getAttribute('role') === 'slider');
  assert.equal(sliders.length, 3);
  await sliders[0].fire('keydown', { key: 'Home' });
  assert.equal(sliders[1].getAttribute('aria-valuenow'), '1');
  assert.match(sliders[1].getAttribute('aria-valuetext'), /—/);
  await sliders[0].fire('keydown', { key: 'Enter' });
  assert.match(root.by('class', 'oasis-item-detail oasis-col').textContent, /Fast-103/);
  assert.doesNotMatch(root.textContent, /Fast-134/);
  await root.by('data-page', 'live').fire('click');
  await root.by('data-page', 'stats').fire('click');
  assert.match(root.by('class', 'oasis-item-detail oasis-col').textContent, /Fast-103/);
});

test('model bars use canonical names, mark unknown charges and can restore the entire sample', async (t) => {
  const restore = installDocument();
  const root = mount(t, 'stats', {}, {
    requests: [{ ...request('Gemini Neon (High)', 3), modelId: 'gemini-neon', costKnown: false }, request('gemini-neon-plus', 2)],
    todayUsage: { totalRequests: 2, totalInputTokens: 200, totalCacheReadTokens: 600, totalOutputTokens: 40,
      unpricedRequests: 1, totalCostUsd: 0.2, byModel: ['gemini-neon', 'gemini-neon-plus'].map((key, i) =>
        ({ key, requests: 1, inputTokens: 100, cacheReadTokens: 300, outputTokens: 20, costUsd: i * 0.2 })) },
  });
  t.after(restore);
  const model = root.by('data-model', 'gemini-neon');
  assert.match(root.by('class', 'oasis-card oasis-models').textContent, /≥/);
  await model.fire('click');
  assert.equal(model.getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(root.by('class', 'oasis-card oasis-requests').textContent, /gemini-neon-plus/);
  assert.match(root.by('class', 'oasis-request-row').textContent, /Gemini Neon \(High\).*—/);
  await model.fire('click');
  assert.match(root.by('class', 'oasis-card oasis-requests').textContent, /gemini-neon-plus/);
});

test('paused telemetry excludes stale requests and session results from the UI', async (t) => {
  const restore = installDocument();
  const root = mount(t, 'live', {}, { telemetryEnabled: false, sessions: [sceneSession('private', 'Secret-session')],
    requests: [request('Secret-model', 3)] });
  t.after(restore);
  const search = root.by('role', 'combobox');
  search.value = 'Secret';
  await search.fire('input');
  assert.doesNotMatch(root.textContent, /Secret-session/);
  await root.by('data-page', 'stats').fire('click');
  assert.ok(root.textContent.includes(tEn('oasis.studio.telemetryOff')));
  assert.doesNotMatch(root.textContent, /Secret-model/);
});

test('an expired weekly quota, its pace and expired extra buckets never replace live quota', (t) => {
  const restore = installDocument();
  const resetTime = new Date(Date.now() - 500).toISOString();
  const root = mount(t, 'live', {}, { quota: { ...createDefaultSnapshot().quota, fiveHourRemaining: .73, sevenDayRemaining: .42,
    sevenDayPaceExpected: .65, buckets: [{ id: 'expired', window: '7d', remainingFraction: .42, resetTime },
      { id: 'extra', window: 'other', remainingFraction: .16, resetTime }] } });
  t.after(restore);
  const card = root.by('class', 'oasis-card oasis-quota');
  assert.match(card.textContent, /73%/);
  assert.doesNotMatch(card.textContent, /42%|65%|16%/);
});

test('missing measurements break lines without reordering later samples', async () => {
  const { sparkSegments } = await loadWorkspaceModule('studio-ui', 'components/AreaSparkline');
  const { runs, points } = sparkSegments([100, null, 50, 0], 100);
  assert.equal(runs.length, 2);
  assert.equal(runs[1][0].x, points[2].x);
  assert.equal(points[1].y, null);
  assert.ok(points[3].y > points[2].y);
});

test('embedded Studio updates the lake and palette in the same render as the parent theme', async (t) => {
  const restore = installDocument();
  const root = new TestElement('div');
  const show = (isDark) => render(h(OasisApp, { layoutMode: 'full', externalSnapshot: {
    ...createDefaultSnapshot(), language: 'en', hostAppearance: { isDark },
  } }), root);
  t.after(() => { render(null, root); restore(); });
  show(true);
  assert.ok(root.by('data-oasis-scheme', 'dark'));
  assert.ok(root.by('class', 'oasis-landscape').all((el) => el.tagName === 'circle').length > 2);
  show(false);
  assert.ok(root.by('data-oasis-scheme', 'light'));
  assert.equal(root.by('class', 'oasis-landscape').all((el) => el.tagName === 'circle').length, 2);
});

test('heatmap arrows move by a day or a week and End returns to today', async (t) => {
  const restore = installDocument();
  const heatmap = Array.from({ length: 14 }, (_, i) => ({ date: 'date-' + i, turns: i, focusMinutes: i * 5, level: 1 }));
  const root = mount(t, 'stats', {}, { heatmap });
  t.after(restore);
  const days = root.all((el) => el.getAttribute('class') === 'oasis-heat-cell');
  await days[13].fire('keydown', { key: 'ArrowUp' });
  assert.equal(days[6].getAttribute('aria-pressed'), 'true');
  await days[6].fire('keydown', { key: 'ArrowLeft' });
  assert.equal(days[5].getAttribute('aria-pressed'), 'true');
  await days[5].fire('keydown', { key: 'End' });
  assert.equal(days[13].getAttribute('aria-pressed'), 'true');
});

test('Usage Explorer sorts requests, exports filtered CSV/JSON, and renders sparkline guides & crosshair', async (t) => {
  const restore = installDocument();
  const requests = [
    { ...request('Alpha-Old-Expensive', 3), id: 'r1', ts: 1_700_000_001_000, costUsd: 0.9, inputTokens: 100, cacheReadTokens: 100, outputTokens: 50, ttftMs: 400, tps: 80 },
    { ...request('Beta-Mid-HugeTokens', 2), id: 'r2', ts: 1_700_000_002_000, costUsd: 0.1, inputTokens: 5000, cacheReadTokens: 5000, outputTokens: 200, ttftMs: 1200, tps: 20 },
    { ...request('Gamma-New-Cheap', 1), id: 'r3', ts: 1_700_000_003_000, costUsd: 0.05, inputTokens: 200, cacheReadTokens: 0, outputTokens: 40, ttftMs: 150, tps: 50 },
  ];
  const root = mount(t, 'stats', {}, { requests });
  t.after(restore);
  const rowModels = () => root.all((el) => el.getAttribute('class') === 'oasis-request-row').map((el) => el.textContent);
  const sort = root.by('class', 'oasis-select oasis-sort-select');
  assert.match(rowModels()[0], /Gamma-New-Cheap/);
  sort.value = 'cost';
  await sort.fire('change');
  assert.match(rowModels()[0], /Alpha-Old-Expensive/);
  sort.value = 'tokens';
  await sort.fire('change');
  assert.match(rowModels()[0], /Beta-Mid-HugeTokens/);
  sort.value = 'ttft';
  await sort.fire('change');
  assert.match(rowModels()[0], /Beta-Mid-HugeTokens/);
  sort.value = 'tps';
  await sort.fire('change');
  assert.match(rowModels()[0], /Alpha-Old-Expensive/);
  const dashedGuides = root.all((el) => el.tagName === 'line' && el.getAttribute('stroke-dasharray') === '2 3');
  assert.equal(dashedGuides.length, 6);
  const slider = root.all((el) => el.getAttribute('role') === 'slider')[0];
  await slider.fire('focusin');
  const crosshairs = root.all((el) => el.tagName === 'line' && el.getAttribute('stroke') === 'var(--oasis-b2)');
  assert.equal(crosshairs.length, 3);
  const blobs = [];
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  const origSetTimeout = globalThis.setTimeout;
  URL.createObjectURL = (blob) => { blobs.push(blob); return 'blob:test'; };
  URL.revokeObjectURL = () => {};
  globalThis.setTimeout = (fn) => { fn(); return 0; };
  t.after(() => { URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke; globalThis.setTimeout = origSetTimeout; });
  const csvBtn = root.all((el) => el.tagName === 'button' && el.textContent === tEn('oasis.usage.exportCsv', 'CSV'))[0];
  const jsonBtn = root.all((el) => el.tagName === 'button' && el.textContent === tEn('oasis.usage.exportJson', 'JSON'))[0];
  await csvBtn.fire('click');
  await jsonBtn.fire('click');
  assert.equal(blobs.length, 2);
  assert.match(await blobs[0].text(), /^id,timestamp,source,model,modelId,/);
  assert.equal(JSON.parse(await blobs[1].text()).length, 3);
});

test('Studio groups each destination once and remembers the last sidecar settings page', async (t) => {
  const restore = installDocument();
  const root = mount(t, 'live');
  t.after(restore);
  assert.equal(root.all((n) => n.getAttribute('class') === 'oasis-nav-label').length, 4);
  for (const { id } of STUDIO_DESTINATIONS) {
    assert.equal(root.all((n) => n.getAttribute('data-page') === id).length, 1, id);
  }
  await root.by('data-page', 'proxy').fire('click');
  assert.equal(root.all((n) => n.tagName === 'optgroup').length, 3);
  await root.by('data-page', 'live').fire('click');
  await root.by('data-page', 'more').fire('click');
  assert.ok(root.by('data-section', 'proxy'));
  assert.ok(findPages('导出 csv', tEn).some((p) => p.id === 'stats'));
});

test('search previews all 42 presets in place, writes only on confirmation and respects editable targets', async (t) => {
  const restore = installDocument();
  const writes = [];
  const root = mount(t, 'live', { updateTheme: async (patch) => writes.push(patch) });
  t.after(restore);
  const shell = root.by('class', 'oasis-shell');
  const search = root.by('role', 'combobox');
  let focused = 0;
  search.focus = () => focused++;
  await shell.fire('keydown', { key: '/', target: { closest: () => search } });
  await shell.fire('keydown', { key: '/', isComposing: true });
  await shell.fire('keydown', { key: '/', ctrlKey: true });
  assert.equal(focused, 0);
  await shell.fire('keydown', { key: '/' });
  assert.equal(focused, 1);
  async function preview(value, id) {
    search.value = value;
    await search.fire('input');
    const current = root.by('id', search.getAttribute('aria-activedescendant'));
    assert.ok(current?.by('class', 'oasis-search-chip'), value);
    await search.fire('keydown', { key: 'Enter' });
    assert.ok(root.by('data-section', 'atelier'));
    assert.ok(root.by('class', 'oasis-preview-thread').textContent.includes('agy-oasis theme ' + id), id);
    assert.equal(root.by('data-preset', createDefaultSnapshot().theme.preset).getAttribute('aria-pressed'), 'true');
    assert.equal(writes.length, 0);
  }
  await preview('Tokyo Night', 'tokyonight');
  const ids = root.all((e) => e.getAttribute('data-preset')).map((el) => el.getAttribute('data-preset'));
  assert.equal(ids.length, 42);
  for (const id of ids) await preview(id, id);
  const dark = root.all((el) => el.getAttribute('role') === 'tab').find((el) => /dark/i.test(el.textContent));
  await dark.fire('click');
  assert.equal(root.by('data-preset', 'latte'), undefined);
  await preview('拿铁柔光', 'latte');
  await root.by('data-preset', 'latte').fire('click');
  assert.deepEqual(writes.map((patch) => patch.preset), ['latte']);
});
