import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [protocol, store, sensory, daemon, cli, i18n] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('cli'),
  loadWorkspaceModule('i18n'),
]);
const petSyncMod = await loadWorkspaceModule('daemon', 'desktop-pet-sync');
const petHelpersMod = await loadWorkspaceModule('daemon', 'desktop-pet-helpers');
const petAssetsMod = await loadWorkspaceModule('daemon', 'pet-assets');

function testWalkPng(cols, rows, cell = 32) {
  const w = cols * cell, h = rows * cell;
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x % cell >= cell / 4 && x % cell < cell * 0.75) pixels[(y * w + x) * 4 + 3] = 255;
    }
  }
  return store.encodePngRgba(w, h, pixels);
}

describe('Desktop Robot & Pet Companions (pup, rocky, joi)', () => {
  it('validates top-level desktopPet config defaults, scene preservation, and partial SettingsStore merge', (t) => {
    const parsed = protocol.OasisConfigSchema.parse({});
    const created = protocol.createDefaultOasisConfig('studio');
    assert.deepEqual(parsed.desktopPet, created.desktopPet);
    assert.equal(parsed.desktopPet.enabled, false);
    assert.equal(parsed.desktopPet.character, 'pup');
    assert.equal(parsed.desktopPet.style, 'auto');
    assert.equal(parsed.desktopPet.size, 'md');
    assert.equal(parsed.desktopPet.anchor, 'bottomRight');
    assert.equal(parsed.desktopPet.showMarketTicker, false);
    assert.equal(parsed.desktopPet.marketPriceOnly, false);

    const custom = { ...created, desktopPet: { ...created.desktopPet, enabled: true, character: 'rocky', style: 'xenonite', size: 'lg' } };
    const afterScene = protocol.applyScenePreset(custom, 'zen');
    assert.equal(afterScene.desktopPet.enabled, true);
    assert.equal(afterScene.desktopPet.character, 'rocky');
    assert.equal(afterScene.desktopPet.style, 'xenonite');
    assert.equal(afterScene.desktopPet.size, 'lg');

    const tmp = makeTempDir('oasis-pet-store-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths({ ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ desktopPet: { enabled: true, character: 'joi', style: 'rain', anchor: 'custom', x: 500, y: 240 } });
    // Switching character resets incompatible style to 'auto'
    settings.updateConfig({ desktopPet: { character: 'pup', size: 'sm' } });
    let cfg = settings.getConfig();
    assert.equal(cfg.desktopPet.enabled, true);
    assert.equal(cfg.desktopPet.character, 'pup');
    assert.equal(cfg.desktopPet.style, 'auto');
    assert.equal(cfg.desktopPet.size, 'sm');
    assert.equal(cfg.desktopPet.alwaysOnTop, true);
    // Compatible style ('royal') survives switching pup -> golden, and non-custom anchor clears x/y
    settings.updateConfig({ desktopPet: { style: 'royal' } });
    settings.updateConfig({ desktopPet: { character: 'golden', anchor: 'topRight' } });
    cfg = settings.getConfig();
    assert.equal(cfg.desktopPet.style, 'royal');
    assert.equal(cfg.desktopPet.anchor, 'topRight');
    assert.equal(cfg.desktopPet.x, null);
    assert.equal(cfg.desktopPet.y, null);
  });

  it('renders all 10 companions across all 7 moods and polarities with unique defs IDs & bilingual quips', () => {
    const moods = ['idle', 'working', 'reading', 'waiting', 'complete', 'error', 'sleep'];
    assert.deepEqual([...sensory.VECTOR_COMPANION_IDS], ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars', 'claude', 'gemini', 'chatgpt', 'grok']);
    for (const id of sensory.VECTOR_COMPANION_IDS) {
      assert.equal(sensory.isVectorCompanionId(id), true);
      assert.ok(sensory.VECTOR_COMPANION_META[id]?.name);
      assert.ok(sensory.VECTOR_COMPANION_META[id]?.zhName);
      for (const mood of moods) {
        const darkUri = sensory.renderVectorCompanionDataUri(id, mood, true, '#7aa2f7');
        const lightUri = sensory.renderVectorCompanionDataUri(id, mood, false, '#2563eb');
        assert.ok(darkUri.startsWith('data:image/svg+xml;charset=utf-8,'));
        assert.ok(lightUri.startsWith('data:image/svg+xml;charset=utf-8,'));
        assert.notEqual(darkUri, lightUri, `${id}:${mood} should differentiate light/dark`);
        const decoded = decodeURIComponent(darkUri.slice('data:image/svg+xml;charset=utf-8,'.length));
        assert.match(decoded, /viewBox="0 0 64 64"/);
        const qEn = sensory.getVectorCompanionQuip(id, mood, 'en', 0);
        const qZh = sensory.getVectorCompanionQuip(id, mood, 'zh-CN', 0);
        assert.ok(qEn.length > 0 && qZh.length > 0 && qEn !== qZh, `${id}:${mood} bilingual quip`);
      }
    }
    assert.equal(sensory.isVectorCompanionId('nyx'), false);
    assert.equal(sensory.resolveCompanionSpeciesId('vector:whale', 'nyx'), 'whale');
    assert.equal(sensory.resolveCompanionSpeciesId('vector:rocky', 'nyx'), 'rocky');
    assert.equal(sensory.resolveCompanionSpeciesId('vector:golden', 'nyx'), 'golden');
    assert.equal(sensory.resolveCompanionSpeciesId('vector:joi', 'nyx'), 'joi');
    assert.equal(sensory.resolveCompanionSpeciesId('vector:tars', 'nyx'), 'tars');
    assert.equal(sensory.resolveCrownPose('joi', 'hd', 'idle').hidden, true);
    for (const pid of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']) {
      const layers = sensory.renderVectorCompanionPhotoLayers(pid, 'working', true, 1);
      assert.ok(layers.backUri.startsWith('data:image/svg+xml;charset=utf-8,'));
      assert.ok(layers.frontUri.startsWith('data:image/svg+xml;charset=utf-8,'));
    }
    const bundledArt = petAssetsMod.loadDesktopPetArtUris(path.join(process.cwd(), 'packages/daemon/src'));
    const bundledUrls = petAssetsMod.loadDesktopPetArtUrls(path.join(process.cwd(), 'packages/daemon/src'));
    const bundledPoses = petAssetsMod.loadDesktopPetPoseManifest(path.join(process.cwd(), 'packages/daemon/src'));
    for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']) {
      assert.ok(bundledArt[id]?.startsWith('data:image/webp;base64,'), `${id} bundled WebP data URI`);
      const defPose = id === 'joi' ? 'coat' : 'idle';
      assert.match(bundledUrls[id] ?? '', new RegExp(`^/pet-art/${id}/${defPose}\\.webp\\?v=[0-9a-f]{12}$`), `${id} versioned pose URL`);
    }
    for (const [id, count] of Object.entries({ pup: 14, golden: 14, whale: 15, rocky: 10, joi: 20, tars: 10 })) {
      const poses = bundledPoses[id];
      const portraits = Object.keys(poses).filter(k => k !== 'walk' && k !== 'wake' && k !== 'greet' && !k.startsWith('walk_') && !k.startsWith('greet_'));
      assert.equal(portraits.length, count, id + ' portraits');
      for (const name of ['greet', 'greet_chibi']) {
        const token = poses[name];
        if (fs.existsSync(path.join('plugin/assets/pet', id, name + '.webp'))) {
          assert.ok(name !== 'greet_chibi' || id === 'whale');
          assert.match(token, /^[0-9a-f]{12}\.w$/, id + '/' + name);
        } else assert.equal(token, undefined);
      }
      if (['pup', 'golden', 'whale', 'rocky', 'joi'].includes(id)) assert.match(poses.walk, /^[0-9a-f]{12}\.w$/);
      else assert.equal(poses.walk, undefined);
      if (['pup', 'golden'].includes(id)) assert.match(poses.wake, /^[0-9a-f]{12}\.w$/);
      else assert.equal(poses.wake, undefined);
    }
    assert.match(bundledPoses.whale.chibi, /^[0-9a-f]{12}\.w$/);
    for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']) {
      assert.ok(bundledPoses[id]?.talk, `${id} has pixel-locked talk.webp sprite`);
    }
    for (const id of ['pup', 'golden', 'whale', 'joi']) {
      assert.ok(bundledPoses[id]?.blink, `${id} has pixel-locked blink.webp sprite`);
    }
    // Joi de-hologrammed WebUI layers: grounded soft shadow, zero Emanator puck or scanlines
    const joiLayers = sensory.renderVectorCompanionPhotoLayers('joi', 'idle', true, 0);
    const joiBackSvg = decodeURIComponent(joiLayers.backUri.slice('data:image/svg+xml;charset=utf-8,'.length));
    const joiFrontSvg = decodeURIComponent(joiLayers.frontUri.slice('data:image/svg+xml;charset=utf-8,'.length));
    assert.equal(joiBackSvg.includes('M19,55.5'), false, 'Joi back layer must not render Emanator puck');
    assert.equal(joiFrontSvg.includes('M17,46.6'), false, 'Joi front layer must not render hologram scanlines');
    // Text-to-syllable lip-sync cadence engine + Whale inverted polarity + alt-skin lock
    const enTl = sensory.buildSpeechTimeline('Fist my bump! Amaze, Cooper.', 'rocky', 3000);
    assert.ok(enTl.beats.length >= 5 && enTl.totalMs <= 3000);
    const zhTl = sensory.buildSpeechTimeline('热腾腾的白米饭来啦！', 'whale', 3000);
    assert.ok(zhTl.beats.length >= 7);
    const openFr = sensory.sampleSpeechFrame(zhTl, zhTl.beats[0].startMs + 20);
    const closedFr = sensory.sampleSpeechFrame(zhTl, zhTl.beats[0].openEndMs + 10);
    assert.equal(openFr.active, true);
    assert.equal(openFr.mouthOpen, true);
    assert.equal(closedFr.mouthOpen, false);
    assert.equal(sensory.shouldShowTalkSprite('pup', 'idle', openFr), true);
    assert.equal(sensory.shouldShowTalkSprite('pup', 'royal', openFr), false);
    assert.equal(sensory.shouldShowTalkSprite('whale', 'idle', openFr), false);
    assert.equal(sensory.shouldShowTalkSprite('whale', 'idle', closedFr), true);
    assert.equal(sensory.shouldShowTalkSprite('joi', 'coat', openFr), true);
    assert.equal(sensory.shouldShowTalkSprite('joi', 'billboard', openFr), true);
    assert.equal(sensory.shouldShowTalkSprite('joi', 'cyber', openFr), true);
    assert.equal(sensory.shouldShowTalkSprite('joi', 'error', openFr), false);
    assert.equal(sensory.shouldShowTalkSprite('whale', 'chibi', openFr), true);
    assert.equal(sensory.shouldShowTalkSprite('whale', 'chibi', closedFr), false);
    // Multi-pose mapping parity across all 6 characters, skins & 8 BR2049 Joi personas
    assert.equal(sensory.resolveCompanionPoseKey('pup', 'working', 'auto', false), 'working');
    assert.equal(sensory.resolveCompanionPoseKey('pup', 'working', 'auto', true), 'working_b');
    assert.equal(sensory.resolveCompanionPoseKey('pup', 'reading', 'auto', false), 'reading');
    assert.equal(sensory.resolveCompanionPoseKey('pup', 'waiting', 'auto', false), 'waiting');
    assert.equal(sensory.resolveCompanionPoseKey('pup', 'idle', 'royal', false), 'royal');
    assert.equal(sensory.resolveCompanionPoseKey('pup', 'idle', 'rain', false), 'idle');
    assert.equal(sensory.resolveCompanionPoseKey('golden', 'idle', 'knight', false), 'knight');
    assert.equal(sensory.resolveCompanionPoseKey('golden', 'idle', 'holiday', false), 'holiday');
    assert.equal(sensory.resolveCompanionPoseKey('golden', 'idle', 'duo', false), 'duo');
    assert.equal(sensory.resolveCompanionPoseKey('golden', 'sleep', 'royal', false), 'sleep');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'idle', 'auto', false), 'idle');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'complete', 'auto', false), 'happy');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'idle', 'hoodie', false), 'hoodie');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'idle', 'r1', false), 'r1');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'idle', 'plush', false), 'plush');
    assert.deepEqual(sensory.getStyleIdsForCompanion('whale'), protocol.DESKTOP_PET_STYLES_BY_CHARACTER.whale);
    assert.equal(protocol.isDesktopPetStyleValidForCharacter('whale', 'chibi'), true);
    assert.equal(protocol.isDesktopPetStyleValidForCharacter('pup', 'chibi'), false);
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'working', 'chibi'), 'chibi');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'sleep', 'chibi'), 'sleep');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'error', 'chibi'), 'error');
    assert.equal(sensory.resolvePetStyleLabel('chibi', 'zh-CN'), 'Q 版蓝鲸娘');
    assert.equal(sensory.resolvePetStyleLabel('chibi', 'zh-TW'), 'Q 版藍鯨娘');
    assert.equal(sensory.resolvePetStyleLabel('chibi', 'en'), 'Chibi Whale');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'working', 'sailor', false), 'idle');
    assert.equal(sensory.resolveCompanionPoseKey('whale', 'sleep', 'plush', false), 'sleep');
    assert.equal(sensory.resolveCompanionPoseKey('rocky', 'reading', 'auto', false), 'reading');
    assert.equal(sensory.resolveCompanionPoseKey('rocky', 'waiting', 'auto', false), 'waiting');
    assert.equal(sensory.resolveCompanionPoseKey('rocky', 'working', 'basalt', false), 'idle');
    assert.equal(sensory.resolveCompanionPoseKey('rocky', 'idle', 'xenonite', false), 'xenonite');
    assert.equal(sensory.resolveCompanionPoseKey('rocky', 'idle', 'eva', false), 'eva');
    assert.equal(sensory.resolveCompanionPoseKey('tars', 'idle', 'auto', false), 'idle');
    assert.equal(sensory.resolveCompanionPoseKey('tars', 'working', 'tars', false), 'idle');
    assert.equal(sensory.resolveCompanionPoseKey('tars', 'waiting', 'auto', false), 'waiting');
    assert.equal(sensory.resolveCompanionPoseKey('tars', 'idle', 'case', false), 'case');
    assert.equal(sensory.resolveCompanionPoseKey('tars', 'idle', 'endurance', false), 'endurance');
    assert.equal(sensory.resolveCompanionPoseKey('tars', 'sleep', 'case', false), 'sleep');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'idle', 'auto', false), 'coat');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'idle', 'royal', false), 'coat');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'working', 'auto', false), 'rain');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'reading', 'auto', false), 'noir');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'waiting', 'auto', false), 'coat');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'complete', 'auto', false), 'sync');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'error', 'rain', false), 'error');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'idle', 'noir', false), 'noir');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'idle', 'coat', false), 'coat');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'idle', 'sync', false), 'sync');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'idle', 'cyber', false), 'cyber');
    assert.equal(sensory.resolveCompanionPoseKey('joi', 'sleep', 'billboard', false), 'coat');
    assert.deepEqual(sensory.getStyleIdsForCompanion('joi'), protocol.DESKTOP_PET_STYLES_BY_CHARACTER.joi);
    for (const id of [...sensory.VECTOR_COMPANION_IDS, 'custom:other']) {
      assert.equal(protocol.isDesktopPetStyleValidForCharacter(id, 'hologram'), id === 'joi');
    }
    for (const mood of moods) {
      const pose = sensory.resolveCompanionPoseKey('joi', mood, 'hologram');
      assert.equal(pose, mood === 'error' ? 'error' : 'coat');
      if (mood !== 'error') assert.equal(sensory.shouldShowTalkSprite('joi', pose, openFr), true);
    }
    assert.equal(sensory.resolvePetStyleLabel('hologram', 'zh-CN'), '全息投影');
    assert.equal(sensory.resolvePetStyleLabel('hologram', 'zh-TW'), '全息投影');
    assert.equal(sensory.resolvePetStyleLabel('hologram', 'fr'), 'Hologramme');
    assert.equal(sensory.resolvePetStyleLabel('hologram', 'en'), 'Hologram');
  });

  it('syncs live Antigravity states to desktop pet with dedupe, rising-edge bursts, and reverse action persistence', async (t) => {
    const tmp = makeTempDir('oasis-pet-sync-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths({ ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ desktopPet: { enabled: true, character: 'rocky', size: 'md', clickSound: true } });

    const updates = [];
    const events = [];
    let hiddenCalls = 0;
    let petEnabledState = false;
    const fakeBridge = {
      isAvailable: () => true,
      isScreenMirrored: () => false,
      setPetEnabled: (v) => { petEnabledState = v; },
      sendPetUpdate: async (p) => { updates.push(p); return true; },
      sendPetEvent: async (e) => { events.push(e); return true; },
      hidePet: () => { hiddenCalls += 1; },
      playNotes: () => true,
    };

    let liveSessions = [{
      conversationId: 'conv-1',
      orbMode: 'solving',
      lastToolName: 'read_file',
      lastEventName: 'PreToolUse',
      isActive: true,
      isWaitingUser: false,
      updatedAt: Date.now(),
    }];

    const focusedConvs = [];
    const sync = petSyncMod.createDesktopPetSync({
      settings,
      audioBridge: fakeBridge,
      hookReceiver: { getLiveSessions: () => liveSessions },
      aggregator: {
        isSubagent: () => false,
        toConversationMetricsList: () => [{
          conversationId: 'conv-1',
          avgDecodeTps: 142.4,
          context: { totalTokens: 12000, usagePct: 41.8 },
          updatedAtMs: Date.now(),
        }],
      },
      getHostAppearance: () => ({ isDark: true, lang: 'zh-CN', vars: { '--accent': '#7aa2f7' } }),
      onFocusHost: (cid) => { focusedConvs.push(cid ?? null); },
    });
    t.after(() => sync.close());

    sync.sync('settings');
    assert.equal(petEnabledState, true);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].visible, true);
    assert.equal(updates[0].character, 'rocky');
    assert.equal(updates[0].mood, 'working');
    assert.equal(updates[0].conversationId, 'conv-1');
    assert.equal(updates[0].tps, 142);
    assert.equal(updates[0].ctxPct, 42);

    // Reverse focusHost action forwards conversationId cleanly
    sync.handleAction({ event: 'pet.action', action: 'focusHost', conversationId: 'conv-1' });
    assert.deepEqual(focusedConvs, ['conv-1']);

    // Micro-Foley gates strictly honor mute, Zen scene, and velocity-scaled quiet notes
    const zenCfg = protocol.applyScenePreset(settings.getConfig(), 'zen');
    assert.equal(petHelpersMod.canPlayPetAudio(zenCfg, false, true), false, 'Zen suppresses passive Micro-Foley');
    assert.equal(petHelpersMod.canPlayPetAudio({ ...settings.getConfig(), sensory: { ...settings.getConfig().sensory, muted: false, volume: 0.6 } }, true, true), false, 'Screen mirroring suppresses Micro-Foley');
    const rockyFoley = petHelpersMod.buildPetFoleyNotes('rocky', 'done', 0.6);
    assert.equal(rockyFoley.length, 3, 'Rocky emits 3-note Eridian harmonic chord');
    assert.ok(rockyFoley.every(([, vel]) => vel >= 14 && vel <= 40), 'Micro-Foley keeps attenuation in MIDI velocity');

    // Identical state should dedupe (0 extra IPC frames)
    sync.sync('appearance');
    assert.equal(updates.length, 1);

    // Hook transition to done triggers rising-edge burst
    liveSessions = [{ ...liveSessions[0], orbMode: 'done', lastEventName: 'Stop', isActive: false, updatedAt: Date.now() + 10 }];
    sync.onHookEvent({ session: liveSessions[0], envelope: { hookEventName: 'Stop', conversationId: 'conv-1' } });
    assert.ok(events.some((e) => e.kind === 'done'));

    // Reverse native menu/drag actions persist cleanly into SettingsStore
    sync.handleAction({ event: 'pet.action', action: 'setCharacter', character: 'joi' });
    sync.handleAction({ event: 'pet.action', action: 'setStyle', style: 'noir' });
    sync.handleAction({ event: 'pet.action', action: 'setSize', size: 'lg' });
    sync.handleAction({ event: 'pet.action', action: 'moved', x: 880, y: 120 });
    assert.equal(settings.getConfig().desktopPet.character, 'joi');
    assert.equal(settings.getConfig().desktopPet.style, 'noir');
    assert.equal(settings.getConfig().desktopPet.size, 'lg');
    assert.equal(settings.getConfig().desktopPet.anchor, 'custom');
    assert.equal(settings.getConfig().desktopPet.x, 880);
    assert.equal(settings.getConfig().desktopPet.y, 120);

    sync.handleAction({ event: 'pet.action', action: 'setStyle', style: 'hologram' });
    assert.equal(settings.getConfig().desktopPet.style, 'hologram');
    sync.sync('settings');
    await new Promise(setImmediate);
    assert.equal(updates.at(-1).character, 'joi');
    assert.equal(updates.at(-1).style, 'hologram');
    for (const [muted, clickSound, expected] of [[false, true, 0.38], [true, true, 0], [false, false, 0]]) {
      settings.updateConfig({ sensory: { muted, volume: 0.38 }, desktopPet: { clickSound } });
      sync.sync('settings');
      await new Promise(setImmediate);
      assert.equal(updates.at(-1).clipVolume, expected, 'embedded playback follows the pet click audio policy');
    }
    fakeBridge.isScreenMirrored = () => true;
    settings.updateConfig({ sensory: { muted: false, autoMuteOnMirror: true }, desktopPet: { autoHideOnMirror: false, clickSound: true } });
    sync.sync('mirror');
    await new Promise(setImmediate);
    assert.equal(updates.at(-1).visible, true);
    assert.equal(updates.at(-1).clipVolume, 0, 'a visible mirrored companion can still be muted');
    sync.handleAction({ event: 'pet.action', action: 'setCharacter', character: 'whale' });
    sync.handleAction({ event: 'pet.action', action: 'setStyle', style: 'hologram' });
    assert.equal(settings.getConfig().desktopPet.style, 'auto', 'ignore a late Joi menu selection on a new character');

    sync.handleAction({ event: 'pet.action', action: 'hide' });
    assert.equal(settings.getConfig().desktopPet.enabled, false);
    sync.sync('settings');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(updates.at(-1).visible, false);
    assert.equal(petEnabledState, false);
    sync.close();
    assert.ok(hiddenCalls >= 1);
  });

  it('supports agy-oasis pet CLI commands and full 13-locale oasis.pet.* parity', async (t) => {
    const tmp = makeTempDir('oasis-pet-cli-');
    t.after(() => rmTempDir(tmp));
    const env = { ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis'), AGY_OASIS_SKIP_QUOTA_EXEC: '1' };
    const run = async (...argv) => {
      let out = ''; let err = '';
      const code = await cli.runCli(argv, { env, stdout: (s) => { out += s; }, stderr: (s) => { err += s; } });
      return { code, out, err };
    };

    const r1 = await run('pet', 'rocky', '--size', 'lg', '--anchor', 'topRight', '--in-app', '--json');
    assert.equal(r1.code, 0, r1.err);
    const j1 = JSON.parse(r1.out);
    assert.equal(j1.desktopPet.character, 'rocky');
    assert.equal(j1.desktopPet.size, 'lg');
    assert.equal(j1.desktopPet.anchor, 'topRight');

    const r2 = await run('pet', 'on', '--json');
    assert.equal(r2.code, 0, r2.err);
    assert.equal(JSON.parse(r2.out).desktopPet.enabled, true);

    const r3 = await run('pet', 'off', '--json');
    assert.equal(r3.code, 0, r3.err);
    assert.equal(JSON.parse(r3.out).desktopPet.enabled, false);

    const bad = await run('pet', 'invalid-char');
    assert.equal(bad.code, 1);

    // `pet chat` must pass entry.ts choice validation (reaches live sidecar check, never "Invalid pet option")
    const chatNoDaemon = await run('pet', 'chat', '--json');
    assert.equal(chatNoDaemon.code, 1);
    assert.ok(chatNoDaemon.out.includes('Sidecar is not running'), `expected sidecar check, got: ${chatNoDaemon.out}${chatNoDaemon.err}`);

    // Full documented 2-arg subcommands: on <char>, character <id>, size <sz>, anchor <pos>, say validation
    const r4 = await run('pet', 'on', 'joi', '--style', 'rain', '--json');
    assert.equal(r4.code, 0, r4.err);
    assert.equal(JSON.parse(r4.out).desktopPet.character, 'joi');
    assert.equal(JSON.parse(r4.out).desktopPet.style, 'rain');
    assert.equal(JSON.parse(r4.out).desktopPet.enabled, true);

    const rStyleNoir = await run('pet', 'style', 'noir', '--json');
    assert.equal(rStyleNoir.code, 0, rStyleNoir.err);
    assert.equal(JSON.parse(rStyleNoir.out).desktopPet.style, 'noir');

    const rStyleSync = await run('pet', 'style', 'sync', '--json');
    assert.equal(rStyleSync.code, 0, rStyleSync.err);
    assert.equal(JSON.parse(rStyleSync.out).desktopPet.style, 'sync');

    const rStyleCoat = await run('pet', 'style', 'coat', '--json');
    assert.equal(rStyleCoat.code, 0, rStyleCoat.err);
    assert.equal(JSON.parse(rStyleCoat.out).desktopPet.style, 'coat');

    const hologram = await run('pet', 'style', 'hologram', '--json');
    assert.equal(hologram.code, 0, hologram.err);
    assert.equal(JSON.parse(hologram.out).desktopPet.style, 'hologram');

    const rStyleCyber = await run('pet', 'style', 'cyber', '--json');
    assert.equal(rStyleCyber.code, 0, rStyleCyber.err);
    assert.equal(JSON.parse(rStyleCyber.out).desktopPet.style, 'cyber');

    const r5 = await run('pet', 'character', 'pup', '--json');
    assert.equal(r5.code, 0, r5.err);
    assert.equal(JSON.parse(r5.out).desktopPet.character, 'pup');

    const r6 = await run('pet', 'size', 'xl', '--json');
    assert.equal(r6.code, 0, r6.err);
    assert.equal(JSON.parse(r6.out).desktopPet.size, 'xl');

    const r6b = await run('pet', 'size', 'sm', '--json');
    assert.equal(r6b.code, 0, r6b.err);
    assert.equal(JSON.parse(r6b.out).desktopPet.size, 'sm');

    const r7 = await run('pet', 'anchor', 'bottomLeft', '--json');
    assert.equal(r7.code, 0, r7.err);
    assert.equal(JSON.parse(r7.out).desktopPet.anchor, 'bottomLeft');

    const rSayEmpty = await run('pet', 'say', '--json');
    assert.equal(rSayEmpty.code, 1);
    assert.equal(JSON.parse(rSayEmpty.out).ok, false);

    // Completions include --size and --anchor value lists
    const compZsh = await run('completion', 'zsh');
    assert.equal(compZsh.code, 0);
    assert.match(compZsh.out, /pet:--size\) compadd -- sm md lg xl/);
    assert.match(compZsh.out, /pet:--anchor\) compadd -- bottomRight bottomLeft topRight/);

    for (const loc of i18n.SUPPORTED_LOCALES) {
      const tr = i18n.createOasisI18n(loc);
      assert.ok(tr.tOasis('oasis.pet.title').length > 0, `${loc} missing oasis.pet.title`);
      assert.ok(tr.tOasis('oasis.pet.pup').length > 0, `${loc} missing oasis.pet.pup`);
      assert.ok(tr.tOasis('oasis.pet.golden').length > 0, `${loc} missing oasis.pet.golden`);
      assert.ok(tr.tOasis('oasis.pet.whale').length > 0, `${loc} missing oasis.pet.whale`);
      assert.ok(tr.tOasis('oasis.pet.rocky').length > 0, `${loc} missing oasis.pet.rocky`);
      assert.ok(tr.tOasis('oasis.pet.joi').length > 0, `${loc} missing oasis.pet.joi`);
      assert.ok(tr.tOasis('oasis.pet.tars').length > 0, `${loc} missing oasis.pet.tars`);
      assert.ok(tr.tOasis('oasis.pet.marketTicker').length > 0, `${loc} missing oasis.pet.marketTicker`);
      assert.ok(tr.tOasis('oasis.pet.marketPriceOnly').length > 0, `${loc} missing oasis.pet.marketPriceOnly`);
      assert.ok(tr.tOasis('oasis.pet.sizeXl').length > 0, `${loc} missing oasis.pet.sizeXl`);
    }
    const rMkt = await run('pet', '--market', '--price-only', '--json');
    assert.equal(rMkt.code, 0, rMkt.err);
    assert.equal(JSON.parse(rMkt.out).desktopPet.showMarketTicker, true);
    assert.equal(JSON.parse(rMkt.out).desktopPet.marketPriceOnly, true);
    const rMktOff = await run('pet', '--no-market', '--no-price-only', '--json');
    assert.equal(rMktOff.code, 0, rMktOff.err);
    assert.equal(JSON.parse(rMktOff.out).desktopPet.showMarketTicker, false);
    assert.equal(JSON.parse(rMktOff.out).desktopPet.marketPriceOnly, false);
    const rWhale = await run('pet', 'whale', '--style', 'plush', '--json');
    assert.equal(rWhale.code, 0, rWhale.err);
    assert.equal(JSON.parse(rWhale.out).desktopPet.character, 'whale');
    assert.equal(JSON.parse(rWhale.out).desktopPet.style, 'plush');
    const rChibi = await run('pet', 'whale', '--style', 'chibi', '--json');
    assert.equal(rChibi.code, 0, rChibi.err);
    assert.equal(JSON.parse(rChibi.out).desktopPet.style, 'chibi');
    const rTars = await run('pet', 'tars', '--style', 'endurance', '--json');
    assert.equal(rTars.code, 0, rTars.err);
    assert.equal(JSON.parse(rTars.out).desktopPet.character, 'tars');
    assert.equal(JSON.parse(rTars.out).desktopPet.style, 'endurance');
  });

  it('hardens bounds, toggle races, respawn resync, subagent isolation, chimes, and vector stage non-mirroring', async (t) => {
    // 1. Bounds reject extreme x/y floats & legacy 'domestic' migrates cleanly to 'sync'
    assert.equal(protocol.DesktopPetConfigSchema.safeParse({ x: 1e30 }).success, false);
    assert.equal(protocol.DesktopPetConfigSchema.safeParse({ y: -50000 }).success, false);
    assert.equal(protocol.DesktopPetConfigSchema.safeParse({ x: -1200, y: 640 }).success, true);
    assert.equal(protocol.DesktopPetConfigSchema.parse({ style: 'domestic' }).style, 'sync');

    // 2. Terminal error/done mood ages back to idle after 15s
    assert.equal(petSyncMod.resolveDesktopPetMood('error', Date.now() - 20_000), 'idle');
    assert.equal(petSyncMod.resolveDesktopPetMood('done', Date.now() - 20_000), 'idle');
    assert.equal(petSyncMod.resolveDesktopPetMood('error', Date.now()), 'error');

    // 3. Failed sendPetUpdate resets dedupe key, async true->false->true race preserves enabled, and poke chimes work without nativeAudioBridge
    const tmp = makeTempDir('oasis-pet-harden-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths({ ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ desktopPet: { enabled: true, character: 'joi', clickSound: true }, sensory: { muted: false, volume: 0.6, nativeAudioBridge: false } });

    let failFirst = true;
    let resolveSlowFalse = null;
    const playedNotes = [];
    const sentUpdates = [];
    const sentEvents = [];
    let petEnabledFlag = true;
    let childRunning = true;
    const bridge = {
      isAvailable: () => true,
      isScreenMirrored: () => false,
      getState: () => ({ running: childRunning }),
      setPetEnabled: (v) => { petEnabledFlag = v; },
      sendPetUpdate: async (p) => {
        sentUpdates.push(p);
        if (failFirst) { failFirst = false; return false; }
        childRunning = p.visible === true;
        if (p.visible === false && !resolveSlowFalse) {
          return await new Promise((res) => { resolveSlowFalse = () => res(true); });
        }
        return true;
      },
      sendPetEvent: async (e) => { sentEvents.push(e); return true; },
      hidePet: () => {},
      playNotes: (notes, vol, opts) => { playedNotes.push({ notes, vol, opts }); return true; },
    };

    const sync = petSyncMod.createDesktopPetSync({
      settings,
      audioBridge: bridge,
      hookReceiver: { getLiveSessions: () => [{ conversationId: 'main', orbMode: 'working', lastToolName: 'edit', updatedAt: Date.now() }] },
      aggregator: { isSubagent: (id) => id === 'sub-1', toConversationMetricsList: () => [] },
    });
    t.after(() => sync.close());

    // First update returns false -> lastSentKey resets so second sync retries!
    sync.sync('settings');
    await new Promise((r) => setTimeout(r, 10));
    sync.sync('settings');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(sentUpdates.length, 2);

    // Self-healing: if companion process dies unexpectedly while enabled, telemetry heartbeat revives it!
    childRunning = false;
    sync.sync('telemetry');
    for (let i = 0; i < 20 && sentUpdates.length < 3; i += 1) await new Promise((r) => setTimeout(r, 25));
    assert.equal(sentUpdates.length, 3);
    assert.equal(childRunning, true);

    // Async toggle race: true -> false (slow in-flight) -> true (fast) -> slow false resolves later MUST NOT kill petEnabledFlag
    settings.updateConfig({ desktopPet: { enabled: false } });
    sync.sync('settings');
    settings.updateConfig({ desktopPet: { enabled: true } });
    sync.sync('settings');
    await new Promise((r) => setTimeout(r, 10));
    resolveSlowFalse?.();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(petEnabledFlag, true);

    // Subagent Stop must not interrupt active primary session; canceled Stop must not emit done burst
    sync.onHookEvent({ session: { conversationId: 'sub-1', orbMode: 'done', updatedAt: Date.now() }, envelope: { hookEventName: 'Stop', conversationId: 'sub-1' } });
    sync.onHookEvent({ session: { conversationId: 'main', orbMode: 'idle', updatedAt: Date.now() }, envelope: { hookEventName: 'Stop', conversationId: 'main', terminationReason: 'USER_CANCELED' } });
    assert.equal(sentEvents.filter((e) => e.kind === 'done').length, 0);

    // Reverse setAnchor, setShowSpeechBubble, market toggles, chimeOnly dedupe, and poke combo chime without nativeAudioBridge
    sync.handleAction({ event: 'pet.action', action: 'setAnchor', anchor: 'topRight' });
    sync.handleAction({ event: 'pet.action', action: 'setShowSpeechBubble', showSpeechBubble: false });
    sync.handleAction({ event: 'pet.action', action: 'setShowMarketTicker', showMarketTicker: true });
    sync.handleAction({ event: 'pet.action', action: 'setMarketPriceOnly', marketPriceOnly: true });
    assert.equal(settings.getConfig().desktopPet.anchor, 'topRight');
    assert.equal(settings.getConfig().desktopPet.showSpeechBubble, false);
    assert.equal(settings.getConfig().desktopPet.showMarketTicker, true);
    assert.equal(settings.getConfig().desktopPet.marketPriceOnly, true);
    const evBeforeChime = sentEvents.length;
    sync.handleAction({ event: 'pet.action', action: 'poke', chimeOnly: true, motif: 'trick' });
    assert.equal(playedNotes.length, 1);
    assert.equal(sentEvents.length, evBeforeChime, 'chimeOnly must not emit duplicate speech event');
    sync.handleAction({ event: 'pet.action', action: 'poke', combo: true });
    assert.equal(playedNotes.length, 2);
    assert.equal(playedNotes[1].notes.length, 4);
    assert.equal(playedNotes[1].opts?.allowWhenAudioDisabled, true);
    assert.equal(sentEvents.at(-1).kind, 'speech', 'a local click must not be echoed back as another generic poke');

    // Bond level-up celebration (dance) must not be stomped by a trailing onPoke on the same click
    let lvEvents = null;
    for (let i = 0; i < 8; i += 1) {
      const before = sentEvents.length;
      sync.handleAction({ event: 'pet.action', action: 'poke', zone: 'head' });
      const delta = sentEvents.slice(before);
      if (delta.some((e) => e.kind === 'dance')) { lvEvents = delta; break; }
    }
    assert.ok(lvEvents, 'triggers bondUp dance on Lv.2 threshold');
    assert.equal(lvEvents.length, 1, 'bondUp dance is not overwritten by a duplicate poke event');
    assert.equal(lvEvents[0].kind, 'dance');

    // 4. Vector companions: CSS exempts data-vector from horizontal flip, double shadow, and raster filter; chimes & combo quips unique per character
    assert.match(sensory.LIVING_STAGE_CSS, /\.oasis-ls-actor\[data-vector\] \.oasis-ls-facing\{transform:none\}/);
    assert.match(sensory.LIVING_STAGE_CSS, /\.oasis-ls-actor\[data-vector\] \.oasis-ls-visual::after\{display:none\}/);
    assert.match(sensory.LIVING_STAGE_CSS, /\.oasis-ls-actor\[data-vector\] \.oasis-ls-sprite\{image-rendering:auto;filter:none\}/);
    const pupChime = sensory.getVectorCompanionChime('pup', false).map((n) => n.midi);
    const whaleChime = sensory.getVectorCompanionChime('whale', false).map((n) => n.midi);
    const rockyChime = sensory.getVectorCompanionChime('rocky', false).map((n) => n.midi);
    const joiChime = sensory.getVectorCompanionChime('joi', false).map((n) => n.midi);
    const tarsChime = sensory.getVectorCompanionChime('tars', false).map((n) => n.midi);
    assert.notDeepEqual(pupChime, rockyChime);
    assert.notDeepEqual(rockyChime, joiChime);
    assert.notDeepEqual(whaleChime, tarsChime);
    assert.notDeepEqual(whaleChime, pupChime);
    const rockyCombo = sensory.getVectorCompanionChime('rocky', true);
    assert.ok(rockyCombo.length >= 4 && rockyCombo.some((n, i) => i > 0 && n.delayMs === rockyCombo[i - 1].delayMs), 'rocky Eridian dyad chord');
    assert.ok(sensory.getVectorCompanionComboQuip('rocky', 'zh-CN').includes('碰拳'));
    assert.ok(sensory.getVectorCompanionComboQuip('whale', 'zh-CN').includes('大肥鱼'));
    assert.ok(sensory.getVectorCompanionComboQuip('tars', 'en').includes('100%'));
    assert.ok(sensory.getVectorCompanionComboQuip('joi', 'en').includes('✦'));
  });

  it('only offers matching bundled greeting sheets to Studio and keeps them out of stage portraits', (t) => {
    const tmp = makeTempDir('oasis-greet-');
    t.after(() => rmTempDir(tmp));
    const base = path.join(tmp, 'packages/daemon');
    const paths = { oasisHome: path.join(tmp, 'oasis') };
    const home = path.join(paths.oasisHome, 'pet-art');
    const art = path.join(tmp, 'assets/pet');
    const load = (id, pose = 'greet') => petAssetsMod.loadDesktopPetArtAsset(id, base, paths, pose);
    // The daemon checks WebP metadata. Exercise it independently of which
    // optional recordings ship. Pixel-level decoding happens in the renderer.
    const header = Buffer.alloc(30);
    header.write('RIFF');
    header.writeUInt32LE(header.length - 8, 4);
    header.write('WEBPVP8X', 8);
    header.writeUInt32LE(10, 16);
    header[20] = 0x10;
    header.writeUIntLE(2304 - 1, 24, 3);
    header.writeUIntLE(2048 - 1, 27, 3);
    for (const id of ['whale', 'joi', ...sensory.AI_COMPANION_IDS]) {
      fs.mkdirSync(path.join(art, id), { recursive: true });
      fs.mkdirSync(path.join(home, id), { recursive: true });
      const pose = id === 'joi' ? 'coat' : 'idle';
      fs.copyFileSync(path.join('plugin/assets/pet', id, pose + '.webp'), path.join(art, id, pose + '.webp'));
      fs.writeFileSync(path.join(home, id, 'greet.webp'), header);
      assert.equal(load(id), null, 'no portrait fallback or user-supplied take');
      fs.writeFileSync(path.join(art, id, 'greet.webp'), header);
      fs.writeFileSync(path.join(art, id, 'greet_chibi.webp'), header);
      assert.equal(load(id, 'greet_chibi'), null, 'chibi needs its own Whale portrait');
    }
    fs.copyFileSync('plugin/assets/pet/whale/chibi.webp', path.join(art, 'whale/chibi.webp'));
    const variants = ['rain', 'noir', 'sync'];
    for (const pose of variants) {
      fs.copyFileSync('plugin/assets/pet/joi/' + pose + '.webp', path.join(art, 'joi', pose + '.webp'));
      fs.writeFileSync(path.join(art, 'joi/greet_' + pose + '.webp'), header);
    }
    const manifest = petAssetsMod.loadDesktopPetPoseManifest(base, paths);
    const uri = 'data:image/webp;base64,' + header.toString('base64');
    for (const [id, key] of [['whale', 'greet'], ['whale', 'greet_chibi'], ['joi', 'greet'],
      ...variants.map(pose => ['joi', 'greet_' + pose]), ...sensory.AI_COMPANION_IDS.map(id => [id, 'greet'])]) {
      assert.match(manifest[id][key], /^[0-9a-f]{12}\.w$/);
      assert.equal(petAssetsMod.loadDesktopPetCharPoseUris(id, base, paths)[key], uri);
      assert.equal(petAssetsMod.loadDesktopPetCharPoseUris(id, base, paths, false)[key], undefined);
    }
    assert.equal(manifest.joi.greet_chibi, undefined);
    fs.writeFileSync(path.join(home, 'joi/rain.webp'), header);
    assert.equal(load('joi', 'greet_rain'), null);
    assert.equal(load('joi', 'greet_noir').dataUri, uri);
    for (const id of sensory.AI_COMPANION_IDS) {
      fs.writeFileSync(path.join(home, id, 'idle.png'), header);
      assert.equal(load(id), null);
    }
    fs.writeFileSync(path.join(home, 'whale/chibi.png'), header);
    assert.equal(load('whale', 'greet_chibi'), null);
    assert.equal(load('whale').dataUri, uri, 'default and chibi art are independent');
    fs.writeFileSync(path.join(home, 'whale/oasis-pet.json'), '{}');
    assert.equal(load('whale'), null);
    for (const replacement of ['joi/coat.png', 'joi.webp']) {
      fs.writeFileSync(path.join(home, replacement), header);
      assert.equal(load('joi'), null);
      fs.unlinkSync(path.join(home, replacement));
    }
    const animated = Buffer.from(header);
    animated[20] |= 2;
    const opaque = Buffer.from(header);
    opaque[20] = 0;
    for (const invalid of [animated, opaque, Buffer.concat([header, Buffer.alloc(1536 * 1024)]),
      fs.readFileSync('plugin/assets/pet/pup/wake.webp')]) {
      fs.writeFileSync(path.join(art, 'joi/greet.webp'), invalid);
      petAssetsMod.clearDesktopPetArtCache();
      assert.equal(load('joi'), null);
    }
  });

  it('keeps all four AI greetings available with custom walks without inlining motion in stage portraits', (t) => {
    const tmp = makeTempDir('oasis-ai-walks-');
    t.after(() => rmTempDir(tmp));
    const base = path.join(process.cwd(), 'packages/daemon/src');
    const sheet = testWalkPng(9, 8, 352);
    for (const id of sensory.AI_COMPANION_IDS) {
      const dir = path.join(tmp, 'pet-art', id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'walk.png'), sheet);
    }
    petAssetsMod.clearDesktopPetArtCache();
    const paths = { oasisHome: tmp };
    const first = petAssetsMod.loadDesktopPetArtAsset('pup', base, paths, 'idle');
    const poses = petAssetsMod.loadDesktopPetPoseManifest(base, paths);
    for (const id of sensory.AI_COMPANION_IDS) {
      assert.match(poses[id].walk, /^[0-9a-f]{12}\.p$/);
      assert.match(poses[id].greet, /^[0-9a-f]{12}\.w$/, id);
      const portraits = petAssetsMod.loadDesktopPetCharPoseUris(id, base, paths, false);
      assert.equal(portraits.walk, undefined);
      assert.equal(portraits.greet, undefined);
    }
    assert.equal(new Set(sensory.AI_COMPANION_IDS.map(id => poses[id].greet)).size, 4);
    assert.strictEqual(petAssetsMod.loadDesktopPetArtAsset('pup', base, paths, 'idle'), first);
  });

  it('confines walk sheets to supported characters and never substitutes a portrait', (t) => {
    const tmp = makeTempDir('oasis-walk-assets-');
    t.after(() => rmTempDir(tmp));
    const paths = { oasisHome: path.join(tmp, 'oasis') };
    const base = path.join(process.cwd(), 'packages/daemon/src');
    const root = path.join(paths.oasisHome, 'pet-art');
    const load = id => petAssetsMod.loadDesktopPetArtAsset(id, base, paths, 'walk');
    const original = load('pup');
    assert.equal(original.ext, 'webp');
    assert.equal(load('joi').ext, 'webp');
    assert.equal(load('rocky').ext, 'webp');
    assert.equal(load('golden').ext, 'webp');
    assert.equal(load('whale').ext, 'webp');
    assert.equal(petAssetsMod.loadDesktopPetArtAsset('whale', base, paths, 'walk_chibi').ext, 'webp');
    assert.equal(petAssetsMod.loadDesktopPetArtAsset('pup', base, paths, 'wake').ext, 'webp');
    assert.equal(petAssetsMod.loadDesktopPetArtAsset('whale', base, paths, 'wake'), null);
    const replacement = testWalkPng(4, 3);
    const clip = testWalkPng(6, 6);
    const clip98 = testWalkPng(9, 8);
    const manifest = petAssetsMod.loadDesktopPetPoseManifest(base);
    for (const id of sensory.AI_COMPANION_IDS) {
      const file = path.join('plugin/assets/pet', id, 'walk.webp');
      if (fs.existsSync(file)) {
        const bundled = load(id);
        assert.deepEqual(bundled.buffer, fs.readFileSync(file));
        assert.equal(manifest[id].walk, bundled.hash + '.w');
        assert.equal(petAssetsMod.loadDesktopPetCharPoseUris(id, base, paths, false).walk, undefined);
      } else assert.equal(manifest[id].walk, undefined);
      fs.mkdirSync(path.join(root, id), { recursive: true });
      fs.writeFileSync(path.join(root, id, 'idle.png'), replacement);
      assert.equal(load(id), null, 'do not replace a custom AI portrait with the bundled actor');
      for (const bad of [clip, clip98]) {
        fs.writeFileSync(path.join(root, id, 'walk.png'), bad);
        assert.equal(load(id), null, 'AI walks require the calibrated 352px cells');
      }
    }
    for (const id of ['pup', 'joi', 'whale', 'golden', 'tars']) {
      fs.mkdirSync(path.join(root, id), { recursive: true });
      fs.writeFileSync(path.join(root, id, 'walk.png'), id === 'pup' ? replacement : id === 'golden' || id === 'whale' ? clip98 : clip);
    }
    assert.deepEqual(load('pup').buffer, replacement, 'user PNG takes priority over bundled WebP');
    assert.deepEqual(load('joi').buffer, clip);
    assert.deepEqual(load('golden').buffer, clip98);
    assert.deepEqual(load('whale').buffer, clip98);
    assert.equal(load('tars'), null);
    const poses = petAssetsMod.loadDesktopPetPoseManifest(base, paths);
    assert.match(poses.pup.walk, /^[0-9a-f]{12}\.p$/);
    assert.match(poses.golden.walk, /^[0-9a-f]{12}\.p$/);
    assert.equal(petAssetsMod.loadDesktopPetCharPoseUris('joi', base, paths, false).walk, undefined);
    fs.unlinkSync(path.join(root, 'pup/walk.png'));
    fs.writeFileSync(path.join(root, 'pup/idle.png'), clip);
    assert.equal(load('pup'), null, 'replacement actor must have its own sheet');
    assert.equal(petAssetsMod.loadDesktopPetArtAsset('pup', base, paths, 'wake'), null);
    assert.equal(petAssetsMod.loadDesktopPetCharPoseUris('golden', base, paths, false).wake, undefined);
    fs.writeFileSync(path.join(root, 'pup/walk.png'), testWalkPng(4, 3, 15));
    assert.equal(load('pup'), null, 'a broken replacement cannot bring back the bundled actor');
    fs.writeFileSync(path.join(root, 'joi/walk.png'), replacement);
    assert.equal(load('joi'), null, 'wrong frame aspect rejected');
    if (process.platform !== 'win32') {
      fs.mkdirSync(path.join(tmp, 'other'));
      fs.writeFileSync(path.join(tmp, 'other/walk.png'), clip);
      fs.symlinkSync(path.join(tmp, 'other'), path.join(root, 'rocky'));
      assert.equal(load('rocky'), null, 'a symlinked character directory is not a resource root');
      fs.symlinkSync(path.join(tmp, 'other/walk.png'), path.join(root, 'joi/walk.webp'));
      assert.equal(load('joi'), null);
      fs.renameSync(root, root + '-real');
      fs.symlinkSync(root + '-real', root);
      assert.equal(load('pup').hash, original.hash, 'the user asset root may not be redirected');
    }
  });

  it('serves immutable cached /pet-art/:char/:pose.webp with ETag 304, /api/pet-art?char= fallback, and rejects NaN / invalid preset in routes', async (t) => {
    const tmp = makeTempDir('oasis-pet-http-');
    t.after(() => rmTempDir(tmp));
    const petArtDir = path.join(tmp, 'oasis', 'pet-art');
    for (const [id, poses] of [['pup', ['idle', 'working', 'working_b']], ['golden', ['idle']], ['whale', ['idle', 'chibi']], ['rocky', ['idle', 'happy']], ['joi', ['billboard', 'rain', 'noir', 'coat', 'sync', 'cyber', 'error']]]) {
      const charDir = path.join(petArtDir, id);
      fs.mkdirSync(charDir, { recursive: true });
      for (const pose of poses) {
        fs.copyFileSync(path.join(process.cwd(), 'plugin', 'assets', 'pet', id, `${pose}.webp`), path.join(charDir, `${pose}.webp`));
      }
    }
    const walkSheet = testWalkPng(6, 6);
    for (const id of ['joi', 'golden']) fs.writeFileSync(path.join(petArtDir, id, 'walk.png'), walkSheet);
    const env = { ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis'), AGY_OASIS_SKIP_QUOTA_EXEC: '1' };
    const tok = 'pet-http-test-token-1234';
    const running = await daemon.startSidecarDaemon({
      port: 0, token: tok, env, enableCdp: false, enableUdp: false,
      enableTelemetryScan: false, enableBackgroundTimers: false,
    });
    t.after(() => running.close());
    const base = `http://127.0.0.1:${running.info.port}`;
    const snapRes = await fetch(`${base}/api/snapshot`, { headers: { 'X-Sidecar-Token': tok } });
    assert.equal(snapRes.status, 200);
    const snap = await snapRes.json();
    assert.match(snap.desktopPetArt?.joi ?? '', /^\/pet-art\/joi\/coat\.webp\?v=[0-9a-f]{12}$/);
    assert.ok(snap.desktopPetPoses?.joi?.rain?.endsWith('.w'));
    assert.ok(snap.desktopPetPoses.joi.walk.endsWith('.p'));
    assert.equal(snap.desktopPetPoses.golden.walk, undefined, '6x6 PNG rejected for 9x8 golden override');
    assert.equal(snap.desktopPetPoses.joi.greet, undefined, 'user coat override hides bundled greet');
    assert.equal(snap.desktopPetPoses.whale.greet_chibi, undefined, 'user chibi override hides bundled greet_chibi');
    assert.equal((await fetch(base + '/pet-art/joi/greet.webp')).status, 404);
    assert.equal((await fetch(base + '/pet-art/whale/greet_chibi.webp')).status, 404);
    const walkIssue = (event, id) => petHelpersMod.petWalkIssue(event, id, path.join(process.cwd(), 'packages/daemon/src'), protocol.getOasisPaths(env));
    assert.match(walkIssue('stroll', 'golden'), /walk\.png/);
    assert.match(walkIssue('chase', 'golden'), /walk\.png/);
    assert.equal(walkIssue('poke', 'golden'), undefined);
    assert.equal(petHelpersMod.petWalkIssue('stroll', 'golden', path.join(process.cwd(), 'packages/daemon/src'), { oasisHome: path.join(tmp, 'clean') }), undefined);
    assert.match(petHelpersMod.petWalkIssue('chase', 'golden', path.join(process.cwd(), 'packages/daemon/src'), { oasisHome: path.join(tmp, 'clean') }), /forward/);
    assert.match(walkIssue('stroll', 'rocky'), /walk\.png/);
    assert.equal(walkIssue('stroll', 'joi'), undefined);
    assert.match(walkIssue('chase', 'joi'), /forward/);
    assert.match(walkIssue('stroll', 'pup'), /walk\.png/, 'the replacement pup needs matching frames');
    assert.equal(walkIssue('stroll', 'whale'), undefined);
    assert.equal(walkIssue('chase', 'custom:bear'), undefined);
    const walkUrl = '/pet-art/joi/walk.png?v=' + snap.desktopPetPoses.joi.walk.slice(0, 12);
    const clip = await fetch(base + walkUrl);
    assert.equal(clip.headers.get('content-type'), 'image/png');
    assert.match(clip.headers.get('cache-control'), /immutable/);
    assert.deepEqual(Buffer.from(await clip.arrayBuffer()), walkSheet);
    for (const id of ['rocky', 'golden']) assert.equal((await fetch(base + '/pet-art/' + id + '/walk.png')).status, 404);

    // Public versioned WebP pose asset returns image/webp + immutable cache + ETag 304
    const webpRes = await fetch(`${base}${snap.desktopPetArt.joi}`);
    assert.equal(webpRes.status, 200);
    assert.equal(webpRes.headers.get('content-type'), 'image/webp');
    assert.match(webpRes.headers.get('cache-control') ?? '', /immutable/);
    const etag = webpRes.headers.get('etag');
    assert.ok(etag);
    const buf = Buffer.from(await webpRes.arrayBuffer());
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
    const res304 = await fetch(`${base}${snap.desktopPetArt.joi}`, { headers: { 'If-None-Match': etag } });
    assert.equal(res304.status, 304);

    // Per-pose route (/pet-art/joi/rain.webp) works cleanly
    const rainRes = await fetch(`${base}/pet-art/joi/rain.webp`);
    assert.equal(rainRes.status, 200);
    assert.equal(rainRes.headers.get('content-type'), 'image/webp');
    const chibi = await fetch(`${base}/pet-art/whale/chibi.webp`);
    assert.equal(chibi.status, 200);
    assert.equal(chibi.headers.get('content-type'), 'image/webp');
    assert.deepEqual(Buffer.from(await chibi.arrayBuffer()),
      fs.readFileSync(path.join(process.cwd(), 'plugin/assets/pet/whale/chibi.webp')));

    // Authenticated /api/pet-art and /api/pet-art?char=joi return inline WebP data URIs
    const artRes = await fetch(`${base}/api/pet-art`, { headers: { 'X-Sidecar-Token': tok } });
    assert.equal(artRes.status, 200);
    const artJson = await artRes.json();
    assert.ok(artJson.uris?.pup?.startsWith('data:image/webp;base64,'));
    assert.ok(artJson.uris?.golden?.startsWith('data:image/webp;base64,'));
    assert.ok(artJson.uris?.joi?.startsWith('data:image/webp;base64,'));

    const joiPosesRes = await fetch(`${base}/api/pet-art?char=joi`, { headers: { 'X-Sidecar-Token': tok } });
    assert.equal(joiPosesRes.status, 200);
    const joiPosesJson = await joiPosesRes.json();
    assert.equal(joiPosesJson.poses.walk, 'data:image/png;base64,' + walkSheet.toString('base64'));
    for (const p of ['billboard', 'rain', 'noir', 'coat', 'sync', 'cyber', 'error']) {
      assert.ok(joiPosesJson.poses?.[p]?.startsWith('data:image/webp;base64,'), `joi pose ${p}`);
    }

    // Hardened routes reject invalid preset with clean 400 and strip prototype pollution keys
    const badPreset = await fetch(`${base}/api/theme`, {
      method: 'POST',
      headers: { 'X-Sidecar-Token': tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset: 'not-a-preset' }),
    });
    assert.equal(badPreset.status, 400);
    const protoTry = await fetch(`${base}/api/settings`, {
      method: 'POST',
      headers: { 'X-Sidecar-Token': tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ configPatch: { __proto__: { polluted: true } } }),
    });
    assert.equal(protoTry.status, 200);
    assert.equal(({}).polluted, undefined);

    // POST /api/pet/event rejects unknown kind with 400 and disabled pet with 409
    const badKindRes = await fetch(`${base}/api/pet/event`, {
      method: 'POST',
      headers: { 'X-Sidecar-Token': tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'explode' }),
    });
    assert.equal(badKindRes.status, 400);
    const disabledRes = await fetch(`${base}/api/pet/event`, {
      method: 'POST',
      headers: { 'X-Sidecar-Token': tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'dance' }),
    });
    assert.equal(disabledRes.status, 409);

    // Custom single-pose user override preserves bundled sibling poses (#19) & warm asset manifest is fast (CI-0)
    const customTmp = makeTempDir('oasis-pet-custom-art-');
    t.after(() => rmTempDir(customTmp));
    const customPaths = protocol.getOasisPaths({ ...process.env, HOME: customTmp, AGY_OASIS_HOME: path.join(customTmp, 'oasis') });
    fs.mkdirSync(path.join(customPaths.oasisHome, 'pet-art', 'pup'), { recursive: true });
    fs.copyFileSync(
      path.join(process.cwd(), 'plugin', 'assets', 'pet', 'pup', 'idle.webp'),
      path.join(customPaths.oasisHome, 'pet-art', 'pup', 'idle.webp'),
    );
    const mergedPoses = petAssetsMod.loadDesktopPetPoseManifest(path.join(process.cwd(), 'packages/daemon/src'), customPaths);
    assert.ok(mergedPoses.pup?.idle, 'custom idle pose present');
    assert.ok(mergedPoses.pup?.working, 'bundled sibling working pose preserved');
    const warmSamples = [];
    for (let i = 0; i < 7; i++) {
      const t0 = performance.now();
      petAssetsMod.loadDesktopPetPoseManifest(path.join(process.cwd(), 'packages/daemon/src'), customPaths);
      warmSamples.push(performance.now() - t0);
    }
    warmSamples.sort((a, b) => a - b);
    assert.ok(warmSamples[3] < 6.0, `Warm pose manifest median should be <6ms, got ${warmSamples[3].toFixed(3)}ms`);
  });

  it('renders DesktopPetCard with 6 companions, bond badge, Dance chip, and unified market ticker preview', async (t) => {
    const restoreDoc = installDocument();
    const studio = await loadStudio();
    const tr = studio.createOasisI18n('zh-CN');
    const host = new TestElement('div');
    const rpcHost = new TestElement('div');
    t.after(async () => {
      studio.render(null, rpcHost);
      studio.render(null, host);
      await new Promise((r) => setTimeout(r, 120));
      restoreDoc();
    });
    const baseSnapshot = {
      scene: 'studio',
      language: 'zh-CN',
      muted: true,
      voice: 'off',
      sensory: { entityMode: 'off', volume: 0.4, screenMirrored: false },
      desktopPetAvailable: true,
      desktopPetBond: { activeCharacter: 'tars', level: 3, xp: 42, nextLevelXp: 60, interactions: 9, humorPct: 90, byCharacter: { tars: { xp: 42, level: 3, nextLevelXp: 60, interactions: 9 } } },
      market: {
        enabled: true,
        items: [
          { symbol: '000001.SS', label: 'SSE', name: 'SSE', kind: 'index', currency: 'CNY', price: 3604.2, changePct: 1.24 },
          { symbol: 'BTC-USD', label: 'BTC', name: 'BTC', kind: 'crypto', currency: 'USD', price: 96420, changePct: -0.85 },
        ],
      },
      desktopPet: { ...protocol.createDefaultOasisConfig('studio').desktopPet, enabled: true, character: 'tars', showMarketTicker: true, marketPriceOnly: false },
    };
    const renderCard = (snap) => {
      studio.render(studio.h(studio.DesktopPetCard, {
        snapshot: snap, isDark: true, onSensoryChange: () => {}, onPetChange: () => {}, t: (k) => tr.tOasis(k),
      }), host);
    };
    renderCard(baseSnapshot);
    const htmlText = host.textContent;
    assert.ok(htmlText.includes('♥ Lv.3 · 90%'), 'shows bond badge + TARS humor %');
    assert.ok(htmlText.includes('♪'), 'shows Dance play chip');
    const mktPill = host.all((el) => el.getAttribute('class') === 'oasis-pet-market-pill')[0];
    assert.ok(mktPill, 'renders unified market ticker preview pill when enabled');
    assert.ok(mktPill.textContent.includes('上证') || mktPill.textContent.includes('SSE'));

    // Price-only stealth mode hides symbol names and currency prefixes
    renderCard({ ...baseSnapshot, desktopPet: { ...baseSnapshot.desktopPet, marketPriceOnly: true } });
    const stealthPill = host.all((el) => el.getAttribute('class') === 'oasis-pet-market-pill')[0];
    assert.ok(stealthPill);
    assert.equal(stealthPill.textContent.includes('上证'), false);
    assert.equal(stealthPill.textContent.includes('BTC'), false);
    assert.equal(stealthPill.textContent.includes('$'), false);

    // Off by default hides the pill and marks marketPriceOnly switch disabled
    renderCard({ ...baseSnapshot, desktopPet: { ...baseSnapshot.desktopPet, showMarketTicker: false } });
    assert.equal(host.all((el) => el.getAttribute('class') === 'oasis-pet-market-pill').length, 0);
    assert.ok(host.all((el) => el.getAttribute('data-disabled') === '1').length >= 1);

    // Full Oasis (/oasis) RPC transport resolves /pet-art/ via studio.getPetArt RPC instead of relative HTTP URLs (F1 regression guard)
    const rpcCalls = [];
    const sentPlay = [];
    const fakeRpcTransport = {
      ...studio.studioApi,
      isRpcTransport: true,
      hostManagedStageWrites: true,
      async callRpc(method, params) {
        rpcCalls.push({ method, params });
        if (method === 'studio.getPetArt' && params?.char) {
          return { ok: true, data: { poses: { idle: 'data:image/webp;base64,IDLE', talk: 'data:image/webp;base64,TALK' } } };
        }
        return { ok: true, data: { uris: { pup: 'data:image/webp;base64,PUP', tars: 'data:image/webp;base64,TARS' } } };
      },
      async sendPetEvent(payload) { sentPlay.push(payload); return { ok: true, handled: true }; },
    };
    studio.render(
      studio.h(studio.StudioTransportContext.Provider, { value: fakeRpcTransport },
        studio.h(studio.DesktopPetCard, {
          snapshot: {
            ...baseSnapshot,
            desktopPetArt: { pup: '/pet-art/pup/idle.webp?v=aaaaaaaaaaaa', tars: '/pet-art/tars/idle.webp?v=bbbbbbbbbbbb' },
            desktopPetPoses: { tars: { idle: 'bbbbbbbbbbbb.w', talk: 'cccccccccccc.w' } },
          },
          isDark: true, onSensoryChange: () => {}, onPetChange: () => {}, t: (k) => tr.tOasis(k),
        }),
      ),
      rpcHost,
    );
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(rpcCalls.some((c) => c.method === 'studio.getPetArt' && !c.params?.char), 'Full Oasis fetches roster art via studio.getPetArt RPC');
    assert.ok(rpcCalls.some((c) => c.method === 'studio.getPetArt' && c.params?.char === 'tars'), 'Full Oasis fetches poses via studio.getPetArt RPC');
    const imgs = rpcHost.all((el) => el.tagName === 'img');
    assert.equal(imgs.some((img) => (img.getAttribute('src') ?? '').startsWith('/pet-art/')), false, 'Full Oasis never emits raw /pet-art/ URLs');
    const chatBtn = rpcHost.all((el) => el.tagName === 'button' && el.textContent.includes('聊一句'))[0];
    assert.ok(chatBtn, 'renders Chat button');
    await chatBtn.fire('click');
    assert.ok(sentPlay.some((p) => p.kind === 'chat' && typeof p.quip === 'string'), 'Full Oasis Chat routes over RPC sendPetEvent');
  });
});
