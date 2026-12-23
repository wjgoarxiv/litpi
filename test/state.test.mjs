import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { readState, stateDir, tryUpdate, updateState } from '../lib/state.mjs';

const folder = () => join(mkdtempSync(join(tmpdir(), 'litpi-')), 'state');
const add = (state) => ({ count: (state.count ?? 0) + 1 });

test('a change is kept, a null change saves nothing, and the files are private', async () => {
  const dir = folder();
  assert.deepEqual(readState(dir), {});
  assert.deepEqual(await updateState(dir, add), { count: 1 });
  await updateState(dir, () => null);
  assert.deepEqual(readdirSync(dir), ['1.json']);
  assert.deepEqual(readState(dir), { count: 1 });
  if (process.platform !== 'win32') {
    assert.equal(statSync(dir).mode & 0o777, 0o700);
    assert.equal(statSync(join(dir, '1.json')).mode & 0o777, 0o600);
  }
});
test('the writer that comes second redoes its change', async () => {
  const dir = folder();
  let first = true;
  await updateState(dir, (state) => {
    if (first) {
      first = false;
      assert.ok(tryUpdate(dir, add));
    }
    return add(state);
  });
  assert.deepEqual(readState(dir), { count: 2 });
});
test('a writer that slept while its number was used and tidied away does not count that save', async () => {
  const dir = folder();
  tryUpdate(dir, add);
  let first = true;
  await updateState(dir, (state) => {
    if (first) {
      first = false;
      for (let turn = 0; turn < 20; turn += 1) assert.ok(tryUpdate(dir, add));
      assert.ok(!existsSync(join(dir, '2.json')));
    }
    return add(state);
  });
  assert.deepEqual(readState(dir), { count: 22 });
});
test('what a dead writer left behind stops nobody, and is removed when old', async () => {
  const dir = folder();
  mkdirSync(dir);
  for (const name of ['old.tmp', 'new.tmp']) writeFileSync(join(dir, name), '{"half');
  utimesSync(join(dir, 'old.tmp'), 1, 1);
  await updateState(dir, add);
  assert.deepEqual(readdirSync(dir).sort(), ['1.json', 'new.tmp']);
});
test('nothing is written after the wait has run out', async () => {
  const dir = folder();
  await assert.rejects(updateState(dir, add, -1), /nothing was changed/u);
  assert.deepEqual(readdirSync(dir), []);
});
test('a damaged record is an error and is not replaced', async () => {
  for (const text of ['{"half', '{"saves":[],"state":null}', '[]']) {
    const dir = folder();
    mkdirSync(dir);
    writeFileSync(join(dir, '1.json'), text);
    assert.throws(() => readState(dir), /damaged/u);
    await assert.rejects(updateState(dir, add), /damaged/u);
    assert.deepEqual(readdirSync(dir), ['1.json']);
  }
});
test('a linked state folder is refused', { skip: process.platform === 'win32' }, async () => {
  const dir = folder();
  symlinkSync(tmpdir(), dir);
  await assert.rejects(updateState(dir, add), /not a plain folder/u);
});
test('each project has its own folder outside the project', () => {
  const [one, two, home] = [1, 2, 3].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  assert.notEqual(stateDir(one, home), stateDir(two, home));
  assert.equal(stateDir(join(one, '.'), home), stateDir(one, home));
  assert.ok(stateDir(one, home).startsWith(home));
});
test('eight writers at once lose no change', async () => {
  const dir = folder();
  const script = new URL('../scripts/race.mjs', import.meta.url);
  await Promise.all(Array.from({ length: 8 }, (_, at) => new Promise((done, fail) => {
    new Worker(script, { argv: [dir, `w${at}`, '10'] }).on('error', fail).on('exit', done);
  })));
  const { total, by } = readState(dir);
  assert.equal(total, 80);
  assert.deepEqual(Object.values(by), Array(8).fill(10));
});
