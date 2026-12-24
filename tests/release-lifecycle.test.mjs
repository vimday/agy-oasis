import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setImmediate as tick } from 'node:timers/promises';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const bootstrap = await loadWorkspaceModule('daemon', 'host-bootstrap');
const owner = await loadWorkspaceModule('daemon', 'server-info');
const lifecycle = await loadWorkspaceModule('daemon', 'sidecar-lifecycle');
const { getOasisPaths } = await loadWorkspaceModule('protocol');

test('desktop startup requires explicit permission to restart the host, honors persisted opt-in, and the existing opt-out wins', () => {
  assert.equal(bootstrap.hostAutoRelaunchEnabled({}), false);
  assert.equal(bootstrap.hostAutoRelaunchEnabled({ AGY_OASIS_NO_AUTO_RELAUNCH: '0' }), false);
  assert.equal(bootstrap.hostAutoRelaunchEnabled({ AGY_OASIS_AUTO_RELAUNCH: '1' }), true);
  assert.equal(bootstrap.hostAutoRelaunchEnabled({ AGY_OASIS_AUTO_RELAUNCH: '1', AGY_OASIS_NO_AUTO_RELAUNCH: '1' }), false);
  assert.equal(bootstrap.hostAutoRelaunchEnabled({}, true), true);
  assert.equal(bootstrap.hostAutoRelaunchEnabled({ AGY_OASIS_NO_AUTO_RELAUNCH: '1' }, true), false);
});

function ownerFixture(t, kind) {
  const dir = makeTempDir('oasis-test-owner-');
  t.after(() => rmTempDir(dir));
  const paths = getOasisPaths({ HOME: dir, AGY_OASIS_HOME: join(dir, 'local'), PLUGIN_DATA: join(dir, 'plugin') }, 'app');
  const pid = 8675309;
  const calls = [], signals = [];
  t.mock.method(process, 'kill', (id, signal) => {
    assert.equal(id, pid);
    if (signal !== 0) signals.push(signal);
    return true;
  });
  t.mock.method(http, 'request', (opts) => {
    calls.push(opts.path);
    const req = new EventEmitter();
    req.end = () => req.emit('error', new Error('unavailable'));
    return req;
  });
  owner.writeServerInfo(paths, {
    port: 51321, owner: kind, pid, version: '1.0.0', token: 'fixture-local-test',
    startedAt: '2026-11-08T00:00:00.000Z',
  });
  return { paths, calls, signals };
}

test('sidecar takeover leaves CLI-owned sessions alone', async (t) => {
  const { paths, calls, signals } = ownerFixture(t, 'cli');
  await owner.evictPreviousSidecar(paths);
  assert.deepEqual(calls, []);
  assert.deepEqual(signals, []);
  assert.equal(owner.isCurrentServerOwner(paths), true);
});

test('a failed graceful shutdown never sends termination signals to a recorded PID', async (t) => {
  const { paths, calls, signals } = ownerFixture(t, 'sidecar');
  await owner.evictPreviousSidecar(paths);
  assert.deepEqual(calls, ['/api/shutdown']);
  assert.deepEqual(signals, []);
});

function background(t) {
  const probe = Promise.withResolvers();
  let closing = false;
  const updates = [];
  const settings = {
    getConfig: () => ({ sensory: { nativeAudioBridge: false } }),
    updateConfig: (patch) => updates.push(patch),
  };
  const timer = lifecycle.startDaemonBackgroundLoops({
    settings,
    isClosing: () => closing,
    audioBridge: {
      isAvailable: () => true, isScreenMirrored: () => false, probe: () => probe.promise,
      setEnabled: () => updates.push('enabled'),
    },
    onTick: () => updates.push('refresh'),
  });
  t.after(() => clearInterval(timer));
  return { updates, probe, stop() { closing = true; clearInterval(timer); } };
}

test('sound-bank detection refreshes capabilities without enabling audio or writing user settings', async (t) => {
  const { updates, probe } = background(t);
  probe.resolve({ ok: true, soundBankAvailable: true });
  await tick();
  assert.deepEqual(updates, ['refresh']);
});

test('late audio probes do not restart work or write after shutdown', async (t) => {
  const { updates, stop, probe } = background(t);
  stop();
  probe.resolve({ ok: true, soundBankAvailable: true });
  await tick();
  assert.deepEqual(updates, []);
});

async function isolatedDaemon(t, overrides = {}) {
  const { startSidecarDaemon } = await loadWorkspaceModule('daemon', 'sidecar-server');
  const dir = makeTempDir('oasis-test-closing-');
  const preloadDir = join(dir, 'lib', 'node_modules', 'sidecar_sdk');
  mkdirSync(preloadDir, { recursive: true });
  writeFileSync(join(preloadDir, 'preload.js'), '/* local fixture */');
  const env = {
    HOME: dir, USERPROFILE: dir, AGY_OASIS_HOME: join(dir, 'local'), PLUGIN_DATA: join(dir, 'plugin'),
    AGY_APP_HOME: join(dir, 'app'), AGY_CLI_HOME: join(dir, 'cli'), ANTIGRAVITY_APP_DATA_DIR: dir,
    AGY_OASIS_VAULT: 'memory', AGY_OASIS_SKIP_QUOTA_EXEC: '1',
  };
  t.after(() => rmTempDir(dir));
  // Stub the HTTP listener before startup. No live host, external commands or sockets.
  t.mock.method(http.Server.prototype, 'listen', function (_port, _host, done) {
    this.address = () => ({ port: 51721 });
    queueMicrotask(done);
    return this;
  });
  const app = await startSidecarDaemon({
    env, enableCdp: false, enableUdp: false, enableTelemetryScan: false, enableBackgroundTimers: false, ...overrides,
  });
  return { app, paths: getOasisPaths(env, 'app') };
}

test('concurrent daemon close calls wait for one teardown and never remove a newer registration', async (t) => {
  const { app, paths } = await isolatedDaemon(t);
  const gate = Promise.withResolvers();
  const originalClose = app.hookReceiver.close.bind(app.hookReceiver);
  const hookClose = t.mock.method(app.hookReceiver, 'close', async () => {
    await gate.promise;
    await originalClose();
  });
  const first = app.close();
  let secondDone = false;
  const second = app.close().then(() => { secondDone = true; });
  await tick();
  const returnedTooEarly = secondDone;
  const replacement = owner.writeServerInfo(paths, { ...app.info, port: app.info.port + 1 });
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(returnedTooEarly, false);
  assert.equal(hookClose.mock.callCount(), 1);
  assert.ok(existsSync(paths.serverInfoPath));
  assert.deepEqual(JSON.parse(readFileSync(paths.serverInfoPath, 'utf8')), replacement);
});

test('a stopping receiver leaves a successor’s UDP port file intact', async (t) => {
  const { app, paths } = await isolatedDaemon(t);
  const file = join(paths.oasisHome, 'udp.port');
  const receiver = app.hookReceiver;
  receiver.writeUdpPortFile(53010);
  receiver.boundUdpPort = 53010;
  writeFileSync(file, '53011\n');
  await app.close();
  assert.equal(readFileSync(file, 'utf8').trim(), '53011');
  assert.equal(existsSync(paths.serverInfoPath), false);
});

test('a failed registration closes the HTTP listener instead of leaking a partially started Sidecar', async (t) => {
  const close = t.mock.method(http.Server.prototype, 'close');
  await assert.rejects(isolatedDaemon(t, { token: 'too-short' }), (err) => err.name === 'ZodError');
  assert.equal(close.mock.callCount(), 1);
});

test('normal shutdown gives active requests time to finish and closes the database', async (t) => {
  const { app } = await isolatedDaemon(t);
  const drained = Promise.withResolvers();
  const closeAll = t.mock.method(app.server, 'closeAllConnections');
  t.mock.method(app.server, 'close', (done) => { void drained.promise.then(done); });
  const closed = app.close();
  await tick();
  assert.equal(closeAll.mock.callCount(), 0);
  assert.doesNotThrow(() => app.db.getSettingJson('test'));
  drained.resolve();
  await closed;
  assert.equal(closeAll.mock.callCount(), 0);
  assert.throws(() => app.db.getSettingJson('test'));
});

test('autoRelaunchHost persists via /api/settings, projects to health snapshot, and respects 300s cold-start + lastReadyAt + hasDebugArg guards', async (t) => {
  const { app, paths } = await isolatedDaemon(t);
  t.after(async () => { await app.close(); });
  assert.equal(app.buildSnapshot().health.autoRelaunchHost, false);

  const req = Readable.from([Buffer.from(JSON.stringify({ autoRelaunchHost: true }))]);
  Object.assign(req, {
    method: 'POST',
    url: '/api/settings',
    headers: { 'content-type': 'application/json', 'x-sidecar-token': app.info.token },
    socket: { remoteAddress: '127.0.0.1' },
  });
  let statusCode = 0;
  let bodyText = '';
  const done = Promise.withResolvers();
  const res = {
    writeHead(code) { statusCode = code; return this; },
    setHeader() {},
    end(chunk = '') { bodyText += String(chunk); done.resolve(); },
  };
  app.server.emit('request', req, res);
  await done.promise;
  assert.equal(statusCode, 200, bodyText);
  assert.equal(app.settings.getConfig().updates.autoRelaunchHost, true);
  assert.equal(app.buildSnapshot().health.autoRelaunchHost, true);

  const relaunches = [];
  const fakePower = { vault: { read: async () => '' } };
  // Host already launched with --remote-debugging-port must NOT trigger a redundant restart
  bootstrap.scheduleHostColdStartBootstrap({
    paths, settings: app.settings, power: fakePower, env: {},
    getTargetManager: () => null, diagnostics: app.diagnostics, isClosing: () => false,
    delayMs: 10,
    detectHostFn: () => ({ appPath: '/Applications/Antigravity.app', ageSec: 12, hasDebugArg: true }),
    relaunchFn: (o) => { relaunches.push(o); return { scheduled: true, reason: 'test', command: '' }; },
  });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(relaunches.length, 0);

  // Slow post-upgrade cold start (180s <= 300s) missing CDP IS promoted
  bootstrap.scheduleHostColdStartBootstrap({
    paths, settings: app.settings, power: fakePower, env: {},
    getTargetManager: () => null, diagnostics: app.diagnostics, isClosing: () => false,
    delayMs: 10,
    detectHostFn: () => ({ appPath: '/Applications/Antigravity.app', ageSec: 180, hasDebugArg: false }),
    relaunchFn: (o) => { relaunches.push(o); return { scheduled: true, reason: 'restarted-macos', command: '' }; },
  });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(relaunches.length, 1);
  assert.equal(relaunches[0].restartExisting, true);
  assert.equal(relaunches[0].appPath, '/Applications/Antigravity.app');

  // Active host (>300s) is NEVER interrupted
  bootstrap.scheduleHostColdStartBootstrap({
    paths, settings: app.settings, power: fakePower, env: {},
    getTargetManager: () => null, diagnostics: app.diagnostics, isClosing: () => false,
    delayMs: 10,
    detectHostFn: () => ({ appPath: '/Applications/Antigravity.app', ageSec: 420, hasDebugArg: false }),
    relaunchFn: (o) => { relaunches.push(o); return { scheduled: true, reason: 'restarted-macos', command: '' }; },
  });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(relaunches.length, 1);

  // Already-verified host (started before lastReadyAt) is NOT spuriously relaunched when Sidecar restarts mid-session
  bootstrap.markHostBootstrapReady({ paths, settings: app.settings, env: {}, cdpReady: true });
  bootstrap.scheduleHostColdStartBootstrap({
    paths, settings: app.settings, power: fakePower, env: {},
    getTargetManager: () => null, diagnostics: app.diagnostics, isClosing: () => false,
    delayMs: 10,
    detectHostFn: () => ({ appPath: '/Applications/Antigravity.app', ageSec: 120, hasDebugArg: false }),
    relaunchFn: (o) => { relaunches.push(o); return { scheduled: true, reason: 'restarted-macos', command: '' }; },
  });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(relaunches.length, 1);
});

test('detectHostProcessInfo ignores 3-day-old Antigravity Helper (no --type=), picks newest main Antigravity.app, and manualLaunchCommand quotes bypass semicolons', async () => {
  const { manualLaunchCommand } = await loadWorkspaceModule('host-bridge');
  const psCommOut = [
    '43783 03-00:14:32 /Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper',
    '43790 03-00:14:30 /Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper (Renderer).app/Contents/MacOS/Antigravity Helper (Renderer)',
    '49497 01-03:16:15 /Applications/Antigravity.app/Contents/MacOS/Antigravity',
    '52521       01:07 /Applications/Antigravity.app/Contents/MacOS/Antigravity',
  ].join('\n');
  const execCalls = [];
  const detected = bootstrap.detectHostProcessInfo('darwin', (file, args) => {
    execCalls.push([file, ...args]);
    if (args.includes('pid=,etime=,comm=')) return psCommOut;
    if (args.includes('52521')) return '/Applications/Antigravity.app/Contents/MacOS/Antigravity --user-data-dir=/tmp/agy\n';
    if (args.includes('49497')) return '/Applications/Antigravity.app/Contents/MacOS/Antigravity --remote-debugging-port=0\n';
    return '';
  });
  assert.equal(detected.appPath, '/Applications/Antigravity.app');
  assert.equal(detected.ageSec, 67);
  assert.equal(detected.hasDebugArg, false);
  assert.ok(!execCalls.some((c) => c.includes('43783')), 'Must never inspect Antigravity Helper.app PID');

  // Verify POSIX shell quoting & secret masking on manualLaunchCommand
  const macCmd = manualLaunchCommand({
    platform: 'darwin',
    appPath: '/Applications/Antigravity.app',
    proxyUrl: 'http://alice:Sup3rSecret@127.0.0.1:7897',
    proxyBypassList: 'localhost,127.0.0.1,::1',
    disableHttp2: true,
  });
  assert.ok(!macCmd.includes('Sup3rSecret'), 'manualLaunchCommand must mask proxy password');
  assert.ok(macCmd.includes("'/Applications/Antigravity.app'") || macCmd.includes('"/Applications/Antigravity.app"'));
  assert.ok(macCmd.includes("'--proxy-bypass-list=localhost;127.0.0.1;[::1]'"), 'Bypass list semicolons must be single-quoted for zsh/bash');
  assert.ok(macCmd.includes("--env 'HTTPS_PROXY=http://***@127.0.0.1:7897'"));
  assert.ok(macCmd.includes('--env GODEBUG=http2client=0'));
});

test('CLI relaunch auto-on/auto-off/dry-run, doctor recoveryHint, RPC patch, and 13-locale power labels stay consistent', async (t) => {
  const { runCli } = await loadWorkspaceModule('cli');
  const { buildSettingsConfigPatch } = await loadWorkspaceModule('stage-ui', 'modules/stage-rpc-patches');
  const { getPowerDiagLabels } = await loadWorkspaceModule('studio-ui', 'components/power-labels');
  const { scheduleRelaunch } = await loadWorkspaceModule('host-bridge');
  const dir = makeTempDir('oasis-cli-relaunch-');
  t.after(() => rmTempDir(dir));
  const env = {
    ...process.env,
    HOME: dir,
    AGY_OASIS_HOME: join(dir, 'home'),
    PLUGIN_DATA: join(dir, 'plugin'),
    AGY_OASIS_NO_AUTO_RELAUNCH: '',
    AGY_OASIS_AUTO_RELAUNCH: '',
    ANTIGRAVITY_CDP_PORT_FILE: join(dir, 'missing-devtools-port'),
  };
  const capture = async (argv) => {
    let out = '', err = '';
    const code = await runCli(argv, { stdout: (s) => { out += s; }, stderr: (s) => { err += s; }, env });
    return { code, out, err };
  };

  const onRes = await capture(['relaunch', 'auto-on', '--json']);
  assert.equal(onRes.code, 0, onRes.err);
  assert.equal(JSON.parse(onRes.out).autoRelaunchHost, true);

  const docOn = await capture(['doctor', '--json']);
  const docJson = JSON.parse(docOn.out);
  assert.equal(docJson.autoRelaunchHost, true);
  assert.equal(docJson.autoRelaunchSource, 'config');
  assert.ok(String(docJson.recoveryHint ?? '').includes('agy-oasis relaunch'));

  const dryRes = await capture(['relaunch', '--dry-run', '--json']);
  assert.equal(dryRes.code, 0, dryRes.err);
  const dryJson = JSON.parse(dryRes.out);
  assert.equal(dryJson.scheduled, true);
  assert.equal(dryJson.reason, 'dry-run');
  assert.ok(String(dryJson.command).includes('--remote-debugging-port=0'));

  const offRes = await capture(['relaunch', 'auto-off', '--json']);
  assert.equal(offRes.code, 0, offRes.err);
  assert.equal(JSON.parse(offRes.out).autoRelaunchHost, false);

  assert.deepEqual(buildSettingsConfigPatch({ autoRelaunchHost: true }).updates, { autoRelaunchHost: true });

  for (const platform of ['darwin', 'linux', 'win32']) {
    const r = scheduleRelaunch({ dataDir: dir, platform, restartExisting: true, dryRun: true });
    assert.equal(r.scheduled, true);
    assert.ok(r.command.includes('--remote-debugging-port=0'));
  }

  const en = getPowerDiagLabels('en');
  for (const loc of ['zh-CN', 'zh-TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR', 'ru', 'vi', 'th', 'tr']) {
    const cur = getPowerDiagLabels(loc);
    for (const key of ['cdpDetachedTitle', 'cdpDetachedHint', 'proxyPendingHint', 'autoRelaunchTitle', 'autoRelaunchDesc', 'autoRecoverCta']) {
      assert.ok(cur[key] && cur[key] !== en[key], `${loc}.${key} must be localized`);
    }
  }
});
