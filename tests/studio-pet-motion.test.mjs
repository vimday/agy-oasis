import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { initialStageMotion, advanceStageMotion, stageJoints, hasStageRig, keyboardPortrait, isStageMotionSettled } =
  await loadWorkspaceModule('studio-ui', 'components/pet-stage-motion');
const { classifyStudioPetZone } = await loadWorkspaceModule('studio-ui', 'components/pet-quips-micro-studio');

function portrait(id, pose = id === 'joi' ? 'coat' : 'idle') {
  return readFileSync(path.join(ROOT, 'plugin/assets/pet', id, pose + '.webp'));
}

test('only calibrated default art enters the mesh renderer, online and offline', () => {
  for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']) {
    const art = portrait(id);
    const stamp = createHash('sha256').update(art).digest('hex').slice(0, 12) + '.w';
    assert.ok(hasStageRig(id, stamp), 'check pivots if changing the ' + id + ' portrait');
    assert.ok(hasStageRig(id, 'data:image/webp;base64,' + art.toString('base64')));
    assert.equal(hasStageRig(id, 'data:image/webp;base64,' + portrait(id, 'error').toString('base64')), false);
    assert.equal(hasStageRig(id, 'replacement.w'), false);
    assert.equal(hasStageRig(id), false);
  }
});

function tick(s, seconds, changes = {}, fps = 60) {
  const input = { pointer: { x: 0, y: 0, warmth: 0, over: false }, side: 1, reaction: 'none', strolling: false, trick: 'none', ...changes };
  for (let i = 0; i < Math.round(seconds * fps); i++) advanceStageMotion(s, input, 1 / fps);
  return stageJoints(s);
}

test('both dogs keep one working portrait while the two wrists take turns at a fixed desk', async () => {
  const { buildStageMesh, stageTransforms, JOINTS } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  for (const id of ['pup', 'golden']) {
    for (const token of [
      art => createHash('sha256').update(art).digest('hex').slice(0, 12) + '.w',
      art => 'data:image/webp;base64,' + art.toString('base64'),
    ]) {
      const poses = { working: token(portrait(id, 'working')), working_b: token(portrait(id, 'working_b')) };
      assert.equal(keyboardPortrait(id, poses), 'animated');
      assert.equal(keyboardPortrait(id, { ...poses, working: 'replacement.w' }), 'none');
      assert.equal(keyboardPortrait(id, { ...poses, working_b: 'replacement.w' }), 'replacement');
      assert.equal(keyboardPortrait('whale', poses), 'none');
    }
    const { vertices } = buildStageMesh(id, true);
    const offset = id === 'golden' ? 39 : 0;
    const rest = initialStageMotion();
    assert.ok(stageTransforms(id, rest, undefined, true).every(value => value === 0));
    for (const [time, side] of [[0.46, 0], [0.66, 1]]) {
      const transform = stageTransforms(id, { ...rest, time }, undefined, true);
      const lift = [0, 0];
      let drift = 0;
      for (let i = 0; i < vertices.length; i += JOINTS + 2) {
        const x = vertices[i], u = x - offset, y = vertices[i + 1];
        const fixed = y < 320 || y >= 388 || u <= 200 || u >= 360 ||
          (u > 286 ? y >= 377 : y >= 471 - 0.35 * u);
        for (let j = 0; j < JOINTS; j++) {
          const w = vertices[i + 2 + j];
          if (fixed) drift = Math.max(drift, w);
          if (j !== 3 && j !== 4) continue;
          const k = j * 6;
          const dy = w * (transform[k + 3] * x + transform[k + 4] * y + transform[k + 5]);
          lift[j - 3] = Math.max(lift[j - 3], -dy);
        }
      }
      assert.equal(drift, 0, 'monitor, bubble, keyboard and desk stay pinned');
      assert.ok(lift[side] > 3 && lift[side] < 5 && lift[1 - side] < 0.1, 'alternate small key presses');
    }
  }
});

test('greeting settles and the nearest paw reaches at the same speed at 60 and 120 Hz', () => {
  const state = initialStageMotion();
  const greeting = tick(state, 0.7);
  assert.ok(greeting.pawL > 55 && Math.abs(greeting.pawR) < 6);
  const rest = tick(state, 1.4);
  assert.ok(Math.abs(rest.pawL) < 6);
  const fast = { ...state };
  const right = { pointer: { x: 0.85, y: -0.3, over: true, warmth: 0 } };
  const reach = tick(state, 0.15, right);
  const at120 = tick(fast, 0.15, right, 120);
  assert.ok(reach.pawR < -70 && Math.abs(reach.pawL) < 6 && reach.tilt > 3);
  assert.ok(Math.abs(at120.pawR - reach.pawR) < 0.01);
  const tap = tick(state, 0.2, { reaction: 'highFive', side: 1 });
  assert.ok(tap.pawR < -100);
  const release = tick(state, 1 / 60);
  assert.ok(release.pawR < -70, 'an interrupted gesture unwinds continuously');
  tick(state, 0.8);
  assert.ok(state.reachR < 0.001 && state.x < 0.001);
});

test('ear flicks are unilateral and rubbing, pressing and dancing move independent joints', () => {
  const state = initialStageMotion();
  tick(state, 2);
  const rest = tick({ ...state }, 0.1);
  const flick = tick({ ...state }, 0.1, { reaction: 'earFlick', side: -1 });
  assert.ok(Math.abs(flick.earL - rest.earL) > 20);
  assert.equal(flick.earR, rest.earR);
  const pat = tick({ ...state }, 0.1, { reaction: 'press', pointer: { over: true, x: 0, y: 0, warmth: 1 } });
  assert.ok(pat.bob - rest.bob > 12);
  const dance = tick({ ...state }, 0.5, { trick: 'dance' });
  assert.ok(Math.abs(dance.pawL) + Math.abs(dance.pawR) > 80);
  assert.ok(dance.stride !== 0);
  assert.equal(Math.min(dance.liftFootL, dance.liftFootR), 0);
  assert.ok(Math.max(dance.liftFootL, dance.liftFootR) > 0);
  assert.equal(classifyStudioPetZone('pup', 0.19, 0.5, true), 'paw');
  assert.equal(classifyStudioPetZone('golden', 0.81, 0.62, true), 'paw');
  assert.equal(classifyStudioPetZone('whale', 0.30, 0.26, true), 'paw');
  assert.equal(classifyStudioPetZone('golden', 0.15, 0.78, true), 'tail');
});

test('the actual card routes a paw tap through the portrait bounds and suppresses the rig for replacement art', async (t) => {
  const restore = installDocument();
  const studio = await loadStudio();
  const host = new TestElement('div');
  t.after(() => { studio.render(null, host); restore(); });
  const snapshot = studio.createDefaultSnapshot();
  snapshot.language = 'en';
  snapshot.desktopPet = { ...snapshot.desktopPet, character: 'pup', enabled: false, clickSound: false };
  const render = (idle) => studio.render(studio.h(studio.DesktopPetCard, {
    snapshot: { ...snapshot, desktopPetPoses: { pup: { idle } } },
    isDark: false, onSensoryChange() {}, onPetChange() {}, t: (k) => k,
  }), host);
  const idle = 'data:image/webp;base64,' + portrait('pup').toString('base64');
  render(idle);
  render(idle); // Flush the initial caption effect before simulating the tap.
  assert.equal(host.all(el => el.getAttribute('class') === 'oasis-pet-rig').length, 1);
  const pet = host.by('class', 'oasis-pet-specimen');
  pet.querySelector = () => ({ getBoundingClientRect: () => ({ left: 50, top: 50, width: 120, height: 120 }) });
  await pet.fire('click', { detail: 1, clientX: 152, clientY: 110 });
  assert.match(host.by('class', 'oasis-pet-quip').textContent, /High five|Got it/);
  render('data:image/webp;base64,' + portrait('pup', 'holiday').toString('base64'));
  assert.equal(host.all(el => el.getAttribute('class') === 'oasis-pet-rig').length, 0);
});

test('the connected portrait mesh is identical at rest and never folds during gestures', async () => {
  const { JOINTS, buildStageMesh, stageTransforms, PORTRAIT_SIZE } =
    await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  const stride = JOINTS + 2;
  for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']) {
    const rest = initialStageMotion();
    assert.ok(stageTransforms(id, rest).every(value => value === 0), id + ' has a displaced rest pose');
    const { vertices, indices } = buildStageMesh(id);
    const projected = new Float32Array(vertices.length / stride * 2);
    const area = PORTRAIT_SIZE ** 2 * 6 / indices.length;
    const samples = [
      { time: 0.8 }, { time: 2.8, pace: 1, step: Math.PI / 2, dance: 1 },
      { time: 3, pace: 1, step: -Math.PI / 2, dance: 1 },
    ];
    for (const side of [-1, 1]) {
      for (const action of ['earFlick', 'highFive', 'squeeze', 'tailWag', 'clawTap', 'hemSwish']) {
        samples.push({ time: 2.65, x: side, y: -0.7, side, action, age: 0.09,
          reachL: side < 0 ? 1.35 : 0, reachR: side > 0 ? 1.35 : 0, warmth: 0.94, press: action === 'squeeze' ? 1 : 0 });
      }
    }
    for (const sample of samples) {
      const matrix = stageTransforms(id, { ...rest, ...sample });
      for (let v = 0, p = 0; v < vertices.length; v += stride) {
        const x = vertices[v], y = vertices[v + 1];
        let px = x, py = y;
        for (let j = 0; j < JOINTS; j++) {
          const w = vertices[v + 2 + j], k = 6 * j;
          px += w * (x * matrix[k] + y * matrix[k + 1] + matrix[k + 2]);
          py += w * (x * matrix[k + 3] + y * matrix[k + 4] + matrix[k + 5]);
        }
        projected[p++] = px;
        projected[p++] = py;
      }
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 2, b = indices[i + 1] * 2, c = indices[i + 2] * 2;
        const x = projected[a], y = projected[a + 1];
        const ratio = ((projected[b] - x) * (projected[c + 1] - y)
          - (projected[b + 1] - y) * (projected[c] - x)) / area;
        min = Math.min(min, ratio);
        max = Math.max(max, ratio);
      }
      assert.ok(min > 0.55 && max < 1.4, id + ' mesh area range ' + min + ' – ' + max);
    }
  }
});

test('stage motion settles cleanly to idle, restarts on reactionSeq, and responds to speechAmp', () => {
  const idleInput = { typing: false, pointer: { x: 0, y: 0, warmth: 0, over: false }, side: 1, reaction: 'none', strolling: false, trick: 'none', speechAmp: 0 };
  const s = initialStageMotion();
  assert.equal(isStageMotionSettled(s, idleInput), false, 'greeting window not finished yet');
  tick(s, 2.2);
  assert.equal(isStageMotionSettled(s, idleInput), true, 'rested companion settles for 0% idle RAF');
  assert.equal(isStageMotionSettled(s, { ...idleInput, speechAmp: 0.6 }), false, 'active speech keeps RAF awake');
  const restBob = stageJoints(s).bob;
  tick(s, 0.25, { speechAmp: 0.9 });
  assert.ok(stageJoints(s).bob < restBob - 3, 'speechAmp adds subtle vertical bob');
  tick(s, 1.0, { speechAmp: 0 });
  assert.equal(isStageMotionSettled(s, idleInput), true, 'speech bob settles cleanly back to rest');

  // Consecutive same-kind reactions restart s.age when reactionSeq increments
  tick(s, 0.2, { reaction: 'earFlick', reactionSeq: 1, side: -1 });
  assert.ok(s.age >= 0.19);
  advanceStageMotion(s, { ...idleInput, reaction: 'earFlick', reactionSeq: 2, side: -1 }, 1 / 60);
  assert.ok(s.age < 0.025, 'reactionSeq bump restarts reaction envelope cleanly');
});
