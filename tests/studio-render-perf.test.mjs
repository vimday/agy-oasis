import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { h, render, createDefaultSnapshot, OasisApp } = await loadStudio();

test('a host refresh commits the fresh session list synchronously without painting the old session first', async (t) => {
  const root = new TestElement('div');
  const restore = installDocument();
  t.after(() => { render(null, root); restore(); });
  const snapshot = createDefaultSnapshot();
  const transport = {};
  function refresh(session) {
    const externalSnapshot = { ...snapshot, sessions: [session] };
    render(h(OasisApp, { layoutMode: 'full', externalSnapshot, transport }), root);
  }
  const data = { conversationId: 'a', model: 'test', source: 'app', stepCount: 1, tokensTotal: 5,
    orbState: 'working', updatedAt: Date.now(), subagents: [], ctxPercent: 10, costUsd: 0 };
  let reads = 0;
  refresh({ ...data, get title() { reads++; return 'Previous job'; } });
  await new Promise(setImmediate);
  assert.match(root.textContent, /Previous job/);
  reads = 0;
  refresh({ ...data, title: 'Latest job' });
  assert.equal(reads, 0, 'old session was re-evaluated');
  assert.match(root.textContent, /Latest job/);
  await new Promise(setImmediate);
  assert.equal(reads, 0);
});

test('repeated sidecar frames skip root style writes, still applying changed and removed colors', async (t) => {
  const { syncHostVariables, syncDocumentScheme } = await loadWorkspaceModule('studio-ui', 'host-theme-detect');
  const restore = installDocument();
  t.after(restore);
  const html = document.documentElement = new TestElement('html');
  const values = new Map([['--native', '#000']]);
  const writes = [];
  const style = {
    getPropertyValue(key) { return values.get(key) ?? ''; },
    setProperty(key, value) { values.set(key, value); writes.push([key, value]); },
    removeProperty(key) { values.delete(key); writes.push([key, null]); },
  };
  html.setAttribute = (key, value) => {
    html.attributes.set(key, value);
    writes.push([key, value]);
  };
  const vars = { '--card': ' #111 ', '--primary': '#def', '--native': '#fff' };
  let previous = new Set();
  for (let i = 0; i < 30; i++) {
    previous = syncHostVariables(style, previous, { ...vars });
    syncDocumentScheme(true);
  }
  assert.deepEqual(writes, [['--card', '#111'], ['--primary', '#def'], ['data-oasis-scheme', 'dark']]);
  writes.length = 0;
  syncHostVariables(style, previous, { '--card': '#efe', '--primary': 'url(image)' });
  syncDocumentScheme(false);
  assert.deepEqual(writes, [['--card', '#efe'], ['--primary', null], ['data-oasis-scheme', 'light']]);
  assert.equal(values.get('--native'), '#000');
});
