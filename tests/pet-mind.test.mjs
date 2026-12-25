import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const { classifyToolFamily, FlowCadenceTracker, PetMind, QuipShuffleBag } = await loadWorkspaceModule('daemon', 'pet-mind');
const { ALL_PET_QUIP_CATEGORIES, getPetQuipPool } = await loadWorkspaceModule('daemon', 'pet-quip-bank');
const { PetBondLedger, bondLevelForXp } = await loadWorkspaceModule('daemon', 'pet-bond');
const { classifyPetMarketRegime, formatPetMarketItems } = await loadWorkspaceModule('daemon', 'pet-quip-spontaneous');

function makeLcg(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('pet-quip-bank has complete EN+ZH pools within 64-char limit across all 6 companions (incl. 20 spontaneous + 15 market)', () => {
  const chars = ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars'];
  const colorLeakRe = /\b(red|green)\b|红盘|绿盘|大红|大绿/i;
  for (const ch of chars) {
    for (const cat of ALL_PET_QUIP_CATEGORIES) {
      for (const isZh of [false, true]) {
        const pool = getPetQuipPool(ch, cat, isZh);
        const minLen = cat === 'spontaneous' ? 20 : cat.startsWith('market') ? 5 : cat === 'bumpOffer' ? 1 : 2;
        assert.ok(pool.length >= minLen, `Expected >=${minLen} lines for ${ch}/${cat}/${isZh ? 'zh' : 'en'}, got ${pool.length}`);
        assert.equal(new Set(pool).size, pool.length, `Duplicate quip in ${ch}/${cat}/${isZh ? 'zh' : 'en'}`);
        for (const line of pool) {
          assert.ok(line.trim().length > 0, `Empty quip in ${ch}/${cat}`);
          assert.ok(line.length <= 64, `Quip exceeds 64 chars (${line.length}): ${line}`);
          if (cat.startsWith('market')) {
            assert.equal(colorLeakRe.test(line), false, `Market quip should avoid red/green wording: ${line}`);
          }
          if (ch === 'joi') {
            assert.equal(/emanator|hologram|投影盘|全息/i.test(line), false, `Joi quip must stay realistic (no hologram jargon): ${line}`);
          }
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

  // Recovery on next successful tool/done -> dance in Studio, done in Zen
  now += 5000;
  const recEv = mind.onHook({
    character: 'rocky', isZh: false, scene: 'studio', conversationId: 'c1',
    hookEventName: 'Stop', prevMood: 'error', nextMood: 'happy', toolName: '', isDoneStop: true, tps: 60,
  });
  assert.equal(recEv?.category, 'errorRecovery');
  assert.equal(recEv?.kind, 'dance');

  now += 25_000;
  mind.onHook({
    character: 'rocky', isZh: false, scene: 'zen', conversationId: 'c-zen',
    hookEventName: 'PostToolUse', prevMood: 'working', nextMood: 'error', toolName: 'run_command', isDoneStop: false, tps: null,
  });
  now += 5000;
  const zenRec = mind.onHook({
    character: 'rocky', isZh: false, scene: 'zen', conversationId: 'c-zen',
    hookEventName: 'Stop', prevMood: 'error', nextMood: 'happy', toolName: '', isDoneStop: true, tps: 60,
  });
  assert.equal(zenRec?.category, 'errorRecovery');
  assert.equal(zenRec?.kind, 'done');

  // Zone-aware single pokes (head -> headPat, belly -> bellyTickle) & escalating streaks 1 / 3 / 6 / 10
  const pHead = mind.onPoke('pup', false, 1, 'head');
  const pBelly = mind.onPoke('whale', true, 1, 'belly');
  const p1 = mind.onPoke('joi', true, 1, 'body');
  const p3 = mind.onPoke('joi', true, 3, 'head');
  const p6 = mind.onPoke('joi', true, 6);
  const p10 = mind.onPoke('joi', true, 10);
  assert.equal(pHead.category, 'headPat');
  assert.equal(pBelly.category, 'bellyTickle');
  assert.equal(p1.category, 'poke1');
  assert.equal(p3.category, 'poke3');
  assert.equal(p6.category, 'poke6');
  assert.equal(p10.category, 'poke10');

  // Bond level-up celebration
  const bondEv = mind.onBondUp('tars', false, 3);
  assert.equal(bondEv.kind, 'dance');
  assert.equal(bondEv.category, 'bondUp');
  assert.ok(bondEv.quip.includes('Lv.3'));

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

test('PetBondLedger tracks non-punitive Lv.1..Lv.5 progression and TARS humor steps', () => {
  assert.deepEqual(bondLevelForXp(0), { level: 1, nextLevelXp: 12 });
  assert.deepEqual(bondLevelForXp(12), { level: 2, nextLevelXp: 30 });
  assert.deepEqual(bondLevelForXp(100), { level: 5, nextLevelXp: null });

  const ledger = new PetBondLedger();
  assert.equal(ledger.getHumorPct(), 75);
  assert.equal(ledger.stepHumorPct(1), 90);
  assert.equal(ledger.stepHumorPct(1), 100);
  assert.equal(ledger.stepHumorPct(1), 0);
  assert.equal(ledger.setHumorPct(62), 60);

  let leveled = false;
  for (let i = 0; i < 3; i++) {
    const r = ledger.record('rocky', 'fistBump'); // +6 each -> 6, 12 (Lv.2), 18
    if (r.leveledUp) leveled = true;
  }
  assert.equal(leveled, true);
  const summary = ledger.getSummary('rocky');
  assert.equal(summary.level, 2);
  assert.equal(summary.xp, 18);
  assert.equal(summary.interactions, 3);
  assert.equal(summary.byCharacter.pup.level, 1);
});

test('PetMind spontaneous & market-aware quips, formatPetMarketItems barePrice, and classifyPetMarketRegime', () => {
  const quotes = [
    { symbol: '000001.SS', label: 'SSE', name: 'SSE', kind: 'index', currency: 'CNY', price: 3604.2, changePct: 2.35 },
    { symbol: 'BTC-USD', label: 'BTC', name: 'BTC', kind: 'crypto', currency: 'USD', price: 96420, changePct: -4.12 },
  ];
  const formatted = formatPetMarketItems(quotes, 'zh-CN', 3);
  assert.equal(formatted.length, 2);
  assert.equal(formatted[0].dir, 'up');
  assert.equal(formatted[1].dir, 'down');
  assert.equal(/[$¥€£]/.test(formatted[1].barePrice), false, `barePrice must strip currency symbol: ${formatted[1].barePrice}`);
  assert.equal(formatted[1].barePrice.includes('BTC'), false);

  const downRegime = classifyPetMarketRegime(quotes);
  assert.equal(downRegime?.regime, 'marketDown');
  assert.equal(downRegime?.bigMoveKey, 'BTC-USD:marketDown');

  const calmRegime = classifyPetMarketRegime([{ symbol: '000001.SS', label: 'SSE', kind: 'index', currency: 'CNY', price: 3600, changePct: 0.12 }]);
  assert.equal(calmRegime?.regime, 'marketCalm');
  assert.equal(calmRegime?.bigMoveKey, null);

  let now = new Date('2026-12-25T15:00:00').getTime();
  const mind = new PetMind({ nowMs: () => now, rng: () => 0.05 });
  const base = {
    character: 'whale', isZh: true, scene: 'studio', visible: true, conversationId: 'c3',
    mood: 'idle', tps: null, ctxPct: 20, quota5hRemaining: 0.9, activeSubagents: 0, todayFocusMinutes: 5, dailyGoalMinutes: 60,
  };
  // Big market move fast-track fires passive marketDown quip (never wakes sleeping native pet)
  const bigEv = mind.onTelemetryTick({ ...base, marketRegime: 'marketDown', marketBigMoveKey: 'BTC-USD:marketDown' });
  assert.equal(bigEv?.category, 'marketDown');
  assert.equal(bigEv?.durationMs, 5000);
  assert.equal(bigEv?.passive, true);

  // Scheduled spontaneous deadline fires passive speech without waking auto-sleep
  now += 65_000;
  mind.onTelemetryTick({ ...base, marketRegime: null, marketBigMoveKey: null });
  now += 45_000;
  const spEv = mind.onTelemetryTick({ ...base, marketRegime: null, marketBigMoveKey: null });
  assert.equal(spEv?.category, 'spontaneous');
  assert.equal(spEv?.kind, 'speech');
  assert.equal(spEv?.durationMs, 4800);
  assert.equal(spEv?.passive, true);

  // Explicit onChat & onPoke are active interactive events (never passive)
  const chatEv = mind.onChat('whale', true, null);
  assert.equal(chatEv.category, 'spontaneous');
  assert.equal(chatEv.passive, undefined);
  assert.ok(chatEv.quip.length > 0 && chatEv.quip.length <= 64);
  const pokeEv = mind.onPoke('whale', true, 1, 'head');
  assert.equal(pokeEv.passive, undefined);

  // highCtxArmed stays bounded <= 64 entries across many unique conversations
  for (let i = 0; i < 80; i += 1) {
    now += 1000;
    mind.onTelemetryTick({ ...base, conversationId: `conv-ctx-${i}`, ctxPct: 95, marketRegime: null, marketBigMoveKey: null });
  }
  assert.ok(mind.highCtxArmed.size <= 64, `highCtxArmed should stay <=64, got ${mind.highCtxArmed.size}`);

  // Zen mode stays silent even on big market moves
  now += 500_000;
  const zenMkt = mind.onTelemetryTick({ ...base, scene: 'zen', marketRegime: 'marketUp', marketBigMoveKey: '000001.SS:marketUp' });
  assert.equal(zenMkt, null);

  // Streak (3 completions) -> dance, rapid coding flow (5 tools) -> codingFlow
  const mind2 = new PetMind({ nowMs: () => now, rng: makeLcg(7) });
  for (let i = 1; i <= 3; i++) {
    now += 10_000;
    const ev = mind2.onHook({
      character: 'pup', isZh: false, scene: 'studio', conversationId: `s-${i}`,
      hookEventName: 'Stop', prevMood: 'working', nextMood: 'happy', toolName: '', isDoneStop: true, tps: 50,
    });
    if (i === 3) {
      assert.equal(ev?.category, 'streak');
      assert.equal(ev?.kind, 'dance');
    }
  }
  let flowEv = null;
  for (let i = 0; i < 5; i++) {
    now += 1000;
    flowEv = mind2.onHook({
      character: 'pup', isZh: false, scene: 'studio', conversationId: 'flow',
      hookEventName: 'PreToolUse', prevMood: 'working', nextMood: 'working', toolName: 'apply_edits', isDoneStop: false, tps: null,
    });
  }
  assert.equal(flowEv?.category, 'codingFlow');
});

test('v2.1.0 PetMind: TARS 5-tier humor, FlowCadence + PreInvocation hop, Edge Peek urgent >=20s, Rocky auto-bump, Cameos & Golden hydration', () => {
  // 1. TARS 5-tier humor modulation produces distinct EN/ZH personality lines per tier
  const tiers = [0, 60, 75, 90, 100];
  for (const isZh of [false, true]) {
    const firstLines = tiers.map((pct) => getPetQuipPool('tars', 'done', isZh, pct)[0]);
    assert.equal(new Set(firstLines).size, 5, `TARS done quips must differ across all 5 tiers (${isZh ? 'zh' : 'en'})`);
    for (const pct of tiers) {
      for (const cat of ['done', 'error', 'poke1', 'spontaneous']) {
        const pool = getPetQuipPool('tars', cat, isZh, pct);
        assert.ok(pool.length >= 2 && pool.every((l) => l.length > 0 && l.length <= 64));
      }
    }
  }

  // 2. FlowCadenceTracker 2s sliding window scales from calm -> steady -> flow
  const tracker = new FlowCadenceTracker(2000);
  const s1 = tracker.record(10_000);
  assert.equal(s1.tier, 'calm');
  for (let i = 1; i <= 5; i++) tracker.record(10_000 + i * 220);
  const sFlow = tracker.record(11_300);
  assert.equal(sFlow.tier, 'flow');
  assert.ok(sFlow.cadence >= 5);

  // 3. PreInvocation triggers Enter-hop, long-task (>=20s) done sets urgent=true + taskDurationSec
  let now = new Date('2026-12-25T14:00:00').getTime();
  const mind = new PetMind({ nowMs: () => now, rng: makeLcg(11) });
  const hopEv = mind.onHook({
    character: 'rocky', isZh: false, scene: 'studio', conversationId: 'long-1',
    hookEventName: 'PreInvocation', prevMood: 'idle', nextMood: 'working', toolName: '', isDoneStop: false, tps: null,
  });
  assert.equal(hopEv?.hop, true);
  assert.equal(hopEv?.quip, '');
  now += 25_000;
  const doneEv = mind.onHook({
    character: 'rocky', isZh: false, scene: 'studio', conversationId: 'long-1',
    hookEventName: 'Stop', prevMood: 'working', nextMood: 'happy', toolName: '', isDoneStop: true, tps: 80,
  });
  assert.equal(doneEv?.urgent, true);
  assert.ok((doneEv?.taskDurationSec ?? 0) >= 25);

  // 4. Rocky auto-offers fistBump challenge on errorRecovery & 3-streak
  now += 5000;
  const errEv = mind.onHook({
    character: 'rocky', isZh: false, scene: 'studio', conversationId: 'r-err',
    hookEventName: 'PostToolUse', prevMood: 'working', nextMood: 'error', toolName: 'run_command', isDoneStop: false, tps: null,
  });
  assert.equal(errEv?.urgent, true);
  now += 5000;
  const recEv = mind.onHook({
    character: 'rocky', isZh: false, scene: 'studio', conversationId: 'r-err',
    hookEventName: 'Stop', prevMood: 'error', nextMood: 'happy', toolName: '', isDoneStop: true, tps: 50,
  });
  assert.equal(recEv?.challenge, 'fistBump');
  assert.equal(recEv?.foley, 'bumpOffer');

  // 5. Golden 50-minute hydration check-in & daily focus milestone Friend Cameo ('duo' / 'case')
  const gMind = new PetMind({ nowMs: () => now, rng: makeLcg(5) });
  const hydEv = gMind.onTelemetryTick({
    character: 'golden', isZh: true, scene: 'studio', visible: true, conversationId: 'g1',
    mood: 'idle', tps: null, ctxPct: 20, quota5hRemaining: 0.9, activeSubagents: 0, todayFocusMinutes: 50, dailyGoalMinutes: 90,
  });
  assert.equal(hydEv?.category, 'hydration');
  assert.equal(hydEv?.foley, 'hydration');

  const tMind = new PetMind({ nowMs: () => now, rng: makeLcg(5) });
  const cameoEv = tMind.onTelemetryTick({
    character: 'tars', isZh: false, scene: 'studio', visible: true, conversationId: 't1',
    mood: 'idle', tps: null, ctxPct: 20, quota5hRemaining: 0.9, activeSubagents: 0, todayFocusMinutes: 60, dailyGoalMinutes: 60, humorPct: 100,
  });
  assert.equal(cameoEv?.category, 'focusMilestone');
  assert.equal(cameoEv?.cameo, 'case');
  assert.equal(cameoEv?.foley, 'cameo');
});
