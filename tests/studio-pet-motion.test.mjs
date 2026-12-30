import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { initialStageMotion, advanceStageMotion, stageJoints, hasStageRig, canUseWalkingLook, keyboardPortrait, isStageMotionSettled } =
  await loadWorkspaceModule('studio-ui', 'components/pet-stage-motion');
const { classifyStudioPetZone } = await loadWorkspaceModule('studio-ui', 'components/pet-quips-micro-studio');
const { createStageWalk, fitStageWalk, walkTo, stepStageWalk, patrolStage, startContinuousWalk, stopContinuousWalk, stageHop, guideStageWalk, releaseStageWalk } =
  await loadWorkspaceModule('studio-ui', 'components/pet-stage-walk');
const { walkSheet, sheetPainter, validCells } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-sheet');
const { footLift } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-gait');
const ids = ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars'];
const aiIds = ['chatgpt', 'claude', 'grok', 'gemini'];
const variants = ['cyber', 'rain', 'noir', 'sync', 'billboard', 'error', 'chibi'];

function portrait(id, pose = id === 'joi' ? 'coat' : 'idle') {
  return readFileSync(path.join(ROOT, 'plugin/assets/pet', id, pose + '.webp'));
}

test('only calibrated default art enters the mesh renderer, online and offline', () => {
  for (const id of ids) {
    const art = portrait(id);
    const stamp = createHash('sha256').update(art).digest('hex').slice(0, 12) + '.w';
    assert.ok(hasStageRig(id, stamp), 'check pivots if changing the ' + id + ' portrait');
    assert.ok(hasStageRig(id, 'data:image/webp;base64,' + art.toString('base64')));
    assert.equal(hasStageRig(id, 'data:image/webp;base64,' + portrait(id, 'error').toString('base64')), false);
    assert.equal(hasStageRig(id, 'replacement.w'), false);
    assert.equal(hasStageRig(id), false);
  }
});

test('only verified stationary looks may use the default walking rig', () => {
  for (const [id, wardrobe] of [['whale', ['hoodie', 'r1', 'plush']], ['tars', ['case', 'endurance']]]) {
    for (const pose of [...wardrobe, 'working', 'waiting', 'happy', 'error', 'reading']) {
      for (const stamp of [
        art => createHash('sha256').update(art).digest('hex').slice(0, 12) + '.w',
        art => 'data:image/webp;base64,' + art.toString('base64'),
      ]) {
        const art = { [pose]: stamp(portrait(id, pose)), idle: stamp(portrait(id)) };
        assert.ok(canUseWalkingLook(id, pose, art), id + ' / ' + pose);
        assert.ok(!canUseWalkingLook(id, pose, { ...art, [pose]: art.idle }));
        assert.ok(!canUseWalkingLook(id, pose, { ...art, idle: art[pose] }));
        assert.ok(!canUseWalkingLook(id, 'sleep', art));
      }
    }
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
  assert.equal(host.all(el => el.getAttribute('class') === 'oasis-pet-ground').length, 0);
  assert.doesNotMatch(host.by('class', 'oasis-pet-actions').textContent, /Step closer|Stroll|Chase/);
  const pet = host.by('class', 'oasis-pet-specimen');
  pet.querySelector = () => ({ getBoundingClientRect: () => ({ left: 50, top: 50, width: 120, height: 120 }) });
  await pet.fire('click', { detail: 1, clientX: 152, clientY: 110 });
  assert.match(host.by('class', 'oasis-pet-quip').textContent, /High five|Got it/);
  render('data:image/webp;base64,' + portrait('pup', 'holiday').toString('base64'));
  assert.equal(host.all(el => el.getAttribute('class') === 'oasis-pet-rig').length, 0);
  assert.equal(host.all(el => el.getAttribute('class') === 'oasis-pet-ground').length, 0);
});

test('the connected portrait mesh is identical at rest and never folds during gestures', async () => {
  const { JOINTS, buildStageMesh, stageTransforms } =
    await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  const stride = JOINTS + 2;
  for (const [id, variant] of [...[...ids, ...aiIds].map(id => [id]), ...variants.map(v => [v === 'chibi' ? 'whale' : 'joi', v])]) {
    const rest = initialStageMotion();
    const transform = state => stageTransforms(id, state, undefined, false, variant);
    assert.ok(transform(rest).every(value => value === 0), id + ' has a displaced rest pose');
    const { vertices, indices } = buildStageMesh(id, false, variant);
    const projected = new Float32Array(vertices.length / stride * 2);
    // The ankle boundary follows the source silhouette, so each triangle
    // is compared to its own original signed area.
    const areas = new Float32Array(indices.length / 3);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * stride, b = indices[i + 1] * stride, c = indices[i + 2] * stride;
      const x = vertices[a], y = vertices[a + 1];
      areas[i / 3] = (vertices[b] - x) * (vertices[c + 1] - y) - (vertices[b + 1] - y) * (vertices[c] - x);
      assert.ok(areas[i / 3] > 0);
    }
    const samples = [
      { time: 0.8 }, { time: 2.8, pace: 1, step: Math.PI / 2, dance: 1 },
      { time: 3, pace: 1, step: -Math.PI / 2, dance: 1 },
    ];
    const walk = createStageWalk(id, variant);
    if (walk.front) {
      walkTo(walk, 1);
      const motion = initialStageMotion();
      for (let i = 0; i < 120; i++) {
        stepStageWalk(walk, 1 / 60);
        tick(motion, 1 / 60, { walk });
        if (i % 5 === 2) samples.push({ ...motion });
      }
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        samples.push({ time: 2.7, x: side * 0.7, facing: side, pace: 1, step: i * Math.PI / 8 });
      }
      for (const action of ['earFlick', 'highFive', 'squeeze', 'tailWag', 'clawTap', 'hemSwish']) {
        samples.push({ time: 2.65, x: side, y: -0.7, side, action, age: 0.09,
          reachL: side < 0 ? 1.35 : 0, reachR: side > 0 ? 1.35 : 0, warmth: 0.94, press: action === 'squeeze' ? 1 : 0 });
      }
      const tap = { ...initialStageMotion(), time: 2.2 };
      for (let i = 0; i < 8; i++) {
        tick(tap, 0.1, { side, reaction: i < 4 ? 'highFive' : 'none', hitHigh: variant === 'billboard' });
        samples.push({ ...tap });
      }
    }
    for (const sample of samples) {
      const matrix = transform({ ...rest, ...sample });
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
          - (projected[b + 1] - y) * (projected[c] - x)) / areas[i / 3];
        min = Math.min(min, ratio);
        max = Math.max(max, ratio);
      }
      assert.ok(min > 0.55 && max < 1.4, (variant ?? id) + ' mesh area range ' + min + ' – ' + max);
    }
  }
});

test('the two painted shoes remain on independent joints at mid-stride', async () => {
  const { JOINTS, buildStageMesh, stageTransforms } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  // Opaque x spans at y=582 from the bundled artwork. Deliberately external
  // to the rig so an accidental shared axis fails even if the mesh stays flat.
  for (const [id, left, right] of [
    ['chatgpt', [239, 268], [280, 309]], ['claude', [280, 309], [318, 348]],
    ['gemini', [288, 320], [368, 400]], ['grok', [269, 306], [371, 409]],
  ]) {
    const { vertices } = buildStageMesh(id);
    const walk = createStageWalk(id);
    assert.ok(Math.abs(320 + walk.footCenter * 640 / walk.size - (left[0] + left[1] + right[0] + right[1]) / 4) < 1);
    for (const side of [0, 1]) {
      const matrix = stageTransforms(id, { ...initialStageMotion(), pace: 1, step: (0.5 + side) * Math.PI });
      const counts = [0, 0];
      for (let v = 0; v < vertices.length; v += JOINTS + 2) {
        const x = vertices[v], y = vertices[v + 1];
        if (y !== 584) continue;
        const foot = x >= left[0] && x <= left[1] ? 0 : x >= right[0] && x <= right[1] ? 1 : -1;
        if (foot === -1) continue;
        counts[foot]++;
        let dy = 0;
        for (let j = 0; j < JOINTS; j++) {
          const k = j * 6;
          dy += vertices[v + 2 + j] * (matrix[k + 3] * x + matrix[k + 4] * y + matrix[k + 5]);
        }
        assert.ok(foot === side ? dy < -17 : Math.abs(dy) < 0.01, id + ' shoe ' + foot + ' drifted by ' + dy);
      }
      assert.ok(Math.min(...counts) >= 3, id + ' samples both boot interiors');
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

test('a stationary tap propagates from shoulder through elbow to wrist, with no separation at the joints', async () => {
  const { stageTransforms } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  const m = initialStageMotion();
  const armAt = age => stageTransforms('joi', { ...m, handAge: age, handSide: 1 });
  const angle = (rows, slot) => Math.atan2(rows[slot * 6 + 3], 1 + rows[slot * 6]);
  const position = (rows, slot, x, y) => [x, y].map((v, axis) => {
    const k = 6 * slot + 3 * axis;
    return v + x * rows[k] + y * rows[k + 1] + rows[k + 2];
  });
  const early = armAt(0.035), peak = armAt(0.22);
  assert.ok(angle(early, 4) < 0 && angle(early, 4) === angle(early, 13));
  assert.ok(angle(peak, 13) < angle(peak, 4) && angle(peak, 15) < angle(peak, 13));
  for (const age of [0.035, 0.13, 0.22, 0.4, 0.53, 0.72]) {
    const rows = armAt(age);
    for (const [a, b, x, y] of [[4, 13, 389, 226], [13, 15, 400, 318]]) {
      const p = position(rows, a, x, y), q = position(rows, b, x, y);
      assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.001);
    }
  }
  assert.ok(armAt(0.85).every(value => value === 0));
  tick(m, 0.25, { reaction: 'highFive', hitHigh: true, side: 1 });
  const raised = stageTransforms('joi', m, undefined, false, 'billboard');
  assert.ok(m.handHigh && Math.abs(angle(raised, 14)) > 0.06);
  tick(m, 0.15);
  assert.ok(m.handAge > 0.39, 'the wrist finishes its response even when the initial tap is over');
});

test('sheet walkers never synthesize a walk without a valid sheet, and TARS never uses one', async () => {
  const { stageTransforms } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  for (const id of ['pup', 'golden', 'rocky', 'joi']) {
    assert.equal(walkSheet(id, { naturalWidth: 640, naturalHeight: 640 }), undefined);
    const w = createStageWalk(id);
    fitStageWalk(w, 420);
    walkTo(w, 80);
    patrolStage(w);
    stepStageWalk(w, 0.1);
    assert.ok(!w.canWalk && !w.moving && !w.weight && !w.offset);
    const rows = stageTransforms(id, { ...initialStageMotion(), step: 1.3, pace: 1 });
    assert.ok(rows.slice(6 * 6, 10 * 6).every(value => value === 0), id + ' has stationary leg joints');
  }
  assert.equal(walkSheet('golden', { naturalWidth: 192, naturalHeight: 192 }), undefined);
  assert.ok(walkSheet('golden', { naturalWidth: 2880, naturalHeight: 2560 }));
  assert.ok(walkSheet('whale', { naturalWidth: 2880, naturalHeight: 2560 }));
  assert.equal(walkSheet('tars', { naturalWidth: 2880, naturalHeight: 2560 }), undefined);
  assert.equal(walkSheet('pup', { naturalWidth: 408, naturalHeight: 305 }), undefined);
  assert.equal(walkSheet('rocky', { naturalWidth: 4800, naturalHeight: 4800 }), undefined);
  assert.equal(walkSheet('joi', { naturalWidth: 90, naturalHeight: 90 }), undefined);
  assert.equal(walkSheet('joi', { naturalWidth: 3078, naturalHeight: 3078 }), undefined);
  assert.ok(walkSheet('joi', { naturalWidth: 3072, naturalHeight: 3072 }));
  assert.ok(walkSheet('joi', { naturalWidth: 3168, naturalHeight: 2816 }));
  assert.equal(createStageWalk('golden', undefined, { id: 'golden' }).canWalk, true);
  assert.equal(createStageWalk('tars', undefined, { id: 'tars' }).sheet, undefined);
});

test('AI walks use the matching portrait only and fall back to the original front gait without a calibrated sheet', async () => {
  const { poseWalkArt } = await loadWorkspaceModule('studio-ui', 'components/pet-greeting');
  for (const id of aiIds) {
    for (const stamp of [
      data => createHash('sha256').update(data).digest('hex').slice(0, 12) + '.w',
      data => 'data:image/webp;base64,' + data.toString('base64'),
    ]) {
      for (const pose of ['idle', 'working', 'waiting', 'happy', 'error', 'sleep']) {
        const art = { walk: id + '.walk', idle: stamp(portrait(id)), [pose]: stamp(portrait(id, pose)) };
        assert.equal(poseWalkArt(id, pose, art), pose === 'sleep' ? undefined : art.walk, id + '/' + pose);
        assert.equal(poseWalkArt(id, pose, art, { ...art, idle: 'replacement.w' }), undefined);
        assert.equal(poseWalkArt(id, pose, art, { ...art, [pose]: 'replacement.w' }), undefined);
      }
    }
    const customArt = { idle: 'replacement.w', working: 'replacement-work.w', walk: 'deadbeef0001.w' };
    assert.equal(poseWalkArt(id, 'idle', customArt), 'deadbeef0001.w', id + ' custom idle + custom walk');
    assert.equal(poseWalkArt(id, 'working', customArt), undefined, id + ' custom working still blocks bundled/idle walk');
    for (const [naturalWidth, naturalHeight] of [[2304, 2304], [2880, 2560], [3168, 2815]]) {
      const bad = walkSheet(id, { naturalWidth, naturalHeight });
      assert.equal(bad, undefined);
      assert.ok(createStageWalk(id, 'idle', bad).front);
    }
    const sheet = walkSheet(id, { naturalWidth: 3168, naturalHeight: 2816 });
    const walk = createStageWalk(id, 'idle', sheet);
    assert.ok(walk.sheet && walk.forward && !walk.front);
    assert.deepEqual([sheet.cell, sheet.frames, sheet.fps, sheet.fit.scale], [352, 72, 24, 1.125]);
  }
});

test('every decoded walk frame needs visible content and a transparent background', () => {
  const sheet = walkSheet('pup', { naturalWidth: 96, naturalHeight: 72 });
  const pixels = new Uint8ClampedArray(96 * 72 * 4);
  assert.equal(validCells(sheet, pixels), false);
  pixels.fill(255);
  assert.equal(validCells(sheet, pixels), false);
  for (let y = 0; y < 72; y++) {
    for (let x = 0; x < 96; x++) if (x % 24 < 5) pixels[(y * 96 + x) * 4 + 3] = 0;
  }
  assert.equal(validCells(sheet, pixels), true);
  for (const alpha of [0, 255]) {
    for (let y = 48; y < 72; y++) pixels.fill(alpha, (y * 96 + 72) * 4, (y + 1) * 96 * 4);
    assert.equal(validCells(sheet, pixels), false, 'a single broken final cell rejects the full sheet');
  }
});

test('calibrated walking takes play every authored frame at 24 fps on both 60 and 120 Hz displays', async () => {
  const { detectImageHeader } = await loadWorkspaceModule('store');
  for (const [id, pose, frames, cell] of [
    ['pup', 'walk', 72, 320], ['golden', 'walk', 72, 320], ['whale', 'walk', 72, 320],
    ['whale', 'walk_chibi', 72, 320], ['rocky', 'walk', 72, 320],
    ...aiIds.map(id => [id, 'walk', 72, 352]),
    ['joi', 'walk', 72, 352], ['joi', 'walk_cyber', 72, 352], ['joi', 'walk_billboard', 72, 352],
  ]) {
    const { width, height } = detectImageHeader(portrait(id, pose));
    const variant = pose.includes('_') ? pose.slice(5) : undefined;
    const sheet = walkSheet(id, { naturalWidth: width, naturalHeight: height }, variant);
    assert.ok(sheet?.fit, id + '/' + pose);
    assert.deepEqual([sheet.frames, sheet.cell, sheet.fps], [frames, cell, 24]);
    for (const hz of [60, 120]) {
      const w = createStageWalk(id, undefined, sheet);
      fitStageWalk(w, 800);
      walkTo(w, 2 * w.cycle);
      if (!w.forward) w.velocity = w.cruise; // Rocky's cadence tracks distance at cruising speed.
      const seen = [];
      const context = { clearRect() {}, drawImage(_, x, y) { seen.push((y * sheet.cols + x) / sheet.cell); } };
      const draw = sheetPainter({ dataset: {}, getContext: () => context }, sheet);
      for (let tick = 0; tick < frames * hz / 24; tick++) {
        draw(w.elapsed);
        stepStageWalk(w, 1 / hz);
      }
      assert.deepEqual(seen, Array.from({ length: frames }, (_, i) => i), id + ' at ' + hz + ' Hz');
      if (w.forward) assert.equal(w.moving, false);
      else assert.ok(Math.abs(w.offset - w.cycle) < 1e-7);
    }
  }
});

test('a tiny AI portrait drag settles directly, without starting a full three-second walk', () => {
  for (const id of aiIds) {
    const sheet = walkSheet(id, { naturalWidth: 3168, naturalHeight: 2816 });
    for (const hz of [60, 120]) {
      const w = createStageWalk(id, 'idle', sheet);
      guideStageWalk(w, 2);
      for (let n = 0; n < hz / 10; n++) stepStageWalk(w, 1 / hz);
      releaseStageWalk(w);
      for (let n = 0; n < hz / 4; n++) stepStageWalk(w, 1 / hz);
      assert.ok(!w.dragging && !w.moving && w.elapsed === 0, id);
    }
  }
});

test('a single sheet plays exact square frames in row order, once when clicked and continuously while dragging', () => {
  for (const [id, cols, rows, fps] of [['pup', 4, 3, 12], ['joi', 6, 6, 24], ['rocky', 6, 6, 24]]) {
    const image = { naturalWidth: cols * 256, naturalHeight: rows * 256 };
    const sheet = walkSheet(id, image);
    assert.equal(sheet.fps, fps);
    const crops = [];
    const context = { clearRect() {}, drawImage(...args) { crops.push(args); } };
    const draw = sheetPainter({ dataset: {}, getContext: () => context }, sheet);
    for (let i = 0; i < cols * rows; i++) {
      draw(i / fps);
      draw((i + 0.5) / fps);
      assert.deepEqual(crops[i], [image, i % cols * 256, Math.floor(i / cols) * 256, 256, 256, 0, 0, 256, 256]);
    }
    assert.equal(crops.length, cols * rows);
    if (id === 'rocky') continue;
    for (const variant of id === 'joi' ? [undefined, ...variants.slice(0, -1)] : [undefined]) {
      const w = createStageWalk(id, variant, sheet);
      walkTo(w, -81);
      assert.ok(w.canWalk && w.moving && w.forward);
      const duration = 120 * (cols * rows / fps);
      for (let i = 0; i < duration; i++) {
        assert.ok(w.moving && !w.offset && !w.facing && !w.weight);
        stepStageWalk(w, 1 / 120);
      }
      assert.equal(w.moving, false);
      patrolStage(w);
      w.dragging = true;
      for (let i = 0; i < duration + 20; i++) stepStageWalk(w, 1 / 120);
      assert.ok(w.moving && w.elapsed > sheet.frames / fps, 'drag loops the frame number without resetting scale');
      w.dragging = false;
      for (let i = 20; i < duration; i++) {
        assert.ok(w.moving, 'release keeps playing until the last frame of this cycle');
        stepStageWalk(w, 1 / 120);
      }
      assert.ok(!w.moving && Math.abs(w.elapsed - 2 * sheet.frames / fps) < 1e-7);
      walkTo(w, 1);
      w.dragging = true;
      walkTo(w, 0);
      assert.ok(!w.dragging && !w.moving, 'explicit stop is immediate');
      walkTo(w, 1, true);
      assert.equal(w.moving, false, 'reduced motion never starts the clip');
    }
  }
});

test('Rocky moves a bounded side-view sheet, mirrors on reversal and brakes consistently at 60 and 120 Hz', () => {
  const sheet = walkSheet('rocky', { naturalWidth: 1200, naturalHeight: 1200 });
  const walk = createStageWalk('rocky', undefined, sheet), fast = createStageWalk('rocky', undefined, sheet);
  for (const [w, fps] of [[walk, 60], [fast, 120]]) {
    fitStageWalk(w, 420);
    walkTo(w, 500);
    assert.equal(w.goal + w.radius, 210);
    assert.equal(w.offset, 0);
    for (let i = 0; i < fps; i++) stepStageWalk(w, 1 / fps);
    assert.ok(w.offset > 25 && w.offset < w.goal && w.facing === 1);
    assert.ok(Math.abs(w.elapsed - w.offset / w.cruise) < 1e-7, 'cadence follows distance traveled');
  }
  assert.ok(Math.abs(walk.offset - fast.offset) < 0.0001);
  const x = walk.offset;
  walkTo(walk, -23);
  stepStageWalk(walk, 1 / 60);
  assert.ok(walk.offset > x && walk.facing === 1, 'mirror only after reversing');
  for (let i = 0; i < 360; i++) stepStageWalk(walk, 1 / 60);
  assert.ok(!walk.moving && walk.facing === -1);
  assert.equal(walk.offset, -23);
  patrolStage(walk);
  for (let i = 0; i < 400; i++) stepStageWalk(walk, 1 / 60);
  assert.equal(walk.offset, -23, 'a patrol returns to its own starting position');
  assert.equal(walk.moving, false);
  walkTo(walk, 83, true);
  assert.ok(!walk.moving && !walk.weight && !walk.phase && walk.offset === 83, 'reduced motion moves instantly');
  fitStageWalk(walk, 180);
  assert.equal(walk.offset, walk.bound);
});

test('whale and TARS lift alternating supports without a jump at either contact', () => {
  for (const start of [0, Math.PI]) assert.ok(Math.max(footLift(start - 0.001), footLift(start + 0.001)) < 0.00001);
  for (let i = 1; i < 16; i++) {
    assert.ok(footLift(Math.PI * i / 16) > 0 && footLift(Math.PI * (1 + i / 16)) === 0);
  }
  assert.equal(stageHop({ id: 'whale', phase: Math.PI / 2, weight: 1, landing: 0 }), -4.2);
});

test('drag loops the middle strides and releases through the last frame at 60 and 120 Hz', async () => {
  const { detectImageHeader } = await loadWorkspaceModule('store');
  for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', ...aiIds]) {
    const { width, height } = detectImageHeader(portrait(id, 'walk'));
    const sheet = walkSheet(id, { naturalWidth: width, naturalHeight: height });
    const { loopStart, loopEnd } = sheet.fit;
    assert.ok(loopStart >= 0 && loopEnd <= sheet.frames && loopEnd > loopStart);
    if (id === 'joi') assert.deepEqual([loopStart, loopEnd], [4, 65]);
    if (id === 'pup') assert.deepEqual([loopStart, loopEnd], [14, 38]);
    if (id === 'golden') assert.deepEqual([loopStart, loopEnd], [22, 44]);
    if (id === 'whale') assert.deepEqual([loopStart, loopEnd], [2, 70]);
    if (id === 'rocky') assert.deepEqual([loopStart, loopEnd], [18, 54]);
    for (const hz of [60, 120]) {
      const w = createStageWalk(id, id === 'joi' ? 'rain' : undefined, sheet);
      fitStageWalk(w, 420);
      const seen = [];
      const context = { clearRect() {}, drawImage(_, x, y) { seen.push((y * sheet.cols + x) / sheet.cell); } };
      const draw = sheetPainter({ dataset: {}, getContext: () => context }, sheet);
      // Outlive at least four cycles, initially hold against a physical
      // boundary, reverse once and keep walking in the opposite direction.
      let tick = 0;
      for (; tick < hz * 16; tick++) {
        guideStageWalk(w, tick < hz * 6 ? 250 + tick : -tick);
        assert.ok(w.dragging && w.moving);
        draw(w.elapsed);
        stepStageWalk(w, 1 / hz);
        assert.ok(Math.abs(w.offset) <= w.bound);
        if (id === 'rocky' && tick === hz * 6) assert.equal(w.facing, 1);
        if (id === 'rocky' && tick === hz * 7) assert.equal(w.facing, -1);
      }
      assert.equal(seen.length, 16 * sheet.fps);
      const frameAt = k => k < loopEnd ? k : loopStart + (k - loopStart) % (loopEnd - loopStart);
      assert.deepEqual(seen, seen.map((_, k) => frameAt(k)), id + ' at ' + hz + ' Hz');
      const exit = frameAt(seen.length);
      releaseStageWalk(w);
      assert.ok(!w.dragging);
      for (let i = 0; w.moving && i < 4 * hz; i++) {
        draw(w.elapsed);
        stepStageWalk(w, 1 / hz);
      }
      assert.ok(!w.moving);
      assert.deepEqual(seen.slice(16 * sheet.fps), Array.from({ length: sheet.frames - exit }, (_, k) => exit + k));
      guideStageWalk(w, 88);
      stepStageWalk(w, 1 / hz);
      assert.ok(w.moving && w.elapsed < 0.02);
      walkTo(w, 0, true);
      assert.ok(!w.dragging && !w.moving && !w.elapsed);
    }
  }
});

test('front-facing rigs keep alternating contacts during a drag and settle before resuming', () => {
  for (const [id, pose] of [['whale', 'idle'], ['whale', 'chibi'], ['tars', 'idle'], ...aiIds.map(id => [id, 'idle'])]) {
    for (const hz of [60, 120]) {
      const w = createStageWalk(id, pose);
      let previous = 0, previousContact = [0, 0];
      for (let tick = 0; tick < hz * 30; tick++) {
        if (!(tick % 5)) guideStageWalk(w, 82);
        stepStageWalk(w, 1 / hz);
        assert.ok(w.moving && !w.offset && !w.facing);
        assert.ok(w.phase >= previous && w.phase - previous < 0.17, 'never restart a planted pose');
        previous = w.phase;
        if (tick > 2 * hz) assert.ok(w.front.depth === 1 && w.weight === 1, 'no repeated zoom or hesitation');
        const contact = [w.front.contactL, w.front.contactR];
        assert.ok(contact.every((value, i) => Math.abs(value - previousContact[i]) < 1));
        previousContact = contact;
      }
      assert.ok(w.phase > 60 * Math.PI);
      for (let i = 0; i < hz; i++) stepStageWalk(w, 1 / hz);
      assert.ok(!w.moving && w.dragging && !w.weight && !stageHop(w), 'held still, feet down');
      guideStageWalk(w, 99);
      assert.ok(w.moving && w.dragging);
      for (let i = 0; i < hz / 2; i++) {
        guideStageWalk(w, 100 + i);
        stepStageWalk(w, 1 / hz);
      }
      const before = w.phase;
      releaseStageWalk(w);
      for (let i = 0; i < hz; i++) stepStageWalk(w, 1 / hz);
      assert.ok(!w.moving && !w.dragging && !w.weight && w.phase >= before && w.phase - before < Math.PI);
    }
  }
  const seated = createStageWalk('golden');
  guideStageWalk(seated, 60);
  assert.ok(!seated.canWalk && !seated.dragging && !seated.moving);
});

test('seated Golden stays put during a drag but explicit strolls and replacement takes remain playable', () => {
  const sheet = walkSheet('golden', { naturalWidth: 2880, naturalHeight: 2560 });
  const art = portrait('golden', 'walk');
  for (const token of [createHash('sha256').update(art).digest('hex').slice(0, 12) + '.w', 'data:image/webp;base64,' + art.toString('base64')]) {
    const w = createStageWalk('golden', 'idle', sheet, token);
    guideStageWalk(w, 100);
    assert.ok(w.canWalk && !w.dragging && !w.moving);
    patrolStage(w);
    assert.ok(w.moving && !w.dragging);
  }
  const replacement = createStageWalk('golden', 'idle', sheet, 'custom.w');
  guideStageWalk(replacement, 60);
  assert.ok(replacement.moving && replacement.dragging);
});

test('Rocky does not flicker on a vertical drag and brakes at the last location', () => {
  const w = createStageWalk('rocky', 'idle', walkSheet('rocky', { naturalWidth: 2880, naturalHeight: 2560 }));
  fitStageWalk(w, 460);
  for (let i = 0; i < 120; i++) {
    guideStageWalk(w, 2 * Math.sin(i / 8));
    stepStageWalk(w, 1 / 60);
    assert.ok(w.moving && w.facing === 1);
  }
  for (let i = 0; i < 60; i++) {
    guideStageWalk(w, -120);
    stepStageWalk(w, 1 / 60);
  }
  assert.equal(w.facing, -1);
  const before = w.offset;
  releaseStageWalk(w);
  for (let i = 0; i < 180; i++) stepStageWalk(w, 1 / 60);
  assert.ok(!w.moving && !w.velocity && before > w.offset && w.offset > before - 5);
});

test('body drags, long presses, cancellation and motion preferences share the real Studio controls', async t => {
  const restore = installDocument();
  const studio = await loadStudio();
  const host = new TestElement('div');
  const globals = new Map(['window', 'requestAnimationFrame', 'cancelAnimationFrame'].map(key => [key, globalThis[key]]));
  const events = new Map(), changes = new Set(), raf = new Map();
  const media = { matches: false, addEventListener: (_, fn) => changes.add(fn), removeEventListener: (_, fn) => changes.delete(fn) };
  globalThis.window = {
    matchMedia: () => media, addEventListener: (key, fn) => events.set(key, fn), removeEventListener: key => events.delete(key),
  };
  let seq = 0, now = 1000;
  globalThis.requestAnimationFrame = fn => { raf.set(++seq, fn); return seq; };
  globalThis.cancelAnimationFrame = id => raf.delete(id);
  t.after(() => {
    studio.render(null, host);
    restore();
    for (const [name, value] of globals) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  document.createElement = tag => Object.assign(new TestElement(tag), {
    dataset: {}, clientWidth: 420, onpointerdown: null, onpointermove: null, onpointerup: null, onpointercancel: null,
    closest() { return this; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 160, height: 160 }),
  });
  document.createElementNS = (_, tag) => document.createElement(tag);
  const snapshot = studio.createDefaultSnapshot();
  snapshot.desktopPet = { ...snapshot.desktopPet, enabled: false, character: 'whale', style: 'chibi', clickSound: false };
  snapshot.desktopPetPoses = { whale: { chibi: 'data:image/webp;base64,' + portrait('whale', 'chibi').toString('base64') } };
  const render = () => studio.render(studio.h(studio.DesktopPetCard, {
    snapshot: { ...snapshot }, isDark: true, onSensoryChange() {}, onPetChange() {}, t: key => key,
  }), host);
  render();
  render();
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 50000 });
  const body = host.by('class', 'oasis-pet-specimen'), stage = host.by('class', 'oasis-pet-runway');
  const pointer = async (type, clientX) => {
    const e = { target: body, button: 0, buttons: 1, pointerId: 42, clientX, clientY: 32 };
    await body.fire(type, e);
    await stage.fire(type, e); // TestElement has no native bubbling.
  };
  const tick = async frames => {
    for (let i = 0; i < frames; i++) {
      const pending = [...raf.values()];
      raf.clear();
      now += 1000 / 60;
      pending.forEach(fn => fn(now));
    }
    await new Promise(setImmediate);
  };
  const down = () => pointer('pointerdown', 80);
  const move = x => pointer('pointermove', x);
  await down();
  await move(84);
  assert.equal(stage.dataset.walking, '0', 'ignore small taps');
  await move(98);
  assert.equal(stage.dataset.walking, '1');
  assert.equal(body.style.getPropertyValue('--pet-drag-rot'), '0deg');
  await tick(70);
  assert.equal(stage.dataset.walking, '0', 'a stationary press rests');
  await move(120);
  assert.equal(stage.dataset.walking, '1');
  await pointer('pointerup', 120);
  const line = host.by('class', 'oasis-pet-quip').textContent;
  await body.fire('click', { detail: 1, clientX: 120, clientY: 32 });
  assert.equal(host.by('class', 'oasis-pet-quip').textContent, line, 'the click synthesized on release is consumed');
  await tick(70);
  assert.equal(stage.dataset.walking, '0');
  await down();
  t.mock.timers.tick(400);
  for (const x of [70, 110, 65, 95]) { await move(x); await tick(1); }
  assert.equal(body.getAttribute('data-rub'), '1');
  assert.equal(stage.dataset.walking, '0', 'a held stroke pets the head');
  await pointer('pointerup', 95);
  await down();
  await move(105);
  assert.equal(stage.dataset.walking, '1');
  events.get('blur')();
  assert.ok(!events.has('pointerup'));
  await tick(70);
  assert.equal(stage.dataset.walking, '0');
  const uri = pose => 'data:image/webp;base64,' + portrait('whale', pose).toString('base64');
  snapshot.desktopPet = { ...snapshot.desktopPet, style: 'hoodie' };
  snapshot.desktopPetPoses = { whale: { idle: uri('idle'), hoodie: uri('hoodie') } };
  render();
  assert.ok(host.by('data-pose', 'hoodie'));
  await down();
  await move(104);
  assert.equal(stage.dataset.walking, '1');
  assert.ok(host.by('data-pose', 'idle'), 'switch to the walking rig on a drag');
  await pointer('pointerup', 104);
  await tick(70);
  assert.ok(host.by('data-pose', 'hoodie'), 'restore the selected look at the last contact');
  await stage.fire('keydown', { key: ' ' });
  assert.equal(stage.dataset.walking, '1');
  media.matches = true;
  changes.forEach(fn => fn());
  assert.equal(stage.dataset.walking, '0');
  await down();
  await move(124);
  assert.equal(stage.dataset.walking, '0');
  await pointer('pointercancel', 124);
  snapshot.desktopPetPoses.whale.hoodie = uri('chibi');
  render();
  assert.equal(host.by('class', 'oasis-pet-ground'), undefined, 'never swap a replacement for the built-in walking body');
});

test('Joi keeps linked shoulders and hips, rigid facial features and fingers, and planted boots', async () => {
  const { buildStageMesh, stageTransforms, JOINTS } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  assert.equal(classifyStudioPetZone('joi', 0.43, 0.25, true), 'paw');
  assert.equal(classifyStudioPetZone('joi', 0.63, 0.53, true), 'paw');
  assert.equal(classifyStudioPetZone('joi', 0.40, 0.53, true, 'cyber'), 'paw');
  assert.equal(classifyStudioPetZone('joi', 0.40, 0.53, true), 'hem');
  const cyber = 'data:image/webp;base64,' + portrait('joi', 'cyber').toString('base64');
  assert.ok(hasStageRig('joi', cyber, 'cyber'));
  assert.ok(!hasStageRig('joi', cyber, 'coat') && !hasStageRig('joi', 'replacement.w', 'cyber'));
  for (const variant of [undefined, 'cyber']) {
    const { vertices } = buildStageMesh('joi', false, variant);
    for (const phase of [0, 0.5, 1, 1.5]) {
      const motion = { ...initialStageMotion(), time: 2.7, step: phase * Math.PI, pace: 1, facing: 1, x: 0.7 };
      const rows = stageTransforms('joi', motion, undefined, false, variant);
      const point = (x, y) => {
        const vertex = (y / 8 * 81 + x / 8) * (2 + JOINTS);
        return [x, y].map((v, axis) => {
          for (let j = 0; j < JOINTS; j++) {
            const k = j * 6 + axis * 3;
            v += vertices[vertex + 2 + j] * (x * rows[k] + y * rows[k + 1] + rows[k + 2]);
          }
          return v;
        });
      };
      const footL = point(240, 600), footR = point(336, 600);
      assert.deepEqual(footL, [240, 600]);
      assert.deepEqual(footR, [336, 600]);
      if (phase % 1) {
        assert.ok((point(320, 152)[0] - 320) * (point(320, 304)[0] - 320) < 0, 'shoulders counterbalance hips');
      }
      for (const [x, y, width] of [[312, 64, 24], [392, 336, 16], [232, 600, 24], [328, 600, 16]]) {
        const a = point(x, y), b = point(x + width, y);
        assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - width) < 0.1);
      }
    }
  }
});

test('every Joi wardrobe pose and the chibi whale has an independent hand target and a verified source', () => {
  const hands = { cyber: [256, 333], rain: [232, 169], noir: [320, 271], sync: [234, 327],
    billboard: [397, 125], error: [302, 115], chibi: [183, 283] };
  for (const pose of variants) {
    const id = pose === 'chibi' ? 'whale' : 'joi';
    const art = portrait(id, pose);
    const stamp = createHash('sha256').update(art).digest('hex').slice(0, 12) + '.w';
    assert.ok(hasStageRig(id, stamp, pose));
    assert.ok(hasStageRig(id, 'data:image/webp;base64,' + art.toString('base64'), pose));
    assert.equal(hasStageRig(id, 'different.w', pose), false);
    assert.equal(hasStageRig(id, stamp, 'coat'), false);
    const [x, y] = hands[pose];
    assert.equal(classifyStudioPetZone(id, x / 640, y / 640, true, pose), 'paw', pose);
  }
  assert.equal(classifyStudioPetZone('whale', 0.75, 0.68, true, 'chibi'), 'tail');
  assert.equal(classifyStudioPetZone('whale', 0.54, 0.57, true, 'chibi'), 'plushie');
});

test('wardrobe buttons select each rig, keep a chosen Joi pose on mood changes and restore the classic whale', async (t) => {
  const restore = installDocument();
  const studio = await loadStudio();
  const host = new TestElement('div');
  t.after(() => { studio.render(null, host); restore(); });
  const snapshot = studio.createDefaultSnapshot();
  const url = (id, pose) => 'data:image/webp;base64,' + portrait(id, pose).toString('base64');
  const wardrobe = Object.fromEntries(['coat', ...variants.slice(0, -1)].map(pose => [pose, url('joi', pose)]));
  snapshot.desktopPetPoses = { joi: wardrobe, whale: { idle: url('whale', 'idle'), chibi: url('whale', 'chibi') } };
  snapshot.desktopPet = { ...snapshot.desktopPet, enabled: false, character: 'joi', style: 'auto', clickSound: false };
  const render = (patch = {}) => {
    snapshot.desktopPet = { ...snapshot.desktopPet, ...patch };
    studio.render(studio.h(studio.DesktopPetCard, {
      snapshot: { ...snapshot }, isDark: true, onSensoryChange() {}, onPetChange: render, t: k => k,
    }), host);
  };
  const select = async (style, pose) => {
    await host.by('data-style', style).parentNode.fire('click', {});
    assert.equal(snapshot.desktopPet.style, style);
    assert.ok(host.by('data-pose', pose), pose);
    const ground = host.all(el => el.getAttribute('class') === 'oasis-pet-ground');
    const canMeshWalk = snapshot.desktopPet.character === 'whale';
    if (canMeshWalk) assert.match(ground[0].getAttribute('aria-keyshortcuts'), /Space Home Escape/);
    else assert.equal(ground.length, 0);
  };
  render();
  for (const pose of Object.keys(wardrobe)) await select(pose === 'error' ? 'glitch' : pose, pose);
  await select('noir', 'noir');
  const moods = host.by('class', 'oasis-pet-moods').childNodes;
  await moods.at(-2).fire('click', {});
  assert.ok(host.by('data-pose', 'noir'));
  await moods[0].fire('click', {});
  snapshot.desktopPetAvailable = true;
  render({ character: 'whale', style: 'auto', enabled: true });
  assert.equal(host.by('class', 'oasis-pet-actions').childNodes.length, 4, 'front portraits offer approach without a duplicate chase button');
  await select('chibi', 'chibi');
  await select('auto', 'idle');
});

test('Joi borrows only the original coat recording and preserves dedicated takes and custom art', async () => {
  const { poseWalkArt } = await loadWorkspaceModule('studio-ui', 'components/pet-greeting');
  const art = { walk: 'coat.walk', walk_cyber: 'cyber.walk', walk_billboard: 'bb.walk' };
  const tokens = Object.fromEntries(['coat', 'walk', 'rain', 'sync', 'noir', 'error'].map(pose =>
    [pose, 'data:image/webp;base64,' + portrait('joi', pose).toString('base64')]));
  assert.equal(poseWalkArt('joi', 'coat', art, tokens), 'coat.walk');
  assert.equal(poseWalkArt('joi', 'cyber', art, tokens), 'cyber.walk');
  assert.equal(poseWalkArt('joi', 'billboard', art, tokens), 'bb.walk');
  assert.equal(poseWalkArt('joi', 'unknown', art, tokens), undefined);
  assert.equal(poseWalkArt('joi', 'rain', art), undefined, 'unverified recordings stay with the base look');
  assert.equal(poseWalkArt('joi', 'rain', tokens), tokens.walk);
  assert.equal(poseWalkArt('joi', 'noir', art, { coat: 'fe969ca0927c.w', noir: 'a4865fcad10d.w', walk: '247e4c0243d1.w' }), 'coat.walk');
  for (const pose of ['sync', 'rain', 'noir', 'error', 'hologram']) {
    assert.equal(poseWalkArt('joi', pose, art, tokens), 'coat.walk');
    for (const key of ['coat', 'walk', ...(pose === 'hologram' ? [] : [pose])]) {
      assert.equal(poseWalkArt('joi', pose, art, { ...tokens, [key]: 'replacement.w' }), undefined);
    }
    assert.equal(poseWalkArt('joi', pose, { ...art, ['walk_' + pose]: 'own' }, tokens), 'own');
    assert.equal(createStageWalk('joi', pose).canWalk, false, 'missing sheet must not animate painted shoes');
  }
});

test('Joi releases before toe-off and never mirrors or restarts her recording on a short drag', () => {
  for (const [pose, start, end] of [['coat', 4, 65], ['cyber', 29, 59], ['billboard', 4, 69]]) {
    const sheet = walkSheet('joi', { naturalWidth: 3168, naturalHeight: 2816 }, pose);
    assert.deepEqual([sheet.fit.loopStart, sheet.fit.loopEnd], [start, end]);
    for (const hz of [60, 120]) {
      const w = createStageWalk('joi', pose, sheet);
      guideStageWalk(w, -92);
      for (let i = 0; i < hz / 3; i++) stepStageWalk(w, 1 / hz);
      releaseStageWalk(w);
      for (let i = 0; i < hz / 2; i++) {
        const before = w.elapsed;
        stepStageWalk(w, 1 / hz);
        assert.ok(!w.facing && !w.offset && w.elapsed <= before);
      }
      assert.ok(!w.moving && !w.dragging);
    }
  }
});

test('Rocky resumes a requested loop after the preview grows wide enough again', () => {
  const sheet = walkSheet('rocky', { naturalWidth: 2880, naturalHeight: 2560 });
  const w = createStageWalk('rocky', 'idle', sheet);
  fitStageWalk(w, 80);
  startContinuousWalk(w);
  stepStageWalk(w, 1 / 60);
  assert.ok(!w.moving && w.continuous);
  fitStageWalk(w, 420);
  stepStageWalk(w, 1 / 60);
  assert.ok(w.moving && w.offset > 0);
});

test('whale and TARS approach the camera in three steps, pause near the viewer and return without sliding sideways', () => {
  for (const id of ['whale', 'tars']) {
    const samples = [];
    for (const fps of [60, 120]) {
      const walk = createStageWalk(id);
      fitStageWalk(walk, 460);
      walkTo(walk, 210);
      let peak = 0, previous = 0, planted = false, held = 0;
      for (let i = 1; i <= fps * 7; i++) {
        stepStageWalk(walk, 1 / fps);
        assert.equal(walk.offset, 0);
        assert.equal(walk.facing, 0);
        const { depth, look, stepping, phase, load } = walk.front;
        assert.ok(Math.abs(depth - previous) < 0.04);
        previous = depth;
        if (i === fps / 10) assert.ok(look > 0.8 && depth === 0, 'look up before the first step');
        if (i === fps / 2) samples.push([phase, depth, load]);
        peak = Math.max(peak, depth);
        if (!stepping && depth === 1) { held++; planted ||= phase === Math.PI * 3; }
      }
      assert.ok(peak === 1 && planted && held >= 2 * fps);
      assert.ok(!walk.moving && !walk.front.active && walk.front.depth === 0);
      patrolStage(walk);
      for (let i = 0; i < fps * 0.4; i++) stepStageWalk(walk, 1 / fps);
      const stopped = walk.front.phase;
      walkTo(walk, 0);
      for (let i = 0; i < fps * 3; i++) stepStageWalk(walk, 1 / fps);
      assert.ok(walk.front.phase >= stopped && walk.front.phase < stopped + Math.PI);
      assert.equal(walk.front.depth, 0);
      walkTo(walk, 1, true);
      assert.ok(!walk.moving && !walk.front.active && walk.front.depth === 1);
      walkTo(walk, 0, true);
      assert.equal(walk.front.depth, 0);
      patrolStage(walk);
      for (let i = 0; i < fps * 0.35; i++) stepStageWalk(walk, 1 / fps);
      walkTo(walk, 0, true);
      assert.ok(!walk.weight && !walk.phase && !walk.landing && !stageHop(walk));
    }
    assert.ok(samples[0].every((value, i) => Math.abs(value - samples[1][i]) < 1e-9));
  }
});

test('v2.13.0 continuous walk loops indefinitely until stopped, routes non-chibi whale to walk.webp, and keeps TARS 4-slab crutch & pinwheel rigid', async () => {
  const { poseWalkArt } = await loadWorkspaceModule('studio-ui', 'components/pet-greeting');
  const { buildStageMesh, stageTransforms } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-rig');
  // 1. Whale non-chibi poses route to walk.webp (zero mesh warp)
  const whaleArt = { walk: 'whale.walk', walk_chibi: 'whale.chibi.walk' };
  for (const pose of ['idle', 'hoodie', 'r1', 'plush', 'working']) {
    assert.equal(poseWalkArt('whale', pose, whaleArt), 'whale.walk');
  }
  assert.equal(poseWalkArt('whale', 'chibi', whaleArt), 'whale.chibi.walk');

  // 2. Continuous loop walk runs across many cycles for sheet walkers, Rocky patrol, and TARS until explicitly stopped
  const pupSheet = walkSheet('pup', { naturalWidth: 9 * 320, naturalHeight: 8 * 320 });
  const loopPup = createStageWalk('pup', undefined, pupSheet);
  startContinuousWalk(loopPup);
  for (let i = 0; i < 60 * 10; i++) stepStageWalk(loopPup, 1 / 60);
  assert.ok(loopPup.continuous && loopPup.moving, 'sheet continuous walk keeps looping past 10s');
  stopContinuousWalk(loopPup);
  assert.equal(loopPup.continuous, false);
  for (let i = 0; i < 60 * 4; i++) stepStageWalk(loopPup, 1 / 60);
  assert.equal(loopPup.moving, false, 'sheet continuous walk settles cleanly after stop');

  const rockySheet = walkSheet('rocky', { naturalWidth: 9 * 320, naturalHeight: 8 * 320 });
  const loopRocky = createStageWalk('rocky', undefined, rockySheet);
  fitStageWalk(loopRocky, 460);
  startContinuousWalk(loopRocky);
  for (let i = 0; i < 60 * 10; i++) stepStageWalk(loopRocky, 1 / 60);
  assert.ok(loopRocky.continuous && loopRocky.moving, 'Rocky continuous patrol bounces indefinitely');
  stopContinuousWalk(loopRocky);
  for (let i = 0; i < 60 * 4; i++) stepStageWalk(loopRocky, 1 / 60);
  assert.equal(loopRocky.moving, false);

  const loopTars = createStageWalk('tars');
  startContinuousWalk(loopTars);
  for (let i = 0; i < 60 * 8; i++) stepStageWalk(loopTars, 1 / 60);
  assert.ok(loopTars.continuous && loopTars.moving && loopTars.phase > 14 * Math.PI);
  stopContinuousWalk(loopTars);
  for (let i = 0; i < 60 * 4; i++) stepStageWalk(loopTars, 1 / 60);
  assert.equal(loopTars.moving, false);

  // 3. TARS 4-slab rigid mesh: 4 disjoint strips, coplanar inner core {8,9} on 2+2 crutch-stride, 360 pinwheel roll on dance
  const tarsMesh = buildStageMesh('tars', false);
  assert.equal(tarsMesh.indices.length, 4 * 8 * 40 * 6);
  const mWalk = { ...initialStageMotion(), pace: 1, step: Math.PI * 0.5, time: 1 };
  const tWalk = stageTransforms('tars', mWalk);
  // Inner core slots 8 & 9 share identical transform (zero OLED split!)
  for (let k = 0; k < 6; k++) assert.ok(Math.abs(tWalk[8 * 6 + k] - tWalk[9 * 6 + k]) < 1e-6);
  const mDance = { ...initialStageMotion(), pace: 1, dance: 1, spin: 90, time: 0.5 };
  const tDance = stageTransforms('tars', mDance);
  // Outer/inner spokes spread by 45 deg increments during pinwheel roll (distinct cosines/sines)
  assert.ok(Math.abs(tDance[6 * 6 + 1] - tDance[8 * 6 + 1]) > 0.25);

  // TARS Crutch-Stride C1 continuity right across p=1 handoff (step = pi - eps -> pi + eps)
  const beforeHandoff = stageTransforms('tars', { ...initialStageMotion(), pace: 1, step: Math.PI - 0.005, contactL: 2, contactR: 4 });
  const afterHandoff = stageTransforms('tars', { ...initialStageMotion(), pace: 1, step: Math.PI + 0.005, contactL: 2, contactR: 4 });
  for (const slot of [6, 7, 8, 9]) {
    for (let k = 0; k < 6; k++) {
      assert.ok(Math.abs(beforeHandoff[slot * 6 + k] - afterHandoff[slot * 6 + k]) < 0.25,
        `TARS crutch pop at p=1 slot ${slot} k=${k}`);
    }
  }

  // TARS Pinwheel Roll finishes forward to 360 deg with zero backwards rewind and settles cleanly
  const pinMotion = initialStageMotion();
  tick(pinMotion, 0.4, { trick: 'dance' });
  let lastSpin = pinMotion.spin;
  assert.ok(lastSpin > 60);
  for (let i = 0; i < 90; i++) {
    advanceStageMotion(pinMotion, { typing: false, pointer: { x: 0, y: 0, warmth: 0, over: false }, side: 1, reaction: 'none', strolling: false, trick: 'none' }, 1 / 60);
    if (pinMotion.spin > 0) assert.ok(pinMotion.spin >= lastSpin, 'pinwheel spin must not rewind backwards');
    lastSpin = pinMotion.spin;
  }
  assert.equal(pinMotion.spin, 0);
  tick(pinMotion, 2.2, { trick: 'none' });
  assert.equal(isStageMotionSettled(pinMotion, { typing: false, pointer: { x: 0, y: 0, warmth: 0, over: false }, side: 1, reaction: 'none', strolling: false, trick: 'none' }), true);

  // 4. Joi non-coat outfits keep torso/hips/dress strictly distortion-free (legL/legR = 0)
  for (const variant of ['sync', 'rain', 'noir']) {
    const mesh = buildStageMesh('joi', false, variant);
    let maxThighWeight = 0;
    for (let i = 0; i < mesh.vertices.length; i += 18) {
      maxThighWeight = Math.max(maxThighWeight, mesh.vertices[i + 8], mesh.vertices[i + 9]);
    }
    assert.equal(maxThighWeight, 0, `Joi ${variant} must keep dress/thighs strictly warp-free`);
  }
});

test('Joi drag uses the approved recording and returns to dedicated strolls without a mid-take swap', async () => {
  const { prefersCoatForDrag } = await loadWorkspaceModule('studio-ui', 'components/pet-stage-motion');
  for (const pose of ['cyber', 'billboard']) {
    const keys = [pose, 'walk_' + pose, 'coat', 'walk'];
    for (const stamp of [
      art => createHash('sha256').update(art).digest('hex').slice(0, 12) + '.w',
      art => 'data:image/webp;base64,' + art.toString('base64'),
    ]) {
      const tokens = Object.fromEntries(keys.map(key => [key, stamp(portrait('joi', key))]));
      assert.equal(prefersCoatForDrag(pose, tokens), pose === 'billboard');
      for (const key of keys) assert.equal(prefersCoatForDrag(pose, { ...tokens, [key]: 'custom.w' }), false);
    }
    const image = () => ({ naturalWidth: 3168, naturalHeight: 2816 });
    const own = walkSheet('joi', image(), pose), coat = walkSheet('joi', image(), 'coat');
    const w = createStageWalk('joi', pose, own);
    if (pose === 'billboard') w.dragSheet = coat;
    const active = w.dragSheet ?? own;
    for (let i = 0; i < 1800; i++) {
      if (i % 6 === 0) guideStageWalk(w, 0);
      stepStageWalk(w, 1 / 60);
      assert.equal(w.sheet, active);
      assert.ok(w.moving && w.elapsed < active.fit.loopEnd / 24);
    }
    releaseStageWalk(w);
    for (let i = 0; i < 190; i++) stepStageWalk(w, 1 / 60);
    assert.equal(w.moving, false);
    startContinuousWalk(w);
    assert.equal(w.sheet, own);
    guideStageWalk(w, 0);
    assert.equal(w.sheet, own, 'an already playing stroll keeps its take');
    const draws = [];
    const paint = sheetPainter({ dataset: {}, getContext: () => ({ clearRect() {}, drawImage: img => draws.push(img) }) }, own);
    paint(0); paint(0, coat.image); paint(0, coat.image); paint(0);
    assert.deepEqual(draws, [own.image, coat.image, own.image]);
    assert.equal(draws[1], coat.image);
  }
});
