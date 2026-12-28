import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { bash, endTree, exec } from '../lib/exec.mjs';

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
test('on Windows the limit also ends what lost its parent', () => {
  const calls = [];
  const lists = ['31\r\n32\n', ''];
  endTree(7, 'LITPI_STEP=m', 'bash.exe', (program, args) => { calls.push([program, ...args]); return { stdout: program === 'taskkill' ? null : lists.shift() }; });
  assert.deepEqual(calls.filter(([program]) => program === 'taskkill'), [['taskkill', '/pid', '7', '/t', '/f'], ['taskkill', '/pid', '31', '/pid', '32', '/t', '/f']]);
  assert.deepEqual(calls.at(-1).slice(-1), ['LITPI_STEP=m']);
});
test("on Windows a step runs in Git's bash, not in the one of the Linux subsystem", () => {
  const has = (...files) => (file) => files.includes(file);
  const system = 'C:\\Windows\\System32';
  const git = 'C:\\Program Files\\Git';
  const windows = (exists, path = `${system};${git}\\cmd`) => bash({ platform: 'win32', path, exists });
  assert.equal(windows(has(`${system}\\bash.exe`, `${git}\\cmd\\git.exe`, `${git}\\bin\\bash.exe`)), `${git}\\bin\\bash.exe`);
  assert.equal(windows(has('D:\\msys\\bash.exe'), 'D:\\msys'), 'D:\\msys\\bash.exe');
  assert.equal(windows(has(`${system}\\bash.exe`)), null);
  assert.equal(bash({ platform: 'linux' }), 'bash');
});
