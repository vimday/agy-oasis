import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';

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
    path.join(ROOT, 'tests/PetLocalClipProbe.swift'),
    path.join(ROOT, 'tests/PetStrideProbe.swift'), path.join(ROOT, 'tests/PetPointerProbe.swift'), '-o', bin,
  ], { cwd: src, timeout: 180_000 });
  fs.symlinkSync(path.join(ROOT, 'plugin/assets'), path.join(dir, 'assets'));
  const run = (mode) => execFileSync(bin, [mode], {
    env: {
      ...process.env,
      AGY_OASIS_HOME: ['projection', 'transparent', 'invalid-portrait'].includes(mode) ? path.join(dir, 'projection') : dir,
      ...(mode === 'video' ? { AGY_OASIS_DISABLE_BUNDLED_CLIPS: '1' } : {}),
    },
    encoding: 'utf8', timeout: 120_000,
  });
  const motion = run('motion');
  assert.match(motion, /Pet motion probe passed/);
  const { companionTake } = await loadWorkspaceModule('sensory-engine', 'pet-pose-map');
  const takes = motion.split('\n').filter(line => line.startsWith('Walk '));
  assert.equal(takes.length, 12);
  for (const line of takes) {
    const [, id, pose, width, height, start, end] = line.split(' ');
    const fit = companionTake(id, Number(width), Number(height), pose);
    assert.deepEqual([fit?.loopStart, fit?.loopEnd], [Number(start), Number(end)], 'Studio / Swift ' + id + '/' + pose);
  }
  if (gui && spawnSync('ffmpeg', ['-version']).status === 0) {
    await t.test('local video stays private, requires manual playback and stops with the pet', () => {
      // In-process QA only. Exercise both audio settings with a silent track.
      execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:size=160x120:rate=10',
        '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '6', '-c:v', 'mpeg4', '-c:a', 'aac',
        path.join(dir, 'silent test.mp4')], { timeout: 10_000 });
      assert.match(run('video'), /Pet local clip probe passed/);
      const home = path.join(dir, 'projection');
      fs.mkdirSync(path.join(home, 'pet-art/joi'), { recursive: true });
      fs.mkdirSync(path.join(home, 'pet-local'));
      fs.copyFileSync(path.join(ROOT, 'plugin/assets/pet/joi/coat.webp'), path.join(home, 'pet-art/joi/hologram.webp'));
      execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:size=1080x1080:rate=10',
        '-t', '2', '-c:v', 'mpeg4', path.join(home, 'pet-local/joi-projection.mp4')], { timeout: 10_000 });
      assert.match(run('projection'), /Pet projection probe passed/);
      // An opaque video renamed .mov must never cover the desktop with a square.
      const pair = ['joi-idle.mov', 'joi-talk.mov'];
      for (const name of pair) fs.copyFileSync(path.join(home, 'pet-local/joi-projection.mp4'), path.join(home, 'pet-local', name));
      assert.match(run('invalid-portrait'), /Pet transparent portrait probe passed/);
      const fixture = process.env.AGY_OASIS_PET_ALPHA_FIXTURE || path.join(ROOT, 'plugin/assets/pet/joi');
      if (fs.existsSync(path.join(fixture, 'joi-idle.mov')) && fs.existsSync(path.join(fixture, 'joi-talk.mov'))) {
        // Remove invalid overrides so bundled Hologram Joi fallback is also exercised directly.
        for (const name of pair) fs.rmSync(path.join(home, 'pet-local', name), { force: true });
        fs.rmSync(path.join(home, 'pet-local/joi-projection.mp4'), { force: true });
        if (fixture !== path.join(ROOT, 'plugin/assets/pet/joi')) {
          for (const name of pair) fs.copyFileSync(path.join(fixture, name), path.join(home, 'pet-local', name));
          fs.copyFileSync(path.join(fixture, 'hologram.webp'), path.join(home, 'pet-art/joi/hologram.webp'));
        } else {
          fs.rmSync(path.join(home, 'pet-art/joi/hologram.webp'), { force: true });
        }
        assert.match(run('transparent'), /Pet transparent portrait probe passed/);
      }
    });
  }
  for (const mode of ['bundled', 'override']) {
    await t.test(`AppKit mouse events with ${mode} art`, { skip: !gui }, () => {
      if (mode === 'override') fs.symlinkSync(path.join(dir, 'assets/pet'), path.join(dir, 'pet-art'));
      assert.match(run(mode), /Pet pointer probe passed/);
    });
  }
});
