#!/usr/bin/env node
/**
 * Workspace hygiene & bundle budget gate for `agy-oasis`:
 *   1. Every .ts/.tsx source file under `packages/<pkg>/src/**` <= 350 lines.
 *   2. Browser bundles (`stage-ui.js`, `studio-ui.js`) exist, have 0 `node:*` imports,
 *      and stay under size budgets (<= 950 KB / <= 800 KB).
 *   3. `plugin/rules/AGENTS.md` stays strictly < 2048 bytes.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_TS_LOC = 350;
const MAX_AGENTS_BYTES = 2048;
const BROWSER_BUDGETS = [
  { rel: 'dist/plugin/dist/stage-ui.js', maxKb: 950 },
  { rel: 'dist/plugin/dist/studio-ui.js', maxKb: 800 },
];

const violations = [];

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTsFiles(full, out);
    else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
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
  if (/\bfrom\s*["']node:|\brequire\s*\(\s*["']node:/.test(content)) {
    violations.push(`Browser bundle ${rel} contains forbidden node:* import`);
  }
  if (bytes > maxKb * 1024) {
    violations.push(`Browser bundle ${rel} is ${kb} KB (budget <= ${maxKb} KB)`);
  }
}

// 3. plugin/rules/AGENTS.md < 2048 bytes
const agentsPath = path.join(ROOT, 'plugin', 'rules', 'AGENTS.md');
let agentsBytes = 0;
if (!fs.existsSync(agentsPath)) {
  violations.push('Missing plugin/rules/AGENTS.md');
} else {
  agentsBytes = fs.statSync(agentsPath).size;
  if (agentsBytes >= MAX_AGENTS_BYTES) {
    violations.push(`plugin/rules/AGENTS.md is ${agentsBytes} bytes (must be < ${MAX_AGENTS_BYTES})`);
  }
}

const report = {
  ok: violations.length === 0,
  tsFilesChecked: tsFiles.length,
  maxTsLoc,
  maxTsFile,
  bundles: bundleSummary,
  agentsMdBytes: agentsBytes,
  ...(violations.length > 0 ? { violations } : {}),
};

console.log(JSON.stringify(report, null, 2));
if (violations.length > 0) {
  for (const v of violations) console.error(`[check-hygiene] FAIL: ${v}`);
  process.exit(1);
}
