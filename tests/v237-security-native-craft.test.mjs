import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [
  cdpReload,
  codexBackend,
  claudeBackend,
  sshDiscovery,
  proxyUrl,
  socks5Connect,
  launcherUpdater,
  workerOrch,
  domApplier,
  protocol,
  themeEngine,
  themeNode,
  melodyPalette,
  thoughtCursive,
  convService,
  mcpDefs,
  mcpCard,
  cliEntry,
] = await Promise.all([
  loadWorkspaceModule('host-bridge', 'cdp-reload'),
  loadWorkspaceModule('power-services', 'external-agents/codex-backend'),
  loadWorkspaceModule('power-services', 'external-agents/claude-backend'),
  loadWorkspaceModule('power-services', 'remote-sync/ssh-discovery'),
  loadWorkspaceModule('power-services', 'proxy/proxy-url'),
  loadWorkspaceModule('power-services', 'proxy/socks5-connect'),
  loadWorkspaceModule('host-bridge', 'launcher-updater'),
  loadWorkspaceModule('power-services', 'external-agents/worker-orchestrator'),
  loadWorkspaceModule('theme-engine', 'dom-applier'),
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('theme-engine', 'node'),
  loadWorkspaceModule('sensory-engine', 'melodyhop-palette'),
  loadWorkspaceModule('stage-ui', 'modules/thought-cursive'),
  loadWorkspaceModule('telemetry', 'conversation-service'),
  loadWorkspaceModule('daemon', 'mcp-tool-defs'),
  loadWorkspaceModule('daemon', 'mcp-app-card'),
  loadWorkspaceModule('cli', 'entry'),
]);

describe('v2.37.0 security, cross-platform, aesthetic & native Antigravity upgrades', () => {
  it('blocks non-main iframe Runtime.bindingCalled while allowing main-world hub calls', async () => {
    const handlers = [];
    const received = [];
    const session = {
      onEvent(fn) {
        handlers.push(fn);
        return () => {};
      },
      onClose() { return () => {}; },
      async send() { return {}; },
    };
    const emit = (method, params) => { for (const fn of handlers) fn({ method, params }); };

    const dispose = cdpReload.bindTargetSessionEvents({
      session,
      targetId: 't-1',
      kind: 'hub',
      origin: 'https://hub.local',
      bindingName: '__oasisBridge',
      getMainFrameId: () => 'main-frame',
      isStale: () => false,
      isCurrentAttached: () => true,
      onReload: async () => {},
      onSessionClosed: () => {},
      onBindingCall: (_ctxId, payload) => { received.push(payload); },
    });

    emit('Runtime.executionContextCreated', {
      context: { id: 10, auxData: { frameId: 'main-frame', isDefault: true, type: 'default' } },
    });
    emit('Runtime.executionContextCreated', {
      context: { id: 22, auxData: { frameId: 'iframe-ads', isDefault: true, type: 'default' } },
    });
    emit('Runtime.executionContextCreated', {
      context: { id: 23, auxData: { frameId: 'main-frame', isDefault: false, type: 'isolated' } },
    });

    emit('Runtime.bindingCalled', { name: '__oasisBridge', payload: 'from-iframe', executionContextId: 22 });
    emit('Runtime.bindingCalled', { name: '__oasisBridge', payload: 'from-isolated', executionContextId: 23 });
    emit('Runtime.bindingCalled', { name: '__oasisBridge', payload: 'from-main', executionContextId: 10 });
    dispose();

    assert.deepEqual(received, ['from-main']);
  });

  it('hardens Windows .cmd shim launch, Claude effort validation, SSH options & proxy/SOCKS5 checks', async () => {
    const tmp = makeTempDir('oasis-v237-sec');
    try {
      const shimDir = path.join(tmp, 'npm');
      const targetJs = path.join(shimDir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
      fs.mkdirSync(path.dirname(targetJs), { recursive: true });
      fs.writeFileSync(targetJs, 'console.log("ok");\n');
      const cmdShim = path.join(shimDir, 'codex.cmd');
      fs.writeFileSync(cmdShim, '@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe" "%~dp0\\node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n)\r\n');

      const direct = codexBackend.resolveWinCmdLaunch(cmdShim, ['exec', 'hello & calc'], 'win32', {});
      assert.equal(direct.file, process.execPath);
      assert.equal(direct.args[0], targetJs);
      assert.equal(direct.args[2], 'hello & calc');

      const rawBat = path.join(tmp, 'raw.bat');
      fs.writeFileSync(rawBat, '@echo off\r\n');
      assert.throws(
        () => codexBackend.resolveWinCmdLaunch(rawBat, ['hello & whoami'], 'win32', {}),
        /metacharacters|INVALID_WORKER_ARG/i,
      );

      assert.throws(
        () => claudeBackend.buildClaudeExecArgs({ prompt: 'hi', reasoningEffort: 'high;rm -rf /' }),
        /reasoning effort|INVALID_WORKER_ARG/i,
      );

      const cfgFile = path.join(tmp, 'ssh_config');
      fs.writeFileSync(cfgFile, 'Host dev\n  HostName 10.0.0.5\n');
      const sshArgs = sshDiscovery.buildSshSpawnArgs({ host: 'dev', configFile: cfgFile });
      const idxProxy = sshArgs.indexOf('ProxyCommand=none');
      const idxF = sshArgs.indexOf('-F');
      assert.ok(idxProxy > 0 && idxF > idxProxy, 'ProxyCommand=none must precede -F');
      assert.ok(sshArgs.includes('PermitLocalCommand=no'));
      assert.ok(sshArgs.includes('LocalCommand=none'));

      const remoteShell = sshDiscovery.buildRemoteBootstrapShell(Buffer.from('ok').toString('base64'));
      assert.match(remoteShell, /\/opt\/homebrew\/bin/);
      assert.match(remoteShell, /\.nvm\/versions\/node/);

      const fakeUserData = path.join(tmp, 'ud');
      fs.mkdirSync(fakeUserData, { recursive: true });
      fs.writeFileSync(path.join(fakeUserData, 'ssh_windows.json'), JSON.stringify({ windows: [] }));
      fs.writeFileSync(path.join(fakeUserData, 'app_storage.json'), JSON.stringify({
        'ssh.recentConnections': [{ host: 'dev', configFile: cfgFile }],
      }));
      assert.throws(
        () => sshDiscovery.resolveSshWindowConfig('dev', { userDataDir: fakeUserData, liveWindow: true }),
        /SSH_WINDOW_UNRESOLVED|Unable to resolve/i,
      );

      assert.equal(proxyUrl.shouldBypassProxy('192.168.1.50', '192.168.*'), true);
      assert.equal(proxyUrl.shouldBypassProxy('192.168.evil.com', '192.168.*'), false);
      assert.equal(proxyUrl.shouldBypassProxy('example.com', 'example.*'), false);

      const badProxyArgs = launcherUpdater.buildRelaunchArgs({ proxyUrl: 'http://user:secret@127.0.0.1:7890/bad path' });
      assert.ok(badProxyArgs.every((a) => !a.includes('secret')), 'fallback proxy arg must strip user:pass@ credentials');
      const goodProxyArgs = launcherUpdater.buildRelaunchArgs({ proxyUrl: 'http://user:secret@127.0.0.1:7890' });
      assert.ok(goodProxyArgs.includes('--proxy-server=http://127.0.0.1:7890'));

      // Real loopback SOCKS5 server returning unoffered auth method 0x02 when client offered only NO_AUTH (0x00)
      const socksServer = net.createServer((sock) => {
        sock.once('data', () => {
          sock.write(Buffer.from([0x05, 0x02]));
          sock.end();
        });
      });
      await new Promise((r) => socksServer.listen(0, '127.0.0.1', r));
      const { port: socksPort } = socksServer.address();
      try {
        await assert.rejects(
          () => socks5Connect.openProxiedSocket(`socks5://127.0.0.1:${socksPort}`, 'example.com', 443, { timeoutMs: 2000 }),
          /auth|method|PROXY_/i,
        );
      } finally {
        await new Promise((r) => socksServer.close(r));
      }

      let releaseFirst;
      const blocking = new Promise((res) => { releaseFirst = res; });
      const stored = new Map();
      const orch = new workerOrch.ExternalWorkerOrchestrator({
        backends: new Map([['codex', {
          id: 'codex',
          kind: 'codex',
          displayName: 'Codex',
          probe: async () => ({ available: true, binaryPath: 'codex', version: '1.0.0' }),
          run: async () => {
            await blocking;
            return { ok: true, output: 'done', stderr: '', exitCode: 0, timedOut: false, aborted: false, durationMs: 10 };
          },
        }]]),
        store: {
          upsertWorker: (r) => { stored.set(r.workerId, r); },
          getWorker: (id) => stored.get(id) ?? null,
          listWorkers: () => [...stored.values()],
        },
        wakeup: { claimWorker: () => {}, completeWorker: async () => ({}) },
      });
      const started = orch.runWorker({ target: 'codex', prompt: 'one', workerId: 'dup-1' });
      assert.equal(started.workerId, 'dup-1');
      assert.throws(
        () => orch.runWorker({ target: 'codex', prompt: 'two', workerId: 'dup-1' }),
        /WORKER_ALREADY_RUNNING|already running/i,
      );
      releaseFirst();
      await orch.waitWorkers({ workerIds: ['dup-1'], until: 'all', waitMs: 2000 });
    } finally {
      rmTempDir(tmp);
    }
  });

  it('hoists @font-face into dedicated style tag before mutating root attrs & polishes Light/Flat/Diff/Cursive', () => {
    const order = [];
    const styleTags = [];
    const attrs = new Map();
    const doc = {
      documentElement: {
        getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
        setAttribute: (k, v) => { order.push(`attr:${k}`); attrs.set(k, v); },
        removeAttribute: (k) => { attrs.delete(k); },
        hasAttribute: (k) => attrs.has(k),
      },
      head: {
        appendChild(el) {
          styleTags.push(el);
          el.parentNode = this;
          el.isConnected = true;
          return el;
        },
        removeChild(el) {
          const idx = styleTags.indexOf(el);
          if (idx >= 0) styleTags.splice(idx, 1);
          el.parentNode = null;
          el.isConnected = false;
          return el;
        },
      },
      createElement() {
        const elAttrs = new Map();
        let text = '';
        return {
          setAttribute: (k, v) => elAttrs.set(k, v),
          getAttribute: (k) => elAttrs.get(k) ?? null,
          get textContent() { return text; },
          set textContent(v) { order.push(`css:${elAttrs.get('data-oasis-fonts') ? 'fonts' : 'body'}`); text = v; },
          isConnected: false,
          parentNode: null,
        };
      },
      querySelector(sel) {
        if (sel.includes('data-oasis-fonts')) return styleTags.find((s) => s.getAttribute('data-oasis-fonts') === '1') ?? null;
        if (sel.includes('data-oasis-theme-style')) return styleTags.find((s) => s.getAttribute('data-oasis-theme-style') === '1') ?? null;
        return null;
      },
      querySelectorAll() { return []; },
    };

    const handle = domApplier.applyThemeToDocument(
      doc,
      '@font-face{font-family:"OasisTest";src:local("Menlo")}\n:root{--a:1}',
      { themeId: 'prism', scheme: 'dark' },
    );
    assert.equal(styleTags.length, 2, 'must hoist @font-face into its own style element');
    assert.equal(order[0], 'css:fonts');
    assert.equal(order[1], 'css:body');
    assert.equal(order[2], 'attr:data-oasis-theme');
    handle.dispose();

    const lightPal = melodyPalette.resolveMelodyHopPalette(false, '#1B5DAF');
    assert.match(lightPal.glowCore, /^\d+,\d+,\d+$/, 'Light mode must provide luminous glowCore RGB triplet');
    assert.notEqual(lightPal.glowCore, lightPal.ink, 'Light mode glowCore must stay luminous and distinct from dark ink');

    const cfg = protocol.OasisConfigSchema.parse({
      theme: { applyToHost: true, preset: 'prism', params: { mode: 'dark', surfaceStyle: 'flat', proseAccent: 'balanced' } },
    });
    const compiled = themeEngine.compileFromThemeConfig(cfg.theme, { systemMode: 'dark' });
    assert.match(compiled.css, /interaction-takeover-card/);
    assert.match(compiled.css, /queued-messages-card/);
    assert.match(compiled.css, /24%/);
    assert.match(compiled.css, /focus-visible/);
    assert.doesNotMatch(compiled.css, /opacity:\.78/);

    const mkBtn = (text, excludedAttr = null) => {
      const a = new Map();
      if (excludedAttr) a.set('data-testid', excludedAttr);
      return {
        tagName: 'BUTTON',
        textContent: text,
        childElementCount: 0,
        children: [],
        childNodes: [{ nodeType: 3, textContent: text }],
        hasAttribute: (k) => a.has(k),
        getAttribute: (k) => a.get(k) ?? null,
        setAttribute: (k, v) => a.set(k, v),
        removeAttribute: (k) => a.delete(k),
        matches: (sel) => {
          if (excludedAttr && sel.includes(excludedAttr)) return true;
          return sel.includes('button');
        },
        closest: (sel) => (excludedAttr && sel.includes(excludedAttr) ? {} : null),
      };
    };
    const btns = [
      mkBtn('已運行 3 條命令'),
      mkBtn('Worked for 420ms'),
      mkBtn('Thinking for 0.8s'),
      mkBtn('Checked 4 files, verified tests'),
      mkBtn('Worked for 12s', 'artifact-card'),
    ];
    const fakeView = {
      matches: () => false,
      hasAttribute: () => false,
      removeAttribute: () => {},
      querySelectorAll: (sel) => (sel.includes('data-oasis-cursive') ? btns.filter((b) => b.getAttribute('data-oasis-cursive') === '1') : btns),
    };
    const fakeCurDoc = {
      querySelector: () => fakeView,
      querySelectorAll: (sel) => fakeView.querySelectorAll(sel),
    };
    thoughtCursive.syncThoughtCursiveMarkers(fakeCurDoc, true, fakeView);
    assert.equal(btns[0].getAttribute('data-oasis-cursive'), '1');
    assert.equal(btns[1].getAttribute('data-oasis-cursive'), '1');
    assert.equal(btns[2].getAttribute('data-oasis-cursive'), '1');
    assert.equal(btns[3].getAttribute('data-oasis-cursive'), '1');
    assert.equal(btns[4].getAttribute('data-oasis-cursive'), null, 'artifact-card must stay excluded from cursive');
    thoughtCursive.clearThoughtCursiveMarkers(fakeCurDoc);
  });

  it('implements zero-CDP ConversationService Connect RPC with x-antigravity-csrf-token', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      if (url.endsWith('/ListConversations')) {
        return new Response(JSON.stringify({
          conversations: [{ id: 'conv-1', state: { runState: 'RUN_STATE_RUNNING', summary: 'Fix tests' } }],
          nextPageToken: 'tok-2',
        }), { status: 200 });
      }
      if (url.endsWith('/CreateConversation')) {
        return new Response(JSON.stringify({ conversation: { id: 'conv-2', annotations: { title: 'Audit' } } }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: 'conv-1', annotations: { pinned: true } }), { status: 200 });
    };

    const env = { ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:5387', ANTIGRAVITY_CSRF_TOKEN: 'csrf-secret' };
    const client = convService.createConversationServiceClient({ env, fetchImpl: mockFetch });
    assert.equal(client.isAvailable(), true);

    const listed = await client.listConversations({ pageSize: 10, includeArchived: false });
    assert.equal(listed.conversations.length, 1);
    assert.equal(listed.conversations[0].id, 'conv-1');
    assert.equal(listed.nextPageToken, 'tok-2');
    assert.equal(calls[0].url, 'http://127.0.0.1:5387/product.v1.ConversationService/ListConversations');
    assert.equal(calls[0].headers['x-antigravity-csrf-token'], 'csrf-secret');
    assert.equal(calls[0].headers['Connect-Protocol-Version'], '1');

    const created = await client.createConversation({ title: 'Audit', model: 'flash' });
    assert.equal(created.id, 'conv-2');

    const updated = await client.updateConversation('conv-1', { pinned: true });
    assert.equal(updated.annotations.pinned, true);

    const remoteEnv = { ANTIGRAVITY_LS_ADDRESS: 'evil.example.com:5387', ANTIGRAVITY_CSRF_TOKEN: 'csrf-secret' };
    assert.equal(await convService.listConversations({}, { env: remoteEnv, fetchImpl: mockFetch }), null);
  });

  it('ships 32+24=56 zero-CDP native themes covering all 42 families, CLI native-export, and upgraded MCP App', async () => {
    assert.equal(themeNode.MARKETPLACE_PRIMARY_ENTRIES.length, 32);
    assert.equal(themeNode.MARKETPLACE_EDITIONS_ENTRIES.length, 24);
    const allIds = new Set([
      ...themeNode.MARKETPLACE_PRIMARY_ENTRIES.map((e) => e.presetId),
      ...themeNode.MARKETPLACE_EDITIONS_ENTRIES.map((e) => e.presetId),
    ]);
    assert.equal(allIds.size, themeEngine.THEME_PRESET_IDS.length);
    for (const id of themeEngine.THEME_PRESET_IDS) {
      assert.ok(allIds.has(id), `native theme packs missing preset family: ${id}`);
    }

    const primaryThemes = themeNode.buildNativeThemeEntries(themeNode.MARKETPLACE_PRIMARY_ENTRIES);
    const editionThemes = themeNode.buildNativeThemeEntries(themeNode.MARKETPLACE_EDITIONS_ENTRIES);
    assert.equal(primaryThemes.length, 32);
    assert.equal(editionThemes.length, 24);
    for (const t of [...primaryThemes, ...editionThemes]) {
      assert.equal(themeNode.RESERVED_ANTIGRAVITY_THEME_LABELS.has(t.label), false, `reserved label collision: ${t.label}`);
    }

    const tmp = makeTempDir('oasis-v237-native-export');
    try {
      const outDir = path.join(tmp, 'exported');
      const stdout = [];
      const stderr = [];
      const code = await cliEntry.runCli(['theme', 'native-export', 'prism', '--mode', 'both', '--dir', outDir, '--json'], {
        stdout: (s) => stdout.push(s),
        stderr: (s) => stderr.push(s),
        env: { ...process.env, AGY_OASIS_HOME: path.join(tmp, 'home') },
      });
      assert.equal(code, 0, stderr.join(''));
      const res = JSON.parse(stdout.join(''));
      assert.equal(res.ok, true);
      assert.equal(res.count, 2);
      assert.ok(fs.existsSync(path.join(outDir, 'plugin.json')));
      assert.ok(fs.existsSync(path.join(outDir, 'themes', 'oasis-custom-prism-dark.json')));
      assert.ok(fs.existsSync(path.join(outDir, 'themes', 'oasis-custom-prism-light.json')));
      const parsedTheme = JSON.parse(fs.readFileSync(path.join(outDir, 'themes', 'oasis-custom-prism-dark.json'), 'utf8'));
      assert.equal(parsedTheme.label, 'Oasis Prism Custom');
    } finally {
      rmTempDir(tmp);
    }

    const cockpitTool = mcpDefs.OASIS_MCP_TOOLS.find((t) => t.name === 'oasis_open_cockpit');
    const atelierTool = mcpDefs.OASIS_MCP_TOOLS.find((t) => t.name === 'oasis_open_atelier');
    for (const tool of [cockpitTool, atelierTool]) {
      const eps = tool._meta['com.google.antigravity/ui'].entrypoints;
      assert.equal(eps.length, 1);
      assert.equal(eps[0].type, 'aux_pane');
      assert.equal(eps[0].hideFloatingComposer, true);
    }
    assert.equal(
      mcpDefs.OASIS_MCP_TOOLS.some((t) => (t._meta?.['com.google.antigravity/ui']?.entrypoints ?? []).some((e) => e.type === 'global')),
      false,
      'must not duplicate left-sidebar global entrypoint',
    );

    const cardHtml = mcpCard.renderOasisMcpAppHtml();
    assert.match(cardHtml, /containerDimensions/);
    assert.match(cardHtml, /quota5hRemainingPct/);
    assert.match(cardHtml, /cacheHitPct/);
    assert.match(cardHtml, /terrariumStage/);
    assert.match(cardHtml, /btn-recap/);
    assert.match(cardHtml, /Oasis 系统/);
    assert.match(cardHtml, /event\.source !== window\.parent/);
    assert.doesNotMatch(cardHtml, /Math\.min\(800,/);
  });
});
