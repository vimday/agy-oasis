import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';
import { writeReleaseBundle } from '../scripts/package-release.mjs';

const { getRollbackInfo, rollbackPluginUpdate, saveRollbackSlot, applyPluginUpdate } = await loadWorkspaceModule('daemon');

function plugin(dir, version) {
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'plugin.json'), JSON.stringify({ name: 'agy-oasis', version }));
  fs.writeFileSync(path.join(dir, 'dist', 'agy-oasis.mjs'), '// ' + version);
  return dir;
}

function fixture(t) {
  const root = makeTempDir('oasis-update-recovery-');
  t.after(() => rmTempDir(root));
  const oasisHome = path.join(root, 'home');
  const live = plugin(path.join(root, 'plugins', 'agy-oasis'), '2.0.0');
  const env = { HOME: root, USERPROFILE: root, AGY_OASIS_PLUGIN_DIR: live, AGY_OASIS_BIN_DIR: path.join(root, 'bin') };
  const paths = { oasisHome };
  const opts = { paths, env, swapSleepMs: 0 };
  const slot = path.join(oasisHome, 'rollback', 'previous-plugin');
  return { root, oasisHome, live, slot, opts };
}

const entry = (dir) => path.join(dir, 'dist', 'agy-oasis.mjs');
const content = (dir) => fs.readFileSync(entry(dir), 'utf8');

for (const defect of ['missing', 'empty', 'directory']) {
  test('rollback leaves the working version intact when the previous CLI is ' + defect, async (t) => {
    const { live, opts, slot, oasisHome } = fixture(t);
    plugin(slot, '1.0.0');
    fs.unlinkSync(entry(slot));
    if (defect === 'empty') fs.writeFileSync(entry(slot), '');
    if (defect === 'directory') fs.mkdirSync(entry(slot));
    const info = getRollbackInfo(opts.paths);
    const result = await rollbackPluginUpdate(opts);
    assert.equal(content(live), '// 2.0.0');
    assert.equal(info.available, false);
    assert.equal(result.ok, false);
    assert.equal(fs.existsSync(path.join(oasisHome, 'update.lock')), false);
  });
}

test('a damaged copy made while staging a restore never replaces the live directory', async (t) => {
  const { live, slot, opts } = fixture(t);
  plugin(slot, '1.0.0');
  const copy = fs.cpSync;
  t.mock.method(fs, 'cpSync', (src, dst, options) => {
    copy(src, dst, options);
    if (src === slot) fs.unlinkSync(entry(dst));
  });
  const result = await rollbackPluginUpdate(opts);
  assert.equal(result.ok, false);
  assert.equal(content(live), '// 2.0.0');
  assert.equal(content(slot), '// 1.0.0');
});

test('a failed snapshot publication leaves the prior slot, metadata and source intact', async (t) => {
  const { root, oasisHome, opts, slot } = fixture(t);
  const backup = plugin(path.join(root, 'backup'), '2.0.0');
  assert.ok(await saveRollbackSlot(oasisHome, plugin(path.join(root, 'old'), '1.0.0'), '1.0.0', '2.0.0'));
  const original = getRollbackInfo(opts.paths);
  const rename = fs.renameSync;
  let failed = false;
  t.mock.method(fs, 'renameSync', (src, dst) => {
    if (!failed && dst === slot) { failed = true; throw new Error('snapshot error'); }
    rename(src, dst);
  });
  assert.equal(await saveRollbackSlot(oasisHome, backup, '2.0.0', '3.0.0'), false);
  assert.equal(failed, true);
  assert.deepEqual(getRollbackInfo(opts.paths), original);
  assert.equal(content(slot), '// 1.0.0');
  assert.equal(content(backup), '// 2.0.0');
});

function assertRecoveryCopy(oasisHome, name, result) {
  const staging = path.join(oasisHome, 'staging');
  const transactions = fs.readdirSync(staging);
  assert.equal(transactions.length, 1);
  const backup = path.join(staging, transactions[0], name);
  assert.equal(content(backup), '// 2.0.0');
  assert.ok(result.message.includes(backup));
  assert.equal(fs.existsSync(path.join(oasisHome, 'update.lock')), false);
}

test('a rollback with an unwritable metadata destination preserves the displaced working plugin', async (t) => {
  const { live, slot, opts, oasisHome } = fixture(t);
  plugin(slot, '1.0.0');
  fs.mkdirSync(path.join(oasisHome, 'rollback', 'meta.json'));
  const result = await rollbackPluginUpdate(opts);
  assert.equal(result.status, 'rolled_back');
  assert.equal(content(live), '// 1.0.0');
  assert.equal(content(slot), '// 1.0.0');
  assertRecoveryCopy(oasisHome, 'displaced', result);
});

function updateFixture(t) {
  const f = fixture(t);
  const src = plugin(path.join(f.root, 'release-plugin'), '3.0.0');
  for (const file of [
    'hooks.json', 'mcp_config.json', 'sidecars/oasis/sidecar.json', 'sidecars/oasis/main.mjs',
    'dist/mcp-server.mjs', 'dist/ui/card.html', 'dist/ui/cockpit.html', 'dist/ui/atelier.html',
    'dist/stage-ui.js', 'dist/studio-ui.js', 'dist/studio-visualizers.js', 'dist/ssh-remote-worker.mjs',
    'hooks/hook-fallback.mjs', 'rules/AGENTS.md', 'scripts/plugin-transaction.mjs',
  ]) {
    const dest = path.join(src, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, file.endsWith('sidecar.json') ? '{"env":{"AGY_OASIS_VERSION":"3.0.0"}}' : '{}');
  }
  const pkg = writeReleaseBundle({ pluginDir: src, outDir: path.join(f.root, 'release') });
  const phases = [];
  Object.assign(f.opts, {
    updateService: { repo: { owner: 'vimday', repo: 'agy-oasis' }, setInstallPhase: (phase) => phases.push(phase) },
    fetchFn: async () => new Response(fs.readFileSync(pkg.output)),
    bundleUrl: 'https://github.com/vimday/agy-oasis/releases/download/v3.0.0/' + pkg.fileName,
    sha256: pkg.sha256,
  });
  return { ...f, phases };
}

test('a blocked rollback directory cannot turn a completed install into an error or erase recovery data', async (t) => {
  const { opts, live, oasisHome, phases } = updateFixture(t);
  fs.mkdirSync(oasisHome);
  fs.writeFileSync(path.join(oasisHome, 'rollback'), 'busy');
  const result = await applyPluginUpdate(opts);
  assert.equal(result.status, 'completed', result.error);
  assert.equal(phases.at(-1), 'completed');
  assert.equal(content(live), '// 3.0.0');
  assertRecoveryCopy(oasisHome, 'previous', result);
});

test('nonessential state and restart failures report a successful swap without claiming a restart', async (t) => {
  const { opts, live, slot, oasisHome, phases } = updateFixture(t);
  fs.mkdirSync(path.join(oasisHome, 'update-state.json'), { recursive: true });
  const result = await applyPluginUpdate({ ...opts, scheduleRestart() { throw new Error('unavailable'); } });
  assert.equal(result.status, 'completed', result.error);
  assert.equal(phases.at(-1), 'completed');
  assert.match(result.message, /restart/i);
  assert.equal(content(live), '// 3.0.0');
  assert.equal(content(slot), '// 2.0.0');
  assert.deepEqual(fs.readdirSync(path.join(oasisHome, 'staging')), []);
});
