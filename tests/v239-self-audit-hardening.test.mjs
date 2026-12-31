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
  it('anchors Perimeter Ring to real composer card (never queued-messages-card), lifts top deck, fixes 0px radius & hides floating orb over band', () => {
    const stylesSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/composer-stage-styles.ts'), 'utf8');
    assert.match(stylesSrc, /\.oasis-shadow-root\{width:100%;height:100%\}/);
    assert.match(stylesSrc, /--oasis-deck-lift/);
    assert.equal(stylesSrc.includes('[data-yielded="1"] .oasis-ring-wrap'), false, 'yielding top deck must not dim composer ring');

    const stageSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/modules/composer-stage.tsx'), 'utf8');
    assert.match(stageSrc, /borderTopRightRadius/);
    assert.match(stageSrc, /findComposerTopStackCard/);
    assert.match(stageSrc, /entityMode === 'instrument' && tallStage/);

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
    assert.match(rigSrc, /blinkEl\?\.addEventListener\('load', repaint\)/);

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
});
