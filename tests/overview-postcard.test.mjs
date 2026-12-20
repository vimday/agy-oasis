import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { createDefaultSnapshot, createOasisI18n, SUPPORTED_LOCALES, h, render, OasisApp } = await loadStudio();
const en = createOasisI18n('en');
const tick = () => new Promise(setImmediate);
function mount(t, initialSection, details) {
  const restore = installDocument();
  const root = new TestElement('div');
  const transport = {};
  let data = { ...createDefaultSnapshot(), language: 'en', ...details };
  const update = (changes) => {
    data = { ...data, ...changes };
    render(h(OasisApp, { layoutMode: 'full', initialSection, transport, externalSnapshot: data }), root);
    return tick();
  };
  update({});
  t.after(() => { render(null, root); restore(); });
  return { root, update };
}

function session(title, orbState, child) {
  return {
    conversationId: 'id-' + title, source: 'app', model: 'private-model', orbState, title, ctxPercent: 42,
    stepCount: 8, costUsd: 123.45, updatedAt: Date.now(), tokensTotal: 500,
    subagents: child ? [{ id: 'sub', label: 'Reviewer', kind: 'child', status: child, stepCount: 3 }] : [],
  };
}
const rows = (root) => root.all((el) => el.getAttribute('class') === 'oasis-session-summary');
const sessions = [
  session('Parent', 'waiting'), session('Failed', 'idle', 'error'), session('Reply', 'idle', 'waiting'),
  session('Other', 'idle', 'running'), session('Archived', 'idle', 'done'), session('Building', 'solving'),
];

test('attention tracks replies and failed children, survives navigation, and lets users exit an emptied list', async (t) => {
  const { root, update } = mount(t, 'live', { sessions });
  const filter = (id) => root.by('data-filter', id);
  const visible = () => rows(root).map((row) => row.all((el) => el.tagName === 'strong')[0].textContent);
  assert.match(filter('attention').textContent, / 3$/);
  await filter('active').fire('click');
  assert.deepEqual(visible(), ['Parent', 'Other', 'Building']);
  await filter('attention').fire('click');
  assert.deepEqual(visible(), ['Parent', 'Failed', 'Reply']);
  await root.by('data-page', 'stats').fire('click');
  await root.by('data-page', 'live').fire('click');
  assert.equal(filter('attention').getAttribute('aria-pressed'), 'true');
  await update({ sessions: sessions.slice(3) });
  assert.deepEqual(visible(), []);
  assert.ok(root.textContent.includes(en.tOasis('oasis.studio.attentionEmpty')));
  await filter('all').fire('click');
  assert.equal(filter('attention'), undefined);
  assert.deepEqual(visible(), ['Other', 'Archived', 'Building']);
  await update({ sessions: [] });
  assert.ok(root.by('class', 'oasis-empty oasis-session-start'));
  assert.equal(filter('all'), undefined);
});

test('keyboard navigation moves focus only and search reveals a session outside the current filter', async (t) => {
  const { root } = mount(t, 'live', { sessions });
  await root.by('data-filter', 'attention').fire('click');
  const [first, second] = rows(root);
  let focused = 0;
  first.parentElement = { nextElementSibling: { querySelector: () => second } };
  second.focus = () => focused++;
  await first.fire('keydown', { key: 'ArrowDown', isComposing: true });
  await first.fire('keydown', { key: 'ArrowDown' });
  assert.equal(focused, 1);
  assert.equal(second.getAttribute('aria-expanded'), 'false');
  const search = root.by('role', 'combobox');
  search.value = 'Archived';
  await search.fire('input');
  await search.fire('keydown', { key: 'Enter' });
  assert.equal(root.by('data-filter', 'all').getAttribute('aria-pressed'), 'true');
  assert.equal(rows(root).find((row) => row.textContent.includes('Archived')).getAttribute('aria-expanded'), 'true');
});

const heatmap = [
  { date: '2026-12-19', turns: 7, focusMinutes: 32, level: 2 },
  { date: '2026-12-20', turns: 22, focusMinutes: 87, level: 4 },
];
const cells = (root) => root.all((el) => el.getAttribute('class') === 'oasis-heat-cell');
const trigger = (root) => root.by('class', 'oasis-postcard')?.firstChild;
const art = (root) => root.by('class', 'oasis-print-art')?.firstChild;
const saveButton = (root) => root.by('class', 'oasis-print').by('class', 'oasis-btn primary sm');

test('the rolling calendar keeps its real weekdays, selected date and paper while changing days', async (t) => {
  const { root, update } = mount(t, 'stats', { heatmap, language: 'zh-CN' });
  assert.equal(root.by('class', 'oasis-weekdays').textContent, '六日一二三四五');
  assert.deepEqual(cells(root).map((node) => node.textContent), ['19', '20']);
  assert.equal(art(root), undefined);
  await trigger(root).fire('click');
  assert.equal(root.by('data-tone', 'dusk').getAttribute('aria-pressed'), 'true');
  assert.match(art(root).getAttribute('aria-label'), /2026-12-20.*1时 27分.*22/);
  await root.by('data-tone', 'night').fire('click');
  assert.ok(art(root).by('stop-color', '#102836'));
  await cells(root)[1].fire('keydown', { key: 'ArrowLeft' });
  assert.match(art(root).getAttribute('aria-label'), /2026-12-19.*32分.*7/);
  assert.equal(root.by('data-tone', 'night').getAttribute('aria-pressed'), 'true');
  let focused = false;
  trigger(root).focus = () => { focused = true; };
  await root.by('class', 'oasis-postcard').fire('keydown', { key: 'Escape' });
  assert.ok(focused);
  assert.equal(art(root), undefined);
  await update({ language: 'en', heatmap: heatmap.slice(1) });
  assert.equal(root.by('class', 'oasis-weekdays').textContent, 'SMTWTFS');
  assert.equal(cells(root)[0].getAttribute('aria-pressed'), 'true');
  await update({ heatmap: [{ ...heatmap[0], date: '2026-02-31' }] });
  assert.equal(trigger(root), undefined);
  await update({ heatmap, focusEnabled: false });
  assert.equal(trigger(root), undefined);
  assert.equal(cells(root).length, 0);
});

function simulateDownload(t) {
  const state = { files: [], renders: [], images: [], decode: () => Promise.resolve() };
  const originals = { XMLSerializer: globalThis.XMLSerializer, Image: globalThis.Image };
  t.after(() => {
    for (const [key, original] of Object.entries(originals)) {
      if (original === undefined) delete globalThis[key];
      else globalThis[key] = original;
    }
  });
  globalThis.XMLSerializer = class {
    serializeToString(el) {
      state.renders.push([el.textContent, ...el.all(() => true).concat(el).map((e) => [...e.attributes])]);
      return '<svg/>';
    }
  };
  globalThis.Image = class {
    decode() { state.images.push(this.src); return state.decode(); }
  };
  document.createElement = (tag) => {
    const el = new TestElement(tag);
    if (tag === 'div') Object.defineProperty(el, 'firstElementChild', { get: () => el.firstChild });
    if (tag === 'a') el.click = () => state.files.push([el.download, el.href]);
    if (tag === 'canvas') {
      el.getContext = (type) => type === '2d' && { drawImage: (_, ...bounds) => { state.draw = bounds; } };
      el.toBlob = (done, type) => {
        state.canvas = [el.width, el.height, type];
        done(new Blob(['test'], { type }));
      };
    }
    return el;
  };
  return state;
}

test('PNG uses only the selected aggregates and recovers from a decode error', async (t) => {
  const { root } = mount(t, 'stats', {
    heatmap, sessions, quota: { accountLabel: 'private@example.net' },
    requests: [{ id: 'project-name', conversationId: 'id-Parent', model: 'secret-model', ts: Date.now(),
      costUsd: 123.45, source: 'cli', inputTokens: 29453, outputTokens: 18, cacheReadTokens: 2, anomalies: [] }],
  });
  const state = simulateDownload(t);
  trigger(root).isConnected = true;
  await trigger(root).fire('click');
  await root.by('data-tone', 'dawn').fire('click');
  await cells(root)[0].fire('click');
  state.decode = async () => { throw Error('image unavailable'); };
  await saveButton(root).fire('click');
  assert.ok(root.by('class', 'oasis-print').by('role', 'alert'));
  assert.equal(state.files.length, 0);
  state.decode = () => Promise.resolve();
  await saveButton(root).fire('click');
  assert.equal(root.by('class', 'oasis-print').by('role', 'alert'), undefined);
  assert.deepEqual(state.draw, [0, 0, 1600, 840]);
  assert.deepEqual(state.canvas, [1600, 840, 'image/png']);
  assert.match(state.images[1], /^data:image\/svg\+xml/);
  assert.equal(state.files.length, 1);
  assert.equal(state.files[0][0], 'oasis-2026-12-19.png');
  assert.match(state.files[0][1], /^blob:/);
  const payload = JSON.stringify(state.renders[1]);
  assert.match(payload, /2026-12-19.*32m.*7/);
  assert.match(payload, /#e3f2eb/);
  assert.doesNotMatch(payload, /2026-12-20|Parent|Reviewer|private|project-name|secret-model|123\.45|29453|https?:|var\(--/);
});

test('pending export is single-flight and is cancelled on date change, close or pause', async (t) => {
  const { root, update } = mount(t, 'stats', { heatmap });
  const state = simulateDownload(t);
  trigger(root).isConnected = true;
  await trigger(root).fire('click');
  for (const next of [
    () => cells(root)[0].fire('click'),
    () => trigger(root).fire('click'),
    () => update({ telemetryEnabled: false }),
  ]) {
    if (!art(root)) await trigger(root).fire('click');
    const task = Promise.withResolvers();
    state.decode = () => task.promise;
    const prev = state.images.length;
    await Promise.all([saveButton(root).fire('click'), saveButton(root).fire('click')]);
    assert.equal(state.images.length, prev + 1);
    await next();
    task.resolve();
    await tick();
    assert.equal(state.files.length, 0);
  }
  assert.equal(art(root), undefined);
});

test('search goes directly to one feature per page, including after filtering Usage by session', async (t) => {
  const { root } = mount(t, 'general', {
    heatmap, sessions, requests: [{ id: 'example', conversationId: 'id-Parent', model: 'Model', ts: Date.now(),
      costUsd: 0, source: 'app', inputTokens: 1, outputTokens: 2, cacheReadTokens: 0, anomalies: [] }],
  });
  const search = root.by('role', 'combobox');
  const activate = async (text) => {
    search.value = text;
    await search.fire('input');
    const options = root.all((el) => el.getAttribute('role') === 'option');
    assert.equal(options.length, 1, text);
    await search.fire('keydown', { key: 'Enter' });
  };
  await activate('待处理');
  assert.equal(root.by('data-filter', 'attention').getAttribute('aria-pressed'), 'true');
  await rows(root)[0].fire('click');
  const usage = root.all((node) => node.tagName === 'button' && node.textContent === en.tOasis('oasis.studio.sessionUsage'))[0];
  await usage.fire('click');
  assert.equal(trigger(root), undefined);
  await activate('focus card');
  assert.ok(art(root));
  await activate('主题对比');
  assert.ok(root.by('data-comparing', 'true'));
  await root.by('data-page', 'stats').fire('click');
  assert.equal(art(root), undefined, 'reopening Usage must not replay an earlier search action');
  await activate('PNG');
  assert.ok(art(root));
});

test('live search keeps a highlighted session through reordering and avoids opening a replacement', async (t) => {
  const first = session('Job A', 'idle');
  const second = session('Job B', 'idle');
  const { root, update } = mount(t, 'general', { sessions: [first, second] });
  const input = root.by('role', 'combobox');
  input.value = 'Job';
  await input.fire('input');
  await input.fire('keydown', { key: 'ArrowDown' });
  const highlighted = () => root.by('id', input.getAttribute('aria-activedescendant'));
  assert.match(highlighted().textContent, /Job B/);
  await update({ sessions: [second, first] });
  assert.match(highlighted().textContent, /Job B/);
  await update({ sessions: [first] });
  assert.equal(input.getAttribute('aria-activedescendant'), null);
  await input.fire('keydown', { key: 'Enter' });
  assert.ok(root.by('data-section', 'general'));
  await input.fire('keydown', { key: 'ArrowUp' });
  await input.fire('keydown', { key: 'Enter' });
  assert.equal(rows(root)[0].getAttribute('aria-expanded'), 'true');
});

test('the three feature shortcuts follow the translated labels in every Studio locale', async (t) => {
  const { root, update } = mount(t, 'live', { heatmap, sessions });
  const input = root.by('role', 'combobox');
  for (const language of SUPPORTED_LOCALES) {
    const i18n = createOasisI18n(language);
    await update({ language });
    for (const [key, id] of [
      ['oasis.studio.attention', 'live'], ['oasis.postcard.open', 'stats'], ['oasis.theme.compare', 'atelier'],
    ]) {
      input.value = i18n.tOasis(key);
      await input.fire('input');
      const selected = root.by('id', input.getAttribute('aria-activedescendant'));
      assert.ok(selected?.getAttribute('id')?.endsWith('-' + id), language + ' ' + input.value);
    }
  }
});
