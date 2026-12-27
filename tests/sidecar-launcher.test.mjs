import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const { openAntigravitySidecarPane: launch, StageRuntime } = await loadWorkspaceModule('stage-ui');
const toggle = '[data-testid="toggle-aux-sidebar"]';
const tab = 'button[data-tab-id][title="Oasis"]';
const body = '[data-testid="side-panel-body"]';
const pill = 'button[title="Oasis"]:not([data-tab-id])';
const control = (click, width = 40) => ({
  click,
  getClientRects: () => width == null ? [] : [{ width, height: 30 }],
});
function host() {
  const nodes = new Map();
  const doc = {
    querySelector: (selector) => nodes.get(selector)?.[0] ?? null,
    querySelectorAll: (selector) => nodes.get(selector) ?? [],
  };
  return { doc, set: (selector, ...els) => nodes.set(selector, els) };
}

test('a hidden Oasis tab cannot mask a visible pane or steal focus from its replacement', async () => {
  const { doc, set } = host();
  const events = [];
  const hidden = control(() => events.push('hidden'), null);
  set(toggle, { getAttribute: () => null, click: () => events.push('toggle') });
  set(body, control(undefined, 340));
  set(tab, hidden);
  const run = launch(doc, 0);
  set(tab, hidden, { ...control(() => events.push('old')), isConnected: false }, control(() => events.push('live')));
  assert.equal((await run).ok, true);
  assert.deepEqual(events, ['live']);
});

test('a mounted zero-width aux pane opens only once and ignores its old tab', async () => {
  const { doc, set } = host();
  const events = [];
  set(body, control(undefined, 0));
  set(tab, control(() => events.push('hidden'), 0));
  set(toggle, { getAttribute: () => null, click() {
    events.push('toggle');
    set(body, control(undefined, 300));
    set(tab, control(() => events.push('live')));
  } });
  await Promise.all([launch(doc, 0), launch(doc, 0)]);
  assert.deepEqual(events, ['toggle', 'live']);
});

test('a native close during launch cancels late tab clicks and all further fallbacks', async () => {
  for (const lateTab of [false, true]) {
    const { doc, set } = host();
    const events = [];
    set(toggle, { getAttribute: () => 'true' });
    set(pill, control(() => events.push('reopened')));
    const run = launch(doc, 0);
    set(toggle, { getAttribute: () => 'false', click: () => events.push('toggle') });
    if (lateTab) set(tab, control(() => events.push('late')));
    assert.deepEqual(await run, { ok: false, method: 'cancelled' });
    assert.deepEqual(events, []);
    set(toggle, { getAttribute: () => 'true' });
    set(tab, control(() => events.push('retry')));
    assert.equal((await launch(doc, 0)).ok, true);
    assert.deepEqual(events, ['retry']);
  }
});

test('a pane without aria-expanded may briefly collapse during a split transition', async () => {
  for (const restore of [true, false]) {
    const { doc, set } = host();
    const events = [];
    const aux = '[data-testid="aux-pane"]';
    let reads = 0;
    set(aux, { getClientRects() {
      return [{ width: reads++ === 0 ? 330 : 0, height: 600 }];
    } });
    set(toggle, { getAttribute: () => null, click: () => events.push('toggle') });
    set(pill, control(() => events.push('reopened')));
    const run = launch(doc, 0);
    assert.ok(reads >= 2, 'the first probe observed the collapsed split after opening');
    if (restore) {
      set(aux, control(undefined, 320));
      set(tab, control(() => events.push('focused')));
    }
    assert.equal((await run).method, restore ? 'aux-toggle-tab' : 'cancelled');
    assert.deepEqual(events, restore ? ['focused'] : []);
  }
});

test('closing the native pane does not route to the full Studio page or show an error', async () => {
  const { doc, set } = host();
  let expanded = true;
  set(toggle, { getAttribute: () => String(expanded) });
  const run = StageRuntime.prototype.openSidecarPane.call({
    doc,
    openNativePage: () => assert.fail('native close opened Studio'),
    showToast: () => assert.fail('native close was treated as a failure'),
  });
  expanded = false;
  assert.equal(await run, false);
});
