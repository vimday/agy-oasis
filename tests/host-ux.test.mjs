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
  it('shows modes, quota and direct page links in one panel, with no second set of preference editors', () => {
    const { state, ctx, calls } = fixture('stage', 'zh-CN');
    state.quota = {
      source: 'agy-cli', fetchedAt: Date.now(), accountPlan: 'Pro',
      groups: [{ id: 'primary', label: 'Pro', buckets: [
        { id: 'b5h', window: '5h', remainingFraction: 0.72, resetTime: new Date(Date.now() + 3600_000).toISOString() },
        { id: 'bwk', window: 'weekly', remainingFraction: 0.18, resetTime: new Date(Date.now() + 86400_000).toISOString() },
      ] }],
    };
    const draw = () => host.ScenePopoverView({
      state, ctx, pos: { left: 12, bottom: 12, maxHeight: 420 }, nowMs: Date.now(),
      refreshing: false, onRefreshQuota: () => calls.push('refresh'), onClose: () => calls.push('close'),
    });
    const nodes = elements(draw());
    const modes = nodes.filter((n) => n.props['data-scene']);
    assert.doesNotMatch(textOf(draw()), /oasis\.[a-z]/i);
    assert.ok(nodes.some((n) => n.type === 'strong' && n.props.children === 'Oasis'));
    assert.equal(nodes.filter((n) => ['tab','switch'].includes(n.props.role)).length, 0);
    assert.deepEqual(nodes.filter(n => n.type === 'select').map(n => n.props['data-quick']), ['track']);
    assert.deepEqual(modes.map((n) => n.props['data-scene']), ['zen','studio','stage']);
    assert.deepEqual(modes.map((n) => n.props['aria-pressed']), [false, false, true]);
    for (const mode of modes) {
      const id = mode.props['data-scene'];
      assert.ok(textOf(mode).includes(ctx.t('oasis.mode.' + id + 'Hint')));
      assert.match(elements(mode).find((n) => n.type === 'img').props.src, /^data:image\/svg\+xml/);
      mode.props.onClick();
    }
    assert.deepEqual(calls, ['zen','studio'], 'current mode is idempotent, all other modes switch directly');
    assert.equal(nodes.filter((n) => n.props.class === 'oasis-qrow').length, 2);
    assert.equal(nodes.filter((n) => n.props.class === 'oasis-qtrack' && n.props['data-week'] === '1').length, 1);
    assert.equal(nodes.filter((n) => n.props.class === 'oasis-remaining' && n.props['data-low'] === '1').length, 1);
    nodes.find((n) => n.props['aria-keyshortcuts'] === 'Alt+Shift+M').props.onClick();
    nodes.find((n) => n.props['aria-label'] === ctx.t('oasis.popover.refreshQuota')).props.onClick();
    nodes.find((n) => n.props['aria-label'] === ctx.t('oasis.popover.openSidecar')).props.onClick();
    assert.deepEqual(calls.slice(-4), ['mute', 'refresh', 'close', 'sidecar']);
    const links = nodes.filter((n) => n.props['data-open-page']);
    assert.deepEqual(links.map((n) => n.props['data-open-page']), ['live','stats','atelier','stage']);
    for (const link of links) {
      link.props.onClick();
      assert.deepEqual(calls.slice(-2), ['close', link.props['data-open-page']]);
    }
    state.config.telemetry.enabled = false;
    state.config.sensory.muted = true;
    assert.equal(elements(draw()).some(({ props }) => props['aria-label'] === ctx.t('oasis.popover.refreshQuota')), false);
    assert.ok(textOf(draw()).includes(ctx.t('oasis.mode.custom')));
    // Clicking • Customized restores current mode defaults in-place instead of opening Modes page
    elements(draw()).find((n) => n.props.class === 'oasis-custom-mark').props.onClick();
    assert.equal(calls.at(-1), state.config.scene);
    assert.ok(!textOf(draw()).includes(ctx.t('oasis.mode.stageHint')));
    state.config.sensory.autoMuteOnMirror = true;
    state.isScreenMirrored = true;
    assert.ok(elements(draw()).find((n) => n.props['aria-keyshortcuts'] === 'Alt+Shift+M').props.disabled);
    const n = calls.length;
    nodes.find((n) => n.props['aria-keyshortcuts'] === 'Alt+Shift+M').props.onClick();
    assert.equal(calls.length, n, 'mirror suppression also protects a stale button');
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
    Object.assign(state.config.telemetry, { hudShowCtx: false, hudShowCache: false, hudShowQuota: false, hudShowSpeed: false });
    assert.equal(hud.shouldEnable(state), false);
    state.config.telemetry.hudShowCache = true;
    assert.equal(hud.shouldEnable(state), true);
    state.config.telemetry.hudShowCache = false;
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
    await root.by('class', 'oasis-piano-toggle').fire('click');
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
  function panel(scene = 'stage') {
    const data = fixture(scene);
    const render = () => elements(host.ScenePopoverView({
      state: data.state, ctx: data.ctx, pos: { left: 12, bottom: 12, maxHeight: 320 }, nowMs: 10000, refreshing: false,
      onRefreshQuota() {}, onClose() {},
    }));
    return { ...data, render };
  }

  it('keyboard exploration never applies a preset or starts sound', () => {
    const { render, calls } = panel('studio');
    const buttons = render().filter((n) => n.props['data-scene']);
    const focus = [];
    const currentTarget = { parentElement: { querySelectorAll: () => buttons.map((_, i) => ({ focus: () => focus.push(i) })) } };
    const press = (key, flags) => buttons[0].props.onKeyDown({ key, currentTarget, stopPropagation() {}, preventDefault() {}, ...flags });
    press('ArrowRight', { isComposing: true });
    press('ArrowLeft', { altKey: true });
    press('ArrowLeft'); press('ArrowRight'); press('Home'); press('End'); press('ArrowDown'); press('ArrowUp');
    assert.deepEqual(focus, [2, 1, 0, 2, 1, 2]);
    assert.deepEqual(calls, []);
    buttons[2].props.onClick();
    assert.deepEqual(calls, ['stage']);
  });

  it('matches Command Palette audio icon to mute/unmute state, uses adaptive landscape CSS vars, high-contrast heatmap, mode selection contrast, and localized boot HTML', async (t) => {
    const { state, ctx } = fixture('studio', 'en');
    state.config.sensory.muted = true;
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

    // Live FocusChronometerDial uses theme CSS vars (no hardcoded hex) while FocusPostcard keeps standalone hex
    const { h, render, OasisApp, createDefaultSnapshot } = await loadStudio();
    const restore = installDocument();
    const mountRoot = new TestElement('div');
    t.after(() => { render(null, mountRoot); restore(); });
    const snap = {
      ...createDefaultSnapshot(), language: 'en', hostAppearance: { isDark: true },
      heatmap: [{ date: '2026-12-20', turns: 12, focusMinutes: 65, level: 4 }],
    };
    render(h(OasisApp, { layoutMode: 'full', initialSection: 'live', externalSnapshot: snap, transport: {} }), mountRoot);
    const dialStrokes = mountRoot.by('class', 'oasis-focus-dial').all((n) => n.getAttribute('stroke')).map((n) => String(n.getAttribute('stroke')));
    assert.ok(dialStrokes.length > 0 && dialStrokes.every((c) => c.includes('var(--') && !/#[0-9a-f]/i.test(c)), 'live FocusChronometerDial uses pure theme CSS vars');
    await mountRoot.by('data-page', 'stats').fire('click');
    await mountRoot.by('class', 'oasis-postcard').firstChild.fire('click');
    const cardStops = mountRoot.by('class', 'oasis-print-art').all((n) => n.tagName === 'stop').map((n) => n.getAttribute('stop-color'));
    assert.ok(cardStops.length > 0 && cardStops.every((c) => !String(c).includes('var(--')), 'FocusPostcard uses standalone hex colors');

    // Heatmap contrast stops & mode selection contrast
    const intensity = [1, 2, 3].map(level => {
      const cell = studio.STUDIO_CSS.split(`.oasis-heat-cell[data-level="${level}"] {`)[1].split('}')[0];
      assert.doesNotMatch(cell, /color:\s*var\(--oasis-accent-fg\)/, 'soft tints keep normal text contrast');
      return Number(cell.match(/var\(--oasis-accent\) (\d+)%, var\(--oasis-s1\)/)[1]);
    });
    assert.ok(intensity[0] > 0 && intensity[0] < intensity[1] && intensity[1] < intensity[2] && intensity[2] < 50);
    assert.match(studio.STUDIO_CSS, /\.oasis-heat-cell\[data-level="4"\][^}]*background:\s*var\(--oasis-accent\)/s);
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
    container.querySelector = () => ({ focus: () => { focus = 'mode'; } });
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
    assert.equal(focus, 'mode');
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
      { ...bucket, id: 'd', remainingFraction: -0.5 },
      { ...bucket, id: 'e', remainingFraction: 1.5 },
      { ...bucket, id: 'f', resetTime: 'invalid-time' },
    ] }] } };
    const rows = render().filter((n) => n.props.class === 'oasis-remaining');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].props['data-low'], '1');
    assert.match(rows[0].props.children, /0%/);
  });

  it('selects an exact effect or song without cycling, changing sound, or resetting unrelated preferences', () => {
    for (const scene of ['zen', 'studio', 'stage']) {
      const { state, calls, render } = panel(scene);
      const fields = render().filter(n => n.props['data-quick']);
      assert.equal(render().some(n => n.props['data-quick-reset']), false);
      const choose = (value) => fields[0].props.onChange({ currentTarget: { value } });
      if (scene === 'zen') {
        assert.deepEqual(fields.map(n => n.props['data-quick']), ['focusTimer', 'autoZen']);
        fields.forEach(field => field.props.onClick());
        assert.deepEqual(calls, [{ telemetry: { focusChronometer: false } }, { sensory: { autoMuteOnMirror: false } }]);
        state.config.telemetry.enabled = false;
        state.isScreenMirrored = true;
        assert.equal(render().find(n => n.props['data-quick'] === 'focusTimer'), undefined);
        fields[1].props.onClick();
        assert.equal(calls.length, 2);
      } else if (scene === 'studio') {
        assert.deepEqual(fields.map(n => n.props['data-quick']), ['visualizer']);
        assert.deepEqual(new Set(elements(fields[0]).filter(n => n.type === 'option').map(n => n.props.value)),
          new Set(protocol.PianoModeSchema.options));
        choose('band');
        choose('invalid');
        choose('duel');
        assert.deepEqual(calls, [{ sensory: { pianoMode: 'duel' } }]);
      } else {
        assert.deepEqual(fields.map(n => n.props['data-quick']), ['track']);
        choose('invalid');
        choose('clair-de-lune');
        choose('keymap');
        choose('nocturne');
        assert.deepEqual(calls, [
          { sensory: { pianoTypingMode: 'keymap' } },
          { sensory: { pianoTypingMode: 'melody', pianoMelodyTrack: 'nocturne' } },
        ]);
      }
      for (const patch of calls) assert.ok(protocol.OasisConfigPatchSchema.safeParse(patch).success);
    }

    // Single-group quota inlines plan badge into header; multi-group keeps per-group labels
    const oneGrp = panel('studio');
    oneGrp.state.quota = {
      source: 'agy-cli', fetchedAt: 9000, accountPlan: 'Pro',
      groups: [{ id: 'g1', label: 'Pro', buckets: [{ id: 'b1', window: '5h', remainingFraction: 0.7 }] }],
    };
    const oneNodes = oneGrp.render();
    assert.equal(oneNodes.filter((n) => n.props.class === 'oasis-tel-plan').length, 1);
    assert.equal(oneNodes.filter((n) => n.props.class === 'oasis-qgrp-label').length, 0);

    oneGrp.state.quota.groups.push({ id: 'g2', label: 'Team', buckets: [{ id: 'b2', window: '7d', remainingFraction: 0.5 }] });
    const twoNodes = oneGrp.render();
    assert.equal(twoNodes.filter((n) => n.props.class === 'oasis-tel-plan').length, 0);
    assert.equal(twoNodes.filter((n) => n.props.class === 'oasis-qgrp-label').length, 2);

    assert.ok(host.POPOVER_CSS.includes('width:min(380px,100vw - 24px)'));
    assert.ok(host.POPOVER_CSS.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));
  });
});
