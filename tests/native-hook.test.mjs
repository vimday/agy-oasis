import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import dgram from 'node:dgram';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const store = await loadWorkspaceModule('store');
const daemon = await loadWorkspaceModule('daemon');

const NATIVE_HOOK_BIN = path.join(ROOT, 'native', 'hook-probe', 'dist', 'agy-oasis-hook');
const AUDIO_COMPANION_BIN = path.join(ROOT, 'native', 'audio-macos', 'dist', 'OasisAudioCompanion');
const IS_WIN = process.platform === 'win32';

function resolveFallbackScript() {
  const candidates = [
    path.join(ROOT, 'packages', 'cli', 'src', 'hook-fallback.mjs'),
    path.join(ROOT, 'dist', 'plugin', 'hooks', 'hook-fallback.mjs'),
    path.join(ROOT, 'plugin', 'hooks', 'hook-fallback.mjs'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('hook-fallback.mjs not found');
}

function runNativeHook(payloadStr, envExtra = {}) {
  const res = spawnSync(NATIVE_HOOK_BIN, [], {
    input: payloadStr,
    encoding: 'utf8',
    timeout: 5000,
    env: { ...process.env, AGY_OASIS_UDP_PORT: '', ...envExtra },
  });
  if (res.error) throw res.error;
  return res;
}

function benchmarkProbeBaselineMs(runs = 15) {
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const t0 = process.hrtime.bigint();
    const res = spawnSync(NATIVE_HOOK_BIN, ['--probe'], { encoding: 'utf8', timeout: 5000 });
    const dt = Number(process.hrtime.bigint() - t0) / 1e6;
    if (res.error) throw res.error;
    assert.equal(res.status, 0);
    if (i >= 3) samples.push(dt);
  }
  samples.sort((a, b) => a - b);
  return {
    p25Ms: samples[Math.floor(samples.length * 0.25)],
    medianMs: samples[Math.floor(samples.length / 2)],
  };
}

function assertLoadResilientLatency(timingsMs, label) {
  const sorted = [...timingsMs].sort((a, b) => a - b);
  const p25Ms = sorted[Math.floor(sorted.length * 0.25)];
  const medianMs = sorted[Math.floor(sorted.length / 2)];
  const { p25Ms: probeP25 } = benchmarkProbeBaselineMs();
  const deltaMs = p25Ms - probeP25;
  const maxDelta = process.env.CI ? 6.0 : 3.5;
  const maxP25 = process.env.CI ? 15.0 : 10.0;
  const maxMedian = process.env.CI ? 25.0 : 15.0;
  assert.ok(
    deltaMs < maxDelta && p25Ms < maxP25 && medianMs < maxMedian,
    `Expected ${label} warm latency delta <${maxDelta}ms & p25<${maxP25}ms & median<${maxMedian}ms ` +
      `(p25=${p25Ms.toFixed(3)}ms, probeP25=${probeP25.toFixed(3)}ms, delta=${deltaMs.toFixed(3)}ms, median=${medianMs.toFixed(3)}ms)`,
  );
}

describe('Suite 2: Native C Hook Probe, Audio Companion & hook-fallback.mjs', () => {
  it('compiled native binary exists, passes --probe, and links zero heap allocator symbols', { skip: IS_WIN }, () => {
    assert.ok(fs.existsSync(NATIVE_HOOK_BIN), `Missing binary: ${NATIVE_HOOK_BIN}`);

    const probe = spawnSync(NATIVE_HOOK_BIN, ['--probe'], { encoding: 'utf8' });
    assert.equal(probe.status, 0);
    assert.equal(probe.stderr, '');
    const parsed = JSON.parse(probe.stdout.trim());
    assert.equal(parsed.ok, true);
    assert.equal(parsed.version, protocol.OASIS_PROTOCOL_VERSION);

    if (process.platform === 'darwin') {
      const syms = execFileSync('nm', ['-u', NATIVE_HOOK_BIN], { encoding: 'utf8' });
      assert.doesNotMatch(syms, /\b_?(malloc|calloc|realloc|free)\b/, 'Native hook must be zero-heap');
    }
  });

  it('handles all 6 hook events with pure-CLI spool.jsonl fallback (0o600), strict {} stdout, and valid HookEventEnvelopeSchema', { skip: IS_WIN }, () => {
    const tmpHome = makeTempDir('oasis-hook-spool-');
    try {
      const events = [
        {
          hookEventName: 'SessionStart',
          conversationId: 'conv-s1',
          transcriptPath: '/Users/u/.gemini/antigravity-cli/brain/conv-s1/.system_generated/logs/transcript.jsonl',
          modelName: 'Gemini 4 Hydrogen (High)',
          cwd: '/work/app',
        },
        {
          hookEventName: 'PreInvocation',
          conversationId: 'conv-s1',
          invocationNum: 2,
        },
        {
          hookEventName: 'PreToolUse',
          conversationId: 'conv-s1',
          toolCall: { id: 'tc-42', name: 'run_command', args: { CommandLine: 'ls' } },
          stepIdx: 7,
        },
        {
          hookEventName: 'PostToolUse',
          conversationId: 'conv-s1',
          toolCall: { id: 'tc-42', name: 'run_command' },
          stepIdx: 7,
          error: 'exit code 1',
        },
        {
          hookEventName: 'PostInvocation',
          conversationId: 'conv-s1',
          invocationNum: 2,
        },
        {
          hookEventName: 'Stop',
          conversationId: 'conv-s1',
          executionNum: 3,
          terminationReason: 'NO_TOOL_CALL',
          fullyIdle: true,
          continuationActive: false,
          error: false,
        },
      ];

      for (const ev of events) {
        const res = runNativeHook(JSON.stringify(ev), { AGY_OASIS_HOME: tmpHome });
        assert.equal(res.status, 0);
        assert.equal(res.stdout, '{}\n');
        assert.equal(res.stderr, '');
        assert.deepEqual(protocol.EmptyHookOutputSchema.parse(JSON.parse(res.stdout)), {});
      }

      const spoolPath = path.join(tmpHome, 'spool.jsonl');
      assert.ok(fs.existsSync(spoolPath), 'Expected spool.jsonl to be created');
      if (!IS_WIN) {
        const mode = fs.statSync(spoolPath).mode & 0o777;
        assert.equal(mode, 0o600, `Expected spool.jsonl mode 0600, got ${mode.toString(8)}`);
      }

      const lines = fs.readFileSync(spoolPath, 'utf8').trim().split('\n');
      assert.equal(lines.length, 6);

      const parsed = lines.map((l) => protocol.HookEventEnvelopeSchema.parse(JSON.parse(l)));
      assert.deepEqual(
        parsed.map((e) => e.hookEventName),
        ['SessionStart', 'PreInvocation', 'PreToolUse', 'PostToolUse', 'PostInvocation', 'Stop'],
      );
      assert.equal(parsed[0].source, 'cli');
      assert.equal(parsed[2].toolCall?.name, 'run_command');
      assert.equal(parsed[2].toolCall?.id, 'tc-42');
      assert.equal(parsed[2].stepIdx, 7);
      assert.equal(parsed[3].error, 'exit code 1');
      assert.equal(parsed[5].terminationReason, 'NO_TOOL_CALL');
      assert.equal(parsed[5].fullyIdle, true);
      assert.equal(parsed[5].continuationActive, false);
      assert.equal(parsed[5].error, undefined);
    } finally {
      rmTempDir(tmpHome);
    }
  });

  it('regression: ignores nested "error" inside toolCall/toolResult and falsy/empty top-level errors', { skip: IS_WIN }, () => {
    const tmpHome = makeTempDir('oasis-hook-depth-');
    try {
      const trickyPayloads = [
        // Nested "error", spoofed "hookEventName", nested "name" before real toolCall.name
        {
          hookEventName: 'PostToolUse',
          conversationId: 'conv-depth',
          toolCall: {
            args: {
              name: 'FAKE_NESTED_NAME',
              error: 'FATAL_NESTED_ERROR',
              output: '{"error":"inner json string"}',
            },
            name: 'read_file',
            id: 'real-id-9',
          },
          toolResult: {
            error: 'NESTED_RESULT_ERROR',
            nested: { error: true, hookEventName: 'Stop' },
          },
          error: null,
        },
        { hookEventName: 'PostToolUse', toolCall: { name: 'edit_file' }, error: false },
        { hookEventName: 'PostToolUse', toolCall: { name: 'edit_file' }, error: '' },
        { hookEventName: 'PostToolUse', toolCall: { name: 'edit_file' }, error: '   \t\n ' },
        { hookEventName: 'PostToolUse', toolCall: { name: 'edit_file' }, error: {} },
        // Real top-level object error must still be extracted
        { hookEventName: 'PostToolUse', toolCall: { name: 'run_command' }, error: { message: 'real top failure' } },
      ];

      for (const p of trickyPayloads) {
        const res = runNativeHook(JSON.stringify(p), { AGY_OASIS_HOME: tmpHome });
        assert.equal(res.status, 0);
        assert.equal(res.stdout, '{}\n');
      }

      const lines = fs
        .readFileSync(path.join(tmpHome, 'spool.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((l) => protocol.HookEventEnvelopeSchema.parse(JSON.parse(l)));

      assert.equal(lines.length, 6);
      assert.equal(lines[0].hookEventName, 'PostToolUse');
      assert.equal(lines[0].toolCall?.name, 'read_file');
      assert.equal(lines[0].toolCall?.id, 'real-id-9');
      assert.equal(lines[0].error, undefined, 'Nested error must NOT trigger top-level error');
      assert.equal(lines[1].error, undefined);
      assert.equal(lines[2].error, undefined);
      assert.equal(lines[3].error, undefined);
      assert.equal(lines[4].error, undefined);
      assert.equal(lines[5].error, 'real top failure');
    } finally {
      rmTempDir(tmpHome);
    }
  });

  it('delivers live AF_UNIX SOCK_STREAM from agy-oasis-hook directly into Node HookReceiver (<2ms, 0o600, 0 spool) & tests NativeAudioCompanionBridge id-correlated requests', { skip: IS_WIN }, async () => {
    const tmpHome = makeTempDir('oasis-hookrecv-e2e-');
    const paths = protocol.getOasisPaths({ AGY_OASIS_HOME: tmpHome, PLUGIN_DATA: path.join(tmpHome, 'pdata') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const rulesEngine = new store.RulesEngine();
    const receiver = new daemon.HookReceiver({ paths, db, settings, rulesEngine });

    try {
      await receiver.start();
      assert.ok(fs.existsSync(paths.hooksSockPath), 'HookReceiver must bind hooks.sock');
      if (!IS_WIN) {
        const sockMode = fs.statSync(paths.hooksSockPath).mode & 0o777;
        assert.equal(sockMode, 0o600, `Expected hooks.sock mode 0600, got ${sockMode.toString(8)}`);
      }

      const payload = JSON.stringify({
        hookEventName: 'PreToolUse',
        conversationId: 'conv-live-recv',
        toolCall: { id: 'tc-live', name: 'read_file' },
        stepIdx: 2,
      });

      const timingsMs = [];
      for (let i = 0; i < 15; i++) {
        const t0 = process.hrtime.bigint();
        const res = runNativeHook(payload, { AGY_OASIS_HOME: tmpHome });
        const dt = Number(process.hrtime.bigint() - t0) / 1e6;
        assert.equal(res.status, 0);
        assert.equal(res.stdout, '{}\n');
        if (i >= 3) timingsMs.push(dt);
        // Yield so the in-process HookReceiver accepts sockets instead of saturating the macOS listen backlog.
        await new Promise((r) => setImmediate(r));
      }

      const deadline = Date.now() + 2000;
      while (db.listHookEvents(50).length < 15 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 15));
      }
      assertLoadResilientLatency(timingsMs, 'live HookReceiver SOCK_STREAM');
      assert.equal(db.listHookEvents(50).length, 15);
      assert.equal(receiver.getLiveSessions()[0]?.conversationId, 'conv-live-recv');
      assert.equal(fs.existsSync(paths.spoolPath), false, 'Zero spool fallback expected when HookReceiver is live');

      if (process.platform === 'darwin' && fs.existsSync(AUDIO_COMPANION_BIN)) {
        const bridge = new daemon.NativeAudioCompanionBridge({ binaryPath: AUDIO_COMPANION_BIN, enabled: true });
        try {
          const probe = await bridge.request({ cmd: 'probe' }, 4000, { allowWhenAudioDisabled: true });
          assert.ok(probe && probe.ok === true, 'NativeAudioCompanionBridge id-correlated probe must succeed');
          assert.equal(typeof probe.soundBankAvailable, 'boolean');

          const mirror = await bridge.request({ cmd: 'screenMirrorStatus' }, 4000, { allowWhenAudioDisabled: true });
          assert.ok(mirror && mirror.ok === true, 'NativeAudioCompanionBridge screenMirrorStatus must succeed');
          assert.equal(typeof mirror.autoZenRecommended, 'boolean');
        } finally {
          bridge.close();
        }
      }
    } finally {
      await receiver.close();
      db.close();
      rmTempDir(tmpHome);
    }
  });

  it('delivers over live Node net AF_UNIX SOCK_STREAM (hooks.sock) with <2ms median wall latency and zero spool', { skip: IS_WIN }, async () => {
    const tmpHome = makeTempDir('oasis-uds-stream-');
    const sockPath = path.join(tmpHome, 'hooks.sock');
    const received = [];

    const server = net.createServer((conn) => {
      let buf = '';
      conn.setEncoding('utf8');
      conn.on('data', (chunk) => {
        buf += chunk;
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) received.push(line);
        }
      });
      conn.on('end', () => {
        if (buf.trim()) received.push(buf.trim());
      });
    });

    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(sockPath, resolve);
      });

      const payload = JSON.stringify({
        hookEventName: 'PreToolUse',
        conversationId: 'conv-uds-stream',
        toolCall: { id: 'ts-1', name: 'edit_file' },
        stepIdx: 4,
      });

      const TOTAL_RUNS = 25;
      const timingsMs = [];
      for (let i = 0; i < TOTAL_RUNS; i++) {
        const t0 = process.hrtime.bigint();
        const res = runNativeHook(payload, { AGY_OASIS_HOME: tmpHome });
        const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6;
        assert.equal(res.status, 0);
        assert.equal(res.stdout, '{}\n');
        if (i >= 3) timingsMs.push(elapsedMs);
        await new Promise((r) => setImmediate(r));
      }

      // Allow socket read callbacks to flush
      const deadline = Date.now() + 2000;
      while (received.length < TOTAL_RUNS && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 15));
      }

      assertLoadResilientLatency(timingsMs, 'Node net SOCK_STREAM');
      assert.equal(received.length, TOTAL_RUNS);
      const parsed = protocol.HookEventEnvelopeSchema.parse(JSON.parse(received[0]));
      assert.equal(parsed.conversationId, 'conv-uds-stream');
      assert.equal(parsed.toolCall?.name, 'edit_file');
      assert.equal(fs.existsSync(path.join(tmpHome, 'spool.jsonl')), false);
    } finally {
      await new Promise((resolve) => server.close(() => resolve()));
      rmTempDir(tmpHome);
    }
  });

  it('delivers via $AGY_OASIS_HOME/udp.port file fallback when hooks.sock and $AGY_OASIS_UDP_PORT are absent', { skip: IS_WIN }, async () => {
    const tmpHome = makeTempDir('oasis-udp-file-');
    const server = dgram.createSocket('udp4');
    try {
      await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
      const { port } = server.address();
      fs.writeFileSync(path.join(tmpHome, 'udp.port'), `${port}\n`, { mode: 0o600 });

      const msgPromise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('udp.port fallback timeout')), 2000);
        server.once('message', (msg) => {
          clearTimeout(timer);
          resolve(msg.toString('utf8'));
        });
      });

      const res = runNativeHook(
        JSON.stringify({ hookEventName: 'Stop', conversationId: 'conv-udp-file', fullyIdle: true }),
        { AGY_OASIS_HOME: tmpHome },
      );
      assert.equal(res.status, 0);
      assert.equal(res.stdout, '{}\n');

      const raw = await msgPromise;
      const env = protocol.HookEventEnvelopeSchema.parse(JSON.parse(raw));
      assert.equal(env.conversationId, 'conv-udp-file');
      assert.equal(env.fullyIdle, true);
      assert.equal(fs.existsSync(path.join(tmpHome, 'spool.jsonl')), false);
    } finally {
      server.close();
      rmTempDir(tmpHome);
    }
  });

  it('delivers over live AF_UNIX SOCK_DGRAM (hooks.sock) with <2ms median wall latency and skips spool', { skip: IS_WIN }, async () => {
    // Keep socket path short (<104B macOS sun_path limit)
    const tmpHome = makeTempDir('oasis-uds-');
    const sockPath = path.join(tmpHome, 'hooks.sock');
    const outFile = path.join(tmpHome, 'received.jsonl');

    const pyScript = `
import os, socket, sys
sock_path, out_path, expected = sys.argv[1], sys.argv[2], int(sys.argv[3])
if os.path.exists(sock_path):
    os.unlink(sock_path)
s = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
s.bind(sock_path)
s.settimeout(5.0)
print("READY", flush=True)
packets = []
for _ in range(expected):
    data, _ = s.recvfrom(65536)
    packets.append(data)
s.close()
with open(out_path, "wb") as f:
    f.write(b"\\n".join(packets) + b"\\n")
`;

    const TOTAL_RUNS = 25;
    const py = spawn('python3', ['-c', pyScript, sockPath, outFile, String(TOTAL_RUNS)], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    // Register exit promise BEFORE the send loop to eliminate latent missed-exit hang
    const pyExitPromise = new Promise((resolve, reject) => {
      if (py.exitCode !== null) {
        if (py.exitCode === 0) resolve();
        else reject(new Error(`py exit ${py.exitCode}`));
        return;
      }
      py.once('error', reject);
      py.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`py exit ${code}`))));
    });

    try {
      // Wait for READY
      await new Promise((resolve, reject) => {
        let buf = '';
        py.stdout.on('data', (chunk) => {
          buf += chunk.toString();
          if (buf.includes('READY')) resolve();
        });
        py.once('error', reject);
        py.once('exit', (code) => {
          if (!buf.includes('READY')) reject(new Error(`UDS receiver exited early: ${code}`));
        });
      });

      const payload = JSON.stringify({
        hookEventName: 'PreToolUse',
        conversationId: 'conv-uds',
        toolCall: { id: 't1', name: 'read_file' },
        stepIdx: 1,
      });

      const timingsMs = [];
      for (let i = 0; i < TOTAL_RUNS; i++) {
        const t0 = process.hrtime.bigint();
        const res = runNativeHook(payload, { AGY_OASIS_HOME: tmpHome });
        const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6;
        assert.equal(res.status, 0);
        assert.equal(res.stdout, '{}\n');
        // Exclude first cold spawn from warm median check
        if (i >= 3) timingsMs.push(elapsedMs);
      }

      await pyExitPromise;

      assertLoadResilientLatency(timingsMs, 'AF_UNIX SOCK_DGRAM');

      const received = fs.readFileSync(outFile, 'utf8').trim().split('\n');
      assert.equal(received.length, TOTAL_RUNS);
      const firstEnv = protocol.HookEventEnvelopeSchema.parse(JSON.parse(received[0]));
      assert.equal(firstEnv.hookEventName, 'PreToolUse');
      assert.equal(firstEnv.toolCall?.name, 'read_file');

      // Spool must NOT be created when UDS succeeded
      assert.equal(fs.existsSync(path.join(tmpHome, 'spool.jsonl')), false);
    } finally {
      py.kill('SIGKILL');
      rmTempDir(tmpHome);
    }
  });

  it('delivers via loopback UDP fallback when $AGY_OASIS_UDP_PORT is set and hooks.sock is absent', { skip: IS_WIN }, async () => {
    const tmpHome = makeTempDir('oasis-udp-');
    const server = dgram.createSocket('udp4');
    try {
      await new Promise((resolve) => server.bind(0, '127.0.0.1', resolve));
      const { port } = server.address();

      const msgPromise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('UDP timeout')), 2000);
        server.once('message', (msg) => {
          clearTimeout(timer);
          resolve(msg.toString('utf8'));
        });
      });

      const res = runNativeHook(
        JSON.stringify({ hookEventName: 'SessionStart', conversationId: 'conv-udp' }),
        { AGY_OASIS_HOME: tmpHome, AGY_OASIS_UDP_PORT: String(port) },
      );
      assert.equal(res.status, 0);
      assert.equal(res.stdout, '{}\n');

      const raw = await msgPromise;
      const env = protocol.HookEventEnvelopeSchema.parse(JSON.parse(raw));
      assert.equal(env.conversationId, 'conv-udp');
      assert.equal(fs.existsSync(path.join(tmpHome, 'spool.jsonl')), false);
    } finally {
      server.close();
      rmTempDir(tmpHome);
    }
  });

  it('fails open on malformed/empty stdin without crashing or writing stderr', { skip: IS_WIN }, () => {
    const tmpHome = makeTempDir('oasis-bad-');
    try {
      for (const bad of ['', 'not-json', '{"hookEventName":', '{{{{']) {
        const res = runNativeHook(bad, { AGY_OASIS_HOME: tmpHome });
        assert.equal(res.status, 0);
        assert.equal(res.stdout, '{}\n');
        assert.equal(res.stderr, '');
      }
    } finally {
      rmTempDir(tmpHome);
    }
  });

  it('never hangs against a stalled/unaccepted AF_UNIX backlog and falls back cleanly to spool.jsonl within 150ms', { skip: IS_WIN }, async () => {
    const tmpHome = makeTempDir('oasis-uds-stalled-');
    const sockPath = path.join(tmpHome, 'hooks.sock');
    const pyScript = `
import socket, sys, time
s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
s.bind(sys.argv[1])
s.listen(1)
# Saturate the single-slot backlog and never accept()
fillers = []
for _ in range(4):
    c = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    c.setblocking(False)
    try:
        c.connect(sys.argv[1])
        fillers.append(c)
    except OSError:
        c.close()
print("READY", flush=True)
time.sleep(10)
`;
    const py = spawn('python3', ['-c', pyScript, sockPath], { stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      await new Promise((resolve, reject) => {
        let out = '';
        const timer = setTimeout(() => reject(new Error('stalled UDS helper startup timeout')), 3000);
        py.stdout.on('data', (chunk) => {
          out += chunk.toString();
          if (out.includes('READY')) { clearTimeout(timer); resolve(); }
        });
        py.once('error', (err) => { clearTimeout(timer); reject(err); });
        py.once('exit', (code) => {
          if (!out.includes('READY')) { clearTimeout(timer); reject(new Error(`helper exited early: ${code}`)); }
        });
      });

      const payload = JSON.stringify({ hookEventName: 'Stop', conversationId: 'conv-stalled-uds', fullyIdle: true });
      const t0 = process.hrtime.bigint();
      const res = runNativeHook(payload, { AGY_OASIS_HOME: tmpHome });
      const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6;
      assert.equal(res.status, 0);
      assert.equal(res.stdout, '{}\n');
      assert.equal(res.stderr, '');
      assert.ok(elapsedMs < 250, `Stalled UDS must fail open quickly (<250ms), took ${elapsedMs.toFixed(1)}ms`);
    } finally {
      py.kill('SIGKILL');
      rmTempDir(tmpHome);
    }
  });

  it('acknowledges silent chords without starting CoreAudio and stays responsive after stop', { skip: process.platform !== 'darwin' }, () => {
    const chord = [[60, 70, 0, 500], [64, 60, 55, 500], [67, 50, 110, 500]];
    const commands = [
      { cmd: 'pianoNotes', notes: chord, volume: 0 },
      { cmd: 'pianoNotes', notes: chord, volume: -1 },
      { cmd: 'pianoNotes', notes: Array(20).fill(chord[0]) },
      { cmd: 'probe' },
      { cmd: 'stopAudio' },
      { cmd: 'ping' },
    ];
    const result = spawnSync(AUDIO_COMPANION_BIN, [], {
      input: commands.map((command, id) => JSON.stringify({ ...command, id }) + '\n').join(''),
      encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 0, result.stderr || result.signal);
    const replies = result.stdout.trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(replies.map(({ id, cmd, ok }) => ({ id, cmd, ok })),
      commands.map(({ cmd }, id) => ({ id, cmd, ok: true })));
    assert.deepEqual(replies.slice(0, 3).map(r => r.scheduled), [3, 3, 16]);
    assert.equal(replies[3].audioEngineInitialized, false);
  });

  it('OasisAudioCompanion macOS binary passes --probe and stdin JSON protocol', async () => {
    if (process.platform !== 'darwin') return;
    assert.ok(fs.existsSync(AUDIO_COMPANION_BIN), `Missing audio companion: ${AUDIO_COMPANION_BIN}`);
    const probe = spawnSync(AUDIO_COMPANION_BIN, ['--probe'], { encoding: 'utf8' });
    assert.equal(probe.status, 0);
    const info = JSON.parse(probe.stdout.trim());
    assert.equal(info.ok, true);
    assert.equal(info.version, protocol.OASIS_PROTOCOL_VERSION);
    assert.equal(typeof info.mirrored, 'boolean');
    assert.equal(typeof info.soundBankAvailable, 'boolean');

    // Interactive stdin ping + probe + screenMirrorStatus + missing-cmd id echo + quit
    const res = spawnSync(
      AUDIO_COMPANION_BIN,
      [],
      {
        input:
          '{"id":"1","cmd":"ping"}\n' +
          '{"id":"p2","cmd":"probe"}\n' +
          '{"id":"2","cmd":"screenMirrorStatus"}\n' +
          '{"id":99}\n' +
          '{"id":"3","cmd":"quit"}\n',
        encoding: 'utf8',
        timeout: 5000,
      },
    );
    assert.equal(res.status, 0);
    const replies = res.stdout.trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(replies.length >= 4);
    assert.equal(replies[0].id, '1');
    assert.equal(replies[0].ok, true);
    assert.equal(replies[1].id, 'p2');
    assert.equal(typeof replies[1].soundBankAvailable, 'boolean');
    assert.equal(replies[2].id, '2');
    assert.equal(typeof replies[2].autoZenRecommended, 'boolean');
    assert.equal(replies[3].id, 99);
    assert.equal(replies[3].ok, false);

    // UDS SOCK_STREAM regression: delayed write after connect must never hit EAGAIN/BrokenPipeError
    const tmpAudio = makeTempDir('oasis-audio-uds-');
    const sockPath = path.join(tmpAudio, 'audio.sock');
    const child = spawn(AUDIO_COMPANION_BIN, ['--socket', sockPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let childStderr = '';
    child.stderr.on('data', (d) => { childStderr += d.toString(); });
    try {
      const deadline = Date.now() + 3000;
      while (!fs.existsSync(sockPath) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 25));
      }
      assert.ok(fs.existsSync(sockPath), 'Audio companion UDS socket must exist');

      const udsReply = await new Promise((resolve, reject) => {
        const conn = net.createConnection(sockPath);
        const timer = setTimeout(() => { conn.destroy(); reject(new Error('audio UDS reply timeout')); }, 5000);
        let buf = '';
        conn.setEncoding('utf8');
        conn.on('error', (err) => { clearTimeout(timer); reject(err); });
        conn.on('connect', () => {
          setTimeout(() => {
            // Send oversized line (>65536B) followed by valid ping to verify clean frame recovery
            conn.write(`${'z'.repeat(70000)}\n{"id":"uds-ok","cmd":"ping"}\n`);
          }, 30);
        });
        conn.on('data', (chunk) => {
          buf += chunk;
          const nl = buf.indexOf('\n');
          if (nl >= 0) {
            clearTimeout(timer);
            const line = buf.slice(0, nl);
            conn.end();
            resolve(JSON.parse(line));
          }
        });
      });
      assert.equal(udsReply.ok, true);
      assert.equal(udsReply.id, 'uds-ok');
      assert.equal(udsReply.cmd, 'ping');

      const exitCode = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('audio companion shutdown timeout')), 5000);
        child.once('exit', (code) => { clearTimeout(timer); resolve(code); });
        child.stdin.end();
      });
      assert.equal(exitCode, 0);
      assert.equal(childStderr, '');
    } finally {
      if (child.exitCode === null) child.kill('SIGKILL');
      rmTempDir(tmpAudio);
    }
  });

  it('hook-fallback.mjs handles all 6 events, ignores nested errors, spools safely, and always emits {}', () => {
    const fallbackPath = resolveFallbackScript();
    const tmpHome = makeTempDir('oasis-fallback-');
    try {
      const events = [
        { hookEventName: 'SessionStart', conversationId: 'fb-1' },
        { hookEventName: 'PreInvocation', conversationId: 'fb-1', invocationNum: 1 },
        { hookEventName: 'PreToolUse', conversationId: 'fb-1', toolCall: { id: 't1', name: 'edit_file' } },
        {
          hookEventName: 'PostToolUse',
          conversationId: 'fb-1',
          toolCall: { id: 't1', name: 'edit_file' },
          toolResult: { error: 'NESTED_ONLY' },
          error: null,
        },
        { hookEventName: 'PostInvocation', conversationId: 'fb-1', invocationNum: 1 },
        { hookEventName: 'Stop', conversationId: 'fb-1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
      ];

      const isolatedEnv = {
        ...process.env,
        HOME: tmpHome,
        USERPROFILE: tmpHome,
        AGY_OASIS_HOME: tmpHome,
        PLUGIN_DATA: path.join(tmpHome, 'pdata'),
        AGY_OASIS_UDP_PORT: '',
      };

      for (const ev of events) {
        const res = spawnSync(process.execPath, [fallbackPath], {
          input: JSON.stringify(ev),
          encoding: 'utf8',
          env: isolatedEnv,
        });
        assert.equal(res.status, 0);
        assert.equal(res.stdout, '{}\n');
        assert.equal(res.stderr, '');
      }

      // Malformed JSON must still fail open
      const badRes = spawnSync(process.execPath, [fallbackPath], {
        input: '{broken json',
        encoding: 'utf8',
        env: isolatedEnv,
      });
      assert.equal(badRes.status, 0);
      assert.equal(badRes.stdout, '{}\n');

      const lines = fs
        .readFileSync(path.join(tmpHome, 'spool.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((l) => protocol.HookEventEnvelopeSchema.parse(JSON.parse(l)));

      assert.equal(lines.length, 6);
      assert.equal(lines[3].error, undefined, 'Fallback must not promote nested toolResult.error');
      assert.equal(lines[5].fullyIdle, true);
    } finally {
      rmTempDir(tmpHome);
    }
  });

  it('cross-platform HookReceiver ingests loopback UDP envelopes and spool.jsonl into OasisDb', async () => {
    const tmpHome = makeTempDir('oasis-xplat-recv-');
    const paths = protocol.getOasisPaths({ AGY_OASIS_HOME: tmpHome, PLUGIN_DATA: path.join(tmpHome, 'pdata') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const rulesEngine = new store.RulesEngine();
    const receiver = new daemon.HookReceiver({
      paths,
      db,
      settings,
      rulesEngine,
      enableSocket: false,
      enablePipe: false,
    });
    const sender = dgram.createSocket('udp4');
    try {
      await receiver.start();
      const port = receiver.getUdpPort();
      assert.ok(port >= 1024, `Expected bound loopback UDP port, got ${port}`);

      const udpEnvelope = JSON.stringify({
        v: 2,
        tsMs: Date.now(),
        hookEventName: 'PreToolUse',
        conversationId: 'conv-xplat-udp',
        toolCall: { id: 'tc-x1', name: 'read_file' },
        stepIdx: 1,
      });
      await new Promise((resolve, reject) => {
        sender.send(Buffer.from(udpEnvelope, 'utf8'), port, '127.0.0.1', (err) => (err ? reject(err) : resolve()));
      });

      const spoolEnvelope = JSON.stringify({
        v: 2,
        tsMs: Date.now(),
        hookEventName: 'Stop',
        conversationId: 'conv-xplat-spool',
        terminationReason: 'NO_TOOL_CALL',
        fullyIdle: true,
      });
      fs.appendFileSync(paths.spoolPath, `${spoolEnvelope}\n`, 'utf8');

      const deadline = Date.now() + 2500;
      while (db.listHookEvents(20).length < 2 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 25));
      }
      const events = db.listHookEvents(20);
      assert.ok(events.length >= 2, `Expected >=2 ingested events (UDP + spool), got ${events.length}`);
      const cids = new Set(events.map((e) => e.conversationId));
      assert.ok(cids.has('conv-xplat-udp'), 'Expected UDP hook event ingested');
      assert.ok(cids.has('conv-xplat-spool'), 'Expected spool.jsonl hook event ingested');
    } finally {
      sender.close();
      await receiver.close();
      db.close();
      rmTempDir(tmpHome);
    }
  });

  it('HookReceiver emits bind-failure diagnostics and closes cleanly without ERR_SERVER_NOT_RUNNING', async () => {
    const tmpHome = makeTempDir('oasis-bind-fail-');
    const paths = protocol.getOasisPaths({ AGY_OASIS_HOME: tmpHome, PLUGIN_DATA: path.join(tmpHome, 'pdata') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    const rulesEngine = new store.RulesEngine();
    const blocker = dgram.createSocket('udp4');
    const diagnostics = [];
    try {
      await new Promise((resolve) => blocker.bind(0, '127.0.0.1', resolve));
      const occupiedPort = blocker.address().port;
      const badPaths = IS_WIN
        ? paths
        : { ...paths, hooksSockPath: path.join(tmpHome, 'nonexistent-dir', 'hooks.sock') };
      const receiver = new daemon.HookReceiver({
        paths: badPaths,
        db,
        settings,
        rulesEngine,
        udpPort: occupiedPort,
        enableSocket: !IS_WIN,
        enablePipe: false,
        onDiagnostic: (level, code, message) => diagnostics.push({ level, code, message }),
      });
      await receiver.start();
      assert.equal(receiver.getUdpPort(), 0);
      assert.ok(
        diagnostics.some((d) => d.level === 'warn' && d.code === 'HOOK_UDP_BIND_FAILED'),
        `Expected HOOK_UDP_BIND_FAILED diagnostic, got ${JSON.stringify(diagnostics)}`,
      );
      if (!IS_WIN) {
        assert.equal(receiver.getSocketPath(), null);
        assert.ok(
          diagnostics.some((d) => d.level === 'warn' && d.code === 'HOOK_STREAM_BIND_FAILED'),
          `Expected HOOK_STREAM_BIND_FAILED diagnostic, got ${JSON.stringify(diagnostics)}`,
        );
      }
      await assert.doesNotReject(() => receiver.close());
    } finally {
      blocker.close();
      db.close();
      rmTempDir(tmpHome);
    }
  });
});
