#!/usr/bin/env node
/**
 * Fail-open zero-dependency Hook v2 fallback for `agy-oasis`.
 * Replaced/upgraded by `packages/cli/src/hook-fallback.mjs` during build
 * or by the native C binary `./bin/agy-oasis-hook` when `--probe` succeeds.
 *
 * Always writes strict protojson `{}` to stdout and exits 0.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function resolveOasisHome() {
  if (process.env.AGY_OASIS_HOME && process.env.AGY_OASIS_HOME.trim()) {
    return path.resolve(process.env.AGY_OASIS_HOME);
  }
  const home = process.env.HOME || process.env.USERPROFILE || os.homedir();
  return path.join(home, '.gemini', 'oasis');
}

function normalizeError(val) {
  if (val === null || val === undefined || val === false) return undefined;
  if (val === true) return 'error';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function buildEnvelope(input) {
  if (!input || typeof input !== 'object') return null;
  const hookEventName = typeof input.hookEventName === 'string' ? input.hookEventName : null;
  if (!hookEventName) return null;

  const env = {
    v: 2,
    tsMs: Date.now(),
    hookEventName,
  };

  if (typeof input.conversationId === 'string') env.conversationId = input.conversationId;
  if (typeof input.transcriptPath === 'string') env.transcriptPath = input.transcriptPath;
  if (typeof input.artifactDirectoryPath === 'string') {
    env.artifactDirectoryPath = input.artifactDirectoryPath;
  }
  if (typeof input.modelName === 'string') env.modelName = input.modelName;
  if (typeof input.cwd === 'string') env.cwd = input.cwd;
  if (input.toolCall && typeof input.toolCall === 'object') {
    const tc = {};
    if (typeof input.toolCall.name === 'string') tc.name = input.toolCall.name;
    if (typeof input.toolCall.id === 'string') tc.id = input.toolCall.id;
    if (tc.name || tc.id) env.toolCall = tc;
  }
  if (typeof input.stepIdx === 'number') env.stepIdx = input.stepIdx;
  if (typeof input.invocationNum === 'number') env.invocationNum = input.invocationNum;
  if (typeof input.executionNum === 'number') env.executionNum = input.executionNum;
  const err = normalizeError(input.error);
  if (err !== undefined) env.error = err;
  if (typeof input.terminationReason === 'string' && input.terminationReason) {
    env.terminationReason = input.terminationReason;
  }
  if (typeof input.fullyIdle === 'boolean') env.fullyIdle = input.fullyIdle;
  if (typeof input.continuationActive === 'boolean') {
    env.continuationActive = input.continuationActive;
  }
  return env;
}

try {
  const raw = fs.readFileSync(0, 'utf8');
  if (raw && raw.trim().length > 0) {
    const parsed = JSON.parse(raw);
    const envelope = buildEnvelope(parsed);
    if (envelope) {
      const oasisHome = resolveOasisHome();
      fs.mkdirSync(oasisHome, { recursive: true, mode: 0o700 });
      const spoolPath = path.join(oasisHome, 'spool.jsonl');
      fs.appendFileSync(spoolPath, `${JSON.stringify(envelope)}\n`, {
        encoding: 'utf8',
        mode: 0o600,
      });
    }
  }
} catch {
  // Strictly fail-open: never block Antigravity hook execution.
}

process.stdout.write('{}\n');
