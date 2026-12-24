import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [protocol, store, sensory, daemon, cli, i18n] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('sensory-engine'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('cli'),
  loadWorkspaceModule('i18n'),
]);
const petSyncMod = await loadWorkspaceModule('daemon', 'desktop-pet-sync');

describe('Desktop Robot & Pet Companions (pup, rocky, joi)', () => {
  it('validates top-level desktopPet config defaults, scene preservation, and partial SettingsStore merge', (t) => {
    const parsed = protocol.OasisConfigSchema.parse({});
    const created = protocol.createDefaultOasisConfig('studio');
    assert.deepEqual(parsed.desktopPet, created.desktopPet);
    assert.equal(parsed.desktopPet.enabled, false);
    assert.equal(parsed.desktopPet.character, 'pup');
    assert.equal(parsed.desktopPet.size, 'md');
    assert.equal(parsed.desktopPet.anchor, 'bottomRight');

    const custom = { ...created, desktopPet: { ...created.desktopPet, enabled: true, character: 'rocky', size: 'lg' } };
    const afterScene = protocol.applyScenePreset(custom, 'zen');
    assert.equal(afterScene.desktopPet.enabled, true);
    assert.equal(afterScene.desktopPet.character, 'rocky');
    assert.equal(afterScene.desktopPet.size, 'lg');

    const tmp = makeTempDir('oasis-pet-store-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths({ ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ desktopPet: { enabled: true, character: 'joi' } });
    settings.updateConfig({ desktopPet: { size: 'sm' } });
    const cfg = settings.getConfig();
    assert.equal(cfg.desktopPet.enabled, true);
    assert.equal(cfg.desktopPet.character, 'joi');
    assert.equal(cfg.desktopPet.size, 'sm');
    assert.equal(cfg.desktopPet.alwaysOnTop, true);
  });

  it('renders all 3 vector companions across all 7 moods and polarities with unique defs IDs & bilingual quips', () => {
    const moods = ['idle', 'working', 'reading', 'waiting', 'complete', 'error', 'sleep'];
    assert.deepEqual([...sensory.VECTOR_COMPANION_IDS], ['pup', 'rocky', 'joi']);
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
    assert.equal(sensory.resolveCompanionSpeciesId('vector:rocky', 'nyx'), 'rocky');
    assert.equal(sensory.resolveCompanionSpeciesId('vector:joi', 'nyx'), 'joi');
    assert.equal(sensory.resolveCrownPose('joi', 'hd', 'idle').hidden, true);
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
      updatedAtMs: Date.now(),
    }];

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
    });
    t.after(() => sync.close());

    sync.sync('settings');
    assert.equal(petEnabledState, true);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].visible, true);
    assert.equal(updates[0].character, 'rocky');
    assert.equal(updates[0].mood, 'working');
    assert.equal(updates[0].tps, 142);
    assert.equal(updates[0].ctxPct, 42);

    // Identical state should dedupe (0 extra IPC frames)
    sync.sync('appearance');
    assert.equal(updates.length, 1);

    // Hook transition to done triggers rising-edge burst
    liveSessions = [{ ...liveSessions[0], orbMode: 'done', lastEventName: 'Stop', isActive: false, updatedAtMs: Date.now() + 10 }];
    sync.onHookEvent({ session: liveSessions[0], envelope: { hookEventName: 'Stop', conversationId: 'conv-1' } });
    assert.ok(events.some((e) => e.kind === 'done'));

    // Reverse native menu/drag actions persist cleanly into SettingsStore
    sync.handleAction({ event: 'pet.action', action: 'setCharacter', character: 'joi' });
    sync.handleAction({ event: 'pet.action', action: 'setSize', size: 'lg' });
    sync.handleAction({ event: 'pet.action', action: 'moved', x: 880, y: 120 });
    assert.equal(settings.getConfig().desktopPet.character, 'joi');
    assert.equal(settings.getConfig().desktopPet.size, 'lg');
    assert.equal(settings.getConfig().desktopPet.anchor, 'custom');
    assert.equal(settings.getConfig().desktopPet.x, 880);
    assert.equal(settings.getConfig().desktopPet.y, 120);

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

    for (const loc of i18n.SUPPORTED_LOCALES) {
      const tr = i18n.createOasisI18n(loc);
      assert.ok(tr.tOasis('oasis.pet.title').length > 0, `${loc} missing oasis.pet.title`);
      assert.ok(tr.tOasis('oasis.pet.pup').length > 0, `${loc} missing oasis.pet.pup`);
      assert.ok(tr.tOasis('oasis.pet.rocky').length > 0, `${loc} missing oasis.pet.rocky`);
      assert.ok(tr.tOasis('oasis.pet.joi').length > 0, `${loc} missing oasis.pet.joi`);
    }
  });
});
