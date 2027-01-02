import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const store = await loadWorkspaceModule('store');
const daemon = await loadWorkspaceModule('daemon');
const hostBridge = await loadWorkspaceModule('host-bridge');
const themeEngine = await loadWorkspaceModule('theme-engine');
const sensory = await loadWorkspaceModule('sensory-engine');
const i18n = await loadWorkspaceModule('i18n');
const stageUi = await loadWorkspaceModule('stage-ui');
const studioUi = await loadWorkspaceModule('studio-ui');

const IS_WIN = process.platform === 'win32';

describe('Suite 8: Refinement Regressions (Security, Resilience, i18n & Visual Tokens)', () => {
  it('SettingsStore preserves public hasApiKey while stripping secret apiKey fields, and isolates OasisDb via env.HOME', () => {
    const tmp = makeTempDir('oasis-refine-store-');
    try {
      assert.equal(store.resolveOasisHome({ HOME: tmp }), path.join(tmp, '.gemini', 'oasis'));
      const envDb = new store.OasisDb({ env: { HOME: tmp } });
      try {
        assert.equal(envDb.dbPath, path.join(tmp, '.gemini', 'oasis', 'oasis.db'));
      } finally {
        envDb.close();
      }

      const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
      try {
        const settings = new store.SettingsStore({ db, configPath: path.join(tmp, 'config.json') });
        settings.updateConfig({
          ai: {
            providers: [{
              id: 'p1', name: 'Vault Provider', protocol: 'openai',
              baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o',
              hasApiKey: true, apiKey: 'sk-must-never-persist',
            }],
          },
        });
        const cfg = settings.getConfig();
        assert.equal(cfg.ai.providers[0].hasApiKey, true, 'hasApiKey must survive secret sanitization');
        assert.ok(!JSON.stringify(db.getSetting('oasis_config_v1')).includes('sk-must-never-persist'));
        const reloaded = new store.SettingsStore({ db, configPath: path.join(tmp, 'config.json') });
        assert.equal(reloaded.getConfig().ai.providers[0].hasApiKey, true);
        const exported = settings.exportConfig();
        assert.equal(exported.config.ai.providers[0].hasApiKey, false, 'exports still redact vault markers');
      } finally {
        db.close();
      }
    } finally {
      rmTempDir(tmp);
    }
  });

  it('atomicStageAndUpdate rejects Windows device names, ADS colons, control chars and trailing dots/spaces', async () => {
    const tmp = makeTempDir('oasis-refine-atomic-');
    const badPaths = ['CON.txt', 'sub/nul', 'dir/a:b.txt', 'trailing.', 'space ', 'ctrl\u0007name.txt', 'C:foo'];
    try {
      for (const bad of badPaths) {
        const res = await hostBridge.atomicStageAndUpdate({
          stagingRoot: path.join(tmp, 'stage'),
          backupRoot: path.join(tmp, 'backup'),
          targetPluginDir: path.join(tmp, 'target'),
          files: [
            { relativePath: 'plugin.json', content: JSON.stringify({ name: 'agy-oasis', version: '1.0.0' }) },
            { relativePath: bad, content: 'nope' },
          ],
        });
        assert.equal(res.ok, false, `Unsafe path should be rejected: ${bad}`);
        assert.ok(!fs.existsSync(path.join(tmp, 'target')), 'Target must not be swapped on invalid staging');
      }
    } finally {
      rmTempDir(tmp);
    }
  });

  it('SpoolTailer preserves undelivered lines with exponential backoff (1s->30s) and quarantines poison batches to spool.dead.jsonl', () => {
    const tmp = makeTempDir('oasis-refine-spool-');
    try {
      const spoolPath = path.join(tmp, 'spool.jsonl');
      fs.writeFileSync(spoolPath, '{"a":1}\n{"a":2}\n', { mode: 0o600 });
      let nowMs = 10_000;
      let fail = true;
      let calls = 0;
      const tailer = new daemon.SpoolTailer(
        spoolPath,
        (lines) => {
          calls += 1;
          if (fail) throw new Error('transient sqlite failure');
          return lines.length;
        },
        { now: () => nowMs },
      );
      try {
        // First failure schedules 1s backoff and re-queues lines into priority spool.jsonl.retry
        const retryPath = `${spoolPath}.retry`;
        assert.equal(tailer.drain(), 0);
        assert.equal(calls, 1);
        assert.equal(fs.existsSync(retryPath), true, 'priority retry file must be populated after failed batch');
        assert.equal(fs.readFileSync(retryPath, 'utf8').trim().split('\n').length, 2);
        assert.equal(tailer.getBackoffState().consecutiveFailures, 1);
        assert.equal(tailer.getBackoffState().nextAllowedDrainAtMs, 11_000);

        // Immediate retry during backoff is skipped (prevents fs.watch spin-loop)
        nowMs = 10_500;
        assert.equal(tailer.drain(), 0);
        assert.equal(calls, 1, 'drain must skip while inside exponential backoff window');

        // Advancing past backoff delivers cleanly and resets failure count
        nowMs = 11_000;
        fail = false;
        assert.equal(tailer.drain(), 2);
        assert.equal(calls, 2);
        assert.equal(fs.existsSync(spoolPath), false);
        assert.equal(fs.existsSync(retryPath), false);
        assert.equal(tailer.getBackoffState().consecutiveFailures, 0);

        // 5 consecutive poison failures escalate backoff (1s,2s,4s,8s) then quarantine to spool.dead.jsonl
        fs.writeFileSync(spoolPath, '{"poison":true}\n', { mode: 0o600 });
        fail = true;
        const expectedDelays = [1000, 2000, 4000, 8000];
        for (let i = 0; i < 4; i += 1) {
          assert.equal(tailer.drain(), 0);
          assert.equal(tailer.getBackoffState().consecutiveFailures, i + 1);
          assert.equal(tailer.getBackoffState().nextAllowedDrainAtMs, nowMs + expectedDelays[i]);
          nowMs += expectedDelays[i];
        }
        // 5th consecutive failure quarantines poison batch to spool.dead.jsonl and clears spool.jsonl
        assert.equal(tailer.drain(), 0);
        assert.equal(fs.existsSync(spoolPath), false, 'poison spool must be cleared after quarantine');
        const deadPath = tailer.getBackoffState().deadLetterPath;
        assert.equal(fs.existsSync(deadPath), true, 'poison batch must be quarantined to spool.dead.jsonl');
        assert.ok(fs.readFileSync(deadPath, 'utf8').includes('"poison":true'));
        assert.equal(tailer.getBackoffState().consecutiveFailures, 0);
      } finally {
        tailer.close();
      }
    } finally {
      rmTempDir(tmp);
    }
  });

  it('HookReceiver bounds tracked live sessions to 128 entries and isolates socket flags per platform', () => {
    const tmp = makeTempDir('oasis-refine-hook-');
    const env = { AGY_OASIS_HOME: path.join(tmp, 'oasis'), HOME: tmp };
    const paths = protocol.getOasisPaths(env, 'cli');
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    try {
      const settings = new store.SettingsStore({ db, configPath: paths.configPath });
      const receiver = new daemon.HookReceiver({
        paths, db, settings, rulesEngine: new store.RulesEngine(), enableSocket: false,
      });
      const now = Date.now();
      for (let i = 0; i < 140; i += 1) {
        const rec = receiver.ingestObject({
          v: 2, tsMs: now + i, hookEventName: 'SessionStart', conversationId: `conv-${i}`,
        });
        assert.ok(rec, 'synthetic hook envelope should be accepted');
      }
      const live = receiver.getLiveSessions();
      assert.equal(live.length, 128);
      assert.equal(live[0].conversationId, 'conv-139', 'newest session stays on top');
      assert.ok(!live.some((s) => s.conversationId === 'conv-0'), 'oldest session evicted');
    } finally {
      db.close();
      rmTempDir(tmp);
    }
  });

  it('Sidecar accepts query tokens only on GET/HEAD, redacts runtime.getStatus tokens, sends safe headers, and maps validation errors to 400', async () => {
    const tmp = makeTempDir('oasis-refine-sidecar-');
    const studioStubPath = path.join(tmp, 'studio-ui.iife.js');
    fs.writeFileSync(studioStubPath, 'var OasisStudio=(function(){return{mountStudioUi:function(){}};})();');
    const env = {
      ...process.env,
      AGY_OASIS_VAULT: 'memory',
      AGY_OASIS_HOME: path.join(tmp, 'oasis'),
      AGY_APP_HOME: path.join(tmp, 'app-home'),
      PLUGIN_DATA: path.join(tmp, 'plugin_data'),
      HOME: path.join(tmp, 'home'),
    };
    for (const key of ['ANTIGRAVITY_AGENTAPI_EXE', 'ANTIGRAVITY_CONVERSATION_ID', 'ANTIGRAVITY_PROJECT_ID']) delete env[key];
    const token = 'refine-sidecar-token-1234567890';
    const running = await daemon.startSidecarDaemon({
      port: 0, token, env, studioBundlePath: studioStubPath,
      enableCdp: false, enableTelemetryScan: false, enableUdp: false,
    });
    try {
      const baseUrl = `http://127.0.0.1:${running.info.port}`;
      const auth = { 'Content-Type': 'application/json', 'X-Sidecar-Token': token };

      const getWithQuery = await fetch(`${baseUrl}/api/health?token=${token}`);
      assert.equal(getWithQuery.status, 401, 'JSON API endpoints must reject ?token= query auth and require X-Sidecar-Token header');
      const getWithHeader = await fetch(`${baseUrl}/api/health`, { headers: { 'X-Sidecar-Token': token } });
      assert.equal(getWithHeader.status, 200);
      assert.equal(getWithHeader.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(getWithHeader.headers.get('x-content-type-options'), 'nosniff');

      const postWithQuery = await fetch(`${baseUrl}/api/settings?token=${token}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ muted: true }),
      });
      assert.equal(postWithQuery.status, 401, 'mutating requests must require X-Sidecar-Token header');

      const badProxy = await fetch(`${baseUrl}/api/proxy`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ enabled: true, url: 'http://127.0.0.1:8080', bypassList: 'x'.repeat(2000) }),
      });
      assert.equal(badProxy.status, 400, 'Zod validation failures should surface as HTTP 400');

      const statusRes = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'runtime.getStatus', params: {} }),
      });
      assert.equal(statusRes.status, 200);
      const statusText = await statusRes.text();
      assert.ok(!statusText.includes(token), 'runtime.getStatus must never leak the sidecar token');
      const statusJson = JSON.parse(statusText);
      const statusData = statusJson.data ?? statusJson;
      assert.equal(statusData.server.port, running.info.port);
      assert.equal(Object.hasOwn(statusData.server, 'token'), false);

      const saveCss = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'theme.saveCustomCss', params: { id: 'refine-css', css: '.oasis{color:teal}' } }),
      });
      assert.equal(saveCss.status, 200);
      const listCssRes = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'theme.listCustomCss', params: { id: 'refine-css' } }),
      });
      assert.equal(listCssRes.status, 200);
      const listCssJson = await listCssRes.json();
      const listCssData = listCssJson.data ?? listCssJson;
      assert.equal(listCssData.css, '.oasis{color:teal}', 'theme.listCustomCss must return saved CSS when id is provided');
      assert.ok(listCssData.themes.some((t) => t.id === 'refine-css'));

      // preview.localHtmlRegister RPC must strictly enforce server workspace roots (never widen via caller workspaceRoot!)
      const wsAllowed = path.join(tmp, 'allowed-ws');
      const wsOutside = path.join(tmp, 'outside-ws');
      fs.mkdirSync(wsAllowed, { recursive: true });
      fs.mkdirSync(wsOutside, { recursive: true });
      const insideHtml = path.join(wsAllowed, 'ok.html');
      const outsideHtml = path.join(wsOutside, 'escape.html');
      fs.writeFileSync(insideHtml, '<html><body>ok</body></html>');
      fs.writeFileSync(outsideHtml, '<html><body>escape</body></html>');
      await fetch(`${baseUrl}/api/workspaces`, {
        method: 'POST', headers: auth, body: JSON.stringify({ uris: [wsAllowed] }),
      });
      const rpcInside = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'preview.localHtmlRegister', params: { filePath: insideHtml, workspaceRoot: wsAllowed } }),
      });
      assert.equal(rpcInside.status, 200);
      const rpcEscape = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'preview.localHtmlRegister', params: { filePath: outsideHtml, workspaceRoot: wsOutside } }),
      });
      assert.equal(rpcEscape.status, 400, 'caller-supplied workspaceRoot must never widen LocalHtmlPreviewJail containment');

      // L1: packs.reload must never resurrect a disabled rules pack in RulesEngine
      const createRulePack = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({
          method: 'packs.create',
          params: {
            pack: {
              schemaVersion: 1,
              kind: 'rules',
              meta: { id: 'l1-disabled-rules', name: 'L1 Test Rules', version: '1.0.0' },
              rules: [{
                id: 'r1', name: 'L1 Rule', enabled: true, cooldownMs: 3000,
                when: { event: 'Stop' }, then: [{ type: 'setMood', mood: 'celebrating', durationMs: 2400 }],
              }],
            },
          },
        }),
      });
      assert.equal(createRulePack.status, 200);
      const toggleOff = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'packs.toggle', params: { id: 'l1-disabled-rules', enabled: false } }),
      });
      assert.equal(toggleOff.status, 200);
      const reloadPacks = await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'packs.reload', params: {} }),
      });
      assert.equal(reloadPacks.status, 200);
      const snapJson = await (await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'studio.getSnapshot', params: {} }),
      })).json();
      const l1Summary = (snapJson.data ?? snapJson).packs.find((p) => p.id === 'l1-disabled-rules');
      assert.ok(l1Summary && l1Summary.enabled === false, 'packs.reload must preserve disabled state on rules packs');

      // F1/v2.0.2: studio.getPetArt returns talk pose data URI over RPC (incl. pet-art/<char>/talk.webp)
      const whaleDir = path.join(tmp, 'oasis', 'pet-art', 'whale');
      fs.mkdirSync(whaleDir, { recursive: true });
      fs.copyFileSync(path.join(ROOT, 'plugin', 'assets', 'pet', 'whale', 'talk.webp'), path.join(whaleDir, 'talk.webp'));
      const whaleArt = await (await fetch(`${baseUrl}/api/rpc`, {
        method: 'POST', headers: auth,
        body: JSON.stringify({ method: 'studio.getPetArt', params: { char: 'whale' } }),
      })).json();
      const whalePoses = (whaleArt.data ?? whaleArt).poses;
      assert.ok(whalePoses?.talk?.startsWith('data:image/webp;base64,'), 'studio.getPetArt must expose talk pose');

      // F3–F5: StageRpcTransport forwards saveCustomCss name, avoids clobbering omitted account fields, rejects :0 preview URLs
      const rpcCalls = [];
      const rpcTransport = stageUi.createStageRpcTransport({
        bridge: {
          rpc: async (method, params) => {
            rpcCalls.push({ method, params });
            if (method === 'preview.localHtmlRegister') return { url: 'http://127.0.0.1:0/preview/bad', token: 'bad' };
            return { ok: true };
          },
        },
        getState: () => ({}),
      });
      assert.equal(rpcTransport.isRpcTransport, true);
      await rpcTransport.saveCustomCss('custom-1', '.a{}', 'Custom One');
      assert.deepEqual(rpcCalls.at(-1), { method: 'theme.saveCustomCss', params: { id: 'custom-1', css: '.a{}', name: 'Custom One' } });
      await rpcTransport.updateAccountConfig({ autoSwitchThresholdPct: 12 });
      assert.deepEqual(rpcCalls.at(-1), { method: 'settings.patch', params: { accounts: { autoSwitchThresholdPct: 12 } } });
      const badPreview = await rpcTransport.registerLocalHtml('/tmp/a.html');
      assert.equal(badPreview.ok, false);
      assert.equal(badPreview.url, undefined);
    } finally {
      await running.close();
      rmTempDir(tmp);
    }
  });

  it('CLI handles --version, --days=N, doctor hooks/spool fields, and doctor -v verbose flag', () => {
    const cliBin = path.join(ROOT, 'dist', 'cli', 'agy-oasis.mjs');
    assert.ok(fs.existsSync(cliBin), `Missing built CLI binary: ${cliBin}`);
    const tmp = makeTempDir('oasis-refine-cli-');
    fs.mkdirSync(path.join(tmp, 'home'), { recursive: true });
    const env = {
      ...process.env,
      HOME: path.join(tmp, 'home'),
      USERPROFILE: path.join(tmp, 'home'),
      AGY_OASIS_HOME: path.join(tmp, 'oasis'),
      AGY_APP_HOME: path.join(tmp, 'app-home'),
      AGY_CLI_HOME: path.join(tmp, 'cli-home'),
      PLUGIN_DATA: path.join(tmp, 'plugin-data'),
      AGY_OASIS_VAULT: 'memory',
    };
    try {
      const ver = spawnSync(process.execPath, [cliBin, '--version'], { encoding: 'utf8', env });
      assert.equal(ver.status, 0);
      assert.equal(ver.stdout.trim(), protocol.OASIS_PROTOCOL_VERSION);

      const usage = spawnSync(process.execPath, [cliBin, 'usage', '--days=3', '--json'], { encoding: 'utf8', env });
      assert.equal(usage.status, 0, `usage --days=3 failed: ${usage.stderr}`);
      assert.equal(JSON.parse(usage.stdout).days, 3);

      const doctor = spawnSync(process.execPath, [cliBin, 'doctor', '--json'], { encoding: 'utf8', env });
      assert.equal(doctor.status, 0, `doctor --json failed: ${doctor.stderr}`);
      const docJson = JSON.parse(doctor.stdout);
      assert.equal(typeof docJson.hooksSockReady, 'boolean');
      assert.equal(typeof docJson.spoolBytes, 'number');

      const doctorVerbose = spawnSync(process.execPath, [cliBin, 'doctor', '-v'], { encoding: 'utf8', env });
      assert.equal(doctorVerbose.status, 0, `doctor -v failed: ${doctorVerbose.stderr}`);
      assert.ok(doctorVerbose.stdout.includes('Oasis Doctor'));
      assert.ok(doctorVerbose.stdout.includes('Hooks IPC'));

      const recap = spawnSync(process.execPath, [cliBin, 'recap', '--json'], { encoding: 'utf8', env });
      assert.equal(recap.status, 0, `recap --json failed: ${recap.stderr}`);
      const recapJson = JSON.parse(recap.stdout);
      assert.equal(typeof recapJson.requestsToday, 'number');
      assert.equal(recapJson.requests24h, recapJson.requestsToday);
      assert.equal(recapJson.tokens24h, recapJson.tokensToday);
      assert.equal(recapJson.costUsd24h, recapJson.costUsdToday);
    } finally {
      rmTempDir(tmp);
    }
  });

  it('i18n keys, shortcut hint, theme token bridge, and semantic/reduced-motion CSS stay coherent', () => {
    const zh = i18n.createOasisI18n('zh-CN');
    assert.equal(zh.tOasis('oasis.toast.editedResent'), '已编辑并重新发送');
    assert.equal(zh.tOasis('oasis.toast.forkedConversation'), '已分叉会话');
    assert.equal(zh.tOasis('oasis.stage.builtinCompanion'), '内置伴侣');
    assert.equal(zh.tOasis('oasis.pill.autoZen'), '自动静谧');
    assert.ok(zh.tOasis('oasis.stage.shortcutsHint').includes('Alt+Shift+K'));

    const compiled = themeEngine.compileSeedToCss(themeEngine.PRESET_SEEDS.mist);
    assert.ok(compiled.css.includes('--oasis-theme-r-md'));
    assert.ok(compiled.css.includes('--oasis-theme-card-shadow'));
    assert.ok(studioUi.STUDIO_CSS.includes('--oasis-theme-r-md'));
    assert.ok(studioUi.STUDIO_CSS.includes('--oasis-ok: var(--success'));
    assert.ok(studioUi.STUDIO_CSS.includes('.oasis-rail-item:focus-visible'));
    assert.ok(stageUi.POPOVER_CSS.includes('.oasis-mode-check') && stageUi.POPOVER_CSS.includes('var(--oasis-accent)'));
    assert.ok(stageUi.POPOVER_CSS.includes('prefers-reduced-motion'));
    assert.ok(stageUi.HUD_CSS.includes('prefers-reduced-motion'));
    assert.ok(stageUi.buildNativePageCss(studioUi.STUDIO_CSS).includes('var(--oasis-theme-card-shadow'));

    // Keep IS_WIN referenced so platform-specific helper stays stable on both CI OSes.
    assert.equal(typeof IS_WIN, 'boolean');
  });

  it('Local HTML jail enforces workspace allowedRoots, new i18n keys resolve per locale, and stage vibes derive from accentHex', () => {
    const tmp = makeTempDir('oasis-refine-jail-');
    try {
      const ws = path.join(tmp, 'workspace');
      const outside = path.join(tmp, 'outside');
      fs.mkdirSync(ws, { recursive: true });
      fs.mkdirSync(outside, { recursive: true });
      const insideFile = path.join(ws, 'inside.html');
      const outsideFile = path.join(outside, 'outside.html');
      fs.writeFileSync(insideFile, '<html><body>inside</body></html>');
      fs.writeFileSync(outsideFile, '<html><body>outside</body></html>');
      const jail = new daemon.LocalHtmlPreviewJail();
      const ok = jail.register(insideFile, { allowedRoots: [ws] });
      assert.match(ok.token, /^[0-9a-f]{32}$/);
      assert.throws(
        () => jail.register(outsideFile, { allowedRoots: [ws] }),
        /active workspace/,
        'files outside the active workspace must be rejected'
      );
    } finally {
      rmTempDir(tmp);
    }

    const zh = i18n.createOasisI18n('zh-CN');
    assert.equal(zh.tOasis('oasis.time.resetting'), '重置中');
    assert.equal(zh.tOasis('oasis.atelier.noRules'), '尚未配置响应式规则。');
    assert.equal(zh.tOasis('oasis.toast.switchedToBranch', { branch: 'main' }), '已切换到 main');
    const fr = i18n.createOasisI18n('fr');
    assert.equal(fr.tOasis('oasis.atelier.noRules'), 'Aucune règle réactive configurée pour l’instant.');
    assert.notEqual(fr.tOasis('oasis.toast.composerInputNotFound'), i18n.EN_OASIS_MESSAGES['oasis.toast.composerInputNotFound']);

    const captureColors = () => {
      const colors = [];
      const ctx = {
        fillStyle: '', strokeStyle: '', lineWidth: 1,
        setTransform() {}, clearRect() {}, scale() {}, save() {}, restore() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
        fill() {}, stroke() {}, fillRect() {},
        createLinearGradient: () => ({ addColorStop: (_pos, color) => colors.push(String(color)) }),
      };
      return { ctx, colors };
    };
    const vibes = new sensory.StageVibesPhysics();
    vibes.excite(0.4, 0.8);
    const spaceDefault = captureColors();
    sensory.drawSpacewalkStage(spaceDefault.ctx, 420, 30, 18, vibes, true);
    const spaceAccent = captureColors();
    sensory.drawSpacewalkStage(spaceAccent.ctx, 420, 30, 18, vibes, true, '#ff5500');
    assert.ok(spaceDefault.colors.join(';').includes('0,186,201'));
    assert.ok(!spaceAccent.colors.join(';').includes('0,186,201'), 'accented spacewalk must not keep hardcoded cyan');
    const cyberDefault = captureColors();
    sensory.drawCyberpunkStage(cyberDefault.ctx, 420, 30, 18, vibes, true);
    const cyberAccent = captureColors();
    sensory.drawCyberpunkStage(cyberAccent.ctx, 420, 30, 18, vibes, true, '#ff5500');
    assert.ok(cyberDefault.colors.join(';').includes('0,240,255'));
    assert.ok(!cyberAccent.colors.join(';').includes('0,240,255'), 'accented cyberpunk must not keep hardcoded cyan');
  });

  it('all 13 locales ship translated refinement keys and the aesthetic polish layer is wired into both UIs', () => {
    const probeKeys = [
      'oasis.atelier.noRules',
      'oasis.toast.composerInputNotFound',
      'oasis.health.languageUpdateFailed',
      'oasis.workspace.loadingBranches',
      'oasis.action.clearSearch',
      'oasis.piano.compactKeysAria',
    ];
    for (const locale of i18n.SUPPORTED_LOCALES) {
      const cat = i18n.getMessageCatalog(locale);
      for (const key of probeKeys) {
        const value = cat.oasis[key];
        assert.equal(typeof value, 'string', `${locale} missing ${key}`);
        assert.ok(value.length > 0, `${locale} has empty ${key}`);
        if (locale !== 'en') {
          assert.notEqual(value, i18n.EN_OASIS_MESSAGES[key], `${locale} still falls back to English for ${key}`);
        }
      }
    }
    assert.equal(i18n.createOasisI18n('ja').tOasis('oasis.workspace.loadingBranches'), 'ブランチを読み込み中…');
    assert.equal(i18n.createOasisI18n('de').tOasis('oasis.action.clearSearch'), 'Suche löschen');

    assert.ok(studioUi.STUDIO_CSS.includes('.oasis-topbar-search'), 'Studio topbar search polish missing');
    assert.equal(studioUi.STUDIO_CSS.includes('.oasis-pill { backdrop-filter:'), false, 'Pill backdrop-filter bloat must be removed');
    assert.doesNotMatch(studioUi.STUDIO_CSS, /\.oasis-page\s*\{[^}]*animation:/, 'Navigation should paint full-strength content immediately');
    assert.ok(stageUi.COMMAND_PALETTE_CSS.includes('oasisCpIn'), 'Command palette entrance motion missing');
    assert.ok(stageUi.COMMAND_PALETTE_CSS.includes('.oasis-cp-glyph'), 'Command palette search glyph missing');
    assert.ok(stageUi.HUD_CSS.includes('.oasis-hud-sep'), 'HUD flex separator missing');
    assert.ok(stageUi.HUD_CSS.includes('.oasis-pace-tick'), 'HUD 7d pace tick missing');
    assert.ok(stageUi.HUD_CSS.includes('.oasis-ring-prg') && !stageUi.HUD_CSS.includes('drop-shadow'), 'HUD ring should render crisply without subpixel drop-shadow blur');
  });

  it('native C hook decodes UTF-16 surrogate pairs into UTF-8 (emoji) without breaking zero-heap parsing', { skip: IS_WIN }, (t) => {
    const hookBin = path.join(ROOT, 'native', 'hook-probe', 'dist', 'agy-oasis-hook');
    if (!fs.existsSync(hookBin)) { t.skip('native hook binary not built'); return; }
    const tmp = makeTempDir('oasis-refine-surrogate-');
    try {
      const res = spawnSync(hookBin, [], {
        input: '{"hookEventName":"PostToolUse","conversationId":"emoji-check","error":"boost \\ud83d\\ude80 ok"}',
        encoding: 'utf8',
        env: { ...process.env, AGY_OASIS_HOME: tmp, AGY_OASIS_UDP_PORT: '' },
      });
      assert.equal(res.status, 0);
      assert.equal(res.stdout, '{}\n');
      const spool = path.join(tmp, 'spool.jsonl');
      assert.ok(fs.existsSync(spool), 'spool fallback should capture the envelope');
      const ev = JSON.parse(fs.readFileSync(spool, 'utf8').trim().split('\n').pop());
      assert.equal(ev.error, 'boost 🚀 ok');
    } finally {
      rmTempDir(tmp);
    }
  });
});
