import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const REPO = path.resolve(import.meta.dirname, '..');

function walkTsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      walkTsFiles(full, out);
    } else if (/\.(?:ts|tsx|mjs|js)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Valid protobuf wire-format BLOB (field 111, length-delimited 128 KiB) so decodeFields/decodeGeneration parse cleanly. */
function makeValidBigProtobufBlob(payloadBytes = 128 * 1024) {
  const tag = Buffer.from([0xfa, 0x06]); // (111 << 3) | 2 = 890
  const lenBytes = [];
  let n = payloadBytes;
  while (n >= 0x80) { lenBytes.push((n & 0x7f) | 0x80); n >>>= 7; }
  lenBytes.push(n);
  return Buffer.concat([tag, Buffer.from(lenBytes), Buffer.alloc(payloadBytes, 0x33)]);
}

describe('ro-sqlite keyset pagination GC/SIGSEGV safety', () => {
  it('bans node:sqlite .iterate() at compile time (SqliteStatement) and across all packages/', () => {
    const loaderSrc = fs.readFileSync(path.join(REPO, 'packages/store/src/sqlite-loader.ts'), 'utf8');
    assert.equal(/\biterate\s*\??\s*\(/.test(loaderSrc), false, 'SqliteStatement must not expose iterate()');
    const files = walkTsFiles(path.join(REPO, 'packages'));
    const offenders = [];
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/[^\n]*/gm, '');
      if (/(?:\?\.|\.)\s*iterate\s*(?:\?\.)?\s*\(/.test(src)) offenders.push(path.relative(REPO, file));
    }
    assert.deepEqual(offenders, [], `Found forbidden SQLite .iterate() calls in: ${offenders.join(', ')}`);
  });

  it('paginateByIdx handles empty, single, MIN_SAFE_INTEGER, fractional bounds, invalid pageSize, OR extraWhere, TEXT idx, and missing tables', async (t) => {
    const [storeMod, roOpen, roSqlite] = await Promise.all([
      loadWorkspaceModule('store', 'sqlite-loader'),
      loadWorkspaceModule('telemetry', 'ro-sqlite-open'),
      loadWorkspaceModule('telemetry', 'ro-sqlite'),
    ]);
    if (!storeMod.hasNodeSqlite) { t.skip('node:sqlite unavailable'); return; }
    const db = storeMod.openSqliteDatabase(':memory:');
    try {
      db.exec('CREATE TABLE items (idx INTEGER PRIMARY KEY, kind INTEGER, val TEXT)');
      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', null, null, 4)], []);

      const ins = db.prepare('INSERT INTO items (idx, kind, val) VALUES (?, ?, ?)');
      ins.run(Number.MIN_SAFE_INTEGER, 1, 'min');
      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', null, null, 4)].map((r) => r.idx), [Number.MIN_SAFE_INTEGER]);

      for (const idx of [-5, 0, 1, 2, 3, 4, 5, 6, 7]) ins.run(idx, idx % 2 === 0 ? 23 : 1, `v${idx}`);

      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', null, null, 4)].map((r) => r.idx), [Number.MIN_SAFE_INTEGER, -5, 0, 1, 2, 3, 4, 5, 6, 7]);
      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', 0, null, 4)].map((r) => r.idx), [0, 1, 2, 3, 4, 5, 6, 7]);
      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', 1.5, 5, 2)].map((r) => r.idx), [2, 3, 4]);
      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', Number.NaN, null, 4)], []);
      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', null, Number.POSITIVE_INFINITY, 4)], []);

      // Invalid pageSize inputs (0, -1, NaN, Infinity) safely clamp/default without SQL error
      for (const badSize of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
        assert.equal([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', '', 0, null, badSize)].length, 8);
      }

      // extraWhere with OR must be parenthesized so idx > ? applies to both branches across pages
      const orRows = [...roOpen.paginateByIdx(db, 'SELECT idx, val FROM items', 'kind = 23 OR idx = 3', 0, 6, 2)];
      assert.deepEqual(orRows.map((r) => r.idx), [0, 2, 3, 4]);

      // TEXT idx preserves SQLite storage-class ordering without numeric coercion duplication
      db.exec('CREATE TABLE txt (idx TEXT PRIMARY KEY, val TEXT)');
      const txtIns = db.prepare('INSERT INTO txt (idx, val) VALUES (?, ?)');
      for (const k of ['10', '2', '3', '4']) txtIns.run(k, k);
      assert.deepEqual([...roOpen.paginateByIdx(db, 'SELECT idx, val FROM txt', '', null, null, 2)].map((r) => r.idx), ['10', '2', '3', '4']);
    } finally {
      db.close();
    }

    // Missing gen_metadata table in conversation DB is handled gracefully
    const tmp = makeTempDir('oasis-ro-no-gen-');
    t.after(() => rmTempDir(tmp));
    const noGenPath = path.join(tmp, 'steps-only.db');
    const noGenDb = storeMod.openSqliteDatabase(noGenPath);
    try {
      noGenDb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); INSERT INTO steps VALUES (0, 1, 3, X\'\');');
    } finally { noGenDb.close(); }
    const decoded = roSqlite.readConversationDatabaseFile(noGenPath, { force: true });
    assert.ok(decoded && decoded.generations.length === 0 && decoded.times.size === 1);
  });

  it('survives large-BLOB reads & multi-page delta-scans under aggressive --expose-gc without SIGSEGV or ERR_INVALID_STATE', async (t) => {
    const storeMod = await loadWorkspaceModule('store', 'sqlite-loader');
    if (!storeMod.hasNodeSqlite) { t.skip('node:sqlite unavailable'); return; }
    const tmp = makeTempDir('oasis-ro-sqlite-gc-');
    t.after(() => rmTempDir(tmp));
    const dbPath = path.join(tmp, 'big-blobs.db');

    const db = storeMod.openSqliteDatabase(dbPath);
    try {
      db.exec(`
        PRAGMA journal_mode=WAL;
        CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
        CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);
      `);
      const bigBlob = makeValidBigProtobufBlob(128 * 1024);
      const smallMeta = Buffer.alloc(0);
      const insGen = db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)');
      const insStep = db.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, ?, ?, ?)');
      db.exec('BEGIN');
      for (let i = 0; i < 160; i++) insGen.run(i, bigBlob);
      for (let i = 0; i < 540; i++) {
        const isCp = i === 12 || i === 300;
        insStep.run(i, isCp ? 23 : 1, isCp ? (i === 12 ? 1 : 3) : 1, i % 4 === 0 ? bigBlob : smallMeta);
      }
      db.exec('COMMIT; PRAGMA wal_checkpoint(TRUNCATE);');
    } finally {
      db.close();
    }

    const scriptPath = path.join(tmp, 'gc-stress.mjs');
    fs.writeFileSync(scriptPath, `
      import assert from 'node:assert/strict';
      const helpers = await import(${JSON.stringify(new URL('./_helpers.mjs', import.meta.url).href)});
      const roSqlite = await helpers.loadWorkspaceModule('telemetry', 'ro-sqlite');
      const roOpen = await helpers.loadWorkspaceModule('telemetry', 'ro-sqlite-open');
      const storeMod = await helpers.loadWorkspaceModule('store', 'sqlite-loader');
      const dbPath = ${JSON.stringify(dbPath)};

      // 1. Direct mid-iteration GC pressure matching the native SIGSEGV repro (3 x 128 KiB BLOBs x 400 rows)
      const mem = storeMod.openSqliteDatabase(':memory:');
      try {
        mem.exec('CREATE TABLE t (idx INTEGER PRIMARY KEY, a BLOB, b BLOB, c BLOB)');
        const ins = mem.prepare('INSERT INTO t VALUES (?, ?, ?, ?)');
        const big = Buffer.alloc(128 * 1024, 42);
        mem.exec('BEGIN');
        for (let i = 0; i < 400; i++) ins.run(i, big, big, big);
        mem.exec('COMMIT');
        for (let round = 0; round < 6; round++) {
          let seen = 0;
          for (const row of roOpen.paginateByIdx(mem, 'SELECT idx, a, b, c FROM t', '', null, null, 64)) {
            assert.equal(row.a.length, 128 * 1024);
            seen++;
            if (seen % 16 === 0) globalThis.gc?.();
          }
          assert.equal(seen, 400);
        }
      } finally { mem.close(); }

      // 2. Repeated full readConversationDatabaseFile scans across gen (64) & steps (256) page boundaries under GC
      for (let round = 0; round < 6; round++) {
        const churn = Array.from({ length: 64 }, () => Buffer.alloc(64 * 1024, round));
        globalThis.gc?.();
        const res = roSqlite.readConversationDatabaseFile(dbPath, { force: true });
        assert.ok(res, 'round ' + round + ' must decode without swallowing ERR_INVALID_STATE');
        assert.equal(res.generations.length, 160, 'all 160 gen_metadata rows across 3 pages decoded');
        assert.equal(res.times.size, 540, 'all 540 steps rows across 3 pages decoded');
        assert.deepEqual(res.checkpointSteps, [300], 'unfinished status=1 checkpoint at 12 excluded until completed');
        assert.equal(churn.length, 64);
        globalThis.gc?.();
      }

      // 3. Multi-page delta-scan (>260 new steps + in-place step_type=23 completion at idx=12 < stepFloor) under GC
      const rw = storeMod.openSqliteDatabase(dbPath);
      try {
        rw.exec('BEGIN');
        rw.prepare('UPDATE steps SET status = 3 WHERE idx = 12').run();
        const insStep = rw.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, ?, ?, ?)');
        for (let i = 540; i < 840; i++) insStep.run(i, 1, 3, Buffer.alloc(0));
        rw.exec('COMMIT; PRAGMA wal_checkpoint(TRUNCATE);');
      } finally { rw.close(); }
      globalThis.gc?.();
      const delta = roSqlite.readConversationDatabaseFile(dbPath);
      assert.ok(delta && delta.times.size === 840 && delta.checkpointSteps.length === 2 && delta.checkpointSteps[0] === 12);
      console.log('GC_STRESS_OK');
    `);

    const stdout = execFileSync(process.execPath, ['--expose-gc', scriptPath], {
      cwd: REPO,
      encoding: 'utf8',
      timeout: 60_000,
    });
    assert.ok(stdout.includes('GC_STRESS_OK'), 'GC stress child exited 0 and decoded all pages cleanly');
  });
});
