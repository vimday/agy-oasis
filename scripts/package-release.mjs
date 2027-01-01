#!/usr/bin/env node
/**
 * Packages the built `dist/plugin/` directory into a self-verifying, SHA-256 signed
 * in-app update bundle (`agy-oasis-v<version>[-<platform>].bundle.gz` + `.sha256`).
 *
 * Usage:
 *   node scripts/package-release.mjs [--platform darwin|linux|win32|universal] [--out-dir dist/release]
 */
import { createHash, sign as cryptoSign } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_PLUGIN_DIR = path.join(ROOT, 'dist', 'plugin');
const MAX_BUNDLE_RAW_BYTES = 48 * 1024 * 1024;
const PACKAGE_ID = 'agy-oasis';
const REQUIRED_FILES = [
  'plugin.json',
  'hooks.json',
  'mcp_config.json',
  'sidecars/oasis/sidecar.json',
  'sidecars/oasis/main.mjs',
  'dist/agy-oasis.mjs',
  'dist/mcp-server.mjs',
  'dist/ui/card.html',
  'dist/ui/cockpit.html',
  'dist/ui/atelier.html',
  'dist/stage-ui.js',
  'dist/studio-ui.js',
  'dist/studio-visualizers.js',
  'dist/ssh-remote-worker.mjs',
  'hooks/hook-fallback.mjs',
  'rules/AGENTS.md',
  'scripts/plugin-transaction.mjs',
];

const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex');

export function isSafeBundlePath(relPath) {
  if (typeof relPath !== 'string' || !relPath || relPath.length >= 240) return false;
  if (relPath.includes('\\') || relPath.includes(':') || relPath.startsWith('/')) return false;
  const parts = relPath.split('/');
  if (!parts[0] || parts[0].startsWith('.')) return false;
  return parts.every(
    (p) =>
      p && p !== '.' && p !== '..' &&
      !/[ .]$/.test(p) &&
      !/[\x00-\x1f<>"|?*]/.test(p) &&
      !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p),
  );
}

const VALID_PLATFORMS = new Set(['universal', 'darwin', 'linux', 'win32']);
const PLATFORM_REQUIRED_BINS = {
  universal: [],
  darwin: ['bin/agy-oasis-hook', 'bin/OasisAudioCompanion'],
  linux: ['bin/agy-oasis-hook'],
  win32: ['bin/agy-oasis-hook.exe'],
};

export function collectReleaseBundle(pluginDir = DEFAULT_PLUGIN_DIR, opts = {}) {
  const platform = opts.platform || 'universal';
  if (!VALID_PLATFORMS.has(platform)) {
    throw new Error(`Invalid release platform "${platform}" (expected universal|darwin|linux|win32)`);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8'));
  const sidecar = JSON.parse(fs.readFileSync(path.join(pluginDir, 'sidecars', 'oasis', 'sidecar.json'), 'utf8'));
  const version = String(manifest.version || '').trim();
  if (manifest.name !== PACKAGE_ID || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`Invalid plugin.json identity/version: ${manifest.name}@${version}`);
  }
  if (sidecar.env?.AGY_OASIS_VERSION !== version) {
    throw new Error(`sidecar.json version (${sidecar.env?.AGY_OASIS_VERSION}) !== plugin.json (${version})`);
  }

  const files = [];
  let totalBytes = 0;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db' || entry.name.startsWith('._')) continue;
      const full = path.join(dir, entry.name);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) throw new Error(`Release bundle refuses symlink: ${full}`);
      if (st.isDirectory()) { walk(full); continue; }
      if (!st.isFile()) throw new Error(`Unsupported entry in plugin dir: ${full}`);
      const rel = path.relative(pluginDir, full).replaceAll('\\', '/');
      if (!isSafeBundlePath(rel)) throw new Error(`Unsafe bundle path: ${rel}`);
      if (platform === 'universal' && (rel.startsWith('bin/') || /^assets\/pet\/joi\/joi-(?:idle|talk)\.mov$/.test(rel))) continue;
      if (platform === 'darwin' && rel === 'bin/agy-oasis-hook.exe') continue;
      if (platform === 'linux' && (rel === 'bin/agy-oasis-hook.exe' || rel === 'bin/OasisAudioCompanion' || /^assets\/pet\/joi\/joi-(?:idle|talk)\.mov$/.test(rel))) continue;
      if (platform === 'win32' && (rel === 'bin/agy-oasis-hook' || rel === 'bin/OasisAudioCompanion' || /^assets\/pet\/joi\/joi-(?:idle|talk)\.mov$/.test(rel))) continue;
      const bytes = fs.readFileSync(full);
      totalBytes += bytes.length;
      if (totalBytes > MAX_BUNDLE_RAW_BYTES) throw new Error('Release bundle exceeds 48 MiB raw cap');
      const executable = Boolean(st.mode & 0o111) || rel.endsWith('.sh') || rel.startsWith('bin/');
      files.push({ path: rel, sha256: sha256Hex(bytes), executable, data: bytes.toString('base64') });
    }
  }
  walk(pluginDir);

  const present = new Set(files.map((f) => f.path));
  for (const req of [...REQUIRED_FILES, ...(PLATFORM_REQUIRED_BINS[platform] ?? [])]) {
    if (!present.has(req)) throw new Error(`Missing required release file: ${req}`);
  }

  return { format: 1, id: PACKAGE_ID, version, platform, createdAt: new Date().toISOString(), files };
}

export function writeReleaseBundle({
  pluginDir = DEFAULT_PLUGIN_DIR,
  outDir = path.join(ROOT, 'dist', 'release'),
  platform = 'universal',
  signKeyPem = process.env.OASIS_RELEASE_SIGNING_KEY_PEM || '',
} = {}) {
  const bundle = collectReleaseBundle(pluginDir, { platform });
  const encoded = gzipSync(Buffer.from(JSON.stringify(bundle), 'utf8'), { level: 9 });
  // Round-trip self-check
  const check = JSON.parse(gunzipSync(encoded, { maxOutputLength: 72 * 1024 * 1024 }).toString('utf8'));
  if (check.version !== bundle.version || check.files.length !== bundle.files.length) {
    throw new Error('Release bundle gzip self-check failed');
  }
  const sha256 = sha256Hex(encoded);
  const suffix = platform === 'universal' ? '' : `-${platform}`;
  const fileName = `${PACKAGE_ID}-v${bundle.version}${suffix}.bundle.gz`;
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, fileName);
  fs.writeFileSync(outPath, encoded);
  fs.writeFileSync(`${outPath}.sha256`, `${sha256}  ${fileName}\n`, 'utf8');
  let sigPath;
  const trimmedKey = String(signKeyPem || '').trim();
  if (trimmedKey) {
    const keyId = (process.env.OASIS_RELEASE_SIGNING_KEY_ID || 'oasis-release-2026').trim();
    const transcript = Buffer.from([
      'agy-oasis-sig-v1',
      'scope=release-bundle',
      `artifact=${fileName}`,
      `version=${bundle.version}`,
      `platform=${platform}`,
      `sha256=${sha256}`,
    ].join('\n') + '\n', 'utf8');
    const sigB64 = cryptoSign(null, transcript, trimmedKey).toString('base64');
    const envelope = {
      format: 1, algorithm: 'ed25519', keyId, scope: 'release-bundle',
      artifact: fileName, version: bundle.version, platform, sha256,
      signedAt: new Date().toISOString(), signature: sigB64,
    };
    sigPath = `${outPath}.sig`;
    fs.writeFileSync(sigPath, JSON.stringify(envelope, null, 2) + '\n', 'utf8');
  }
  return {
    ok: true, version: bundle.version, platform, fileName, output: outPath, sha256,
    ...(sigPath ? { sigOutput: sigPath } : {}), bytes: encoded.length, fileCount: bundle.files.length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : undefined;
  };
  const platform = getArg('--platform') || 'universal';
  const outDir = getArg('--out-dir') ? path.resolve(getArg('--out-dir')) : path.join(ROOT, 'dist', 'release');
  const pluginDir = getArg('--plugin-dir') ? path.resolve(getArg('--plugin-dir')) : DEFAULT_PLUGIN_DIR;
  const signKeyFile = getArg('--sign-key');
  const signKeyPem = signKeyFile ? fs.readFileSync(path.resolve(signKeyFile), 'utf8') : (process.env.OASIS_RELEASE_SIGNING_KEY_PEM || '');
  console.log(JSON.stringify(writeReleaseBundle({ pluginDir, outDir, platform, signKeyPem }), null, 2));
}
