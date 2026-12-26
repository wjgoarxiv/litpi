// A script from before the run is trusted by its age. A clock that is set back makes what the run writes look that old, so
// from then on every script counts as the run's own. Only Date.now is shifted here; the clock of the machine stays as it is.
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { readState, stateDir } from '../lib/state.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

const { now } = Date;
const clockAt = (ahead) => { Date.now = () => now() + ahead; };
afterEach(() => { Date.now = now; });
const MINUTE = 60_000;
// No word of it says push, and a script counted as old is judged by its words only. So its age decides what happens here.
const HIDDEN = "import { spawnSync } from 'node:child_process';\nconst sub = ['pu', 'sh'].join('');\nspawnSync('git', [sub]);\n";

/** A plan started with the clock `ahead` ms ahead, in a project whose `old.mjs` and package were there before. */
async function started(ahead) {
  const [cwd, home] = [1, 2].map(() => mkdtempSync(join(tmpdir(), 'litpi-clock-')));
  mkdirSync(join(cwd, 'plans'));
  writeFileSync(join(cwd, 'plans', 'a.md'), '- [ ] 1. First\n');
  writeFileSync(join(cwd, 'old.mjs'), HIDDEN);
  mkdirSync(join(cwd, 'node_modules', 'tool'), { recursive: true });
  writeFileSync(join(cwd, 'node_modules', 'tool', 'cli.mjs'), HIDDEN);
  await new Promise((next) => { setTimeout(next, 10); }); // the start is later than these files
  const parts = createWorkflow({ home, exec: async () => ({ code: 0, output: '' }) });
  const event = { cwd, session: 's1', say: () => {} };
  clockAt(ahead);
  assert.match(await parts.agentStart({ prompt: 'lit start work', ...event }), /the user started the plan/u);
  const folder = stateDir(cwd, home);
  return {
    folder,
    run: () => readState(folder).run,
    write: () => writeFileSync(join(cwd, 'new.mjs'), HIDDEN),
    bash: (command) => parts.toolCall({ tool: 'bash', input: { command }, ...event }),
    tool: () => parts.toolCall({ tool: 'write', input: { path: 'new.mjs', content: HIDDEN }, ...event }),
    drop: () => { rmSync(cwd, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); },
  };
}

test('a script written while the clock is behind the start waits for the user, like any script of the run', async () => {
  const { write, bash, run, drop } = await started(10 * MINUTE);
  clockAt(0);
  write();
  assert.match(await bash('node new.mjs') ?? '', /parked this as step 1/u);
  assert.match(await bash('node old.mjs') ?? '', /parked this as step 2/u);
  assert.equal(await bash('node node_modules/tool/cli.mjs'), null, 'what an installer put there is still not the work of the run');
  assert.equal(run().clockBack, true);
  drop();
});
test('it still waits after the clock has passed the start again, when a file tool saw the clock behind', async () => {
  const { write, bash, tool, run, drop } = await started(10 * MINUTE);
  clockAt(0);
  assert.equal(await tool(), null);
  write();
  clockAt(20 * MINUTE);
  assert.match(await bash('node new.mjs') ?? '', /parked/u);
  assert.equal(run().clockBack, true);
  drop();
});
test('with a steady clock a script from before the run still runs, and nothing is saved', async () => {
  const { bash, tool, folder, drop } = await started(0);
  const before = readdirSync(folder);
  assert.equal(await tool(), null);
  assert.equal(await bash('node old.mjs'), null);
  assert.deepEqual(readdirSync(folder), before);
  drop();
});
test('when the state cannot be saved, the call is still judged the strict way', { skip: process.getuid?.() === 0 }, async () => {
  const { bash, folder, drop } = await started(10 * MINUTE);
  clockAt(0);
  chmodSync(folder, 0o500);
  try {
    await assert.rejects(bash('node old.mjs'), /EACCES/u); // it would be parked, and that cannot be saved either
    assert.equal(await bash('node node_modules/tool/cli.mjs'), null);
  } finally { chmodSync(folder, 0o700); }
  drop();
});
