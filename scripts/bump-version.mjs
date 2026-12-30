#!/usr/bin/env node
/**
 * Synchronizes the `agy-oasis` SemVer version across all manifests, protocol constants,
 * and native C / Swift probes from a single command:
 *   npm run version:bump -- 1.0.1
 *   npm run version:bump -- --check
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

const JSON_MANIFESTS = [
  'package.json',
  'plugin/plugin.json',
  ...fs.readdirSync(path.join(ROOT, 'packages'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, 'packages', d.name, 'package.json')))
    .map((d) => `packages/${d.name}/package.json`),
];

const TEXT_REPLACEMENTS = [
  { file: 'plugin/sidecars/oasis/sidecar.json', re: /("AGY_OASIS_VERSION"\s*:\s*")([^"]+)(")/g },
  { file: 'packages/protocol/src/constants.ts', re: /(export const OASIS_PROTOCOL_VERSION = ')([^']+)(' as const;)/g },
  { file: 'packages/cli/src/hook-fallback.mjs', re: /(const HOOK_VERSION = ')([^']+)(';)/g },
  { file: 'native/hook-probe/agy-oasis-hook.c', re: /(#define OASIS_HOOK_VERSION ")([^"]+)(")/g },
  { file: 'native/hook-probe/build.sh', re: /(\{"ok":true,"version":")([^"]+)("\})/g },
  { file: 'native/audio-macos/OasisAudioCompanion.swift', re: /(private let companionVersion = ")([^"]+)(")/g },
  { file: 'native/audio-macos/build.sh', re: /(assert probe\["version"\] == ")([^"]+)(")/g },
  { file: 'native/audio-macos/build.sh', re: /("version": ")([^"]+)("\}, r1)/g },
  { file: 'README.md', re: /(badge\/release-v)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)(-1B5DAF)/g },
  { file: 'README.md', re: /(alt="Release v)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)(")/g },
  { file: 'README.md', re: /(Verified Baseline \(`v)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)(`\))/g },
  { file: 'README.zh-CN.md', re: /(badge\/版本-v)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)(-1B5DAF)/g },
  { file: 'README.zh-CN.md', re: /(alt="版本 v)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)(")/g },
  { file: 'README.zh-CN.md', re: /(实测基线（`v)([0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?)(`）)/g },
];

function checkConsistency() {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const expected = rootPkg.version;
  const mismatches = [];
  for (const rel of JSON_MANIFESTS) {
    const v = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')).version;
    if (v !== expected) mismatches.push(`${rel}: ${v} !== ${expected}`);
  }
  for (const { file, re } of TEXT_REPLACEMENTS) {
    const content = fs.readFileSync(path.join(ROOT, file), 'utf8');
    let matched = false;
    for (const m of content.matchAll(re)) {
      matched = true;
      if (m[2] !== expected) mismatches.push(`${file}: ${m[2]} !== ${expected}`);
    }
    if (!matched) mismatches.push(`${file}: version pattern not found`);
  }
  const lockPath = path.join(ROOT, 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (lock.version !== expected) mismatches.push(`package-lock.json: ${lock.version} !== ${expected}`);
    if (lock.packages?.['']?.version && lock.packages[''].version !== expected) {
      mismatches.push(`package-lock.json[""]: ${lock.packages[''].version} !== ${expected}`);
    }
    for (const [k, entry] of Object.entries(lock.packages ?? {})) {
      if (/^packages\/[^/]+$/.test(k) && entry && typeof entry === 'object' && entry.version !== expected) {
        mismatches.push(`package-lock.json[${k}]: ${entry.version} !== ${expected}`);
      }
    }
  }
  return { version: expected, mismatches };
}

function bumpTo(nextVersion) {
  if (!SEMVER_RE.test(nextVersion)) {
    throw new Error(`Invalid SemVer version "${nextVersion}" (expected X.Y.Z or X.Y.Z-beta.1)`);
  }
  for (const rel of JSON_MANIFESTS) {
    const full = path.join(ROOT, rel);
    const raw = fs.readFileSync(full, 'utf8');
    const updated = raw.replace(/("version"\s*:\s*")([^"]+)(")/, `$1${nextVersion}$3`);
    fs.writeFileSync(full, updated, 'utf8');
  }
  for (const { file, re } of TEXT_REPLACEMENTS) {
    const full = path.join(ROOT, file);
    const raw = fs.readFileSync(full, 'utf8');
    const updated = raw.replace(re, `$1${nextVersion}$3`);
    if (updated === raw && !raw.includes(nextVersion)) {
      throw new Error(`Failed to update version in ${file}`);
    }
    fs.writeFileSync(full, updated, 'utf8');
  }
  // Keep workspace lockfile top-level + package entries aligned if present
  const lockPath = path.join(ROOT, 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    lock.version = nextVersion;
    if (lock.packages?.['']) lock.packages[''].version = nextVersion;
    for (const [k, entry] of Object.entries(lock.packages ?? {})) {
      if (/^packages\/[^/]+$/.test(k) && entry && typeof entry === 'object') entry.version = nextVersion;
    }
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n', 'utf8');
  }
}

const arg = process.argv[2]?.trim();
if (!arg || arg === '--check') {
  const res = checkConsistency();
  console.log(JSON.stringify({ ok: res.mismatches.length === 0, ...res }, null, 2));
  if (res.mismatches.length > 0) process.exit(1);
} else {
  const clean = arg.replace(/^v/, '');
  bumpTo(clean);
  const res = checkConsistency();
  console.log(JSON.stringify({ ok: res.mismatches.length === 0, bumpedTo: clean, ...res }, null, 2));
  if (res.mismatches.length > 0) process.exit(1);
}
