import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir, ROOT } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [protocol, store, telemetry, cli] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('telemetry'),
  loadWorkspaceModule('cli'),
]);
const petSyncMod = await loadWorkspaceModule('daemon', 'desktop-pet-sync');
const petHelpersMod = await loadWorkspaceModule('daemon', 'desktop-pet-helpers');
const petActionMod = await loadWorkspaceModule('daemon', 'pet-action-summary');
const petMindMod = await loadWorkspaceModule('daemon', 'pet-mind');
const snapSectionsMod = await loadWorkspaceModule('daemon', 'snapshot-sections');
const hookMod = await loadWorkspaceModule('daemon', 'hook-receiver');

describe('v2.4.0 P0: Desktop Companion Universal Rig, Temperament & Actionable Task Bubbles', () => {
  it('validates desktopPet.temperament schema defaults, action patches, and CLI --temperament flag', async (t) => {
    const parsed = protocol.OasisConfigSchema.parse({});
    const created = protocol.createDefaultOasisConfig('studio');
    assert.equal(parsed.desktopPet.temperament, 'calm');
    assert.equal(created.desktopPet.temperament, 'calm');

    const patch = petHelpersMod.parsePetConfigActionPatch(
      petHelpersMod.PetActionEventSchema.parse({ event: 'pet.action', action: 'setTemperament', temperament: 'quiet' }),
    );
    assert.deepEqual(patch, { temperament: 'quiet' });

    const tmp = makeTempDir('oasis-v24-cli-');
    t.after(() => rmTempDir(tmp));
    let out = '';
    const code = await cli.cmdPet(['--temperament', 'playful'], new Set(['--json']), {
      env: { ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') },
      stdout: (s) => { out += s; },
      stderr: () => {},
    });
    assert.equal(code, 0);
    const json = JSON.parse(out);
    assert.equal(json.ok, true);
    assert.equal(json.desktopPet.temperament, 'playful');
  });

  it('formats concise bilingual actionable summaries (<= 64 chars) for waiting, error, and long done tasks', () => {
    assert.equal(petActionMod.formatShortDurationSec(24), '24s');
    assert.equal(petActionMod.formatShortDurationSec(135), '2m 15s');
    assert.equal(petActionMod.formatShortDurationSec(3660), '1h 1m');

    const waitZh = petActionMod.formatPetActionSummary({ kind: 'waiting', isZh: true, toolName: 'mcp_git_push_changes' });
    assert.ok(waitZh.startsWith('⏳ 等待确认 · '));
    assert.ok(waitZh.includes('push_changes'));
    assert.ok(waitZh.length <= 64);

    const errEn = petActionMod.formatPetActionSummary({
      kind: 'error', isZh: false, errorText: 'TypeError: Cannot read properties of undefined (reading foo) at very long stack frame',
    });
    assert.ok(errEn.startsWith('⚠ Error · '));
    assert.ok(errEn.length <= 64);

    const doneZh = petActionMod.formatPetActionSummary({
      kind: 'done', isZh: true, sessionTitle: '重构 Metal 伴侣渲染管线', taskDurationSec: 42,
    });
    assert.ok(doneZh.startsWith('✓ 完成 · '));
    assert.ok(doneZh.includes('(42s)'));
    assert.ok(doneZh.length <= 64);
  });

  it('suppresses passive spontaneous & tool banter in quiet temperament while keeping urgent alerts and conversationId pinning', (t) => {
    let clock = 1_770_000_000_000;
    const mind = new petMindMod.PetMind({ nowMs: () => clock, rng: () => 0.1 });
    // Tool banter suppressed in quiet mode
    const toolEv = mind.onHook({
      character: 'joi', temperament: 'quiet', isZh: true, scene: 'studio', conversationId: 'conv-q1',
      hookEventName: 'PreToolUse', prevMood: 'idle', nextMood: 'working', toolName: 'run_command', isDoneStop: false, tps: null,
    });
    assert.equal(toolEv, null);
    // Spontaneous chatter suppressed in quiet mode even after long idle
    clock += 120_000;
    const tickEv = mind.onTelemetryTick({
      character: 'joi', temperament: 'quiet', isZh: true, scene: 'studio', visible: true,
      conversationId: 'conv-q1', mood: 'idle', tps: null, ctxPct: 20, quota5hRemaining: 0.8,
      activeSubagents: 0, todayFocusMinutes: 10, dailyGoalMinutes: 120,
    });
    assert.equal(tickEv, null);
    // Urgent waiting alert still fires in quiet mode
    const waitEv = mind.onHook({
      character: 'joi', temperament: 'quiet', isZh: true, scene: 'studio', conversationId: 'conv-q1',
      hookEventName: 'Notification', prevMood: 'working', nextMood: 'waiting', toolName: 'git_push', isDoneStop: false, tps: null,
    });
    assert.ok(waitEv?.urgent);

    // End-to-end desktop-pet-sync: pins conversationId + structured summary on urgent waiting/error
    const tmp = makeTempDir('oasis-v24-sync-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths({ ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    const settings = new store.SettingsStore(paths);
    settings.updateConfig({ desktopPet: { enabled: true, character: 'joi', style: 'sync', temperament: 'quiet' } });
    const rulesEngine = new store.RulesEngine();
    const hookReceiver = new hookMod.HookReceiver({ paths, db, settings, rulesEngine });
    t.after(() => { db.close(); });

    const sentUpdates = [];
    const sentEvents = [];
    const bridge = {
      isAvailable: () => true,
      isScreenMirrored: () => false,
      getState: () => ({ running: true }),
      setPetEnabled: () => {},
      sendPetUpdate: async (p) => { sentUpdates.push(p); return true; },
      sendPetEvent: async (e) => { sentEvents.push(e); return true; },
      playNotes: () => {},
      hidePet: () => {},
    };
    const sync = petSyncMod.createDesktopPetSync({
      settings, db, paths, audioBridge: bridge, hookReceiver,
      getHostAppearance: () => ({ isDark: true, vars: {}, lang: 'zh-CN' }),
    });
    t.after(() => sync.close());

    sync.sync('settings');
    assert.equal(sentUpdates.at(-1)?.temperament, 'quiet');
    sync.onHookEvent({
      envelope: { hookEventName: 'Notification', conversationId: 'conv-bg-42', toolName: 'git_push' },
      session: {
        conversationId: 'conv-bg-42', source: 'app', model: 'gemini', orbMode: 'breathing',
        stepCount: 3, lastToolName: 'git_push', lastError: null, updatedAt: Date.now(),
      },
      actions: [],
    });
    const urgent = sentEvents.find((e) => e.kind === 'waiting');
    assert.ok(urgent, 'expected waiting event');
    assert.equal(urgent.urgent, true);
    assert.equal(urgent.conversationId, 'conv-bg-42');
    assert.ok(urgent.quip.includes('⏳ 等待确认'), `unexpected quip: ${urgent.quip}`);
  });

  it('verifies Swift physics split, universal non-hero fallback rig, mood rim, and session-pinned pill click', () => {
    const physicsSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetPhysics.swift'), 'utf8');
    const interactionsSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetInteractions.swift'), 'utf8');
    const buildSh = fs.readFileSync(path.join(ROOT, 'native/audio-macos/build.sh'), 'utf8');
    const metalSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetMetal.swift'), 'utf8')
      + '\n' + fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetShaders.swift'), 'utf8');
    const canvasSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetCanvas.swift'), 'utf8');
    const petSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPet.swift'), 'utf8');
    const modelSrc = fs.readFileSync(path.join(ROOT, 'native/audio-macos/OasisDesktopPetModel.swift'), 'utf8');

    assert.ok(physicsSrc.split('\n').length <= 750, `OasisDesktopPetPhysics.swift should stay <= 750 LOC after split`);
    assert.ok(interactionsSrc.includes('enum PetPhysicsQuips'));
    assert.ok(buildSh.includes('OasisDesktopPetInteractions.swift'));
    assert.ok(metalSrc.includes('joiFallback') && metalSrc.includes('tailMask') && metalSrc.includes('groundPin'));
    assert.ok(canvasSrc.includes('joiMoodRim') && canvasSrc.includes('rockyWorking'));
    assert.ok(petSrc.includes('activeBubbleConversationId') && modelSrc.includes('menuSelectTemperament'));
  });
});

describe('v2.4.0 P1: Quota Burn-Rate ETA, Cache Advisor & Multi-Agent Mission Lanes', () => {
  it('computes accurate burn-rate ETA, handles reset refills, and persists through OfficialQuotaService', async (t) => {
    const t0 = 1_770_000_000_000;
    // Insufficient samples or flat readings -> null
    assert.equal(telemetry.computeBurnRateEta([{ atMs: t0, fraction: 0.8 }], 0.8, t0 + 3_600_000, t0), null);
    assert.equal(telemetry.computeBurnRateEta([
      { atMs: t0, fraction: 0.8 }, { atMs: t0 + 60_000, fraction: 0.78 },
    ], 0.78, t0 + 3_600_000, t0 + 60_000), null);
    assert.equal(telemetry.computeBurnRateEta([
      { atMs: t0, fraction: 0.8 }, { atMs: t0 + 30 * 60_000, fraction: 0.8 },
    ], 0.8, t0 + 3_600_000, t0 + 30 * 60_000), null);

    // 10% burned in 30 min -> 20%/h, 40% remaining -> ETA 120m; reset in 3h (180m) -> willLastUntilReset = false
    const fast = telemetry.computeBurnRateEta([
      { atMs: t0, fraction: 0.50 },
      { atMs: t0 + 30 * 60_000, fraction: 0.40 },
    ], 0.40, t0 + 210 * 60_000, t0 + 30 * 60_000);
    assert.ok(fast);
    assert.equal(fast.burnPctPerHour, 20);
    assert.equal(fast.etaMinutes, 120);
    assert.equal(fast.willLastUntilReset, false);

    // Refill jump (+0.50) slices to active cycle and projects gentle burn lasting until reset
    const gentle = telemetry.computeBurnRateEta([
      { atMs: t0 - 60 * 60_000, fraction: 0.20 },
      { atMs: t0, fraction: 0.90 },
      { atMs: t0 + 30 * 60_000, fraction: 0.85 },
    ], 0.85, t0 + 180 * 60_000, t0 + 30 * 60_000);
    assert.ok(gentle);
    assert.equal(gentle.burnPctPerHour, 10);
    assert.equal(gentle.etaMinutes, 510);
    assert.equal(gentle.willLastUntilReset, true);

    // OfficialQuotaService + SQLite persistence + buildSnapshotQuota carry-through
    const tmp = makeTempDir('oasis-v24-burn-');
    t.after(() => rmTempDir(tmp));
    const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
    t.after(() => db.close());
    const tracker = new telemetry.QuotaBurnTracker(db);
    const resetIso = new Date(t0 + 180 * 60_000).toISOString();
    tracker.observeBucket({ accountEmail: '__official__', bucketId: '5h', window: '5h', remainingFraction: 0.65, resetTimeMs: t0 + 180 * 60_000, nowMs: t0 });
    const snap = {
      fetchedAt: t0 + 30 * 60_000,
      source: 'agy-cli',
      accountPlan: 'Pro',
      isInformational: false,
      summaryText: null,
      groups: [{
        id: 'gemini', label: 'Gemini',
        buckets: [{ id: '5h', label: '5h', window: '5h', remainingFraction: 0.55, usedFraction: 0.45, resetTime: resetIso }],
      }],
      primary5h: { id: '5h', label: '5h', window: '5h', remainingFraction: 0.55, usedFraction: 0.45, resetTime: resetIso },
      primary7d: null,
    };
    telemetry.annotateSnapshotBurnRates(snap, tracker, '__official__', t0 + 30 * 60_000);
    assert.equal(snap.primary5h.burnPctPerHour, 20);
    assert.equal(snap.primary5h.etaMinutes, 165);
    assert.equal(snap.primary5h.willLastUntilReset, true);

    const cfg = protocol.createDefaultOasisConfig('studio');
    const studioQuota = snapSectionsMod.buildSnapshotQuota(cfg, true, snap);
    assert.equal(studioQuota.fiveHourBurn?.burnPctPerHour, 20);
    assert.equal(studioQuota.buckets[0]?.burnPctPerHour, 20);
  });

  it('analyzes workspace cache/context advisories, top-3 sessions, and multi-agent mission lanes', async () => {
    const studio = await loadStudio();
    const snap = studio.createDefaultSnapshot();
    snap.sessions = [
      {
        conversationId: 'c-hot', title: 'Large refactor', source: 'app', model: 'gemini-3-pro',
        orbState: 'waiting', stepCount: 24, ctxPercent: 91, tokensTotal: 420_000, costUsd: 3.4, updatedAt: Date.now(),
        subagents: [{ id: 'sub-1', label: 'Codebase Audit', kind: 'internal', status: 'running', stepCount: 5 }],
      },
      {
        conversationId: 'c-churn', title: 'Cache churn session', source: 'cli', model: 'claude-sonnet',
        orbState: 'working', stepCount: 10, ctxPercent: 52, tokensTotal: 180_000, costUsd: 1.2, updatedAt: Date.now(),
        subagents: [{ id: 'sub-2', label: 'Docs Check', kind: 'internal', status: 'done', stepCount: 2 }],
      },
    ];
    snap.requests = [
      { id: 'r1', conversationId: 'c-churn', ts: Date.now() - 2000, source: 'cli', model: 'claude', inputTokens: 10_000, cacheReadTokens: 100, outputTokens: 500, tps: 45, ttftMs: 500, costUsd: 0.4, anomalies: ['cache-drop'] },
      { id: 'r2', conversationId: 'c-churn', ts: Date.now() - 1000, source: 'cli', model: 'gemini', inputTokens: 12_000, cacheReadTokens: 0, outputTokens: 600, tps: 60, ttftMs: 400, costUsd: 0.5, anomalies: ['model-switch', 'cache-drop'] },
    ];
    snap.externalWorkers = [
      { id: 'w-codex', target: 'Codex Reviewer', kind: 'codex', available: true, activeCount: 1, status: 'running' },
      { id: 'w-err', target: 'Claude Build', kind: 'claude', available: true, activeCount: 0, status: 'error', error: 'timeout' },
    ];

    const eff = studio.analyzeWorkspaceEfficiency(snap);
    assert.equal(eff.advisories.length, 2);
    assert.equal(eff.advisories[0].conversationId, 'c-hot');
    assert.equal(eff.advisories[0].severity, 'critical');
    assert.equal(eff.advisories[0].actionHint, '/compact');
    assert.equal(eff.advisories[1].conversationId, 'c-churn');
    assert.equal(eff.advisories[1].actionHint, 'branch-session');
    assert.equal(eff.topSessions.length, 2);
    assert.equal(eff.topSessions[0].conversationId, 'c-hot');

    const lanes = studio.buildMissionLanes(snap);
    assert.equal(lanes.shouldShow, true);
    assert.equal(lanes.attention.length, 2); // c-hot waiting + w-err error
    assert.equal(lanes.running.length, 3);   // c-churn + sub-1 + w-codex
    assert.equal(lanes.recentDone.length, 1); // sub-2

    snap.sessions = Array.from({ length: 12 }, (_, i) => ({
      ...snap.sessions[0], conversationId: 'busy-' + i, subagents: [],
    }));
    snap.requests = [];
    snap.externalWorkers = [];
    assert.equal(studio.buildMissionLanes(snap).attention.length, 12, 'count before limiting the displayed rows');
    assert.equal(studio.analyzeWorkspaceEfficiency(snap).advisories.length, 12);
    snap.sessions = [];
    snap.externalWorkers = [{ id: 'w', kind: 'codex', status: 'idle', activeCount: 0 }];
    assert.equal(studio.buildMissionLanes(snap).shouldShow, false);
  });
});

describe('v2.4.0 P2: Studio Sidebar IA Convergence & Quick Controls Enrichment', () => {
  it('renders collapsible Tools & Connections groups while preserving all 13 destinations and rendering burn ETA + advisor', async (t) => {
    const studio = await loadStudio();
    const cleanup = installDocument();
    const root = new TestElement('div');
    t.after(() => { studio.render(null, root); cleanup(); });
    const snap = studio.createDefaultSnapshot();
    snap.language = 'zh-CN';
    snap.desktopPet.enabled = true;
    snap.desktopPet.temperament = 'quiet';
    snap.quota = {
      accountLabel: 'Pro', planKind: 'consumer',
      fiveHourRemaining: 0.42, sevenDayRemaining: 0.72, sevenDayPaceExpected: 0.65,
      fiveHourBurn: { burnPctPerHour: 18.5, etaMinutes: 136, willLastUntilReset: false },
      sevenDayBurn: { burnPctPerHour: 1.2, etaMinutes: 3600, willLastUntilReset: true },
      buckets: [{ id: '5h', group: 'Gemini', window: '5h', remainingFraction: 0.42, resetTime: new Date(Date.now() + 240 * 60_000).toISOString() }],
      updatedAt: Date.now(),
    };
    snap.sessions = [{
      conversationId: 'c-1', title: 'High ctx', source: 'app', model: 'gemini',
      orbState: 'working', stepCount: 8, ctxPercent: 86, tokensTotal: 200_000, costUsd: 1.5, updatedAt: Date.now(), subagents: [],
    }];
    const noopTransport = {
      getSnapshot: async () => snap, setScene: async () => {}, setMuted: async () => {}, setVoice: async () => {},
      setCurrency: async () => {}, setLanguage: async () => {}, setHudShowCache: async () => {}, setHudShowExportMd: async () => {},
      setHudShowCompactButton: async () => {}, getDiagnostics: async () => ({ events: [] }), setSensory: async () => {},
      updateSettings: async () => {}, pushWorkspaces: async () => {}, refreshQuota: async () => ({ ok: true }),
      refreshMarket: async () => ({ ok: true }), callRpc: async () => ({ ok: false }),
    };

    studio.render(
      studio.h(studio.OasisApp, { layoutMode: 'full', initialSection: 'live', transport: noopTransport, externalSnapshot: snap }),
      root,
    );

    const html = root.textContent;
    assert.ok(html.includes('-18.5%/h'), 'QuotaCard should display 5h burn rate');
    const lanes = root.all((el) => el.attributes.get('class') === 'oasis-lane-col');
    assert.deepEqual(lanes.map((el) => el.attributes.get('data-tone')), ['warn', 'accent', 'ok']);
    assert.equal(root.all((el) => el.attributes.get('class') === 'oasis-advisor-banner').length, 0, 'CompanionTab Overview must not render .oasis-advisor-banner');
    assert.equal(Boolean(root.by('data-action', '/compact')), false, 'CompanionTab Overview must not render banner /compact action');
    assert.equal(Boolean(root.by('class', 'oasis-advisor-target oasis-truncate')), false, 'CompanionTab Overview must not render banner target');

    const usageRoot = new TestElement('div');
    try {
      studio.render(
        studio.h(studio.OasisApp, { layoutMode: 'full', initialSection: 'stats', transport: noopTransport, externalSnapshot: snap }),
        usageRoot,
      );
      const advisorCards = usageRoot.all((el) => el.attributes.get('class') === 'oasis-card oasis-advisor-card');
      assert.equal(advisorCards.length, 1, 'Usage tab still renders CacheAdvisorCard');
      assert.ok(advisorCards[0].textContent.includes('High ctx') && advisorCards[0].textContent.includes('/compact'), 'Usage CacheAdvisorCard renders advisory row and /compact button');
      assert.equal(usageRoot.all((el) => el.attributes.get('class') === 'oasis-card oasis-top-sessions').length, 1, 'Usage tab still renders Top sessions');
    } finally {
      studio.render(null, usageRoot);
    }

    // Source-level hygiene: no leftover CacheAdvisorBanner symbols, dead styles, or orphan inspectSession copy
    const companionSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/CompanionTab.tsx'), 'utf8');
    const cardSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/CacheAdvisorCard.tsx'), 'utf8');
    const labelsSrc = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/components/v24-labels.ts'), 'utf8');
    const stylesV24 = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/styles-v24.ts'), 'utf8');
    const styles = fs.readFileSync(path.join(ROOT, 'packages/studio-ui/src/styles.ts'), 'utf8');
    assert.equal(companionSrc.includes('CacheAdvisorBanner'), false);
    assert.equal(cardSrc.includes('CacheAdvisorBanner'), false);
    assert.equal(labelsSrc.includes('inspectSession'), false);
    for (const deadSel of ['.oasis-advisor-banner', '.oasis-advisor-dot', '.oasis-advisor-message', '.oasis-advisor-target', '.oasis-advisor-cmd']) {
      assert.equal(stylesV24.includes(deadSel), false, `removed dead banner CSS ${deadSel}`);
    }
    assert.equal(styles.includes('.oasis-advisor-banner'), false);
    assert.ok(stylesV24.includes('.oasis-advisor-card') && stylesV24.includes('.oasis-top-row'));

    const navGroups = root.all((el) => el.attributes.get('class') === 'oasis-nav-group');
    assert.equal(navGroups.length, 2, 'Tools and Connections should render as collapsible groups');
    assert.equal(navGroups.every((g) => g.attributes.get('data-open') === 'false'), true, 'Collapsed by default when on Overview');
    const pageBtns = root.all((el) => el.tagName === 'button' && el.attributes.has('data-page'));
    const pages = new Set(pageBtns.map((b) => b.attributes.get('data-page')));
    for (const expected of ['live', 'stats', 'atelier', 'stage', 'general', 'health', 'proxy', 'accounts', 'packs', 'rules']) {
      assert.ok(pages.has(expected), `missing destination ${expected}`);
    }
  });

  it('verifies Alt+Shift+O Quick Controls utility chips and inline quota burn-rate formatting without Zod imports', () => {
    const quickSrc = fs.readFileSync(path.join(ROOT, 'packages/stage-ui/src/modules/scene-popover-quick.tsx'), 'utf8');
    const telSrc = fs.readFileSync(path.join(ROOT, 'packages/stage-ui/src/modules/scene-popover-telemetry.tsx'), 'utf8');
    assert.ok(quickSrc.includes('@agy-oasis/protocol/browser'));
    assert.ok(quickSrc.includes('data-utility="hostTheme"'));
    assert.ok(quickSrc.includes('data-utility="temperament"'));
    assert.ok(quickSrc.includes('data-utility="proxy"'));
    assert.ok(telSrc.includes('formatCompactBurn') && telSrc.includes('oasis-qburn'));
  });
});
