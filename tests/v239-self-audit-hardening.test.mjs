import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [
  stageUi,
  roOpen,
  stageInjector,
  cdpReload,
  mcpCard,
  petQuipsMicro,
] = await Promise.all([
  loadWorkspaceModule('stage-ui'),
  loadWorkspaceModule('telemetry', 'ro-sqlite-open'),
  loadWorkspaceModule('daemon', 'stage-injector'),
  loadWorkspaceModule('host-bridge', 'cdp-reload'),
  loadWorkspaceModule('daemon', 'mcp-app-card'),
  loadWorkspaceModule('studio-ui', 'components/pet-quips-micro-studio'),
]);

describe('v2.39.0 deep self-audit hardening & screenshot bug fixes', () => {
  it('anchors Perimeter Ring to real composer card (never queued-messages-card), lifts top deck, fixes 0px radius & preserves instrument orb over band', () => {
    const stylesSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/composer-stage-styles.ts'), 'utf8');
    assert.match(stylesSrc, /\.oasis-shadow-root\{width:100%;height:100%\}/);
    assert.match(stylesSrc, /--oasis-deck-lift/);
    assert.equal(stylesSrc.includes('[data-yielded="1"] .oasis-ring-wrap'), false, 'yielding top deck must not dim composer ring');

    const stageSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/composer-stage.tsx'), 'utf8');
    assert.match(stageSrc, /borderTopRightRadius/);
    assert.match(stageSrc, /findComposerTopStackCard/);
    assert.equal(stageSrc.includes("entityMode === 'instrument' && tallStage"), false, 'instrument orb/dot-matrix must never be suppressed on tall stages');

    const anchorSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/anchor-registry.ts'), 'utf8');
    assert.equal(anchorSrc.includes("view.querySelectorAll('[data-cascade-id]')"), false, 'must never blindly grab subagent [data-cascade-id]');

    const fiberSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/host-fiber.ts'), 'utf8');
    assert.match(fiberSrc, /findHostOverviewProvider\(doc\)\?\.cascadeId/);
  });

  it('supports APFS CoW / immutable fallback for >maxStageBytes SQLite DBs and guards stageToken eviction + CDP eval success', async (t) => {
    const tmp = makeTempDir('oasis-v239-ro-cow');
    t.after(() => rmTempDir(tmp));
    const storeMod = await loadWorkspaceModule('store');
    const dbPath = path.join(tmp, 'large.db');
    const db = storeMod.openSqliteDatabase(dbPath);
    db.exec("PRAGMA journal_mode=WAL; CREATE TABLE kv(k TEXT PRIMARY KEY, v TEXT); INSERT INTO kv VALUES ('a', 'hello'); PRAGMA wal_checkpoint(TRUNCATE);");
    // Force a non-empty WAL sidecar alongside the checkpointed main DB
    db.exec("INSERT INTO kv VALUES ('b', 'world');");
    const hasUri = db.prepare("SELECT sqlite_compileoption_used('USE_URI') AS enabled").get()?.enabled === 1;
    try {
      // Tiny per-DB cap (1024 bytes) smaller than the DB file must succeed via APFS CoW / immutable URI when supported,
      // or cleanly enforce STAGE_BUDGET_EXCEEDED on non-reflink filesystems without SQLITE_USE_URI (e.g. Node 22 ext4/NTFS).
      let opened = null;
      try {
        opened = roOpen.openStrictZeroWriteDb(dbPath, 'non-empty-wal', 1024, { remainingBytes: 1024 });
      } catch (err) {
        if (process.platform === 'darwin' || hasUri) throw err;
        assert.equal(err?.code, 'STAGE_BUDGET_EXCEEDED');
      }
      if (opened) {
        try {
          const rows = opened.db.prepare('SELECT k, v FROM kv ORDER BY k').all();
          assert.ok(rows.length >= 1, 'should read rows cleanly even when DB exceeds byte-copy cap');
          if (process.platform === 'darwin') assert.equal(rows.length, 2, 'APFS CoW clone must preserve active WAL rows');
        } finally {
          opened.db.close();
          opened.cleanup?.();
        }
      }
    } finally {
      db.close();
    }

    // Verify stageToken fencing in injection & dispose
    const inj = stageInjector.buildStageInjectionSource('console.log(1);', { config: {} }, 'tok-new-123');
    assert.match(inj, /globalThis\.__OasisStageToken = "tok-new-123"/);
    assert.equal(stageInjector.resolveStageRpcTimeoutMs('sync.run'), 65_000);
    assert.match(stageInjector.buildStageSyncExpression({}), /return true/);

    const sentExprs = [];
    await cdpReload.disposeAttachedTarget(
      {
        target: { id: 'hub-1', type: 'page', title: '', url: '' },
        kind: 'hub', origin: 'https://hub.local',
        session: {
          send: async (m, p) => { if (m === 'Runtime.evaluate') sentExprs.push(String(p?.expression ?? '')); return {}; },
          close: () => {},
        },
        unsubscribe: () => {},
      },
      { stageToken: 'tok-old-999' },
    );
    assert.ok(sentExprs.length >= 2, 'should dispatch both stage and scope teardown');
    for (const expr of sentExprs) assert.match(expr, /globalThis\.__OasisStageToken !== "tok-old-999"/);

    // Verify indexed delta-scan preserves all existing rows + appends new WAL rows on >512-step DBs
    const roMod = await loadWorkspaceModule('telemetry', 'ro-sqlite');
    const bigPath = path.join(tmp, 'delta.db');
    const bigDb = storeMod.openSqliteDatabase(bigPath);
    try {
      bigDb.exec('PRAGMA journal_mode=WAL; CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB);');
      const ins = bigDb.prepare('INSERT INTO steps(idx, step_type, status, metadata) VALUES (?, 1, 3, ?)');
      bigDb.exec('BEGIN');
      for (let i = 0; i < 560; i++) ins.run(i, Buffer.alloc(0));
      bigDb.exec('COMMIT; PRAGMA wal_checkpoint(TRUNCATE);');
      const first = roMod.readConversationDatabaseFile(bigPath);
      assert.equal(first?.times.size, 560);
      ins.run(560, Buffer.alloc(0));
      ins.run(561, Buffer.alloc(0));
      const second = roMod.readConversationDatabaseFile(bigPath);
      assert.equal(second?.times.size, 562, 'delta-scan should merge newly appended WAL steps without full rescan');
    } finally {
      bigDb.close();
    }
  });

  it('fixes Vibe Band rain/floor, Living Stage instrument flip, Overview sidebar truncation/divider, Shiki live isDark & Studio idle WebGL2 leak', () => {
    const bandSrc = fs.readFileSync(path.join(process.cwd(), 'packages/sensory-engine/src/band-renderer.ts'), 'utf8');
    assert.match(bandSrc, /cy < 16/);
    assert.match(bandSrc, /floorY = h - 1\.5/);

    const lsDomSrc = fs.readFileSync(path.join(process.cwd(), 'packages/sensory-engine/src/living-stage-dom.ts'), 'utf8');
    assert.match(lsDomSrc, /\[data-instrument\] \.oasis-ls-facing\{transform:none\}/);

    const ovSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/overview-panel-views.tsx'), 'utf8');
    assert.match(ovSrc, /\.oasis-ov-tog>span\{min-width:0;overflow:hidden;text-overflow:ellipsis/);
    assert.match(ovSrc, /border-bottom:1px solid var\(--oasis-border-soft\)/);

    const shikiSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/shiki-harmonizer.ts'), 'utf8');
    assert.match(shikiSrc, /const scanAll = \(main: Element\) => \{\s*const isDark =/);

    const rigSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/PetStageRig.tsx'), 'utf8');
    assert.match(rigSrc, /wakeRef\.current\?\.\(props\.talk\)/);
    assert.match(rigSrc, /host\.addEventListener\('load', onImgLoad, true\)/);

    const visSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/PetSpecimenVisual.tsx'), 'utf8');
    assert.match(visSrc, /clipPath: `inset\(\$\{\(eyeSplitRatio\(id, variant\) \* 100\)\.toFixed\(1\)\}% 0 0 0\)`/);

    const fullCss = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/styles-full.ts'), 'utf8');
    assert.match(fullCss, /\.oasis-nav-group/);
  });

  it('calibrates macOS pet pill headroom, HEVC needsHighRate, AI dizzyRecover/scroll/hem parity, HEAD empty bodies & MCP/compact responses', () => {
    const canvasSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetCanvas.swift'), 'utf8');
    assert.match(canvasSwift, /let clipLift: CGFloat = snap\.atlasSlice != nil/);

    const portraitSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetPortrait.swift'), 'utf8');
    assert.match(portraitSwift, /guard available && visible && lastIdleBuffer != nil/);

    const zonesSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetZones.swift'), 'utf8');
    assert.match(zonesSwift, /case "claude": return pick\(zh \? \["推正圆框眼镜/);
    assert.match(zonesSwift, /if character == "gemini" \{\s*return pick\(zh \? \["星光裙摆/);

    for (const id of ['claude', 'gemini', 'chatgpt', 'grok']) {
      assert.notEqual(petQuipsMicro.pickStudioDizzyRecoverQuip(id, false), petQuipsMicro.pickStudioDizzyRecoverQuip('__unknown__', false));
      assert.notEqual(petQuipsMicro.pickStudioWheelQuip(id, true, false), petQuipsMicro.pickStudioWheelQuip(id, false, false));
    }

    const cardHtml = mcpCard.renderOasisMcpAppHtml();
    assert.match(cardHtml, /allUnpriced \? '—'/);

    const assetSrc = fs.readFileSync(path.join(process.cwd(), 'packages/daemon/src/studio-asset-server.ts'), 'utf8');
    assert.equal(assetSrc.includes('res.end(bundle);'), false);
    assert.equal(assetSrc.includes('res.end(body);'), false);
  });

  it('v2.39.1: restrains flat Perimeter Ring & hides comet/floor ghosting, blocks queued shell climb, and calms Vibe Band tempo, spacing & quips', async () => {
    const [sensory, bandQuips, bandPhys, bandRend] = await Promise.all([
      loadWorkspaceModule('sensory-engine', 'index'),
      loadWorkspaceModule('sensory-engine', 'band-quips'),
      loadWorkspaceModule('sensory-engine', 'band-physics'),
      loadWorkspaceModule('sensory-engine', 'band-renderer'),
    ]);

    // 1. Perimeter Ring: flat hides unfocused idle only (keeping working/waiting/typing alive), and moves comet to bottom edge when stage occupies top edge
    assert.ok(sensory.PERIMETER_RING_CSS.includes('.oasis-pr-wrap[data-flat="1"][data-mood="idle"]:not([data-focused="1"]):not([data-spotlight="1"])'));
    assert.equal(sensory.PERIMETER_RING_CSS.includes(':not([data-speed-tier="2"]):not([data-speed-tier="3"])'), false);
    assert.ok(sensory.PERIMETER_RING_CSS.includes('@keyframes oasis-pr-orbit'));

    // 2. Composer stage: soft >=8px / 14px radius from .surface-composer-card, topStack yield check, serene orbital wave (no erratic jumping dot) + ringActive
    const stageSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/composer-stage.tsx'), 'utf8');
    assert.match(stageSrc, /rawR >= 1 \? Math\.max\(8, rawR\) : 14/);
    assert.match(stageSrc, /hideComet: !visSuppressed && \(s\.config\.sensory\.pianoMode !== 'off' \|\| ringMood === 'working' \|\| ringMood === 'waiting'\)/);
    assert.match(stageSrc, /ringActive: showRing && lastLiftPx === 0/);

    // 3. AnchorRegistry: findComposerOuterShell refuses to climb into a shared parent containing queued-messages-card even when topExtra <= 68px
    const prevHTMLElement = globalThis.HTMLElement;
    const rect = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });
    class MiniEl {
      constructor(tag, attrs = {}) {
        this.tagName = tag.toUpperCase(); this.attrs = new Map(Object.entries(attrs));
        this.children = []; this.parentElement = null; this.isConnected = true; this._rect = rect(0, 0, 0, 0);
      }
      appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
      getAttribute(k) { return this.attrs.get(k) ?? null; }
      getBoundingClientRect() { return this._rect; }
      contains(o) { for (let c = o; c; c = c.parentElement) if (c === this) return true; return false; }
      matches(sel) {
        return sel.split(',').some((s) => {
          const t = s.trim(), m = /^\[([a-z0-9-]+)="([^"]+)"\]$/i.exec(t);
          if (m) return this.getAttribute(m[1]) === m[2];
          if (t.startsWith('.')) return (this.getAttribute('class') || '').split(/\s+/).includes(t.slice(1));
          return this.tagName.toLowerCase() === t.toLowerCase();
        });
      }
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; }
      querySelectorAll(sel) { const out = []; const w = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); w(c); } }; w(this); return out; }
      querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
    }
    globalThis.HTMLElement = MiniEl;
    try {
      const body = new MiniEl('body');
      const sharedParent = body.appendChild(new MiniEl('div'));
      const queued = sharedParent.appendChild(new MiniEl('div', { 'data-testid': 'queued-messages-card' }));
      const box = sharedParent.appendChild(new MiniEl('div', { 'data-testid': 'agent-input-box', class: 'surface-composer-card' }));
      sharedParent._rect = rect(100, 540, 680, 180);
      queued._rect = rect(100, 540, 680, 56);
      box._rect = rect(100, 600, 680, 120); // topExtra = 60px <= 68px!
      const anchors = new stageUi.AnchorRegistry({
        doc: { body, documentElement: new MiniEl('html'), querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s), getElementById: () => null },
        win: { innerWidth: 1280, getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', borderTopLeftRadius: '0px', borderTopWidth: '0px', backgroundColor: 'rgb(18, 22, 30)' }) },
      });
      assert.equal(anchors.findComposerCard(), box, 'must not climb into shared parent wrapping queued-messages-card when topExtra <= 68px');
      assert.equal(anchors.findComposerTopStackCard(box), queued, 'top stack helper must still discover queued-messages-card');
    } finally {
      if (prevHTMLElement === undefined) delete globalThis.HTMLElement;
      else globalThis.HTMLElement = prevHTMLElement;
    }

    // 4. Vibe Band lively-yet-musical high-TPS tempo, clean quips, wide spacing, cooldown-respecting hooks, and no duplicate floor line when ringActive=true
    assert.ok(bandQuips.bandTempoMul(288) >= 1.85 && bandQuips.bandTempoMul(288) <= 1.96, `288 t/s tempo mul should be lively in 1.85..1.96, got ${bandQuips.bandTempoMul(288)}`);
    for (const [zh, zhTw] of [[false, false], [true, false], [true, true]]) {
      for (let i = 0; i < 12; i++) {
        const q = bandQuips.pickBandQuip(i, zh, zhTw);
        assert.equal(q.includes('[object Object]'), false, `misleading quip leaked: ${q}`);
        assert.equal(q.includes('NaN !== NaN'), false, `misleading quip leaked: ${q}`);
      }
    }
    const band = new bandPhys.BandPhysics();
    const duet = bandQuips.applyBandChoreo('duet', band.members, 4, 1, 2, 1, [], () => {});
    assert.ok(duet.cooldownMs >= 2800, `duet cooldown should stay smooth (>=2800ms), got ${duet.cooldownMs}`);
    const sep = Math.abs((band.members[1].x + band.members[1].targetDx) - (band.members[2].x + band.members[2].targetDx));
    assert.ok(sep >= 0.1, `duet members must keep wide non-overlapping separation (>=0.10), got ${sep.toFixed(3)}`);

    band.reset();
    const initialXs = band.members.slice(0, 4).map((m) => m.x);
    band.triggerHookEvent('working', 'Ran build');
    const firstKind = band.interaction.kind;
    band.triggerHookEvent('reading', 'Read file');
    assert.equal(band.interaction.kind, firstKind, 'second rapid hook within cooldown must not override active choreography');
    band.reset();
    band.triggerHookEvent('unknown', 'misc');
    assert.deepEqual(band.members.slice(0, 4).map((m) => m.x), initialXs, 'hook events must never scramble seating via swap');

    let floorGradients = 0;
    const fakeCtx = {
      save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, clearRect() {}, fillRect() {}, beginPath() {}, closePath() {},
      moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {}, stroke() {}, fill() {}, fillText() {},
      measureText: (s) => ({ width: s.length * 6 }),
      createLinearGradient: () => { floorGradients++; return { addColorStop() {} }; },
      createRadialGradient: () => ({ addColorStop() {} }),
    };
    bandRend.drawBandStage(fakeCtx, 620, bandRend.BAND_HEIGHT, 18, band, true, '#83C2E8', false);
    const gradsWithoutRing = floorGradients;
    floorGradients = 0;
    bandRend.drawBandStage(fakeCtx, 620, bandRend.BAND_HEIGHT, 18, band, true, '#83C2E8', true);
    assert.equal(gradsWithoutRing - floorGradients, 1, 'skips exactly the duplicate floor gradient when ringActive=true');
  });

  it('v2.39.2: unwraps queued-messages-card nested inside agent-input-box, keeps lift-aware band floor, and adds 26s swap cooldown + single-beat token groove', async () => {
    const bandPhys = await loadWorkspaceModule('sensory-engine', 'band-physics');

    // 1. Real Antigravity DOM shape: [data-testid="agent-input-box"] encloses BOTH queued-messages-card and inner .surface-composer-card
    const prevHTMLElement = globalThis.HTMLElement;
    const rect = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });
    class MiniEl {
      constructor(tag, attrs = {}) {
        this.tagName = tag.toUpperCase(); this.attrs = new Map(Object.entries(attrs));
        this.children = []; this.parentElement = null; this.isConnected = true; this._rect = rect(0, 0, 0, 0);
      }
      appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
      getAttribute(k) { return this.attrs.get(k) ?? null; }
      getBoundingClientRect() { return this._rect; }
      contains(o) { for (let c = o; c; c = c.parentElement) if (c === this) return true; return false; }
      matches(sel) {
        return sel.split(',').some((s) => {
          const t = s.trim(), m = /^\[([a-z0-9-]+)="([^"]+)"\]$/i.exec(t);
          if (m) return this.getAttribute(m[1]) === m[2];
          if (t.startsWith('.')) return (this.getAttribute('class') || '').split(/\s+/).includes(t.slice(1));
          return this.tagName.toLowerCase() === t.toLowerCase();
        });
      }
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; }
      querySelectorAll(sel) { const out = []; const w = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); w(c); } }; w(this); return out; }
      querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
    }
    globalThis.HTMLElement = MiniEl;
    try {
      // Case A: agent-input-box wraps queued-messages-card + .surface-composer-card
      const body = new MiniEl('body');
      const outerBox = body.appendChild(new MiniEl('div', { 'data-testid': 'agent-input-box' }));
      const queued = outerBox.appendChild(new MiniEl('div', { 'data-testid': 'queued-messages-card' }));
      const innerCard = outerBox.appendChild(new MiniEl('div', { class: 'surface-composer-card' }));
      const editor = innerCard.appendChild(new MiniEl('div', { contenteditable: 'true' }));
      outerBox._rect = rect(100, 520, 680, 200);
      queued._rect = rect(100, 520, 680, 64);
      innerCard._rect = rect(100, 592, 680, 128);
      editor._rect = rect(112, 604, 656, 56);
      const makeAnchors = (root) => new stageUi.AnchorRegistry({
        doc: { body: root, documentElement: new MiniEl('html'), querySelector: (s) => root.querySelector(s), querySelectorAll: (s) => root.querySelectorAll(s), getElementById: () => null },
        win: { innerWidth: 1280, getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', borderTopLeftRadius: '8px', borderTopWidth: '0px', backgroundColor: 'rgb(18, 22, 30)' }) },
      });
      const anchorsA = makeAnchors(body);
      assert.equal(anchorsA.findComposerCard(), innerCard, 'must unwrap inner .surface-composer-card from agent-input-box containing queued-messages-card');
      assert.equal(anchorsA.findComposerTopStackCard(innerCard), queued, 'must lift Vibe Band above queued-messages-card once unwrapped');

      // Case B: agent-input-box wraps queued-messages-card + plain div (no .surface-composer-card class)
      const bodyB = new MiniEl('body');
      const outerB = bodyB.appendChild(new MiniEl('div', { 'data-testid': 'agent-input-box' }));
      const queuedB = outerB.appendChild(new MiniEl('div', { 'data-testid': 'queued-messages-card' }));
      const plainInput = outerB.appendChild(new MiniEl('div'));
      const editorB = plainInput.appendChild(new MiniEl('div', { contenteditable: 'true' }));
      outerB._rect = rect(100, 520, 680, 200);
      queuedB._rect = rect(100, 520, 680, 64);
      plainInput._rect = rect(100, 592, 680, 128);
      editorB._rect = rect(112, 604, 656, 56);
      const anchorsB = makeAnchors(bodyB);
      assert.equal(anchorsB.findComposerCard(), plainInput, 'must fall back to climbing from editor below lowest common ancestor with queued-messages-card');
      assert.equal(anchorsB.findComposerTopStackCard(plainInput), queuedB);
    } finally {
      if (prevHTMLElement === undefined) delete globalThis.HTMLElement;
      else globalThis.HTMLElement = prevHTMLElement;
    }

    // 2. BandPhysics: token pulses during aiWorking must not double-trigger groove hits/jumps, and rare swap obeys 26s cooldown
    const band = new bandPhys.BandPhysics();
    band.setAiWorking(true, 'working');
    const noteBefore = band.lastNoteLabel;
    for (let i = 0; i < 12; i++) band.onPulse({ kind: 'token' });
    assert.equal(band.lastNoteLabel, noteBefore, 'token pulses while aiWorking must not fire redundant double-beat hits');
    // First 20s stays seated; after >26s of streaming, occasional organic swap is permitted at most once per 26s
    const startXs = band.members.slice(0, 4).map((m) => m.x);
    for (let t = 0; t < 20_000; t += 40) band.step(40);
    assert.deepEqual(band.members.slice(0, 4).map((m) => m.x), startXs, 'must stay seated during initial 26s swap cooldown');
    let swapped = false;
    for (let t = 0; t < 45_000 && !swapped; t += 40) {
      band.step(40);
      if (band.interaction.kind === 'swap') swapped = true;
    }
    assert.equal(swapped, true, 'should allow an occasional graceful swap once 26s cooldown elapses');
  });
});
