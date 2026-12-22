import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { ROOT, makeTempDir, rmTempDir } from './_helpers.mjs';

const mac = { skip: process.platform !== 'darwin' };
function fixture(t) {
  const dir = makeTempDir('oasis-rc-');
  t.after(() => rmTempDir(dir));
  const work = join(fs.realpathSync(dir), 'Local release');
  const home = join(work, 'Test home');
  const plugin = join(work, 'dist/plugin');
  const script = join(work, 'scripts/package-macos.mjs');
  const tools = join(work, 'tools');
  for (const path of [join(work, 'scripts'), home, tools]) fs.mkdirSync(path, { recursive: true });
  for (const path of ['LICENSE', 'package.json', 'scripts/package-macos.mjs']) fs.copyFileSync(join(ROOT, path), join(work, path));
  fs.cpSync(join(ROOT, 'dist/plugin'), plugin, { recursive: true });
  fs.symlinkSync(process.execPath, join(tools, 'node'));
  fs.writeFileSync(join(tools, 'agy'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const options = {
    encoding: 'utf8', cwd: work, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000,
    env: { HOME: home, USERPROFILE: home, PATH: tools + ':/usr/bin:/bin', AGY_OASIS_SWAP_SLEEP: '0' },
  };
  const pack = (...extra) => JSON.parse(execFileSync(process.execPath, [script, ...extra], options));
  return { work, plugin, home, options, pack };
}

test('the macOS release installs from its ZIP without building and uninstalls under a disposable HOME', mac, (t) => {
  const { work, plugin, home, options, pack } = fixture(t);
  for (const path of ['.DS_Store', 'bin/._hook', 'bin/agy-oasis-hook.exe']) fs.writeFileSync(join(plugin, path), 'ignore');
  const { version } = JSON.parse(fs.readFileSync(join(work, 'package.json')));
  const name = 'agy-oasis-' + version + '-darwin-' + process.arch;
  const { output } = pack();
  assert.equal(output, join(work, 'dist', name + '.zip'));
  const rcName = 'agy-oasis-' + version + '-rc-darwin-' + process.arch;
  assert.equal(pack('--rc').output, join(work, 'dist', rcName + '.zip'));
  const sha = createHash('sha256').update(fs.readFileSync(output)).digest('hex');
  assert.equal(fs.readFileSync(output + '.sha256', 'utf8'), sha + '  ' + name + '.zip\n');
  const entries = execFileSync('/usr/bin/unzip', ['-Z1', output], options);
  assert.doesNotMatch(entries, /__MACOSX|\.DS_Store|\._hook|\.exe\b/);
  execFileSync('/usr/bin/unzip', ['-q', output], options);
  const kit = join(work, name);
  assert.deepEqual(fs.readFileSync(join(kit, 'LICENSE')), fs.readFileSync(join(ROOT, 'LICENSE')));
  const installed = join(home, '.gemini/config/plugins/agy-oasis');
  execFileSync(join(kit, 'install.sh'), [], options);
  assert.deepEqual(fs.readFileSync(join(installed, 'dist/agy-oasis.mjs')), fs.readFileSync(join(plugin, 'dist/agy-oasis.mjs')));
  const cli = join(home, '.local/bin/agy-oasis');
  assert.match(execFileSync(cli, ['--help'], options), /agy-oasis/);
  execFileSync(join(kit, 'uninstall.sh'), [], options);
  assert.ok(!fs.existsSync(installed) && !fs.existsSync(cli));
  assert.ok(fs.existsSync(join(home, '.gemini/oasis/packs')));
});

test('a macOS candidate rejects mismatched metadata, missing entrypoints and non-native artifacts', mac, (t) => {
  const { work, plugin, pack } = fixture(t);
  const manifest = join(plugin, 'plugin.json');
  const original = fs.readFileSync(manifest);
  fs.writeFileSync(manifest, '{"name":"agy-oasis","version":"0.0.0"}');
  assert.throws(pack, /Inconsistent release version/);
  fs.writeFileSync(manifest, original);
  const hook = join(plugin, 'bin/agy-oasis-hook');
  const audio = join(plugin, 'bin/OasisAudioCompanion');
  const originalHook = fs.readFileSync(hook);
  execFileSync('/usr/bin/codesign', ['--remove-signature', hook]);
  assert.throws(pack, /codesign/);
  fs.writeFileSync(hook, originalHook);
  fs.writeFileSync(audio, 'invalid');
  assert.throws(pack, /lipo|OasisAudioCompanion/);
  fs.unlinkSync(join(plugin, 'scripts/plugin-transaction.mjs'));
  assert.throws(pack, /Missing or empty plugin file/);
  assert.deepEqual(fs.readdirSync(join(work, 'dist')), ['plugin']);
});
