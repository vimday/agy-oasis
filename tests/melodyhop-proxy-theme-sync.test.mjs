import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [protocol, sensory, power, hostBridge, themeEngine, i18n, stageUi, nativePageState, daemon] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('power-services'),
  loadWorkspaceModule('host-bridge'),
  loadWorkspaceModule('theme-engine'),
  loadWorkspaceModule('i18n'),
  loadWorkspaceModule('stage-ui'),
  loadWorkspaceModule('stage-ui', 'modules/native-page-state'),
  loadWorkspaceModule('daemon'),
]);
const { render, h, OasisApp, createDefaultSnapshot, resolveStudioThemeState } = await loadStudio();

describe('1. Studio defaults and musical visualizers', () => {
  it('starts Studio with silent Band and Clair de Lune selected', () => {
    const cfg = protocol.createDefaultOasisConfig();
    assert.equal(cfg.scene, 'studio');
    assert.equal(cfg.sensory.pianoMode, 'band');
    assert.equal(cfg.sensory.pianoTypingMode, 'melody');
    assert.equal(cfg.sensory.pianoMelodyTrack, 'clair-de-lune');
    assert.equal(cfg.sensory.acousticEngine, 'felt');
    assert.equal(cfg.sensory.muted, true);
    assert.equal(cfg.sensory.autoMuteOnMirror, true);
    assert.equal(sensory.resolveStageTopFootY({ visualizerMode: 'melodyhop', muted: false }), -38);
    assert.equal(i18n.createOasisI18n('en').tOasis('oasis.stage.melodyhop'), 'Melody Hop');
    assert.equal(i18n.createOasisI18n('zh-CN').tOasis('oasis.stage.melodyhop'), '音符漫步');
  });

  it('maps real melody MIDI pitches to calm hops, chords, pointer clicks, AI lanterns, borderless draw & 0fps idle settle', () => {
    const clock = new sensory.OasisMotionClock({ fpsCap: 0 });
    const engine = new sensory.PianoVisualizerEngine(clock, 'test-melodyhop');
    let roundRects = 0;
    let clips = 0;
    const texts = [];
    const ctx = {
      save() {}, restore() {}, scale() {}, setTransform() {}, clearRect() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
      arc() {}, ellipse() {}, stroke() {}, fill() {}, translate() {}, rotate() {},
      roundRect() { roundRects++; }, clip() { clips++; },
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      fillText(t) { texts.push(String(t)); },
    };
    const canvas = {
      width: 0, height: 0, style: {},
      getContext: () => ctx,
      getBoundingClientRect: () => ({ width: 420, height: 30, left: 0, top: 0 }),
      addEventListener() {}, removeEventListener() {},
    };
    engine.attach(canvas);
    engine.updateConfig({ mode: 'melodyhop', isDark: true, accentHex: '#79dfbe', muted: false });
    assert.equal(canvas.style.height, `${sensory.MELODYHOP_HEIGHT}px`, 'Melody Hop uses airy 42px borderless sky');
    assert.equal(clock.isRunning(), false, 'Idle Melody Hop must remain at 0 fps before interaction');

    // Melodic chord step from Chopin Nocturne
    const seq = new sensory.MelodySequencer('nocturne');
    const stepEvt = seq.nextStep(100);
    engine.pulse(stepEvt, 100);
    assert.equal(engine.physics.melodyhop.notesPlayed, 1);
    assert.ok(engine.physics.melodyhop.lastNoteLabel.length >= 2, 'HUD tracks real musical note name');
    assert.ok(engine.physics.melodyhop.stones.length >= 1, 'Keystroke spawns pitch-mapped note stone');
    assert.ok(engine.physics.melodyhop.glyphs.length >= 1, 'Keystroke spawns floating musical glyph');
    assert.ok(engine.physics.melodyhop.speed > 0 && engine.physics.melodyhop.speed < 0.7, 'Slow, relaxed speed');

    // Step physics forward -> hopper rises smoothly
    engine.physics.step(28, 'melodyhop', 128);
    assert.ok(engine.physics.melodyhop.hopY > 0, 'Hopper lifts in gentle parabolic arc');

    // Direct pointer click & drag harp glissando
    const hit = engine.physics.melodyhop.triggerPointer(0.75, 156, false);
    assert.equal(hit.action, 'chime');
    assert.ok(hit.midi >= 62 && hit.midi <= 81);
    const glide = engine.physics.melodyhop.triggerPointer(0.55, 168, true);
    assert.equal(glide.action, 'glide');

    // Spacebar twirl choreography
    engine.pulse({ kind: 'key', special: 'space', xRatio: 0.5, intensity: 0.8 }, 172);
    assert.ok(engine.physics.melodyhop.twirl > 0.5, 'Spacebar triggers playful mid-air twirl');

    // Hook milestone spawns serene AI lantern & clicking directly on it catches a bonus 5th harmony chord
    engine.triggerHookEvent('reading', 'ReadFile', 184);
    const readLantern = engine.physics.melodyhop.stones.find((s) => s.kind === 'lantern' && s.tag === 'READ');
    assert.ok(readLantern);
    const caught = engine.physics.melodyhop.triggerPointer(readLantern.x, 196, false);
    assert.equal(caught.caughtStone, true);
    assert.equal(caught.action, 'catch');
    assert.equal(caught.bonusMidi, Math.min(93, readLantern.midi + 7));
    engine.triggerHookEvent('error', 'ToolFailed', 212);
    assert.ok(engine.physics.melodyhop.stones.some((s) => s.kind === 'lantern' && s.tag === 'FIX'));

    // Playing through an 8-note phrase triggers Phrase Bloom, Harmony Tier, constellation & blooming meadow garden
    for (let k = 0; k < 8; k++) engine.pulse(seq.nextStep(220 + k * 20), 220 + k * 20);
    assert.ok(engine.physics.melodyhop.phrasesCompleted >= 1, '8 notes complete a Musical Phrase');
    assert.ok(engine.physics.melodyhop.harmonyTier >= 1, 'Completing a phrase unlocks Harmony Tier scarf/aura');
    assert.ok(engine.physics.melodyhop.blossoms.length >= 1, 'Phrase Bloom sprouts persistent meadow flowers');
    assert.ok(engine.physics.melodyhop.constellation.length >= 2, 'Recent notes form glowing melody constellation');

    // Borderless draw in both dark & light modes (0 roundRect, 0 clip)
    sensory.drawMelodyHopStage(ctx, 420, sensory.MELODYHOP_HEIGHT, 18, engine.physics.melodyhop, true, '#79dfbe');
    sensory.drawMelodyHopStage(ctx, 420, sensory.MELODYHOP_HEIGHT, 18, engine.physics.melodyhop, false, '#0e7460');
    assert.equal(roundRects, 0, 'Borderless Melody Hop must never call roundRect');
    assert.equal(clips, 0, 'Borderless Melody Hop must never call clip');
    assert.ok(texts.some((t) => t.includes('♪')), 'Micro-HUD renders musical note badge');

    // AI autopilot keeps gentle motion alive, then settles strictly <= 700ms when idle
    engine.updateConfig({ mode: 'melodyhop', isDark: true, accentHex: '#79dfbe', muted: false, aiWorking: true, orbMode: 'working' });
    assert.equal(engine.physics.melodyhop.aiWorking, true);
    const midAi = engine.physics.step(28, 'melodyhop', engine.physics.lastPulseAt + 900);
    assert.equal(midAi.settled, false);

    engine.updateConfig({ mode: 'melodyhop', isDark: true, accentHex: '#79dfbe', muted: false, aiWorking: false, orbMode: 'idle' });
    const t0 = engine.physics.lastPulseAt;
    let settledAt = 0;
    for (let t = t0 + 28; t <= t0 + 1200; t += 28) {
      if (engine.physics.step(28, 'melodyhop', t).settled) { settledAt = t; break; }
    }
    assert.ok(settledAt > t0 && settledAt - t0 <= 700, `Melody Hop must settle <= 700ms (got ${settledAt - t0}ms)`);
    assert.equal(engine.physics.melodyhop.speed, 0);
    assert.equal(engine.physics.melodyhop.hopY, 0);
    assert.ok(engine.physics.melodyhop.notesPlayed >= 8, 'Note count persists across idle rests');
    assert.ok(engine.physics.melodyhop.blossoms.length >= 1, 'Bloomed meadow garden persists at 0 fps rest');

    engine.detach();
    clock.dispose();
  });
});

describe('2. Robust Non-TUN Proxy stack (HTTP forward, probe diagnostics, local port detect, vault auth & relaunch)', () => {
  it('coerces host:port & socks:// inputs, supports wildcard/local bypass, and matches live env specs', () => {
    assert.equal(power.coerceProxyUrlInput('127.0.0.1:7890'), 'http://127.0.0.1:7890');
    assert.equal(power.coerceProxyUrlInput('socks://127.0.0.1:10808'), 'socks5://127.0.0.1:10808');
    assert.equal(power.coerceProxyUrlInput('bad://127.0.0.1:80'), null);
    assert.equal(power.shouldBypassProxy('intranet', 'localhost,<local>'), true);
    assert.equal(power.shouldBypassProxy('192.168.1.42', 'localhost,192.168.*'), true);
    assert.equal(power.shouldBypassProxy('api.example.com', 'localhost,192.168.*'), false);
    assert.equal(power.doesEnvMatchProxySpec({ HTTPS_PROXY: 'http://localhost:7890' }, { mode: 'http', host: '127.0.0.1', port: 7890 }), true);
    assert.equal(power.doesEnvMatchProxySpec({ HTTPS_PROXY: 'http://localhost:7890' }, { mode: 'http', host: '127.0.0.1', port: 7890, disableHttp2: true }), false);
    assert.equal(power.doesEnvMatchProxySpec({ HTTPS_PROXY: 'http://localhost:7890', GODEBUG: 'http2client=0' }, { mode: 'http', host: '127.0.0.1', port: 7890, disableHttp2: true }), true);
    assert.equal(power.doesEnvMatchProxySpec({ HTTPS_PROXY: 'http://127.0.0.1:9999' }, { mode: 'http', host: '127.0.0.1', port: 7890 }), false);
  });

  it('forwards plain HTTP requests via absolute-URI with Proxy-Authorization and diagnoses 407 auth / unreachable ports', async (t) => {
    const received = [];
    const proxyServer = http.createServer((req, res) => {
      received.push({ method: req.method, url: req.url, auth: req.headers['proxy-authorization'] });
      if (req.headers['proxy-authorization'] !== `Basic ${Buffer.from('alice:s3cr3t').toString('base64')}`) {
        res.writeHead(407, { 'Proxy-Authenticate': 'Basic realm="Oasis"' });
        res.end('Auth required');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ proxiedUrl: req.url }));
    });
    await new Promise((r) => proxyServer.listen(0, '127.0.0.1', r));
    t.after(() => new Promise((r) => { proxyServer.closeAllConnections?.(); proxyServer.close(r); }));
    const { port } = proxyServer.address();

    // 1. Plain HTTP through HTTP proxy uses absolute-URI forwarding (NOT CONNECT :80!)
    const fetcher = power.createProxyFetcher({ proxyUrl: `http://alice:s3cr3t@127.0.0.1:${port}` });
    t.after(() => fetcher.destroy());
    const resp = await fetcher('http://example.invalid/hello?x=1');
    assert.equal(resp.status, 200);
    assert.deepEqual(await resp.json(), { proxiedUrl: 'http://example.invalid/hello?x=1' });
    assert.equal(received[0].url, 'http://example.invalid/hello?x=1');

    // 2. probeLocalProxyPorts detects our live loopback server
    const foundPorts = await power.probeLocalProxyPorts({
      ports: [{ port, protocol: 'http', label: 'Test Proxy' }],
      timeoutMs: 250,
    });
    assert.equal(foundPorts.length, 1);
    assert.equal(foundPorts[0].label, 'Test Proxy');
    assert.equal(foundPorts[0].source, 'local-port');

    // 3. probeProxyConnectivity distinguishes 407 auth error vs unreachable closed port vs healthy proxy
    const authFail = await power.probeProxyConnectivity(`http://127.0.0.1:${port}`, { verifyUrl: 'http://example.invalid/check' });
    assert.equal(authFail.ok, false);
    assert.equal(authFail.code, 'PROXY_AUTH_REQUIRED');
    assert.equal(authFail.stage, 'auth');
    assert.equal(authFail.proxyReachable, true);

    const okProbe = await power.probeProxyConnectivity(`http://alice:s3cr3t@127.0.0.1:${port}`, { verifyUrl: 'http://example.invalid/check' });
    assert.equal(okProbe.ok, true);
    assert.equal(okProbe.status, 200);
    assert.equal(okProbe.proxyReachable, true);

    // Closed port check
    const closedSrv = net.createServer();
    await new Promise((r) => closedSrv.listen(0, '127.0.0.1', r));
    const deadPort = closedSrv.address().port;
    await new Promise((r) => closedSrv.close(r));
    const deadProbe = await power.probeProxyConnectivity(`http://127.0.0.1:${deadPort}`);
    assert.equal(deadProbe.ok, false);
    assert.equal(deadProbe.code, 'PROXY_UNREACHABLE');
    assert.equal(deadProbe.stage, 'connect');
    assert.equal(deadProbe.proxyReachable, false);
  });

  it('normalizes socks5h Chromium args, clears disabled proxy env, masks launch command & stores password in vault only', async (t) => {
    const args = hostBridge.buildRelaunchArgs({ proxyUrl: 'socks5h://user:pass@127.0.0.1:10808', proxyBypassList: 'localhost,*.corp', disableHttp2: true });
    assert.ok(args.includes('--proxy-server=socks5://127.0.0.1:10808'));
    assert.ok(args.includes('--disable-quic'), 'Non-TUN proxy disables QUIC/UDP bypass');
    assert.ok(args.some((a) => a.startsWith('--proxy-bypass-list=') && a.includes('[::1]') && a.includes('*.corp')));
    assert.ok(args.includes('--disable-http2'));

    const proxiedEnv = power.buildProxyProcessEnv(
      power.proxySpecFromSettings({ proxyEnabled: true, proxyUrl: 'http://127.0.0.1:7897', proxyForceHttp1: true }),
      { NODE_USE_ENV_PROXY: '0', PLUGIN_DATA: '/tmp/sidecar', PATH: '/usr/bin' },
    );
    assert.equal(proxiedEnv.NODE_USE_ENV_PROXY, '1', 'Host relaunch overrides Sidecar NODE_USE_ENV_PROXY=0');
    assert.equal(proxiedEnv.PLUGIN_DATA, undefined, 'Sidecar internal env vars are stripped from host relaunch');
    assert.equal(proxiedEnv.GRPC_PROXY, 'http://127.0.0.1:7897');
    assert.equal(proxiedEnv.GODEBUG, 'http2client=0');

    const cleared = power.buildProxyProcessEnv(power.proxySpecFromSettings({ proxyEnabled: false }), { HTTPS_PROXY: 'http://old:8080', NODE_USE_ENV_PROXY: '0', PATH: '/usr/bin' }, { clearWhenDisabled: true });
    assert.equal(cleared.HTTPS_PROXY, undefined);
    assert.equal(cleared.NODE_USE_ENV_PROXY, undefined);
    assert.equal(cleared.PATH, '/usr/bin');

    const cmd = power.formatProxyLaunchCommand({ platform: 'darwin', proxyUrl: 'http://alice:secret@127.0.0.1:7890', disableHttp2: true });
    assert.ok(!cmd.includes('secret'), 'Launch command must mask credentials');
    assert.ok(cmd.includes('GODEBUG=http2client=0'));
    assert.match(cmd, /--env '?HTTPS_PROXY=/, 'macOS launch command explicitly injects HTTPS_PROXY via open --env');
    assert.ok(cmd.includes("'--proxy-bypass-list="), 'Bypass list with semicolons is safely shell-quoted');

    // Full daemon test: vault auth storage + draft probe + snapshot fields without leaking password
    const tmp = makeTempDir('oasis-proxy-vault-');
    const env = { ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis'), AGY_OASIS_VAULT: 'memory' };
    const probedUrls = [];
    const srv = await daemon.startSidecarDaemon({
      port: 0, env, enableCdp: false, enableUdp: false, enableTelemetryScan: false, enableBackgroundTimers: false,
      proxyProbe: async (u) => { probedUrls.push(u); return { ok: true, latencyMs: 18 }; },
    });
    t.after(async () => { await srv.close(); rmTempDir(tmp); });
    const base = `http://127.0.0.1:${srv.info.port}`;
    const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Token': srv.info.token };

    // Save authenticated proxy via host:port coercion + separate username/password
    const saveRes = await fetch(`${base}/api/proxy`, {
      method: 'POST', headers,
      body: JSON.stringify({ enabled: true, url: '127.0.0.1:7890', username: 'alice', password: 'vault-only-password', bypassList: 'localhost,*.local', disableHttp2: true }),
    });
    assert.equal(saveRes.status, 200);
    await saveRes.text();
    const snap = srv.buildSnapshot();
    assert.equal(snap.proxy.enabled, true);
    assert.equal(snap.proxy.mode, 'http');
    assert.equal(snap.proxy.username, 'alice');
    assert.equal(snap.proxy.hasPassword, true);
    assert.equal(snap.proxy.daemonProxyActive, true);
    assert.equal(snap.proxy.hostEnvApplied, false);
    assert.equal(snap.proxy.runtimeStatus, 'pending-relaunch');
    assert.ok(snap.proxy.relaunchCommand?.includes('--disable-http2'));
    assert.equal(JSON.stringify(snap).includes('vault-only-password'), false, 'Snapshot must NEVER expose raw proxy password');

    // Probing draft URL reuses vaulted password cleanly when username matches
    const probeRes = await fetch(`${base}/api/proxy/probe`, {
      method: 'POST', headers, body: JSON.stringify({ url: '127.0.0.1:7890' }),
    });
    assert.equal(probeRes.status, 200);
    await probeRes.text();
    assert.equal(probedUrls[0], 'http://alice:vault-only-password@127.0.0.1:7890');

    // Cold-start auto-bootstrap: parses POSIX etime and promotes only newly-launched host (<=45s), never mid-session windows
    assert.equal(daemon.parsePosixEtimeSec('00:05'), 5);
    assert.equal(daemon.parsePosixEtimeSec('02:10'), 130);
    assert.equal(daemon.parsePosixEtimeSec('1-01:02:03'), 90123);

    const relaunchCalls = [];
    const fakePower = { vault: { read: async () => 'vault-only-password' } };
    const paths = protocol.getOasisPaths(env, 'app');
    // Mid-session host (420s old > 300s cold-start ceiling) must NOT be interrupted automatically
    daemon.scheduleHostColdStartBootstrap({
      paths, settings: srv.settings, power: fakePower, env,
      getTargetManager: () => null, diagnostics: srv.diagnostics, isClosing: () => false,
      delayMs: 10, detectHostFn: () => ({ appPath: '/Applications/Antigravity.app', ageSec: 420 }),
      relaunchFn: (o) => { relaunchCalls.push(o); return { scheduled: true, reason: 'test', command: '' }; },
    });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(relaunchCalls.length, 0, 'Mid-session host (>300s) must never be auto-restarted');

    // Cold-start host (4s old) without CDP/proxy IS promoted automatically with saved proxy + vault auth
    daemon.scheduleHostColdStartBootstrap({
      paths, settings: srv.settings, power: fakePower, env,
      getTargetManager: () => null, diagnostics: srv.diagnostics, isClosing: () => false,
      delayMs: 10, detectHostFn: () => ({ appPath: '/Applications/Antigravity.app', ageSec: 4 }),
      relaunchFn: (o) => { relaunchCalls.push(o); return { scheduled: true, reason: 'restarted-macos', command: '' }; },
    });
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(relaunchCalls.length, 1, 'Cold-start host (<=45s) auto-promotes with CDP + proxy');
    assert.equal(relaunchCalls[0].restartExisting, true);
    assert.equal(relaunchCalls[0].proxyUrl, 'http://alice:vault-only-password@127.0.0.1:7890');
    assert.equal(relaunchCalls[0].disableHttp2, true);
  });
});

describe('3. Unified Theme Sync across Host Main Page, Dashboard (/oasis), and Sidecar', () => {
  it('produces identical OKLCH surface/accent/polarity tokens across Host compiler and Studio theme engine', () => {
    const cfg = protocol.OasisConfigSchema.parse({
      theme: {
        applyToHost: true, enabled: true, preset: 'cyberpunk',
        params: { mode: 'dark', baseL: 0.145, stepDeltaL: 0.025, accentHue: 328, accentChroma: 0.20, surfaceHue: 272, surfaceChroma: 0.032, warmth: -0.05, contrast: 1.1 },
      },
    });
    const hostCompiled = themeEngine.compileFromThemeConfig(cfg.theme, { systemMode: 'light' });
    const snapTheme = {
      applyToHost: true, enabled: true, preset: 'cyberpunk', mode: 'dark',
      lightness: 0.145, stepDeltaL: 0.025, hue: 328, chroma: 0.20,
      surfaceHue: 272, surfaceChroma: 0.032, warmth: -0.05, contrast: 1.1,
      radiusScale: 1.0, circadianWarmth: false, customCssTheme: 'default', customCssThemes: ['default'],
    };
    // Even if native host is Light (nativeHostDark=false), Cyberpunk dark theme enforces isDark=true on Dashboard & Sidecar!
    const studioTheme = resolveStudioThemeState(snapTheme, false);
    assert.equal(studioTheme.isDark, true);
    assert.equal(studioTheme.vars['--oasis-rail-bg'], hostCompiled.tokens.surfaces.s0);
    assert.equal(studioTheme.vars['--oasis-s0'], hostCompiled.tokens.surfaces.s1);
    assert.equal(studioTheme.vars['--oasis-s1'], hostCompiled.tokens.surfaces.s2);
    assert.equal(studioTheme.vars['--oasis-accent'], hostCompiled.tokens.accent.primary);
    assert.equal(studioTheme.vars['--oasis-fg'], hostCompiled.tokens.inks.foreground);

    // Opposite direction: native host is Dark, active theme is Latte Light -> Dashboard & Sidecar switch to light!
    const latteSeed = themeEngine.PRESET_SEEDS.latte;
    const latteTheme = resolveStudioThemeState({
      ...snapTheme, preset: 'latte', mode: latteSeed.mode, lightness: latteSeed.baseL,
      stepDeltaL: latteSeed.stepDeltaL, hue: latteSeed.accentHue, chroma: latteSeed.accentChroma,
      surfaceHue: latteSeed.surfaceHue, surfaceChroma: latteSeed.surfaceChroma, warmth: latteSeed.warmth, contrast: latteSeed.contrast,
    }, true);
    assert.equal(latteTheme.isDark, false);
    assert.equal(latteTheme.vars['color-scheme'], 'light');

    // Native-follow mode clears Oasis overrides and mirrors native polarity
    const nativeDark = resolveStudioThemeState({ ...snapTheme, applyToHost: false }, true);
    assert.equal(nativeDark.isDark, true);
    assert.deepEqual(nativeDark.vars, {});
  });

  it('keeps Dashboard (/oasis) and Sidecar styled identically when switching themes, and pushes immediate theme SSE + zero-flash HTML boot', async (t) => {
    const cleanup = installDocument();
    const dashRoot = new TestElement('div');
    const sidecarRoot = new TestElement('div');
    t.after(() => { render(null, sidecarRoot); render(null, dashRoot); cleanup(); });

    const cyberSeed = themeEngine.PRESET_SEEDS.cyberpunk;
    const cyberTokens = themeEngine.generateThemeTokens(cyberSeed);
    const cyberTheme = {
      applyToHost: true, enabled: true, preset: 'cyberpunk', mode: cyberSeed.mode,
      hue: cyberSeed.accentHue, chroma: cyberSeed.accentChroma, lightness: cyberSeed.baseL,
      stepDeltaL: cyberSeed.stepDeltaL, surfaceHue: cyberSeed.surfaceHue, surfaceChroma: cyberSeed.surfaceChroma,
      warmth: cyberSeed.warmth, contrast: cyberSeed.contrast, radiusScale: 1.0, circadianWarmth: false,
      customCssTheme: 'default', customCssThemes: ['default'],
    };
    const snap = createDefaultSnapshot();
    snap.language = 'en';
    snap.hostAppearance = { isDark: false, vars: { '--background': '#ffffff' } };
    snap.theme = cyberTheme;

    // Dashboard (/oasis) mount
    render(h(OasisApp, { layoutMode: 'full', initialSection: 'live', externalSnapshot: snap, transport: {} }), dashRoot);
    const dashShell = dashRoot.by('class', 'oasis-shell');
    assert.equal(dashShell.getAttribute('data-oasis-scheme'), 'dark');
    assert.equal(dashShell.getAttribute('data-oasis-theme'), 'cyberpunk');
    assert.equal(dashShell.getAttribute('data-native'), 'false');

    // Sidecar mount with same snapshot
    render(h(OasisApp, { layoutMode: 'sidecar', initialSection: 'live', externalSnapshot: snap, transport: {} }), sidecarRoot);
    const sidecarShell = sidecarRoot.by('class', 'oasis-shell');
    assert.equal(sidecarShell.getAttribute('data-oasis-scheme'), 'dark');
    assert.equal(sidecarShell.getAttribute('data-oasis-theme'), 'cyberpunk');
    assert.equal(sidecarShell.getAttribute('data-native'), 'false');
    assert.ok(dashShell.style.getPropertyValue('--oasis-s0').startsWith('#'), 'Dashboard shell receives compiled OKLCH s0 color');
    assert.equal(sidecarShell.style.getPropertyValue('--oasis-s0'), dashShell.style.getPropertyValue('--oasis-s0'));
    assert.equal(sidecarShell.style.getPropertyValue('--oasis-accent'), dashShell.style.getPropertyValue('--oasis-accent'));
    assert.equal(sidecarShell.style.getPropertyValue('--oasis-s0'), cyberTokens.surfaces.s1);
    assert.equal(sidecarShell.style.getPropertyValue('--oasis-accent'), cyberTokens.accent.primary);

    // Daemon initial HTML shell reflects active theme immediately (no light/dark boot flash)
    const tmp = makeTempDir('oasis-theme-sync-');
    const env = { ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis'), AGY_OASIS_VAULT: 'memory' };
    const srv = await daemon.startSidecarDaemon({
      port: 0, env, enableCdp: false, enableUdp: false, enableTelemetryScan: false, enableBackgroundTimers: false,
    });
    t.after(async () => { await srv.close(); rmTempDir(tmp); });
    const base = `http://127.0.0.1:${srv.info.port}`;
    const headers = { 'Content-Type': 'application/json', 'X-Sidecar-Token': srv.info.token };

    const themeRes = await fetch(`${base}/api/theme`, {
      method: 'POST', headers, body: JSON.stringify({ preset: 'cyberpunk', mode: 'dark', applyToHost: true, enabled: true }),
    });
    assert.equal(themeRes.status, 200);
    await themeRes.text();
    const htmlRes = await fetch(`${base}/`);
    const html = await htmlRes.text();
    assert.ok(html.includes('data-oasis-scheme="dark"'), 'Sidecar HTML shell must embed active dark scheme');
    assert.ok(html.includes(`--background:${cyberTokens.surfaces.s1}`), 'Sidecar HTML shell must embed authentic Cyberpunk background');

    // Native-page live snapshot projects host theme changes synchronously without waiting for RPC
    const doc = {
      documentElement: new TestElement('html'), body: new TestElement('body'),
      querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, removeEventListener() {},
      createElement: () => ({ setAttribute() {}, textContent: '' }),
    };
    const win = { location: { pathname: '/' }, addEventListener() {}, removeEventListener() {} };
    const rt = new stageUi.StageRuntime({ config: protocol.createDefaultOasisConfig('studio') }, {}, doc, win);
    t.after(() => rt.teardownAll());
    const rCtx = rt.getContext();
    const baseSnap = nativePageState.buildFallbackSnapshot(rCtx);
    const snap1 = nativePageState.resolveNativeSnapshot(rCtx, baseSnap, false, null);
    assert.equal(snap1.theme.applyToHost, false);
    rt.patchConfig({ theme: { preset: 'dracula', applyToHost: true, enabled: true, params: { mode: 'dark' } } });
    const snap2 = nativePageState.resolveNativeSnapshot(rCtx, baseSnap, true, snap1);
    assert.equal(snap2.theme.applyToHost, true);
    assert.equal(snap2.theme.preset, 'dracula');
  });

  it('decouples iridescent perimeter ring from yellow ctx warn, formats exact quota reset windows, renders outline sidebar icon, and drives Shadow Duel (duel) at <=700ms 0-fps settle', () => {
    // 1. Multi-stop iridescent perimeter ring never hijacks to flat yellow at ctx >= 80%
    const stops98 = sensory.resolvePerimeterStops('obsidian', true, 98, '#7898F0', 'working');
    assert.equal(stops98.c1, '#7898F0');
    assert.ok(stops98.c2 && stops98.c3 && stops98.c4, 'Iridescent perimeter ring produces 4 harmonic stops');
    assert.notEqual(stops98.c1.toLowerCase(), '#d69532');
    assert.notEqual(stops98.c2.toLowerCase(), '#ecb962');
    assert.equal(sensory.resolvePerimeterStops('spacewalk', true, 95).c1, '#00BAC9');
    assert.equal(sensory.resolvePerimeterStops('cyberpunk', true, 95).c1, '#FF2A85');

    // 2. Exact compact quota reset duration formatting (e.g. 3.5d / 4.2h / 45m / <1m / fallback)
    const now = Date.UTC(2026, 11, 21, 12, 0, 0);
    assert.equal(stageUi.formatCompactResetWindow(new Date(now + 84 * 3_600_000).toISOString(), '7d', now), '3.5d');
    assert.equal(stageUi.formatCompactResetWindow(new Date(now + 72 * 3_600_000).toISOString(), '7d', now), '3d');
    assert.equal(stageUi.formatCompactResetWindow(new Date(now + 4.2 * 3_600_000).toISOString(), '5h', now), '4.2h');
    assert.equal(stageUi.formatCompactResetWindow(new Date(now + 45 * 60_000).toISOString(), '5h', now), '45m');
    assert.equal(stageUi.formatCompactResetWindow(new Date(now + 12_000).toISOString(), '5h', now), '<1m');
    assert.equal(stageUi.formatCompactResetWindow(new Date(now - 5_000).toISOString(), '5h', now), '0m');
    assert.equal(stageUi.formatCompactResetWindow(null, '7d', now), '7d');

    // 2B. Verify built stage-ui bundle renders Ready Player One OASIS orbital planet sidebar icon, calm visor running beam & icon-only HUD
    const stageBundle = fs.readFileSync(path.join(process.cwd(), 'dist', 'plugin', 'dist', 'stage-ui.js'), 'utf8');
    assert.ok(stageBundle.includes('oasis-nav-icon'), 'Sidebar Oasis entry uses OASIS orbital planet SVG icon');
    assert.ok(stageBundle.includes('oasis-sb-ring') && stageBundle.includes('M19.8 10.2a8 8 0 1 1-4.8-5.6'), 'Sidebar Oasis icon uses minimalist Ready Player One open-cosmos ring');
    assert.ok(stageBundle.includes('oasis-sb-orbit-ring') && stageBundle.includes('oasis-sb-sheen') && stageBundle.includes('oasis-sb-rail'), 'Sidebar Running card includes GPU orbital comet border, visor sheen & energy rail');
    assert.ok(!stageBundle.includes('oasis-nav-orb'), 'Solid blue sidebar dot removed');
    assert.ok(stageBundle.includes('oasis-hud-ico'), 'Footer HUD uses minimalist SVG icons for ctx & cache');
    assert.ok(stageBundle.includes('oasis-qwin'), 'Footer HUD displays exact compact reset duration window');

    // 3. Shadow Brawl (`duel` — 4-fighter 2v2 squad melee) i18n, 6-move choreography, wave parry, clicks, AI sparring, borderless draw & 0-fps settle
    assert.equal(i18n.createOasisI18n('en').tOasis('oasis.stage.duel'), 'Shadow Brawl');
    assert.equal(i18n.createOasisI18n('zh-CN').tOasis('oasis.stage.duel'), '群侠混战');
    assert.equal(i18n.createOasisI18n('en').tOasis('oasis.stage.band'), 'Vibe Band');
    assert.equal(i18n.createOasisI18n('zh-CN').tOasis('oasis.stage.band'), '编程乐队');
    assert.equal(sensory.resolveStageTopFootY({ visualizerMode: 'duel', muted: false }), -38);
    assert.equal(sensory.resolveStageTopFootY({ visualizerMode: 'band', muted: false }), -52);

    const clock = new sensory.OasisMotionClock({ fpsCap: 0 });
    const engine = new sensory.PianoVisualizerEngine(clock, 'test-duel');
    let roundRects = 0;
    let clips = 0;
    const ctx = {
      setTransform() {}, clearRect() {}, scale() {}, save() {}, restore() {},
      translate() {}, rotate() {}, beginPath() {}, closePath() {},
      moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
      roundRect() { roundRects += 1; }, clip() { clips += 1; },
      fill() {}, stroke() {}, fillRect() {}, fillText() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    };
    const canvas = {
      width: 420, height: sensory.DUEL_HEIGHT, style: {},
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 420, height: sensory.DUEL_HEIGHT }),
      addEventListener() {}, removeEventListener() {},
      parentElement: { getBoundingClientRect: () => ({ width: 420, height: sensory.DUEL_HEIGHT }) },
    };
    engine.attach(canvas);
    engine.updateConfig({ mode: 'duel', isDark: true, accentHex: '#7898F0', contextPct: 98, muted: false });

    // Typing triggers varied moves, Space flips, Backspace dodges, Enter/8th triggers CLASH!
    const seenMoves = new Set();
    for (let i = 0; i < 8; i++) {
      engine.pulse({ kind: 'melodyStep', xRatio: 0.2 + i * 0.08, intensity: 0.9, notes: [{ midi: 62 + i * 2, vel: 0.85 }] }, 100 + i * 40);
      if (engine.physics.duel.lastMove) seenMoves.add(engine.physics.duel.lastMove);
    }
    assert.ok(seenMoves.size >= 3, `Expected varied martial-arts moves, saw: ${[...seenMoves].join(',')}`);
    assert.ok(seenMoves.has('clash'), '8th combo hit triggers dramatic 4-fighter mid-air CLASH!');
    assert.equal(engine.physics.duel.fighters.length, 4, 'Shadow Brawl deploys a 4-fighter 2v2 squad');
    assert.equal(new Set(engine.physics.duel.fighters.map((f) => f.weapon)).size, 3, 'Squad wields katana, daggers & spear');

    // Spacebar aerial backflip + Backspace backstep dodge
    engine.pulse({ kind: 'key', special: 'space', intensity: 0.9 }, 460);
    assert.equal(engine.physics.duel.lastMove, 'flip');
    assert.ok(engine.physics.duel.fighters.some((f) => f.flip > 0.5));
    engine.pulse({ kind: 'key', special: 'backspace', intensity: 0.7 }, 500);
    assert.equal(engine.physics.duel.lastMove, 'dodge');

    // Hook event READ emits Qi wave -> stepping deflects it via guard parry!
    engine.triggerHookEvent('reading', 'read_file', 540);
    assert.equal(engine.physics.duel.lastMove, 'wave');
    assert.ok(engine.physics.duel.waves.length >= 1, 'READ hook launches Qi crescent wave');
    let deflected = false;
    for (let t = 568; t <= 840; t += 28) {
      engine.physics.step(28, 'duel', t);
      if (engine.physics.duel.waves.some((w) => w.deflected) || engine.physics.duel.p2.pose === 'guard') deflected = true;
    }
    assert.ok(deflected, 'Opponent cleanly parries & deflects incoming Qi wave');

    // Interactive clicks: left strike, center CLASH!, right counter
    const cLeft = engine.physics.duel.triggerPointer(0.2, 860);
    assert.equal(cLeft.action, 'strike');
    const cMid = engine.physics.duel.triggerPointer(0.5, 890);
    assert.equal(cMid.action, 'clash');
    assert.ok(typeof cMid.bonusMidi === 'number', 'Center clash plays harmonious bonus fifth');
    const cRight = engine.physics.duel.triggerPointer(0.82, 920);
    assert.equal(cRight.action, 'counter');

    // Borderless draw in both dark & light modes (0 roundRect, 0 clip)
    sensory.drawDuelStage(ctx, 420, sensory.DUEL_HEIGHT, 18, engine.physics.duel, true, '#7898F0');
    sensory.drawDuelStage(ctx, 420, sensory.DUEL_HEIGHT, 18, engine.physics.duel, false, '#2D7A5F');
    assert.equal(roundRects, 0);
    assert.equal(clips, 0);

    // AI working sustains calm autonomous sparring, then settles <=700ms when idle
    engine.updateConfig({ mode: 'duel', isDark: true, accentHex: '#7898F0', muted: false, aiWorking: true, orbMode: 'working' });
    assert.equal(engine.physics.duel.aiWorking, true);
    assert.equal(engine.physics.step(28, 'duel', engine.physics.lastPulseAt + 900).settled, false);
    engine.updateConfig({ mode: 'duel', isDark: true, accentHex: '#7898F0', muted: false, aiWorking: false, orbMode: 'idle' });
    let settledAt = -1;
    const baseT = engine.physics.lastPulseAt;
    for (let t = baseT + 28; t <= baseT + 1200; t += 28) {
      if (engine.physics.step(28, 'duel', t).settled) { settledAt = t; break; }
    }
    assert.ok(settledAt > baseT && settledAt - baseT <= 700, `duel must settle <=700ms (got ${settledAt - baseT}ms)`);
    assert.equal(engine.physics.duel.p1.pose, 'ready');
    assert.equal(engine.physics.duel.p2.pose, 'ready');
    assert.ok(engine.physics.duel.hits >= 10, 'Duel hit count persists across idle rests');

    // 4. Vibe Coding Band (`band`): subtle OASIS Matrix code rain, 4 interactive teammates (pass/duet/wave/highfive), calm pacing, borderless draw & <=700ms 0-fps settle
    engine.updateConfig({ mode: 'band', isDark: true, accentHex: '#7898F0', muted: false });
    assert.equal(engine.physics.band.activeCount, 4);
    assert.equal(engine.physics.band.members.length, 10);
    assert.ok(engine.physics.band.rain.length >= 14, 'Band includes subtle OASIS Matrix code rain columns');
    const rainBefore = engine.physics.band.rain[0].y;
    for (let i = 0; i < 8; i++) {
      engine.pulse({ kind: 'melodyStep', xRatio: 0.2 + i * 0.08, intensity: 0.9, notes: [{ midi: 56 + i * 3, vel: 0.85 }] }, 2000 + i * 40);
      engine.physics.step(28, 'band', 2000 + i * 40 + 16);
    }
    assert.notEqual(engine.physics.band.rain[0].y, rainBefore, 'Active typing smoothly drifts OASIS code rain');
    assert.equal(engine.physics.band.encoreFlash, 0, '8 keystrokes stay calm without premature flashy encore explosion');
    assert.notEqual(engine.physics.band.interaction.kind, 'none', 'Crew members interact playfully (pass/duet/wave/highfive) during normal groove');
    engine.pulse({ kind: 'key', special: 'enter', intensity: 0.9 }, 2340);
    assert.ok(engine.physics.band.encoreFlash > 0.5, 'Enter/Send triggers gentle celebratory encore & high-five');
    assert.equal(engine.physics.band.interaction.kind, 'highfive', 'Celebration slides adjacent crewmates into a high-five');
    engine.pulse({ kind: 'key', special: 'space', intensity: 0.9 }, 2360);
    assert.equal(engine.physics.band.soloIdx, 3, 'Spacebar spotlights Drummer crash cymbal');
    const soloKeys = engine.physics.band.triggerPointer(0.18, 2400);
    assert.equal(soloKeys.role, 'keys');
    const soloGuitar = engine.physics.band.triggerPointer(0.38, 2440);
    assert.equal(soloGuitar.role, 'guitar');
    const soloBass = engine.physics.band.triggerPointer(0.56, 2480);
    assert.equal(soloBass.role, 'bass');
    const soloDrums = engine.physics.band.triggerPointer(0.76, 2520);
    assert.equal(soloDrums.role, 'drums');
    engine.triggerHookEvent('reading', 'read_file', 2560);
    assert.equal(engine.physics.band.soloIdx, 1, 'READ hook spotlights Lead Guitar');
    const xKeysBeforeSwap = engine.physics.band.members[0].x;
    const xDrumsBeforeSwap = engine.physics.band.members[3].x;
    engine.updateConfig({ mode: 'band', isDark: true, accentHex: '#7898F0', muted: false, locale: 'en' });
    engine.physics.band.triggerSwap(0, 3);
    assert.equal(engine.physics.band.interaction.kind, 'swap', 'Crew members can swap stage positions');
    assert.equal(engine.physics.band.members[0].x, xDrumsBeforeSwap, 'KEYS moved into DRUMS station');
    assert.equal(engine.physics.band.members[3].x, xKeysBeforeSwap, 'DRUMS moved into KEYS station');
    assert.ok(engine.physics.band.bubbles.length >= 2 && !/[\u4e00-\u9fff]/.test(engine.physics.band.bubbles[0].text + engine.physics.band.bubbles[1].text), 'English locale emits English dev/language/LLM banter');
    engine.updateConfig({ mode: 'band', isDark: true, accentHex: '#7898F0', muted: false, locale: 'zh-CN' });
    engine.physics.band.triggerSwap(0, 3);
    assert.ok(engine.physics.band.bubbles.length >= 2 && /[\u4e00-\u9fff]/.test(engine.physics.band.bubbles[0].text + engine.physics.band.bubbles[1].text), 'Chinese locale emits Chinese dev/language/LLM banter');
    sensory.drawBandStage(ctx, 420, sensory.BAND_HEIGHT, 18, engine.physics.band, true, '#7898F0');
    sensory.drawBandStage(ctx, 420, sensory.BAND_HEIGHT, 18, engine.physics.band, false, '#2D7A5F');
    assert.equal(roundRects, 0);
    assert.equal(clips, 0);
    engine.updateConfig({ mode: 'band', isDark: true, accentHex: '#7898F0', muted: false, aiWorking: true, orbMode: 'working' });
    assert.equal(engine.physics.step(28, 'band', engine.physics.lastPulseAt + 900).settled, false);
    engine.updateConfig({ mode: 'band', isDark: true, accentHex: '#7898F0', muted: false, aiWorking: false, orbMode: 'idle' });
    let bandSettledAt = -1;
    const bandBase = engine.physics.lastPulseAt;
    for (let t = bandBase + 28; t <= bandBase + 1200; t += 28) {
      if (engine.physics.step(28, 'band', t).settled) { bandSettledAt = t; break; }
    }
    assert.ok(bandSettledAt > bandBase && bandSettledAt - bandBase <= 700, `band must settle <=700ms (got ${bandSettledAt - bandBase}ms)`);
    assert.equal(engine.physics.band.energy, 0);
    assert.ok(engine.physics.band.beats >= 8, 'Band beat count persists across idle rests');

    // 5. Single-owner Sidecar fencing detects superseded PID cleanly
    const fenceTmp = makeTempDir('oasis-fence-');
    try {
      const paths = protocol.getOasisPaths({ HOME: fenceTmp, AGY_OASIS_HOME: path.join(fenceTmp, 'oasis') }, 'app');
      daemon.writeServerInfo(paths, {
        host: '127.0.0.1', port: 51111, pid: process.pid, token: 'tok-fence-1234567890abcd', owner: 'sidecar',
        version: '1.0.0', startedAt: new Date().toISOString(), webUiUrl: 'http://127.0.0.1:51111/',
      });
      assert.equal(daemon.isCurrentServerOwner(paths, process.pid), true);
      assert.equal(daemon.isCurrentServerOwner(paths, process.pid + 99999), false, 'Superseded PID immediately yields ownership when server_info points to live owner');
    } finally {
      rmTempDir(fenceTmp);
    }

    engine.detach();
    clock.dispose();
  });
});
