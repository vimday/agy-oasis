import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';

const store = await loadWorkspaceModule('store');

function sampleRigRegion(rig, u0, u1, v0, v1) {
  const x0 = Math.max(0, Math.floor(u0 * rig.width));
  const x1 = Math.min(rig.width - 1, Math.ceil(u1 * rig.width));
  const y0 = Math.max(0, Math.floor(v0 * rig.height));
  const y1 = Math.min(rig.height - 1, Math.ceil(v1 * rig.height));
  let maxR = 0, maxG = 0, maxB = 0, maxA = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = (y * rig.width + x) * 4;
      if (rig.rgba[o] > maxR) maxR = rig.rgba[o];
      if (rig.rgba[o + 1] > maxG) maxG = rig.rgba[o + 1];
      if (rig.rgba[o + 2] > maxB) maxB = rig.rgba[o + 2];
      if (rig.rgba[o + 3] > maxA) maxA = rig.rgba[o + 3];
    }
  }
  return { maxR, maxG, maxB, maxA };
}

describe('v2.5.0 Articulated Living Skeleton Engine & Calibrated Rig Maps', () => {
  it('verifies all 5 calibrated rig.png fixes (Joi coat hem/zero boots, Rocky 3-point pin/isolated claw, Whale hand-safe, Golden tail, Pup lower ear)', () => {
    const loadRig = (id) => store.decodePngRgba(fs.readFileSync(path.join(ROOT, 'plugin/assets/pet', id, 'rig.png')));

    // 1. Joi: zero knee/boot sway (v >= 0.65), zero face-center sway, crisp coat hem breeze (v in [0.46, 0.58])
    const joi = loadRig('joi');
    assert.equal(sampleRigRegion(joi, 0.35, 0.65, 0.65, 0.90).maxG, 0, 'Joi knees & boots must have G=0');
    assert.equal(sampleRigRegion(joi, 0.485, 0.530, 0.06, 0.14).maxG, 0, 'Joi center face must stay rigid (G=0)');
    assert.ok(sampleRigRegion(joi, 0.40, 0.60, 0.46, 0.58).maxG >= 160, 'Joi coat hem must carry breeze weights');

    // 2. Canon Project Hail Mary Rocky: isolated waving front-right tridactyl claw (.745, .595) + 3 planted feet pinned in A
    const rocky = loadRig('rocky');
    assert.ok(sampleRigRegion(rocky, 0.70, 0.80, 0.54, 0.65).maxG >= 180, 'Rocky outer front-right claw active');
    assert.equal(sampleRigRegion(rocky, 0.86, 0.92, 0.62, 0.68).maxG, 0, 'Rocky planted far-right leg must have G=0');
    assert.ok(sampleRigRegion(rocky, 0.86, 0.92, 0.62, 0.68).maxA >= 180, 'Rocky far-right foot pinned in A');
    assert.ok(sampleRigRegion(rocky, 0.08, 0.14, 0.61, 0.66).maxA >= 180, 'Rocky far-left foot pinned in A');

    // 3. Whale: raised waving hand/sleeve protected (G=0), ahoge & right hair curtain active
    const whale = loadRig('whale');
    assert.equal(sampleRigRegion(whale, 0.24, 0.34, 0.23, 0.36).maxG, 0, 'Whale raised waving hand/sleeve must have G=0');
    assert.ok(sampleRigRegion(whale, 0.40, 0.45, 0.03, 0.08).maxG >= 200, 'Whale ahoge active');
    assert.ok(sampleRigRegion(whale, 0.53, 0.59, 0.30, 0.42).maxG >= 160, 'Whale right hair curtain active');

    // 4. Golden: protruding tail active + full lower right ear active
    const golden = loadRig('golden');
    assert.ok(sampleRigRegion(golden, 0.09, 0.16, 0.77, 0.84).maxG >= 180, 'Golden protruding tail must carry wag weights');
    assert.ok(sampleRigRegion(golden, 0.76, 0.86, 0.30, 0.38).maxG >= 180, 'Golden right ear lower region active');

    // 5. Pup: full lower right ear active (previously clipped at v=0.21)
    const pup = loadRig('pup');
    assert.ok(sampleRigRegion(pup, 0.70, 0.80, 0.22, 0.27).maxG >= 140, 'Pup lower right ear must not be clipped');
  });

  it('verifies GPU 8-bone skinning (24x32 grid, buffer(1)), dynamic scruff drag pivot, TARS endurance seams, headPat squint preservation, and active-desk sleep guard', () => {
    const skelSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetSkeleton.swift'), 'utf8');
    const choreoSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetRigChoreography.swift'), 'utf8');
    const metalSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetMetal.swift'), 'utf8')
      + '\n' + fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetShaders.swift'), 'utf8');
    const rigSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetMetalRig.swift'), 'utf8');
    const petSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPet.swift'), 'utf8');
    const lifeSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetLife.swift'), 'utf8');
    const buildSh = fs.readFileSync(path.join(ROOT, 'native/audio-macos/build.sh'), 'utf8');
    const stylesPet = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/styles-pet.ts'), 'utf8');

    assert.ok(buildSh.includes('OasisDesktopPetSkeleton.swift') && buildSh.includes('OasisDesktopPetRigChoreography.swift'));
    assert.ok(skelSrc.includes('struct PetSkeletonUniforms') && skelSrc.includes('final class PetSkeletonRigState'));
    assert.ok(choreoSrc.includes('case .headPat:') && choreoSrc.includes('case .bellyTickle:') && choreoSrc.includes('case .idleLook:') && choreoSrc.includes('case .idleStretch:'));
    assert.ok(metalSrc.includes('constant uint kCols = 24;') && metalSrc.includes('constant uint kRows = 32;'));
    assert.ok(metalSrc.includes('constant SkeletonUniforms& skel [[buffer(1)]]') && metalSrc.includes('dynPivotV') && metalSrc.includes('24 * 32 * 6'));
    assert.ok(rigSrc.includes('slabBoundsEndurance') && rigSrc.includes('0.383') && rigSrc.includes('params.isDragging'));
    assert.ok(petSrc.includes('headPatSquintUntil') && petSrc.includes('allowBlinkWhileSuppressed: physicsState.isDragging'));
    assert.ok(lifeSrc.includes('let awaySec = Self.safeSecondsSinceLastInput()') && lifeSrc.includes('skeletonRig.isSettling()'));
    for (const kf of ['oasis-pet-work-sway', 'oasis-pet-read-scan', 'oasis-pet-wait-tilt', 'oasis-pet-happy-nod', 'oasis-pet-worry-sway']) {
      assert.ok(stylesPet.includes(kf), `styles-pet.ts missing ${kf}`);
    }
  });
});
