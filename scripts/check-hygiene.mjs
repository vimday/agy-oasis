#!/usr/bin/env node
/**
 * Workspace hygiene & bundle budget gate for `agy-oasis`:
 *   1. Every .ts/.tsx/.mjs source file under `packages/<pkg>/src/**` <= 350 lines.
 *   2. Browser bundles (`stage-ui.js`, `studio-ui.js`) exist, have 0 `node:*` imports,
 *      and stay under size budgets (<= 1280 KB / <= 960 KB). Both bundles inline all
 *      13 fully-translated locale catalogs, so budgets leave modest headroom above that.
 *   3. `plugin/rules/AGENTS.md` stays <= 2048 bytes.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_TS_LOC = 350;
const MAX_SWIFT_LOC = 1200;
const MAX_AGENTS_BYTES = 2048;
const BROWSER_BUDGETS = [
  { rel: 'dist/plugin/dist/stage-ui.js', maxKb: 1280 },
  { rel: 'dist/plugin/dist/studio-ui.js', maxKb: 960 },
  { rel: 'dist/plugin/dist/studio-visualizers.js', maxKb: 256 },
];
const MCP_APP_BUDGETS = [
  { rel: 'dist/plugin/dist/ui/card.html', maxKb: 205 },
  { rel: 'dist/plugin/dist/ui/cockpit.html', maxKb: 205 },
  { rel: 'dist/plugin/dist/ui/atelier.html', maxKb: 205 },
];
const MAX_STUDIO_PREVIEW_BYTES = 8 * 1024 * 1024;

const violations = [];

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTsFiles(full, out);
    else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') || entry.name.endsWith('.mjs'))) {
      out.push(full);
    }
  }
  return out;
}

// 1. Strict <= 350 LOC across packages/**/src/**
const packagesDir = path.join(ROOT, 'packages');
const tsFiles = [];
if (fs.existsSync(packagesDir)) {
  for (const pkg of fs.readdirSync(packagesDir, { withFileTypes: true })) {
    if (!pkg.isDirectory()) continue;
    walkTsFiles(path.join(packagesDir, pkg.name, 'src'), tsFiles);
  }
}

let maxTsLoc = 0;
let maxTsFile = '';
for (const file of tsFiles) {
  const raw = fs.readFileSync(file, 'utf8');
  const loc = raw.length === 0 ? 0 : raw.replace(/\r?\n$/, '').split('\n').length;
  const rel = path.relative(ROOT, file);
  if (loc > maxTsLoc) { maxTsLoc = loc; maxTsFile = rel; }
  if (loc > MAX_TS_LOC) violations.push(`${rel}: ${loc} LOC (limit ${MAX_TS_LOC})`);
}

// 2. Browser bundles existence, 0 node:* imports, and size budgets
const bundleSummary = [];
for (const { rel, maxKb } of BROWSER_BUDGETS) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    violations.push(`Missing browser bundle: ${rel} (run npm run build first)`);
    continue;
  }
  const content = fs.readFileSync(full, 'utf8');
  const bytes = Buffer.byteLength(content, 'utf8');
  const kb = Number((bytes / 1024).toFixed(1));
  bundleSummary.push({ file: rel, bytes, kb, maxKb });
  if (/\b(?:from|import|require)\s*\(?\s*["']node:/.test(content)) {
    violations.push(`Browser bundle ${rel} contains forbidden node:* import`);
  }
  if (bytes > maxKb * 1024) {
    violations.push(`Browser bundle ${rel} is ${kb} KB (budget <= ${maxKb} KB)`);
  }
}

// 3. Swift source files under native/audio-macos/*.swift <= 1200 LOC
const swiftDir = path.join(ROOT, 'native', 'audio-macos');
let swiftFilesChecked = 0;
let maxSwiftLoc = 0;
let maxSwiftFile = '';
if (fs.existsSync(swiftDir)) {
  for (const entry of fs.readdirSync(swiftDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.swift')) continue;
    swiftFilesChecked += 1;
    const full = path.join(swiftDir, entry.name);
    const raw = fs.readFileSync(full, 'utf8');
    const loc = raw.length === 0 ? 0 : raw.replace(/\r?\n$/, '').split('\n').length;
    const rel = path.relative(ROOT, full);
    if (loc > maxSwiftLoc) { maxSwiftLoc = loc; maxSwiftFile = rel; }
    if (loc > MAX_SWIFT_LOC) violations.push(`${rel}: ${loc} LOC (limit ${MAX_SWIFT_LOC})`);
  }
}

// 4. C source files under native/hook-probe/*.c <= 1200 LOC
const cDir = path.join(ROOT, 'native', 'hook-probe');
let cFilesChecked = 0;
let maxCLoc = 0;
if (fs.existsSync(cDir)) {
  for (const entry of fs.readdirSync(cDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.c')) continue;
    cFilesChecked += 1;
    const raw = fs.readFileSync(path.join(cDir, entry.name), 'utf8');
    const loc = raw.length === 0 ? 0 : raw.replace(/\r?\n$/, '').split('\n').length;
    if (loc > maxCLoc) maxCLoc = loc;
    if (loc > MAX_SWIFT_LOC) violations.push(`native/hook-probe/${entry.name}: ${loc} LOC (limit ${MAX_SWIFT_LOC})`);
  }
}

// 5. Security invariants: single canonical HTML jail (no duplicate openSync in daemon wrapper)
const jailWrapper = path.join(ROOT, 'packages', 'daemon', 'src', 'local-html-jail.ts');
if (fs.existsSync(jailWrapper)) {
  const jailSrc = fs.readFileSync(jailWrapper, 'utf8');
  if (/\bopenSync\b/.test(jailSrc) || !/\bcreateLocalHtmlPreviewStore\b/.test(jailSrc)) {
    violations.push('packages/daemon/src/local-html-jail.ts must delegate to createLocalHtmlPreviewStore without duplicating file serving');
  }
}

// 6. plugin/rules/AGENTS.md < 2048 bytes
const agentsPath = path.join(ROOT, 'plugin', 'rules', 'AGENTS.md');
let agentsBytes = 0;
if (!fs.existsSync(agentsPath)) {
  violations.push('Missing plugin/rules/AGENTS.md');
} else {
  agentsBytes = fs.statSync(agentsPath).size;
  if (agentsBytes > MAX_AGENTS_BYTES) {
    violations.push(`plugin/rules/AGENTS.md is ${agentsBytes} bytes (must be <= ${MAX_AGENTS_BYTES})`);
  }
}

// 7. MCP App HTML size budgets & optional studio-preview.html <= 8 MiB gate
for (const { rel, maxKb } of MCP_APP_BUDGETS) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    violations.push(`Missing MCP App HTML: ${rel} (run npm run build first)`);
    continue;
  }
  const bytes = fs.statSync(full).size;
  const kb = Number((bytes / 1024).toFixed(1));
  if (bytes > maxKb * 1024) violations.push(`MCP App ${rel} is ${kb} KB (budget <= ${maxKb} KB)`);
}
const previewPath = path.join(ROOT, 'dist', 'studio-preview.html');
if (fs.existsSync(previewPath)) {
  const previewBytes = fs.statSync(previewPath).size;
  if (previewBytes > MAX_STUDIO_PREVIEW_BYTES) {
    violations.push(`dist/studio-preview.html is ${(previewBytes / (1024 * 1024)).toFixed(2)} MiB (budget <= 8.00 MiB)`);
  }
}

const report = {
  ok: violations.length === 0,
  tsFilesChecked: tsFiles.length,
  maxTsLoc,
  maxTsFile,
  swiftFilesChecked,
  maxSwiftLoc,
  maxSwiftFile,
  cFilesChecked,
  maxCLoc,
  bundles: bundleSummary,
  agentsMdBytes: agentsBytes,
  ...(violations.length > 0 ? { violations } : {}),
};

console.log(JSON.stringify(report, null, 2));
if (violations.length > 0) {
  for (const v of violations) console.error(`[check-hygiene] FAIL: ${v}`);
  process.exit(1);
}
