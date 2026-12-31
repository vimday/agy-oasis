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
]);

describe('v2.40.0 Deep-Research Engineering Hardening & High-Craft Aesthetic Upgrade', () => {
  it('hardens Windows notifications (-EncodedCommand + stdin), proxy redirect allowlist/secret stripping/premature-close, IP TLS SAN, atomic update lock & async worker dispose', async (t) => {
    // 1. Windows PowerShell toast resists Unicode U+2019 curly-quote & newline injection via static -EncodedCommand + stdin
    const calls = [];
    const ok = osNotify.sendCrossPlatformNotification("Oasis’ $(whoami)\r\n<tag>", 'Line & 1\nLine 2', {
      platform: 'win32',
      execFn: (file, args, stdin) => calls.push({ file, args, stdin }),
    });
    assert.equal(ok, true);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].args.includes('-EncodedCommand'));
    assert.ok(!calls[0].args.includes('-Command'));
    assert.equal(calls[0].stdin, 'Oasis’ $(whoami) <tag>\nLine & 1 Line 2\n');

    // 2. createProxyUpdateFetch forwards redirect: 'manual' and update-installer bounds checksum reads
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

    // 3. Cross-origin redirect strips API key / token / secret headers; wrapIncomingMessage rejects premature close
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

    // 4. IP-literal TLS checkServerIdentity in socks5-connect & proxy-probe
    for (const rel of ['packages/power-services/src/proxy/socks5-connect.ts', 'packages/power-services/src/proxy/proxy-probe.ts']) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      assert.match(src, /checkServerIdentity:\s*\(_h(?:ost)?,\s*cert\)\s*=>\s*tls\.checkServerIdentity\(/);
    }

    // 5. Atomic hardlink update lockfile with nonce ownership verification
    const tmp = makeTempDir('oasis-v240-lock');
    t.after(() => rmTempDir(tmp));
    const lockPath = path.join(tmp, 'update.lock');
    const release = updateRollback.acquireUpdateLock(lockPath);
    const lockData = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    assert.equal(lockData.pid, process.pid);
    assert.match(lockData.nonce, /^[0-9a-f]{16}$/);
    assert.throws(() => updateRollback.acquireUpdateLock(lockPath), /Another update is already in progress/);
    release();
    assert.equal(fs.existsSync(lockPath), false);

    // 6. Async orchestrator.dispose() awaits pending worker completion before DB close + Windows taskkill escalation
    let settled = false;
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
      wakeup: { notify: async () => {} },
    });
    orch.runWorker({ target: 'mock', prompt: 'hi' });
    await orch.dispose(500);
    assert.equal(settled, true, 'async dispose must await in-flight worker finalization');
    const procLimSrc = fs.readFileSync(path.join(process.cwd(), 'packages/power-services/src/external-agents/process-limits.ts'), 'utf8');
    assert.match(procLimSrc, /taskkill/);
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

      // Mutate step 50 (< stepFloor 495) to status=3 AND append step 560 to trigger delta-scan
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

    // 3. flat-shell-seam drops 250ms TTL rescan & updates edge-aware at-top/at-bottom attributes on scroll
    const seamSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/flat-shell-seam.ts'), 'utf8');
    assert.equal(seamSrc.includes('now - prevGeo.ts < 250'), false);
    assert.match(seamSrc, /data-oasis-at-top/);
    assert.match(seamSrc, /data-oasis-at-bottom/);

    // 4. Shiki harmonizer early-exits when root & scheme unchanged; Swift idle power & stat optimizations present
    const shikiSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/shiki-harmonizer.ts'), 'utf8');
    assert.match(shikiSrc, /if \(prev && prev\.root === target && prev\.isDark === schemeIsDark\) return;/);

    const renSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetRenderers.swift'), 'utf8');
    assert.match(renSwift, /private static func resolveUserRoot\(\) -> URL/);
    assert.match(renSwift, /private static let cachedBundledRoots: \[URL\]/);
    assert.match(renSwift, /bundledRecheckSec: CFAbsoluteTime = 30\.0/);
    const metalSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetMetal.swift'), 'utf8');
    assert.match(metalSwift, /layer\.allowsNextDrawableTimeout = true/);
    const audioSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisAudioCompanion.swift'), 'utf8');
    assert.match(audioSwift, /deepIdleStopItem/);
    assert.match(audioSwift, /eng\.stop\(\)/);
    const petSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPet.swift'), 'utf8');
    assert.match(petSwift, /self\.passthrough\.stop\(\)/);
  });

  it('elevates Studio light cards positively, aligns native themes with OKLCH borders/flat parity, preserves luminous prose & diff syntax, and unifies motion/HUD/Studio polish', async (t) => {
    // 1. Positive Light-mode card elevation polarity across all Light presets
    for (const preset of themeEngine.THEME_PRESETS) {
      if (preset.mode !== 'light' && !preset.adaptive) continue;
      const tokens = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode(preset.id, 'light'));
      const layered = studioTheme.resolveStudioThemeState({
        preset: preset.id, applyToHost: true, enabled: true, mode: 'light', surfaceStyle: 'layered', flatBorderless: false,
      }, false);
      const lPage = themeEngine.hexToOklch(layered.vars['--oasis-s0']).l;
      const lCard = themeEngine.hexToOklch(layered.vars['--oasis-s1']).l;
      assert.ok(lCard >= lPage, `${preset.id} light layered card L=${lCard.toFixed(3)} must not sink below page L=${lPage.toFixed(3)}`);

      const flat = studioTheme.resolveStudioThemeState({
        preset: preset.id, applyToHost: true, enabled: true, mode: 'light', surfaceStyle: 'flat', flatBorderless: true,
      }, false);
      assert.match(flat.vars['--oasis-s1'], /^color-mix\(in srgb, #fff 68%/i, `${preset.id} light flat card lifts with porcelain white`);
    }

    // 2. Native Antigravity themes: surface-tinted OKLCH borders & flat preset sidebar/border parity
    const nativeFlexoki = nativeThemeMod.buildNativeAntigravityTheme('flexoki', 'light');
    assert.ok(!nativeFlexoki.seeds.border.startsWith('#151822'), 'warm light theme border must be surface-tinted OKLCH, not icy #151822');
    const nativePrismDark = nativeThemeMod.buildNativeAntigravityTheme('prism', 'dark');
    assert.equal(nativePrismDark.seeds.sidebar, nativePrismDark.seeds.background, 'flat native preset unifies sidebar and background');
    assert.ok(!nativePrismDark.seeds.border.startsWith('#EEF2FF'), 'dark native border must be surface-tinted OKLCH');

    // 3. Diff lines preserve syntax highlighting, reduced-motion covers animations, typography avoids optimizeLegibility & bogus FiraCode italic
    const css = themeEngine.compileSeedToCss(themeEngine.resolvePresetSeedForMode('prism', 'dark'), {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'balanced',
      monoFontFamily: 'FiraCode Nerd Font Mono', italicFontFamily: '',
    }).css;
    assert.ok(css.includes('--oasis-glass-filter:blur(20px) saturate(145%);'));
    assert.ok(!css.includes('color:color-mix(in srgb,var(--success) 34%,var(--foreground))!important'), 'diff-add must not flatten syntax token colors');
    assert.ok(css.includes('animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important'));
    assert.ok(css.includes('text-rendering:auto;'));
    assert.ok(css.includes('text-rendering:optimizeSpeed'));
    assert.ok(css.includes('font-synthesis-weight:auto;font-synthesis-style:auto;'));
    assert.ok(!css.includes("font-family:'OasisGhosttyItalic'"), 'must not emit bogus italic @font-face for non-italic FiraCode');
    assert.ok(css.includes("font-family:'OasisEditorialCJK';font-style:italic;font-weight:500 700;"));

    // 4. Footer HUD >= 10.5px floor, popover radiogroup + glass vars, Studio single arbitrated recovery banner & boot skeleton
    const hudCss = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/footer-hud-styles.ts'), 'utf8');
    assert.equal(hudCss.includes('9.5px'), false, 'Footer HUD must contain zero 9.5px micro-text');
    const popCss = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/scene-popover-styles.ts'), 'utf8');
    assert.match(popCss, /backdrop-filter:var\(--oasis-pop-filter\)/);
    assert.match(popCss, /prefers-reduced-motion:reduce/);
    const quickSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/scene-popover-quick.tsx'), 'utf8');
    assert.match(quickSrc, /role="radiogroup" data-utility="themeMode"/);

    // 5. Studio App arbitrates multiple simultaneous recovery banners into a single prioritized banner with +N badge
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
    assert.ok(root.textContent.includes('+1'), 'secondary queued recovery notice count shown as +1');
  });
});
