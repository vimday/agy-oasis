import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { resolve as resolvePath } from 'node:path';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const { collectStageSyncPayload, dispatchStageSyncToHubs } = await loadWorkspaceModule('daemon', 'sidecar-lifecycle');
const { createDefaultOasisConfig } = await loadWorkspaceModule('protocol');
const tick = () => new Promise(setImmediate);
let workspace = 0;

function fixture(t) {
  const gate = Promise.withResolvers();
  const data = { config: createDefaultOasisConfig('stage'), root: resolvePath('/fictional/oasis-' + workspace++), reads: 0, scans: 0 };
  // Stall only the workspace lookup. No real repository or host is contacted.
  const lstat = fs.lstat;
  t.mock.method(fs, 'lstat', async (target, ...args) => {
    if (resolvePath(String(target)) !== data.root) return lstat(target, ...args);
    data.reads++;
    await gate.promise;
    throw new Error('workspace offline');
  });
  syncBuiltinESMExports();
  t.after(() => { gate.resolve(); t.mock.restoreAll(); syncBuiltinESMExports(); });
  const output = [];
  const record = (target, expr) => output.push({ target, ...JSON.parse(expr.match(/sync\?\.\((.*)\);/)[1]) });
  const targetManager = {
    getHealth: () => ({ connectedSwarms: 0 }),
    getAttachedHubIds: () => ['a', 'b'],
    broadcastEvaluate: async (expr, kind) => record(kind, expr),
    evaluateTarget: async (id, expr) => record(id, expr),
  };
  const deps = {
    settings: { getConfig: () => structuredClone(data.config) }, paths: {},
    hookReceiver: { getLiveSessions: () => [] },
    aggregator: { toConversationMetricsList: () => { data.scans++; return []; } },
    getWorkspaceRoots: () => [data.root], packs: { listSummaries: () => [] },
    audioBridge: { isScreenMirrored: () => false }, focusChronometer: { getJournalStats: () => null },
    quotaService: { getLatest: () => null },
  };
  const ids = new Map();
  return { data, deps, ids, targetManager, output, dispatch: () => dispatchStageSyncToHubs(targetManager, deps, ids), release: gate.resolve };
}

test('scene and sound changes reach the hub before a slow workspace read finishes', async (t) => {
  const { data, output, dispatch, release } = fixture(t);
  const first = dispatch();
  await tick();
  assert.equal(data.reads, 1);
  data.config = createDefaultOasisConfig('zen');
  const second = dispatch();
  await tick();
  assert.deepEqual(output.map((event) => event.config?.scene), ['stage', 'zen']);
  assert.equal(data.reads, 1);
  release();
  await Promise.all([first, second]);
  await tick();
  assert.deepEqual(output.filter((event) => event.config).map((event) => event.config.scene), ['stage', 'zen']);
  const patches = output.filter((event) => !event.config);
  assert.ok(patches.length);
  for (const patch of patches) assert.deepEqual(Object.keys(patch).sort(), ['git', 'target']);
});

test('different hub routes share a scan and a Git lookup, and a changed route drops its old Git update', async (t) => {
  const { data, ids, output, dispatch, release } = fixture(t);
  ids.set('a', null);
  const pending = dispatch();
  await tick();
  assert.equal(data.scans, 1);
  assert.equal(data.reads, 1);
  assert.deepEqual(output.map((event) => event.target).sort(), ['a', 'b']);
  ids.set('a', 'new-session');
  release();
  await pending;
  await tick();
  assert.deepEqual(output.filter((event) => !event.config).map((event) => event.target), ['b']);
});

test('disabling telemetry prevents late Git patches as well as late stale scene snapshots', async (t) => {
  const { data, output, dispatch, release } = fixture(t);
  const pending = dispatch();
  await tick();
  data.config = createDefaultOasisConfig('studio');
  data.config.telemetry.enabled = false;
  const next = dispatch();
  await tick();
  const count = output.length;
  assert.equal(output.at(-1)?.config.telemetry.enabled, false);
  assert.equal(output.at(-1).git, null);
  release();
  await Promise.all([pending, next]);
  await tick();
  assert.equal(output.length, count);
});

test('one-shot payload collection also respects a settings change while reading Git', async (t) => {
  const { data, deps, release } = fixture(t);
  const pending = collectStageSyncPayload(deps);
  await tick();
  data.config = createDefaultOasisConfig('zen');
  data.config.telemetry.enabled = false;
  release();
  const result = await pending;
  assert.equal(result.config.scene, 'zen');
  assert.equal(result.git, null);
  assert.equal(result.focus, null);
});

test('mode-only SSE diffs are atomic, skip unrelated data and match a later full snapshot', async (t) => {
  const { SidecarSseHub } = await loadWorkspaceModule('daemon', 'sidecar-sse-hub');
  const { buildStudioModePatch } = await loadWorkspaceModule('daemon', 'snapshot-builder');
  const { SettingsStore } = await loadWorkspaceModule('store');
  const settings = new SettingsStore({ configPath: '', mirrorToFile: false });
  const snapshot = () => ({ ...buildStudioModePatch(settings.getConfig()), requests: [{ id: 'sample' }] });
  const frames = [];
  const stream = new EventEmitter();
  stream.writeHead = () => {};
  stream.write = (frame) => frames.push(JSON.parse(frame.slice(6)));
  stream.end = () => stream.emit('close');
  const hub = new SidecarSseHub(snapshot);
  t.after(() => hub.close());
  hub.attach(new EventEmitter(), stream);
  settings.onChange((cfg) => hub.broadcastDiff(buildStudioModePatch(cfg)));
  settings.applyScenePreset('stage');
  settings.applyScenePreset('zen');
  hub.broadcastDiff(snapshot());
  assert.equal(frames.length, 3);
  assert.deepEqual(frames.slice(1).map(({ payload }) => [
    payload.scene, payload.muted, payload.voice, payload.sensory.pianoMode, payload.sensory.entityMode,
  ]), [
    ['stage', false, 'felt', 'piano', 'companion'],
    ['zen', true, 'off', 'off', 'off'],
  ]);
  assert.ok(frames.slice(1).every(({ payload }) => !('requests' in payload)));
});

test('the trailing update after a delayed acknowledgement uses the latest routes and dependencies', async (t) => {
  const { data, deps, output, dispatch, targetManager } = fixture(t);
  data.config.telemetry.enabled = false;
  const pending = Promise.withResolvers();
  const broadcast = targetManager.broadcastEvaluate;
  targetManager.broadcastEvaluate = async (...args) => { await broadcast(...args); await pending.promise; };
  const first = dispatch();
  await tick();
  for (const mode of ['studio', 'zen']) {
    const latest = { ...createDefaultOasisConfig(mode), telemetry: data.config.telemetry };
    await dispatchStageSyncToHubs(targetManager, { ...deps, settings: { getConfig: () => latest } }, new Map([['a', null]]));
  }
  pending.resolve();
  await first;
  assert.deepEqual(output.map(({ target, config }) => [target, config.scene]), [
    ['hub', 'stage'], ['a', 'zen'], ['b', 'zen'],
  ]);
});
