import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [cli, protocol, store, http, rpc] = await Promise.all([
  loadWorkspaceModule('cli'), loadWorkspaceModule('protocol'), loadWorkspaceModule('store'),
  loadWorkspaceModule('daemon', 'sidecar-config-routes'), loadWorkspaceModule('daemon', 'rpc/telemetry-settings-rpc'),
]);

function fixture(t) {
  const root = makeTempDir('oasis-cli-release-');
  t.after(() => rmTempDir(root));
  const env = {
    HOME: root, USERPROFILE: root, PLUGIN_DATA: join(root, 'plugin'),
    AGY_CLI_HOME: join(root, 'cli'), AGY_APP_HOME: join(root, 'app'), AGY_OASIS_HOME: join(root, 'oasis'),
    AGY_OASIS_SKIP_QUOTA_EXEC: '1',
  };
  const paths = protocol.getOasisPaths(env, 'cli');
  const dir = join(paths.cliDataDir, 'themes');
  mkdirSync(paths.cliDataDir);
  const preferences = join(paths.cliDataDir, 'settings.json');
  writeFileSync(preferences, '{"theme":"Handmade"}\n');
  const run = async (...args) => {
    let out = '', err = '';
    const code = await cli.runCli(args, {
      env, stdout: (s) => { out += s; }, stderr: (s) => { err += s; }, terminal: { isTTY: false, columns: 80 },
    });
    return { code, out, err };
  };
  const theme = async (id, expected = 0) => {
    const { out, code, err } = await run('theme', id, '--json');
    assert.equal(code, expected, err || out);
    return JSON.parse(out);
  };
  const read = (id) => readFileSync(join(dir, 'oasis-' + id + '.json'), 'utf8');
  return { env, paths, dir, read, theme, run, preferences };
}

test('only cli-sync exports themes. cli-stop freezes files, and re-enabling refreshes the current theme', async (t) => {
  const { paths, dir, theme, read, preferences } = fixture(t);
  await theme('latte');
  await theme('host-on');
  await theme('host-off');
  assert.deepEqual(readdirSync(paths.cliDataDir), ['settings.json']);
  const sync = await theme('cli-sync');
  assert.equal(sync.written.length, 57);
  assert.equal(sync.enabled, true);
  const original = read('current');
  assert.equal((await theme('cli-stop')).enabled, false);
  await theme('obsidian');
  assert.equal(read('current'), original);
  assert.deepEqual((await theme('cli-sync')).written, ['oasis-current.json']);
  assert.equal(JSON.parse(read('current')).polarity, 'dark');
  await theme('latte');
  assert.equal(JSON.parse(read('current')).polarity, 'light');
  assert.equal(readFileSync(preferences, 'utf8'), '{"theme":"Handmade"}\n');
  assert.equal(readdirSync(dir).filter((file) => file.endsWith('.json')).length, 57);
});

test('user themes with colliding names and manually customized exports are never replaced', async (t) => {
  const { dir, theme, read, run } = fixture(t);
  mkdirSync(dir);
  writeFileSync(join(dir, 'oasis-latte.json'), '{"name":"My latte"}');
  const partial = await theme('cli-sync', 1);
  assert.deepEqual(partial.conflicts, ['oasis-latte.json']);
  assert.equal(partial.written.length, 56);
  assert.equal(read('latte'), '{"name":"My latte"}');
  writeFileSync(join(dir, 'oasis-current.json'), 'my own colors');
  const updated = await run('theme', 'obsidian');
  assert.equal(updated.code, 0);
  assert.match(updated.err, /oasis-current\.json/);
  assert.deepEqual((await theme('cli-sync', 1)).conflicts, ['oasis-latte.json', 'oasis-current.json']);
  assert.equal(read('current'), 'my own colors');
});

test('CLI sync errors report a readable failure and local selection keeps working', async (t) => {
  const { dir, theme, run } = fixture(t);
  writeFileSync(dir, 'not a folder');
  const result = await theme('cli-sync', 1);
  assert.equal(result.ok, false);
  assert.match(result.error, /themes/);
  assert.equal((await theme('mist')).preset, 'mist');
  const help = await run('theme', '--help');
  assert.match(help.out, /cli-stop/);
  for (const shell of ['fish', 'zsh', 'bash']) {
    assert.match((await run('completion', shell)).out, /cli-sync cli-stop/);
  }
});

test('sidecar and native workspace respect the same opt-in and keep Current in sync', async (t) => {
  const { paths, theme, read } = fixture(t);
  const db = new store.OasisDb({ dbPath: paths.dbPath });
  t.after(() => db.close());
  const settings = new store.SettingsStore({ db, configPath: paths.configPath });
  const handlers = new Map();
  rpc.registerTelemetrySettingsGitRuntimeRpcs({ register(key, op) { handlers.set(key, op.handler); } }, {
    settings, paths, onStateChanged() {}, onBroadcastStage() {},
  });
  const patch = (accentHue) => handlers.get('settings.patch')({ theme: { params: { accentHue } } });
  const sidecar = async (hue) => {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ hue }))]), { method: 'POST' });
    const res = { writeHead(code) { assert.equal(code, 200); }, end() {} };
    assert.equal(await http.handleConfigAndThemeRoutes(req, res, new URL('http://localhost/api/theme'), {
      paths, settings, scheduleBroadcastDiff() {}, broadcastStage() {},
    }), true);
  };
  await sidecar(200);
  patch(240);
  assert.deepEqual(readdirSync(paths.cliDataDir), ['settings.json']);
  await theme('cli-sync');
  const first = read('current');
  patch(150);
  const second = read('current');
  assert.notEqual(second, first);
  await sidecar(210);
  const third = read('current');
  assert.notEqual(third, second);
  await theme('cli-stop');
  await sidecar(160);
  patch(90);
  assert.equal(read('current'), third);
});

test('Studio defaults, piano help and theme feedback fit a narrow terminal without truncating track IDs', async (t) => {
  const { env } = fixture(t);
  for (const columns of [16, 24, 42]) {
    for (const args of [['piano', '--help'], ['piano'], ['theme'], ['theme', 'obsidian']]) {
      let out = '';
      const code = await cli.runCli(args, {
        env, stdout: (s) => { out += s; }, stderr() {}, terminal: { isTTY: true, columns },
      });
      assert.equal(code, 0);
      assert.ok(out.trim().split('\n').every((line) => line.length <= columns), out);
      if (args[0] === 'piano') assert.match(out, /clair-de-lune/);
    }
  }
});

test('an unrelated sync metadata file cannot authorize writes or be silently replaced', async (t) => {
  const { dir, theme } = fixture(t);
  mkdirSync(dir);
  const marker = join(dir, '.oasis-sync');
  const foreign = '{"enabled":true,"files":{}}';
  writeFileSync(marker, foreign);
  assert.equal((await theme('cli-sync', 1)).ok, false);
  assert.deepEqual(readdirSync(dir), ['.oasis-sync']);
  assert.equal(readFileSync(marker, 'utf8'), foreign);
});

test('sidecar and embedded theme routes preserve local type and radius on preset changes', async t => {
  const { createStageRpcTransport } = await loadWorkspaceModule('stage-ui', 'modules/stage-rpc-transport');
  const { decodeThemeShareCode, encodeThemeShareCode, presetPatch } = await loadWorkspaceModule('studio-ui', 'components/theme-palette');
  function openStore() {
    const { paths } = fixture(t);
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ theme: {
      preset: 'mist', applyToHost: false, applyTypographyToHost: true,
      params: { fontFamily: 'Custom UI', fontWeightScale: 1.13, radiusScale: 1.35, surfaceGrain: true },
    } });
    return { paths, settings, scheduleBroadcastDiff() {}, broadcastStage() {}, onStateChanged() {}, onBroadcastStage() {} };
  }
  const side = openStore(), full = openStore();
  const handlers = new Map();
  rpc.registerTelemetrySettingsGitRuntimeRpcs({ register(key, op) { handlers.set(key, op.handler); } }, full);
  const workspace = createStageRpcTransport({
    getState: () => ({ config: full.settings.getConfig() }),
    bridge: { rpc: (method, params) => handlers.get(method)(params) },
  });
  const apply = async body => {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), { method: 'POST' });
    const res = { writeHead(code) { assert.equal(code, 200); }, end() {} };
    assert.equal(await http.handleConfigAndThemeRoutes(req, res, new URL('http://localhost/api/theme'), side), true);
    await workspace.updateTheme(body);
    const saved = side.settings.reloadConfig().theme;
    assert.deepEqual(saved, full.settings.reloadConfig().theme);
    assert.equal(saved.params.fontWeightScale, 1.13);
    assert.equal(saved.params.fontFamily, 'Custom UI');
    assert.equal(saved.applyToHost, false);
    assert.equal(saved.applyTypographyToHost, true);
    return saved.params;
  };
  const dark = await apply({ preset: 'onyx' });
  assert.equal(dark.radiusScale, 1.35);
  assert.equal(dark.flatBorderless, true);
  assert.equal(dark.mode, 'dark');
  assert.equal(dark.surfaceGrain, true);
  const tuned = await apply({ preset: 'onyx', hue: 333 });
  assert.deepEqual(await apply({ preset: 'onyx' }), tuned);
  assert.equal(tuned.accentHue, 333);
  const shared = decodeThemeShareCode(encodeThemeShareCode({ ...presetPatch('atelier'), editorialHeadings: true, radiusScale: 0.85 }));
  const imported = await apply(shared);
  assert.equal(imported.radiusScale, 0.85);
  assert.equal(imported.mode, 'auto');
  assert.equal(imported.editorialHeadings, true);
  assert.equal(imported.surfaceGrain, false);
  assert.equal(imported.surfaceHue, shared.surfaceHue);
  assert.equal(imported.stepDeltaL, shared.stepDeltaL);
  assert.equal(imported.inkWarmth, shared.inkWarmth);
});
