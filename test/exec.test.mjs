import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { exec } from '../lib/exec.mjs';

const alive = (id) => {
  try { process.kill(id, 0); return true; } catch { return false; }
};

test('a step answers its exit code and its output', async () => {
  assert.deepEqual(await exec('echo out; echo err >&2; exit 3', tmpdir()), { code: 3, output: 'out\nerr' });
});
test('the limit also stops what the step started', async () => {
  const { code, output } = await exec('sleep 30 & echo $!; wait', tmpdir(), 600);
  assert.match(code, /^stopped after/u);
  assert.match(output, /^\d+$/u);
  await new Promise((done) => { setTimeout(done, 200); });
  assert.equal(alive(Number(output)), false);
});
test('something left in the background does not hold the answer back', async () => {
  const start = Date.now();
  const { code, output } = await exec('sleep 4 & echo $!', tmpdir());
  assert.equal(code, 0);
  assert.ok(Date.now() - start < 3000);
  process.kill(Number(output));
});
