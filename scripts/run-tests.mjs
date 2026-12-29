#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testsDir = path.join(ROOT, 'tests');
const files = fs
  .readdirSync(testsDir)
  .filter((name) => name.endsWith('.test.mjs'))
  .sort()
  .map((name) => path.join(testsDir, name));

const extraArgs = process.argv.slice(2);
const hasTimeout = extraArgs.some((arg) => arg === '--test-timeout' || arg.startsWith('--test-timeout='));
const hasConcurrency = extraArgs.some((arg) => arg === '--test-concurrency' || arg.startsWith('--test-concurrency='));
const ciDarwinArgs = !hasConcurrency && process.env.CI === 'true' && process.platform === 'darwin' ? ['--test-concurrency=4'] : [];
const defaultTimeout = process.platform === 'darwin' ? '--test-timeout=240000' : '--test-timeout=120000';
const testArgs = ['--test', ...(hasTimeout ? [] : [defaultTimeout]), ...ciDarwinArgs, ...extraArgs, ...files];

const res = spawnSync(process.execPath, testArgs, {
  cwd: ROOT,
  stdio: 'inherit',
});
if (res.error) throw res.error;
process.exit(res.status ?? 1);
