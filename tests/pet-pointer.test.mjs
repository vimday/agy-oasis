import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ROOT } from './_helpers.mjs';

// Reuse the native build's opt-in for tests needing an interactive Mac session.
const gui = process.platform === 'darwin' && process.env.AGY_OASIS_PET_GUI_SMOKE === '1';
let hasSwiftc = false;
if (process.platform === 'darwin') {
  try { execFileSync('swiftc', ['--version'], { stdio: 'ignore', timeout: 5_000 }); hasSwiftc = true; } catch {}
}

test('desktop companion joints, contact geometry and AppKit pointer capture', {
  skip: process.platform !== 'darwin' || (!hasSwiftc && process.env.CI !== 'true'),
}, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-pointer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin/probe');
  fs.mkdirSync(path.dirname(bin));
  const src = path.join(ROOT, 'native/audio-macos');
  const sources = fs.readdirSync(src).filter((file) => /^OasisDesktopPet.*\.swift$/.test(file));
  const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
  // Each worker starts with an empty AppKit and Metal module cache. Keep
  // cold compilation separate from the short executable timeouts below.
  execFileSync('swiftc', [
    '-target', `${arch}-apple-macos13.0`, '-whole-module-optimization', '-warnings-as-errors',
    '-module-cache-path', path.join(dir, 'modules'), ...sources,
    path.join(ROOT, 'tests/PetTarsWalkProbe.swift'), path.join(ROOT, 'tests/PetAtlasTurnProbe.swift'),
    path.join(ROOT, 'tests/PetWalkProbe.swift'), path.join(ROOT, 'tests/PetWalkClipProbe.swift'),
    path.join(ROOT, 'tests/PetHandProbe.swift'), path.join(ROOT, 'tests/PetPresentationProbe.swift'),
    path.join(ROOT, 'tests/PetStrideProbe.swift'), path.join(ROOT, 'tests/PetPointerProbe.swift'), '-o', bin,
  ], { cwd: src, timeout: 180_000 });
  fs.symlinkSync(path.join(ROOT, 'plugin/assets'), path.join(dir, 'assets'));
  const run = (mode) => execFileSync(bin, [mode], {
    env: { ...process.env, AGY_OASIS_HOME: dir }, encoding: 'utf8', timeout: 15_000,
  });
  assert.match(run('motion'), /Pet motion probe passed/);
  for (const mode of ['bundled', 'override']) {
    await t.test(`AppKit mouse events with ${mode} art`, { skip: !gui }, () => {
      if (mode === 'override') fs.symlinkSync(path.join(dir, 'assets/pet'), path.join(dir, 'pet-art'));
      assert.match(run(mode), /Pet pointer probe passed/);
    });
  }
});
