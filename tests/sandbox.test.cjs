const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {chmodSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join, resolve} = require('node:path');

// The grader materializes files as 0444 and directories as 0555 before /bot:ro.
function setTreeModes(dir, fileMode, dirMode) {
  chmodSync(dir, 0o755);
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) setTreeModes(path, fileMode, dirMode);
    else chmodSync(path, fileMode);
  }
  chmodSync(dir, dirMode);
}

test('final build writes proof and dossier from a grader-sealed 0444/0555 snapshot', () => {
  const root = resolve(__dirname, '..');
  const sandbox = mkdtempSync(join(tmpdir(), 'radar-sealed-'));
  const bot = join(sandbox, 'bot');
  const output = join(sandbox, 'output');
  try {
    for (const name of ['main.ts', 'excluded.ts', 'model.ts', 'farm.ts', 'contracts.ts', 'evidence', 'dashboard', 'screenshots', 'vendor']) {
      cpSync(join(root, name), join(bot, name), {recursive:true});
    }
    setTreeModes(bot, 0o444, 0o555);
    const result = spawnSync(process.execPath, [join(bot, 'main.ts'), '--input', join(root, 'fixtures/snapshot.json'), '--output', output], {
      encoding:'utf8', timeout:110000,
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(statSync(join(output, 'dashboard')).mode & 0o200, 'output dashboard must remain owner-writable');
    assert.ok(existsSync(join(output, 'dashboard/0-proof.txt')));
    const dossier = JSON.parse(readFileSync(join(output, 'dossier.json'), 'utf8'));
    assert.equal(dossier.schema, 'makefun/dossier/v1');
    assert.equal(dossier.images.length, 4);
    assert.match(result.stdout, /FINAL:/);
    assert.equal(statSync(join(bot, 'dashboard')).mode & 0o222, 0, 'source must remain sealed');
  } finally {
    setTreeModes(sandbox, 0o644, 0o755);
    rmSync(sandbox, {recursive:true, force:true});
  }
});
