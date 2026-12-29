import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import path from 'node:path';
import { build } from 'esbuild';
import { loadWorkspaceModule, ROOT, makeTempDir, rmTempDir } from './_helpers.mjs';

const { ensureHubStudioInjected } = await loadWorkspaceModule('daemon', 'open-studio');

test('a cold Hub can render and unmount the bundled Studio, without starting Sidecar UI', async t => {
  const tmp = makeTempDir('oasis-cold-studio-');
  t.after(() => rmTempDir(tmp));
  const bundle = path.join(tmp, 'studio-ui.js');
  await build({
    entryPoints: [path.join(ROOT, 'packages/studio-ui/src/entry.tsx')],
    tsconfig: path.join(ROOT, 'tsconfig.base.json'), outfile: bundle, globalName: 'OasisStudio',
    bundle: true, format: 'iife', platform: 'browser', minify: true,
  });
  let executions = 0, mounts = 0;
  const scope = vm.createContext({
    __OasisStage: {}, console, TextEncoder, TextDecoder, setTimeout, clearTimeout, atob, btoa, URL,
    document: { getElementById() { mounts++; }, readyState: 'complete' },
  });
  const manager = {
    getAttachedHubIds: () => ['other', 'requested'],
    async evaluateTarget(id, code) {
      assert.equal(id, 'requested');
      if (code.includes('var OasisStudio=')) executions++;
      return vm.runInContext(code, scope);
    },
  };
  const inject = () => ensureHubStudioInjected(manager, 'requested', undefined, bundle);
  assert.equal((await inject()).loaded, true);
  const studio = scope.OasisStudio;
  assert.equal(typeof studio.renderEmbeddedStudio, 'function');
  assert.equal(typeof studio.unmountEmbeddedStudio, 'function');
  assert.match(studio.STUDIO_CSS, /oasis-shell/);
  assert.equal((await inject()).loaded, true);
  assert.equal(scope.OasisStudio, studio);
  assert.equal(executions, 1);
  scope.OasisStudio = { renderEmbeddedStudio() {} };
  assert.equal((await inject()).loaded, true);
  assert.equal(typeof scope.OasisStudio.unmountEmbeddedStudio, 'function');
  vm.runInContext('delete globalThis.__OasisStage; delete globalThis.OasisStudio;', scope);
  assert.equal((await inject()).loaded, false);
  assert.equal(mounts, 0);

  // When loadNativeStudio arrives via HTTP fallback (`studio-http`), inject into ALL attached hubs
  const scopes = {
    'hub-a': vm.createContext({ __OasisStage: {}, console, TextEncoder, TextDecoder, setTimeout, clearTimeout, atob, btoa, URL, document: { getElementById() { mounts++; }, readyState: 'complete' } }),
    'hub-b': vm.createContext({ __OasisStage: {}, console, TextEncoder, TextDecoder, setTimeout, clearTimeout, atob, btoa, URL, document: { getElementById() { mounts++; }, readyState: 'complete' } }),
  };
  const multiMgr = {
    getAttachedHubIds: () => ['hub-a', 'hub-b'],
    async evaluateTarget(id, code) { return vm.runInContext(code, scopes[id]); },
  };
  const multiRes = await ensureHubStudioInjected(multiMgr, 'studio-http', undefined, bundle);
  assert.equal(multiRes.loaded, true);
  assert.equal(typeof scopes['hub-a'].OasisStudio?.renderEmbeddedStudio, 'function');
  assert.equal(typeof scopes['hub-b'].OasisStudio?.renderEmbeddedStudio, 'function');
});
