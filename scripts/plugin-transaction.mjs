// Both installers and both uninstallers use the same ownership and rollback rules.
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { request } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep, win32 as win32Path } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const win = process.platform === 'win32';
const env = process.env;
function isNode2214(bin) {
  try {
    fs.accessSync(bin, fs.constants.X_OK);
    const [maj = 0, min = 0] = execFileSync(bin, ['-p', 'process.versions.node'], { timeout: 2000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('.').map(Number);
    return maj > 22 || (maj === 22 && min >= 14);
  } catch { return false; }
}
function resolveRuntime() {
  const raw = process.execPath;
  if (win || !/(?:fnm_multishells|Antigravity Helper)/i.test(raw)) return raw;
  if (/fnm_multishells/i.test(raw)) { try { const real = fs.realpathSync(raw); if (real && !/fnm_multishells/i.test(real)) return real; } catch {} }
  return ['/Applications/Antigravity.app/Contents/Resources/app/bin/agy-node', '/Applications/Antigravity.app/Contents/Resources/bin/agy-node', '/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node'].find(isNode2214) || raw;
}
const runtime = resolveRuntime();
const home = resolve(env.HOME || env.USERPROFILE || homedir());
const plugin = resolve(env.AGY_OASIS_PLUGIN_DIR || join(home, '.gemini/config/plugins/agy-oasis'));
const customHome = env.AGY_OASIS_HOME?.trim() ? env.AGY_OASIS_HOME : undefined;
const state = resolve(customHome || join(home, '.gemini/oasis'));
const bin = resolve(env.AGY_OASIS_BIN_DIR || join(home, '.local/bin'));
const wrapper = join(bin, win ? 'agy-oasis.cmd' : 'agy-oasis');
const cli = join(plugin, 'dist/agy-oasis.mjs');
const distCandidate = resolve(import.meta.dirname, '../dist/plugin');
const standaloneCandidate = resolve(import.meta.dirname, '..');
const source = !fs.existsSync(join(distCandidate, 'plugin.json')) && fs.existsSync(join(standaloneCandidate, 'plugin.json'))
  ? standaloneCandidate
  : distCandidate;
const readJson = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const log = (s) => console.log('[agy-oasis] ' + s);

function contains(root, path) {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}

function checkDestinations(command) {
  if (contains(plugin, state) || contains(plugin, bin) || contains(plugin, home) ||
      contains(state, home) || contains(state, bin) || contains(state, plugin) ||
      (command === 'install' && contains(state, source)) || contains(state, join(home, '.gemini/config'))) {
    throw new Error('Plugin, CLI and data locations must be separate from one another and the user home.');
  }
  const existing = fs.lstatSync(plugin, { throwIfNoEntry: false });
  if (existing) {
    if (!existing.isDirectory()) throw new Error('Refusing to replace a different plugin at ' + plugin);
    if (fs.readdirSync(plugin).length) {
      let existingName = null;
      try { existingName = readJson(join(plugin, 'plugin.json')).name; } catch { existingName = null; }
      if (existingName !== 'agy-oasis' && !(command === 'uninstall' && existingName === null && basename(plugin) === 'agy-oasis')) {
        throw new Error('Refusing to replace a different plugin at ' + plugin);
      }
    }
  }
  const parent = dirname(plugin);
  if (command === 'install' && basename(plugin) === 'agy-oasis' && fs.existsSync(parent)) {
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      if (!/^-?\d{6,}$/.test(entry.name)) continue;
      const sibling = join(parent, entry.name);
      try {
        if (fs.statSync(sibling).isDirectory() && readJson(join(sibling, 'plugin.json')).name === 'agy-oasis') {
          throw new Error(`Oasis is already installed via Antigravity Marketplace at ${sibling}; uninstall it in Plugins Manager before installing manually.`);
        }
      } catch (e) {
        if (String(e?.message || '').includes('Antigravity Marketplace')) throw e;
      }
    }
  }
}

function checkWrapper() {
  const entry = fs.lstatSync(wrapper, { throwIfNoEntry: false });
  if (!entry) return;
  // Earlier releases installed a symlink, then a two-line shell launcher.
  if (entry.isSymbolicLink() && basename(fs.readlinkSync(wrapper)) === 'agy-oasis.mjs') return;
  if (entry.isFile() && entry.size < 16384) {
    const text = fs.readFileSync(wrapper, 'utf8');
    if (/^(?:#!\/usr\/bin\/env sh|@echo off)\r?\n/.test(text) &&
        /[\\/]dist[\\/]agy-oasis\.mjs["'] (?:"\$@"|%\*)\r?\n?$/.test(text)) return;
  }
  throw new Error('CLI path already in use. Move it or set AGY_OASIS_BIN_DIR first: ' + wrapper);
}

// Never signal a PID from a potentially stale server_info.json. Wait for the
// existing sidecar to checkpoint its database and retire its own info file.
async function stopSidecar() {
  // Match readLiveServerInfo: an isolated Oasis home must not stop the default app.
  const dirs = new Set([state]);
  if (env.PLUGIN_DATA?.trim()) dirs.add(resolve(env.PLUGIN_DATA));
  else if (!customHome) {
    dirs.add(resolve(env.AGY_APP_HOME || join(home, '.gemini/antigravity'), 'plugin_data/agy-oasis'));
    dirs.add(resolve(env.AGY_CLI_HOME || join(home, '.gemini/antigravity-cli'), 'plugin_data/agy-oasis'));
  }
  for (const dir of dirs) {
    const path = join(dir, 'server_info.json');
    try {
      const { port, token, owner } = readJson(path);
      if ((owner && owner !== 'sidecar') || !Number.isInteger(port) || port < 1 || port > 65535 || !token) continue;
      const accepted = await new Promise((done) => {
        const req = request({
          hostname: '127.0.0.1', port, method: 'POST', path: '/api/shutdown', agent: false,
          headers: { 'X-Sidecar-Token': token }, signal: AbortSignal.timeout(2000),
        }, (response) => { response.resume(); done(response.statusCode === 200); });
        req.on('error', () => done(false));
        req.end();
      });
      if (!accepted) continue;
      for (let i = 0; i < 35 && fs.existsSync(path) && readJson(path).token === token; i++) await delay(100);
    } catch { /* Missing, stale or already closed. */ }
  }
}

function quote(path) {
  if (win) return '"' + path + '"';
  return "'" + path.replaceAll("'", "'\\''") + "'";
}

function launcher() {
  const command = quote(runtime) + ' ' + quote(cli);
  return win
    ? '@echo off\r\nsetlocal DisableDelayedExpansion\r\nchcp 65001 >nul 2>&1\r\n' + command.replaceAll('%', '%%') + ' %*\r\n'
    : '#!/usr/bin/env sh\nexec ' + command + ' "$@"\n';
}

function prepare(stage) {
  fs.cpSync(source, stage, { recursive: true });
  const manifest = readJson(join(stage, 'plugin.json'));
  if (manifest.name !== 'agy-oasis') throw new Error('Unexpected plugin manifest.');
  const workspace = resolve(import.meta.dirname, '../package.json');
  const pkg = fs.existsSync(workspace) ? readJson(workspace) : null;
  const sidecarVersion = readJson(join(stage, 'sidecars/oasis/sidecar.json')).env?.AGY_OASIS_VERSION;
  if (typeof manifest.version !== 'string' || !manifest.version.trim() ||
      sidecarVersion !== manifest.version ||
      (pkg?.name === manifest.name && pkg.version !== manifest.version)) {
    throw new Error('Prebuilt plugin version mismatch. Rebuild dist/plugin or use a matching release bundle.');
  }
  for (const name of ['dist/agy-oasis.mjs', 'dist/mcp-server.mjs', 'dist/ui/card.html', 'dist/ui/cockpit.html',
    'dist/ui/atelier.html', 'dist/stage-ui.js', 'dist/studio-ui.js', 'dist/studio-visualizers.js',
    'sidecars/oasis/main.mjs', 'hooks/hook-fallback.mjs', 'scripts/plugin-transaction.mjs']) {
    const file = fs.statSync(join(stage, name));
    if (!file.isFile() || !file.size) throw new Error('Incomplete plugin build: ' + name);
  }
  const hook = './bin/agy-oasis-hook' + (win ? '.exe' : '');
  let native = false;
  if (fs.existsSync(join(stage, hook))) {
    try {
      if (!win) fs.chmodSync(join(stage, hook), 0o755);
      native = JSON.parse(execFileSync(join(stage, hook), ['--probe'], {
        timeout: 3000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
        env: win && env.SystemRoot ? { SystemRoot: env.SystemRoot } : {},
      })).ok === true;
    } catch { /* Use the bundled fallback on incompatible systems. */ }
  }
  if (!win) {
    for (const name of ['bin/OasisAudioCompanion', 'dist/agy-oasis.mjs', 'hooks/hook-fallback.mjs']) {
      if (fs.existsSync(join(stage, name))) fs.chmodSync(join(stage, name), 0o755);
    }
  }
  for (const manifest of ['hooks.json', 'mcp_config.json', 'sidecars/oasis/sidecar.json']) {
    const path = join(stage, manifest);
    const config = JSON.stringify(readJson(path), (key, value) => {
      if (key !== 'command' || typeof value !== 'string') return value;
      if (value === 'node') return runtime;
      if (native && value === 'node ./hooks/hook-fallback.mjs') return hook;
      return value.replace(/^node(?=\s)/, () => /[^\w./:@+\\-]/.test(runtime) ? quote(runtime) : runtime);
    }, 2);
    fs.writeFileSync(path, config + '\n');
  }
}

function validate(stage, agy) {
  if (!agy) return;
  const options = { timeout: 30000, stdio: ['ignore', 'ignore', 'inherit'] };
  if (win && !/\.exe$/i.test(agy)) {
    const psExe = win32Path.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-Command',
      '& $env:OASIS_VALIDATOR plugin validate $env:OASIS_STAGE --strict --json; exit $LASTEXITCODE'],
      { ...options, env: { ...env, OASIS_VALIDATOR: agy, OASIS_STAGE: stage } });
  } else {
    execFileSync(agy, ['plugin', 'validate', stage, '--strict', '--json'], options);
  }
}

function cleanup(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); }
  catch { console.warn('[agy-oasis] Could not clean temporary directory ' + dir); }
}

async function install(agy) {
  const pause = win ? Number(env.AGY_OASIS_SWAP_SLEEP_MS || 1500) : Number(env.AGY_OASIS_SWAP_SLEEP || 1.5) * 1000;
  if (!Number.isFinite(pause) || pause < 0) throw new Error('Invalid swap delay.');
  checkWrapper();
  const staging = join(state, 'staging');
  for (const dir of [staging, join(state, 'packs'), dirname(plugin), bin]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  // Keep both renames on the plugin volume and outside the watched plugins directory.
  const pluginsDir = fs.realpathSync(dirname(plugin));
  const sameVol = (a, b) => {
    const da = fs.statSync(a).dev, db = fs.statSync(b).dev;
    if (da && db) return da === db;
    return parse(fs.realpathSync(a)).root.toLowerCase() === parse(fs.realpathSync(b)).root.toLowerCase();
  };
  const localStage = sameVol(staging, pluginsDir);
  const parent = localStage ? staging : dirname(pluginsDir);
  if (!localStage && !sameVol(parent, pluginsDir)) {
    throw new Error('Set AGY_OASIS_HOME to a directory on the plugin volume outside ' + pluginsDir);
  }
  const root = fs.mkdtempSync(join(parent, localStage ? 'install-' : '.agy-oasis-install-'));
  const stage = join(root, 'agy-oasis');
  const backup = join(root, 'previous');
  let temporary;
  let committed = false;
  try {
    prepare(stage);
    // Publish the wrapper by rename on its own filesystem. No earlier step
    // truncates the working launcher or requires a successful theme export.
    temporary = fs.mkdtempSync(join(bin, '.agy-oasis-'));
    const shim = join(temporary, basename(wrapper));
    fs.writeFileSync(shim, launcher(), { mode: 0o755 });
    validate(stage, agy);
    await stopSidecar();
    const upgrade = fs.existsSync(plugin);
    // Arm signal guards BEFORE moving the existing plugin so an interrupt at any
    // point between backup rename and commit always rolls back cleanly with exit 1.
    const swapCancel = new AbortController();
    const onSwapSignal = () => swapCancel.abort(new Error('Install interrupted during plugin swap'));
    const swapSignals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
    for (const signal of swapSignals) process.on(signal, onSwapSignal);
    const renameRetry = async (src, dst) => {
      for (let i = 0; ; i++) {
        try { fs.renameSync(src, dst); return; }
        catch (e) {
          if (process.platform !== 'win32' || (e?.code !== 'EPERM' && e?.code !== 'EBUSY' && e?.code !== 'EACCES') || i >= 8) throw e;
          await delay(Math.min(250, 25 * (i + 1)));
        }
      }
    };
    let backedUp = false;
    let published = false;
    try {
      if (upgrade) {
        await renameRetry(plugin, backup);
        backedUp = true;
      }
      if (swapCancel.signal.aborted) throw swapCancel.signal.reason;
      if (upgrade && pause) await delay(pause, null, { signal: swapCancel.signal });
      if (swapCancel.signal.aborted) throw swapCancel.signal.reason;
      await renameRetry(stage, plugin);
      published = true;
      await renameRetry(shim, wrapper);
      committed = true;
    } catch (error) {
      if (published) await renameRetry(plugin, stage);
      if (backedUp) await renameRetry(backup, plugin);
      throw error;
    } finally {
      for (const signal of swapSignals) process.off(signal, onSwapSignal);
    }
  } finally {
    if (temporary) cleanup(temporary);
    if (!committed && fs.existsSync(backup)) console.warn('[agy-oasis] Original plugin preserved at ' + backup);
    else cleanup(root);
    try { fs.rmdirSync(staging); } catch { /* Other transactions may still be present. */ }
  }
  log('Installed ' + plugin);
  log('CLI launcher: ' + wrapper);
  const normPath = (p) => { const s = String(p || '').trim().replace(/^"(.*)"$/, '$1').replace(/[\\/]+$/, ''); return win ? s.toLowerCase() : s; };
  const rawPath = win ? (env.PATH ?? env.Path ?? env.path ?? '') : (env.PATH ?? '');
  if (!rawPath.split(win ? ';' : ':').some((p) => normPath(p) === normPath(bin))) log('Add ' + bin + ' to PATH to use the CLI.');
  log('Shared data: ' + state);
  log('Optional agy CLI themes: agy-oasis theme cli-sync');
}

async function uninstall(purge) {
  checkWrapper();
  await stopSidecar();
  fs.rmSync(wrapper, { force: true });
  fs.rmSync(plugin, { recursive: true, force: true });
  if (purge) fs.rmSync(state, { recursive: true, force: true });
  log('Uninstalled Oasis. ' + (purge ? 'Purged ' : 'Preserved ') + state);
}

try {
  const [command, arg] = process.argv.slice(2);
  if (command !== 'install' && command !== 'uninstall') throw new Error('Expected install or uninstall.');
  checkDestinations(command);
  if (command === 'install') await install(arg);
  else await uninstall(arg === '--purge');
} catch (error) {
  console.error('[agy-oasis] ' + error.message);
  process.exitCode = 1;
}
