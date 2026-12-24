import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const { classifyToolFamily, PetMind, QuipShuffleBag } = await loadWorkspaceModule('daemon', 'pet-mind');
const { ALL_PET_QUIP_CATEGORIES, getPetQuipPool } = await loadWorkspaceModule('daemon', 'pet-quip-bank');

function makeLcg(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('pet-quip-bank has complete EN+ZH pools within Swift 64-char limit across all 4 companions', () => {
  const chars = ['pup', 'golden', 'rocky', 'joi'];
  for (const ch of chars) {
    for (const cat of ALL_PET_QUIP_CATEGORIES) {
      for (const isZh of [false, true]) {
        const pool = getPetQuipPool(ch, cat, isZh);
        assert.ok(pool.length >= 2, `Expected >=2 lines for ${ch}/${cat}/${isZh ? 'zh' : 'en'}`);
        for (const line of pool) {
          assert.ok(line.trim().length > 0, `Empty quip in ${ch}/${cat}`);
          assert.ok(line.length <= 64, `Quip exceeds 64 chars (${line.length}): ${line}`);
        }
      }
    }
  }
});

test('QuipShuffleBag guarantees zero back-to-back repeats across reshuffle boundaries', () => {
  const bag = new QuipShuffleBag(makeLcg(1337));
  let prev = -1;
  const seen = new Set();
  for (let i = 0; i < 80; i++) {
    const idx = bag.next('joi:e:poke1', 5);
    assert.notEqual(idx, prev, `Back-to-back repeat at draw ${i}`);
    prev = idx;
    seen.add(idx);
  }
  assert.equal(seen.size, 5);
});

test('classifyToolFamily routes all 6 real Antigravity tool families accurately', () => {
  assert.equal(classifyToolFamily('run_checks'), 'test');
  assert.equal(classifyToolFamily('pytest_runner'), 'test');
  assert.equal(classifyToolFamily('git_commit'), 'git');
  assert.equal(classifyToolFamily('search_web'), 'web');
  assert.equal(classifyToolFamily('apply_edits'), 'edit');
  assert.equal(classifyToolFamily('batch_search'), 'search');
  assert.equal(classifyToolFamily('read_file'), 'search');
  assert.equal(classifyToolFamily('run_command'), 'shell');
  assert.equal(classifyToolFamily(''), 'shell');
});

test('PetMind fires error -> errorRecovery, escalating poke tiers, and suppresses banter in Zen mode', () => {
  let now = new Date('2026-12-24T14:30:00').getTime();
  const mind = new PetMind({ nowMs: () => now, rng: makeLcg(99) });

  // Error rising edge
  const errEv = mind.onHook({
    character: 'rocky', isZh: false, scene: 'studio', conversationId: 'c1',
    hookEventName: 'PostToolUse', prevMood: 'working', nextMood: 'error', toolName: 'run_command', isDoneStop: false, tps: null,
  });
  assert.equal(errEv?.category, 'error');
  assert.equal(errEv?.kind, 'error');

  // Recovery on next successful tool/done
  now += 5000;
  const recEv = mind.onHook({
    character: 'rocky', isZh: false, scene: 'studio', conversationId: 'c1',
    hookEventName: 'Stop', prevMood: 'error', nextMood: 'happy', toolName: '', isDoneStop: true, tps: 60,
  });
  assert.equal(recEv?.category, 'errorRecovery');
  assert.equal(recEv?.kind, 'done');

  // Escalating poke tiers 1 / 3 / 6 / 10
  const p1 = mind.onPoke('joi', true, 1);
  const p3 = mind.onPoke('joi', true, 3);
  const p6 = mind.onPoke('joi', true, 6);
  const p10 = mind.onPoke('joi', true, 10);
  assert.equal(p1.category, 'poke1');
  assert.equal(p3.category, 'poke3');
  assert.equal(p6.category, 'poke6');
  assert.equal(p10.category, 'poke10');

  // Zen mode suppresses tool chatter and telemetry banter
  now += 25_000;
  const zenTool = mind.onHook({
    character: 'pup', isZh: false, scene: 'zen', conversationId: 'c1',
    hookEventName: 'PreToolUse', prevMood: 'working', nextMood: 'working', toolName: 'edit_file', isDoneStop: false, tps: null,
  });
  assert.equal(zenTool, null);

  const zenTick = mind.onTelemetryTick({
    character: 'pup', isZh: false, scene: 'zen', visible: true, conversationId: 'c1',
    mood: 'working', tps: 140, ctxPct: 95, quota5hRemaining: 0.1, activeSubagents: 3, todayFocusMinutes: 60, dailyGoalMinutes: 30,
  });
  assert.equal(zenTick, null);
});

test('PetMind telemetry triggers highCtx hysteresis, quotaLow, fastSpeed, subagentBurst, focusMilestone, and lateNight', () => {
  let now = new Date('2026-12-24T23:45:00').getTime();
  const mind = new PetMind({ nowMs: () => now, rng: () => 0.99 });

  const base = {
    character: 'golden', isZh: true, scene: 'studio', visible: true, conversationId: 'c2',
    mood: 'working', tps: 60, ctxPct: 45, quota5hRemaining: 0.8, activeSubagents: 0, todayFocusMinutes: 10, dailyGoalMinutes: 60,
  };

  // High context >= 80%
  const ctxEv = mind.onTelemetryTick({ ...base, ctxPct: 84 });
  assert.equal(ctxEv?.category, 'highCtx');

  // Quota low <= 20%
  now += 5000;
  const qEv = mind.onTelemetryTick({ ...base, ctxPct: 84, quota5hRemaining: 0.15 });
  assert.equal(qEv?.category, 'quotaLow');

  // Blazing speed >= 100 t/s
  now += 5000;
  const spdEv = mind.onTelemetryTick({ ...base, ctxPct: 84, quota5hRemaining: 0.15, tps: 132 });
  assert.equal(spdEv?.category, 'fastSpeed');

  // Multi-subagent burst >= 2
  now += 5000;
  const subEv = mind.onTelemetryTick({ ...base, ctxPct: 84, quota5hRemaining: 0.15, tps: 60, activeSubagents: 3 });
  assert.equal(subEv?.category, 'subagentBurst');

  // Focus milestone achieved
  now += 5000;
  const focEv = mind.onTelemetryTick({ ...base, ctxPct: 84, quota5hRemaining: 0.15, tps: 60, activeSubagents: 0, todayFocusMinutes: 60 });
  assert.equal(focEv?.category, 'focusMilestone');

  // Late-night caring reminder
  now += 5000;
  const nightEv = mind.onTelemetryTick({ ...base, ctxPct: 84, quota5hRemaining: 0.15, tps: 60, activeSubagents: 0, todayFocusMinutes: 60 });
  assert.equal(nightEv?.category, 'lateNight');
});
