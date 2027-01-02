import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';

describe('v2.41.0 Full-Codebase Craft, Security, Storage & Native Hardening', async () => {
  const [protocol, themeEngine, i18n, power, store, sidecarHttp, rpcTypes, navMod] = await Promise.all([
    loadWorkspaceModule('protocol'),
    loadWorkspaceModule('theme-engine'),
    loadWorkspaceModule('i18n'),
    loadWorkspaceModule('power-services'),
    loadWorkspaceModule('store'),
    loadWorkspaceModule('daemon', 'sidecar-http'),
    loadWorkspaceModule('daemon', 'rpc/types'),
    loadWorkspaceModule('studio-ui', 'navigation'),
  ]);
  const { resolveConfinedWorkspaceDir, resolveSafeSyncDir } = rpcTypes;

  it('compiles all 5 architectural userBubbleStyle variants (editorial default, rail, plinth, etched, plain), migrates legacy values, and wires Studio search', () => {
    assert.deepEqual(protocol.USER_BUBBLE_STYLES, ['editorial', 'rail', 'plinth', 'etched', 'plain']);
    const defaults = protocol.createDefaultOklchThemeParams();
    assert.equal(defaults.userBubbleStyle, 'editorial');
    assert.equal(protocol.OklchThemeParamsSchema.parse({ userBubbleStyle: 'rail' }).userBubbleStyle, 'rail');
    assert.equal(protocol.OklchThemeParamsSchema.parse({ userBubbleStyle: 'plain' }).userBubbleStyle, 'plain');
    assert.equal(protocol.OklchThemeParamsSchema.parse({ userBubbleStyle: 'prism' }).userBubbleStyle, 'editorial');
    assert.equal(protocol.OklchThemeParamsSchema.parse({ userBubbleStyle: 'spine' }).userBubbleStyle, 'rail');
    assert.equal(protocol.OklchThemeParamsSchema.parse({ userBubbleStyle: 'matte' }).userBubbleStyle, 'plain');

    const seedDark = themeEngine.resolvePresetSeedForMode('prism', 'dark');
    const seedLight = themeEngine.resolvePresetSeedForMode('prism', 'light');
    const cssEditorial = themeEngine.compileSeedToCss(seedDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, proseAccent: 'minimal',
    }).css;
    assert.match(cssEditorial, /background-size:100% 1px,100% 100%!important;background-position:top 1px center,center!important;background-repeat:no-repeat!important;border:0!important;border-radius:12px 12px 4px 12px!important;box-shadow:inset 0 0 0 1px /, 'editorial default emits satin-glass architectural bubble + unobstructed top optical filament even when proseAccent is minimal');
    const cssEditorialLight = themeEngine.compileSeedToCss(seedLight, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'editorial',
    }).css;
    assert.ok(!cssEditorialLight.includes('inset 0 1px 0 rgba(255,255,255,.96)'), 'light editorial must not paint white inset catchlight over the top optical filament');
    const cssCustomTint = themeEngine.compileSeedToCss(seedDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'editorial', userBubbleTint: '#1e3a5f',
    }).css;
    assert.ok(cssCustomTint.includes('background-color:var(--oasis-bubble-bg)!important'), 'editorial respects explicit hex userBubbleTint');

    const cssRail = themeEngine.compileSeedToCss(seedDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'rail',
    }).css;
    assert.match(cssRail, /background-size:2px 100%!important;background-position:left top!important;background-repeat:no-repeat!important;border:0!important;border-radius:0 8px 8px 0!important;box-shadow:none!important/);

    const cssPlinth = themeEngine.compileSeedToCss(seedDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'plinth',
    }).css;
    assert.match(cssPlinth, /background-image:none!important;border:1px solid color-mix\(/);
    assert.match(cssPlinth, /border-radius:10px!important;box-shadow:inset 0 1px 0 color-mix\(in srgb,#fff 6\.5%,transparent\)!important/);

    const cssEtched = themeEngine.compileSeedToCss(seedDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'etched',
    }).css;
    assert.match(cssEtched, /background-size:28% 1px!important;background-position:right 14px top 0!important;background-repeat:no-repeat!important;border:0!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px /);

    const cssPlain = themeEngine.compileSeedToCss(seedDark, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'plain',
    }).css;
    assert.match(cssPlain, /background-image:none!important;border:0!important;border-radius:10px!important;box-shadow:none!important/);

    const patch = themeEngine.buildThemeConfigPatch({ userBubbleStyle: 'plain' });
    assert.equal(patch.theme?.params?.userBubbleStyle, 'plain');

    const cssEtchedLight = themeEngine.compileSeedToCss(seedLight, {
      themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'etched',
    }).css;
    assert.ok(!cssEtchedLight.includes('inset 0 1px 0 rgba(255,255,255,.88)'), 'light etched groove must not paint white inset over the 1px top optical filament');

    const enI18n = i18n.createOasisI18n('en');
    const tEn = (k) => enI18n.tOasis(k);
    assert.equal(navMod.matchFeature('user bubble', tEn)?.key, 'oasis.theme.userBubbleStyle');
    assert.equal(navMod.matchFeature('left rail', tEn)?.key, 'oasis.theme.userBubbleStyle');
    assert.equal(navMod.matchFeature('bub', tEn)?.key, 'oasis.theme.userBubbleStyle');
    assert.equal(navMod.matchFeature('edi', tEn)?.key, 'oasis.theme.userBubbleStyle');
    assert.equal(navMod.matchFeature('theme', tEn), undefined, 'generic "theme" query must not hijack Appearance to Compare');
    assert.equal(navMod.matchFeature('focus', tEn), undefined, 'generic "focus" query must not hijack Overview to Postcard');
    assert.equal(navMod.matchFeature('preview', tEn), undefined, 'generic "preview" query must not hijack File Preview to Piano');
  });

  it('guarantees readable Light-mode ANSI white/brightWhite, Dark ANSI black separation, and fixes alabaster:dark, aperture:dark & dark destructiveForeground contrast', () => {
    for (const preset of themeEngine.THEME_PRESETS) {
      const modes = preset.adaptive ? ['light', 'dark'] : [preset.mode];
      for (const mode of modes) {
        const seed = themeEngine.resolvePresetSeedForMode(preset.id, mode);
        const tokens = themeEngine.generateThemeTokens(seed);
        if (mode === 'light') {
          const wRatio = themeEngine.contrastRatio(tokens.ansi.white, tokens.surfaces.s0);
          const bwRatio = themeEngine.contrastRatio(tokens.ansi.brightWhite, tokens.surfaces.s0);
          assert.ok(wRatio >= 4.5, `${preset.id}:light ansi.white contrast ${wRatio.toFixed(2)} must be >= 4.5`);
          assert.ok(bwRatio >= 6.8, `${preset.id}:light ansi.brightWhite contrast ${bwRatio.toFixed(2)} must be >= 6.8`);
        } else {
          const termL = themeEngine.hexToOklch(tokens.surfaces.s0).l;
          const blkL = themeEngine.hexToOklch(tokens.ansi.black).l;
          assert.ok(Math.abs(blkL - termL) >= 0.04, `${preset.id}:dark ansi.black L=${blkL.toFixed(3)} must separate from termBg L=${termL.toFixed(3)}`);
          const destLc = Math.abs(themeEngine.apcaContrast(tokens.accent.destructiveForeground, tokens.status.error));
          assert.ok(destLc >= 58, `${preset.id}:dark destructiveForeground APCA Lc=${destLc.toFixed(1)} must be >= 58`);
        }
      }
    }

    // alabaster forced to dark must NOT inherit light seed accentL=0.47
    const alabasterDarkSeed = themeEngine.seedFromOklchParams(
      { ...protocol.createDefaultOklchThemeParams(), mode: 'dark' },
      { presetId: 'alabaster', systemMode: 'dark' },
    );
    assert.equal(alabasterDarkSeed.accentL, undefined, 'opposite-polarity seed must not leak light accentL into dark mode');

    // aperture:dark must achieve crisp dark-surface APCA & primaryForeground readability
    const apDark = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('aperture', 'dark'));
    assert.ok(Math.abs(themeEngine.apcaContrast(apDark.accent.primary, apDark.surfaces.s1)) >= 45);
    assert.ok(themeEngine.contrastRatio(apDark.accent.primaryForeground, apDark.accent.primary) >= 4.6);
  });

  it('fixes P0 Shadow DOM flat-theme borders, multiline @font-face splitting, and narrow-pane Cache tab lock', () => {
    const shadowSrc = fs.readFileSync(path.join(ROOT, 'packages/stage-ui/src/shadow-theme.ts'), 'utf8');
    assert.ok(shadowSrc.includes('--oasis-border:var(--oasis-b2,var(--border,'), 'Shadow DOM border must survive FLAT_CLEAR_TOKENS');
    assert.ok(shadowSrc.includes('--oasis-border-soft:var(--oasis-b1,'), 'Shadow DOM soft border must survive FLAT_CLEAR_TOKENS');
    assert.ok(shadowSrc.includes('--oasis-hi-edge:var(--oasis-glass-hi,var(--oasis-hi,'), 'Shadow DOM top rim must survive FLAT_CLEAR_TOKENS');

    // Multiline @font-face hoisting must preserve subsequent rules intact
    const styles = [];
    const fakeDoc = {
      documentElement: {
        attrs: new Map(),
        setAttribute(k, v) { this.attrs.set(k, v); },
        removeAttribute(k) { this.attrs.delete(k); },
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        appendChild(el) { styles.push(el); el.isConnected = true; return el; },
      },
      head: { appendChild(el) { styles.push(el); el.isConnected = true; return el; } },
      querySelector(sel) {
        if (sel.includes('data-oasis-fonts')) return styles.find((s) => s.attrs.get('data-oasis-fonts') === '1') ?? null;
        if (sel.includes('data-oasis-theme-style')) return styles.find((s) => s.attrs.get('data-oasis-theme-style') === '1') ?? null;
        return null;
      },
      createElement() {
        return { attrs: new Map(), textContent: '', isConnected: false, setAttribute(k, v) { this.attrs.set(k, v); }, remove() { this.isConnected = false; } };
      },
    };
    const multilineCss = `@font-face {\n  font-family: "CustomMono";\n  src: url("data:font/woff2;base64,AAA");\n}\nhtml[data-has-browser-hole="true"]{background:transparent!important}`;
    const handle = themeEngine.applyThemeToDocument(fakeDoc, multilineCss, { themeId: 'prism', scheme: 'dark' });
    const fontEl = styles.find((s) => s.attrs.get('data-oasis-fonts') === '1');
    const bodyEl = styles.find((s) => s.attrs.get('data-oasis-theme-style') === '1');
    assert.ok(fontEl?.textContent.includes('font-family: "CustomMono"') && fontEl.textContent.trim().endsWith('}'));
    assert.ok(bodyEl?.textContent.includes('data-has-browser-hole="true"') && !bodyEl.textContent.includes('font-family: "CustomMono"'));
    handle.dispose();

    const hudSrc = fs.readFileSync(path.join(ROOT, 'packages/stage-ui/src/modules/footer-hud.tsx'), 'utf8');
    assert.ok(hudSrc.includes("if (breakdownMode === 'cache' && !hasCacheChipData && showCtxChip)"), 'narrow pane hiding cache chip must not reset active Cache tab');
  });

  it('converts all 12 newly audited zh-TW characters/terms cleanly and ships 13-locale userBubbleStyle keys', () => {
    const converted = i18n.toZhTw('哑光浮台 杂志 双马尾 白龙娘 专业 疲劳 纤维 汝窑 钴蓝 镁黑 玛瑙 徕卡 棱镜折光 冷瓷微锋 伙伴 折纸 导出 导入 应用 重置 点击 配置 注释 扩展包');
    for (const bad of ['哑', '杂', '马', '龙', '业', '劳', '纤', '窑', '钴', '镁', '玛', '徕', '棱', '镜', '锋']) {
      assert.ok(!converted.includes(bad), `zh-TW conversion leaked simplified char "${bad}" in: ${converted}`);
    }
    assert.ok(converted.includes('啞光浮台') && converted.includes('冷瓷微鋒') && converted.includes('雜誌') && converted.includes('稜鏡折光') && converted.includes('夥伴') && converted.includes('摺紙') && converted.includes('匯出') && converted.includes('匯入') && converted.includes('套用') && converted.includes('重設') && converted.includes('擴充套件'));
    assert.equal(i18n.toZhTw('跟随应用语言'), '跟隨應用程式語言');
    assert.equal(i18n.toZhTw('已导入设置配置'), '已匯入設定');
    const controlsCss = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/styles-controls.ts'), 'utf8');
    assert.ok(controlsCss.includes('.oasis-btn.primary:hover:not(:disabled) { background: var(--oasis-accent);'), 'primary button hover must keep accent background');
    const studioCss = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/styles.ts'), 'utf8');
    assert.ok(studioCss.includes('.oasis-shell[data-flat="1"] :where(.oasis-btn:not(.primary)'), 'flat styles must use :where() so keyboard focus rings remain visible');
    for (const loc of protocol.LOCALE_CODES) {
      const cat = i18n.createOasisI18n(loc);
      for (const key of ['oasis.theme.userBubbleStyle', 'oasis.theme.bubbleEditorial', 'oasis.theme.bubbleRail', 'oasis.theme.bubblePlinth', 'oasis.theme.bubbleEtched', 'oasis.theme.bubblePlain']) {
        assert.ok(cat.tOasis(key).length > 0, `Missing ${key} for ${loc}`);
      }
    }
  });

  it('blocks SSRF/loopback probe targets, sandboxes XML preview, enforces workspace confinement, prevents worker races, and hardens SQLite/vault/Swift', async () => {
    // 1. Proxy probe rejects private/loopback & non-http(s) verifyUrl targets before tunneling
    const fakeServer = await import('node:net').then(({ createServer }) => new Promise((resolve) => {
      const srv = createServer((sock) => sock.destroy());
      srv.listen(0, '127.0.0.1', () => resolve(srv));
    }));
    const port = fakeServer.address().port;
    try {
      const rLoop = await power.probeProxyConnectivity(`http://127.0.0.1:${port}`, { verifyUrl: 'http://127.0.0.1:47329/api/health' });
      assert.equal(rLoop.ok, false);
      assert.equal(rLoop.code, 'INVALID_TARGET_URL');
      const rMeta = await power.probeProxyConnectivity(`http://127.0.0.1:${port}`, { verifyUrl: 'https://169.254.169.254/latest/meta-data/' });
      assert.equal(rMeta.ok, false);
      assert.equal(rMeta.code, 'INVALID_TARGET_URL');
      const rFtp = await power.probeProxyConnectivity(`http://127.0.0.1:${port}`, { verifyUrl: 'ftp://example.com/file' });
      assert.equal(rFtp.ok, false);
      assert.equal(rFtp.code, 'INVALID_TARGET_URL');
    } finally {
      fakeServer.close();
    }

    // 2. Local HTML preview sandboxes application/xml
    const previewSrc = fs.readFileSync(path.join(ROOT, 'packages/power-services/src/preview/local-html-preview.ts'), 'utf8');
    assert.ok(previewSrc.includes("file.contentType.includes('xml')"), 'XML files must receive sandbox CSP header');

    // 3. Workspace root confinement & sync-dir restricted path guard
    const rootA = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-ws-a-'));
    const rootB = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-ws-b-'));
    try {
      assert.equal(resolveConfinedWorkspaceDir(path.join(rootA, 'sub'), [rootA]), path.join(fs.realpathSync.native(rootA), 'sub'));
      assert.throws(() => resolveConfinedWorkspaceDir(rootB, [rootA]), /outside active workspace roots/);
      assert.throws(() => resolveConfinedWorkspaceDir(rootB, []), /outside active workspace roots/);
      assert.equal(resolveSafeSyncDir(rootB), fs.realpathSync.native(rootB));
      assert.throws(() => resolveSafeSyncDir(path.join(os.homedir(), '.ssh')), /restricted system or credential path/);
      assert.throws(() => resolveSafeSyncDir('~'), /restricted system or credential path/);
      if (process.platform === 'darwin') {
        assert.throws(() => resolveSafeSyncDir('/SYSTEM'), /restricted system or credential path/);
      }
    } finally {
      fs.rmSync(rootA, { recursive: true, force: true });
      fs.rmSync(rootB, { recursive: true, force: true });
    }

    // 3b. DarwinKeychainVault preserves numeric ASCII passwords while decoding UTF-8/multiline hex
    for (const numPw of ['123456', '12345678', '0000', '20260417', '01234567']) {
      const vault = new power.DarwinKeychainVault(async () => ({ status: 0, stdout: Buffer.from(`${numPw}\n`, 'utf8'), stderr: '' }));
      assert.equal((await vault.read('svc:acct'))?.toString('utf8'), numPw, `numeric password ${numPw} must not be corrupted`);
    }
    for (const encodedSecret of ['中文密码', 'line1\nline2', '{"tok":"abc"}']) {
      const hex = Buffer.from(encodedSecret, 'utf8').toString('hex');
      const vault = new power.DarwinKeychainVault(async () => ({ status: 0, stdout: Buffer.from(`${hex}\n`, 'utf8'), stderr: '' }));
      assert.equal((await vault.read('svc:acct'))?.toString('utf8'), encodedSecret);
    }

    // 3c. RulesEngine.setPacks preserves active rule cooldowns across reloads
    const re = new store.RulesEngine();
    const rulePack = {
      meta: { id: 'user-rules', name: 'User', version: '1.0.0' },
      rules: [{ id: 'r1', name: 'R1', enabled: true, cooldownMs: 60_000, when: { event: 'Stop' }, then: [{ type: 'scene', scene: 'zen' }] }],
    };
    re.setPacks([rulePack]);
    assert.equal(re.evaluate({ event: { hookEventName: 'Stop' }, nowMs: 1000 }).length, 1);
    re.setPacks([rulePack]);
    assert.equal(re.evaluate({ event: { hookEventName: 'Stop' }, nowMs: 2000 }).length, 0, 'cooldown must survive setPacks reload');

    // 4. WakeupCoordinator skips inflight workers and reaps ghost no-PID workers
    const wStore = new power.InMemoryWakeupStore();
    const t0 = 1_000_000;
    wStore.upsertWorker({ workerId: 'wrk_live', ownerConversationId: '', backendId: 'codex', role: 'test', pid: 999999, status: 'running', createdAtMs: t0, updatedAtMs: t0 });
    wStore.upsertWorker({ workerId: 'wrk_ghost', ownerConversationId: '', backendId: 'api-foo', role: 'test', status: 'running', createdAtMs: t0, updatedAtMs: t0 });
    const coord = new power.WakeupCoordinator({
      store: wStore,
      checkPidAlive: () => false,
      isInflight: (id) => id === 'wrk_live',
      now: () => t0 + 30_000,
    });
    const reaped = await coord.reconcileDeadWorkers();
    assert.deepEqual(reaped.map((r) => r.workerId), ['wrk_ghost'], 'must skip inflight worker and reap orphaned API worker');
    assert.equal(wStore.getWorker('wrk_live')?.status, 'running');
    assert.equal(wStore.getWorker('wrk_ghost')?.status, 'stale');

    // 5. Sidecar Host guard rejects wildcard *.localhost and *.antigravity
    assert.equal(sidecarHttp.isAllowedSidecarHost('evil.localhost:47329'), false);
    assert.equal(sidecarHttp.isAllowedSidecarHost('evil.antigravity:47329'), false);
    assert.equal(sidecarHttp.isAllowedSidecarHost('127.0.0.1:47329'), true);
    assert.equal(sidecarHttp.isAllowedSidecarHost('agy-oasis.antigravity.local'), true);

    // 6. OasisDb journal_size_limit + incrementalVacuum, SSH AAD & macOS Swift hardening
    const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-db-v241-'));
    try {
      const db = new store.OasisDb(path.join(dbDir, 'test.db'));
      assert.equal(Number(db.db.prepare('PRAGMA auto_vacuum;').get().auto_vacuum), 2, 'OasisDb must enable INCREMENTAL auto_vacuum');
      db.incrementalVacuum(64);
      db.checkpoint('TRUNCATE');
      db.close();
    } finally {
      fs.rmSync(dbDir, { recursive: true, force: true });
    }
    const audioSwift = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisAudioCompanion.swift'), 'utf8');
    assert.ok(audioSwift.includes('SO_SNDTIMEO') && audioSwift.includes('Darwin.umask(0o077)'));
    assert.ok(audioSwift.includes('didChangeScreenParametersNotification') && audioSwift.includes('screensDidSleepNotification'));
    const clipSwift = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetLocalClip.swift'), 'utf8');
    assert.ok(clipSwift.includes('portrait.beginSleepFade()') && !clipSwift.includes('portrait.beginSleepFade()\n                portrait.update('), 'sleep fade must not be immediately cancelled by portrait.update');
    const canvasSwift = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetCanvas.swift'), 'utf8');
    assert.ok(canvasSwift.includes('fallbackCtx = nil') && canvasSwift.includes('backCtx = nil') && canvasSwift.includes('frontCtx = nil'));
    const physSwift = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetPhysics.swift'), 'utf8');
    assert.ok(physSwift.includes('strollStartedAt = now - 0.55') && physSwift.includes('strollScreenFrame'));
  });
});
