import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [
  osNotify,
  proxyHelper,
  proxyRedirect,
  updateRollback,
  workerOrch,
  storeMod,
  roSqlite,
  convSum,
  themeEngine,
  nativeThemeMod,
  studioTheme,
  shikiMod,
  flatSeamMod,
  bandMod,
  bandRendererMod,
  procLimitsMod,
  stageStylesMod,
  ruleWebhookMod,
  openStudioMod,
  quotaBurnMod,
  anomaliesMod,
  credVaultMod,
  codexMod,
  usageDeckMod,
  missionMod,
] = await Promise.all([
  loadWorkspaceModule('daemon', 'os-notify'),
  loadWorkspaceModule('daemon', 'rpc/proxy-helper'),
  loadWorkspaceModule('power-services', 'proxy/proxy-redirect'),
  loadWorkspaceModule('daemon', 'update-rollback'),
  loadWorkspaceModule('power-services', 'external-agents/worker-orchestrator'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('telemetry', 'ro-sqlite'),
  loadWorkspaceModule('telemetry', 'conversation-summaries'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('theme-engine', 'native-theme-plugin'),
  loadWorkspaceModule('studio-ui', 'studio-theme'),
  loadWorkspaceModule('stage-ui', 'modules/shiki-harmonizer'),
  loadWorkspaceModule('stage-ui', 'modules/flat-shell-seam'),
  loadWorkspaceModule('sensory-engine', 'band-physics'),
  loadWorkspaceModule('sensory-engine', 'band-renderer'),
  loadWorkspaceModule('power-services', 'external-agents/process-limits'),
  loadWorkspaceModule('stage-ui', 'modules/composer-stage-styles'),
  loadWorkspaceModule('daemon', 'rule-webhook'),
  loadWorkspaceModule('daemon', 'open-studio'),
  loadWorkspaceModule('telemetry', 'quota-burn'),
  loadWorkspaceModule('telemetry', 'anomalies'),
  loadWorkspaceModule('power-services', 'accounts/credential-vault'),
  loadWorkspaceModule('power-services', 'external-agents/codex-backend'),
  loadWorkspaceModule('studio-ui', 'components/UsageInsightsDeck'),
  loadWorkspaceModule('studio-ui', 'components/MissionLanesCard'),
]);

describe('v2.40.0–v2.40.1 Deep-Research Engineering Hardening & High-Craft Aesthetic Upgrade', () => {
  it('hardens Windows notifications (-EncodedCommand + Base64 UTF-8 stdin), proxy redirect/TLS/abort, atomic update lock & async worker/MCP dispose', async (t) => {
    // 1. Windows PowerShell toast sends 7-bit Base64 UTF-8 via stdin, stripping XML 1.0 control chars & preserving CJK/emoji
    const calls = [];
    const ok = osNotify.sendCrossPlatformNotification("Oasis’ 中文 🚀 $(whoami)\r\n\x1b<tag>", 'Line & 1\nLine\x072', {
      platform: 'win32',
      execFn: (file, args, stdin) => calls.push({ file, args, stdin }),
    });
    assert.equal(ok, true);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].args.includes('-EncodedCommand'));
    assert.ok(!calls[0].args.includes('-Command'));
    assert.ok(/powershell\.exe$/i.test(calls[0].file));
    const [t64, b64] = calls[0].stdin.trim().split('\n');
    assert.equal(Buffer.from(t64, 'base64').toString('utf8'), 'Oasis’ 中文 🚀 $(whoami) <tag>');
    assert.equal(Buffer.from(b64, 'base64').toString('utf8'), 'Line & 1 Line 2');

    // 2. createProxyUpdateFetch forwards redirect: 'manual' and update-installer bounds checksum/bundle reads & cancels error streams
    let seenRedirect = null;
    const proxyFetch = proxyHelper.createProxyUpdateFetch({
      proxy: {
        fetch: async (_u, opts) => {
          seenRedirect = opts.redirect;
          return { ok: true, status: 302, statusText: 'Found', headers: new Headers(), text: async () => '', arrayBuffer: async () => new ArrayBuffer(0), body: null };
        },
      },
    });
    await proxyFetch('https://github.com/vimday/agy-oasis/releases/latest', { redirect: 'manual' });
    assert.equal(seenRedirect, 'manual');
    const installerSrc = fs.readFileSync(path.join(process.cwd(), 'packages/daemon/src/update-installer.ts'), 'utf8');
    assert.match(installerSrc, /maxResponseBytes:\s*64\s*\*\s*1024/);
    assert.match(installerSrc, /readBoundedBytes\(shaRes,\s*64\s*\*\s*1024\)/);
    assert.match(installerSrc, /maxResponseBytes:\s*MAX_UPDATER_RESPONSE_BYTES/);
    assert.match(installerSrc, /shaRes\.body\?\.cancel\?\.\(\)/);

    // 3. Cross-origin redirect strips extended credential headers; wrapIncomingMessage rejects premature close & post-buffer abort
    const redir = proxyRedirect.prepareRedirectRequest({
      status: 302,
      location: 'https://cdn.example.net/file',
      currentUrl: new URL('https://api.example.com/v1/resource'),
      method: 'GET',
      headers: {
        Authorization: 'Bearer secret',
        'X-Api-Key': 'k-123',
        'x-goog-api-key': 'g-456',
        'x-sidecar-token': 'tok-789',
        'X-Custom-Secret': 's-000',
        'Ocp-Apim-Subscription-Key': 'az-111',
        'X-Secret-Key': 'sk-222',
        'X-Password': 'pw-333',
        Accept: 'application/json',
      },
    });
    assert.deepEqual(redir.headers, { Accept: 'application/json' });

    const fakeRes = Object.assign(new EventEmitter(), {
      statusCode: 200,
      statusMessage: 'OK',
      headers: {},
      complete: false,
      readableEnded: false,
      destroyed: false,
      destroy() { this.destroyed = true; },
    });
    const wrapped = proxyRedirect.wrapIncomingMessage(fakeRes, () => {}, 'https://example.com', 1024);
    const readP = wrapped.text();
    fakeRes.emit('data', Buffer.from('partial'));
    fakeRes.emit('close');
    await assert.rejects(readP, (err) => err?.code === 'PROXY_PREMATURE_CLOSE');

    const abortCtrl = new AbortController();
    const abortedRes = Object.assign(new EventEmitter(), {
      statusCode: 200, statusMessage: 'OK', headers: {}, complete: true, readableEnded: true, destroyed: true, destroy() {},
    });
    abortCtrl.abort(new Error('timeout'));
    const wrappedAborted = proxyRedirect.wrapIncomingMessage(abortedRes, () => {}, 'https://example.com', 1024, abortCtrl.signal);
    await assert.rejects(wrappedAborted.text(), /timeout/);

    // 4. IP-literal TLS checkServerIdentity in socks5-connect (including plain HTTP over HTTPS proxy) & proxy-probe
    const socksSrc = fs.readFileSync(path.join(process.cwd(), 'packages/power-services/src/proxy/socks5-connect.ts'), 'utf8');
    assert.match(socksSrc, /checkServerIdentity:\s*\(_h:\s*string,\s*cert:\s*tls\.PeerCertificate\)\s*=>\s*tls\.checkServerIdentity\(proxyHost,\s*cert\)/);
    for (const rel of ['packages/power-services/src/proxy/socks5-connect.ts', 'packages/power-services/src/proxy/proxy-probe.ts']) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      assert.match(src, /checkServerIdentity:\s*\(_h(?:ost)?,\s*cert\)\s*=>\s*tls\.checkServerIdentity\(/);
    }

    // 5. Atomic hardlink update lockfile rejects negative PID as stale & serializes eviction via .evict
    const tmp = makeTempDir('oasis-v240-lock');
    t.after(() => rmTempDir(tmp));
    const lockPath = path.join(tmp, 'update.lock');
    fs.writeFileSync(lockPath, JSON.stringify({ pid: -1, nonce: 'bad', tsMs: Date.now() }));
    const release = updateRollback.acquireUpdateLock(lockPath);
    const lockData = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    assert.equal(lockData.pid, process.pid);
    assert.match(lockData.nonce, /^[0-9a-f]{16}$/);
    assert.throws(() => updateRollback.acquireUpdateLock(lockPath), /Another update is already in progress/);
    release();
    assert.equal(fs.existsSync(lockPath), false);

    // 6. Async orchestrator.dispose() awaits pending worker completion without spawning wakeup + async MCP close + Windows taskkill first
    let settled = false;
    let wakeupCalls = 0;
    const workers = new Map();
    const orch = new workerOrch.ExternalWorkerOrchestrator({
      backends: new Map([['mock', {
        id: 'mock', kind: 'codex', displayName: 'Mock',
        run: async ({ signal }) => new Promise((resolve) => {
          const onAbort = () => setTimeout(() => { settled = true; resolve({ ok: false, error: 'aborted' }); }, 25);
          if (signal.aborted) onAbort();
          else signal.addEventListener('abort', onAbort, { once: true });
        }),
      }]]),
      store: {
        upsertWorker: (w) => workers.set(w.workerId, w),
        getWorker: (id) => workers.get(id) ?? null,
        listWorkers: () => [...workers.values()],
      },
      wakeup: {
        claimWorker: (w) => ({ ...w, status: 'running', createdAtMs: Date.now(), updatedAtMs: Date.now() }),
        completeWorker: async () => { wakeupCalls += 1; return { record: null }; },
      },
    });
    orch.runWorker({ target: 'mock', prompt: 'hi', ownerConversationId: 'conv-1' });
    await orch.dispose(500);
    assert.equal(settled, true, 'async dispose must await in-flight worker finalization');
    assert.equal(wakeupCalls, 0, 'dispose must not spawn wakeup subprocesses during shutdown');
    const procLimSrc = fs.readFileSync(path.join(process.cwd(), 'packages/power-services/src/external-agents/process-limits.ts'), 'utf8');
    assert.match(procLimSrc, /awaitChildTermination/);
    assert.match(procLimSrc, /taskkill\.exe/);
    const mcpSrc = fs.readFileSync(path.join(process.cwd(), 'packages/daemon/src/mcp-server.ts'), 'utf8');
    assert.match(mcpSrc, /async close\(\): Promise<void>/);
    assert.match(mcpSrc, /await power\?\.dispose\(/);
  });

  it('streams SQLite via .iterate(), preserves in-place step_type=23 compaction updates in delta-scan, caches summaries by reference, and hardens Swift/Stage perf', async (t) => {
    const tmp = makeTempDir('oasis-v240-perf');
    t.after(() => rmTempDir(tmp));

    // 1. ro-sqlite delta-scan picks up in-place step_type=23 compaction update at idx < stepFloor
    const dbPath = path.join(tmp, 'conv.db');
    const db = storeMod.openSqliteDatabase(dbPath);
    try {
      db.exec('PRAGMA journal_mode=WAL; CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB);');
      const ins = db.prepare('INSERT INTO steps(idx, step_type, status, metadata) VALUES (?, ?, ?, ?)');
      db.exec('BEGIN');
      for (let i = 0; i < 560; i++) ins.run(i, i === 50 ? 23 : 1, i === 50 ? 1 : 3, Buffer.alloc(0));
      db.exec('COMMIT; PRAGMA wal_checkpoint(TRUNCATE);');
      const first = roSqlite.readConversationDatabaseFile(dbPath);
      assert.equal(first?.latestCheckpoint, null, 'unfinished checkpoint status=1 is not yet latestCheckpoint');

      db.prepare('UPDATE steps SET status = 3 WHERE idx = 50').run();
      ins.run(560, 1, 3, Buffer.alloc(0));
      const second = roSqlite.readConversationDatabaseFile(dbPath);
      assert.equal(second?.times.size, 561);
      assert.equal(second?.latestCheckpoint?.stepIndex, 50, 'delta-scan must capture in-place step_type=23 updates before stepFloor');
    } finally {
      db.close();
    }

    // 2. conversation-summaries returns identical Map reference on warm hit & OasisDb.listScanWatermarkStamps works
    const sumDir = path.join(tmp, 'sums');
    fs.mkdirSync(sumDir, { recursive: true });
    const sumDb = storeMod.openSqliteDatabase(path.join(sumDir, 'conversation_summaries.db'));
    sumDb.exec("CREATE TABLE conversation_summaries(conversation_id TEXT PRIMARY KEY, title TEXT, step_count INTEGER); INSERT INTO conversation_summaries VALUES ('c1', 'Alpha', 4);");
    sumDb.close();
    convSum.clearConversationSummariesCache();
    const m1 = convSum.readConversationSummaries([sumDir]);
    const m2 = convSum.readConversationSummaries([sumDir]);
    assert.equal(m1, m2, 'warm cache hit returns exact Map identity');

    const oasisDb = new storeMod.OasisDb(path.join(tmp, 'oasis.db'));
    try {
      oasisDb.setScanWatermark({ sourceKey: 'src::c1', stamp: '100:200|', lastScannedAtMs: Date.now(), extra: { ok: true } });
      const stamps = oasisDb.listScanWatermarkStamps();
      assert.equal(stamps.get('src::c1'), '100:200|');
    } finally {
      oasisDb.close();
    }
    const aggSrc = fs.readFileSync(path.join(process.cwd(), 'packages/telemetry/src/aggregator.ts'), 'utf8');
    assert.match(aggSrc, /hydratedWatermarks\.has\(wmKey\)/);

    // 3. flat-shell-seam tracks bound scroll elements independently, uses rAF + ResizeObserver & anchor identity checks
    const seamSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/flat-shell-seam.ts'), 'utf8');
    assert.equal(seamSrc.includes('now - prevGeo.ts < 250'), false);
    assert.match(seamSrc, /featherElsByDoc/);
    assert.match(seamSrc, /ResizeObserver/);
    assert.match(seamSrc, /prevGeo\.anchors\.has\(a\)/);

    // 4. Shiki harmonizer tracks artifact-view, does not descendant-scan r.target; Swift occlusion/Metal/Audio hardened
    const shikiSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/shiki-harmonizer.ts'), 'utf8');
    assert.match(shikiSrc, /prev\.root === target && prev\.artRoot === artRoot && prev\.isDark === schemeIsDark/);
    assert.match(shikiSrc, /collectShikiTarget\(r\.target, false\)/);

    const renSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetRenderers.swift'), 'utf8');
    assert.match(renSwift, /private static func resolveUserRoot\(\) -> URL/);
    assert.match(renSwift, /private static let cachedBundledRoots: \[URL\]/);
    assert.match(renSwift, /bundledRecheckSec: CFAbsoluteTime = 30\.0/);
    assert.match(renSwift, /userRoot\.path \+ "\/"/);
    const metalSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetMetal.swift'), 'utf8');
    assert.match(metalSwift, /enum PetMetalDrawOutcome/);
    assert.match(metalSwift, /return \.drawableTimeout/);
    const audioSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisAudioCompanion.swift'), 'utf8');
    assert.match(audioSwift, /tearDownEngineLocked\(\)/);
    assert.match(audioSwift, /scheduleDeepIdleStopLocked\(\)/);
    const petSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPet.swift'), 'utf8');
    assert.match(petSwift, /func syncOcclusionState\(for panel: PetPanel/);
    const layoutSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetLayout.swift'), 'utf8');
    assert.match(layoutSwift, /self\.syncOcclusionState\(for: panel/);
  });

  it('elevates Studio & native light cards positively, keeps flat user bubbles borderless, prevents Shadow DOM glass shadowing & caps Vibe Band by width', async (t) => {
    // 1. Positive Light-mode card elevation polarity across ALL Light presets (with real preset lightness seeds!)
    for (const preset of themeEngine.THEME_PRESETS) {
      if (preset.mode !== 'light' && !preset.adaptive) continue;
      const seed = themeEngine.resolvePresetSeedForMode(preset.id, 'light');
      const layered = studioTheme.resolveStudioThemeState({
        preset: preset.id, applyToHost: true, enabled: true, mode: 'light',
        lightness: seed.baseL, hue: seed.surfaceHue, chroma: seed.surfaceChroma, contrast: seed.contrast,
        surfaceStyle: 'layered', flatBorderless: false,
      }, false);
      const lPage = themeEngine.hexToOklch(layered.vars['--oasis-s0']).l;
      const lCard = themeEngine.hexToOklch(layered.vars['--oasis-s1']).l;
      assert.ok(lCard >= lPage, `${preset.id} light layered card L=${lCard.toFixed(3)} must not sink below page L=${lPage.toFixed(3)}`);

      const flat = studioTheme.resolveStudioThemeState({
        preset: preset.id, applyToHost: true, enabled: true, mode: 'light',
        lightness: seed.baseL, hue: seed.surfaceHue, chroma: seed.surfaceChroma, contrast: seed.contrast,
        surfaceStyle: 'flat', flatBorderless: true,
      }, false);
      assert.match(flat.vars['--oasis-s1'], /^color-mix\(in srgb, #fff (?:76|54)%/i, `${preset.id} light flat card lifts with porcelain white`);
    }

    // 2. Native Antigravity themes: surface-tinted OKLCH borders, flat sidebar parity & positive high-key light card elevation
    const nativeFlexoki = nativeThemeMod.buildNativeAntigravityTheme('flexoki', 'light');
    assert.ok(!nativeFlexoki.seeds.border.startsWith('#151822'), 'warm light theme border must be surface-tinted OKLCH, not icy #151822');
    assert.ok(themeEngine.hexToOklch(nativeFlexoki.seeds.card).l >= themeEngine.hexToOklch(nativeFlexoki.seeds.background).l, 'high-key light native card must lift above background');
    const nativePrismLight = nativeThemeMod.buildNativeAntigravityTheme('prism', 'light');
    assert.ok(themeEngine.hexToOklch(nativePrismLight.seeds.card).l >= themeEngine.hexToOklch(nativePrismLight.seeds.background).l);
    const nativePrismDark = nativeThemeMod.buildNativeAntigravityTheme('prism', 'dark');
    assert.equal(nativePrismDark.seeds.sidebar, nativePrismDark.seeds.background, 'flat native preset unifies sidebar and background');
    assert.ok(!nativePrismDark.seeds.border.startsWith('#EEF2FF'), 'dark native border must be surface-tinted OKLCH');

    // 3. Flat borderless user bubbles have border:0, Light-Flat porcelain focus shadow survives [data-oasis-ring], diff syntax preserved & typography clean
    const darkFlatCss = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'dark'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'balanced', userBubbleStyle: 'matte',
      monoFontFamily: 'FiraCode Nerd Font Mono', italicFontFamily: '',
    }).css;
    assert.ok(darkFlatCss.includes('--oasis-glass-filter:blur(20px) saturate(145%);'));
    assert.match(darkFlatCss, /:is\(\[data-testid="user-message-bubble"\],\.agy-user-bubble\)\{[^}]*border:0!important;/, 'flat borderless matte user bubble must have zero 4-sided box border');
    assert.ok(darkFlatCss.includes('[data-oasis-scroll-feather="1"][data-oasis-at-top="1"][data-oasis-at-bottom="1"]{mask-image:none!important;-webkit-mask-image:none!important}'));
    assert.ok(!darkFlatCss.includes('.diff-add,.diff-line-add){background-color:color-mix(in srgb,var(--success) 13%,transparent)!important;color:'), 'diff row containers must not flatten inner syntax token colors');
    assert.ok(darkFlatCss.includes(':is(.hljs-addition,.token.inserted):not(:has(*)){color:color-mix(in srgb,var(--success) 34%,var(--foreground))!important}'));
    assert.ok(darkFlatCss.includes('animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important'));
    assert.ok(darkFlatCss.includes('text-rendering:auto;'));
    assert.ok(darkFlatCss.includes('text-rendering:optimizeSpeed'));
    assert.ok(darkFlatCss.includes('font-synthesis-weight:auto;font-synthesis-style:auto;'));
    assert.ok(!darkFlatCss.includes("font-family:'OasisGhosttyItalic'"), 'must not emit bogus italic @font-face for non-italic FiraCode');
    assert.ok(darkFlatCss.includes("font-family:'OasisEditorialCJK';font-style:italic;font-weight:500 700;"));

    const lightFlatCss = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'light'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'balanced', composerFocusStyle: 'auto',
    }).css;
    assert.match(lightFlatCss, /\[data-oasis-ring\] \.surface-composer-card:focus-within\{box-shadow:inset 0 1px 0 rgba\(255,255,255,\.92\)/);

    // 4. Shadow DOM does not shadow --oasis-glass-bg; Footer HUD >= 10.5px; Quick Controls radiogroup + roving tabIndex
    const shadowSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/shadow-theme.ts'), 'utf8');
    assert.equal(shadowSrc.includes('--oasis-glass-bg:color-mix'), false, 'Shadow DOM :host must not shadow host --oasis-glass-bg');
    assert.ok(shadowSrc.includes('--oasis-pop-bg:var(--oasis-glass-bg,var(--oasis-shadow-glass-bg));'));
    const hudCss = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/footer-hud-styles.ts'), 'utf8');
    assert.equal(hudCss.includes('9.5px'), false, 'Footer HUD must contain zero 9.5px micro-text');
    const quickSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/scene-popover-quick.tsx'), 'utf8');
    assert.match(quickSrc, /role="radiogroup" data-utility="themeMode"/);
    assert.match(quickSrc, /tabIndex=\{curMode === m \? 0 : -1\}/);

    // 5. Width-adaptive Vibe Band crew cap prevents crowding on narrow/standard composers while keeping headless max=10
    assert.equal(bandMod.bandMaxMembersForWidth(360), 4);
    assert.equal(bandMod.bandMaxMembersForWidth(500), 5);
    assert.equal(bandMod.bandMaxMembersForWidth(640), 6);
    assert.equal(bandMod.bandMaxMembersForWidth(820), 7);
    assert.equal(bandMod.bandMaxMembersForWidth(1100), 8);
    const band = new bandMod.BandPhysics();
    band.setStageWidth(640);
    band.setLiveTelemetry(9, 180, true);
    assert.equal(band.activeCount, 6, 'standard 640px composer caps visible band cleanly at 6 musicians');

    // 6. Studio App arbitrates multiple simultaneous recovery banners with clickable +1 expander
    const { render, h, OasisApp, createDefaultSnapshot } = await loadStudio();
    const restoreDoc = installDocument();
    const root = new TestElement('div');
    t.after(() => { render(null, root); restoreDoc(); });
    const snap = createDefaultSnapshot();
    snap.health = { ...snap.health, daemonPid: 1234, cdpConnected: false };
    snap.accountsAutoSwitch = { enabled: true, pendingSwitchLabel: 'Work Account' };
    render(h(OasisApp, { layoutMode: 'full', initialSection: 'live', externalSnapshot: snap, transport: {} }), root);
    const banners = root.all((el) => el.getAttribute('class') === 'oasis-recovery-banner');
    assert.equal(banners.length, 1, 'multiple recovery conditions must arbitrate into a single prioritized banner');
    const moreBtn = root.all((el) => el.getAttribute('class') === 'oasis-recovery-more')[0];
    assert.ok(moreBtn && moreBtn.tagName.toLowerCase() === 'button', '+N recovery badge must be an interactive button');
    assert.equal(moreBtn.textContent.trim(), '+1');
  });

  it('renders dedicated Cache popover, reserves floating-stage scroll clearance & closes second-round P1/P2 audit gaps (v2.40.2)', async (t) => {
    // 1. Dedicated Cache Hit Rate popover mode, tab switcher & non-conflicting Latest sparklines
    const popDir = makeTempDir('oasis-hud-pop-');
    const popOut = path.join(popDir, 'pop.mjs');
    t.after(() => rmTempDir(popDir));
    await esbuild({
      stdin: { resolveDir: ROOT, contents: "export { h, render } from 'preact'; export { ContextBreakdownPopover } from './packages/stage-ui/src/modules/footer-hud-popover.tsx';" },
      bundle: true, platform: 'node', format: 'esm', outfile: popOut, tsconfig: path.join(ROOT, 'tsconfig.base.json'),
    });
    const { render, h, ContextBreakdownPopover } = await import(pathToFileURL(popOut).href);
    const restoreDoc = installDocument();
    const root = new TestElement('div');
    t.after(() => { render(null, root); restoreDoc(); });
    let switchedMode = '';
    const dict = {
      'oasis.hud.ctxShort': 'Ctx',
      'oasis.dashboard.cachePrefix': 'Cache',
      'oasis.dashboard.prefixReuse': 'Prefix reuse',
      'oasis.dashboard.tokenIn': 'In',
      'oasis.dashboard.tokenOut': 'Out',
      'oasis.dashboard.cacheCurve': 'Cache Hit Curve',
      'oasis.dashboard.latest': 'Latest',
      'oasis.dashboard.reqsUnit': 'turns',
      'oasis.dashboard.ttftPrefix': 'TTFT',
      'oasis.telemetry.cacheHit': 'Cache Hit Rate',
      'oasis.telemetry.context': 'Context Usage',
      'oasis.telemetry.speed': 'Decode Speed',
      'oasis.telemetry.compactNow': 'Compact Conversation',
      'oasis.time.speedUnit': 't/s',
      'oasis.ctx.reconciled': 'Provider-reconciled',
      'oasis.hud.ctxUsed': 'Used',
      'oasis.hud.ctxAvailable': 'Available',
    };
    const tf = (k) => dict[k] ?? k;
    const baseProps = {
      ctxData: { totalTokens: 456_000, maxTokens: 512_000, usagePct: 89, systemTokens: 4000, rulesTokens: 3400, skillsTokens: 18_000, historyTokens: 416_000, toolsTokens: 14_000, attachmentsTokens: 0, compactionCount: 81, reconciled: true },
      tps: 186.7, ttftMs: 9600, cacheRate: 0.97, cacheReadTokens: 430_000, inputTokens: 13_300, outputTokens: 8_200, turnCount: 42,
      speedHistory: [120, 186.7], cacheHistory: [95, 99], pos: { left: 20, bottom: 64, maxHeight: 360 }, t: tf,
      onModeChange: (m) => { switchedMode = m; },
    };
    render(h(ContextBreakdownPopover, { ...baseProps, mode: 'cache' }), root);
    const cacheText = root.textContent;
    assert.ok(cacheText.includes('Cache Hit Rate 97%'), 'cache mode must headline Cache Hit Rate');
    assert.ok(cacheText.includes('Prefix reuse'), 'cache mode must render prefix reuse breakdown');
    assert.ok(cacheText.includes('Latest 99%'), 'sparkline must label latest point distinctly from session average');
    const tabs = root.all((el) => el.getAttribute('role') === 'tab');
    assert.equal(tabs.length, 2);
    assert.equal(tabs[0].getAttribute('aria-selected'), 'false');
    assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
    await tabs[0].fire('click');
    assert.equal(switchedMode, 'context');
    const hudSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/footer-hud.tsx'), 'utf8');
    assert.match(hudSrc, /onClick=\{openBreakdown\('cache'\)\}/);
    assert.match(hudSrc, /onClick=\{openBreakdown\('context'\)\}/);
    assert.match(hudSrc, /data-open=\{breakdownOpen && breakdownMode === 'cache' \? '1' : '0'\}/);

    // 2. Theme-independent floating-stage bottom scroll reserve (normal + column-reverse + gap/padding subtraction + teardown)
    const mkScrollDoc = (flexDir, paddingBottom = 0) => {
      const mk = (tag) => {
        const el = new TestElement(tag);
        Object.defineProperty(el, 'parentElement', { get() { return this.parentNode ?? null; } });
        Object.defineProperty(el, 'textContent', {
          get() { return this.data ?? this.childNodes.map((c) => c.textContent).join(''); },
          set(v) { this.childNodes = []; this.data = String(v); },
        });
        el.querySelector = (sel) => {
          if (sel.includes('planner-response-text')) return el.all((n) => n.getAttribute?.('data-testid') === 'planner-response-text')[0] ?? null;
          return null;
        };
        return el;
      };
      const head = mk('head');
      const body = mk('body');
      const conv = mk('div'); conv.setAttribute('data-testid', 'conversation-view');
      const vp = mk('div');
      vp.scrollHeight = 1000; vp.clientHeight = 400; vp.scrollTop = 600;
      vp.getBoundingClientRect = () => ({ left: 0, right: 800, top: 0, bottom: 700, width: 800, height: 700 });
      const msg = mk('div'); msg.setAttribute('data-testid', 'planner-response-text');
      vp.appendChild(msg); conv.appendChild(vp); body.appendChild(conv);
      const doc = {
        head, body, documentElement: body,
        createElement: (tag) => mk(tag),
        querySelector: (sel) => (sel.includes('data-oasis-stage-reserve') ? head.all((e) => e.getAttribute('data-oasis-stage-reserve') === '1')[0] ?? null : null),
        querySelectorAll: (sel) => {
          if (sel.includes('data-oasis-stage-reserve')) return head.all((e) => e.getAttribute('data-oasis-stage-reserve') === '1');
          if (sel.includes('data-oasis-stage-vp')) return body.all((e) => e.getAttribute('data-oasis-stage-vp') != null);
          if (sel.includes('conversation-view')) return [conv];
          return [];
        },
      };
      const win = { getComputedStyle: () => ({ overflowY: 'auto', flexDirection: flexDir, paddingBottom: `${paddingBottom}px` }) };
      return { doc, win, vp, head };
    };
    const { doc: d1, win: w1, vp: vp1, head: h1 } = mkScrollDoc('column', 12);
    flatSeamMod.syncStageBottomReserve(d1, w1, 60, { top: 704, bottom: 800, left: 0, right: 800, width: 800, height: 96 });
    assert.equal(vp1.getAttribute('data-oasis-stage-vp'), '1');
    assert.equal(vp1.scrollTop, 644, 'bottom-pinned viewport nudges scrollTop by net reserve (60 - 4 gap - 12 pad = 44px)');
    assert.ok(h1.textContent.includes('--oasis-stage-pad:44px'));
    flatSeamMod.clearFlatShellSeamMarkers(d1);
    assert.equal(vp1.getAttribute('data-oasis-stage-vp'), '1', 'disabling host theme must not strip active stage bottom reserve');
    flatSeamMod.clearStageBottomReserve(d1);
    assert.equal(vp1.getAttribute('data-oasis-stage-vp'), null);

    const { doc: d2, win: w2, vp: vp2 } = mkScrollDoc('column-reverse', 0);
    flatSeamMod.syncStageBottomReserve(d2, w2, 60, { top: 700, bottom: 800, left: 0, right: 800, width: 800, height: 100 });
    assert.equal(vp2.getAttribute('data-oasis-stage-vp'), 'rev');
    assert.equal(stageStylesMod.resolveStageBottomReservePx({ config: { sensory: { pianoMode: 'band', entityMode: 'off' } } }, false, false), 60);
    assert.equal(stageStylesMod.resolveStageBottomReservePx({ config: { sensory: { pianoMode: 'band', entityMode: 'off' } } }, false, true), 0);
    // Progress Orb / top-stage entity sits at topFootY (-52px in band) + 40/48/64px height; reserve clears orb + 12px crisp breathing gap
    assert.equal(stageStylesMod.resolveStageBottomReservePx({ config: { sensory: { pianoMode: 'band', entityMode: 'instrument' } }, petScale: 2 }, false, false), 104);
    assert.equal(stageStylesMod.resolveStageBottomReservePx({ config: { sensory: { pianoMode: 'band', entityMode: 'instrument' } }, petScale: 4 }, false, false), 128);
    // Embedded MCP App <iframe> AND Oasis turn-ops fork bar inside chat must NOT strip stage bottom reserve
    const { doc: d3, win: w3, vp: vp3, head: h3 } = mkScrollDoc('column', 12);
    const mcpFrame = d3.createElement('iframe');
    const turnBar = d3.createElement('span');
    turnBar.setAttribute('data-oasis-root', 'turn-ops-1');
    turnBar.setAttribute('data-oasis-turn-bar', '1');
    vp3.appendChild(mcpFrame);
    vp3.appendChild(turnBar);
    const origQS = vp3.querySelector.bind(vp3);
    vp3.querySelector = (sel) => {
      if (sel.includes('iframe')) return mcpFrame;
      if (sel.includes('[data-oasis-root]') && !sel.includes(':not([data-oasis-turn-bar])')) return turnBar;
      return origQS(sel);
    };
    flatSeamMod.syncScrollFeatherMarker(d3, w3, true);
    assert.equal(vp3.getAttribute('data-oasis-scroll-feather'), null, 'iframe keeps scroll-feather disabled');
    flatSeamMod.syncStageBottomReserve(d3, w3, 116, { top: 704, bottom: 800, left: 0, right: 800, width: 800, height: 96 });
    assert.equal(vp3.getAttribute('data-oasis-stage-vp'), '1', 'iframe & turn-ops bar inside conversation must not strip stage bottom reserve');
    assert.ok(h3.textContent.includes('--oasis-stage-pad:100px') && h3.textContent.includes('--oasis-stage-scroll-pad:112px'));
    // When existingPad >= scrollPad, spacer is omitted (vp="pad") while scroll-padding-bottom remains active
    const { doc: d4, win: w4, vp: vp4, head: h4 } = mkScrollDoc('column', 140);
    assert.equal(flatSeamMod.syncStageBottomReserve(d4, w4, 116, { top: 704, bottom: 800, left: 0, right: 800, width: 800, height: 96 }), true);
    assert.equal(vp4.getAttribute('data-oasis-stage-vp'), 'pad');
    assert.equal(flatSeamMod.hasActiveStageBottomReserve(d4), true);
    assert.ok(h4.textContent.includes('--oasis-stage-scroll-pad:112px'));
    // Short thread starting well above composer (scrollPad=0) re-syncs automatically once vpRect.bottom grows
    const { doc: d5, win: w5, vp: vp5 } = mkScrollDoc('column', 0);
    let vp5Bot = 400;
    vp5.getBoundingClientRect = () => ({ left: 0, right: 800, top: 0, bottom: vp5Bot, width: 800, height: vp5Bot });
    assert.equal(flatSeamMod.syncStageBottomReserve(d5, w5, 116, { top: 700, bottom: 800, left: 0, right: 800, width: 800, height: 100 }), true);
    assert.equal(flatSeamMod.hasActiveStageBottomReserve(d5), true);
    vp5Bot = 700;
    assert.equal(flatSeamMod.hasActiveStageBottomReserve(d5), false, 'vpRect.bottom growth invalidates zero-reserve cache');
    // Inner single-child list paddingBottom is deducted even when rawGap >= 0 (prevents oversized empty void above orb)
    const { doc: d6, vp: vp6, head: h6 } = mkScrollDoc('column', 0);
    const innerList = d6.createElement('div');
    const origMsg = vp6.childNodes[0];
    vp6.childNodes = [];
    innerList.appendChild(origMsg);
    vp6.appendChild(innerList);
    vp6.children = [innerList];
    vp6.firstElementChild = innerList;
    const w6 = { getComputedStyle: (el) => ({ overflowY: 'auto', flexDirection: 'column', paddingBottom: el === innerList ? '52px' : '0px' }) };
    flatSeamMod.syncStageBottomReserve(d6, w6, 104, { top: 704, bottom: 800, left: 0, right: 800, width: 800, height: 96 });
    assert.ok(h6.textContent.includes('--oasis-stage-pad:48px'), 'deducts inner list paddingBottom when rawGap >= 0 (104 - 4 gap - 52 inner = 48px)');

    // 3. Width-capped Vibe Band still reflects true concurrent crew count in captions
    const band = new bandMod.BandPhysics();
    band.setStageWidth(640);
    band.setLiveTelemetry(6, 180, true);
    assert.equal(band.activeCount, 6);
    assert.equal(band.liveWorkers, 6);
    const drawn = [];
    const mockCtx = new Proxy({
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText: (s) => ({ width: s.length * 6 }),
      fillText: (text) => drawn.push(text),
    }, { get: (target, prop) => (prop in target ? target[prop] : () => {}) });
    bandRendererMod.drawBandStage(mockCtx, 640, 56, 20, band, true, '#72c8ff', false);
    assert.ok(drawn.some((line) => line.includes('9x')), `width-capped band caption must report true 9x workload (got: ${drawn.join(', ')})`);

    // 4. Pre-ended 204 response resolves empty text instead of PROXY_PREMATURE_CLOSE; incomplete still rejects
    const res204 = Object.assign(new EventEmitter(), { statusCode: 204, statusMessage: 'No Content', headers: {}, complete: true, readableEnded: true, destroyed: true, destroy() {} });
    const w204 = proxyRedirect.wrapIncomingMessage(res204, () => {}, 'https://example.com', 1024);
    assert.equal(await w204.text(), '');
    const resTrunc = Object.assign(new EventEmitter(), { statusCode: 200, statusMessage: 'OK', headers: {}, complete: false, readableEnded: true, destroyed: true, destroy() {} });
    const wTrunc = proxyRedirect.wrapIncomingMessage(resTrunc, () => {}, 'https://example.com', 1024);
    await assert.rejects(wTrunc.text(), (e) => e?.code === 'PROXY_PREMATURE_CLOSE');

    // 5. Stale .evict reaper uses atomic rename & nonce ownership; signalCode & dead kill resolve immediately
    const tmp = makeTempDir('oasis-v2402-evict');
    t.after(() => rmTempDir(tmp));
    const lockPath = path.join(tmp, 'update.lock');
    const evictPath = `${lockPath}.evict`;
    fs.writeFileSync(lockPath, JSON.stringify({ pid: -1, nonce: 'dead', tsMs: Date.now() }));
    fs.writeFileSync(evictPath, 'stale-owner');
    const old = new Date(Date.now() - 12_000);
    fs.utimesSync(evictPath, old, old);
    const release = updateRollback.acquireUpdateLock(lockPath);
    assert.equal(fs.existsSync(evictPath), false);
    release();

    const sigChild = Object.assign(new EventEmitter(), { exitCode: null, signalCode: 'SIGTERM', kill: () => { throw new Error('should not kill signaled child'); } });
    await procLimitsMod.awaitChildTermination(sigChild, 500);
    const deadChild = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null, kill: () => { throw new Error('ESRCH'); } });
    const t0 = Date.now();
    await procLimitsMod.awaitChildTermination(deadChild, 2000);
    assert.ok(Date.now() - t0 < 200, 'awaitChildTermination must resolve immediately when kill fails synchronously');

    // 6. Spine/matte flat user bubble border:0, shiki body fallback omits attributes, Quick Controls Home/End & Swift fixes
    const edFlatCss = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'dark'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'editorial', userBubbleStyle: 'spine',
    }).css;
    assert.match(edFlatCss, /:is\(\[data-testid="user-message-bubble"\],\.agy-user-bubble\)\{[^}]*border:0!important;/);
    const shikiSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/shiki-harmonizer.ts'), 'utf8');
    assert.match(shikiSrc, /target === doc\.body \? baseOpts : richOpts/);
    const quickSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/scene-popover-quick.tsx'), 'utf8');
    assert.match(quickSrc, /e\.key === 'Home'/);
    assert.match(quickSrc, /querySelectorAll\('\[role="radio"\]'\)/);
    const petSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPet.swift'), 'utf8');
    assert.match(petSwift, /syncOcclusionState\(for: panel, forceRenderIfVisible: true\)/);
    const audioSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisAudioCompanion.swift'), 'utf8');
    assert.match(audioSwift, /self\.engine === eng else \{ return \}/);
    assert.match(audioSwift, /let needRebuild = needsEngineRestart \|\| \(try\? eng\.start\(\)\) == nil/);
    assert.match(audioSwift, /if pid > 0 \{ kill\(pid, SIGKILL\) \}/);
  });

  it('closes full-stack v2.40.3 adversarial audit gaps (SSRF IPv6, exact compact, quota jitter, mission dedupe, sparkline %, stage overlap, cursive & Swift)', async (t) => {
    // 1. SSRF IPv6 16-byte filter blocks IPv4-compatible & SIIT bypasses while allowing public IPv6
    for (const bad of ['::127.0.0.1', '::7f00:1', '::169.254.169.254', '::a9fe:a9fe', '::ffff:0:127.0.0.1', '::ffff:0:7f00:1']) {
      assert.equal(ruleWebhookMod.isPrivateIpAddress(bad), true, `must block SSRF IPv6 ${bad}`);
    }
    assert.equal(ruleWebhookMod.isPrivateIpAddress('2606:4700:4700::1111'), false);

    // 2. resolveHubTargetId prioritizes conversationId before ctxTargetId; session.compact requires exact match
    const fakeTm = { getAttachedHubIds: () => ['hub-a', 'hub-b'] };
    const cascades = new Map([['hub-a', 'conv-a'], ['hub-b', 'conv-b']]);
    assert.equal(openStudioMod.resolveHubTargetId(fakeTm, 'hub-a', 'conv-b', cascades), 'hub-b');
    const rpcSrc = fs.readFileSync(path.join(process.cwd(), 'packages/daemon/src/rpc/ai-external-preview-session-rpc.ts'), 'utf8');
    assert.match(rpcSrc, /hubs\.find\(\(id\) => deps\.hubActiveCascades\?\.get\(id\) === conversationId\)/);

    // 3. QuotaBurnTracker tolerates ±120s resetTime jitter & 100%-full anchor transitions
    const tracker = new quotaBurnMod.QuotaBurnTracker(null);
    const t0 = 1_750_000_000_000;
    const p1 = tracker.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 1.0, resetTimeMs: null, nowMs: t0 });
    assert.equal(p1.length, 1);
    const p2 = tracker.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 0.92, resetTimeMs: t0 + 18_000_000, nowMs: t0 + 60_000 });
    assert.equal(p2.length, 2, 'transition from 100% synthetic anchor to concrete resetTime must preserve 2-point curve');
    const p3 = tracker.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 0.86, resetTimeMs: t0 + 18_003_000, nowMs: t0 + 120_000 });
    assert.equal(p3.length, 3, '±3s resetTime jitter must merge into existing burn series');

    // 4. MissionLanes deduplicates session-owned external workers; UsageInsightsDeck weights TPS & skips compaction; anomalies inspects responseModelFull
    const lanes = missionMod.buildMissionLanes({
      sessions: [{
        conversationId: 'c1', title: 'S1', source: 'app', model: 'm1', orbState: 'working',
        subagents: [{ id: 'wrk-1', kind: 'codex', label: 'Audit', status: 'running' }],
      }],
      externalWorkers: [{ id: 'wrk-1', kind: 'codex', target: 'codex', status: 'running', activeCount: 1 }],
    });
    assert.equal(lanes.running.filter((x) => x.badge === 'CODEX').length, 1, 'session-owned external worker must not double-render');

    const totals = usageDeckMod.computeUsageTelemetry([
      { id: '1', model: 'm', role: 'compaction', inputTokens: 100, cacheReadTokens: 0, outputTokens: 10, tps: 900, ttftMs: 50, timestampMs: 1 },
      { id: '2', model: 'm', role: 'main', inputTokens: 100, cacheReadTokens: 0, outputTokens: 100, tps: 50, streamingMs: 2000, ttftMs: 400, timestampMs: 2 },
      { id: '3', model: 'm', role: 'main', inputTokens: 100, cacheReadTokens: 0, outputTokens: 900, tps: 150, streamingMs: 6000, ttftMs: 600, timestampMs: 3 },
    ]);
    assert.ok(Math.abs(totals.avgTps - 125) < 0.01, `token-weighted avgTps should be 1000/8=125 (got ${totals.avgTps})`);
    assert.equal(totals.p50TtftMs, 500, 'compaction row must not skew TTFT median');

    const switches = anomaliesMod.annotateModelRoutingSwitches([
      { id: 'r1', conversationId: 'c1', model: 'Gemini Neon', responseModel: 'gemini-4-neon', responseModelFull: 'gemini-4-neon-control', timestampMs: 1000 },
      { id: 'r2', conversationId: 'c1', model: 'Gemini Neon', responseModel: 'gemini-4-neon', responseModelFull: 'gemini-4-neon-treatment', timestampMs: 2000 },
    ]);
    assert.equal(switches.has('r2'), true, 'variant shift in responseModelFull must trigger model_switch');

    // 5. OasisDb pruneRetention cleans old scan_watermarks & terminal external_workers; status filter works in SQL
    const tmp = makeTempDir('oasis-v2403-db');
    t.after(() => rmTempDir(tmp));
    const db = new storeMod.OasisDb(path.join(tmp, 'oasis.db'));
    try {
      const now = Date.now();
      const old = now - 40 * 86_400_000;
      db.setScanWatermark({ sourceKey: 'old::c1', stamp: '1|1', lastScannedAtMs: old, extra: {} });
      db.setScanWatermark({ sourceKey: 'new::c2', stamp: '2|2', lastScannedAtMs: now, extra: {} });
      db.upsertExternalWorker({ workerId: 'w-old', backend: 'codex', ownerConversationId: 'c1', status: 'completed', createdAtMs: old, updatedAtMs: old, finishedAtMs: old });
      db.upsertExternalWorker({ workerId: 'w-run', backend: 'codex', ownerConversationId: 'c2', status: 'running', createdAtMs: now, updatedAtMs: now });
      db.pruneRetention(2000, 4000, 30, now);
      assert.equal(db.getScanWatermark('old::c1'), null);
      assert.ok(db.getScanWatermark('new::c2'));
      assert.equal(db.getExternalWorker('w-old'), null);
      assert.equal(db.listExternalWorkers(undefined, 'running').length, 1);
    } finally {
      db.close();
    }

    // 6. Sparkline scales % to 0..100, handles NaN & single-point; thought-cursive matches subagents/tasks running; Swift & Win32 guards
    const popDir = makeTempDir('oasis-v2403-spark-');
    const popOut = path.join(popDir, 'spark.mjs');
    t.after(() => rmTempDir(popDir));
    await esbuild({
      stdin: { resolveDir: ROOT, contents: "export { h, render } from 'preact'; export { Sparkline } from './packages/stage-ui/src/modules/footer-hud-popover.tsx';" },
      bundle: true, platform: 'node', format: 'esm', outfile: popOut, tsconfig: path.join(ROOT, 'tsconfig.base.json'),
    });
    const { render, h, Sparkline } = await import(pathToFileURL(popOut).href);
    const restoreDoc = installDocument();
    const sRoot = new TestElement('div');
    t.after(() => { render(null, sRoot); restoreDoc(); });
    render(h(Sparkline, { values: [4, 5, Number.NaN], label: 'Cache', unit: '%' }), sRoot);
    const linePath = sRoot.all((e) => e.tagName === 'path' && e.getAttribute('fill') === 'none')[0];
    assert.ok(linePath && !linePath.getAttribute('d').includes('NaN'), 'Sparkline must sanitize NaN');
    assert.ok(linePath.getAttribute('d').includes('23.2'), '4% cache curve must plot near baseline (y=23.2), not ceiling (y=4)');
    render(h(Sparkline, { values: [42], label: 'Single', unit: 't/s' }), sRoot);
    assert.equal(sRoot.all((e) => e.tagName === 'circle').length, 1, 'single-point Sparkline must render visible circle');

    const cursiveSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/thought-cursive.ts'), 'utf8');
    assert.match(cursiveSrc, /subagents\?\(\?:\\\\s\*\/\\\\s\*tasks\?\)\?\|tasks\?\) running/);
    assert.match(cursiveSrc, /子代理\(\?:\\\\s\*\/\\\\s\*任\[務务\]\)\?/);
    assert.match(cursiveSrc, /r\.type === 'characterData'/);

    const winVault = credVaultMod.createCredentialVault({ adapter: 'win32-credman', env: { SystemRoot: 'C:\\Windows' } });
    assert.equal(winVault.kind, 'win32-credman');
    const winLaunch = codexMod.resolveWinCmdLaunch('codex', ['--version'], 'win32', { PATH: '"C:\\Program Files\\nodejs";C:\\Tools' });
    assert.equal(winLaunch.file, 'codex');

    const portraitSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetPortrait.swift'), 'utf8');
    assert.match(portraitSwift, /self\.talkPlayer === player else \{ return \}/);
    const layoutSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetLayout.swift'), 'utf8');
    assert.match(layoutSwift, /self\.removeDisplaySleepObservers\(\)/);
  });

  it('closes v2.40.4 post-release adversarial verification findings (0x0 reserve, avgTps buffered-tail, flat select chevron, multi-hub poses, relaunch & QuotaBurn)', async () => {
    // 1. Buffered-tail flush avgTps never exceeds peakTps (derives duration from vetted tps)
    const totals = usageDeckMod.computeUsageTelemetry([
      { id: 'b1', model: 'm', role: 'main', inputTokens: 100, cacheReadTokens: 0, outputTokens: 1000, tps: 99.5, streamingMs: 50, durationMs: 10050, ttftMs: 10000, timestampMs: 1 },
      { id: 'b2', model: 'm', role: 'main', inputTokens: 100, cacheReadTokens: 0, outputTokens: 1000, tps: 100.5, streamingMs: 9950, durationMs: 10000, ttftMs: 50, timestampMs: 2 },
    ]);
    assert.ok(totals.avgTps <= totals.peakTps + 0.01, `avgTps (${totals.avgTps}) must never exceed peakTps (${totals.peakTps})`);
    assert.ok(totals.avgTps > 99 && totals.avgTps < 101);

    // 2. QuotaBurnTracker ignores expired 100% cycles & retires synthetic anchor after concrete handoff
    const tracker = new quotaBurnMod.QuotaBurnTracker(null);
    const now = 1_760_000_000_000;
    tracker.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 1.0, resetTimeMs: now - 5_000, nowMs: now - 60_000 });
    const fresh = tracker.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 18_000_000, nowMs: now });
    assert.equal(fresh.length, 1, 'expired 100% cycle must not bleed into new cycle');
    const t2 = new quotaBurnMod.QuotaBurnTracker(null);
    t2.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 1.0, resetTimeMs: null, nowMs: now });
    t2.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 0.92, resetTimeMs: now + 17_000_000, nowMs: now + 60_000 });
    const pShift = t2.observeBucket({ bucketId: '5h', window: '5h', remainingFraction: 0.85, resetTimeMs: now + 17_500_000, nowMs: now + 120_000 });
    assert.equal(pShift.length, 1, 'retired synthetic anchor must not resurrect when concrete reset shifts');

    // 3. Flat Studio styles preserve <select> chevron background-image, narrow sidecar connection specificity & unified pet scale
    const studioCss = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/styles.ts'), 'utf8');
    assert.match(studioCss, /\[data-flat="1"\]\[data-oasis-scheme="dark"\] :is\(\.oasis-input, \.oasis-select, \.oasis-textarea\):not\(:focus\) \{ background-color:/);
    const fullCss = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/styles-full.ts'), 'utf8');
    assert.match(fullCss, /\.oasis-connection, \.oasis-connection\[data-online="true"\] \{ width: 20px; height: 20px; padding: 0;/);
    const petCss = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/styles-pet-stage.ts'), 'utf8');
    assert.match(petCss, /\.oasis-pet-stage \{ --pet-scale: 0\.84; \}/);

    // 4. Flat host CSS restores form control borders; Spotlight badge lifts above piano/band; 0x0 topAnchorRect guarded
    const flatCss = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'dark'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true,
    }).css;
    assert.match(flatCss, /:not\(input\):not\(select\):not\(textarea\)/);
    assert.match(flatCss, /border-color:var\(--oasis-b2\)!important/);
    const stageCss = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/composer-stage-styles.ts'), 'utf8');
    assert.match(stageCss, /\.oasis-ring-wrap:has\(\[data-spotlight="1"\]\)\{z-index:6\}/);
    const seamSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/flat-shell-seam.ts'), 'utf8');
    assert.match(seamSrc, /topAnchorRect\.width <= 0 \|\| topAnchorRect\.height <= 0/);

    // 5. Multi-hub stage-sync excludes poses from broadcast fast path; Linux/Win relaunch & hook-json ACP parity
    const syncSrc = fs.readFileSync(path.join(process.cwd(), 'packages/daemon/src/stage-sync.ts'), 'utf8');
    assert.match(syncSrc, /if \(!groupNeedsPoses && byCascade\.size === 1 && ids\.length > 1/);
    const relaunchSrc = fs.readFileSync(path.join(process.cwd(), 'packages/power-services/src/proxy/relaunch.ts'), 'utf8');
    assert.match(relaunchSrc, /tolower\(\$2\) ~ \/\(\^\|\\\\\/\)antigravity\$\//);
    assert.match(relaunchSrc, /CloseMainWindow\(\)/);
    assert.match(relaunchSrc, /Remove-Item Env:OASIS_RELAUNCH_EXE/);
    assert.match(relaunchSrc, /\(\\\\\\\\?\*\)"|\(\\\\\*\)"/);
    const aggSrc = fs.readFileSync(path.join(process.cwd(), 'packages/telemetry/src/aggregator.ts'), 'utf8');
    assert.match(aggSrc, /existing\.source !== src\.source \|\| canonicalDirKey\(existing\.dataDir\) !== srcCanon/);
    const hookC = fs.readFileSync(path.join(process.cwd(), 'native/hook-probe/hook-json.c'), 'utf8');
    assert.match(hookC, /if \(is_acp\) \{\s*src_product = NULL;/);
    const officialQuotaSrc = fs.readFileSync(path.join(process.cwd(), 'packages/telemetry/src/official-quota.ts'), 'utf8');
    assert.match(officialQuotaSrc, /seenBuckets\.has\(b\)/);
    const quotaBurnSrc = fs.readFileSync(path.join(process.cwd(), 'packages/telemetry/src/quota-burn.ts'), 'utf8');
    assert.match(quotaBurnSrc, /s\.id === sampleId && s\.active/);
    assert.match(quotaBurnSrc, /if \(!s\.active\) continue;/);
    const stageSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/composer-stage.tsx'), 'utf8');
    assert.match(stageSrc, /!hasActiveStageBottomReserve\(ctx\.doc\)/);
  });
});
