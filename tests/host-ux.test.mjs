import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';
import { loadWorkspaceModule } from './_helpers.mjs';

const [host, protocol, studio, i18n, native, palette] = await Promise.all([
  loadWorkspaceModule('stage-ui'),
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('studio-ui'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('stage-ui', 'modules/native-page-state'),
  loadWorkspaceModule('stage-ui', 'modules/command-palette-view'),
]);

function fixture(scene = 'zen') {
  const config = protocol.createDefaultOasisConfig(scene);
  const state = { config };
  const calls = [];
  const labels = i18n.createOasisI18n('zh-CN');
  const ctx = {
    getState: () => state,
    syncPartial: (patch) => Object.assign(state, patch),
    doc: { documentElement: { lang: 'zh-CN' } },
    bridge: {},
    t: (...args) => labels.t(...args),
    isDark: () => false,
    toast: (_, tone) => calls.push(tone),
    openNativePage: (section) => calls.push(section),
    setScene: (id) => calls.push(id),
    patchConfig: (patch) => calls.push(patch),
    toggleMute: () => calls.push('mute'),
  };
  return { state, ctx, calls };
}

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node?.props) return [];
  if (typeof node.type === 'function') return elements(node.type(node.props));
  return [node, ...elements(node.props.children)];
}

describe('Oasis host interactions', () => {
  it('renders 4 purpose-built quick-control tabs (usage, zen, studio, stage) with tab-specific panels and dynamic Open Studio destinations', () => {
    const { state, ctx, calls } = fixture('stage');
    let activeTab = 'usage';
    const render = () => elements(host.ScenePopoverView({
      state, ctx, pos: { left: 12, bottom: 12, maxHeight: 320 }, nowMs: Date.now(),
      refreshing: false, activeTab, onSelectTab: (tab) => { activeTab = tab; },
      onRefreshQuota: () => calls.push('refresh'), onClose: () => calls.push('close'),
    }));
    const usageNodes = render();
    const usageButtons = usageNodes.filter((node) => node.type === 'button');
    const tabs = usageButtons.filter(({ props }) => props.role === 'tab');
    assert.equal(tabs.length, 4);
    assert.equal(tabs.filter(({ props }) => props['aria-selected']).length, 1);
    usageButtons.find(({ props }) => props['aria-keyshortcuts'] === 'Alt+Shift+M').props.onClick();
    usageButtons.find(({ props }) => props['aria-label'] === ctx.t('oasis.popover.refreshQuota')).props.onClick();
    usageButtons.find(({ props }) => props.class === 'oasis-foot').props.onClick();
    assert.deepEqual(calls, ['mute', 'refresh', 'close', 'stats']);

    // Switching tabs updates panel content and Open Studio destination without mutating scene
    calls.length = 0;
    const expectedDest = { usage: 'stats', zen: 'live', studio: 'atelier', stage: 'stage' };
    for (const tabId of ['zen', 'studio', 'stage']) {
      activeTab = tabId;
      const tabNodes = render();
      const tabBtns = tabNodes.filter((node) => node.type === 'button');
      tabBtns.find(({ props }) => props.class === 'oasis-foot').props.onClick();
      assert.deepEqual(calls.slice(-2), ['close', expectedDest[tabId]]);
      if (tabId === 'zen') {
        const applyBtn = tabBtns.find(({ props }) => props.class === 'oasis-apply-btn');
        assert.ok(applyBtn, 'Inactive scene tab exposes explicit Apply button');
        applyBtn.props.onClick();
        assert.equal(calls.at(-1), 'zen');
      }
      if (tabId === 'studio') {
        const selects = tabNodes.filter((n) => n.type === 'select');
        assert.equal(selects.length, 3);
        const acousticSel = selects.find((n) => n.props['aria-label'] === ctx.t('oasis.stage.acoustics'));
        const acousticVals = elements(acousticSel.props.children).filter((n) => n.type === 'option').map((n) => n.props.value);
        assert.ok(acousticVals.includes('tactile') && !acousticVals.includes('click'), 'Acoustics enum must use canonical tactile');
      }
      if (tabId === 'stage') {
        assert.ok(tabNodes.some((n) => n.type === 'select' && n.props['aria-label'] === ctx.t('oasis.stage.livingStage')));
        const typingGroup = tabNodes.find((n) => n.props?.['aria-label'] === ctx.t('oasis.piano.typingMode'));
        const typingBtns = elements(typingGroup.props.children).filter((n) => n.type === 'button');
        const typingLabels = typingBtns.map((b) => String(b.props.children));
        assert.ok(typingLabels.every((lbl) => !lbl.startsWith('oasis.')), `Raw i18n key leaked in typing mode: ${typingLabels.join(', ')}`);
        typingBtns[0].props.onClick();
        assert.deepEqual(calls.at(-1), { sensory: { pianoTypingMode: 'keymap' } });
        assert.equal(protocol.OasisConfigPatchSchema.safeParse(calls.at(-1)).success, true);
      }
    }
    activeTab = 'usage';
    state.config.telemetry.enabled = false;
    assert.equal(render().some(({ props }) => props['aria-label'] === ctx.t('oasis.popover.refreshQuota')), false);
  });

  it('routes every Studio destination exactly once in the keyboard palette and preserves old aliases', () => {
    const { ctx, calls } = fixture();
    const sessions = [
      { source: 'app', conversationId: 'a', title: 'Render an app' },
      { source: 'app', conversationId: 'a', title: 'Older app title' },
      { source: 'cli', conversationId: 'b', title: 'CLI-only task' },
    ];
    const items = host.buildCommandPaletteItems(ctx, sessions);
    const tabs = items.filter((item) => item.id.startsWith('tab:'));
    const expected = studio.STUDIO_DESTINATIONS.map((dest) => dest.id);
    for (const tab of tabs) tab.run();
    assert.deepEqual(calls, expected);
    assert.equal(new Set(calls).size, calls.length);
    assert.equal(items.filter((item) => item.id === 'conv:a').length, 1);
    assert.ok(!items.some((item) => item.id === 'conv:b'), 'the host route cannot open a CLI session');
    ctx.getState().config.telemetry.enabled = false;
    const noTelemetry = host.buildCommandPaletteItems(ctx, sessions);
    assert.equal(noTelemetry.some((item) => item.id.startsWith('conv:') || item.id === 'action:recap'), false);
    assert.equal(host.normalizeFullOasisSection('sensory'), 'stage');
    assert.equal(host.normalizeFullOasisSection('dashboard'), 'stats');
    assert.equal(host.normalizeFullOasisSection('constructor'), 'live');
    assert.deepEqual(host.searchNativePageKeywords('webdav ssh', ctx.t).map((hit) => hit.section), ['sync']);
  });

  it('protects IME confirmation, keeps selection in view, and does not dismiss the page while editing', () => {
    const { ctx, calls } = fixture();
    const view = palette.CommandPaletteView({
      ctx, query: '', selectedIdx: 0, items: host.buildCommandPaletteItems(ctx),
      onSelectIdx: (id, reveal) => calls.push([id, reveal]), onRun: () => calls.push('run'),
      onClose: () => calls.push('close'),
    });
    const send = (key, flags) => view.props.onKeyDown({ key, preventDefault() {}, stopPropagation() {}, ...flags });
    send('Enter', { isComposing: true });
    send('Escape', { keyCode: 229 });
    send('ArrowDown', { isComposing: true });
    assert.deepEqual(calls, []);
    send('ArrowDown');
    send('Enter');
    assert.deepEqual(calls, [[1, true], 'run']);
    const escape = { key: 'Escape' };
    assert.equal(native.canDismissNativePage(escape), true);
    assert.equal(native.canDismissNativePage({ ...escape, defaultPrevented: true }), false);
    assert.equal(native.canDismissNativePage({ ...escape, isComposing: true }), false);
    assert.equal(native.canDismissNativePage({ ...escape, composedPath: () => [{ closest: () => ({}) }] }), false);
  });

  it('respects each HUD toggle, exact quota reset boundaries and short viewports', () => {
    const { state } = fixture();
    const hud = host.createFooterHudModule();
    Object.assign(state.config.telemetry, { hudShowCtx: false, hudShowQuota: false });
    assert.equal(hud.shouldEnable(state), false);
    state.config.telemetry.hudShowExportMd = true;
    assert.equal(hud.shouldEnable(state), true);
    state.config.telemetry.enabled = false;
    assert.equal(hud.shouldEnable(state), false);
    const now = Date.UTC(2026, 2, 20);
    assert.equal(host.formatQuotaCountdown(new Date(now + 3_600_000).toISOString(), undefined, now), '1h');
    assert.equal(host.formatQuotaCountdown(new Date(now + 1).toISOString(), undefined, now), '<1m');
    assert.equal(host.formatQuotaCountdown(new Date(now).toISOString(), undefined, now), 'resetting');
    const pos = host.clampPopoverPosition({ win: { innerWidth: 275, innerHeight: 180 }, width: 320 });
    assert.ok(pos.bottom + pos.maxHeight <= 168);
  });

  it('uses real host settings while connecting and never suggests a fabricated quota', () => {
    const { state, ctx } = fixture('studio');
    state.config.sensory.pianoMode = 'cyberpunk';
    const initial = native.buildFallbackSnapshot(ctx);
    assert.equal(initial.sensory.pianoMode, 'cyberpunk');
    assert.equal(initial.voice, 'off');
    assert.equal(initial.hostAppearance.lang, 'zh-CN');
    assert.equal(initial.quota.fiveHourRemaining, null);
    assert.equal(initial.quota.sevenDayRemaining, null);
  });

  it('masks an old native snapshot immediately when host telemetry or focus is switched off', () => {
    const { state, ctx } = fixture('studio');
    const base = native.buildFallbackSnapshot(ctx);
    base.sessions = [{ conversationId: 'cached' }];
    base.requests = [{ id: 'old' }];
    base.chronometer.todayMinutes = 32;
    const live = native.resolveNativeSnapshot(ctx, base, false, null);
    assert.equal(live.sessions.length, 1);
    assert.equal(native.resolveNativeSnapshot(ctx, base, false, live), live);
    state.config.telemetry.focusChronometer = false;
    const paused = native.resolveNativeSnapshot(ctx, base, false, live);
    assert.equal(paused.focusEnabled, false);
    assert.equal(paused.chronometer.todayMinutes, 0);
    assert.equal(paused.requests.length, 1);
    state.config.telemetry.enabled = false;
    const hidden = native.resolveNativeSnapshot(ctx, base, false, paused);
    assert.equal(hidden.telemetryEnabled, false);
    assert.deepEqual(hidden.sessions, []);
    assert.deepEqual(hidden.requests, []);
    assert.equal(base.sessions.length, 1);
  });

  it('honors opt-out while mirroring and propagates changes without a new RPC', () => {
    const { state, ctx } = fixture('stage');
    state.isScreenMirrored = true;
    state.config.sensory.autoMuteOnMirror = false;
    const base = native.buildFallbackSnapshot(ctx);
    assert.equal(base.sensory.screenMirrored, false);
    state.config.sensory.autoMuteOnMirror = true;
    const silent = native.resolveNativeSnapshot(ctx, base, false, base);
    assert.equal(silent.sensory.screenMirrored, true);
    state.isScreenMirrored = false;
    assert.equal(native.resolveNativeSnapshot(ctx, base, false, silent).sensory.screenMirrored, false);
  });

  it('keeps voice selection silent and disables the Studio preview during automatic mirroring mute', async (t) => {
    const { h, render, OasisApp } = await loadStudio();
    const restore = installDocument();
    const root = new TestElement('div');
    t.after(() => { render(null, root); restore(); });
    const writes = [];
    const { state, ctx } = fixture('studio');
    const transport = { updateSettings: async (patch) => writes.push(patch) };
    const mount = () => render(h(OasisApp, {
      layoutMode: 'full', initialSection: 'stage', externalSnapshot: native.buildFallbackSnapshot(ctx), transport,
    }), root);
    mount();
    const voice = root.all((el) => el.tagName === 'select' && el.all((option) => option.value === 'grand').length)[0];
    voice.value = 'rain';
    await voice.fire('change');
    assert.deepEqual(writes, [{ voice: 'rain', muted: true }]);
    state.isScreenMirrored = true;
    state.config.sensory.autoMuteOnMirror = true;
    mount();
    await new Promise(setImmediate);
    const play = root.by('class', 'oasis-btn primary oasis-stage-listen');
    assert.notEqual(play.getAttribute('disabled'), null);
    state.isScreenMirrored = false;
    mount();
    await new Promise(setImmediate);
    assert.equal(play.getAttribute('disabled'), null);
  });

  it('actually enables a voice from both silent defaults, preserves volume and leaves visuals intact', () => {
    const doc = { documentElement: { style: {} }, body: null, querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, removeEventListener() {} };
    const win = { location: { pathname: '/' }, addEventListener() {}, removeEventListener() {} };
    for (const scene of ['zen', 'studio', 'stage']) {
      const config = protocol.createDefaultOasisConfig(scene);
      config.sensory.volume = 0;
      const runtime = new host.StageRuntime({ config }, {}, doc, win);
      try {
        const ctx = runtime.getContext();
        ctx.toggleMute();
        const { sensory } = ctx.getState().config;
        assert.equal(sensory.muted, scene === 'stage');
        assert.equal(sensory.acousticEngine, 'felt');
        assert.equal(sensory.volume, 0);
        assert.equal(sensory.pianoMode, config.sensory.pianoMode);
        ctx.toggleMute();
        assert.equal(ctx.getState().config.sensory.muted, scene !== 'stage');
      } finally { runtime.teardownAll(); }
    }
  });

  it('rolls back failed settings writes without undoing a newer host update', async () => {
    const { state, ctx, calls } = fixture();
    ctx.bridge.rpc = async () => { throw new Error('offline'); };
    await host.applyStageSettings(ctx, 'stage');
    assert.equal(state.config.scene, 'zen');
    const write = host.applyStageSettings(ctx, 'stage');
    ctx.syncPartial({ config: protocol.createDefaultOasisConfig('studio') });
    await write;
    assert.equal(state.config.scene, 'studio');
    assert.deepEqual(calls, ['error', 'error']);
  });

  it('resets built-in CSS via the daemon and avoids destructive writes on older bridges', async () => {
    const { ctx, calls } = fixture();
    const transport = host.createStageRpcTransport(ctx);
    let metadata = { css: 'custom' };
    ctx.bridge.rpc = async (method, params) => {
      if (method === 'theme.listCustomCss') return metadata;
      calls.push({ method, params });
      metadata = { ...metadata, css: 'original' };
      return { ok: true };
    };
    await assert.rejects(transport.resetCustomCss('default'), { message: ctx.t('oasis.atelier.resetFailed') });
    assert.equal(calls.length, 0);
    metadata.builtin = true;
    assert.deepEqual(await transport.resetCustomCss('default'), { ok: true, css: 'original' });
    assert.deepEqual(calls, [{ method: 'theme.saveCustomCss', params: { id: 'default', css: '', reset: true } }]);
  });

  it('fetches local-day totals for the clipboard and refuses to substitute seven-day usage on failure', async () => {
    const { state, ctx } = fixture();
    const writes = [];
    state.telemetry = { usage: { window: '7d', totalRequests: 777 } };
    ctx.win = { navigator: { clipboard: { writeText: async (text) => writes.push(text) } } };
    ctx.bridge.rpc = async (method, params) => {
      assert.equal(method, 'telemetry.getUsageSummary');
      assert.deepEqual(params, { window: 'today' });
      return { window: 'today', totalRequests: 13 };
    };
    assert.equal(await host.copyDailyFocusRecap(state, null, ctx), true);
    assert.match(writes[0], /13 requests/);
    assert.doesNotMatch(writes[0], /777 requests/);
    ctx.bridge.rpc = async () => { throw new Error('offline'); };
    assert.equal(await host.copyDailyFocusRecap(state, null, ctx), false);
    assert.equal(writes.length, 1);
  });
});

describe('Quick Controls', () => {
  function panel(tab, scene = 'stage') {
    const fixtureState = fixture(scene);
    const { state, ctx } = fixtureState;
    const render = () => elements(host.ScenePopoverView({
      state, ctx, pos: { left: 12, bottom: 12, maxHeight: 320 }, nowMs: 10000, refreshing: false,
      activeTab: tab, onSelectTab: (id) => { tab = id; }, onRefreshQuota() {}, onClose() {},
    }));
    const control = (key) => render().find((node) => node.props['aria-label'] === ctx.t(key));
    return { ...fixtureState, render, control };
  }

  it('supports roving arrow navigation without activating scenes or swallowing IME', () => {
    const { render, calls } = panel('usage');
    const tabs = () => render().filter((n) => n.props.role === 'tab');
    const selected = () => tabs().find((n) => n.props['aria-selected']);
    const press = (key, flags) => selected().props.onKeyDown({
      key, currentTarget: {}, stopPropagation() {}, preventDefault() {}, ...flags,
    });
    assert.deepEqual(tabs().map((n) => n.props.tabIndex), [0, -1, -1, -1]);
    press('ArrowRight', { isComposing: true });
    press('ArrowLeft', { altKey: true });
    assert.equal(selected().props.id, 'oasis-tab-usage');
    for (const [key, tab] of [['ArrowLeft', 'stage'], ['ArrowRight', 'usage'], ['End', 'stage'], ['Home', 'usage']]) {
      press(key);
      const pane = render().find((n) => n.props.role === 'tabpanel');
      assert.equal(selected().props.id, 'oasis-tab-' + tab);
      assert.equal(pane.props['aria-labelledby'], selected().props.id);
      assert.equal(pane.props.id, selected().props['aria-controls']);
    }
    assert.deepEqual(calls, []);
  });

  it('applies the full preset, preserves mute on voice changes and offers one sound toggle', () => {
    const { control, calls, state } = panel('studio', 'zen');
    const theme = control('oasis.theme.applyToHost');
    theme.props.onChange({ target: { value: 'obsidian' } });
    assert.equal(calls[0].theme.params.mode, 'dark');
    assert.equal(calls[0].theme.applyToHost, true);
    assert.ok(calls[0].theme.params.baseL < 0.3);
    theme.props.onChange({ target: { value: 'native' } });
    assert.deepEqual(calls[1], { theme: { resetToNative: true } });
    const voice = control('oasis.stage.acoustics');
    voice.props.onChange({ target: { value: 'native-grand' } });
    assert.deepEqual(calls[2], { sensory: { acousticEngine: 'native-grand', nativeAudioBridge: true } });
    assert.ok(state.config.sensory.muted);
    for (const call of calls) assert.ok(protocol.OasisConfigPatchSchema.safeParse(call).success);
    const zen = panel('zen', 'zen').render();
    assert.equal(zen.filter((n) => n.props.role === 'switch').length, 2);
    assert.equal(zen.filter((n) => n.props['aria-keyshortcuts'] === 'Alt+Shift+M').length, 1);
    assert.ok(!zen.some((n) => n.props.class === 'oasis-apply-btn'));
  });

  it('does not start audio when choosing a timbre from the silent Studio default', () => {
    const { control, calls, state } = panel('studio', 'studio');
    assert.equal(state.config.sensory.acousticEngine, 'off');
    assert.equal(state.config.sensory.muted, false);
    control('oasis.stage.acoustics').props.onChange({ target: { value: 'rain' } });
    assert.deepEqual(calls[0], { sensory: { acousticEngine: 'rain', muted: true } });
    assert.equal(protocol.OasisConfigPatchSchema.safeParse(calls[0]).success, true);
  });

  it('stops an active sample and shows the chosen custom companion', () => {
    const { state, ctx, control, calls } = panel('stage');
    Object.assign(state.config.sensory, { pianoTypingMode: 'melody', entityMode: 'companion', activeEntityPackId: 'custom' });
    state.entityPack = { id: 'custom', name: 'My pack' };
    ctx.isMelodyPreviewing = () => true;
    ctx.previewMelodyTrack = () => calls.push('play');
    ctx.stopMelodyPreview = () => calls.push('stop');
    control('oasis.piano.stopPreview').props.onClick();
    assert.deepEqual(calls, ['stop']);
    const select = control('oasis.stage.companion');
    assert.equal(select.props.value, 'custom');
    assert.ok(elements(select.props.children).some((n) => n.props.children === 'My pack'));
    state.isScreenMirrored = true;
    state.config.sensory.autoMuteOnMirror = true;
    ctx.isMelodyPreviewing = () => false;
    assert.equal(control('oasis.pill.autoZen').props.disabled, true);
  });

  it('stops quota polling off-tab and ignores late failures after closing and reopening', async (t) => {
    const restore = installDocument();
    t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_000_000 });
    const { state, ctx, calls } = fixture();
    state.quota = { source: 'agy-cli', fetchedAt: Date.now(), groups: [] };
    const container = new TestElement('div');
    let focus;
    container.querySelector = () => ({ focus: () => { focus = 'usage'; } });
    const pending = [];
    let ctrl, close;
    const mod = host.createScenePopoverModule((c) => { ctrl = c; });
    Object.assign(ctx, {
      doc: { body: new TestElement('body'), activeElement: { isConnected: true, focus: () => { focus = 'host'; } } },
      win: { innerWidth: 280, innerHeight: 240 },
      anchors: { mountShadowHost: () => ({ container, host: new TestElement('div'), dispose() {} }) },
      floating: {
        register: (entry) => { close = entry.onClose; return () => {}; },
        hasOpenModal: () => false, close: () => close(), open() {},
      },
      refreshQuota: (force) => new Promise((resolve) => pending.push({ force, resolve })),
    });
    mod.mount(ctx);
    t.after(() => { mod.dispose(); restore(); });
    ctrl.toggle();
    assert.equal(focus, 'usage');
    await container.by('id', 'oasis-tab-stage').fire('click');
    t.mock.timers.tick(120_000);
    assert.deepEqual(pending, []);
    await container.by('id', 'oasis-tab-usage').fire('click');
    assert.deepEqual(pending.map((r) => r.force), [false]);
    pending[0].resolve(state.quota);
    await new Promise(setImmediate);
    await container.by('aria-label', ctx.t('oasis.popover.refreshQuota')).fire('click');
    assert.deepEqual(pending.map((r) => r.force), [false, true]);
    ctrl.toggle();
    assert.equal(focus, 'host');
    ctrl.toggle();
    pending[1].resolve(null);
    await new Promise(setImmediate);
    assert.deepEqual(calls, []);
    ctrl.toggle();
    t.mock.timers.tick(120_000);
    assert.equal(pending.length, 2);
    assert.equal(container.childNodes.length, 0);
  });

  it('shows only valid quota windows from the most recent sample and preserves true 0%', () => {
    const { state, render } = panel('usage');
    const bucket = { id: 'a', window: '5h', remainingFraction: 0.86 };
    state.quota = { fetchedAt: 5000, primary5h: bucket };
    state.telemetry = { quota: { fetchedAt: 8000, groups: [{ id: 'g', buckets: [
      { ...bucket, id: 'b', resetTime: new Date(10000).toISOString() },
      { ...bucket, id: 'c', remainingFraction: 0 },
    ] }] } };
    const rows = render().filter((n) => n.props.class === 'oasis-remaining');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].props['data-low'], '1');
    assert.match(rows[0].props.children, /0%/);
  });
});
