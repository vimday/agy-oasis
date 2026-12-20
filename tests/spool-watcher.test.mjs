import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const daemon = await loadWorkspaceModule('daemon');

test('SpoolTailer survives watcher.close() throwing inside watcher error handler and keeps polling', (t) => {
  const dir = makeTempDir('oasis-spool-watcher-');
  const file = path.join(dir, 'spool.jsonl');
  const watchers = [];
  const received = [];
  t.mock.timers.enable({ apis: ['setInterval'] });
  const watchMock = t.mock.method(fs, 'watch', () => {
    const watcher = Object.assign(new EventEmitter(), {
      close: t.mock.fn(() => {
        throw new Error('EBADF: watcher already closed');
      }),
    });
    watchers.push(watcher);
    return watcher;
  });

  const tailer = new daemon.SpoolTailer(file, (lines) => {
    received.push(...lines);
    return lines.length;
  });

  t.after(() => {
    tailer.close();
    watchMock.mock.restore();
    syncBuiltinESMExports();
    rmTempDir(dir);
  });

  syncBuiltinESMExports();
  tailer.start();
  assert.equal(watchers.length, 1);

  // Must not throw even though watcher.close() throws inside the error listener.
  assert.doesNotThrow(() => {
    watchers[0].emit('error', Object.assign(new Error('EMFILE'), { code: 'EMFILE' }));
  });
  assert.equal(watchers[0].close.mock.callCount(), 1);

  // Subsequent errors from the retired watcher must be ignored.
  assert.doesNotThrow(() => {
    watchers[0].emit('error', new Error('late error'));
  });
  assert.equal(watchers[0].close.mock.callCount(), 1);

  // Polling fallback must remain active and drain newly written lines.
  fs.writeFileSync(file, '{"v":2,"hookEventName":"SessionStart"}\n');
  t.mock.timers.tick(1500);
  assert.deepEqual(received, ['{"v":2,"hookEventName":"SessionStart"}']);
});
