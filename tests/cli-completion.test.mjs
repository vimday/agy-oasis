import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const { renderCompletionScript } = await loadWorkspaceModule('cli', 'usage');

// Exercise the generated functions in the actual shells, without loading the user's startup files.
for (const shell of ['bash', 'zsh']) {
  const args = shell === 'zsh' ? ['-f'] : ['--norc'];
  const installed = !spawnSync(shell, [...args, '-c', 'exit 0']).error;
  test(shell + ' completion offers values, filters consumed flags and accepts global options', { skip: !installed }, () => {
    const shim = shell === 'bash' ? `
      candidates() {
        COMP_WORDS=(agy-oasis "$@")
        COMP_CWORD=$#
        _agy_oasis_completions
        echo "\${COMPREPLY[*]}"
      }
    ` : `
      compdef() { :; }
      compadd() { shift; echo "$@"; }
      compset() { :; }
      candidates() {
        words=(agy-oasis "$@")
        CURRENT=$(($#+1))
        _agy_oasis
      }
    `;
    const complete = (argsText) => {
      const result = spawnSync(shell, args, {
        input: [shim, renderCompletionScript(shell), 'candidates ' + argsText].join('\n'), encoding: 'utf8',
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stderr, '');
      return result.stdout.trim().split(/\s+/);
    };
    assert.deepEqual(complete('usage --source ""'), ['app', 'cli', 't3', 'orca', 'acp', 'ssh']);
    assert.deepEqual(complete('usage --source cli --by ""'), ['model', 'source']);
    assert.deepEqual(complete('usage --source = cli --by ""'), ['model', 'source']);
    const once = complete('tui ""');
    assert.equal(once.filter((flag) => flag === '--no-color').length, 1);
    assert.deepEqual(complete('--no-color usage --today --by=model ""'), ['--json', '--source', '--compare', '--help']);
    assert.deepEqual(complete('scene zen ""'), ['--json', '--no-color', '--help']);
    assert.ok(!complete('journal --days 2 ""').includes('--days'));
    assert.ok(!complete('usage --days 2 ""').includes('--today'));
    if (shell === 'bash') assert.deepEqual(complete('usage --source=cl'), ['--source=cli']);
  });
}

test('fish uses explicit parameter completions and omits conflicting options', () => {
  const script = renderCompletionScript('fish');
  assert.match(script, /-l 'source' -x -a 'app cli t3 orca acp ssh'/);
  assert.match(script, /-l 'by' -x -a 'model source'/);
  assert.match(script, /not contains -- --days .*not contains -- --today .*' -l 'today'/);
  const check = spawnSync('fish', ['--no-config', '-n'], { input: script, encoding: 'utf8' });
  if (check.error?.code !== 'ENOENT') assert.equal(check.status, 0, check.stderr);
});
