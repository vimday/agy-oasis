import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [protocol, store, power, daemon, themeNode, hostBridge] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('power-services'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('theme-engine', 'node'),
  loadWorkspaceModule('host-bridge'),
]);
const proxyHelper = await loadWorkspaceModule('daemon', 'rpc/proxy-helper');
const lifecycle = await loadWorkspaceModule('daemon', 'sidecar-lifecycle');
const daemonLoops = await loadWorkspaceModule('daemon', 'daemon-loops');

function makeEnv(tmp) {
  return {
    ...process.env,
    HOME: tmp,
    USERPROFILE: tmp,
    AGY_OASIS_HOME: path.join(tmp, 'oasis'),
    PLUGIN_DATA: path.join(tmp, 'plugin-data'),
    AGY_APP_HOME: path.join(tmp, 'app-home'),
    AGY_CLI_HOME: path.join(tmp, 'cli-home'),
    ANTIGRAVITY_APP_DATA_DIR: path.join(tmp, 'app-data'),
    AGY_OASIS_VAULT: 'memory',
    AGY_OASIS_SKIP_QUOTA_EXEC: '1',
  };
}

function makeMockResponse(body, { status = 200, headers = {}, url } = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: new Headers(headers),
    async text() { return buf.toString('utf8'); },
    async arrayBuffer() { return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); },
  };
}

describe('Track 3: Daemon Security, Reliability, Hot-Path Perf & 350-LOC Refactors', () => {
  it('[P0-1] aligns AI provider vault keys with aiKeyVaultTarget and deletes canonical + legacy keys', async (t) => {
    const tmp = makeTempDir('oasis-t3-p01-');
    t.after(() => rmTempDir(tmp));

    const receivedAuthHeaders = [];
    const llmServer = http.createServer((req, res) => {
      receivedAuthHeaders.push(req.headers.authorization || '');
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          id: 'chatcmpl-test',
          choices: [{ message: { role: 'assistant', content: 'Enhanced prompt ok' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 5, completion_tokens: 4 },
        }));
      });
    });
    await new Promise((r) => llmServer.listen(0, '127.0.0.1', r));
    t.after(() => new Promise((r) => llmServer.close(() => r())));
    const llmPort = llmServer.address().port;

    const vault = new power.MemoryCredentialVault();
    // Seed a legacy key to confirm save cleans it up and delete cleans both.
    await vault.write('agy-oasis-ai:stub-llm', 'sk-stale-legacy');

    const srv = await daemon.startSidecarDaemon({
      port: 0,
      env: makeEnv(tmp),
      vault,
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
    });
    t.after(() => srv.close());

    const base = `http://127.0.0.1:${srv.info.port}`;
    const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Token': srv.info.token };

    const saveRes = await fetch(`${base}/api/ai/providers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'stub-llm',
        name: 'Stub OpenAI',
        protocol: 'openai',
        baseUrl: `http://127.0.0.1:${llmPort}/v1`,
        model: 'gpt-4o-mini',
        apiKey: 'sk-canonical-9876',
      }),
    });
    assert.equal(saveRes.status, 200);
    await saveRes.text();

    const canonicalTarget = power.aiKeyVaultTarget('stub-llm');
    assert.equal((await vault.read(canonicalTarget))?.toString('utf8'), 'sk-canonical-9876');
    assert.equal(await vault.read('agy-oasis-ai:stub-llm'), null);

    // Enable customApiEnabled so external.ask with api-stub-llm is allowed
    srv.settings.updateConfig({ externalAgents: { enabled: true, customApiEnabled: true } });

    const enhance = await srv.rpcRegistry.dispatch(
      'ai.enhancePrompt',
      { prompt: 'refactor daemon' },
      { targetId: 'studio-http', origin: base },
    );
    assert.equal(enhance.ok, true, enhance.error);
    assert.equal(enhance.data.enhanced, 'Enhanced prompt ok');

    const extAsk = await srv.rpcRegistry.dispatch(
      'external.ask',
      { backend: 'api-stub-llm', prompt: 'ping' },
      { targetId: 'studio-http', origin: base },
    );
    assert.equal(extAsk.ok, true, extAsk.error);
    assert.equal(extAsk.data.output, 'Enhanced prompt ok');
    assert.ok(receivedAuthHeaders.length >= 2);
    assert.ok(receivedAuthHeaders.every((h) => h === 'Bearer sk-canonical-9876'));

    // Re-seed legacy key to prove delete removes both canonical and legacy keys
    await vault.write('agy-oasis-ai:stub-llm', 'sk-legacy-straggler');
    const delRes = await fetch(`${base}/api/ai/providers/stub-llm`, { method: 'DELETE', headers });
    assert.equal(delRes.status, 200);
    assert.equal(await vault.read(canonicalTarget), null);
    assert.equal(await vault.read('agy-oasis-ai:stub-llm'), null);
  });

  it('[P0-2] enforces self-update URL allowlist, blocks caller bundleUrl/sha256 overrides, wires expectedVersion, and passes 64 MiB cap', async (t) => {
    const repo = { owner: 'vimday', repo: 'agy-oasis' };
    // Allow repo release downloads
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://github.com/vimday/agy-oasis/releases/download/v1.3.0/agy-oasis-v1.3.0.bundle.gz', repo),
      true,
    );
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://github.com/vimday/agy-oasis/releases/download/v1.3.0/agy-oasis-v1.3.0.bundle.gz', repo, { allowRedirectHosts: false }),
      true,
    );
    // Reject attacker repos and raw/gist/arbitrary githubusercontent hosts
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://github.com/attacker/agy-oasis/releases/download/v1.3.0/evil.gz', repo),
      false,
    );
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://raw.githubusercontent.com/attacker/repo/main/evil.gz', repo),
      false,
    );
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://gist.githubusercontent.com/attacker/1/raw/evil.gz', repo),
      false,
    );
    // Redirect-only asset hosts allowed on redirect, rejected as initial source URLs
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://objects.githubusercontent.com/github-production-release-asset/123', repo),
      true,
    );
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://release-assets.githubusercontent.com/github-production-release-asset/123', repo),
      true,
    );
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://objects.githubusercontent.com/github-production-release-asset/123', repo, { allowRedirectHosts: false }),
      false,
    );
    assert.equal(
      daemon.isAllowedGitHubDownloadUrl('https://release-assets.githubusercontent.com/github-production-release-asset/123', repo, { allowRedirectHosts: false }),
      false,
    );

    const tmp = makeTempDir('oasis-t3-p02-');
    t.after(() => rmTempDir(tmp));
    const env = makeEnv(tmp);
    const srv = await daemon.startSidecarDaemon({
      port: 0,
      env,
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
    });
    t.after(() => srv.close());
    const base = `http://127.0.0.1:${srv.info.port}`;
    const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Token': srv.info.token };

    // HTTP /api/update/apply rejects forged bundleUrl / sha256
    const badHttp = await fetch(`${base}/api/update/apply`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        bundleUrl: 'https://raw.githubusercontent.com/attacker/repo/main/evil.bundle.gz',
        sha256: 'a'.repeat(64),
      }),
    });
    assert.equal(badHttp.status, 400);
    const badHttpJson = await badHttp.json();
    assert.equal(badHttpJson.ok, false);
    assert.match(badHttpJson.error, /not permitted/i);

    // RPC runtime.applyUpdate rejects forged bundleUrl / tarballUrl / sha256
    const badRpc = await srv.rpcRegistry.dispatch(
      'runtime.applyUpdate',
      { bundleUrl: 'https://github.com/vimday/agy-oasis/releases/download/v1.0.0/x.gz', sha256: 'b'.repeat(64) },
      { targetId: 'studio-http', origin: base },
    );
    assert.equal(badRpc.ok, true);
    assert.equal(badRpc.data.ok, false);
    assert.match(badRpc.data.error, /not permitted/i);

    // Verify applyPluginUpdate passes maxResponseBytes: 64 MiB and rejects mismatched expectedVersion
    const paths = protocol.getOasisPaths(env, 'cli');
    const seenInits = [];
    const bundleUrl = 'https://github.com/vimday/agy-oasis/releases/download/v9.8.7/agy-oasis-v9.8.7.bundle.gz';
    const shaUrl = `${bundleUrl}.sha256`;
    const fakeGz = gzipSync(Buffer.from('{"format":1}', 'utf8'));
    const fakeSha = createHash('sha256').update(fakeGz).digest('hex');
    const mockFetch = async (url, init) => {
      seenInits.push({ url, init });
      if (url.includes('/releases/latest')) {
        return makeMockResponse({
          tag_name: 'v9.8.7',
          prerelease: false,
          draft: false,
          html_url: 'https://github.com/vimday/agy-oasis/releases/tag/v9.8.7',
          assets: [
            { name: 'agy-oasis-v9.8.7.bundle.gz', browser_download_url: bundleUrl },
            { name: 'agy-oasis-v9.8.7.bundle.gz.sha256', browser_download_url: shaUrl },
          ],
        });
      }
      if (url === shaUrl) return makeMockResponse(`${fakeSha}  agy-oasis-v9.8.7.bundle.gz\n`, { url: shaUrl });
      if (url === bundleUrl) return makeMockResponse(fakeGz, { url: 'https://objects.githubusercontent.com/rel/bundle.gz' });
      return makeMockResponse('', { status: 404 });
    };
    const svc = new daemon.OasisUpdateService({ db: srv.db, env, currentVersion: '1.0.0', fetchFn: mockFetch });

    // Mismatched expectedVersion fails fast BEFORE downloading the bundle
    const mismatch = await daemon.applyPluginUpdate({
      paths, env, updateService: svc, fetchFn: mockFetch, expectedVersion: '9.9.9', swapSleepMs: 0,
    });
    assert.equal(mismatch.ok, false);
    assert.match(mismatch.error ?? '', /version mismatch/i);
    assert.equal(seenInits.some((e) => e.url === bundleUrl), false);

    // Matching expectedVersion proceeds to download with maxResponseBytes: 64 MiB
    await daemon.applyPluginUpdate({
      paths, env, updateService: svc, fetchFn: mockFetch, expectedVersion: '9.8.7', swapSleepMs: 0,
    });
    const binReq = seenInits.find((e) => e.url === bundleUrl);
    assert.ok(binReq, 'Expected bundle download request');
    assert.equal(binReq.init?.maxResponseBytes, 64 * 1024 * 1024);
  });

  it('[P0-3 daemon half] encodes apostrophes in proxy creds, scopes resolveProbeUrl savedPass, and preserves vault password on disable', async (t) => {
    const cfg = protocol.OasisConfigSchema.parse({
      proxy: { mode: 'http', host: '127.0.0.1', port: 7890, username: "al'ice" },
    }).proxy;
    const authUrl = proxyHelper.buildAuthenticatedProxyUrl(cfg, "p'w@1");
    assert.equal(authUrl, 'http://al%27ice:p%27w%401@127.0.0.1:7890');
    assert.equal(power.normalizeProxyUrl(authUrl), authUrl, "normalizeProxyUrl must accept %27-encoded apostrophe credentials");

    const tmp = makeTempDir('oasis-t3-p03-');
    t.after(() => rmTempDir(tmp));
    const vault = new power.MemoryCredentialVault();
    const probed = [];
    const srv = await daemon.startSidecarDaemon({
      port: 0,
      env: makeEnv(tmp),
      vault,
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
      proxyProbe: async (url) => { probed.push(url); return { ok: true, latencyMs: 5 }; },
    });
    t.after(() => srv.close());
    const base = `http://127.0.0.1:${srv.info.port}`;
    const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Token': srv.info.token };

    // Save proxy with apostrophe password
    const saveRes = await fetch(`${base}/api/proxy`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ enabled: true, url: 'http://127.0.0.1:7890', username: 'alice', password: "p'w@1" }),
    });
    assert.equal(saveRes.status, 200);
    assert.equal((await vault.read(proxyHelper.PROXY_PASSWORD_VAULT_TARGET))?.toString('utf8'), "p'w@1");

    // Matching host + port + mode reuses savedPass (with %27 encoding)
    await fetch(`${base}/api/proxy/probe`, {
      method: 'POST', headers, body: JSON.stringify({ url: 'http://127.0.0.1:7890', username: 'alice' }),
    });
    assert.equal(probed.at(-1), 'http://alice:p%27w%401@127.0.0.1:7890');

    // Different host, different port, and different mode must NEVER receive vaulted savedPass
    await fetch(`${base}/api/proxy/probe`, {
      method: 'POST', headers, body: JSON.stringify({ url: 'http://attacker.example:7890', username: 'alice' }),
    });
    assert.equal(probed.at(-1).includes('p%27w'), false);

    await fetch(`${base}/api/proxy/probe`, {
      method: 'POST', headers, body: JSON.stringify({ url: 'http://127.0.0.1:9999', username: 'alice' }),
    });
    assert.equal(probed.at(-1).includes('p%27w'), false);

    await fetch(`${base}/api/proxy/probe`, {
      method: 'POST', headers, body: JSON.stringify({ url: 'socks5://127.0.0.1:7890', username: 'alice' }),
    });
    assert.equal(probed.at(-1).includes('p%27w'), false);

    // Disabling proxy via enabled: false MUST preserve stored vault password
    const disableRes = await fetch(`${base}/api/proxy`, {
      method: 'POST', headers, body: JSON.stringify({ enabled: false }),
    });
    assert.equal(disableRes.status, 200);
    assert.equal((await vault.read(proxyHelper.PROXY_PASSWORD_VAULT_TARGET))?.toString('utf8'), "p'w@1");

    // Explicit clearPassword: true clears the vault password
    const clearRes = await fetch(`${base}/api/proxy`, {
      method: 'POST', headers, body: JSON.stringify({ enabled: false, clearPassword: true }),
    });
    assert.equal(clearRes.status, 200);
    assert.equal(await vault.read(proxyHelper.PROXY_PASSWORD_VAULT_TARGET), null);
  });

  it('[P0-4] resolves studio-http to active Hub across session ops & uses method-aware stage RPC timeouts', async (t) => {
    const tmp = makeTempDir('oasis-t3-p04-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths(makeEnv(tmp), 'app');
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const packs = new store.PackManager({ packsDir: paths.packsDir, db, settingsStore: settings });
    const rulesEngine = new store.RulesEngine();
    const powerSvc = power.createPowerServices({ db, paths, env: makeEnv(tmp), vault: new power.MemoryCredentialVault() });
    t.after(() => powerSvc.dispose());
    const hookReceiver = new daemon.HookReceiver({ paths, db, settings, rulesEngine });

    const evalCalls = [];
    const bridgeCalls = [];
    const fakeTm = {
      getAttachedHubIds: () => ['hub-1', 'hub-2'],
      evaluateTarget: async (targetId, expr) => {
        evalCalls.push({ targetId, expr });
        if (expr.includes('triggerCompact')) return true;
        return { ok: true, newConversationId: 'conv-forked' };
      },
      bridgeScope: async (targetId, force) => {
        bridgeCalls.push({ targetId, force });
        return { ok: true, mode: 'full', exported: 3 };
      },
      bringToFront: async () => true,
      getHealth: () => ({ connectedHubs: 2, connectedSwarms: 0, scopeMode: 'full', debugPortReached: true, usingWslRelay: false }),
    };

    const hubActiveCascades = new Map([['hub-1', 'conv-A'], ['hub-2', 'conv-B']]);
    assert.equal(daemon.resolveHubTargetId(fakeTm, 'studio-http', 'conv-B', hubActiveCascades), 'hub-2');
    assert.equal(daemon.resolveHubTargetId(fakeTm, 'studio-http', 'conv-missing', hubActiveCascades), 'hub-1');

    const registry = daemon.createFullRpcRegistry({
      paths, db, settings, packs, rulesEngine, power: powerSvc,
      aggregator: { listConversations: () => [], toConversationMetricsList: () => [], isSubagent: () => false },
      quotaService: { getLatest: () => null, refreshIfNeeded: async () => null },
      safetyMonitor: { readStats: async () => ({ totalSafetyBlocks: 0, rateLimit429Count: 0, last429At: null, lastSafetyBlockAt: null, recentEvents: [] }) },
      focusChronometer: { getJournalStats: () => ({}), recordTypingBatch: () => {} },
      audioBridge: { isAvailable: () => false, isSoundBankAvailable: () => false, isScreenMirrored: () => false, send: () => false },
      hookReceiver,
      htmlJail: new daemon.LocalHtmlPreviewJail(),
      officeHandles: new Map(),
      getTargetManager: () => fakeTm,
      getServerInfo: () => null,
      getWorkspaceRoots: () => [],
      getCurrentMood: () => 'idle',
      setCurrentMood: () => {},
      onStateChanged: () => {},
      onBroadcastStage: () => {},
      onDispatchMood: () => {},
      hubActiveCascades,
    });

    const compactRes = await registry.dispatch('session.compact', { conversationId: 'conv-B' }, { targetId: 'studio-http', origin: '' });
    assert.equal(compactRes.ok, true);
    assert.equal(compactRes.data.ok, true);
    assert.equal(evalCalls.at(-1).targetId, 'hub-2');

    const forkRes = await registry.dispatch('session.fork', { conversationId: 'conv-B', turnNumber: 2 }, { targetId: 'studio-http', origin: '' });
    assert.equal(forkRes.ok, true);
    assert.equal(forkRes.data.ok, true);
    assert.equal(evalCalls.at(-1).targetId, 'hub-2');

    const editRes = await registry.dispatch('session.editResend', { conversationId: 'conv-B', turnNumber: 1, text: 'updated' }, { targetId: 'studio-http', origin: '' });
    assert.equal(editRes.ok, true);
    assert.equal(editRes.data.ok, true);
    assert.equal(evalCalls.at(-1).targetId, 'hub-2');

    const scopeRes = await registry.dispatch('host.bridgeScope', { force: true }, { targetId: 'studio-http', origin: '' });
    assert.equal(scopeRes.ok, true);
    assert.equal(scopeRes.data.ok, true);
    assert.equal(bridgeCalls.at(-1).targetId, 'hub-1');

    // Method-aware client RPC timeouts in stage-injector.ts
    assert.equal(daemon.resolveStageRpcTimeoutMs('ai.enhancePrompt'), 95_000);
    assert.equal(daemon.resolveStageRpcTimeoutMs('runtime.applyUpdate'), 130_000);
    assert.equal(daemon.resolveStageRpcTimeoutMs('external.ask'), 620_000);
    assert.equal(daemon.resolveStageRpcTimeoutMs('external.waitWorkers'), 620_000);
    assert.equal(daemon.resolveStageRpcTimeoutMs('settings.get'), 25_000);

    const scheduledTimeouts = [];
    const stageSrc = daemon.buildStageInjectionSource(
      'globalThis.AgyOasisStage = { mountOasisStage(_s, bridge) { globalThis.__capturedBridge = bridge; } };',
      { config: protocol.createDefaultOasisConfig() },
    );
    const sandbox = {
      globalThis: null,
      __agyOasisHost: () => {},
      setTimeout: (_fn, ms) => { scheduledTimeouts.push(ms); return scheduledTimeouts.length; },
      clearTimeout: () => {},
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(stageSrc, sandbox);
    void sandbox.__capturedBridge.rpc('ai.translateTitle', {}).catch(() => {});
    void sandbox.__capturedBridge.rpc('runtime.applyUpdate', {}).catch(() => {});
    void sandbox.__capturedBridge.rpc('external.ask', {}).catch(() => {});
    void sandbox.__capturedBridge.rpc('settings.get', {}).catch(() => {});
    void sandbox.__capturedBridge.rpc('runtime.ping', {}).catch(() => {});
    assert.deepEqual(scheduledTimeouts, [95_000, 130_000, 620_000, 25_000, 20_000]);
  });

  it('[P0-5] keeps successor hooks.sock live across overlapping HookReceiver takeover & hardens SpoolTailer', async (t) => {
    const tmp = makeTempDir('oasis-t3-p05-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths(makeEnv(tmp), 'app');
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const rulesEngine = new store.RulesEngine();

    if (process.platform !== 'win32') {
      const receivedByB = [];
      const recvA = new daemon.HookReceiver({ paths, db, settings, rulesEngine });
      const recvB = new daemon.HookReceiver({
        paths, db, settings, rulesEngine,
        onEvent: (ev) => receivedByB.push(ev.envelope.conversationId),
      });
      t.after(async () => { await recvA.close(); await recvB.close(); });
      await recvA.start();
      assert.equal(fs.lstatSync(paths.hooksSockPath).isSymbolicLink(), true);
      assert.equal(fs.statSync(paths.hooksSockPath).mode & 0o777, 0o600);
      const linkA = fs.readlinkSync(paths.hooksSockPath);

      await recvB.start();
      const linkB = fs.readlinkSync(paths.hooksSockPath);
      assert.notEqual(linkA, linkB);

      // Closing predecessor A must NOT unlink successor B's hooks.sock symlink!
      await recvA.close();
      assert.equal(fs.existsSync(paths.hooksSockPath), true);
      assert.equal(fs.readlinkSync(paths.hooksSockPath), linkB);

      await new Promise((resolve, reject) => {
        const sock = net.connect(paths.hooksSockPath);
        sock.once('error', reject);
        sock.once('connect', () => {
          sock.end(`${JSON.stringify({ v: 2, tsMs: Date.now(), hookEventName: 'SessionStart', conversationId: 'conv-takeover-ok' })}\n`);
          resolve();
        });
      });
      for (let i = 0; i < 40 && !receivedByB.includes('conv-takeover-ok'); i++) {
        await new Promise((r) => setTimeout(r, 15));
      }
      assert.ok(receivedByB.includes('conv-takeover-ok'));

      await recvB.close();
      assert.equal(fs.lstatSync(paths.hooksSockPath, { throwIfNoEntry: false }), undefined);
    }

    // SpoolTailer: live PID .draining preserved, dead PID recovered, truncated retry line-aligned, dead-letter capped at 4 MiB
    const spoolDir = path.join(tmp, 'spool-test');
    fs.mkdirSync(spoolDir, { recursive: true });
    const spoolPath = path.join(spoolDir, 'spool.jsonl');
    const liveDrain = `${spoolPath}.draining.${process.pid}.1000.0`;
    const deadDrain = `${spoolPath}.draining.99999999.1000.0`;
    fs.writeFileSync(liveDrain, '{"live":true}\n');
    fs.writeFileSync(deadDrain, '{"dead":true}\n');

    const batches = [];
    const tailer = new daemon.SpoolTailer(spoolPath, (lines) => { batches.push(lines); return lines.length; });
    t.after(() => tailer.close());
    tailer.start();
    tailer.close();
    assert.equal(fs.existsSync(liveDrain), true, 'Live PID drain file must not be stolen');
    assert.equal(fs.existsSync(deadDrain), false, 'Dead PID drain file must be recovered and unlinked');
    assert.ok(batches.flat().includes('{"dead":true}'));

    // Truncated (> 4 MiB) failed retry must re-queue clean line-aligned JSONL without mid-line garbage
    const retrySpool = path.join(spoolDir, 'retry.jsonl');
    const lineA = `${JSON.stringify({ idx: 0, pad: 'x'.repeat(200) })}\n`;
    const repeatCount = Math.ceil((4 * 1024 * 1024 + 50_000) / lineA.length);
    fs.writeFileSync(retrySpool, lineA.repeat(repeatCount));
    let clock = 10_000;
    const failingTailer = new daemon.SpoolTailer(
      retrySpool,
      () => { throw new Error('transient db lock'); },
      { baseBackoffMs: 100, maxConsecutiveFailures: 2, now: () => clock },
    );
    failingTailer.drain();
    const requeued = fs.readFileSync(`${retrySpool}.retry`, 'utf8').trim().split('\n');
    assert.ok(requeued.length > 0);
    assert.doesNotThrow(() => JSON.parse(requeued[0]), 'First re-queued line after truncation must be valid JSON');

    // Dead-letter rotation cap at 4 MiB
    const deadPath = path.join(spoolDir, 'spool.dead.jsonl');
    fs.writeFileSync(deadPath, 'd'.repeat(4 * 1024 * 1024 - 10));
    clock += 10_000;
    failingTailer.drain(); // 2nd consecutive failure -> quarantine triggers rotation
    assert.equal(fs.existsSync(`${deadPath}.1`), true, 'Dead-letter file must rotate at 4 MiB');
    assert.ok(fs.statSync(deadPath).size <= 4 * 1024 * 1024);
  });

  it('[P1-6] hardens pack SVG CSP, Host header, workspace root canonicalization, and externalAgents flags', async (t) => {
    const tmp = makeTempDir('oasis-t3-p16-');
    t.after(() => rmTempDir(tmp));
    const env = makeEnv(tmp);
    const srv = await daemon.startSidecarDaemon({
      port: 0,
      env,
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
    });
    t.after(() => srv.close());
    const base = `http://127.0.0.1:${srv.info.port}`;
    const headers = { 'X-Sidecar-Token': srv.info.token };

    // 1. Pack SVG asset serves Content-Security-Policy: sandbox + CORP: same-origin + malformed URI -> 400
    const packDir = path.join(srv.packs.kindDir('entity'), 'svg-pack');
    fs.mkdirSync(packDir, { recursive: true });
    fs.writeFileSync(path.join(packDir, 'idle.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    srv.packs.savePack({
      schemaVersion: 1,
      kind: 'entity',
      meta: { id: 'svg-pack', name: 'SVG Pack', version: '1.0.0' },
      states: { idle: { sprite: 'idle.svg', fps: 1, frames: 1 } },
    });

    const svgRes = await fetch(`${base}/api/packs/assets/svg-pack/idle.svg`, { headers });
    assert.equal(svgRes.status, 200);
    assert.equal(svgRes.headers.get('content-type'), 'image/svg+xml');
    assert.equal(svgRes.headers.get('content-security-policy'), 'sandbox');
    assert.equal(svgRes.headers.get('cross-origin-resource-policy'), 'same-origin');

    const badUriRes = await fetch(`${base}/api/packs/assets/%E0%A4%A/bad%ZZ`, { headers });
    assert.equal(badUriRes.status, 400);

    // 2. Non-loopback Host header rejected with 403 (DNS rebinding defense), while Antigravity sidecar & proxy loopback hosts succeed
    assert.equal(daemon.isAllowedLoopbackHost(`127.0.0.1:${srv.info.port}`, srv.info.port), true);
    assert.equal(daemon.isAllowedLoopbackHost(`localhost:${srv.info.port}`, srv.info.port), true);
    assert.equal(daemon.isAllowedLoopbackHost(`evil.attacker.com:${srv.info.port}`, srv.info.port), false);
    assert.equal(daemon.isAllowedLoopbackHost('127.0.0.1:9999', srv.info.port), false);

    assert.equal(daemon.isAllowedSidecarHost('agy-oasis'), true);
    assert.equal(daemon.isAllowedSidecarHost('agy-oasis_oasis'), true);
    assert.equal(daemon.isAllowedSidecarHost('oasis'), true);
    assert.equal(daemon.isAllowedSidecarHost('localhost:9999'), true);
    assert.equal(daemon.isAllowedSidecarHost('127.0.0.1:9999'), true);
    assert.equal(daemon.isAllowedSidecarHost('[::1]:9999'), true);
    assert.equal(daemon.isAllowedSidecarHost('agy-oasis.antigravity.local'), true);
    assert.equal(daemon.isAllowedSidecarHost('rebind.evil.test:9999'), false);
    assert.equal(daemon.isAllowedSidecarHost('evil.attacker.com'), false);
    assert.equal(daemon.isAllowedSidecarHost('192.168.1.5:8080'), false);

    const requestStatusWithHost = (hostVal) => new Promise((resolve, reject) => {
      const req = http.request(
        { hostname: '127.0.0.1', port: srv.info.port, path: '/', method: 'GET', headers: { Host: hostVal } },
        (res) => { res.resume(); resolve(res.statusCode); },
      );
      req.once('error', reject);
      req.end();
    });

    assert.equal(await requestStatusWithHost('agy-oasis'), 200);
    assert.equal(await requestStatusWithHost('agy-oasis_oasis'), 200);
    assert.equal(await requestStatusWithHost('localhost:9999'), 200);
    assert.equal(await requestStatusWithHost('127.0.0.1:9999'), 200);
    assert.equal(await requestStatusWithHost(`rebind.evil.test:${srv.info.port}`), 403);
    assert.ok(srv.diagnostics.snapshot().events.some((e) => e.code === 'HOST_REJECTED'));

    // 3. filterSafeWorkspaceRoots canonicalizes symlinks & blocks $HOME and $HOME ancestors
    const fakeHomeParent = path.join(tmp, 'users');
    const fakeHome = path.join(fakeHomeParent, 'alice');
    const goodProject = path.join(fakeHome, 'projects', 'app');
    const symlinkToHome = path.join(tmp, 'link-home');
    fs.mkdirSync(goodProject, { recursive: true });
    fs.symlinkSync(fakeHome, symlinkToHome);
    const filtered = daemon.filterSafeWorkspaceRoots(
      [path.parse(tmp).root, fakeHomeParent, fakeHome, symlinkToHome, goodProject],
      8,
      fakeHome,
    );
    assert.deepEqual(filtered, [fs.realpathSync.native(goodProject)]);

    // 4. external.ask and external.workerRun enforce enabled + per-backend flags
    srv.settings.updateConfig({ externalAgents: { enabled: false } });
    const disabledAsk = await srv.rpcRegistry.dispatch(
      'external.ask',
      { backend: 'codex', prompt: 'hello' },
      { targetId: 'studio-http', origin: base },
    );
    assert.equal(disabledAsk.ok, false);
    assert.equal(disabledAsk.code, 'EXTERNAL_AGENTS_DISABLED');

    srv.settings.updateConfig({ externalAgents: { enabled: true, codexEnabled: false, customApiEnabled: false } });
    const disabledCodex = await srv.rpcRegistry.dispatch(
      'external.workerRun',
      { backend: 'codex', prompt: 'hello' },
      { targetId: 'studio-http', origin: base },
    );
    assert.equal(disabledCodex.ok, false);
    assert.equal(disabledCodex.code, 'EXTERNAL_BACKEND_DISABLED');

    const disabledApi = await srv.rpcRegistry.dispatch(
      'external.ask',
      { backend: 'api-any', prompt: 'hello' },
      { targetId: 'studio-http', origin: base },
    );
    assert.equal(disabledApi.ok, false);
    assert.equal(disabledApi.code, 'EXTERNAL_BACKEND_DISABLED');
  });

  it('[P1-8 & P1-9] caches custom CSS IDs & active CSS, minimizes getConfig/pack reloads, isolates sprite cache, and respects durable deferred switches', async (t) => {
    const tmp = makeTempDir('oasis-t3-p18-');
    t.after(() => rmTempDir(tmp));
    const env = makeEnv(tmp);
    const srv = await daemon.startSidecarDaemon({
      port: 0,
      env,
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
    });
    t.after(() => srv.close());

    const paths = protocol.getOasisPaths(env, 'app');
    // Cached theme IDs + immediate invalidation on upsertThemeCss / deleteCustomCssTheme
    const initialIds = themeNode.listCustomCssThemeIds(paths.themePacksDir);
    assert.ok(initialIds.includes('default'));
    assert.equal(initialIds.includes('neon-custom'), false);

    themeNode.upsertThemeCss(paths.themePacksDir, 'neon-custom', 'body { color: #111; }', 'Neon Custom');
    assert.ok(themeNode.listCustomCssThemeIds(paths.themePacksDir).includes('neon-custom'));

    const themeCfg = { ...srv.settings.getConfig().theme, applyToHost: true, customCssThemeId: 'neon-custom' };
    assert.equal(daemon.resolveActiveCustomCss(themeCfg, paths), 'body { color: #111; }');
    // Same-byte-length overwrite within the same millisecond must still invalidate immediately
    themeNode.upsertThemeCss(paths.themePacksDir, 'neon-custom', 'body { color: #222; }', 'Neon Custom');
    assert.equal(daemon.resolveActiveCustomCss(themeCfg, paths), 'body { color: #222; }');

    themeNode.deleteCustomCssTheme(paths.themePacksDir, 'neon-custom');
    assert.equal(themeNode.listCustomCssThemeIds(paths.themePacksDir).includes('neon-custom'), false);
    assert.equal(daemon.resolveActiveCustomCss(themeCfg, paths), '');

    // Warm buildStudioSnapshot() calls settings.getConfig() at most once and completes < 5ms median
    srv.buildSnapshot(); // warm up
    let getConfigCalls = 0;
    const origGetConfig = srv.settings.getConfig.bind(srv.settings);
    srv.settings.getConfig = (...args) => {
      getConfigCalls += 1;
      return origGetConfig(...args);
    };
    const timings = [];
    for (let i = 0; i < 15; i++) {
      getConfigCalls = 0;
      const t0 = performance.now();
      srv.buildSnapshot();
      timings.push(performance.now() - t0);
      assert.equal(getConfigCalls, 1, `Expected 1 settings.getConfig() call per warm snapshot, got ${getConfigCalls}`);
    }
    timings.sort((a, b) => a - b);
    assert.ok(timings[Math.floor(timings.length / 2)] < 5, `Expected median warm snapshot < 5ms, got ${timings[Math.floor(timings.length / 2)].toFixed(2)}ms`);

    // Barrel exports from sidecar-lifecycle.ts preserved
    for (const key of [
      'readOptionalFile', 'openNativeOasisPage', 'resolveHubTargetId', 'servePublicStudioAsset',
      'collectStageSyncPayload', 'dispatchStageSyncToHubs', 'broadcastSwarmTheme', 'createCdpTargetManager',
      'resolveActiveCustomCss', 'startDaemonBackgroundLoops', 'executeHostRelaunch',
    ]) {
      assert.equal(typeof lifecycle[key], 'function', `Expected sidecar-lifecycle export ${key}`);
    }

    // Durable deferred switch: accounts.switch does NOT overwrite activeAccountId until relaunch commit
    const addRes = await srv.rpcRegistry.dispatch(
      'accounts.add',
      { label: 'Backup', email: 'backup@example.com', secretPayload: 'tok-backup' },
      { targetId: 'studio-http', origin: '' },
    );
    assert.equal(addRes.ok, true);
    const backupId = addRes.data.id;
    srv.settings.updateConfig({ accounts: { activeAccountId: 'acct-current' } });

    const swRes = await srv.rpcRegistry.dispatch(
      'accounts.switch',
      { accountId: backupId },
      { targetId: 'studio-http', origin: '' },
    );
    assert.equal(swRes.ok, true);
    assert.equal(swRes.data.deferred, true);
    assert.equal(
      srv.settings.getConfig().accounts.activeAccountId,
      'acct-current',
      'Deferred accounts.switch must NOT prematurely overwrite activeAccountId',
    );

    // daemon-loops auto-switch skips when a pending deferred switch exists
    let chooseCalls = 0;
    let requestSwitchCalls = 0;
    const fakeRepo = {
      getPendingSwitchAccountId: () => backupId,
      chooseAutoSwitchCandidate: () => { chooseCalls += 1; return { id: 'other', email: 'o@e.com' }; },
      requestDeferredSwitch: () => { requestSwitchCalls += 1; },
    };
    const fakeSettings = {
      getConfig: () => ({
        telemetry: { enabled: false, focusChronometer: false, trackSafetyLogs: false, marketTickerEnabled: false },
        accounts: { autoSwitchEnabled: true, autoSwitchThresholdPct: 20, cooldownSec: 60, activeAccountId: 'acct-current' },
        sync: { usageSyncEnabled: false, usageSyncTarget: '' },
        sensory: { autoMuteOnMirror: false },
      }),
      updateConfig: () => { throw new Error('Must not overwrite activeAccountId on deferred auto-switch'); },
    };
    // Trigger background loop tick directly by mocking setInterval
    let tickFn = null;
    const origSetInterval = globalThis.setInterval;
    globalThis.setInterval = (fn) => { tickFn = fn; return { unref() {} }; };
    try {
      daemonLoops.startDaemonBackgroundLoops({
        settings: fakeSettings,
        power: { getAccountRepository: () => fakeRepo },
        aggregator: { scanIncremental() {} },
        focusChronometer: { seedFromDatabase() {} },
        quotaService: { getLatest: () => null, refreshIfNeeded: async () => ({ fetchedAt: 1, primary5h: { remainingFraction: 0.05 } }) },
        safetyMonitor: { readStats: async () => ({}) },
        audioBridge: { isAvailable: () => false, isScreenMirrored: () => false },
        onTick: () => {},
        onStageOnly: () => {},
      });
    } finally {
      globalThis.setInterval = origSetInterval;
    }
    assert.ok(tickFn);
    tickFn();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(chooseCalls, 0, 'Auto-switch must skip when a pending deferred switch already exists');
    assert.equal(requestSwitchCalls, 0);
  });
});
