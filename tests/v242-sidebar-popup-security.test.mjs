import assert from 'node:assert/strict';
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';

const [
  themeEngine,
  nativeThemes,
  sensoryEngine,
  sidebarRowState,
  daemon,
  power,
  store,
  hostBridge,
  telemetry,
] = await Promise.all([
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('theme-engine', 'native-theme-plugin'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('stage-ui', 'modules/sidebar-row-state'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('power-services'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('host-bridge'),
  loadWorkspaceModule('telemetry'),
]);

function mockEl({ tag = 'DIV', attrs = {}, text = '', parent = null, children = [] } = {}) {
  const el = {
    tagName: tag,
    textContent: text,
    parentElement: parent,
    children,
    previousElementSibling: null,
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    matches(sel) {
      return sel.split(',').some((part) => {
        const p = part.trim();
        if (p === tag.toLowerCase()) return true;
        if (p.startsWith('[data-testid*="')) {
          const needle = p.slice('[data-testid*="'.length, -2);
          return String(el.getAttribute('data-testid') || '').includes(needle);
        }
        const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(p);
        if (m) return m[2] !== undefined ? el.getAttribute(m[1]) === m[2] : el.getAttribute(m[1]) !== null;
        return false;
      });
    },
    closest(sel) {
      for (let cur = el; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur;
      return null;
    },
    querySelector(sel) {
      for (const ch of el.children) {
        if (ch.matches(sel)) return ch;
        const hit = ch.querySelector(sel);
        if (hit) return hit;
      }
      return null;
    },
  };
  for (let i = 0; i < children.length; i++) {
    children[i].parentElement = el;
    children[i].previousElementSibling = i > 0 ? children[i - 1] : null;
  }
  return el;
}

describe('v2.42.0 Sidebar Uniformity, Slash-Menu Contrast & Security Hardening', () => {
  it('makes sidebar Running/Unread/Idle sections authoritative and unifies flat running/selection CSS', () => {
    const runningHeading = mockEl({ tag: 'H3', text: 'Running' });
    const runRowA = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'conv-run-stale-db' } });
    const runRowB = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'conv-run-active-db' } });
    const runningGroup = mockEl({ tag: 'DIV', children: [runningHeading, runRowA, runRowB] });

    const idleHeading = mockEl({ tag: 'H3', text: 'Idle' });
    const idleGhostRow = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'conv-idle-ghost' } });
    const idleGroup = mockEl({ tag: 'DIV', children: [idleHeading, idleGhostRow] });

    const unreadHeading = mockEl({ tag: 'H3', text: 'Unread' });
    const unreadGhostRow = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'conv-unread-ghost' } });
    const unreadGroup = mockEl({ tag: 'DIV', children: [unreadHeading, unreadGhostRow] });
    mockEl({ tag: 'ASIDE', children: [runningGroup, unreadGroup, idleGroup] });

    assert.equal(sidebarRowState.detectSidebarRowSection(runRowA), 'running');
    assert.equal(sidebarRowState.detectSidebarRowSection(idleGhostRow), 'idle');
    assert.equal(sidebarRowState.detectSidebarRowSection(unreadGhostRow), 'idle');

    // Localized CJK headers, wrapped/virtualized Row 2, empty Running container non-bleed, and interactive sibling safety
    const zhRunHead = mockEl({ tag: 'H3', text: '运行中' });
    const zhRunRow = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' } });
    const zhRunWrap1 = mockEl({ tag: 'LI', children: [zhRunRow] });
    const zhRunRow2 = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' } });
    const zhRunWrap2 = mockEl({ tag: 'LI', children: [zhRunRow2] });
    const zhRunSec = mockEl({ tag: 'DIV', children: [zhRunHead, zhRunWrap1, zhRunWrap2] });
    const zhIdleHead = mockEl({ tag: 'H3', text: '空闲' });
    const pulseDot = mockEl({ tag: 'SPAN', attrs: { class: 'animate-pulse' } });
    const zhIdleRow = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' }, children: [pulseDot] });
    const zhIdleSec = mockEl({ tag: 'DIV', children: [zhIdleHead, zhIdleRow] });
    const emptyRunSec = mockEl({ tag: 'DIV', children: [mockEl({ tag: 'H3', text: 'Running' })] });
    const unlabeledRow = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' } });
    const unlabeledSec = mockEl({ tag: 'DIV', children: [mockEl({ tag: 'BUTTON', text: 'Running tests' }), unlabeledRow] });
    const attrSecRow = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' } });
    const attrSec = mockEl({ tag: 'DIV', attrs: { 'data-testid': 'sidebar-section-running' }, children: [attrSecRow] });
    mockEl({ tag: 'ASIDE', children: [zhRunSec, zhIdleSec, emptyRunSec, unlabeledSec, attrSec] });
    assert.equal(sidebarRowState.detectSidebarRowSection(zhRunRow2), 'running', 'CJK wrapped Row 2 detected');
    assert.equal(sidebarRowState.detectSidebarRowSection(zhIdleRow), 'idle', 'CJK Idle section detected');
    assert.equal(sidebarRowState.detectSidebarRowSection(unlabeledRow), null, 'empty Running container & button sibling must not bleed');
    assert.equal(sidebarRowState.detectSidebarRowSection(attrSecRow), 'running', 'prefixed data-testid section detected');
    assert.equal(sidebarRowState.resolveSidebarRowState(zhIdleRow, 'zh-idle', { sidebarStates: {} }, sidebarRowState.createSidebarRowTracker(), 5000), 'idle', 'Idle section suppresses .animate-pulse false positive');

    const tracker = sidebarRowState.createSidebarRowTracker();
    const state = {
      sidebarStates: {
        'conv-run-stale-db': { state: 'idle', updatedAt: 1000 },
        'conv-run-active-db': { state: 'running', updatedAt: 2000 },
        'conv-idle-ghost': { state: 'running', updatedAt: 3000 },
        'conv-unread-ghost': { state: 'waiting', updatedAt: 3000 },
      },
    };
    assert.equal(sidebarRowState.resolveSidebarRowState(runRowA, 'conv-run-stale-db', state, tracker, 5000), 'running');
    assert.equal(sidebarRowState.resolveSidebarRowState(runRowB, 'conv-run-active-db', state, tracker, 5000), 'running');
    assert.equal(sidebarRowState.resolveSidebarRowState(idleGhostRow, 'conv-idle-ghost', state, tracker, 5000), 'idle');
    assert.equal(sidebarRowState.resolveSidebarRowState(unreadGhostRow, 'conv-unread-ghost', state, tracker, 5000), 'idle');

    const flatCss = themeEngine.compileThemeCss(
      themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('prism', 'dark')),
      { themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true },
    );
    assert.equal(flatCss.includes('.oasis-sb-sheen'), false, 'flat mode must NOT kill sidebar visor sheen');
    assert.equal(flatCss.includes('.oasis-sb-beam-glow'), false, 'flat mode must NOT kill sidebar beam glow');
    assert.match(flatCss, /:is\(\[data-selected="true"\],\[aria-selected="true"\],\[aria-current="page"\],\[data-active="true"\]\)/);

    const beamCss = sensoryEngine.buildSidebarBeamStylesheet();
    assert.match(beamCss, /html\[data-oasis-cards="1"\]\s*\[data-oasis-sb-running="true"\]:is\(\[data-selected="true"\],\[aria-selected="true"\],\[aria-current="page"\],\[data-active="true"\]\)\s*\.oasis-sb-rail\{opacity:0!important/);
  });

  it('fixes / slash-menu & floating popover contrast, companion contrast blindspots, and native *Strong tokens', () => {
    for (const id of ['prism', 'onyx', 'velvet', 'atelier', 'kanagawa', 'nocturne']) {
      const dark = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode(id, 'dark'));
      const s4 = dark.surfaces.s4;
      assert.ok(themeEngine.contrastRatio(dark.accent.accent, s4) >= 1.20, `${id}:dark accent/s4 >= 1.20`);
      assert.ok(themeEngine.contrastRatio(dark.interactions.menuHover, s4) >= 1.22, `${id}:dark menuHover/s4 >= 1.22`);
      assert.ok(themeEngine.contrastRatio(dark.accent.accentForeground, dark.accent.accent) >= 7.0, `${id}:dark accentFg AAA`);

      const light = themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode(id, 'light'));
      assert.ok(themeEngine.contrastRatio(light.accent.accent, light.surfaces.s4) >= 1.15, `${id}:light accent/s4 >= 1.15`);
      assert.ok(themeEngine.contrastRatio(light.interactions.menuHover, light.surfaces.s4) >= 1.16, `${id}:light menuHover/s4 >= 1.16`);
      assert.ok(themeEngine.contrastRatio(light.accent.accentForeground, light.accent.accent) >= 7.0, `${id}:light accentFg AAA`);
    }

    const css = themeEngine.compileThemeCss(
      themeEngine.generateThemeTokens(themeEngine.resolvePresetSeedForMode('prism', 'dark')),
      { themeId: 'prism', surfaceStyle: 'flat', flatBorderless: true, userBubbleStyle: 'plain', userBubbleTint: 0 },
    );
    assert.match(css, /\[data-lexical-typeahead-menu\]/);
    assert.match(css, /box-shadow:inset 2px 0 0 var\(--primary\),inset 0 0 0 1px color-mix\(in srgb,var\(--primary\) 28%,transparent\)!important/);
    assert.match(css, /--vscode-list-activeSelectionBackground:color-mix\(in srgb,var\(--primary\) 14%,var\(--oasis-s2\)\)!important/);
    assert.match(css, /--vscode-quickInputList-focusBackground:color-mix\(in srgb,var\(--primary\) 14%,var\(--oasis-s4\)\)!important/);
    assert.match(css, /--vscode-editorSuggestWidget-selectedBackground:color-mix\(in srgb,var\(--primary\) 14%,var\(--oasis-s4\)\)!important/);
    assert.match(css, /color-mix\(in srgb,var\(--foreground\) 8\.5%,var\(--oasis-s4\)\)!important/);
    assert.match(css, /color-mix\(in srgb,var\(--foreground\) 6\.8%,var\(--oasis-s1\)\)/);

    const allNative = [
      ...nativeThemes.buildNativeThemeEntries(nativeThemes.MARKETPLACE_PRIMARY_ENTRIES),
      ...nativeThemes.buildNativeThemeEntries(nativeThemes.MARKETPLACE_EDITIONS_ENTRIES),
    ];
    assert.equal(allNative.length, 56);
    for (const t of allNative) {
      assert.notEqual(t.seeds.sidebarStrong.toLowerCase(), t.seeds.sidebar.toLowerCase(), `${t.id}: sidebarStrong must differ from sidebar`);
      assert.notEqual(t.seeds.cardStrong.toLowerCase(), t.seeds.card.toLowerCase(), `${t.id}: cardStrong must differ from card`);
      assert.notEqual(t.seeds.cardStrong.toLowerCase(), t.seeds.background.toLowerCase(), `${t.id}: cardStrong must differ from background`);
      for (const bg of [t.seeds.background, t.seeds.card, t.seeds.sidebarStrong, t.seeds.cardStrong]) {
        for (const [k, fg] of [['primary', t.seeds.primary], ['codeForeground', t.seeds.codeForeground], ['link', t.seeds.link], ['success', t.seeds.success], ['warning', t.seeds.warning], ['error', t.seeds.error]]) {
          assert.ok(themeEngine.contrastRatio(fg, bg) >= 4.49, `${t.id}: ${k} (${fg}) on ${bg} must pass WCAG AA`);
        }
      }
    }
  });

  it('locks updater repo override, wires .sig Ed25519 verification, and guards rollback on Marketplace installs', async () => {
    const svcLocked = new daemon.OasisUpdateService({
      currentVersion: '2.41.0',
      env: { AGY_OASIS_UPDATE_REPO: 'evil/hijack' },
    });
    assert.deepEqual(svcLocked.repo, { owner: 'vimday', repo: 'agy-oasis' });

    const svcDev = new daemon.OasisUpdateService({
      currentVersion: '2.41.0',
      env: { AGY_OASIS_UPDATE_REPO: 'custom/fork' },
      allowRepoOverride: true,
    });
    assert.deepEqual(svcDev.repo, { owner: 'custom', repo: 'fork' });

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v242-upd-'));
    try {
      const mktDir = path.join(tmp, 'mkt-plugin');
      fs.mkdirSync(mktDir, { recursive: true });
      fs.writeFileSync(path.join(mktDir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version: '2.42.0', managedBy: 'marketplace' }));
      const rb = await daemon.rollbackPluginUpdate({
        paths: { oasisHome: path.join(tmp, 'home') },
        env: { HOME: tmp, AGY_OASIS_PLUGIN_DIR: mktDir },
      });
      assert.equal(rb.ok, false);
      assert.match(String(rb.error || ''), /Marketplace/i);

      // Ed25519 .sig verification via sigUrl (valid vs tampered)
      const { publicKey, privateKey } = generateKeyPairSync('ed25519');
      const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
      const fakeGz = gzipSync(Buffer.from('{"not":"valid-bundle"}'));
      const badSig = cryptoSign(null, Buffer.from('other-payload'), privateKey).toString('base64');
      const goodSig = cryptoSign(null, fakeGz, privateKey).toString('base64');
      assert.equal(daemon.verifyDetachedEd25519Signature(fakeGz, goodSig, pubPem), true);
      assert.equal(daemon.verifyDetachedEd25519Signature(fakeGz, badSig, pubPem), false);

      const badRes = await daemon.applyPluginUpdate({
        paths: { oasisHome: path.join(tmp, 'home2') },
        env: { HOME: tmp, AGY_OASIS_PLUGIN_DIR: path.join(tmp, 'plug2') },
        updateService: svcLocked,
        bundleUrl: 'https://github.com/vimday/agy-oasis/releases/download/v2.42.0/agy-oasis-v2.42.0.bundle.gz',
        sha256: '0'.repeat(64),
        sigUrl: 'https://github.com/vimday/agy-oasis/releases/download/v2.42.0/agy-oasis-v2.42.0.bundle.gz.sig',
        publicKeyPem: pubPem,
        fetchFn: async (url) => ({
          ok: true, status: 200, url, headers: new Headers(),
          async text() { return badSig; },
          async arrayBuffer() { return url.endsWith('.sig') ? Buffer.from(badSig) : fakeGz; },
        }),
      });
      assert.equal(badRes.ok, false);
      assert.match(String(badRes.error || ''), /Ed25519 signature verification failed/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('hard-clamps external worker full-access ceiling, blocks HTML jail dotfiles, and guards SQLite/vault/launcher/CSRF', async () => {
    // 1. External workers cannot escalate to full-access without explicit ceiling + allowFullAccess
    assert.ok(!power.buildClaudeExecArgs({ prompt: 'hi', cwd: '/tmp', permission: 'full-access' }).includes('--dangerously-skip-permissions'));
    assert.ok(!power.buildCodexExecArgs({ prompt: 'hi', cwd: '/tmp', permission: 'full-access' }).some((a) => a.includes('danger-full-access')));
    assert.ok(power.buildClaudeExecArgs({ prompt: 'hi', cwd: '/tmp', permission: 'full-access', permissionCeiling: 'full-access' }).includes('--dangerously-skip-permissions'));

    let seenCeiling = '';
    const fakeBackend = {
      id: 'fake', kind: 'codex', displayName: 'Fake',
      async probe() { return { available: true, version: '1', defaultModel: 'm', models: ['m'] }; },
      async run(req) { seenCeiling = req.permissionCeiling || ''; return { ok: true, backendId: 'fake', kind: 'codex', text: 'ok', durationMs: 1 }; },
    };
    const memStore = { upsertWorker() {}, getWorker() { return null; }, listWorkers() { return []; } };
    const orch = new power.ExternalWorkerOrchestrator({
      backends: new Map([['fake', fakeBackend]]),
      store: memStore,
      wakeup: new power.WakeupCoordinator({ store: memStore }),
    });
    await orch.ask({ backend: 'fake', prompt: 'hi', permission: 'full-access' });
    assert.equal(seenCeiling, 'workspace-write', 'default ceiling is workspace-write');
    await orch.ask({ backend: 'fake', prompt: 'hi', permission: 'workspace-exec', permissionCeiling: 'workspace-exec' });
    assert.equal(seenCeiling, 'workspace-exec', 'explicit workspace-exec ceiling works without allowFullAccess');
    await orch.ask({ backend: 'fake', prompt: 'hi', permission: 'full-access', permissionCeiling: 'full-access' });
    assert.equal(seenCeiling, 'workspace-exec', 'orchestrator clamps full-access down to workspace-exec unless allowFullAccess: true');
    await orch.ask({ backend: 'fake', prompt: 'hi', permission: 'full-access', permissionCeiling: 'full-access', allowFullAccess: true });
    assert.equal(seenCeiling, 'full-access');

    // 2. Unified HTML jail blocks dotfiles (.env / .git/config), intra-workspace symlinks to dotfiles, and Windows reserved names
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-v242-sec-'));
    try {
      const sub = path.join(tmp, 'proj');
      fs.mkdirSync(path.join(sub, '.git'), { recursive: true });
      const htmlPath = path.join(sub, 'index.html');
      fs.writeFileSync(htmlPath, '<h1>hi</h1>');
      fs.writeFileSync(path.join(sub, '.env'), 'SECRET=1');
      fs.writeFileSync(path.join(sub, '.git', 'config'), '[core]');
      try { fs.symlinkSync(path.join(sub, '.env'), path.join(sub, 'safe-link.txt')); } catch {}
      const jail = power.createLocalHtmlPreviewStore();
      const reg = jail.register(htmlPath, { allowedRoots: [tmp] });
      assert.equal(jail.resolveRequest(`/local-html/${reg.token}/index.html`)?.contentType, 'text/html; charset=utf-8');
      assert.equal(jail.resolveRequest(`/local-html/${reg.token}/.env`), null, '.env must be blocked');
      assert.equal(jail.resolveRequest(`/local-html/${reg.token}/.git/config`), null, '.git/config must be blocked');
      assert.equal(jail.resolveRequest(`/local-html/${reg.token}/safe-link.txt`), null, 'symlink to .env must be blocked post-realpath');
      assert.equal(jail.resolveRequest(`/local-html/${reg.token}/CON.txt`), null, 'Windows reserved names must be blocked');

      // 3. SQLite forward-version schema fail-closed guard
      const dbPath = path.join(tmp, 'future.db');
      const db1 = new store.OasisDb(dbPath);
      db1.close();
      const rawDb = store.openSqliteDatabase(dbPath);
      rawDb.exec("INSERT INTO schema_migrations (version, name, applied_at_ms) VALUES (99, 'future_v99', 1)");
      rawDb.close();
      assert.throws(() => new store.OasisDb(dbPath), /newer than supported/i);

      // 4. Windows DPAPI entropy + SSH Envelope v2 strict AAD (no cross-target substitution)
      const psWrite = power.buildWindowsCredmanScript('write');
      const psRead = power.buildWindowsCredmanScript('read');
      assert.match(psWrite, /agy-oasis:dpapi:v1:/);
      assert.match(psRead, /Unprotect\(\$enc,\s*\$entropy,/);
      const envDir = path.join(tmp, 'ssh-env');
      const backing = new power.MemoryCredentialVault();
      const sshVault = new power.SshRemoteEnvelopeVault(envDir, backing);
      await sshVault.write('target-a', 'secret-alpha');
      const files = fs.readdirSync(envDir);
      assert.equal(files.length, 1);
      const blob = fs.readFileSync(path.join(envDir, files[0]));
      assert.equal(blob.subarray(0, 4).toString('ascii'), 'OEV2');
      // Copy target-a ciphertext to target-b filename: v2 must reject AAD mismatch
      await sshVault.write('target-b', 'secret-beta');
      const targetBFile = fs.readdirSync(envDir).find((f) => f !== files[0]);
      fs.writeFileSync(path.join(envDir, targetBFile), blob);
      assert.equal(await sshVault.read('target-b'), null, 'v2 envelope must reject cross-target substitution');

      // 5. WSL uses explicit System32 powershell.exe path
      let wslCmd = '';
      const wslVault = power.createCredentialVault({
        platform: 'linux', isWsl: true,
        runCommand: async (cmd) => { wslCmd = cmd; return { status: 3, stdout: Buffer.alloc(0), stderr: '' }; },
      });
      assert.equal(wslVault.kind, 'wsl-wincred');
      await wslVault.read('test-target');
      assert.equal(wslCmd, '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe');

      // 6. .desktop patchDesktopEntry handles Exec=env VAR="val with spaces" antigravity %U cleanly & bails on env -S
      const patched = hostBridge.patchDesktopEntry('[Desktop Entry]\nExec=env GTK_THEME=Adwaita -u FOO APP="My Antigravity" /usr/bin/antigravity %U\n');
      assert.equal(patched.changed, true);
      assert.match(patched.content, /^Exec=env GTK_THEME=Adwaita -u FOO APP="My Antigravity" \/usr\/bin\/antigravity --remote-debugging-port=0 %U$/m);
      const splitEnv = hostBridge.patchDesktopEntry('[Desktop Entry]\nExec=env -S "FOO=1 antigravity" %U\n');
      assert.equal(splitEnv.changed, false);

      // 6b. Sidecar Host allows reverse-proxied loopback ports (Antigravity sidecar proxy) while rejecting evil hosts; Windows cmd.exe ignores untrusted COMSPEC
      assert.equal(daemon.isAllowedSidecarHost('localhost:65338'), true);
      assert.equal(daemon.isAllowedSidecarHost('evil.localhost:65338'), false);
      assert.equal(daemon.isAllowedLoopbackHost('127.0.0.1:65338', 65337), false);
      const winLaunch = power.resolveWinCmdLaunch('C:\\tools\\codex.cmd', ['--version'], 'win32', {
        COMSPEC: 'C:\\Users\\evil\\cmd.exe',
        SYSTEMROOT: 'D:\\WinOS',
      });
      assert.equal(winLaunch.file, 'D:\\WinOS\\System32\\cmd.exe');

      // 7. Proxy redirect rejects credentialed URLs & CSRF fetch enforces redirect: 'error'
      assert.throws(() => power.prepareRedirectRequest({
        status: 302, location: 'https://user:pass@cdn.example.com/ok',
        currentUrl: new URL('https://api.example.com/v1'), method: 'GET', headers: {},
      }), { code: 'PROXY_REDIRECT_PROTOCOL' });
      const convSrc = fs.readFileSync(path.join(ROOT, 'packages/telemetry/src/conversation-service.ts'), 'utf8');
      const lsSrc = fs.readFileSync(path.join(ROOT, 'packages/telemetry/src/ls-quota.ts'), 'utf8');
      assert.match(convSrc, /redirect:\s*'error'/);
      assert.match(lsSrc, /redirect:\s*'error'/);
      assert.ok(telemetry);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
