import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { createDefaultSnapshot, createOasisI18n, h, render, OasisApp } = await loadStudio();
const en = createOasisI18n('en');
const tr = (key) => en.tOasis('oasis.' + key);
const button = (root, key) => root.all((el) => el.tagName === 'button' && el.textContent === tr(key))[0];
const edit = async (el, value, type = 'input') => {
  el.value = value;
  await el.fire(type);
};

function mount(t, page, transport, patch = {}) {
  const restore = installDocument();
  const root = new TestElement('div');
  const snapshot = { ...createDefaultSnapshot(), language: 'en', hostAppearance: { isDark: true }, ...patch };
  const update = (incoming = {}) => render(h(OasisApp, {
    initialSection: page, transport, layoutMode: 'full', externalSnapshot: { ...snapshot, ...incoming },
  }), root);
  t.after(() => { render(null, root); restore(); });
  update();
  return { root, update, main: root.by('data-section', page) };
}

test('WebDAV and usage drafts survive a host refresh and each Save only submits touched fields', async (t) => {
  const sent = [];
  const { main, update } = mount(t, 'sync', { updateSettings: async (patch) => sent.push(patch) });
  const url = main.by('type', 'url');
  const target = main.by('placeholder', '/path/to/shared/oasis-usage');
  await edit(url, 'https://storage.example.org/path');
  await edit(target, '/data/workspace');
  update({ sync: { ...createDefaultSnapshot().sync, webdavUsername: 'updated' } });
  await tick();
  assert.equal(url.value, 'https://storage.example.org/path');
  assert.ok(main.all((el) => el.value === 'updated').length > 0);
  assert.equal(button(main, 'power.syncNow'), undefined);
  await button(main, 'action.save').fire('click');
  assert.equal(target.value, '/data/workspace');
  assert.deepEqual(sent, [{ sync: { webdavUrl: 'https://storage.example.org/path' } }]);
  await button(main, 'action.save').fire('click');
  assert.deepEqual(sent[1], { sync: { usageSyncTarget: '/data/workspace' } });
});

test('a stored WebDAV password has a separate confirmable clear action and rejected saves retain input', async (t) => {
  const sent = [];
  const { main } = mount(t, 'sync', {
    setWebdavPassword: async (password) => {
      sent.push(password);
      return password ? { ok: false } : { ok: true, hasPassword: false };
    },
  }, { sync: { ...createDefaultSnapshot().sync, hasWebdavPassword: true } });
  const clear = () => main.all((el) => el.tagName === 'button' && el.textContent.startsWith(tr('power.clear')))[0];
  await clear().fire('click');
  await button(main, 'action.cancel').fire('click');
  assert.deepEqual(sent, []);
  const field = main.by('type', 'password');
  await edit(field, 'draft');
  await button(main, 'action.save').fire('click');
  assert.equal(field.value, 'draft');
  await button(main, 'action.cancel').fire('click');
  await clear().fire('click');
  await button(main, 'action.confirmDelete').fire('click');
  assert.deepEqual(sent, ['draft', '']);
  assert.equal(clear(), undefined);
});

test('sync restore preview expires when a different account or path is selected', async (t) => {
  const { main } = mount(t, 'sync', {
    previewWebdavRestore: async () => ({ ok: true, previewToken: 'preview', changedSettings: ['theme'] }),
  });
  await button(main, 'power.pullRestore').fire('click');
  assert.ok(button(main, 'power.applyRestore'));
  await edit(main.by('type', 'url'), 'https://new.example.org/path');
  assert.equal(button(main, 'power.applyRestore'), undefined);
});

test('file picker reaches every file, table columns and later pages, and ignores a stale file response', async (t) => {
  const recentFiles = Array.from({ length: 14 }, (_, i) => '/work/book' + i + '.csv');
  const slow = Promise.withResolvers();
  const reads = [];
  const { main } = mount(t, 'preview', {
    listOfficeFiles: async () => ({ ok: true, files: recentFiles.map((path) => ({ path, name: path.split('/').pop() })) }),
    previewSpreadsheet: async (path, opts) => {
      reads.push([path, opts.rowOffset, opts.rowLimit]);
      if (path === recentFiles[0]) return slow.promise;
      const columns = Array.from({ length: 12 }, (_, i) => 'Column' + i);
      return { ok: true, columns, totalRows: 1700, rows: Array.from({ length: 200 }, (_, i) => ['Row-' + (i + opts.rowOffset)]) };
    },
  }, { preview: { ...createDefaultSnapshot().preview, recentFiles } });
  const picker = main.by('aria-label', tr('power.selectFile'));
  assert.ok(picker.textContent.includes('book13.csv'));
  await edit(picker, recentFiles[0], 'change');
  await edit(picker, recentFiles[13], 'change');
  slow.resolve({ ok: true, columns: ['stale'], rows: [['stale']] });
  await tick();
  assert.doesNotMatch(main.textContent, /stale|Row-60/);
  assert.match(main.textContent, /Column11/);
  await button(main, 'action.next').fire('click');
  assert.deepEqual(reads.at(-1), [recentFiles[13], 60, 60]);
  assert.match(main.textContent, /Row-60/);
  await button(main, 'action.prev').fire('click');
  assert.deepEqual(reads.at(-1), [recentFiles[13], 0, 60]);
});

test('a second click cannot launch a second worker, and rejection preserves the prompt', async (t) => {
  const task = Promise.withResolvers();
  let attempts = 0;
  const { main } = mount(t, 'ai', {
    runExternalWorker: () => { attempts++; return task.promise; },
  });
  const field = main.by('aria-label', tr('power.delegatePromptPlaceholder'));
  await edit(field, 'review');
  const run = button(main, 'power.run');
  await Promise.all([run.fire('click'), run.fire('click')]);
  assert.equal(attempts, 1);
  task.resolve({ ok: false });
  await tick();
  assert.equal(field.value, 'review');
});

test('changing HTTP/2 cannot implicitly apply a draft proxy, and rejection keeps the draft editable', async (t) => {
  const patches = [];
  const proxy = { ...createDefaultSnapshot().proxy, enabled: true, url: 'http://localhost:8080' };
  const { main } = mount(t, 'proxy', {
    saveProxy: async (payload) => { patches.push(payload); return { ok: false }; },
  }, { proxy });
  const url = main.by('placeholder', 'http://127.0.0.1:7890');
  await edit(url, 'http://localhost:8989');
  const checkbox = main.by('type', 'checkbox');
  checkbox.checked = false;
  await checkbox.fire('change');
  assert.equal(patches.length, 0);
  await button(main, 'action.save').fire('click');
  assert.equal(patches.length, 1);
  assert.equal(patches[0].disableHttp2, true);
  assert.equal(url.value, 'http://localhost:8989');
  await button(main, 'action.cancel').fire('click');
  assert.equal(url.value, proxy.url);
});

test('failed account auto-switch never shows a false enabled status', async (t) => {
  const { main } = mount(t, 'accounts', { updateAccountConfig: async () => ({ ok: false }) });
  await button(main, 'state.off').fire('click');
  assert.ok(button(main, 'state.off'));
});

test('provider save treats vault failure consistently on native and HTTP transports', async (t) => {
  const replies = [{ hasApiKey: false }, { ok: true, provider: { hasApiKey: false } }, { hasApiKey: true }];
  const { main } = mount(t, 'ai', { saveAiProvider: async () => replies.shift() });
  const name = main.by('aria-label', tr('power.namePlaceholder'));
  const field = main.by('aria-label', tr('power.apiKeyPlaceholder'));
  await edit(name, 'Example');
  await edit(field, 'draft');
  for (const expected of ['draft', 'draft', '']) {
    await button(main, 'power.saveProvider').fire('click');
    assert.equal(field.value, expected);
  }
});
