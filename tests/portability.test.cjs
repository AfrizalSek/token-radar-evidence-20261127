const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');

test('main tests use portable OS temp paths and pass without TMPDIR', () => {
  const root = resolve(__dirname, '..');
  const source = readFileSync(resolve(root, 'tests/main.test.ts'), 'utf8');
  assert.doesNotMatch(source, /\/home\/ubuntu\/\.hermes\/cache\/scratch/);
  const env = {...process.env};
  delete env.TMPDIR;
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--test', 'tests/main.test.ts'], {
    cwd: root, env, encoding: 'utf8', timeout: 120000,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /pass 4/);
  assert.match(result.stdout, /fail 0/);
});
