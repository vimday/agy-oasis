import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const store = await loadWorkspaceModule('store');
const telemetry = await loadWorkspaceModule('telemetry');
const themeEngine = await loadWorkspaceModule('theme-engine', 'node');
const sensory = await loadWorkspaceModule('sensory-engine');
const daemon = await loadWorkspaceModule('daemon');
const i18n = await loadWorkspaceModule('i18n');
const rulesHelper = await loadWorkspaceModule('daemon', 'rpc/rules-helper');
const cliUsage = await loadWorkspaceModule('cli', 'usage');
const studioStyles = await loadWorkspaceModule('studio-ui', 'styles');
const paletteActions = await loadWorkspaceModule('stage-ui', 'modules/command-palette-actions');

test('v2.30 Wave 2: SQLite migration v4 composite indexes, prepared stmt cache, LRU debounce & git TTL 30s', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v230-db-'));
  const dbPath = path.join(dir, 'oasis.db');
  const db = new store.OasisDb({ dbPath });
  const rawDb = new DatabaseSync(dbPath);
  try {
    assert.equal(db.getMigrationVersion(), 4);
    const indexes = rawDb
      .prepare("SELECT name FROM sqlite_master WHERE type='index'")
      .all()
      .map((r) => r.name);
    assert.ok(indexes.includes('idx_quota_samples_reset_last'));
    assert.ok(indexes.includes('idx_external_workers_owner_created'));

    // Prepared statement cache returns consistent usage groups across repeated queries.
    const now = Date.now();
    db.upsertRequestEvents([{
      id: 'req-v230-1', conversationId: 'conv-1', source: 'app', model: 'gemini-3-pro',
      timestampMs: now - 1000, inputTokens: 1200, cacheReadTokens: 800, outputTokens: 400,
      thinkingTokens: 0, responseTokens: 400, costUsd: 0.05, status: 'ok',
    }]);
    const g1 = db.queryUsageGroups(now - 60_000, now + 1000, { includeCli: true, includeAcp: true });
    const g2 = db.queryUsageGroups(now - 60_000, now + 1000, { includeCli: true, includeAcp: true });
    assert.equal(g1.length, 1);
    assert.deepEqual(g1, g2);

    // getTranslation LRU debounce: reading twice within 1 hour must not bump last_used_at_ms on read.
    const tNow = Date.now();
    db.putTranslation({
      cacheKey: 'k1', sourceLang: 'en', targetLang: 'zh-CN', provider: 'test',
      translatedText: '你好', createdAtMs: tNow, lastUsedAtMs: tNow,
    });
    const firstTs = rawDb.prepare('SELECT last_used_at_ms FROM translation_cache WHERE cache_key = ?').get('k1').last_used_at_ms;
    const hit = db.getTranslation('k1');
    assert.equal(hit?.translatedText, '你好');
    const secondTs = rawDb.prepare('SELECT last_used_at_ms FROM translation_cache WHERE cache_key = ?').get('k1').last_used_at_ms;
    assert.equal(secondTs, firstTs);

    // After > 1h staleness, read refreshes last_used_at_ms.
    rawDb.prepare('UPDATE translation_cache SET last_used_at_ms = ? WHERE cache_key = ?').run(firstTs - 4_000_000, 'k1');
    assert.equal(db.getTranslation('k1')?.translatedText, '你好');
    const refreshedTs = rawDb.prepare('SELECT last_used_at_ms FROM translation_cache WHERE cache_key = ?').get('k1').last_used_at_ms;
    assert.ok(refreshedTs >= firstTs);

    assert.equal(telemetry.DEFAULT_GIT_CACHE_TTL_MS, 30_000);
  } finally {
    rawDb.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('v2.30 Wave 2: composited sidebar-beam opacity keyframes & flat mode ::before suppression', () => {
  const beamCss = sensory.buildSidebarBeamStylesheet();
  assert.match(beamCss, /@keyframes oasis-sb-breath\{0%,100%\{opacity:\.46\}50%\{opacity:1\}\}/);
  assert.ok(!/@keyframes oasis-sb-breath\{[^}]*box-shadow/.test(beamCss), 'oasis-sb-breath must not animate box-shadow');
  assert.ok(beamCss.includes('[data-oasis-sb-running="true"]::before'));

  const compiled = themeEngine.compileSeedToCss(themeEngine.PRESET_SEEDS.ocean, { flatBorderless: true });
  assert.ok(compiled.css.includes('[data-oasis-sb-running="true"]::before'));
});

test('v2.30 Wave 2: safe update rollback round-trip & reversible swap + CLI --rollback flag', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v230-rb-'));
  try {
    const oasisHome = path.join(root, 'oasis-home');
    const pluginDir = path.join(root, 'plugins', 'agy-oasis');
    const prevDir = path.join(root, 'backup-prev');
    fs.mkdirSync(path.join(pluginDir, 'dist'), { recursive: true });
    fs.mkdirSync(path.join(prevDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(pluginDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '2.30.0' }));
    fs.writeFileSync(path.join(pluginDir, 'dist', 'agy-oasis.mjs'), '// 2.30.0');
    fs.writeFileSync(path.join(prevDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '2.29.0' }));
    fs.writeFileSync(path.join(prevDir, 'dist', 'agy-oasis.mjs'), '// 2.29.0');

    const env = { HOME: root, USERPROFILE: root, AGY_OASIS_HOME: oasisHome, AGY_OASIS_PLUGIN_DIR: pluginDir, AGY_OASIS_BIN_DIR: path.join(root, 'bin') };
    const paths = protocol.getOasisPaths(env, 'cli');

    // Before saving slot, rollback returns clean error.
    assert.equal(daemon.getRollbackInfo(paths).available, false);
    const failRes = await daemon.rollbackPluginUpdate({ paths, env, swapSleepMs: 0 });
    assert.equal(failRes.ok, false);

    // Save 2.29.0 rollback slot, then roll back from 2.30.0 -> 2.29.0.
    const saved = await daemon.saveRollbackSlot(oasisHome, prevDir, '2.29.0', '2.30.0');
    assert.equal(saved, true);
    const info = daemon.getRollbackInfo(paths);
    assert.equal(info.available, true);
    assert.equal(info.version, '2.29.0');
    assert.equal(info.replacedBy, '2.30.0');

    const rb1 = await daemon.rollbackPluginUpdate({ paths, env, swapSleepMs: 0 });
    assert.equal(rb1.ok, true);
    assert.equal(rb1.fromVersion, '2.30.0');
    assert.equal(rb1.restoredVersion, '2.29.0');
    assert.equal(daemon.readInstalledPluginVersion(env), '2.29.0');

    // Rollback is reversible: 2.30.0 is now saved in the rollback slot!
    assert.equal(daemon.getRollbackInfo(paths).version, '2.30.0');
    const rb2 = await daemon.rollbackPluginUpdate({ paths, env, swapSleepMs: 0 });
    assert.equal(rb2.ok, true);
    assert.equal(rb2.restoredVersion, '2.30.0');
    assert.equal(daemon.readInstalledPluginVersion(env), '2.30.0');

    const updCmd = cliUsage.getCommand('update');
    assert.ok(updCmd.flags.includes('--rollback'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('v2.30 Wave 2: WebAudio stereo panning, sympathetic reverb fallback & procedural AmbientSoundscape lifecycle', () => {
  assert.ok(sensory.midiToStereoPan(36) < -0.35);
  assert.equal(sensory.midiToStereoPan(66), 0);
  assert.ok(sensory.midiToStereoPan(96) > 0.35);

  const created = { panners: [], delays: 0, suspended: 0, closed: 0, sources: 0 };
  const makeNode = () => ({
    connect() {}, disconnect() {},
    gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} },
    frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    Q: { value: 0 },
    delayTime: { value: 0 },
    pan: { value: 0 },
    type: 'sine',
    loop: false,
    buffer: null,
    start() {}, stop() {},
  });
  const FakeAudioContext = class {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = makeNode(); }
    createGain() { return makeNode(); }
    createOscillator() { return makeNode(); }
    createBiquadFilter() { return makeNode(); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { created.sources++; return makeNode(); }
    createStereoPanner() { const n = makeNode(); created.panners.push(n); return n; }
    createDelay() { created.delays++; return makeNode(); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; created.suspended++; return Promise.resolve(); }
    close() { this.state = 'closed'; created.closed++; return Promise.resolve(); }
  };

  const prevCtor = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  try {
    const engine = new sensory.OasisAudioEngine({ timbre: 'felt', scale: 'Dmaj9', volume: 0.7, muted: false });
    engine.triggerPulse({ kind: 'key', midi: 48, intensity: 0.8 }, 'piano', 0.5, 100);
    engine.triggerPulse({ kind: 'key', midi: 84, intensity: 0.8 }, 'piano', 0.5, 200);
    assert.ok(created.delays >= 2, 'sympathetic dual-tap delay bus should be created');
    assert.ok(created.panners.length >= 2, 'notes should be stereo panned');
    assert.ok(created.panners[0].pan.value < 0 && created.panners[1].pan.value > 0);
    engine.dispose();

    const amb = new sensory.OasisAmbientSoundscape({ mode: 'rain-window', volume: 0.35, muted: false });
    amb.unlock();
    assert.equal(amb.getMode(), 'rain-window');
    assert.equal(amb.isRunning(), true);
    amb.updateConfig({ mode: 'lofi-warmth', volume: 0.4, muted: false });
    assert.equal(amb.getMode(), 'lofi-warmth');
    amb.updateConfig({ mode: 'brown-noise', volume: 0.3, muted: false });
    assert.equal(amb.getMode(), 'brown-noise');
    amb.dispose();
    assert.equal(amb.getMode(), 'off');
    assert.ok(created.closed >= 2);
  } finally {
    if (prevCtor === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = prevCtor;
  }
});

test('v2.30 Wave 2: Light flat input CSS, 13-locale i18n coverage, expanded font discovery & theme export', () => {
  // Light flat input contrast rule
  assert.ok(studioStyles.STUDIO_STYLES.includes('.oasis-shell[data-flat="1"][data-oasis-scheme="light"] :is(.oasis-input, .oasis-select, .oasis-textarea):not(:focus)'));

  // All 13 locales include v2.30 keys and localized Host Native
  for (const loc of i18n.SUPPORTED_LOCALES) {
    const cat = i18n.getMessageCatalog(loc);
    assert.ok(cat.oasis['oasis.typo.presetNative']?.length > 0, `missing presetNative in ${loc}`);
    assert.ok(cat.oasis['oasis.ambient.brownNoise']?.length > 0, `missing ambient.brownNoise in ${loc}`);
    assert.ok(cat.oasis['oasis.rules.recipeLongTask']?.length > 0, `missing recipeLongTask in ${loc}`);
    assert.ok(cat.oasis['oasis.theme.exportTitle']?.length > 0, `missing exportTitle in ${loc}`);
  }
  assert.equal(i18n.getMessageCatalog('ja').oasis['oasis.typo.presetNative'], 'ホスト標準');
  assert.equal(i18n.getMessageCatalog('zh-CN').oasis['oasis.typo.presetNative'], '宿主原生');

  // Expanded terminal/editor font parsers
  const vsc = themeEngine.parseVscodeSettingsText('{\n  // comment\n  "editor.fontFamily": "\'JetBrains Mono\', monospace",\n  "editor.fontLigatures": "\'ss01\', \'calt\'",\n  "editor.fontSize": 14,\n}');
  assert.equal(vsc?.monoFontFamily, 'JetBrains Mono, monospace');
  assert.equal(vsc?.fontFeatures, 'ss01, calt');
  assert.equal(vsc?.fontSizePx, 14);

  const wt = themeEngine.parseWindowsTerminalSettingsText('{ "profiles": { "defaults": { "font": { "face": "Cascadia Code", "size": 12 } } } }');
  assert.equal(wt?.monoFontFamily, 'Cascadia Code');
  assert.equal(wt?.fontSizePx, 12);

  const kitty = themeEngine.parseKittyConfigText('font_family FiraCode Nerd Font Mono\nitalic_font Maple Mono NF CN\nfont_size 13\n');
  assert.equal(kitty?.monoFontFamily, 'FiraCode Nerd Font Mono');
  assert.equal(kitty?.italicFontFamily, 'Maple Mono NF CN');

  const ala = themeEngine.parseAlacrittyConfigText('[font]\nsize = 13.5\n[font.normal]\nfamily = "Iosevka"\n[font.italic]\nfamily = "Victor Mono"\n');
  assert.equal(ala?.monoFontFamily, 'Iosevka');
  assert.equal(ala?.italicFontFamily, 'Victor Mono');

  const wez = themeEngine.parseWeztermConfigText('config.font = wezterm.font_with_fallback({ "Maple Mono NF CN", "Fira Code" })\nconfig.font_size = 14\n');
  assert.equal(wez?.monoFontFamily, 'Maple Mono NF CN, Fira Code');
  assert.equal(wez?.fontSizePx, 14);

  // Fallback discovery picks up kitty.conf when ghostty/nvim are absent
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v230-fonts-'));
  try {
    fs.mkdirSync(path.join(tmpHome, '.config', 'kitty'), { recursive: true });
    fs.writeFileSync(path.join(tmpHome, '.config', 'kitty', 'kitty.conf'), 'font_family Berkeley Mono\nfont_size 13\n');
    const found = themeEngine.discoverLocalTypography({ homeDir: tmpHome, platform: 'linux', extraFontDirs: [], bypassCache: true });
    assert.equal(found.recommended?.source, 'kitty');
    assert.equal(found.recommended?.monoFontFamily, 'Berkeley Mono');
    assert.ok(found.recommended?.configPaths[0].replaceAll('\\', '/').endsWith('/.config/kitty/kitty.conf'));
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }

  // Export theme config formats (Ghostty, VS Code JSON, CSS Vars)
  const tokens = themeEngine.generatePresetTokens('prism', 'dark');
  const gOut = themeEngine.exportThemeConfig(tokens, { id: 'prism', name: 'Oasis Prism', monoFontFamily: 'Fira Code' }, 'ghostty');
  assert.ok(gOut.includes('background = #') && gOut.includes('palette = 15=#') && gOut.includes('font-family = Fira Code'));
  const vOut = JSON.parse(themeEngine.exportThemeConfig(tokens, { id: 'prism', name: 'Oasis Prism' }, 'vscode'));
  assert.equal(vOut['workbench.colorCustomizations']['editor.background'], tokens.surfaces.s1);
  assert.equal(vOut['editor.tokenColorCustomizations'].keywords, tokens.syntax.keyword);
  const cOut = themeEngine.exportThemeConfig(tokens, { id: 'prism', name: 'Oasis Prism' }, 'css');
  assert.ok(cOut.includes(':root {') && cOut.includes(`--oasis-primary: ${tokens.accent.primary};`));
});

test('v2.30 Wave 2: Webhook SSRF guards, live ctxPct/durationMs HookReceiver eval, Studio rules & Snapshot usageWindows', async () => {
  // SSRF guards
  for (const bad of [
    'http://hooks.slack.com/services/a/b/c',
    'https://localhost/hook',
    'https://127.0.0.1/hook',
    'https://169.254.169.254/latest/meta-data/',
    'https://10.0.0.5/hook',
    'https://192.168.1.1/hook',
    'https://172.16.0.9/hook',
    'https://[::1]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://user:pass@hooks.slack.com/abc',
    'https://2130706433/hook',
    'https://printer.local/hook',
  ]) {
    assert.equal(daemon.isSafeWebhookUrl(bad).ok, false, `Expected blocked SSRF URL: ${bad}`);
  }
  assert.equal(daemon.isSafeWebhookUrl('https://hooks.slack.com/services/T0/B0/XX').ok, true);
  assert.equal(daemon.isSafeWebhookUrl('https://open.feishu.cn/open-apis/bot/v2/hook/abc').ok, true);

  // Payload auto-formatting
  const feishuPayload = daemon.buildWebhookPayload(new URL('https://open.feishu.cn/open-apis/bot/v2/hook/abc'), {
    ruleName: 'Long task', eventName: 'Stop', model: 'gemini',
  });
  assert.equal(feishuPayload.msg_type, 'text');
  const discordPayload = daemon.buildWebhookPayload(new URL('https://discord.com/api/webhooks/1/2'), {
    ruleName: 'Long task', eventName: 'Stop', model: 'gemini',
  });
  assert.ok(typeof discordPayload.content === 'string');

  // Dispatch webhook with mocked fetch
  const sent = [];
  const res = await daemon.dispatchRuleWebhook(
    { url: 'https://hooks.slack.com/services/T0/B0/XX', label: 'Build done' },
    { ruleName: 'Long task', eventName: 'Stop', model: 'gemini' },
    { skipDnsLookup: true, fetchFn: async (u, init) => { sent.push({ u, body: JSON.parse(init.body) }); return { ok: true, status: 200 }; } },
  );
  assert.equal(res.ok, true);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].body.text.includes('Build done'));

  // HookReceiver live durationMs + ctxPct rule evaluation + rules-helper round-trip + snapshot usageWindows
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v230-rules-'));
  const paths = protocol.getOasisPaths({ HOME: dir, USERPROFILE: dir, AGY_OASIS_HOME: path.join(dir, 'oasis') }, 'daemon');
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  const settings = new store.SettingsStore({ db, configPath: paths.configPath });
  const packs = new store.PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
  const rulesEngine = new store.RulesEngine();
  try {
    // Reject unsafe SSRF URL via Studio rules-helper
    assert.throws(() => rulesHelper.saveStudioRules(packs, rulesEngine, [
      { id: 'bad-wh', event: 'Stop', action: 'webhook', value: 'https://127.0.0.1/steal', enabled: true },
    ]));

    // Save valid condition-rich rules (minDurationMs + minCtxPct + webhook)
    rulesHelper.saveStudioRules(packs, rulesEngine, [
      { id: 'r-dur', event: 'Stop', minDurationMs: 60_000, action: 'notify', value: 'Long run done', enabled: true },
      { id: 'r-ctx', event: 'PostInvocation', minCtxPct: 85, action: 'webhook', value: 'https://hooks.slack.com/services/T/B/X', enabled: true },
    ]);
    const listed = rulesHelper.listStudioRules(packs);
    assert.equal(listed.length, 2);
    assert.equal(listed[0].minDurationMs, 60_000);
    assert.equal(listed[1].minCtxPct, 85);
    assert.equal(listed[1].action, 'webhook');

    // HookReceiver passes live durationMs & ctxPct to rulesEngine
    const fired = [];
    const dispatchedWebhooks = [];
    const dispatchedNotifies = [];
    const receiver = new daemon.HookReceiver({
      paths, db, settings, rulesEngine,
      getSessionContextPct: (cid) => (cid === 'c-live' ? 88 : 20),
      osNotify: (title, body) => { dispatchedNotifies.push({ title, body }); return true; },
      webhookDispatch: (action, ev) => { dispatchedWebhooks.push({ action, ev }); },
      onEvent: (ev) => { for (const a of ev.actions) fired.push(a); },
    });
    const t0 = 1_700_000_000_000;
    const v = protocol.OASIS_HOOK_SCHEMA_VERSION;
    receiver.ingestObject({ v, hookEventName: 'PreInvocation', conversationId: 'c-live', tsMs: t0 });
    receiver.ingestObject({ v, hookEventName: 'PostInvocation', conversationId: 'c-live', tsMs: t0 + 10_000 });
    receiver.ingestObject({ v, hookEventName: 'Stop', conversationId: 'c-live', tsMs: t0 + 130_000 });
    assert.ok(fired.some((a) => a.ruleId === 'r-ctx' && a.action.type === 'webhook'));
    assert.ok(fired.some((a) => a.ruleId === 'r-dur' && a.action.type === 'notify'));
    assert.equal(dispatchedWebhooks.length, 1);
    assert.equal(dispatchedNotifies.length, 1);

    // Snapshot includes today / days7 / days30 usageWindows
    const nowMs = Date.now();
    db.upsertRequestEvents([
      { id: 'u-today', conversationId: 'c1', source: 'app', model: 'gemini', timestampMs: nowMs - 1000, inputTokens: 100, cacheReadTokens: 0, outputTokens: 50, thinkingTokens: 0, responseTokens: 50, costUsd: 0.01, status: 'ok' },
      { id: 'u-3d', conversationId: 'c2', source: 'app', model: 'gemini', timestampMs: nowMs - 3 * 86_400_000, inputTokens: 500, cacheReadTokens: 0, outputTokens: 100, thinkingTokens: 0, responseTokens: 100, costUsd: 0.05, status: 'ok' },
      { id: 'u-20d', conversationId: 'c3', source: 'app', model: 'gemini', timestampMs: nowMs - 20 * 86_400_000, inputTokens: 1000, cacheReadTokens: 0, outputTokens: 200, thinkingTokens: 0, responseTokens: 200, costUsd: 0.1, status: 'ok' },
    ]);
    const snap = daemon.buildStudioSnapshot({
      paths, db, settings, packs, rulesEngine, hookReceiver: receiver,
      getTargetManager: () => null, startedAtMs: nowMs, baseDir: process.cwd(),
    });
    assert.equal(snap.usageWindows.today.totalRequests, 1);
    assert.equal(snap.usageWindows.days7.totalRequests, 2);
    assert.equal(snap.usageWindows.days30.totalRequests, 3);

    // Command palette includes autoAllowGuard & ambient soundscape entries
    const fakeCtx = {
      getState: () => ({ config: settings.getConfig(), isScreenMirrored: false, activeConversation: null }),
      t: (k) => k,
      togglePopover: () => {}, toggleMute: () => {}, openSidecarPane: () => {},
      triggerCompact: () => {}, exportActiveMarkdown: () => {}, openNativePage: () => {},
      setScene: () => {}, patchConfig: () => {}, stopMelodyPreview: () => {}, previewMelodyTrack: () => {},
      closeNativePage: () => {}, doc: {}, win: {},
    };
    const items = paletteActions.buildCommandPaletteItems(fakeCtx, []);
    assert.ok(items.some((i) => i.id === 'action:autoAllowGuard'));
    assert.ok(items.some((i) => i.id === 'ambient:brown-noise'));
    assert.ok(items.some((i) => i.id === 'ambient:rain-window'));
    assert.ok(items.some((i) => i.id === 'ambient:lofi-warmth'));
    await receiver.close();
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
