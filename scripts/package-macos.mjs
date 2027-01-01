// Package the existing strict build without recompiling or touching dist/plugin.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { dirname, join } from 'node:path';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const plugin = join(dist, 'plugin');
const json = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const check = (ok, reason) => { if (!ok) throw new Error(reason); };
const native = ['bin/agy-oasis-hook', 'bin/OasisAudioCompanion'];
const installers = ['scripts/install.sh', 'scripts/uninstall.sh', 'scripts/plugin-transaction.mjs'];
const PET_CHARS = 'pup|golden|whale|rocky|joi|tars|claude|gemini|chatgpt|grok';
const PET_ASSET_RE = new RegExp(`^assets/pet/(?:(?:${PET_CHARS})\\.(?:png|webp)|(?:${PET_CHARS})/(?:[a-z][a-z0-9_]{1,19}\\.(?:png|webp)|(?:atlas|oasis-pet|companion)\\.json)|joi/joi-(?:idle|talk)\\.mov)$`);
const NATIVE_THEME_RE = /^themes\/oasis-[a-z0-9-]+\.json$/;
const basePayload = [
  ...native, ...installers, 'scripts/install.ps1', 'scripts/uninstall.ps1', 'README.md', 'plugin.json',
  'assets/logo.svg', 'dist/agy-oasis.mjs', 'dist/mcp-server.mjs', 'dist/ssh-remote-worker.mjs',
  'dist/ui/card.html', 'dist/ui/cockpit.html', 'dist/ui/atelier.html',
  'dist/stage-ui.js', 'dist/studio-ui.js', 'dist/studio-visualizers.js', 'hooks.json', 'hooks/hook-fallback.mjs', 'mcp_config.json',
  'sidecars/oasis/main.mjs', 'sidecars/oasis/sidecar.json', 'rules/AGENTS.md',
  'skills/branch-session/SKILL.md', 'skills/oasis-atelier/SKILL.md',
];
let resolvedPayload = [...basePayload];

function inventory(dir, built = false) {
  const files = [];
  function walk(rel) {
    for (const entry of fs.readdirSync(join(dir, rel), { withFileTypes: true })) {
      const name = join(rel, entry.name);
      if (built && (/^(?:\.DS_Store|\._.*|__MACOSX|Thumbs\.db)$/.test(entry.name) || name === 'bin/agy-oasis-hook.exe')) continue;
      if (entry.isDirectory()) walk(name);
      else {
        check(entry.isFile(), 'Unexpected link or special file: ' + name);
        files.push(name);
      }
    }
  }
  walk('');
  return files.sort();
}

function verifyBuild() {
  check(process.platform === 'darwin' && ['x64', 'arm64'].includes(process.arch), 'Requires a supported macOS host.');
  const files = inventory(plugin, true);
  const petFiles = files.filter((name) => PET_ASSET_RE.test(name));
  const themeFiles = files.filter((name) => NATIVE_THEME_RE.test(name));
  resolvedPayload = [...basePayload, ...petFiles, ...themeFiles];
  for (const name of files) check(resolvedPayload.includes(name), 'Unexpected plugin file: ' + name);
  for (const name of resolvedPayload) {
    check(files.includes(name) && fs.statSync(join(plugin, name)).size > 0, 'Missing or empty plugin file: ' + name);
  }
  check(themeFiles.length >= 28 && themeFiles.length <= 32, `Expected 28..32 native themes, found ${themeFiles.length}`);
  for (const ch of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars', 'claude', 'gemini', 'chatgpt', 'grok']) {
    check(
      petFiles.some((f) => f.startsWith(`assets/pet/${ch}/`) || f === `assets/pet/${ch}.png` || f === `assets/pet/${ch}.webp`),
      `Missing bundled pet asset for character: ${ch}`,
    );
  }
  for (const clip of ['assets/pet/joi/joi-idle.mov', 'assets/pet/joi/joi-talk.mov']) {
    const buf = fs.readFileSync(join(plugin, clip));
    const hvc1Idx = buf.indexOf(Buffer.from('hvc1'));
    const depth = hvc1Idx >= 0 && hvc1Idx + 80 <= buf.length ? buf.readUInt16BE(hvc1Idx + 78) : 0;
    check(depth === 32 && buf.includes(Buffer.from('almo')), `${clip} must be Apple HEVC-with-Alpha (depth=32 + almo atom)`);
  }
  const { version } = json(join(root, 'package.json'));
  const manifest = json(join(plugin, 'plugin.json'));
  const sidecar = json(join(plugin, 'sidecars/oasis/sidecar.json'));
  check(manifest.name === 'agy-oasis' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version) &&
    manifest.version === version && sidecar.env?.AGY_OASIS_VERSION === version, 'Inconsistent release version or plugin name.');
  const requireUniversal = process.env.AGY_OASIS_REQUIRE_UNIVERSAL === '1' || process.argv.includes('--universal');
  let allUniversal = true;
  for (const name of native) {
    const binary = join(plugin, name);
    const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
    const slices = execFileSync('/usr/bin/lipo', ['-archs', binary], { encoding: 'utf8' }).trim().split(/\s+/);
    check(slices.includes(arch), name + ' does not contain ' + arch);
    const hasBoth = slices.includes('arm64') && slices.includes('x86_64');
    if (requireUniversal) check(hasBoth, name + ' must be universal (arm64 + x86_64), got: ' + slices.join(' '));
    allUniversal = allUniversal && hasBoth;
    fs.accessSync(binary, fs.constants.X_OK);
    execFileSync('/usr/bin/codesign', ['--verify', '--strict', '--all-architectures', binary]);
    const probe = JSON.parse(execFileSync(binary, ['--probe'], { encoding: 'utf8', timeout: 5000 }));
    check(probe.ok === true && probe.version === version, 'Native probe or version mismatch: ' + name);
  }
  const suffix = process.argv.includes('--rc') ? '-rc' : '';
  const archLabel = (process.argv.includes('--universal') && allUniversal) ? 'universal' : process.arch;
  return 'agy-oasis-' + version + suffix + '-darwin-' + archLabel;
}

function assemble(directory) {
  function copy(from, name) {
    const path = join(directory, name);
    fs.mkdirSync(dirname(path), { recursive: true });
    fs.copyFileSync(from, path);
    fs.chmodSync(path, name.endsWith('.sh') || (fs.statSync(from).mode & 0o111) ? 0o755 : 0o644);
    check(fs.readFileSync(path).equals(fs.readFileSync(from)), 'Copy differs: ' + name);
  }
  copy(join(root, 'LICENSE'), 'LICENSE');
  for (const name of resolvedPayload) copy(join(plugin, name), 'dist/plugin/' + name);
  for (const name of installers) copy(join(plugin, name), name);
  for (const action of ['install', 'uninstall']) {
    fs.writeFileSync(join(directory, action + '.sh'), [
      '#!/bin/sh', 'set -eu', 'cd "$(dirname "$0")"', 'export AGY_OASIS_SKIP_BUILD=1',
      'exec /bin/bash "./scripts/' + action + '.sh" "$@"', '',
    ].join('\n'), { mode: 0o755 });
  }
  fs.writeFileSync(join(directory, 'README.md'), [
    '# Oasis for macOS', '',
    'This local macOS release package requires macOS 13 or later and Node.js 22.14.0 or later (or a compatible agy-node).',
    'The native tools are ad hoc signed. This build has not been notarized by Apple.', '',
    'Open this folder in Terminal and run `./install.sh`. The plugin is already built.',
    'Run `./uninstall.sh` to remove the plugin and retain your personal settings and packs.', '',
    'See [the plugin guide](dist/plugin/README.md) for controls and shortcuts.', '',
    '## 简体中文', '',
    '本 macOS 离线安装包需要 macOS 13 或更高版本，以及 Node.js 22.14.0 或更高版本（或兼容的 agy-node）。',
    '原生组件使用本地临时签名，尚未经过 Apple 公证。', '',
    '用终端打开本目录，运行 `./install.sh` 即可安装，无需重新编译。',
    '运行 `./uninstall.sh` 可卸载插件，默认保留个人设置和扩展包。', '',
  ].join('\n'));
}

function pack() {
  const name = verifyBuild();
  const work = fs.mkdtempSync(join(dist, '.package-'));
  try {
    const folder = join(work, name);
    const archive = join(work, name + '.zip');
    const unpacked = join(work, 'unpacked');
    const env = { PATH: '/usr/bin:/bin', COPYFILE_DISABLE: '1' };
    assemble(folder);
    const expected = inventory(folder).map((path) => join(name, path));
    execFileSync('/usr/bin/zip', ['-q', '-X', archive, ...expected], { cwd: work, env });
    execFileSync('/usr/bin/unzip', ['-q', archive, '-d', unpacked], { env });
    check(JSON.stringify(inventory(unpacked)) === JSON.stringify(expected), 'Archive inventory mismatch.');
    for (const file of expected) {
      const src = join(work, file);
      const dest = join(unpacked, file);
      check(fs.readFileSync(src).equals(fs.readFileSync(dest)) &&
        ((fs.statSync(src).mode ^ fs.statSync(dest).mode) & 0o100) === 0, 'Bad archive entry: ' + file);
    }
    const sha256 = createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
    fs.writeFileSync(archive + '.sha256', sha256 + '  ' + name + '.zip\n');
    const output = join(dist, name + '.zip');
    fs.renameSync(archive, output);
    fs.renameSync(archive + '.sha256', output + '.sha256');
    console.log(JSON.stringify({ output, sha256, files: expected.length }));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

try { pack(); }
catch (error) { console.error('[agy-oasis] ' + error.message); process.exitCode = 1; }
