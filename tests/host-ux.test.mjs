import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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
