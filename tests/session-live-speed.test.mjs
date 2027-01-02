import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadWorkspaceModule } from './_helpers.mjs';

const ROOT = process.cwd();

function mkSummary(id, overrides = {}) {
  return {
    conversationId: id,
    title: id,
    stepCount: 4,
    lastModifiedTime: '',
    lastModifiedTimeMs: 1_000_000,
    status: 'IDLE',
    source: 'app',
    agentName: '',
    parentConversationId: '',
    nestingDepth: 0,
    notFullyIdle: false,
    killed: false,
    appDataDir: '/tmp',
    ...overrides,
  };
}

function mkAgg(id, overrides = {}) {
  return {
    conversationId: id,
    source: 'app',
    sourceLabel: 'App',
    dataDir: '/tmp',
    dbPath: `/tmp/${id}.db`,
    mtimeMs: 1_000_000,
    createdAtMs: 990_000,
    title: id,
    workspaceName: 'ws',
    workspacePath: '/ws',
    model: 'gemini-neon',
    requestCount: 3,
    inputTokens: 1000,
    cacheReadTokens: 8000,
    outputTokens: 600,
    costUsd: 0.01,
    cacheHitRate: 0.88,
    avgDecodeTps: 150,
    latestDecodeTps: 180,
    latestEventMs: 1_000_000,
    avgTtftMs: 420,
    ctxPercent: 25,
    usedTokens: 12000,
    maxTokens: 1000000,
    context: { systemTokens: 0, rulesTokens: 0, skillsTokens: 0, historyTokens: 0, toolsTokens: 0, attachmentsTokens: 0, totalTokens: 12000, maxTokens: 1000000, usagePct: 25, compactionCount: 0, lastCompactionAt: null, reconciled: false },
    compactionCount: 0,
    isSubagent: false,
    lastError: null,
    ...overrides,
  };
}

test('pure-memory resolveSessionLiveSpeed aggregates active subagents without double-counting paused parent or history', async () => {
  const { resolveSessionLiveSpeed } = await loadWorkspaceModule('daemon', 'session-speed');
  const now = 1_010_000;

  // 1. Parent paused waiting for subagents (IDLE + notFullyIdle, Stop hook) while 3 subagents run + 2 historical done + 1 waiting
  const summaries = new Map([
    ['parent', mkSummary('parent', { status: 'CASCADE_RUN_STATUS_IDLE', notFullyIdle: true, lastModifiedTimeMs: now - 4000 })],
    ['sa-1', mkSummary('sa-1', { parentConversationId: 'parent', status: 'CASCADE_RUN_STATUS_RUNNING', lastModifiedTimeMs: now - 2000 })],
    ['sa-2', mkSummary('sa-2', { parentConversationId: 'parent', status: 'CASCADE_RUN_STATUS_RUNNING', lastModifiedTimeMs: now - 1500 })],
    ['sa-3', mkSummary('sa-3', { parentConversationId: 'parent', status: 'CASCADE_RUN_STATUS_RUNNING', lastModifiedTimeMs: now - 1000 })],
    ['sa-done', mkSummary('sa-done', { parentConversationId: 'parent', status: 'CASCADE_RUN_STATUS_IDLE', lastModifiedTimeMs: now - 3000 })],
    ['sa-wait', mkSummary('sa-wait', { parentConversationId: 'parent', status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER', lastModifiedTimeMs: now - 2000 })],
    ['sa-stale', mkSummary('sa-stale', { parentConversationId: 'parent', status: 'CASCADE_RUN_STATUS_RUNNING', lastModifiedTimeMs: now - 10 * 60_000 })],
    ['other-conv', mkSummary('other-conv', { status: 'CASCADE_RUN_STATUS_RUNNING', lastModifiedTimeMs: now - 1000 })],
  ]);
  const liveSessions = [
    { conversationId: 'parent', source: 'app', model: 'm', orbMode: 'breathing', lastEventName: 'Stop', stepCount: 5, lastToolName: 'invoke_subagent', lastError: null, updatedAt: now - 3000 },
  ];
  const aggregated = [
    mkAgg('parent', { latestDecodeTps: 205, avgDecodeTps: 190, latestEventMs: now - 5000 }),
    mkAgg('sa-1', { isSubagent: true, latestDecodeTps: 185.4, avgDecodeTps: 170, latestEventMs: now - 2000 }),
    mkAgg('sa-2', { isSubagent: true, latestDecodeTps: 214.6, avgDecodeTps: 200, latestEventMs: now - 1500 }),
    mkAgg('sa-3', { isSubagent: true, latestDecodeTps: 160, avgDecodeTps: 150, latestEventMs: now - 1000 }),
    mkAgg('sa-done', { isSubagent: true, latestDecodeTps: 300, avgDecodeTps: 300, latestEventMs: now - 3000 }),
    mkAgg('sa-wait', { isSubagent: true, latestDecodeTps: 250, avgDecodeTps: 250, latestEventMs: now - 2000 }),
    mkAgg('sa-stale', { isSubagent: true, latestDecodeTps: 220, avgDecodeTps: 220, latestEventMs: now - 10 * 60_000, mtimeMs: now - 10 * 60_000 }),
    mkAgg('other-conv', { latestDecodeTps: 400, latestEventMs: now - 1000 }),
  ];

  const subOnly = resolveSessionLiveSpeed({
    activeId: 'parent',
    activeConv: { conversationId: 'parent', isActive: true, isWaitingUser: false, avgDecodeTps: 190 },
    parentLatestTps: 205,
    summaries,
    liveSessions,
    aggregated,
    nowMs: now,
  });
  assert.deepEqual(subOnly, {
    totalTps: 560,
    mainTps: 0,
    subagentTps: 560,
    activeSubagentStreams: 3,
    runningSubagents: 3, // sa-stale (>5m) is excluded from both runningSubagents and stream sum
    mainRunning: false,
  });

  // 2. Parent actively streaming concurrently with subagents -> sums parent + active subagents
  const concurrent = resolveSessionLiveSpeed({
    activeId: 'parent',
    activeConv: { conversationId: 'parent', isActive: true, isWaitingUser: false, avgDecodeTps: 190 },
    parentLatestTps: 205,
    summaries: new Map([
      ...summaries,
      ['parent', mkSummary('parent', { status: 'CASCADE_RUN_STATUS_RUNNING', notFullyIdle: true, lastModifiedTimeMs: now - 1000 })],
    ]),
    liveSessions: [
      { conversationId: 'parent', source: 'app', model: 'm', orbMode: 'composing', lastEventName: 'PreInvocation', stepCount: 6, lastToolName: null, lastError: null, updatedAt: now - 500 },
    ],
    aggregated,
    nowMs: now,
  });
  assert.equal(concurrent.mainRunning, true);
  assert.equal(concurrent.mainTps, 205);
  assert.equal(concurrent.subagentTps, 560);
  assert.equal(concurrent.totalTps, 765);

  // 3. Nested tree: parent (paused) -> child (paused waiting on grandchild) -> grandchild (running) => zero double-count
  const nested = resolveSessionLiveSpeed({
    activeId: 'parent',
    parentLatestTps: 180,
    summaries: new Map([
      ['parent', mkSummary('parent', { status: 'IDLE', notFullyIdle: true, lastModifiedTimeMs: now - 5000 })],
      ['child', mkSummary('child', { parentConversationId: 'parent', status: 'IDLE', notFullyIdle: true, lastModifiedTimeMs: now - 3000 })],
      ['grandchild', mkSummary('grandchild', { parentConversationId: 'child', status: 'RUNNING', lastModifiedTimeMs: now - 1000 })],
    ]),
    aggregated: [
      mkAgg('child', { isSubagent: true, latestDecodeTps: 200, latestEventMs: now - 3000 }),
      mkAgg('grandchild', { isSubagent: true, latestDecodeTps: 245, latestEventMs: now - 1000 }),
    ],
    nowMs: now,
  });
  assert.equal(nested.activeSubagentStreams, 1);
  assert.equal(nested.totalTps, 245);
  assert.equal(nested.mainTps, 0);

  // 4. Warming-up subagents (no measured TPS yet) bridge smoothly to parent's latest TPS instead of dropping to 0
  const warming = resolveSessionLiveSpeed({
    activeId: 'parent',
    parentLatestTps: 192.5,
    summaries: new Map([
      ['parent', mkSummary('parent', { status: 'IDLE', notFullyIdle: true, lastModifiedTimeMs: now - 2000 })],
      ['sa-new', mkSummary('sa-new', { parentConversationId: 'parent', status: 'RUNNING', lastModifiedTimeMs: now - 500 })],
    ]),
    aggregated: [],
    nowMs: now,
  });
  assert.equal(warming.runningSubagents, 1);
  assert.equal(warming.activeSubagentStreams, 0);
  assert.equal(warming.totalTps, 192.5);

  // 5. All done (idle) returns parent's single-stream latest speed without summing historical subagents
  const idle = resolveSessionLiveSpeed({
    activeId: 'parent',
    parentLatestTps: 198,
    summaries: new Map([
      ['parent', mkSummary('parent', { status: 'IDLE', notFullyIdle: false, lastModifiedTimeMs: now - 1000 })],
      ['sa-done', mkSummary('sa-done', { parentConversationId: 'parent', status: 'IDLE', lastModifiedTimeMs: now - 2000 })],
    ]),
    aggregated,
    nowMs: now,
  });
  assert.equal(idle.activeSubagentStreams, 0);
  assert.equal(idle.totalTps, 198);
  assert.equal(idle.subagentTps, 0);

  // 6. Killed parent yields 0 running subagents
  const killed = resolveSessionLiveSpeed({
    activeId: 'parent',
    parentLatestTps: 150,
    summaries: new Map([
      ['parent', mkSummary('parent', { status: 'CANCELED', killed: true, lastModifiedTimeMs: now - 1000 })],
      ['sa-1', mkSummary('sa-1', { parentConversationId: 'parent', status: 'RUNNING', lastModifiedTimeMs: now - 500 })],
    ]),
    aggregated,
    nowMs: now,
  });
  assert.equal(killed.runningSubagents, 0);
  assert.equal(killed.totalTps, 150);

  // 7. Terminal-idle parent (notFullyIdle=false, newer than orphaned RUNNING child) suppresses zombie subagent
  const orphan = resolveSessionLiveSpeed({
    activeId: 'parent',
    parentLatestTps: 170,
    summaries: new Map([
      ['parent', mkSummary('parent', { status: 'CASCADE_RUN_STATUS_IDLE', notFullyIdle: false, lastModifiedTimeMs: now - 500 })],
      ['sa-1', mkSummary('sa-1', { parentConversationId: 'parent', status: 'CASCADE_RUN_STATUS_RUNNING', lastModifiedTimeMs: now - 2000 })],
    ]),
    aggregated,
    nowMs: now,
  });
  assert.equal(orphan.runningSubagents, 0);
  assert.equal(orphan.activeSubagentStreams, 0);
  assert.equal(orphan.totalTps, 170);

  // 8. Expired Stop hook (>5m) newer than stale RUNNING DB never resurrects stopped subagent
  const expiredStop = resolveSessionLiveSpeed({
    activeId: 'parent',
    parentLatestTps: 165,
    summaries: new Map([
      ['parent', mkSummary('parent', { status: 'IDLE', notFullyIdle: true, lastModifiedTimeMs: now - 400_000 })],
      ['sa-1', mkSummary('sa-1', { parentConversationId: 'parent', status: 'RUNNING', lastModifiedTimeMs: now - 390_000 })],
    ]),
    liveSessions: [
      { conversationId: 'sa-1', source: 'app', model: 'm', orbMode: 'idle', lastEventName: 'Stop', stepCount: 3, lastToolName: null, lastError: null, updatedAt: now - 380_000 },
    ],
    aggregated,
    nowMs: now,
  });
  assert.equal(expiredStop.runningSubagents, 0);
  assert.equal(expiredStop.activeSubagentStreams, 0);

  // 9. Sticky lastToolName='swarm_wait' only pauses parent during PreToolUse, NOT after PreInvocation resumes
  const stickyResume = resolveSessionLiveSpeed({
    activeId: 'parent',
    parentLatestTps: 205,
    summaries: new Map([
      ['parent', mkSummary('parent', { status: 'RUNNING', notFullyIdle: true, lastModifiedTimeMs: now - 1000 })],
      ['sa-1', mkSummary('sa-1', { parentConversationId: 'parent', status: 'RUNNING', lastModifiedTimeMs: now - 1000 })],
    ]),
    liveSessions: [
      { conversationId: 'parent', source: 'app', model: 'm', orbMode: 'solving', lastEventName: 'PreInvocation', stepCount: 8, lastToolName: 'swarm_wait', lastError: null, updatedAt: now - 500 },
    ],
    aggregated,
    nowMs: now,
  });
  assert.equal(stickyResume.mainRunning, true);
  assert.equal(stickyResume.totalTps, 390.4);
});

test('aggregator-helpers records latestDecodeTps/latestEventMs while ignoring auxiliary compaction events', async () => {
  const { buildConversationSummary } = await loadWorkspaceModule('telemetry', 'aggregator-helpers');
  const summary = buildConversationSummary({
    cid: 'conv-1',
    source: 'app',
    sourceLabel: 'App',
    dataDir: '/tmp',
    dbPath: '/tmp/conv-1.db',
    mtimeMs: 2_000_000,
    decoded: { generations: [], times: new Map(), latestCheckpoint: null, checkpointSteps: [], checkpointRequests: [], workspace: null, snapshotStamp: null },
    events: [
      { id: '1', conversationId: 'conv-1', source: 'app', sourceId: 'app', sourceLabel: 'App', accountEmail: '', projectName: '', projectPath: '', model: 'm', responseModel: '', responseModelFull: '', requestedModel: '', modelEnumName: '', modelEnum: null, apiProvider: null, serviceTier: '', role: 'planner', kind: '', stepIndex: 1, timestampMs: 1_990_000, inputTokens: 100, cacheReadTokens: 900, outputTokens: 200, thinkingTokens: 0, responseTokens: 200, ttftMs: 300, streamingMs: 1000, durationMs: 1300, tpsDurationMs: 1000, tps: 200, wholeTps: 153.8, tpsMode: 'stream', costUsd: 0.001, status: 'success', error: '', retries: 0, retryErrors: [] },
      { id: '2', conversationId: 'conv-1', source: 'app', sourceId: 'app', sourceLabel: 'App', accountEmail: '', projectName: '', projectPath: '', model: 'm', responseModel: '', responseModelFull: '', requestedModel: '', modelEnumName: '', modelEnum: null, apiProvider: null, serviceTier: '', role: 'planner', kind: '', stepIndex: 2, timestampMs: 1_995_000, inputTokens: 100, cacheReadTokens: 900, outputTokens: 320, thinkingTokens: 0, responseTokens: 320, ttftMs: 250, streamingMs: 1000, durationMs: 1250, tpsDurationMs: 1000, tps: 320, wholeTps: 256, tpsMode: 'stream', costUsd: 0.001, status: 'success', error: '', retries: 0, retryErrors: [] },
      { id: '3', conversationId: 'conv-1', source: 'app', sourceId: 'app', sourceLabel: 'App', accountEmail: '', projectName: '', projectPath: '', model: 'm', responseModel: '', responseModelFull: '', requestedModel: '', modelEnumName: '', modelEnum: null, apiProvider: null, serviceTier: '', role: 'compaction', kind: 'compaction', stepIndex: 3, timestampMs: 1_999_000, inputTokens: 100, cacheReadTokens: 0, outputTokens: 50, thinkingTokens: 0, responseTokens: 50, ttftMs: null, streamingMs: null, durationMs: 50, tpsDurationMs: 50, tps: 1000, wholeTps: 1000, tpsMode: 'whole', costUsd: 0, status: 'success', error: '', retries: 0, retryErrors: [] },
    ],
  });
  assert.equal(summary.latestDecodeTps, 320);
  assert.equal(summary.latestEventMs, 1_995_000);
});

test('HUD tooltip breakdown, Band telemetry >400t/s display cap, and non-terminal titlebar search icon', async () => {
  const { resolveHudSpeedDisplay } = await loadWorkspaceModule('stage-ui', 'modules/footer-hud-views');
  const { resolveStageBandTelemetry } = await loadWorkspaceModule('stage-ui', 'state-helpers');
  const { BandPhysics } = await loadWorkspaceModule('sensory-engine', 'band-physics');

  const t = (k) => (k === 'oasis.time.speedUnit' ? 't/s' : k === 'oasis.telemetry.speed' ? 'Decode Speed' : k);
  const subOnlyHud = resolveHudSpeedDisplay({
    activeConversation: { avgDecodeTps: 180 },
    speedHistory: [190],
    liveSpeed: { totalTps: 560, mainTps: 0, subagentTps: 560, activeSubagentStreams: 3, runningSubagents: 3, mainRunning: false },
  }, t);
  assert.equal(subOnlyHud.liveTps, 560);
  assert.equal(subOnlyHud.title, 'Decode Speed · 560.0 t/s (3 subagents)');

  const bothHud = resolveHudSpeedDisplay({
    activeConversation: { avgDecodeTps: 180 },
    speedHistory: [205],
    liveSpeed: { totalTps: 765, mainTps: 205, subagentTps: 560, activeSubagentStreams: 3, runningSubagents: 3, mainRunning: true },
  }, t);
  assert.equal(bothHud.liveTps, 765);
  assert.equal(bothHud.title, 'Decode Speed · 765.0 t/s (main 205.0 + 3 subagents 560.0)');

  // Band telemetry uses liveSpeed.totalTps when active and never leaks idle tab speed over another running tab
  const bandActive = resolveStageBandTelemetry({
    activeConversation: { conversationId: 'parent', isActive: true, avgDecodeTps: 180 },
    speedHistory: [205],
    liveSpeed: { totalTps: 640, mainTps: 0, subagentTps: 640, activeSubagentStreams: 3, runningSubagents: 3, mainRunning: false },
  });
  assert.equal(bandActive.activeWorkers, 4);
  assert.equal(bandActive.tokensPerSec, 640);

  const otherTabRunning = resolveStageBandTelemetry({
    telemetry: { conversations: [{ conversationId: 'other', isActive: true, avgDecodeTps: 88 }] },
    activeConversation: { conversationId: 'idle-tab', isActive: false, avgDecodeTps: 220 },
    speedHistory: [220],
    liveSpeed: { totalTps: 220, mainTps: 220, subagentTps: 0, activeSubagentStreams: 0, runningSubagents: 0, mainRunning: false },
  });
  assert.equal(otherTabRunning.tokensPerSec, 88);

  // BandPhysics preserves >400 t/s display while keeping tempoMul bounded <= 1.95
  const band = new BandPhysics();
  band.setAiWorking(true, 'working');
  band.setLiveTelemetry(4, 640, true);
  assert.equal(band.liveTps, 640);
  assert.ok(band.tempoMul <= 1.95, `tempoMul (${band.tempoMul}) must stay bounded <= 1.95`);
  band.step(28);
  assert.ok(band.tempoMul <= 1.95);

  // Titlebar Oasis command palette launcher uses search-sparkle icon instead of misleading terminal [>_] box
  const navSrc = readFileSync(join(ROOT, 'packages/stage-ui/src/modules/sidebar-nav.tsx'), 'utf8');
  assert.doesNotMatch(navSrc, /m5 6 2 2-2 2m4 0h2/, 'Titlebar command launcher must not render a terminal >_ glyph');
  assert.match(navSrc, /<circle cx="10\.2" cy="11\.2" r="6\.2"/, 'Titlebar command launcher should render Oasis search-sparkle icon');
});

test('hovering a running sidebar row preserves its visual state when host swaps spinner for action icons', async () => {
  const { createSidebarRowTracker, resolveSidebarRowState } = await loadWorkspaceModule('stage-ui', 'modules/sidebar-row-state');
  const mkRow = (title, initialSpin) => {
    const row = {
      textContent: title,
      hovered: false,
      spinning: initialSpin,
      matches(sel) {
        if (sel === ':hover') return this.hovered;
        return false;
      },
      closest() { return null; },
      querySelector(sel) {
        if (this.spinning && sel.includes('.animate-spin')) return { getAttribute: () => 'animate-spin', closest: () => null, parentElement: this };
        return null;
      },
      querySelectorAll(sel) { const one = this.querySelector(sel); return one ? [one] : []; },
      getAttribute() { return null; },
    };
    return row;
  };

  // Remote row (not in local sidebarStates): spinner visible -> hover hides spinner -> stays running -> mouseleave clears
  const tracker = createSidebarRowTracker();
  const remoteRow = mkRow('Oasis编程语言发展建议 daydream-cosmic-quasar', true);
  const emptyState = { config: {}, sidebarStates: {} };
  assert.equal(resolveSidebarRowState(remoteRow, 'remote-cid-1', emptyState, tracker, 1000), 'running');
  remoteRow.hovered = true;
  remoteRow.spinning = false;
  assert.equal(resolveSidebarRowState(remoteRow, 'remote-cid-1', emptyState, tracker, 2000), 'running');
  remoteRow.hovered = false;
  assert.equal(resolveSidebarRowState(remoteRow, 'remote-cid-1', emptyState, tracker, 3000), 'idle');

  // Local row (in sidebarStates): hover hides spinner -> must NOT poison domStoppedAt; unhover with real stop clears
  const localRow = mkRow('Local Working Session', true);
  const localState = { config: {}, sidebarStates: { 'local-1': { state: 'running', updatedAt: 900 } } };
  assert.equal(resolveSidebarRowState(localRow, 'local-1', localState, tracker, 1000), 'running');
  localRow.hovered = true;
  localRow.spinning = false;
  assert.equal(resolveSidebarRowState(localRow, 'local-1', localState, tracker, 2000), 'running');
  assert.equal(tracker.domStoppedAt.has('local-1'), false, 'hover must not record synthetic stop timestamp');
  localRow.hovered = false;
  assert.equal(resolveSidebarRowState(localRow, 'local-1', localState, tracker, 3000), 'idle');
});
