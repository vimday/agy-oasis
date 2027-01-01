import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { dirname, join, delimiter } from 'node:path';
import { test } from 'node:test';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';

const win = process.platform === 'win32';
const suffix = win ? '.ps1' : '.sh';
const text = (file) => fs.readFileSync(file, 'utf8');
function write(file, content) {
  fs.mkdirSync(dirname(file), { recursive: true });
  fs.writeFileSync(file, content, { mode: 0o755 });
}

// Run the actual launch scripts on a synthetic prebuilt plugin. Mock only the
// external validator and the installed CLI, never stop an actual sidecar.
function fixture(t) {
  const dir = makeTempDir('oasis-install-');
  t.after(() => rmTempDir(dir));
  const root = join(dir, "Oasis test's $HOME");
  const src = join(root, 'dist/plugin');
  const dest = join(root, 'plugins/agy-oasis');
  const state = join(root, 'state');
  const tools = join(root, 'tools');
  const bin = join(root, 'bin');
  const wrapper = join(bin, win ? 'agy-oasis.cmd' : 'agy-oasis');
  const config = join(state, 'config.json');
  const marker = join(root, 'theme-sync');
  const version = join(dest, 'dist/agy-oasis.mjs');
  for (const file of ['install' + suffix, 'uninstall' + suffix, 'plugin-transaction.mjs']) {
    const body = text(join(ROOT, 'scripts', file));
    write(join(root, 'scripts', file), body);
    write(join(src, 'scripts', file), body);
  }
  write(config, '{"theme":"mist","volume":0.25}');
  write(join(state, 'packs/keep'), 'user pack');
  write(join(src, 'plugin.json'), '{"name":"agy-oasis","version":"2.21.0"}');
  write(join(src, 'hooks.json'), '{"command":"node ./hooks/hook-fallback.mjs"}');
  write(join(src, 'sidecars/oasis/sidecar.json'), '{"command":"node","env":{"AGY_OASIS_VERSION":"2.21.0"}}');
  write(join(src, 'mcp_config.json'), '{"command":"node"}');
  for (const file of ['hooks/hook-fallback.mjs', 'dist/studio-ui.js', 'dist/studio-visualizers.js', 'dist/stage-ui.js', 'dist/mcp-server.mjs', 'dist/ui/card.html', 'dist/ui/cockpit.html', 'dist/ui/atelier.html', 'sidecars/oasis/main.mjs']) {
    write(join(src, file), '// mock');
  }
  write(join(src, 'dist/agy-oasis.mjs'), `import fs from 'node:fs';
    if (process.argv.includes('cli-sync')) fs.writeFileSync(process.env.TEST_SYNC, 'unexpected');
    console.log(JSON.stringify(process.argv.slice(2)));`);
  const validator = `const fs = require('node:fs');
    const path = require('node:path');
    const args = process.argv.slice(2);
    const stage = args[2];
    if (args.join('|') !== ['plugin', 'validate', stage, '--strict', '--json'].join('|')) process.exit(30);
    const state = process.env.AGY_OASIS_HOME || path.join(process.env.HOME, '.gemini/oasis');
    const parent = process.env.TEST_EXTERNAL_STATE
      ? path.dirname(path.dirname(process.env.AGY_OASIS_PLUGIN_DIR)) : path.join(state, 'staging');
    if (fs.realpathSync(path.dirname(path.dirname(stage))) !== fs.realpathSync(parent)) process.exit(31);
    if (process.env.TEST_FAILURE === 'reject') process.exit(32);
    if (process.env.TEST_FAILURE === 'wrapper') {
      const bin = process.env.AGY_OASIS_BIN_DIR;
      for (const dir of fs.readdirSync(bin)) {
        if (dir.startsWith('.agy-oasis-')) fs.rmSync(path.join(bin, dir), { recursive: true });
      }
    }`;
  if (win) {
    write(join(tools, 'agy.cmd'), '@echo off\r\nnode "%~dp0validate.cjs" %*\r\n');
    write(join(tools, 'validate.cjs'), validator);
  } else write(join(tools, 'agy'), '#!/usr/bin/env node\n' + validator);
  const env = {
    ...process.env, HOME: root, USERPROFILE: root, AGY_OASIS_SKIP_BUILD: '1',
    AGY_OASIS_PLUGIN_DIR: dest, AGY_OASIS_HOME: state, AGY_OASIS_BIN_DIR: bin,
    AGY_APP_HOME: join(root, 'app'), AGY_CLI_HOME: join(root, 'cli'), PLUGIN_DATA: join(root, 'data'),
    AGY_OASIS_SWAP_SLEEP: '0', AGY_OASIS_SWAP_SLEEP_MS: '0', TEST_SYNC: marker,
  };
  // Windows normalizes environment variable names, including Path vs PATH.
  for (const key of Object.keys(env)) if (key.toUpperCase() === 'PATH') delete env[key];
  env.PATH = [tools, dirname(process.execPath), process.env.PATH].join(delimiter);
  const run = (command, { fail = '', args = [], installed = false } = {}) => {
    const script = join(installed ? dest : root, 'scripts', command + suffix);
    const result = spawnSync(win ? 'powershell.exe' : 'bash',
      [...(win ? ['-NoProfile', '-NonInteractive', '-File'] : []), script, ...args],
      { cwd: root, env: { ...env, TEST_FAILURE: fail }, encoding: 'utf8', timeout: 30000 });
    assert.equal(result.error, undefined);
    if (fail) assert.ok(result.status > 0, 'expected install failure ' + fail + ': ' + result.stdout);
    else assert.equal(result.status, 0, result.stderr + result.stdout);
    return result;
  };
  return { root, src, dest, state, bin, config, wrapper, version, marker, env, run };
}

test('prebuilt versions must be present and agree even without workspace metadata', (t) => {
  const { root, src, dest, run, version, env, wrapper } = fixture(t);
  delete env.AGY_OASIS_SKIP_BUILD;
  write(join(dest, 'plugin.json'), '{"name":"agy-oasis","version":"2.19.0"}');
  write(version, '// previous');
  const manifest = join(src, 'plugin.json');
  const sidecar = join(src, 'sidecars/oasis/sidecar.json');
  const validManifest = text(manifest), validSidecar = text(sidecar);
  const reject = (fail) => {
    const result = run('install', { fail });
    assert.match(result.stderr, /Prebuilt plugin version mismatch/, fail);
    assert.equal(text(version), '// previous');
    assert.equal(fs.existsSync(wrapper), false);
  };
  for (const value of ['2.20.0', '', null, undefined]) {
    write(sidecar, JSON.stringify({ command: 'node', env: { AGY_OASIS_VERSION: value } }));
    reject('invalid sidecar version ' + JSON.stringify(value));
  }
  write(sidecar, '{"command":"node"}');
  write(manifest, '{"name":"agy-oasis"}');
  reject('both versions missing');
  write(sidecar, '{"command":"node","env":{"AGY_OASIS_VERSION":" "}}');
  write(manifest, '{"name":"agy-oasis","version":" "}');
  reject('both versions blank');
  write(sidecar, validSidecar);
  write(manifest, validManifest);
  write(join(root, 'package.json'), '{"name":"agy-oasis","version":"2.22.0"}');
  reject('stale workspace bundle');
  write(join(root, 'package.json'), validManifest);
  run('install');
  assert.notEqual(text(version), '// previous');
});

test('repeat install preserves data, quotes CLI paths and never exports themes without a request', (t) => {
  const { run, config, version, wrapper, state, dest, marker, env } = fixture(t);
  const before = text(config);
  run('install');
  const shim = text(wrapper);
  write(version, '// old');
  run('install');
  assert.notEqual(text(version), '// old');
  assert.equal(text(wrapper), shim);
  assert.equal(text(config), before);
  assert.equal(text(join(state, 'packs/keep')), 'user pack');
  assert.equal(fs.existsSync(marker), false);
  assert.equal(JSON.parse(text(join(dest, 'mcp_config.json'))).command, process.execPath);
  const result = spawnSync(win ? 'cmd.exe' : wrapper,
    win ? ['/d', '/c', 'agy-oasis.cmd', 'scene', '--json'] : ['scene', '--json'],
    { env, cwd: dirname(wrapper), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), ['scene', '--json']);
  run('uninstall', { installed: true });
  assert.equal(fs.existsSync(wrapper), false);
  assert.equal(fs.existsSync(dest), false);
  assert.equal(text(config), before);
  assert.ok(fs.existsSync(join(state, 'packs/keep')));
  run('uninstall', { args: [win ? '-Purge' : '--purge'] });
  assert.equal(fs.existsSync(state), false);
});

test('isolated install and removal contact only the selected Oasis home and explicit plugin data', (t) => {
  const { root, state, env, run } = fixture(t);
  const observer = join(root, 'observe-shutdown.cjs');
  // Capture the actual shutdown targets without opening a socket or talking to a live sidecar.
  write(observer, `
    const { EventEmitter } = require('node:events');
    const fs = require('node:fs');
    require('node:http').request = ({ port }) => {
      fs.appendFileSync(process.env.TEST_SHUTDOWNS, port + '\\n');
      const request = new EventEmitter();
      request.end = () => request.emit('error', new Error('offline'));
      return request;
    };
    require('node:module').syncBuiltinESMExports();
  `);
  env.NODE_OPTIONS = '--require=' + JSON.stringify(observer);
  env.TEST_SHUTDOWNS = join(root, 'shutdown.log');
  const explicit = env.PLUGIN_DATA;
  delete env.PLUGIN_DATA;
  delete env.AGY_APP_HOME;
  function register(dir, port) {
    write(join(dir, 'server_info.json'), JSON.stringify({ port, token: 'test-sidecar', owner: 'sidecar' }));
  }
  register(state, 51001);
  register(explicit, 51002);
  register(join(root, '.gemini/antigravity/plugin_data/agy-oasis'), 51003);
  function check(expected) {
    write(env.TEST_SHUTDOWNS, '');
    run('install');
    run('uninstall');
    assert.deepEqual(text(env.TEST_SHUTDOWNS).trim().split('\n').map(Number), [...expected, ...expected]);
  }
  check([51001]);
  env.PLUGIN_DATA = explicit;
  check([51001, 51002]);
  delete env.PLUGIN_DATA;
  delete env.AGY_OASIS_HOME;
  register(join(root, '.gemini/oasis'), 51004);
  check([51004, 51003]);
});

test('keeping data on another volume stages the plugin and rollback on the destination volume', (t) => {
  const { root, run, env, dest, version, config } = fixture(t);
  const observer = join(root, 'external-state.cjs');
  write(observer, `
    const fs = require('node:fs');
    const path = require('node:path');
    const stat = fs.statSync;
    fs.statSync = (file, ...args) => {
      const info = stat(file, ...args);
      if (file === path.join(process.env.AGY_OASIS_HOME, 'staging')) info.dev += 1;
      return info;
    };
    require('node:module').syncBuiltinESMExports();
  `);
  env.NODE_OPTIONS = '--require=' + JSON.stringify(observer);
  env.TEST_EXTERNAL_STATE = '1';
  run('install');
  write(version, '// prior plugin');
  run('install', { fail: 'wrapper' });
  assert.equal(text(version), '// prior plugin');
  run('install');
  assert.notEqual(text(version), '// prior plugin');
  assert.deepEqual(fs.readdirSync(dirname(dest)), ['agy-oasis']);
  assert.ok(!fs.readdirSync(root).some(file => file.startsWith('.agy-oasis-install-')));
  assert.ok(fs.existsSync(config));
});

test('a rejected, incomplete or failed upgrade leaves the prior plugin and wrapper usable', (t) => {
  const { run, src, state, bin, version, wrapper } = fixture(t);
  run('install');
  write(version, '// previous');
  const shim = text(wrapper);
  for (const fail of ['reject', 'wrapper', 'missing']) {
    if (fail === 'missing') fs.unlinkSync(join(src, 'dist/mcp-server.mjs'));
    run('install', { fail });
    assert.equal(text(version), '// previous');
    assert.equal(text(wrapper), shim);
    assert.equal(fs.existsSync(join(state, 'staging')), false);
    assert.deepEqual(fs.readdirSync(bin), [win ? 'agy-oasis.cmd' : 'agy-oasis']);
  }
});

test('interrupting the watcher pause restores the original plugin', { skip: win }, async (t) => {
  const { root, run, env, wrapper, version } = fixture(t);
  run('install');
  write(version, '// prior install');
  const shim = text(wrapper);
  const child = spawn('bash', [join(root, 'scripts/install.sh')], {
    cwd: root, env: { ...env, AGY_OASIS_SWAP_SLEEP: '10' }, stdio: 'ignore', timeout: 16000,
  });
  const closed = once(child, 'close');
  for (let i = 0; i < 300 && fs.existsSync(version) && child.exitCode == null; i++) await delay(20);
  const swapping = !fs.existsSync(version);
  child.kill('SIGINT');
  const [code] = await closed;
  assert.ok(swapping, 'did not see the plugin swap');
  assert.equal(code, 1);
  assert.equal(text(wrapper), shim);
  assert.equal(text(version), '// prior install');
});

test('installation and removal leave unrelated plugin and command files alone', (t) => {
  const { run, dest, wrapper, config } = fixture(t);
  const id = join(dest, 'plugin.json');
  write(id, '{"name":"other-tool"}');
  for (const command of ['install', 'uninstall']) {
    run(command, { fail: 'foreign plugin' });
    assert.equal(text(id), '{"name":"other-tool"}');
  }
  fs.unlinkSync(id);
  write(wrapper, 'personal launcher');
  for (const command of ['install', 'uninstall']) {
    run(command, { fail: 'foreign wrapper' });
    assert.equal(text(wrapper), 'personal launcher');
    assert.ok(fs.existsSync(config));
  }
});
