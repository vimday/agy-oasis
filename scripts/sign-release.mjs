#!/usr/bin/env node
/**
 * Signs GitHub Release artifacts (`*.bundle.gz` and `*.zip`) with a detached versioned
 * Ed25519 JSON envelope (`format: 1`, canonical `agy-oasis-sig-v1` transcript) and immediately
 * self-verifies every generated `.sig` file (including pinned-key parity when keys are pinned).
 *
 * Stage 1 (no active pinned keys in release-keys.ts and no key env): skips cleanly and exits 0.
 * Stage 2 (active pinned keys or `--require-key`): fails closed if private key is absent or mismatched.
 *
 * Usage:
 *   node scripts/sign-release.mjs --dir release-assets [--version 3.0.0] [--require-key]
 */
import { createHash, createPrivateKey, createPublicKey, sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELEASE_KEYS_DIST = path.join(ROOT, 'packages', 'protocol', 'dist', 'release-keys.js');
const RELEASE_KEYS_SRC = path.join(ROOT, 'packages', 'protocol', 'src', 'release-keys.ts');

export function formatSigningTranscript({ scope, artifact, version, platform, sha256 }) {
  return Buffer.from([
    'agy-oasis-sig-v1',
    `scope=${scope}`,
    `artifact=${artifact}`,
    `version=${version}`,
    `platform=${platform || 'universal'}`,
    `sha256=${sha256.trim().toLowerCase()}`,
  ].join('\n') + '\n', 'utf8');
}

export function detectArtifactMeta(fileName, fallbackVersion) {
  if (fileName.startsWith('agy-oasis-v') && fileName.endsWith('.bundle.gz')) {
    let stem = fileName.slice('agy-oasis-v'.length, -'.bundle.gz'.length);
    let platform = 'universal';
    for (const p of ['darwin', 'linux', 'win32']) {
      if (stem.endsWith(`-${p}`)) {
        platform = p;
        stem = stem.slice(0, -(p.length + 1));
        break;
      }
    }
    if (/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(stem)) {
      return { scope: 'release-bundle', version: stem, platform };
    }
  }
  const zipPlat = /^agy-oasis-(?:v)?([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)-darwin-(?:universal|arm64|x64)\.zip$/.exec(fileName);
  if (zipPlat) {
    return { scope: 'macos-offline-zip', version: zipPlat[1], platform: 'darwin' };
  }
  const zipPlain = /^agy-oasis-(?:v)?([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)\.zip$/.exec(fileName);
  if (zipPlain) {
    return { scope: 'macos-offline-zip', version: zipPlain[1], platform: 'darwin' };
  }
  if (fileName.endsWith('.bundle.gz')) {
    return { scope: 'release-bundle', version: fallbackVersion, platform: 'universal' };
  }
  if (fileName.endsWith('.zip')) {
    return { scope: 'macos-offline-zip', version: fallbackVersion, platform: 'darwin' };
  }
  return null;
}

async function loadPinnedSigningKeys() {
  if (fs.existsSync(RELEASE_KEYS_DIST)) {
    try {
      const mod = await import(pathToFileURL(RELEASE_KEYS_DIST).href);
      if (mod?.OASIS_RELEASE_SIGNING_KEYS && typeof mod.OASIS_RELEASE_SIGNING_KEYS === 'object') {
        return mod.OASIS_RELEASE_SIGNING_KEYS;
      }
    } catch {}
  }
  try {
    const src = fs.readFileSync(RELEASE_KEYS_SRC, 'utf8');
    const start = src.indexOf('OASIS_RELEASE_SIGNING_KEYS');
    const freezeIdx = start >= 0 ? src.indexOf('Object.freeze({', start) : -1;
    const endIdx = freezeIdx >= 0 ? src.indexOf('});', freezeIdx) : -1;
    const body = freezeIdx >= 0 && endIdx > freezeIdx ? src.slice(freezeIdx, endIdx) : '';
    if (/status\s*:\s*['"]active['"]/.test(body) && /BEGIN PUBLIC KEY/.test(body)) {
      return { __pinned_source_active__: { status: 'active', algorithm: 'ed25519', scopes: ['release-bundle'], publicKeyPem: '' } };
    }
  } catch {}
  return {};
}

const normalizePem = (pem) => String(pem || '').replace(/\r\n?/g, '\n').trim();

export async function signReleaseArtifacts({
  dir,
  version,
  privateKeyPem = process.env.OASIS_RELEASE_SIGNING_KEY_PEM || '',
  keyId = (process.env.OASIS_RELEASE_SIGNING_KEY_ID || 'oasis-release-2026').trim(),
  requireKey = false,
  pinnedKeys,
} = {}) {
  const targetDir = path.resolve(dir);
  const pkgVersion = version || JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const trimmedPem = String(privateKeyPem || '').trim();
  const keys = pinnedKeys ?? await loadPinnedSigningKeys();
  const activePinned = Object.values(keys).filter((k) => k?.status === 'active');

  if (!trimmedPem) {
    if (requireKey || activePinned.length > 0) {
      throw new Error('OASIS_RELEASE_SIGNING_KEY_PEM is required because pinned release signing keys are active.');
    }
    return { ok: true, signed: 0, skipped: true, reason: 'Stage 1: no pinned signing key configured; skipping .sig generation.' };
  }

  const privKey = createPrivateKey(trimmedPem);
  const pubKey = createPublicKey(privKey);
  const pubPem = normalizePem(pubKey.export({ type: 'spki', format: 'pem' }).toString());

  if (activePinned.length > 0) {
    const pinnedRec = Object.hasOwn(keys, keyId) ? keys[keyId] : undefined;
    if (!pinnedRec || pinnedRec.status !== 'active') {
      throw new Error(`Signing keyId "${keyId}" is not an active pinned key in OASIS_RELEASE_SIGNING_KEYS.`);
    }
    if (pinnedRec.publicKeyPem && normalizePem(pinnedRec.publicKeyPem) !== pubPem) {
      throw new Error(`Signing private key does not match pinned public key for keyId "${keyId}".`);
    }
  }

  const entries = fs.readdirSync(targetDir).sort();
  const signedFiles = [];

  for (const name of entries) {
    if (name.endsWith('.sha256') || name.endsWith('.sig')) continue;
    const meta = detectArtifactMeta(name, pkgVersion);
    if (!meta) continue;
    if (version && meta.version !== version) {
      throw new Error(`Artifact "${name}" version (${meta.version}) does not match expected --version (${version}).`);
    }
    const full = path.join(targetDir, name);
    if (!fs.statSync(full).isFile()) continue;
    const bytes = fs.readFileSync(full);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const transcript = formatSigningTranscript({
      scope: meta.scope,
      artifact: name,
      version: meta.version,
      platform: meta.platform,
      sha256,
    });
    const sigB64 = cryptoSign(null, transcript, privKey).toString('base64');
    if (!cryptoVerify(null, transcript, pubPem, Buffer.from(sigB64, 'base64'))) {
      throw new Error(`Self-verification failed for ${name}`);
    }
    const envelope = {
      format: 1,
      algorithm: 'ed25519',
      keyId,
      scope: meta.scope,
      artifact: name,
      version: meta.version,
      platform: meta.platform,
      sha256,
      signedAt: new Date().toISOString(),
      signature: sigB64,
    };
    const sigPath = `${full}.sig`;
    fs.writeFileSync(sigPath, JSON.stringify(envelope, null, 2) + '\n', 'utf8');
    signedFiles.push({ artifact: name, sigFile: path.basename(sigPath), scope: meta.scope, version: meta.version, platform: meta.platform, sha256, keyId });
  }

  if (signedFiles.length === 0) {
    throw new Error(`No release artifacts (*.bundle.gz / *.zip) found to sign in ${targetDir}.`);
  }

  return { ok: true, signed: signedFiles.length, skipped: false, keyId, files: signedFiles };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : undefined;
  };
  const dir = getArg('--dir');
  if (!dir) {
    console.error('Usage: node scripts/sign-release.mjs --dir <release-assets> [--version X.Y.Z] [--require-key]');
    process.exit(1);
  }
  const result = await signReleaseArtifacts({
    dir,
    version: getArg('--version'),
    keyId: getArg('--key-id') || process.env.OASIS_RELEASE_SIGNING_KEY_ID || 'oasis-release-2026',
    requireKey: argv.includes('--require-key'),
  });
  console.log(JSON.stringify(result, null, 2));
}
