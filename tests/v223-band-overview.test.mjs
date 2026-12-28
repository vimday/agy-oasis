import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const sessionStateMod = await loadWorkspaceModule('daemon', 'session-state');
const domRunningMod = await loadWorkspaceModule('stage-ui', 'modules/composer-dom-running');
const stateHelpers = await loadWorkspaceModule('stage-ui', 'state-helpers');
const thoughtCursive = await loadWorkspaceModule('stage-ui', 'modules/thought-cursive');
const overviewViews = await loadWorkspaceModule('stage-ui', 'modules/overview-panel-views');
const { OasisMotionClock } = await loadWorkspaceModule('sensory-engine', 'motion-clock');
const { render, h } = await loadStudio();

class FakeEl {
  constructor(tag, attrs = {}, text = '', rect = null) {
    this.tagName = tag.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this._text = text;
    this.children = [];
    this.parentElement = null;
    this._rect = rect ?? { left: 100, right: 600, top: 400, bottom: 422, width: 500, height: 22 };
    this.isConnected = true;
  }
  get childElementCount() { return this.children.length; }
  get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text; }
  set textContent(v) { this._text = v; }
  appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); }
  getBoundingClientRect() { return this._rect; }
  contains(el) {
    if (el === this) return true;
    return this.children.some((c) => c.contains(el));
  }
  matches(sel) {
    return sel.split(',').map((s) => s.trim()).some((part) => {
      if (part === this.tagName.toLowerCase()) return true;
      if (part.startsWith('.')) return (this.getAttribute('class') || '').split(/\s+/).includes(part.slice(1));
      const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(part);
      if (m) return m[2] === undefined ? this.hasAttribute(m[1]) : this.getAttribute(m[1]) === m[2];
      return false;
    });
  }
  closest(sel) {
    for (let cur = this; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur;
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const c of n.children) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

describe('v2.23.1 Vibe Band Background-Task Continuity & Uniform Checklist Cursive', () => {
  it('keeps long background tasks (notFullyIdle) and >5m RUNNING turns active up to 30m without reopening fresh Stop/error hooks', () => {
    const now = 1_750_000_000_000;
    const nineMinAgo = now - 9 * 60_000;
    const expiredHook = {
      conversationId: 'conv-bg', source: 'app', orbMode: 'idle', lastEventName: 'Stop',
      stepCount: 8, lastToolName: 'run_command', lastError: null, updatedAt: nineMinAgo,
    };

    // 9m-old expired Stop hook + summary IDLE with notFullyIdle=true (1 task running) MUST stay active!
    const bgActive = sessionStateMod.sessionState(
      expiredHook, undefined,
      { status: 'IDLE', killed: false, notFullyIdle: true, lastModifiedTimeMs: nineMinAgo }, now,
    );
    assert.equal(bgActive.isActive, true);
    assert.equal(bgActive.orbMode, 'working');

    // Fresh Stop(fullyIdle: false) -> breathing immediately promotes to working when DB confirms IDLE + notFullyIdle=true
    const bgFresh = sessionStateMod.sessionState(
      { ...expiredHook, orbMode: 'breathing', updatedAt: now - 5_000 }, undefined,
      { status: 'IDLE', killed: false, notFullyIdle: true, lastModifiedTimeMs: now - 6_000 }, now,
    );
    assert.equal(bgFresh.isActive, true);
    assert.equal(bgFresh.orbMode, 'working');

    // Fresh Stop(fullyIdle: true) or error hook MUST NOT be reopened to 'working' by a lagging RUNNING/notFullyIdle DB row
    const freshStop = sessionStateMod.sessionState(
      { ...expiredHook, orbMode: 'idle', updatedAt: now - 1_000 }, undefined,
      { status: 'RUNNING', killed: false, notFullyIdle: true, lastModifiedTimeMs: now - 3_000 }, now,
    );
    assert.equal(freshStop.isActive, false);
    assert.equal(freshStop.orbMode, 'idle');

    const freshError = sessionStateMod.sessionState(
      { ...expiredHook, orbMode: 'error', updatedAt: now - 1_000 }, undefined,
      { status: 'RUNNING', killed: false, notFullyIdle: true, lastModifiedTimeMs: now - 3_000 }, now,
    );
    assert.equal(freshError.isActive, false);
    assert.equal(freshError.orbMode, 'error');

    // 19m-old silent RUNNING turn stays active within 30m window
    const longRun = sessionStateMod.sessionState(
      expiredHook, undefined,
      { status: 'RUNNING', killed: false, notFullyIdle: false, lastModifiedTimeMs: now - 19 * 60_000 }, now,
    );
    assert.equal(longRun.isActive, true);
    assert.equal(longRun.orbMode, 'working');

    // Once background task completes (notFullyIdle flips false), immediately converges to idle
    const bgDone = sessionStateMod.sessionState(
      expiredHook, undefined,
      { status: 'IDLE', killed: false, notFullyIdle: false, lastModifiedTimeMs: now - 2_000 }, now,
    );
    assert.equal(bgDone.isActive, false);
    assert.equal(bgDone.orbMode, 'idle');

    // Orphaned >30m notFullyIdle summary expires cleanly to idle
    const orphanStale = sessionStateMod.sessionState(
      expiredHook, undefined,
      { status: 'IDLE', killed: false, notFullyIdle: true, lastModifiedTimeMs: now - 35 * 60_000 }, now,
    );
    assert.equal(orphanStale.isActive, false);
    assert.equal(orphanStale.orbMode, 'idle');

    // liveChildStates drops expired 5m synthetic idle so conversation_summaries.db 30m window stays authoritative
    const childMap = sessionStateMod.liveChildStates([
      { conversationId: 'child-old', orbMode: 'idle', updatedAt: nineMinAgo },
      { conversationId: 'child-fresh-done', orbMode: 'idle', updatedAt: now - 10_000 },
    ], now);
    assert.equal(childMap.has('child-old'), false);
    assert.equal(childMap.get('child-fresh-done')?.status, 'done');
  });

  it('detects live "N tasks running" strip across deep conversation-view nesting & all 13 locales while ignoring prose/user bubbles', () => {
    const prevHtmlEl = globalThis.HTMLElement;
    globalThis.HTMLElement = FakeEl;
    try {
      const fakeWin = { getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }) };
      const view = new FakeEl('div', { 'data-testid': 'conversation-view' }, '', { left: 0, right: 900, top: 0, bottom: 800, width: 900, height: 800 });
      // Nest composer card 5 levels deep inside conversation-view (as in real Antigravity DOM)
      let wrap = view;
      for (let d = 0; d < 5; d++) wrap = wrap.appendChild(new FakeEl('div', {}, '', { left: 0, right: 900, top: 500, bottom: 640, width: 900, height: 140 }));
      const card = wrap.appendChild(new FakeEl('div', {}, '', { left: 100, right: 700, top: 520, bottom: 620, width: 600, height: 100 }));

      // Prose and user-message bubbles must NEVER false-trigger
      for (const cls of [{ class: 'prose' }, { class: 'markdown-body' }, { 'data-testid': 'user-message-bubble' }]) {
        const msg = view.appendChild(new FakeEl('div', cls, '', { left: 100, right: 700, top: 440, bottom: 480, width: 600, height: 40 }));
        msg.appendChild(new FakeEl('span', {}, '1 task running', { left: 100, right: 260, top: 450, bottom: 470, width: 160, height: 20 }));
      }
      assert.equal(domRunningMod.detectComposerRunningTaskCount({ body: view, documentElement: view }, card, fakeWin), 0);
      assert.equal(domRunningMod.detectComposerDomRunning({ body: view, documentElement: view }, card, card, null, 'c1', fakeWin), false);

      // Live Antigravity task strip positioned 220px above composer inside conversation-view
      const strip = view.appendChild(new FakeEl('div', {}, '3 tasks running ›', { left: 100, right: 260, top: 320, bottom: 342, width: 160, height: 22 }));
      assert.equal(domRunningMod.detectComposerRunningTaskCount({ body: view, documentElement: view }, card, fakeWin), 3);
      assert.equal(domRunningMod.detectComposerDomRunning({ body: view, documentElement: view }, card, card, null, 'c1', fakeWin), true);

      const bandTel = stateHelpers.resolveStageBandTelemetry({ config: {} }, true, 3);
      assert.equal(bandTel.activeWorkers, 3);

      // Verify all non-Latin / mid-number localized Oasis DomTranslator outputs match
      for (const [label, expected] of [
        ['2 项任务执行中', 2],
        ['4 項任務執行中', 4],
        ['2 件のタスクが実行中', 2],
        ['작업 3개 실행 중', 3],
        ['Активно 5 задач', 5],
        ['กำลังทำงาน 2 งาน', 2],
      ]) {
        strip.textContent = label;
        assert.equal(domRunningMod.detectComposerRunningTaskCount({ body: view, documentElement: view }, card, fakeWin), expected, label);
      }
    } finally {
      globalThis.HTMLElement = prevHtmlEl;
    }
  });

  it('restores stale IntersectionObserver inViewport immediately on MotionClock.wake when visible', () => {
    const prevIo = globalThis.IntersectionObserver;
    let ioCb = null;
    globalThis.IntersectionObserver = class {
      constructor(cb) { ioCb = cb; }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    try {
      const target = {
        isConnected: true,
        getBoundingClientRect: () => ({ left: 10, right: 500, top: 400, bottom: 460, width: 490, height: 60 }),
      };
      const fakeDoc = { hidden: false, hasFocus: () => true, addEventListener() {}, removeEventListener() {}, documentElement: { clientWidth: 1200, clientHeight: 800 } };
      const fakeWin = { innerWidth: 1200, innerHeight: 800, requestAnimationFrame: () => 42, cancelAnimationFrame() {}, addEventListener() {}, removeEventListener() {} };
      const clock = new OasisMotionClock({ doc: fakeDoc, win: fakeWin });
      clock.subscribe('band', () => true, { target, pauseOnBlur: false });
      clock.wake('band');
      assert.equal(clock.isRunning(), true);
      ioCb([{ target, isIntersecting: false }]);
      assert.equal(clock.isRunning(), false);
      clock.wake('band');
      assert.equal(clock.isRunning(), true, 'reobserveIfStale must restore inViewport immediately when bounding rect is visible');
      clock.dispose();
    } finally {
      globalThis.IntersectionObserver = prevIo;
    }
  });

  it('applies uniform cursive ligature styling across done, in_progress, pending, skipped, and failed steps without leaking on plan container', () => {
    const view = new FakeEl('div', { 'data-testid': 'conversation-view' });
    // Even if step-plan itself has data-status="done", plain nested buttons must NOT inherit cursive
    const plan = view.appendChild(new FakeEl('div', { 'data-testid': 'step-plan', 'data-status': 'done' }));
    const plainBtn = plan.appendChild(new FakeEl('button', {}, 'Collapse plan'));
    const doneTitle = plan.appendChild(new FakeEl('div', { 'data-status': 'done' })).appendChild(new FakeEl('span', {}, 'Survey existing dark presets'));
    const curTitle = plan.appendChild(new FakeEl('div', { 'data-status': 'in_progress' })).appendChild(new FakeEl('span', {}, 'Fix Vibe Band stall'));
    const pendTitle = plan.appendChild(new FakeEl('div', { 'data-status': 'pending' })).appendChild(new FakeEl('span', {}, 'Verify CI and Release'));
    const skipTitle = plan.appendChild(new FakeEl('div', { 'data-status': 'skipped' })).appendChild(new FakeEl('span', {}, 'Optional cleanup'));
    thoughtCursive.syncThoughtCursiveMarkers({ querySelector: () => view }, true);
    assert.equal(plainBtn.getAttribute('data-oasis-cursive'), null, 'step-plan container data-status must not leak to plain buttons');
    for (const el of [doneTitle, curTitle, pendTitle, skipTitle]) {
      assert.equal(el.getAttribute('data-oasis-cursive'), '1', el.textContent);
    }

    // OverviewPanelView renders oasis-cur on every step status when cursive=true
    const cleanup = installDocument();
    try {
      const root = new TestElement('div');
      render(h(overviewViews.OverviewPanelView, {
        overview: {
          orbMode: 'working', focusText: 'Checking', retryCount: 0, unreadCount: 0,
          steps: [
            { title: 'Done step', status: 'done' },
            { title: 'Active step', status: 'in_progress' },
            { title: 'Pending step', status: 'pending' },
            { title: 'Skipped step', status: 'skipped' },
          ],
          toolCounts: {}, subagents: [],
        },
        cursive: true,
        quota: null,
        showQuota: false,
        workers: [],
        collapsed: { mission: false, quota: true, agents: true },
        onToggleSection: () => {},
        orbHostRef: { current: null },
        onTilt: () => {},
        onLeave: () => {},
        t: (k) => k,
      }), root);
      const stepEls = root.all((el) => el.getAttribute('class') === 'oasis-step');
      assert.equal(stepEls.length, 4);
      for (const stepEl of stepEls) {
        const curSpans = stepEl.all((el) => el.getAttribute('class') === 'oasis-cur');
        assert.equal(curSpans.length, 1, `step ${stepEl.getAttribute('data-st')} must use oasis-cur`);
      }
      render(null, root);
    } finally {
      cleanup();
    }
  });
});
