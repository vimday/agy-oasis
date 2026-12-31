import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const ROOT = process.cwd();
const PET_ROOT = path.join(ROOT, 'plugin/assets/pet');

const [protocol, sensory, petCatalog, petAssets, petQuips, stageMotion, stageRig] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('daemon', 'pet-catalog'),
  loadWorkspaceModule('daemon', 'pet-assets'),
  loadWorkspaceModule('daemon', 'pet-quip-bank'),
  loadWorkspaceModule('studio-ui', 'components/pet-stage-motion'),
  loadWorkspaceModule('studio-ui', 'components/pet-stage-rig'),
]);

const CLASSIC_IDS = ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars'];
const AI_IDS = ['claude', 'gemini', 'chatgpt', 'grok'];
const ALL_IDS = [...CLASSIC_IDS, ...AI_IDS];

function sha12(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').slice(0, 12);
}

describe('v2.34.0 Companion Self-Audit & AI Persona Roster', () => {
  it('registers all 10 built-in companions (6 classic + 4 AI personas) across protocol and sensory-engine', () => {
    assert.deepEqual([...protocol.DESKTOP_PET_CHARACTERS], ALL_IDS);
    assert.deepEqual([...protocol.AI_PERSONA_PET_CHARACTERS], AI_IDS);
    assert.deepEqual([...sensory.CLASSIC_COMPANION_IDS], CLASSIC_IDS);
    assert.deepEqual([...sensory.AI_COMPANION_IDS], AI_IDS);
    assert.deepEqual([...sensory.VECTOR_COMPANION_IDS], ALL_IDS);

    for (const id of AI_IDS) {
      assert.equal(protocol.isBuiltinDesktopPetCharacter(id), true);
      assert.equal(sensory.isAiCompanionId(id), true);
      assert.deepEqual([...protocol.DESKTOP_PET_STYLES_BY_CHARACTER[id]], ['auto']);
      const meta = sensory.VECTOR_COMPANION_META[id];
      assert.ok(meta.name && meta.zhName && meta.subtitle && meta.zhSubtitle && meta.accentHex.startsWith('#'));
      assert.equal(sensory.resolveCompanionPoseKey(id, 'reading', 'auto', false), 'working');
      assert.equal(sensory.resolveCompanionPoseKey(id, 'complete', 'auto', false), 'happy');
      assert.equal(sensory.resolveCompanionPoseKey(id, 'sleep', 'auto', false), 'sleep');
    }
    for (const id of CLASSIC_IDS) {
      assert.equal(sensory.isAiCompanionId(id), false);
    }
  });

  it('loads data-driven companion.json manifests and bilingual quips for all 4 AI personas', () => {
    petCatalog.clearBundledCompanionCatalogCache();
    const daemonSrc = path.join(ROOT, 'packages/daemon/src');
    petCatalog.registerBundledPetAssetRoot(daemonSrc);
    const allQuips = petCatalog.loadAllBundledCompanionQuips(AI_IDS, daemonSrc);
    for (const id of AI_IDS) {
      const m = petCatalog.loadBundledCompanionManifest(id, daemonSrc);
      assert.ok(m, `${id} companion.json loads`);
      assert.equal(m.id, id);
      assert.ok(m.quips && m.quips.zh, `${id} has EN+ZH quips`);
      for (const bucket of ['idle', 'working', 'waiting', 'happy', 'error', 'click']) {
        assert.ok(Array.isArray(m.quips[bucket]) && m.quips[bucket].length >= 2, `${id} EN ${bucket} quips`);
        assert.ok(Array.isArray(m.quips.zh[bucket]) && m.quips.zh[bucket].length >= 2, `${id} ZH ${bucket} quips`);
      }
      assert.ok(allQuips[id], `${id} in loadAllBundledCompanionQuips`);
      const enPool = petQuips.getPetQuipPool(id, 'working', false);
      const zhPool = petQuips.getPetQuipPool(id, 'working', true);
      assert.ok(enPool.length > 0 && zhPool.length > 0 && enPool[0] !== zhPool[0], `${id} pet-quip-bank resolves bilingual pool`);
    }
  });

  it('verifies Stage A companion asset fixes and Studio stationary hash sync', async () => {
    const whaleWork = path.join(PET_ROOT, 'whale/working.webp');
    assert.ok(fs.existsSync(whaleWork), 'whale/working.webp exists');
    assert.ok(fs.existsSync(path.join(PET_ROOT, 'whale/rig_working.png')), 'whale/rig_working.png exists');
    for (const rel of [
      'golden/happy.webp', 'rocky/error.webp', 'joi/hologram.webp',
      'tars/waiting.webp', 'tars/working.webp', 'tars/sleep.webp', 'tars/endurance.webp', 'tars/reading.webp',
      'golden/royal.webp', 'rocky/working.webp', 'rocky/reading.webp',
      'pup/holiday.webp', 'pup/royal.webp', 'pup/walk.webp', 'pup/greet.webp',
      'whale/error.webp', 'whale/reading.webp', 'whale/r1.webp',
    ]) {
      const p = path.join(PET_ROOT, rel);
      assert.ok(fs.existsSync(p) && fs.statSync(p).size > 2048, `${rel} present and non-empty`);
    }
    const manifest = petAssets.loadDesktopPetPoseManifest(path.join(ROOT, 'packages/daemon/src'));
    assert.equal(stageMotion.canUseWalkingLook('whale', 'working', manifest.whale), true, 'whale/working hash synced in STATIONARY_LOOKS');
    assert.equal(stageMotion.canUseWalkingLook('whale', 'reading', manifest.whale), true, 'whale/reading hash synced in STATIONARY_LOOKS');
    assert.equal(stageMotion.canUseWalkingLook('tars', 'working', manifest.tars), true, 'tars/working hash synced in STATIONARY_LOOKS');
    assert.equal(stageMotion.canUseWalkingLook('tars', 'waiting', manifest.tars), true, 'tars/waiting hash synced in STATIONARY_LOOKS');
    assert.equal(stageMotion.canUseWalkingLook('tars', 'reading', manifest.tars), true, 'tars/reading hash synced in STATIONARY_LOOKS');
    assert.equal(stageMotion.canUseWalkingLook('tars', 'endurance', manifest.tars), true, 'tars/endurance hash synced in STATIONARY_LOOKS');
  });

  it('verifies Stage B AI companion hero assets, rig maps, Studio WebGL rig routing, and grouped 2-section roster', async (t) => {
    const studio = await loadStudio();
    const manifest = petAssets.loadDesktopPetPoseManifest(path.join(ROOT, 'packages/daemon/src'));
    for (const id of AI_IDS) {
      for (const pose of ['idle', 'working', 'waiting', 'happy', 'error', 'sleep']) {
        const posePath = path.join(PET_ROOT, id, `${pose}.webp`);
        assert.ok(fs.existsSync(posePath) && fs.statSync(posePath).size > 4096, `${id}/${pose}.webp exists and >4KB`);
      }
      const idlePath = path.join(PET_ROOT, id, 'idle.webp');
      const rigPath = path.join(PET_ROOT, id, 'rig.png');
      assert.ok(fs.existsSync(rigPath) && fs.statSync(rigPath).size > 512, `${id}/rig.png exists`);
      assert.equal(manifest[id]?.idle, `${sha12(idlePath)}.w`, `${id} idle manifest hash matches disk`);
      assert.equal(stageMotion.hasStageRig(id, manifest[id]?.idle, 'idle'), true, `${id} enables Studio WebGL rig`);
      assert.equal(stageMotion.canUseWalkingLook(id, 'working', manifest[id]), true, `${id} working pose can step into walk`);
      // Verify AI personas never fall through into TARS 4-slab mesh or hinge transforms
      const mesh = stageRig.buildStageMesh(id, false);
      assert.equal(mesh.vertices.length, 81 * 81 * 18, `${id} uses smooth 80x80 anime-biped grid, not TARS 4-slab strips`);
    }

    const restoreDoc = installDocument();
    const tr = studio.createOasisI18n('zh-CN');
    const host = new TestElement('div');
    t.after(async () => {
      studio.render(null, host);
      await new Promise((r) => setTimeout(r, 80));
      restoreDoc();
    });
    const quips = petCatalog.loadAllBundledCompanionQuips(AI_IDS, path.join(ROOT, 'packages/daemon/src'));
    const snap = {
      ...studio.createDefaultSnapshot(),
      language: 'zh-CN',
      desktopPetAvailable: true,
      desktopPetQuips: quips,
      desktopPetPoses: manifest,
      desktopPet: { ...protocol.createDefaultOasisConfig('studio').desktopPet, enabled: true, character: 'claude' },
    };
    studio.render(studio.h(studio.DesktopPetCard, {
      snapshot: snap, isDark: true, onSensoryChange: () => {}, onPetChange: () => {}, t: (k) => tr.tOasis(k),
    }), host);

    const groupLabels = host.all((el) => el.getAttribute('class') === 'oasis-pet-group-label').map((el) => el.textContent);
    assert.deepEqual(groupLabels, ['经典伴侣 · 6', 'AI 拟人 · 4']);
    const choices = host.all((el) => (el.getAttribute('class') ?? '').includes('oasis-pet-choice'));
    assert.equal(choices.length, 10, 'renders all 10 companion cards');
    assert.equal(host.all((el) => el.getAttribute('class') === 'oasis-pet-styles').length, 0, 'hides redundant style bar for single-outfit AI persona');
    assert.ok(host.textContent.includes('Claude 娘'), 'renders active AI persona Chinese name');
    assert.ok(host.textContent.includes('✳ 审 Diff'), 'renders Claude signature play label');
  });

  it('verifies Native Swift Stage A rig fixes and AI persona Metal/Atlas/Model wiring', () => {
    const skel = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetSkeleton.swift'), 'utf8');
    const tw = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetTarsWhale.swift'), 'utf8');
    const model = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetModel.swift'), 'utf8');
    const metal = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetMetal.swift'), 'utf8')
      + '\n' + fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetShaders.swift'), 'utf8');
    const atlas = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetAtlas.swift'), 'utf8');
    const pkg = fs.readFileSync(path.join(ROOT, 'scripts/package-macos.mjs'), 'utf8');

    assert.match(skel, /case "happy": face = \.init\(0\.495, golden \? 0\.415 : 0\.406\)/, 'golden/happy face.y fixed');
    assert.match(skel, /\("whale", "working"\)/, 'whale/working added to grounded contacts');
    assert.match(skel, /case "claude", "gemini", "chatgpt", "grok":/, 'AI persona skeleton profile wired');
    assert.match(tw, /if renderPose != "sleep"/, 'whale/sleep double-Z guard wired');
    assert.match(model, /aiPersonaSet.*claude.*gemini.*chatgpt.*grok/, 'Swift DesktopPetState accepts AI personas');
    assert.match(metal, /else if \(mode == 6\)/, 'Metal shader defines mode 6 anime-biped without whale-tail warp');
    assert.match(atlas, /loadBundledCompanionQuips/, 'Swift PetAtlasCache loads bundled companion.json quips');
    assert.match(pkg, /companion/, 'macOS packager allowlists companion.json');
  });
});
