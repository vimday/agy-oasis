import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ROOT, loadWorkspaceModule } from './_helpers.mjs';

const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v2.7 DesktopPetHelpers: isDoneStopEnvelope detects real completed Stop while ignoring canceled/continuation/idle', async () => {
  const { isDoneStopEnvelope, buildPetChimeNotes } = await loadWorkspaceModule('daemon', 'desktop-pet-helpers');

  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop', continuationActive: false }, 'working', 'idle', false), true);
  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop', continuationActive: false }, 'reading', 'happy', false), true);
  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop', continuationActive: true }, 'working', 'idle', false), false);
  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop', terminationReason: 'user_canceled' }, 'working', 'idle', false), false);
  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop' }, 'idle', 'idle', false), false);
  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop' }, 'working', 'error', false), false);
  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop' }, 'working', 'waiting', false), false);
  assert.equal(isDoneStopEnvelope({ hookEventName: 'Stop' }, 'working', 'idle', true), false);

  const tailNotes = buildPetChimeNotes('golden', 'poke', false, 0.7, { zone: 'tailTug', streak: 1 });
  assert.equal(tailNotes.length, 3, 'tailTug micro-chime should emit a 3-note wag motif');
});

test('v2.7 PetBondLedger & PetMind: clock rollback guard, SQLITE_BUSY retry, pruneCharacter, urgent bondUp & TARS 0% micro-quips', async (t) => {
  const { PetBondLedger } = await loadWorkspaceModule('daemon', 'pet-bond');
  const { PetMind } = await loadWorkspaceModule('daemon', 'pet-mind');
  const { getPetQuipPool } = await loadWorkspaceModule('daemon', 'pet-quip-bank');
  t.mock.timers.enable({ apis: ['setTimeout'] });

  let fakeNow = Date.UTC(2026, 11, 25, 12, 0, 0);
  let failWrites = true;
  let stored = null;
  let writeAttempts = 0;
  const storage = {
    getSetting: () => stored,
    setSetting: (_k, val) => {
      writeAttempts += 1;
      if (failWrites) throw new Error('SQLITE_BUSY');
      stored = val;
    },
  };

  const ledger = new PetBondLedger({ storage, debounceMs: 100, nowMs: () => fakeNow });
  ledger.record('pup', 'poke');
  ledger.record('custom:mochi', 'trick');
  assert.equal(ledger.getSummary('pup').activeDays, 1);

  // Clock rollback must NOT falsely increment activeDays
  fakeNow = Date.UTC(2026, 11, 24, 12, 0, 0);
  ledger.record('pup', 'poke');
  assert.equal(ledger.getSummary('pup').activeDays, 1, 'clock rollback must not increment activeDays');

  // Next calendar day DOES increment activeDays
  fakeNow = Date.UTC(2026, 11, 26, 12, 0, 0);
  ledger.record('pup', 'poke');
  assert.equal(ledger.getSummary('pup').activeDays, 2);

  // Transient SQLITE_BUSY during flush reschedules persistence instead of dropping dirty flag
  ledger.flush();
  assert.equal(writeAttempts, 1);
  assert.equal(stored, null);
  failWrites = false;
  t.mock.timers.tick(120);
  assert.equal(writeAttempts, 2);
  assert.ok(stored && stored.byCharacter['custom:mochi']?.xp === 5);

  // Prune deleted custom companion cleanly
  ledger.pruneCharacter('custom:mochi');
  ledger.flush();
  assert.equal(stored.byCharacter['custom:mochi'], undefined);
  assert.ok(stored.byCharacter.pup?.xp > 0);
  ledger.close();

  // PetMind bondUp urgency + reset() completeness + TARS 0% humor micro-quips
  const mind = new PetMind({ nowMs: () => fakeNow, rng: () => 0.1 });
  const upEv = mind.onBondUp('joi', false, 3);
  assert.equal(upEv.urgent, true);
  assert.equal(upEv.foley, 'done');
  assert.match(upEv.quip, /Lv\.3/);

  const tarsZero = getPetQuipPool('tars', 'oledTap', false, 0);
  assert.ok(tarsZero.some((q) => /0%|nominal|calibrated/i.test(q)), 'TARS 0% humor should return dry stoic micro-quips');
  const neutralTail = getPetQuipPool('custom:cat', 'tailTug', false);
  assert.ok(neutralTail.every((q) => !/golden/i.test(q)), 'custom pets should get character-neutral tailTug quips');

  // reset() clears quotaLowArmed & focusMilestone date guards cleanly
  const q1 = mind.onTelemetryTick({
    visible: true, scene: 'studio', character: 'pup', isZh: false, mood: 'idle',
    conversationId: null, ctxPct: null, quota5hRemaining: 0.12, tps: null,
    activeSubagents: 0, todayFocusMinutes: 0, dailyGoalMinutes: 60,
  });
  assert.equal(q1?.category, 'quotaLow');
  mind.reset();
  const q2 = mind.onTelemetryTick({
    visible: true, scene: 'studio', character: 'pup', isZh: false, mood: 'idle',
    conversationId: null, ctxPct: null, quota5hRemaining: 0.12, tps: null,
    activeSubagents: 0, todayFocusMinutes: 0, dailyGoalMinutes: 60,
  });
  assert.equal(q2?.category, 'quotaLow', 'reset() must re-arm quotaLow and clear cooldowns');
});

test('v2.7 OasisDb & HookReceiver: nested SAVEPOINT safety and ingestBatchLines memory rollback on DB failure', async () => {
  const { OasisDb } = await loadWorkspaceModule('store', 'oasis-db');
  const { HookReceiver } = await loadWorkspaceModule('daemon', 'hook-receiver');
  const { getOasisPaths } = await loadWorkspaceModule('protocol');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-oasis-v27-db-'));
  const db = new OasisDb(path.join(tmpDir, 'oasis.db'));
  try {
    db.setSetting('outer', 'init');
    db.transaction(() => {
      db.setSetting('outer', 'updated');
      assert.throws(() => {
        db.transaction(() => {
          db.setSetting('inner', 'should-rollback');
          throw new Error('inner-boom');
        });
      }, /inner-boom/);
    });
    assert.equal(db.getSetting('outer'), 'updated');
    assert.equal(db.getSetting('inner'), null, 'rolled-back nested savepoint must not persist');
    // Subsequent transaction succeeds cleanly (txDepth accurately restored to 0)
    db.transaction(() => { db.setSetting('after', 'ok'); });
    assert.equal(db.getSetting('after'), 'ok');

    // HookReceiver.ingestBatchLines restores sessions & ingestedCount if db.transaction throws
    const fakeSettings = { getConfig: () => ({ telemetry: { enabled: true, trackApp: true, trackCli: true, trackAcp: true } }) };
    const receiver = new HookReceiver({
      paths: getOasisPaths({ ...process.env, AGY_OASIS_HOME: tmpDir }, 'app'),
      db: {
        transaction: (fn) => { fn(); throw new Error('DB_TX_ABORT'); },
        upsertSession: () => {},
        insertHookEvent: () => {},
      },
      settings: fakeSettings,
    });
    const line = JSON.stringify({
      hookEventName: 'PreToolUse',
      conversationId: 'conv-rollback',
      source: 'app',
      toolName: 'read_file',
      tsMs: Date.now(),
    });
    assert.throws(() => receiver.ingestBatchLines([line]), /DB_TX_ABORT/);
    assert.equal(receiver.getLiveSessions().length, 0, 'in-memory sessions must roll back on DB tx abort');
    assert.equal(receiver.getStats().ingested, 0, 'ingestedCount must roll back on DB tx abort');
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.7 Release Pipeline & Hygiene: bilingual changelog regex, package-release validation & bump-version lockfile guard', () => {
  const relYml = readText('.github/workflows/release.yml');
  assert.match(relYml, /AGY_OASIS_REQUIRE_UNIVERSAL=1 node scripts\/package-macos\.mjs --universal/);
  assert.ok(relYml.includes('v?\\\\d+\\\\.\\\\d+\\\\.\\\\d+\\\\b'), 'release.yml must terminate changelog lookahead at next semver header');
  assert.match(relYml, /CHANGELOG\.md is missing a non-empty section/);

  // Test the exact bilingual changelog extraction pattern against CHANGELOG.md
  const changelog = readText('CHANGELOG.md');
  const ver = JSON.parse(readText('package.json')).version;
  const esc = ver.replace(/\./g, '\\.');
  const re = new RegExp(`^##\\s+v?${esc}\\b[^\\n]*\\n([\\s\\S]*?)(?=^##\\s+v?\\d+\\.\\d+\\.\\d+\\b|$(?!\\n))`, 'm');
  const match = changelog.match(re);
  assert.ok(match, `CHANGELOG.md must contain a section matching version ${ver}`);
  assert.match(match[1], /## English/, 'extracted release notes must include English section');
  assert.match(match[1], /## 简体中文/, 'extracted release notes must include 简体中文 section');

  // scripts/package-release.mjs rejects invalid --platform cleanly
  assert.throws(
    () => execFileSync(process.execPath, [path.join(ROOT, 'scripts/package-release.mjs'), '--platform', 'bogus-os'], { stdio: 'pipe' }),
    /Invalid release platform/,
  );

  // scripts/bump-version.mjs validates nested workspace versions inside package-lock.json
  assert.match(readText('scripts/bump-version.mjs'), /\^packages\\\/\[\^\/\]\+\$/);
});

test('v2.7 Native 120fps Motion Engine, Hit-Mask & Studio WebUI Parity invariants', () => {
  const hitMask = readText('native/audio-macos/OasisDesktopPetHitMask.swift');
  assert.match(hitMask, /struct CacheKey: Hashable/);
  assert.match(hitMask, /let imageId: ObjectIdentifier/);
  assert.match(hitMask, /isInHoverPillCorridor/);
  assert.match(hitMask, /isNearVisibleSilhouette/);
  assert.match(hitMask, /let tarsExtraWidth: Float/);
  assert.match(hitMask, /let tailTipBend: Float/);

  const skel = readText('native/audio-macos/OasisDesktopPetSkeleton.swift');
  assert.match(skel, /private static func springProfile\(for character: String\)/);
  assert.match(skel, /func impulseBone\(_ slot: PetBoneSlot/);
  assert.match(skel, /private func blendRest\(toward target:/);
  assert.match(skel, /panelAccelX: Float = 0/);

  const rig = readText('native/audio-macos/OasisDesktopPetMetalRig.swift');
  assert.match(rig, /final class PetTarsSlabSpringState/);
  assert.match(rig, /lastMaxExtraWidth/);
  assert.match(rig, /saluteProgress: Float = 0/);
  assert.match(rig, /windmillProgress: Float = 0/);

  const metal = readText('native/audio-macos/OasisDesktopPetMetal.swift')
    + '\n' + readText('native/audio-macos/OasisDesktopPetShaders.swift');
  assert.match(metal, /let tailHeaveY: Float/);
  assert.match(metal, /let rigWeight: Float/);
  assert.match(metal, /float clawMask = smoothstep/);

  const choreo = readText('native/audio-macos/OasisDesktopPetRigChoreography.swift');
  for (const kind of ['case landSettle', 'case focusLeanIn', 'case expectantPerk', 'case triumphRebound', 'case concernRecoil']) {
    assert.ok(choreo.includes(kind), `choreographer should define ${kind}`);
  }
  assert.match(choreo, /func triggerLanding\(/);
  assert.match(choreo, /func triggerMoodTransition\(/);

  const inter = readText('native/audio-macos/OasisDesktopPetInteractions.swift');
  assert.match(inter, /func triggerLandingChoreography\(/);
  assert.match(inter, /tarsWindmillStartedAt = now/);

  const panel = readText('native/audio-macos/OasisDesktopPet.swift');
  const pointer = readText('native/audio-macos/OasisDesktopPetPointer.swift');
  assert.match(panel, /let tarsSlabRig = PetTarsSlabSpringState\(\)/);
  assert.match(pointer, /if !directHover && weight <= 0\.01 && !isHovered && !isProximityTracked \{ return \}/);
  assert.match(panel, /edgePeekSpring = Spring1D\.perceptual\(duration: 0\.40, bounce: 0\.12, initial: 1\.0\)/);

  const microPlay = readText('packages/studio-ui/src/components/pet-micro-play.ts');
  for (const tok of ["'press'", "'land'", "'tailWag'", "'clawTap'", "'hemSwish'", "'wheelUp'", "'wheelDown'", "'hoverGreet'"]) {
    assert.ok(microPlay.includes(tok), `pet-micro-play.ts should support ${tok}`);
  }
  assert.match(readText('packages/studio-ui/src/components/pet-living-fx.ts'), /--pet-warmth/);
  assert.match(readText('packages/studio-ui/src/components/pet-tricks-studio.ts'), /bondLevelUp/);
  assert.match(readText('packages/studio-ui/src/components/DesktopPetCard.tsx'), /data-lv-up=/);
  assert.match(readText('packages/studio-ui/src/styles-pet.ts'), /@keyframes oasis-pet-bond-up/);
});
