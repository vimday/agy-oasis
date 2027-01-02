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

function stripJsComments(input) {
  let out = '';
  let inStr = null, escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i], next = input[i + 1];
    if (inStr) {
      out += ch;
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '\'' || ch === '"' || ch === '`') { inStr = ch; out += ch; continue; }
    if (ch === '/' && next === '/') {
      while (i < input.length && input[i] !== '\n') i++;
      if (i < input.length) out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out;
}

function findMatchingBrace(str, openIdx) {
  let depth = 0, inStr = null, escaped = false;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '\'' || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') { depth -= 1; if (depth === 0) return i; }
  }
  return -1;
}

function extractPinnedKeysBody(src) {
  const clean = stripJsComments(src);
  const start = clean.indexOf('OASIS_RELEASE_SIGNING_KEYS');
  const freezeMatch = start >= 0 ? /Object\s*\.\s*freeze\s*\(\s*\{/.exec(clean.slice(start)) : null;
  if (!freezeMatch) return null;
  const openBrace = start + freezeMatch.index + freezeMatch[0].length - 1;
  const endBrace = findMatchingBrace(clean, openBrace);
  return endBrace > openBrace ? clean.slice(openBrace + 1, endBrace) : null;
}

export function parsePinnedSigningKeysFromSource(src) {
  const body = extractPinnedKeysBody(src);
  if (body === null) return {};
  const out = {};
  const keyHeadRe = /(?:['"]([^'"]+)['"]|([A-Za-z0-9_-]+))\s*:\s*\{/g;
  const decodeStr = (s) => s.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\'/g, '\'').replace(/\\"/g, '"');
  let pos = 0;
  while (pos < body.length) {
    keyHeadRe.lastIndex = pos;
    const m = keyHeadRe.exec(body);
    if (!m) break;
    const key = m[1] || m[2];
    const blockStart = keyHeadRe.lastIndex - 1;
    const blockEnd = findMatchingBrace(body, blockStart);
    if (blockEnd <= blockStart) break;
    const block = body.slice(blockStart + 1, blockEnd);
    pos = blockEnd + 1;
    const strField = (name) => {
      const fm = new RegExp(`\\b${name}\\s*:\\s*(?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)"|\`([\\s\\S]*?)\`)`).exec(block);
      if (fm) return decodeStr(fm[1] ?? fm[2] ?? fm[3] ?? '');
      const arr = new RegExp(`\\b${name}\\s*:\\s*\\[([\\s\\S]*?)\\]\\s*\\.join\\(\\s*(?:'([^']*)'|"([^"]*)")\\s*\\)`).exec(block);
      if (arr) {
        const sep = decodeStr(arr[2] ?? arr[3] ?? '\n');
        const parts = [...arr[1].matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map((p) => decodeStr(p[1] ?? p[2] ?? ''));
        return parts.join(sep);
      }
      return '';
    };
    const keyId = strField('keyId') || key;
    const status = strField('status');
    const algorithm = strField('algorithm') || 'ed25519';
    const publicKeyPem = strField('publicKeyPem');
    const validFrom = strField('validFrom');
    const validUntil = strField('validUntil') || undefined;
    const scopesMatch = /\bscopes\s*:\s*\[([^\]]*)\]/.exec(block);
    const scopes = scopesMatch
      ? [...scopesMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((s) => s[1])
      : [];
    if (key && status && key === keyId) {
      out[key] = { keyId, algorithm, status, publicKeyPem, scopes, ...(validFrom ? { validFrom } : {}), ...(validUntil ? { validUntil } : {}) };
    }
  }
  return out;
}

async function loadPinnedSigningKeys() {
  const hasSrc = fs.existsSync(RELEASE_KEYS_SRC);
  const hasDist = fs.existsSync(RELEASE_KEYS_DIST);
  const distFresh = hasDist && (!hasSrc || fs.statSync(RELEASE_KEYS_DIST).mtimeMs >= fs.statSync(RELEASE_KEYS_SRC).mtimeMs);
  if (distFresh) {
    try {
      const mod = await import(pathToFileURL(RELEASE_KEYS_DIST).href);
      if (mod?.OASIS_RELEASE_SIGNING_KEYS && typeof mod.OASIS_RELEASE_SIGNING_KEYS === 'object') {
        return mod.OASIS_RELEASE_SIGNING_KEYS;
      }
    } catch {}
  }
  if (hasSrc) {
    const src = fs.readFileSync(RELEASE_KEYS_SRC, 'utf8');
    const body = extractPinnedKeysBody(src);
    if (body === null) {
      throw new Error('Failed to locate OASIS_RELEASE_SIGNING_KEYS Object.freeze({...}) in release-keys.ts (refusing fail-open).');
    }
    const parsed = parsePinnedSigningKeysFromSource(src);
    if (!Object.keys(parsed).length && /algorithm\s*:\s*['"]ed25519['"]/.test(body)) {
      throw new Error('Failed to parse pinned Ed25519 keys from release-keys.ts (refusing fail-open).');
    }
    return parsed;
  }
  return {};
}

const normalizePem = (pem) => String(pem || '').replace(/\r\n?/g, '\n').trim();

function isPinnedKeyValidAt(rec, nowMs = Date.now()) {
  const fromMs = Date.parse(rec.validFrom);
  if (!Number.isFinite(fromMs) || nowMs < fromMs) return false;
  if (rec.validUntil !== undefined) {
    const untilMs = Date.parse(rec.validUntil);
    if (!Number.isFinite(untilMs) || nowMs > untilMs) return false;
  }
  return true;
}

export async function signReleaseArtifacts({
  dir,
  version,
  privateKeyPem = process.env.OASIS_RELEASE_SIGNING_KEY_PEM || '',
  keyId = (process.env.OASIS_RELEASE_SIGNING_KEY_ID || 'oasis-release-2026').trim(),
  requireKey = false,
  pinnedKeys,
  nowMs = Date.now(),
} = {}) {
  const targetDir = path.resolve(dir);
  const pkgVersion = version || JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const trimmedPem = String(privateKeyPem || '').trim();
  const keys = pinnedKeys ?? await loadPinnedSigningKeys();
  const configuredPinned = Object.values(keys).filter((k) => k?.algorithm === 'ed25519');

  if (!trimmedPem) {
    if (requireKey || configuredPinned.length > 0) {
      throw new Error('OASIS_RELEASE_SIGNING_KEY_PEM is required because pinned release signing keys are configured.');
    }
    return { ok: true, signed: 0, skipped: true, reason: 'Stage 1: no pinned signing key configured; skipping .sig generation.' };
  }

  const privKey = createPrivateKey(trimmedPem);
  const pubKey = createPublicKey(privKey);
  const pubPem = normalizePem(pubKey.export({ type: 'spki', format: 'pem' }).toString());
  let pinnedRec = null;

  if (configuredPinned.length > 0) {
    pinnedRec = Object.hasOwn(keys, keyId) ? keys[keyId] : null;
    if (!pinnedRec || pinnedRec.status !== 'active') {
      throw new Error(`Signing keyId "${keyId}" is not an active pinned key in OASIS_RELEASE_SIGNING_KEYS.`);
    }
    if (!isPinnedKeyValidAt(pinnedRec, nowMs)) {
      throw new Error(`Signing keyId "${keyId}" is outside its validFrom/validUntil window.`);
    }
    if (!pinnedRec.publicKeyPem || normalizePem(pinnedRec.publicKeyPem) !== pubPem) {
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
    if (pinnedRec && (!Array.isArray(pinnedRec.scopes) || !pinnedRec.scopes.includes(meta.scope))) {
      throw new Error(`Signing keyId "${keyId}" is not authorized for scope "${meta.scope}" (${name}).`);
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
