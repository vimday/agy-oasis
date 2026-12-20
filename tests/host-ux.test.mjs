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

function fixture(scene = 'studio', lang = 'zh-CN') {
  const config = protocol.createDefaultOasisConfig(scene);
  const state = { config };
  const calls = [];
  const labels = i18n.createOasisI18n(lang);
  const ctx = {
    getState: () => state,
    syncPartial: (patch) => Object.assign(state, patch),
    doc: { documentElement: { lang } },
    bridge: {},
    t: (...args) => labels.t(...args),
    isDark: () => false,
    toast: (_, tone) => calls.push(tone),
    openNativePage: (section) => calls.push(section),
    openSidecarPane: () => { calls.push('sidecar'); return Promise.resolve(true); },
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

function textOf(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (!node?.props) return '';
  if (typeof node.type === 'function') return textOf(node.type(node.props));
  return textOf(node.props.children);
}

describe('Oasis host interactions', () => {
  it('renders 4-tab Quick Controls with brand mark, zero raw i18n keys, 14 themes, Zod-valid patches, 2-col quota KPIs and dynamic Open Studio links', () => {
    const { state, ctx, calls } = fixture('stage', 'zh-CN');
    state.quota = {
      source: 'agy-cli', fetchedAt: Date.now(), accountPlan: 'Pro',
      groups: [{
        id: 'primary', label: 'Pro',
        buckets: [
          { id: 'b5h', window: '5h', remainingFraction: 0.72, resetTime: new Date(Date.now() + 3600_000).toISOString() },
          { id: 'bwk', window: 'weekly', remainingFraction: 0.18, resetTime: new Date(Date.now() + 86400_000).toISOString() },
        ],
      }],
    };
    const renderTab = (activeTab) => {
      const vnode = host.ScenePopoverView({
        state, ctx, pos: { left: 12, bottom: 12, maxHeight: 420 }, nowMs: Date.now(),
        refreshing: false, activeTab, onSelectTab: (tab) => calls.push(`tab:${tab}`),
        onRefreshQuota: () => calls.push('refresh'), onClose: () => calls.push('close'),
      });
      return { nodes: elements(vnode), text: textOf(vnode) };
    };

    const expectedDest = { usage: 'stats', zen: 'live', studio: 'atelier', stage: 'stage' };
    for (const [tab, dest] of Object.entries(expectedDest)) {
      const { nodes, text } = renderTab(tab);
      assert.doesNotMatch(text, /oasis\.[a-z]/i, `raw i18n key leaked on tab ${tab}: ${text}`);
      const tabs = nodes.filter((n) => n.props.role === 'tab');
      assert.deepEqual(tabs.map((n) => n.props.id), ['oasis-tab-usage', 'oasis-tab-zen', 'oasis-tab-studio', 'oasis-tab-stage']);
      assert.equal(tabs.find((n) => n.props.id === 'oasis-tab-stage').props['aria-current'], 'true');
      const foot = nodes.find((n) => n.props.class === 'oasis-foot');
      assert.equal(foot.props['data-open-page'], dest);
      foot.props.onClick();
      assert.deepEqual(calls.slice(-2), ['close', dest]);
    }

    // Header brand + sound + sidecar + Usage 2-col KPI quota & weekly styling
    const usage = renderTab('usage').nodes;
    assert.ok(usage.some((n) => n.type === 'strong' && n.props.children === ctx.t('oasis.brand')));
    assert.equal(usage.filter((n) => n.props.class === 'oasis-qrow').length, 2);
    assert.equal(usage.filter((n) => n.props.class === 'oasis-qtrack' && n.props['data-week'] === '1').length, 1);
    assert.equal(usage.filter((n) => n.props.class === 'oasis-remaining' && n.props['data-low'] === '1').length, 1);
    assert.ok(host.POPOVER_CSS.includes('.oasis-pop .oasis-btn'));
    usage.find((n) => n.props['aria-keyshortcuts'] === 'Alt+Shift+M').props.onClick();
    usage.find((n) => n.props['aria-label'] === ctx.t('oasis.popover.refreshQuota')).props.onClick();
    usage.find((n) => n.props.class === 'oasis-foot oasis-foot-side').props.onClick();
    assert.deepEqual(calls.slice(-4), ['mute', 'refresh', 'close', 'sidecar']);

    // Zen tab: apply banner + border beam / perimeter ring switches
    const patches = [];
    ctx.patchConfig = (p) => patches.push(p);
    const zen = renderTab('zen').nodes;
    zen.find((n) => n.props['data-apply-scene'] === 'zen').props.onClick();
    assert.equal(calls.at(-1), 'zen');
    for (const sw of zen.filter((n) => n.props.role === 'switch')) sw.props.onClick();

    // Studio tab: 14 themes in Light (4) / Dark (10) optgroups + acoustics (tactile) + visualizer
    const studioNodes = renderTab('studio').nodes;
    const selects = studioNodes.filter((n) => n.type === 'select');
    const themeSelect = selects[0];
    const groups = elements(themeSelect.props.children).filter((n) => n.type === 'optgroup');
    assert.equal(groups.length, 2);
    assert.equal(elements(groups[0].props.children).filter((n) => n.type === 'option').length, 4);
    assert.equal(elements(groups[1].props.children).filter((n) => n.type === 'option').length, 10);
    themeSelect.props.onChange({ target: { value: 'latte' } });
    themeSelect.props.onChange({ target: { value: 'native' } });
    selects[1].props.onChange({ target: { value: 'tactile' } });
    selects[2].props.onChange({ target: { value: 'spacewalk' } });

    // Stage tab: living stage, keymap/melody mode, 10-track selector + companion
    const stageNodes = renderTab('stage').nodes;
    const stageSelects = stageNodes.filter((n) => n.type === 'select');
    stageSelects[0].props.onChange({ target: { value: 'hybrid' } });
    const keymapBtn = stageNodes.find((n) => n.type === 'button' && n.props.children === ctx.t('oasis.piano.modeKeymap'));
    keymapBtn.props.onClick();
    const trackOptions = elements(stageSelects[1].props.children).filter((n) => n.type === 'option');
    assert.equal(trackOptions.length, 10);
    stageSelects[1].props.onChange({ currentTarget: { value: 'prelude-c' } });
    stageSelects[2].props.onChange({ currentTarget: { value: 'builtin:nyx' } });

    assert.ok(patches.length >= 9);
    for (const p of patches) {
      assert.equal(protocol.OasisConfigPatchSchema.safeParse(p).success, true, JSON.stringify(p));
    }
    assert.ok(patches.some((p) => p.sensory?.pianoTypingMode === 'keymap'));
    assert.ok(patches.some((p) => p.sensory?.acousticEngine === 'tactile'));

    state.config.telemetry.enabled = false;
    assert.equal(renderTab('usage').nodes.some(({ props }) => props['aria-label'] === ctx.t('oasis.popover.refreshQuota')), false);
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
    Object.assign(state.config.telemetry, { hudShowCtx: false, hudShowQuota: false, hudShowSpeed: false });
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
    assert.equal(initial.voice, 'felt');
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
    state.config.sensory.acousticEngine = 'off';
    state.config.sensory.muted = false;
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
    assert.equal(state.config.scene, 'studio');
    const write = host.applyStageSettings(ctx, 'stage');
    ctx.syncPartial({ config: protocol.createDefaultOasisConfig('zen') });
    await write;
    assert.equal(state.config.scene, 'zen');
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
  function panel(scene = 'stage', activeTab = 'usage') {
    const fixtureState = fixture(scene);
    const { state, ctx, calls } = fixtureState;
    const render = (tab = activeTab) => elements(host.ScenePopoverView({
      state, ctx, pos: { left: 12, bottom: 12, maxHeight: 320 }, nowMs: 10000, refreshing: false,
      activeTab: tab, onSelectTab: (next) => calls.push(next), onRefreshQuota() {}, onClose() {},
    }));
    const control = (key, tab = activeTab) => render(tab).find((node) => node.props['aria-label'] === ctx.t(key));
    return { ...fixtureState, render, control };
  }

  it('supports roving tabindex keyboard navigation across the 4 tabs, including wraparound and IME guards', () => {
    const { render, calls } = panel('studio', 'usage');
    const tabs = render().filter((n) => n.props.role === 'tab');
    assert.deepEqual(tabs.map((b) => b.props.id), ['oasis-tab-usage', 'oasis-tab-zen', 'oasis-tab-studio', 'oasis-tab-stage']);
    assert.deepEqual(tabs.map((b) => b.props['aria-selected']), [true, false, false, false]);
    assert.deepEqual(tabs.map((b) => b.props.tabIndex), [0, -1, -1, -1]);
    assert.equal(tabs[2].props['aria-current'], 'true');
    const focus = [];
    const currentTarget = { parentElement: { querySelectorAll: () => tabs.map((_, i) => ({ focus: () => focus.push(i) })) } };
    const press = (key, flags) => tabs[0].props.onKeyDown({ key, currentTarget, stopPropagation() {}, preventDefault() {}, ...flags });
    press('ArrowRight', { isComposing: true });
    press('ArrowLeft', { altKey: true });
    press('ArrowLeft'); press('ArrowRight'); press('Home'); press('End');
    assert.deepEqual(focus, [3, 1, 0, 3]);
    assert.deepEqual(calls, ['stage', 'zen', 'usage', 'stage']);
  });

  it('matches Command Palette audio icon to mute/unmute state, uses adaptive landscape CSS vars, high-contrast heatmap, accent scene dot, and localized boot HTML', async (t) => {
    const { state, ctx } = fixture('studio', 'en');
    const audioPaths = () => {
      const items = host.buildCommandPaletteItems(ctx);
      const view = palette.CommandPaletteView({
        ctx, query: '', selectedIdx: 0, items,
        inputRef() {}, onQuery() {}, onSelectIdx() {}, onRun() {}, onClose() {},
      });
      const audioOpt = elements(view).find((n) => n.props.role === 'option' && (n.props.title === ctx.t('oasis.audio.unmute') || n.props.title === ctx.t('oasis.audio.mute') || n.props.title === ctx.t('oasis.pill.autoZen')));
      return elements(audioOpt).filter((n) => n.type === 'path').map((n) => n.props.d).join('|');
    };
    const unmutePaths = audioPaths();
    assert.ok(unmutePaths.includes('A3.4 3.4'), 'muted state (Unmute action) renders IconVolume');
    state.config.sensory.muted = false;
    const mutePaths = audioPaths();
    assert.ok(mutePaths.includes('10.8 6L14 9.8'), 'audible state (Mute action) renders IconMute');
    assert.notEqual(unmutePaths, mutePaths);
    state.isScreenMirrored = true;
    assert.equal(audioPaths(), mutePaths, 'suppressed Auto-Zen renders IconMute');

    // FocusLandscape adaptive CSS vars (live Studio) vs FocusPostcard standalone hex
    const { h, render, OasisApp, createDefaultSnapshot } = await loadStudio();
    const restore = installDocument();
    const mountRoot = new TestElement('div');
    t.after(() => { render(null, mountRoot); restore(); });
    const snap = {
      ...createDefaultSnapshot(), language: 'en', hostAppearance: { isDark: true },
      heatmap: [{ date: '2026-12-20', turns: 12, focusMinutes: 65, level: 4 }],
    };
    render(h(OasisApp, { layoutMode: 'full', initialSection: 'live', externalSnapshot: snap, transport: {} }), mountRoot);
    const liveStops = mountRoot.by('class', 'oasis-landscape').all((n) => n.tagName === 'stop').map((n) => n.getAttribute('stop-color'));
    assert.ok(liveStops.length > 0 && liveStops.every((c) => String(c).startsWith('var(--focus-')), 'live FocusLandscape uses --focus-* vars');
    await mountRoot.by('data-page', 'stats').fire('click');
    await mountRoot.by('class', 'oasis-postcard').firstChild.fire('click');
    const cardStops = mountRoot.by('class', 'oasis-print-art').all((n) => n.tagName === 'stop').map((n) => n.getAttribute('stop-color'));
    assert.ok(cardStops.length > 0 && cardStops.every((c) => !String(c).includes('var(--')), 'FocusPostcard uses standalone hex colors');

    // Heatmap contrast stops & accent scene dot
    assert.ok(studio.STUDIO_CSS.includes('--heat: 16%') && studio.STUDIO_CSS.includes('--heat: 34%') && studio.STUDIO_CSS.includes('--heat: 58%') && studio.STUDIO_CSS.includes('--heat: 84%'));
    assert.ok(studio.SCENE_PICKER_STYLES.includes('background: var(--oasis-accent)'));
    assert.ok(!studio.SCENE_PICKER_STYLES.includes('#10b981'));

    // Localized Studio shell boot HTML
    const zhHtml = studio.renderStudioShellHtml({ language: 'zh-CN' });
    assert.ok(zhHtml.includes('正在连接 Sidecar…') && zhHtml.includes('>重试</button>'));
    const twHtml = studio.renderStudioShellHtml({ language: 'zh-TW' });
    assert.ok(twHtml.includes('正在連線 Sidecar…') && twHtml.includes('>重試</button>'));
    const enHtml = studio.renderStudioShellHtml({ language: 'en' });
    assert.ok(enHtml.includes('Connecting to sidecar…') && enHtml.includes('>Retry</button>') && enHtml.includes('navigator.language'));
  });

  it('routes theme changes through the palette with a complete preset and native reset', () => {
    const { ctx, calls } = fixture();
    const palette = host.buildCommandPaletteItems(ctx);
    palette.find((c) => c.id === 'theme:obsidian').run();
    assert.equal(calls[0].theme.params.mode, 'dark');
    assert.equal(calls[0].theme.applyToHost, true);
    assert.ok(calls[0].theme.params.baseL < 0.3);
    palette.find((c) => c.id === 'theme:native').run();
    assert.deepEqual(calls[1], { theme: { resetToNative: true } });
    for (const call of calls) assert.ok(protocol.OasisConfigPatchSchema.safeParse(call).success);
  });

  it('changing tracks never overrides silence, active previews or mirroring', () => {
    for (const scene of ['zen', 'studio', 'stage']) {
      const { state, ctx, calls } = fixture(scene);
      ctx.isMelodyPreviewing = () => true;
      ctx.previewMelodyTrack = () => calls.push('play');
      ctx.stopMelodyPreview = () => calls.push('stop');
      const track = host.buildCommandPaletteItems(ctx).find((c) => c.id === 'track:prelude-c');
      const patch = { sensory: { pianoTypingMode: 'melody', pianoMelodyTrack: 'prelude-c' } };
      assert.ok(protocol.OasisConfigPatchSchema.safeParse(patch).success);
      track.run();
      assert.deepEqual(calls, scene === 'stage' ? ['stop', patch, 'play'] : ['stop', patch]);
      calls.length = 0;
      state.config.sensory.autoMuteOnMirror = true;
      state.isScreenMirrored = true;
      track.run();
      assert.deepEqual(calls, ['stop', patch]);
    }
  });

  it('prevents copying a recap when focus is disabled during a slow request', async () => {
    const { state, ctx } = fixture();
    const writes = [];
    ctx.win = { navigator: { clipboard: { writeText: async (text) => writes.push(text) } } };
    ctx.bridge.rpc = async () => {
      state.config.telemetry.focusChronometer = false;
      return { window: 'today', totalRequests: 1 };
    };
    assert.equal(await host.copyDailyFocusRecap(state, null, ctx), false);
    assert.deepEqual(writes, []);
    assert.ok(!host.buildCommandPaletteItems(ctx).some((item) => item.id === 'action:recap'));
  });

  it('stops polling when hidden or disabled and ignores late failures after closing and reopening', async (t) => {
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
      doc: Object.assign(new TestElement('document'), { body: new TestElement('body'), activeElement: { isConnected: true, focus: () => { focus = 'host'; } } }),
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
    ctx.doc.hidden = true;
    await ctx.doc.fire('visibilitychange');
    t.mock.timers.tick(120_000);
    assert.deepEqual(pending, []);
    state.config.telemetry.enabled = false;
    ctx.doc.hidden = false;
    await ctx.doc.fire('visibilitychange');
    mod.update(ctx);
    t.mock.timers.tick(120_000);
    assert.deepEqual(pending, []);
    state.config.telemetry.enabled = true;
    mod.update(ctx);
    assert.deepEqual(pending.map((r) => r.force), [false]);
    pending[0].resolve(state.quota);
    await new Promise(setImmediate);
    await container.by('aria-label', ctx.t('oasis.popover.refreshQuota')).fire('click');
    assert.deepEqual(pending.map((r) => r.force), [false, true]);
    ctrl.toggle();
    assert.equal(focus, 'host');
    assert.equal(ctx.doc.listeners.has('visibilitychange'), false);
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
    const { state, render } = panel();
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
