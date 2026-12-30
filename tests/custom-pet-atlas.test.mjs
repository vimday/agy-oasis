import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const [protocol, store, daemon, cli] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('store'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('cli'),
]);
const petSyncMod = await loadWorkspaceModule('daemon', 'desktop-pet-sync');
const petHelpersMod = await loadWorkspaceModule('daemon', 'desktop-pet-helpers');
const petAssetsMod = await loadWorkspaceModule('daemon', 'pet-assets');
const petBondMod = await loadWorkspaceModule('daemon', 'pet-bond');
const petMindHelpersMod = await loadWorkspaceModule('daemon', 'pet-mind-helpers');

/** Builds a synthetic RGBA PNG with optional #FF00FF magenta background and drawn sprite blocks. */
function makeGridPng(cols, rows, cellW, cellH, opts = {}) {
  const w = cols * cellW;
  const h = rows * cellH;
  const rgba = Buffer.alloc(w * h * 4);
  const bg = opts.bg ?? [255, 0, 255, 255];
  for (let i = 0; i < w * h; i += 1) {
    rgba[i * 4] = bg[0];
    rgba[i * 4 + 1] = bg[1];
    rgba[i * 4 + 2] = bg[2];
    rgba[i * 4 + 3] = bg[3];
  }
  const activeCols = opts.activeCols ?? cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < activeCols; c += 1) {
      const ox = c * cellW;
      const oy = r * cellH;
      for (let y = 4; y < cellH - 4; y += 1) {
        for (let x = 4; x < cellW - 4; x += 1) {
          const idx = ((oy + y) * w + (ox + x)) * 4;
          const isEdge = x === 4 || y === 4 || x === cellW - 5 || y === cellH - 5;
          // Border ring has slight magenta fringe to test de-spill; interior dot tests flood-fill protection
          if (opts.interiorMagenta && x === Math.floor(cellW / 2) && y === Math.floor(cellH / 2)) {
            rgba[idx] = 255; rgba[idx + 1] = 0; rgba[idx + 2] = 255; rgba[idx + 3] = 255;
          } else if (isEdge && opts.magentaFringe) {
            rgba[idx] = 220; rgba[idx + 1] = 90; rgba[idx + 2] = 220; rgba[idx + 3] = 255;
          } else {
            rgba[idx] = 80 + ((r * 25) % 150);
            rgba[idx + 1] = 170;
            rgba[idx + 2] = 230;
            rgba[idx + 3] = 255;
          }
        }
      }
    }
  }
  return store.encodePngRgba(w, h, rgba);
}

/** Builds a valid uncompressed (method 0) ZIP archive in pure Node. */
function makeStoredZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const body = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const crc = crc32(body) >>> 0;
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(body.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    locals.push(local, body);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(body.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centrals.push(central);
    offset += local.length + body.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdBuf, eocd]);
}

describe('v2.2.0 Hybrid GPU Atlas, Confirmo/Codex Ecosystem & Workflow Upgrades', () => {
  it('retains the legacy cell-zero preview alongside an authored idle preview', async () => {
    const { processAtlasPixels } = await loadWorkspaceModule('store', 'pet-webp');
    const grid = { cols: 2, rows: 2, frameWidth: 20, frameHeight: 20 };
    const result = processAtlasPixels(makeGridPng(2, 2, 20, 20), 'png', grid, 'auto');
    const idle = result.preview({ row: 1, startCol: 1 });
    const red = (png) => store.decodePngRgba(png).rgba[(10 * 20 + 10) * 4];
    assert.equal(red(idle), 105);
    assert.equal(red(result.previewBuf), 80);
    assert.equal(result.preview({ row: 0, startCol: 0 }), result.previewBuf);
  });

  it('preserves ZIP playback and extracts its mirrored idle cell unless the user overrides settings', (t) => {
    const root = makeTempDir('oasis-atlas-options-');
    t.after(() => rmTempDir(root));
    const image = store.decodePngRgba(makeGridPng(8, 7, 24, 24));
    image.rgba[((24 * 2 + 10) * image.width + 24 * 3 + 7) * 4] = 44;
    const atlas = store.encodePngRgba(image.width, image.height, image.rgba);
    const zip = makeStoredZip([
      { name: 'oasis-pet.json', data: JSON.stringify({
        id: 'tabby', name: 'Tabby', atlas: 'sheet.png', cols: 8, rows: 7,
        physics: 'rigid', blendMode: 'crossfade', facing: 'left',
        states: {
          idle: { row: 2, startCol: 3, frames: 3, fps: 11, flipX: true },
          happy: { row: 4, frames: 5, fps: 8, loop: false },
        },
      }) },
      { name: 'sheet.png', data: atlas },
    ]);
    const auto = store.importCustomPetFromZipBuffer(root, 'tabby.zip', zip);
    assert.equal(auto.manifest.physics, 'rigid');
    assert.equal(auto.manifest.blendMode, 'crossfade');
    assert.equal(auto.manifest.states.idle.fps, 11);
    assert.equal(auto.manifest.states.happy.fps, 8);
    assert.equal(auto.manifest.states.happy.mode, 'oneshot');
    const preview = store.decodePngRgba(fs.readFileSync(path.join(auto.dir, auto.manifest.preview)));
    assert.equal(preview.rgba[(10 * 24 + 16) * 4], 44, 'thumbnail uses row 2 col 3 and flipX');

    const manual = store.importCustomPetFromZipBuffer(root, 'tabby.zip', zip, { physics: 'anime', blendMode: 'crisp', fps: 12 });
    assert.equal(manual.manifest.physics, 'anime');
    assert.equal(manual.manifest.blendMode, 'crisp');
    assert.deepEqual(Object.values(manual.manifest.states).map((s) => s.fps), [12, 12]);
    const high = store.importCustomPetFromBuffers(root, { filename: 'high.png', atlasBuffer: atlas }, { fps: 30 });
    assert.ok(Object.values(high.manifest.states).every((s) => s.fps === 30), '30 FPS Confirmo stays inside the schema');
  });

  it('keeps a working WebP pet if its PNG replacement cannot be written', (t) => {
    const root = makeTempDir('oasis-atlas-replace-');
    t.after(() => rmTempDir(root));
    const original = fs.readFileSync(path.join(process.cwd(), 'plugin/assets/pet/pup/idle.webp'));
    const { dir } = store.importCustomPetFromBuffers(root, { filename: 'swap.webp', atlasBuffer: original },
      { cols: 8, rows: 8, chromakey: 'none' });
    fs.mkdirSync(path.join(dir, 'atlas.png'));
    assert.throws(() => store.importCustomPetFromBuffers(root, { filename: 'swap.png', atlasBuffer: makeGridPng(8, 7, 20, 20) }));
    assert.deepEqual(fs.readFileSync(path.join(dir, 'atlas.webp')), original);
    assert.equal(store.listCustomPetManifests(root)[0]?.atlas, 'atlas.webp');
  });

  it('uses native direction, mirroring and reaction priorities in Studio', async () => {
    const { resolveStudioSpriteSheet } = await loadWorkspaceModule('studio-ui', 'components/pet-card-helpers');
    const states = { idle: { row: 0 }, walk: { row: 1 }, walkRight: { row: 2 }, excited: { row: 3 }, working: { row: 4 } };
    const sheet = (mood, walking) => resolveStudioSpriteSheet({ facing: 'left', states }, mood, walking, true);
    assert.equal(sheet('idle', true).row, 2);
    assert.equal(sheet('idle', true).flipX, false);
    delete states.walkRight;
    assert.equal(sheet('idle', true).flipX, true);
    states.walk.flipX = false;
    assert.equal(sheet('idle', true).flipX, false);
    assert.equal(sheet('complete', false).row, 3);
    assert.equal(sheet('reading', false).row, 4);
    assert.equal(sheet('error', false).row, 0);
  });

  it('sends Studio import overrides only on explicit selection', async (t) => {
    const studio = await loadStudio(), restore = installDocument();
    const host = new TestElement('div'), snapshot = studio.createDefaultSnapshot();
    snapshot.desktopPetAvailable = true;
    const requests = [];
    const api = { importCustomPet: async (payload) => { requests.push(payload); return { ok: true, characterId: 'custom:tabby' }; } };
    const savedReader = globalThis.FileReader;
    globalThis.FileReader = class { readAsDataURL() { this.result = 'data:application/zip;base64,QUJD'; this.onload(); } };
    t.after(() => {
      studio.render(null, host); restore();
      if (!savedReader) delete globalThis.FileReader; else globalThis.FileReader = savedReader;
    });
    studio.render(studio.h(studio.StudioTransportContext.Provider, { value: api }, studio.h(studio.DesktopPetCard, {
      snapshot, isDark: true, onSensoryChange() {}, onPetChange() {}, t: (k) => k,
    })), host);
    const input = host.all((e) => e.getAttribute('accept')?.includes('.zip'))[0];
    input.files = [{ name: 'tabby.zip', type: 'application/zip', size: 3 }];
    await input.fire('change');
    assert.deepEqual(requests[0], { fileName: 'tabby.zip', dataBase64: 'QUJD' });
    for (const [label, value] of [['Physics', 'rigid'], ['Frame Blend', 'crossfade'], ['FPS', '12']]) {
      const select = host.by('aria-label', label);
      select.value = value;
      await select.fire('change');
    }
    await input.fire('change');
    assert.deepEqual(requests[1], { ...requests[0], physics: 'rigid', blendMode: 'crossfade', fps: 12 });
  });

  it('previews a 30 FPS non-square atlas with smooth blending and stops on the last frame', async (t) => {
    const studio = await loadStudio(), restore = installDocument();
    const host = new TestElement('div'), snapshot = studio.createDefaultSnapshot();
    snapshot.desktopPetAvailable = true;
    snapshot.desktopPet = { ...snapshot.desktopPet, enabled: true, character: 'custom:tabby' };
    snapshot.desktopPetCustom = [{
      id: 'tabby', characterId: 'custom:tabby', name: 'Tabby', sourceFormat: 'custom-grid',
      cols: 8, rows: 7, frameWidth: 24, frameHeight: 48, blendMode: 'crossfade', physics: 'rigid',
      atlasUrl: 'data:image/png;base64,iVBORw0KGgo=', previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
      states: { idle: { row: 2, frames: 3, startCol: 3, fps: 30, flipX: true, mode: 'oneshot' } },
    }];
    let next = 0;
    const visibility = new Set();
    document.addEventListener = (k, fn) => { if (k === 'visibilitychange') visibility.add(fn); };
    document.removeEventListener = (k, fn) => { if (k === 'visibilitychange') visibility.delete(fn); };
    const hide = (hidden) => { document.hidden = hidden; for (const fn of visibility) fn(); };
    const callbacks = new Map(), savedRaf = globalThis.requestAnimationFrame, savedCancel = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = (fn) => { callbacks.set(++next, fn); return next; };
    globalThis.cancelAnimationFrame = (id) => callbacks.delete(id);
    t.after(() => {
      studio.render(null, host); restore();
      if (savedRaf) globalThis.requestAnimationFrame = savedRaf; else delete globalThis.requestAnimationFrame;
      if (savedCancel) globalThis.cancelAnimationFrame = savedCancel; else delete globalThis.cancelAnimationFrame;
    });
    const advance = (ms) => { for (const [id, fn] of [...callbacks]) { callbacks.delete(id); fn(ms); } };
    studio.render(studio.h(studio.DesktopPetCard, {
      snapshot, isDark: true, onSensoryChange() {}, onPetChange() {}, t: (k) => k,
    }), host);
    const sheet = host.by('data-atlas', '1').by('class', 'oasis-pet-sheet');
    assert.equal(sheet.style.width, '50%');
    assert.equal(sheet.style.transform, 'scaleX(-1)');
    assert.equal(sheet.getAttribute('data-frame'), '3');
    advance(0);
    advance(1000 / 120);
    const [a, b] = sheet.childNodes;
    assert.ok(Math.abs(Number(b.style.opacity) - 0.15625) < 1e-6);
    assert.equal(Number(a.style.opacity) + Number(b.style.opacity), 1);
    advance(34);
    assert.equal(sheet.getAttribute('data-frame'), '4');
    hide(true);
    advance(500);
    hide(false);
    advance(600);
    assert.equal(sheet.getAttribute('data-frame'), '4', 'a hidden tab does not consume a one-shot');
    advance(634);
    assert.equal(sheet.getAttribute('data-frame'), '5');
    assert.equal(Number(a.style.opacity), 1);
    advance(900);
    assert.equal(sheet.getAttribute('data-frame'), '5');
  });

  it('imports Confirmo 8x7 PNG with exterior #FF00FF chromakey, de-spill & interior protection, and preserves pre-keyed alpha', (t) => {
    const tmp = makeTempDir('oasis-confirmo-');
    t.after(() => rmTempDir(tmp));
    const root = path.join(tmp, 'pet-art');

    const magentaPng = makeGridPng(8, 7, 24, 24, {
      bg: [255, 0, 255, 255], activeCols: 6, magentaFringe: true, interiorMagenta: true,
    });
    const res = store.importCustomPetFromBuffers(root, { filename: 'mochi-cat.png', atlasBuffer: magentaPng });
    assert.equal(res.ok, true);
    assert.equal(res.characterId, 'custom:mochi-cat');
    assert.equal(res.manifest.sourceFormat, 'confirmo-8x7');
    assert.equal(res.manifest.cols, 8);
    assert.equal(res.manifest.rows, 7);
    assert.equal(res.manifest.chromakeyApplied, 'magenta');
    assert.equal(res.manifest.states.idle?.row, 0);
    assert.equal(res.manifest.states.idle?.frames, 6);
    assert.equal(res.manifest.states.drag?.row, 6);
    assert.ok(res.manifest.states.walk, 'walk state derived automatically');

    const savedAtlas = fs.readFileSync(path.join(res.dir, res.manifest.atlas));
    const decoded = store.decodePngRgba(savedAtlas);
    // Corner pixel of cell (0,0) must be transparent (alpha = 0)
    assert.equal(decoded.rgba[3], 0, 'exterior #FF00FF keyed to alpha=0');
    // Interior magenta pixel inside sprite body must stay opaque (BFS protection)
    const midIdx = (12 * decoded.width + 12) * 4;
    assert.equal(decoded.rgba[midIdx + 3], 255, 'interior magenta dot preserved');
    // Edge fringe pixel must have magenta spill suppressed
    const edgeIdx = (4 * decoded.width + 4) * 4;
    assert.ok(decoded.rgba[edgeIdx] <= 180 && decoded.rgba[edgeIdx + 2] <= 180, 'magenta fringe de-spilled');
    assert.ok(fs.existsSync(path.join(res.dir, 'preview.png')));

    // Pre-keyed transparent 8x7 PNG must NOT run chromakey
    const alphaPng = makeGridPng(8, 7, 24, 24, { bg: [0, 0, 0, 0] });
    const res2 = store.importCustomPetFromBuffers(root, { filename: 'clean-fox.png', atlasBuffer: alphaPng });
    assert.equal(res2.manifest.chromakeyApplied, 'none');
    assert.equal(store.listCustomPetManifests(root).length, 2);
  });

  it('requires every Codex gaze direction and ignores empty review strips', t => {
    const root = makeTempDir('oasis-codex-rows-');
    t.after(() => rmTempDir(root));
    const png = makeGridPng(8, 11, 24, 24, { bg: [0, 0, 0, 0] });
    const { width, height, rgba } = store.decodePngRgba(png);
    const read = name => store.importCustomPetFromBuffers(root, {
      filename: name + '.png', atlasBuffer: store.encodePngRgba(width, height, rgba),
    }, { format: 'codex8x11' }).manifest.states;
    const valid = read('complete');
    assert.deepEqual([valid.review.frames, valid.look1.frames, valid.look2.frames], [8, 8, 8]);
    for (let y = 8 * 24; y < 9 * 24; y++) rgba.fill(0, (y * width + 72) * 4, (y * width + 96) * 4);
    const gap = read('review-gap');
    assert.ok(!gap.review && gap.look1 && gap.look2, 'a missing middle cell invalidates only its own strip');
    rgba.fill(0, 8 * 24 * width * 4, 9 * 24 * width * 4);
    for (let y = 9 * 24; y < 10 * 24; y++) rgba.fill(0, (y * width + 72) * 4, (y * width + 96) * 4);
    const missing = read('missing');
    assert.ok(!missing.review && !missing.look1 && !missing.look2);
    assert.equal(missing.working.frames, 8);
  });

  it('imports Codex 8x9 folder & 8x11 ZIP archives and rejects symlinks, traversal & built-in collisions', (t) => {
    const tmp = makeTempDir('oasis-codex-');
    t.after(() => rmTempDir(tmp));
    const root = path.join(tmp, 'pet-art');

    // 1. Codex 8x9 folder with pet.json
    const codexDir = path.join(tmp, 'astro-bot');
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(path.join(codexDir, 'pet.json'), JSON.stringify({
      id: 'astro-bot', displayName: 'Astro Bot', cols: 8, rows: 9, fps: 12, spritesheetPath: 'sheet.png',
    }));
    fs.writeFileSync(path.join(codexDir, 'sheet.png'), makeGridPng(8, 9, 20, 20, { bg: [0, 0, 0, 0] }));
    const rFolder = store.importCustomPetFromPath(root, codexDir);
    assert.equal(rFolder.manifest.sourceFormat, 'codex-8x9');
    assert.equal(rFolder.manifest.name, 'Astro Bot');
    assert.equal(rFolder.manifest.states.idle?.fps, 12);
    assert.equal(rFolder.manifest.states.drag?.row, 4);

    // 2. Codex 8x11 ZIP buffer
    const zipBuf = makeStoredZip([
      { name: 'pet.json', data: JSON.stringify({ id: 'pixel-owl', name: 'Pixel Owl', cols: 8, rows: 11, fps: 9 }) },
      { name: 'owl.png', data: makeGridPng(8, 11, 16, 16, { bg: [0, 0, 0, 0] }) },
    ]);
    const rZip = store.importCustomPetFromZipBuffer(root, 'pixel-owl.zip', zipBuf);
    assert.equal(rZip.manifest.sourceFormat, 'codex-8x11');
    assert.equal(rZip.characterId, 'custom:pixel-owl');

    // 3. Security rejections
    const evilZip = makeStoredZip([{ name: '../escape.png', data: makeGridPng(8, 7, 16, 16) }]);
    assert.throws(() => store.importCustomPetFromZipBuffer(root, 'evil.zip', evilZip), /unsafe|path|ZIP/i);

    const linkPath = path.join(tmp, 'link.png');
    fs.symlinkSync(path.join(codexDir, 'sheet.png'), linkPath);
    assert.throws(() => store.importCustomPetFromPath(root, linkPath), /symlink/i);

    assert.throws(() => store.importCustomPetFromBuffers(root, {
      filename: 'joi.png', atlasBuffer: makeGridPng(8, 7, 16, 16),
    }, { id: 'joi' }), /reserved|built-in|slug|invalid/i);

    assert.throws(() => store.importCustomPetFromBuffers(root, {
      filename: 'bad.png', atlasBuffer: Buffer.from('not-an-image'),
    }), /invalid|oversized/i);
  });

  it('persists PetBondLedger XP, custom pets, activeDays and TARS humor to SQLite across restarts', (t) => {
    const tmp = makeTempDir('oasis-bond-db-');
    t.after(() => rmTempDir(tmp));
    const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
    t.after(() => db.close());

    let clock = Date.parse('2026-12-20T10:00:00Z');
    const ledger1 = new petBondMod.PetBondLedger({ storage: db, debounceMs: 5000, nowMs: () => clock });
    for (let i = 0; i < 6; i += 1) ledger1.record('joi', 'taskDone'); // 18 XP -> Lv.2
    ledger1.record('custom:mochi', 'dance'); // 5 XP
    ledger1.setHumorPct(90);
    clock = Date.parse('2026-12-21T10:00:00Z');
    ledger1.record('joi', 'poke'); // activeDays increments to 2
    ledger1.close(); // immediate flush

    const ledger2 = new petBondMod.PetBondLedger({ storage: db, debounceMs: 5000, nowMs: () => clock });
    const joiSum = ledger2.getSummary('joi');
    assert.equal(joiSum.level, 2);
    assert.equal(joiSum.xp, 20);
    assert.equal(joiSum.humorPct, 90);
    assert.equal(joiSum.activeDays, 2);
    assert.equal(joiSum.firstSeenDate, '2026-12-20');
    assert.equal(ledger2.getEntry('custom:mochi').xp, 5);
    ledger2.close();
  });

  it('reads Git branches via .git/HEAD without shell spawns and interpolates zero-LLM context quips safely', async (t) => {
    const tmp = makeTempDir('oasis-githead-');
    t.after(() => rmTempDir(tmp));
    fs.mkdirSync(path.join(tmp, '.git'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.git', 'HEAD'), 'ref: refs/heads/feat/atlas-v22\n');

    const cache = new petMindHelpersMod.GitBranchCache(30_000);
    const branch = await cache.refresh([tmp]);
    assert.equal(branch, 'feat/atlas-v22');
    assert.equal(cache.get([tmp]), 'feat/atlas-v22');

    // Worktree .git file pointer
    const wt = path.join(tmp, 'wt');
    const gitMeta = path.join(tmp, 'wt-meta');
    fs.mkdirSync(wt, { recursive: true });
    fs.mkdirSync(gitMeta, { recursive: true });
    fs.writeFileSync(path.join(gitMeta, 'HEAD'), 'abcdef1234567890abcdef1234567890abcdef12\n');
    fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${gitMeta}\n`);
    const detached = await cache.refresh([wt]);
    assert.equal(detached, 'abcdef1');

    const line = petMindHelpersMod.interpolateContextQuip(
      'Clean commit!', 'tool_git', false,
      { branch: 'feat/atlas-v22', tps: 132, quota5hPct: 18, focusMinutes: 55, marketDelta: 'BTC +4.2%' },
      () => 0.1,
    );
    assert.match(line, /feat\/atlas-v22/);
    assert.ok(line.length <= 64);
    assert.ok(!/\{[a-z]+\}/i.test(line));

    // Missing context falls back cleanly without placeholder leakage
    const fallback = petMindHelpersMod.interpolateContextQuip('All green!', 'tool_git', false, {}, () => 0.1);
    assert.equal(fallback, 'All green!');
  });

  it('builds priority-sorted multi-agent satellites (max 4, error > waiting > running) and emits them in pet.update', (t) => {
    const now = Date.now();
    const sats = petHelpersMod.buildPetSatellites({
      primaryConversationId: 'conv-main',
      isSubagent: (id) => id.startsWith('sub-'),
      liveSessions: [
        { conversationId: 'conv-main', orbMode: 'working', lastToolName: 'edit', updatedAt: now },
        { conversationId: 'sub-run', orbMode: 'working', lastToolName: 'search', updatedAt: now },
        { conversationId: 'sub-wait', orbMode: 'breathing', lastToolName: 'approve', updatedAt: now },
        { conversationId: 'conv-err', orbMode: 'error', lastToolName: 'build', updatedAt: now },
      ],
      externalWorkers: [
        { id: 'w1', target: 'codex', status: 'running', ownerConversationId: 'conv-main' },
        { id: 'w2', target: 'claude', status: 'waiting', ownerConversationId: 'conv-w2' },
      ],
    });
    assert.equal(sats.length, 4);
    assert.equal(sats[0].status, 'error');
    assert.equal(sats[1].status, 'waiting');
    assert.equal(sats[2].status, 'waiting');
    assert.equal(sats[3].status, 'running');
    assert.ok(sats.every((s) => s.id !== 's:conv-main'));

    const tmp = makeTempDir('oasis-petsync-v22-');
    t.after(() => rmTempDir(tmp));
    const paths = protocol.getOasisPaths({ ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });
    settings.updateConfig({ desktopPet: { enabled: true, autonomousRoam: true, smartPresence: true } });

    const updates = [];
    const fakeAudio = {
      isAvailable: () => true, isScreenMirrored: () => false, setPetEnabled: () => {},
      hidePet: () => {}, playNotes: () => {}, sendPetEvent: async () => true,
      sendPetUpdate: async (p) => { updates.push(p); return true; },
    };
    const fakeHooks = {
      getLiveSessions: () => [
        { conversationId: 'c1', orbMode: 'working', lastToolName: 'edit', updatedAt: Date.now() },
        { conversationId: 'c2', orbMode: 'breathing', lastToolName: 'confirm', updatedAt: Date.now() },
      ],
    };
    const sync = petSyncMod.createDesktopPetSync({
      settings, db, paths, audioBridge: fakeAudio, hookReceiver: fakeHooks,
      getExternalWorkers: () => [{ id: 'wk1', target: 'codex', status: 'running' }],
    });
    t.after(() => sync.close());
    sync.sync('settings');
    assert.ok(updates.length >= 1);
    const last = updates.at(-1);
    assert.equal(last.autonomousRoam, true);
    assert.equal(last.smartPresence, true);
    assert.equal(last.zenMode, false);
    assert.equal(last.satellites.length, 2);
    assert.equal(last.satellites[0].status, 'waiting');

    sync.handleAction({ event: 'pet.action', action: 'setAutonomousRoam', autonomousRoam: false });
    sync.handleAction({ event: 'pet.action', action: 'setSmartPresence', smartPresence: false });
    assert.equal(settings.getConfig().desktopPet.autonomousRoam, false);
    assert.equal(settings.getConfig().desktopPet.smartPresence, false);
  });

  it('supports CLI pet import/list/remove and --roam / --smart-presence flags plus Studio sprite-sheet playback', async (t) => {
    const tmp = makeTempDir('oasis-cli-custom-pet-');
    t.after(() => rmTempDir(tmp));
    const env = { ...process.env, HOME: tmp, AGY_OASIS_HOME: path.join(tmp, 'oasis') };
    const sheetPath = path.join(tmp, 'boba-pup.png');
    fs.writeFileSync(sheetPath, makeGridPng(8, 7, 24, 24, { bg: [255, 0, 255, 255] }));

    const run = async (argv) => {
      let out = '', err = '';
      const code = await cli.runCli(argv, { stdout: (s) => { out += s; }, stderr: (s) => { err += s; }, env });
      return { code, out, err };
    };

    const imp = await run(['pet', 'import', sheetPath, '--json']);
    assert.equal(imp.code, 0, imp.err);
    const impJson = JSON.parse(imp.out);
    assert.equal(impJson.characterId, 'custom:boba-pup');
    assert.equal(impJson.chromakeyApplied, true);

    const listed = await run(['pet', 'list', '--json']);
    assert.equal(listed.code, 0, listed.err);
    assert.equal(JSON.parse(listed.out).items.length, 1);

    const act = await run(['pet', 'custom:boba-pup', '--no-roam', '--smart-presence', '--json']);
    assert.equal(act.code, 0, act.err);
    const actJson = JSON.parse(act.out);
    assert.equal(actJson.desktopPet.character, 'custom:boba-pup');
    assert.equal(actJson.desktopPet.autonomousRoam, false);
    assert.equal(actJson.desktopPet.smartPresence, true);

    const rem = await run(['pet', 'remove', 'boba-pup', '--json']);
    assert.equal(rem.code, 0, rem.err);
    const afterStatus = await run(['pet', 'status', '--json']);
    assert.equal(JSON.parse(afterStatus.out).desktopPet.character, 'pup', 'removing active custom pet falls back to pup');

    // Studio UI DesktopPetCard renders animated .oasis-pet-sheet & custom roster entry
    const restoreDom = installDocument();
    const studio = await loadStudio();
    const snap = studio.createDefaultSnapshot();
    snap.desktopPetAvailable = true;
    snap.desktopPet = { ...snap.desktopPet, enabled: true, character: 'custom:boba-pup' };
    snap.desktopPetCustom = [{
      id: 'boba-pup', characterId: 'custom:boba-pup', name: 'Boba Pup', sourceFormat: 'confirmo-8x7',
      cols: 8, rows: 7, frameWidth: 24, frameHeight: 24, blendMode: 'crisp', physics: 'chibi',
      atlasUrl: 'data:image/png;base64,iVBORw0KGgo=', previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
      states: { idle: { row: 0, frames: 6, startCol: 0, fps: 10, loop: true, mode: 'loop', stridePx: 18 } },
    }];
    const host = new TestElement('div');
    t.after(() => { studio.render(null, host); restoreDom(); });
    studio.render(studio.h(studio.DesktopPetCard, {
      snapshot: snap, isDark: true, onSensoryChange: () => {}, onPetChange: () => {}, t: (k) => k,
    }), host);
    assert.ok(host.all((el) => (el.getAttribute('class') ?? '').includes('oasis-pet-sheet')).length >= 1, 'renders CSS sprite-sheet stage layer');
    assert.ok(host.textContent.includes('Boba Pup'), 'renders imported custom companion in roster');
    assert.ok(host.textContent.includes('8×7'), 'shows Confirmo grid badge');
    assert.ok(host.textContent.includes('oasis.pet.autonomousRoam'), 'renders Autonomous Roam switch');
    assert.ok(host.textContent.includes('oasis.pet.smartPresence'), 'renders Smart Presence switch');
  });

  it('enforces v2.3.0 Living Companion HD asset quality gates, 256x256 linear rig.png maps, 2-layer Whale, and opt-in roam', () => {
    const petRoot = path.join(process.cwd(), 'plugin/assets/pet');
    const atlases = petAssetsMod.loadBuiltinPetAtlases(path.join(process.cwd(), 'packages/daemon/src'));
    assert.equal(Object.keys(atlases).length, 0, 'built-in low-res atlas.webp sheets removed (custom:* still uses atlas engine)');
    assert.equal(protocol.createDefaultOasisConfig().desktopPet.autonomousRoam, false, 'autonomousRoam defaults to opt-in false');
    assert.equal(protocol.OasisConfigSchema.parse({}).desktopPet.autonomousRoam, false, 'schema autonomousRoam defaults to false');

    const manifest = petAssetsMod.loadDesktopPetPoseManifest(path.join(process.cwd(), 'packages/daemon/src'));
    for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']) {
      assert.equal(fs.existsSync(path.join(petRoot, id, 'atlas.webp')), false, `${id}/atlas.webp removed`);
      assert.equal(fs.existsSync(path.join(petRoot, id, 'oasis-pet.json')), false, `${id}/oasis-pet.json removed`);
      for (const internal of ['rig', 'body_main', 'tail_back', 'atlas']) {
        assert.equal(Object.prototype.hasOwnProperty.call(manifest[id] ?? {}, internal), false, `${id} pose manifest hides internal ${internal}`);
      }
      // Verify 640x640 HD master WebP dimensions
      const heroFile = id === 'joi' ? 'coat.webp' : 'idle.webp';
      const heroDims = store.detectImageHeader(fs.readFileSync(path.join(petRoot, id, heroFile)));
      assert.deepEqual(heroDims, { width: 640, height: 640, format: 'webp', hasAlpha: true }, `${id}/${heroFile} is 640x640 transparent WebP`);

      // Verify 256x256 linear RGBA8 rig.png (R=2.5D depth, G=ear/hair/hem sway, B=breath, A=foot pin)
      const rigDec = store.decodePngRgba(fs.readFileSync(path.join(petRoot, id, 'rig.png')));
      assert.equal(rigDec.width, 256, `${id}/rig.png width=256`);
      assert.equal(rigDec.height, 256, `${id}/rig.png height=256`);
      let rMin = 255, rMax = 0, gMax = 0, aBottomMax = 0;
      for (let y = 0; y < 256; y += 1) {
        for (let x = 0; x < 256; x += 1) {
          const o = (y * 256 + x) * 4;
          const r = rigDec.rgba[o], g = rigDec.rgba[o + 1], a = rigDec.rgba[o + 3];
          if (r < rMin) rMin = r;
          if (r > rMax) rMax = r;
          if (g > gMax) gMax = g;
          if (y >= 242 && a > aBottomMax) aBottomMax = a;
        }
      }
      assert.ok(rMax - rMin >= 40, `${id}/rig.png has valid 2.5D depth range (${rMin}..${rMax})`);
      assert.ok(aBottomMax >= 220, `${id}/rig.png pins feet solidly to ground (bottom A=${aBottomMax})`);
      if (id !== 'tars') assert.ok(gMax >= 140, `${id}/rig.png carries secondary ear/hair/hem sway weights (maxG=${gMax})`);
    }

    // Verify repaired 640x640 pixel-locked pairs, 2-layer Whale, and 5-limb Rocky poses
    const mustBe640 = [
      'pup/blink.webp', 'pup/talk.webp', 'pup/working.webp', 'pup/working_b.webp',
      'golden/blink.webp', 'golden/working.webp', 'golden/working_b.webp',
      'whale/blink.webp', 'whale/talk.webp', 'whale/body_main.webp', 'whale/tail_back.webp',
      'joi/blink.webp', 'joi/talk.webp', 'rocky/working.webp', 'rocky/happy.webp',
    ];
    for (const rel of mustBe640) {
      const dims = store.detectImageHeader(fs.readFileSync(path.join(petRoot, rel)));
      assert.deepEqual(dims, { width: 640, height: 640, format: 'webp', hasAlpha: true }, `${rel} must be 640x640 transparent WebP`);
    }
  });

  it('hardens ZIP store bombs, pre-validation grid OOM, 4-bit palette PNGs, and WebP->PNG re-import cleanup', (t) => {
    const tmp = makeTempDir('oasis-pet-hardening-');
    t.after(() => rmTempDir(tmp));
    const root = path.join(tmp, 'pet-art');

    // 1. Pre-validation cols/rows OOM must fail immediately before allocating arrays
    const png = makeGridPng(8, 7, 16, 16);
    assert.throws(() => store.importCustomPetFromBuffers(root, {
      filename: 'oom.png', atlasBuffer: png,
      manifestJson: JSON.stringify({ id: 'oom-pet', name: 'OOM', cols: 1, rows: 100_000_000 }),
    }), /Invalid sprite grid/);

    // 2. ZIP store entry with mismatched compSize != uncompSize (ZIP bomb bypass) must fail
    const badZip = makeStoredZip([{ name: 'sheet.png', data: Buffer.alloc(64, 0x41) }]);
    const cdSig = badZip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    assert.ok(cdSig > 0);
    badZip.writeUInt32LE(0, cdSig + 24);
    assert.throws(() => store.extractSafeZipFiles(badZip), /store size mismatch/i);

    // 3. 4-bit indexed palette PNG decodes accurately
    const w = 4, h = 2;
    const plte = Buffer.from([255, 0, 0, 0, 255, 0]);
    const rawRows = Buffer.from([0, 0x01, 0x10, 0, 0x10, 0x01]);
    const makeChunk = (type, data) => {
      const hBuf = Buffer.alloc(8); hBuf.writeUInt32BE(data.length, 0); hBuf.write(type, 4, 4, 'ascii');
      const crc = crc32(data, crc32(hBuf.subarray(4, 8))) >>> 0;
      const cBuf = Buffer.alloc(4); cBuf.writeUInt32BE(crc, 0);
      return Buffer.concat([hBuf, data, cBuf]);
    };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 4; ihdr[9] = 3;
    const png4 = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      makeChunk('IHDR', ihdr), makeChunk('PLTE', plte), makeChunk('IDAT', deflateSync(rawRows)), makeChunk('IEND', Buffer.alloc(0)),
    ]);
    const dec4 = store.decodePngRgba(png4);
    assert.equal(dec4.width, 4);
    assert.equal(dec4.rgba[0], 255);
    assert.equal(dec4.rgba[5], 255);

    // 4. Re-importing WebP -> PNG removes stale atlas.webp and WebP summary points previewUrl to atlasUrl
    const webpBuf = fs.readFileSync(path.join(process.cwd(), 'plugin/assets/pet/pup/idle.webp'));
    store.importCustomPetFromBuffers(root, { filename: 'switchy.webp', atlasBuffer: webpBuf }, { id: 'switchy', cols: 8, rows: 8 });
    const webpSum = petAssetsMod.loadCustomDesktopPetSummaries({ oasisHome: tmp }).find((p) => p.id === 'switchy');
    assert.ok(webpSum, 'WebP custom pet summary loaded');
    if (fs.existsSync(path.join(root, 'switchy', 'preview.png'))) {
      assert.match(webpSum.previewUrl, /\/preview\.png\?v=/, 'decoded WebP custom pet serves cropped preview.png');
    } else {
      assert.equal(webpSum.previewUrl, webpSum.atlasUrl, 'WebP custom pet without decoder falls back to atlasUrl for CSS crop');
    }
    petAssetsMod.clearDesktopPetArtCache();
    store.importCustomPetFromBuffers(root, { filename: 'switchy.png', atlasBuffer: png }, { id: 'switchy' });
    assert.equal(fs.existsSync(path.join(root, 'switchy', 'atlas.webp')), false, 'stale atlas.webp removed on PNG re-import');
    const pngFile = petAssetsMod.loadCustomDesktopPetFile('switchy', 'atlas', { oasisHome: tmp });
    assert.equal(pngFile?.ext, 'png', 'serves new PNG atlas after WebP->PNG re-import');
  });

  it('syncs bilingual EN / zh-CN / zh-TW companion dialogue strictly to Antigravity host language and custom quips.zh', async (t) => {
    const tmp = makeTempDir('oasis-pet-bilingual-');
    t.after(() => rmTempDir(tmp));
    const oasisHome = path.join(tmp, 'oasis');
    const paths = protocol.getOasisPaths({ ...process.env, HOME: tmp, AGY_OASIS_HOME: oasisHome });
    const db = new store.OasisDb({ dbPath: paths.dbPath });
    t.after(() => db.close());
    const settings = new store.SettingsStore({ db, configPath: paths.configPath });

    const png = makeGridPng(8, 7, 16, 16);
    store.importCustomPetFromBuffers(path.join(oasisHome, 'pet-art'), {
      filename: 'mochi.png', atlasBuffer: png,
      manifestJson: JSON.stringify({
        id: 'mochi-cat', name: 'Mochi Cat', zhName: '麻薯猫', cols: 8, rows: 7,
        quips: { idle: ['Purring in English!'], zh: { idle: ['正在用中文呼噜呼噜～'] } },
      }),
    });
    store.importCustomPetFromBuffers(path.join(oasisHome, 'pet-art'), { filename: 'plain.png', atlasBuffer: png }, { id: 'plain-bot' });

    let hostLang = 'zh-CN';
    const updates = [];
    const fakeAudio = {
      isAvailable: () => true, isScreenMirrored: () => false, setPetEnabled: () => {},
      hidePet: () => {}, playNotes: () => {}, sendPetEvent: async () => true,
      sendPetUpdate: async (p) => { updates.push(p); return true; },
    };
    const fakeHooks = { getLiveSessions: () => [] };
    settings.updateConfig({ locale: { locale: 'auto' }, desktopPet: { enabled: true, character: 'custom:mochi-cat' } });
    const sync = petSyncMod.createDesktopPetSync({
      settings, db, paths, audioBridge: fakeAudio, hookReceiver: fakeHooks,
      getHostAppearance: () => ({ isDark: true, vars: {}, lang: hostLang }),
      env: { LANG: 'en_US.UTF-8' },
    });
    t.after(() => sync.close());

    const flushTick = () => new Promise((r) => setImmediate(r));
    sync.sync('appearance');
    await flushTick();
    assert.equal(updates.at(-1).locale, 'zh-CN');
    assert.equal(updates.at(-1).statusLabel, '待机');
    assert.equal(sync.pickChatQuip(), '正在用中文呼噜呼噜～');

    hostLang = 'en';
    sync.sync('appearance');
    await flushTick();
    assert.equal(updates.at(-1).locale, 'en');
    assert.equal(updates.at(-1).statusLabel, 'Idle');
    assert.equal(sync.pickChatQuip(), 'Purring in English!');

    hostLang = 'zh-TW';
    sync.sync('appearance');
    await flushTick();
    assert.equal(updates.at(-1).locale, 'zh-TW');
    assert.equal(updates.at(-1).statusLabel, '待機');

    settings.updateConfig({ desktopPet: { character: 'custom:plain-bot' } });
    hostLang = 'zh-CN';
    const plainZh = sync.pickChatQuip();
    assert.ok(!plainZh.includes('小白') && /[\u4e00-\u9fff]/.test(plainZh), `Expected neutral Chinese quip, got: ${plainZh}`);
    hostLang = 'en';
    const plainEn = sync.pickChatQuip();
    assert.ok(!/woof|maltese/i.test(plainEn) && !/[\u4e00-\u9fff]/.test(plainEn), `Expected neutral English quip, got: ${plainEn}`);
  });

  it('retains PetBondLedger dirty flag on transient SQLITE_BUSY and ignores prototype pollution keys', () => {
    let calls = 0, saved = null;
    const flaky = {
      getSetting: () => ({ version: 1, byCharacter: { __proto__: { xp: 999, interactions: 99 }, joi: { xp: 10, interactions: 2 } }, firstSeenDate: '2026-12-20', activeDays: 1, lastActiveDate: '2026-12-20', humorPct: 75 }),
      setSetting: (_k, v) => { calls++; if (calls === 1) throw new Error('SQLITE_BUSY'); saved = v; },
    };
    const ledger = new petBondMod.PetBondLedger({ storage: flaky, debounceMs: 5000 });
    ledger.record('joi', 'poke');
    ledger.flush();
    assert.equal(saved, null);
    ledger.flush();
    assert.ok(saved && saved.byCharacter.joi.xp === 12);
    assert.equal(Object.prototype.hasOwnProperty.call(saved.byCharacter, '__proto__'), false);
    ledger.close();
  });
});
