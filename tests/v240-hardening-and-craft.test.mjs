import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';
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
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'balanced',
      monoFontFamily: 'FiraCode Nerd Font Mono', italicFontFamily: '',
    }).css;
    assert.ok(darkFlatCss.includes('--oasis-glass-filter:blur(20px) saturate(145%);'));
    assert.match(darkFlatCss, /:is\(\[data-testid="user-message-bubble"\],\.agy-user-bubble\)\{[^}]*border:0!important;/, 'flat borderless user bubble must have zero 4-sided box border');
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
});
