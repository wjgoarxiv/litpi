import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openRows, readRows, skipRow } from '../lib/plan.mjs';
import { readState, stateDir } from '../lib/state.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

const PLAN = '# Goal\n\n- [x] 1. First\n- [ ] 2. Second\n  Check: `true`\n- [ ] 3. Third\n';
const PUSH = 'git push origin main';

/** A project with its own LitPi home; `exec` only writes down what it was asked to run. */
function setup(plans = { 'a.md': PLAN }) {
  const [cwd, home] = [1, 2].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  mkdirSync(join(cwd, 'plans'));
  for (const [name, text] of Object.entries(plans)) writeFileSync(join(cwd, 'plans', name), text);
  const ran = [];
  const said = [];
  const open = (session = 's1') => {
    const parts = createWorkflow({ home, exec: async (command, at) => { ran.push([command, at]); return { code: 0, output: 'fine' }; } });
    const event = { cwd, session, say: (text) => said.push(text) };
    return {
      ask: (prompt) => parts.agentStart({ prompt, ...event }),
      type: (text, source = 'interactive') => parts.prompt({ text, source, ...event }),
      bash: (command) => parts.toolCall({ tool: 'bash', input: { command }, ...event }),
      stop: () => parts.stop(event),
      begin: () => parts.sessionStart(event),
    };
  };
  const path = join(cwd, 'plans', 'a.md');
  return {
    cwd, ran, said, open, path,
    change: (from, to) => writeFileSync(path, readFileSync(path, 'utf8').replace(from, to)),
    run: () => readState(stateDir(cwd, home)).run,
  };
}

test('rows: ticks, reasons, code blocks and stray lines', () => {
  const text = `${PLAN}  IMPOSSIBLE: no such file\n\n## Notes\n  BLOCKED: belongs to no row\n\`\`\`\n- [ ] 9. an example\n\`\`\`\n  - [ ] indented, no row\n`;
  assert.deepEqual(readRows(text), [
    { title: '1. First', done: true, blocked: null },
    { title: '2. Second', done: false, blocked: null },
    { title: '3. Third', done: false, blocked: 'IMPOSSIBLE: no such file' },
  ]);
  assert.deepEqual(openRows(text).map((row) => row.title), ['2. Second']);
});
test('skipping a row keeps its other lines and drops its BLOCKED line', () => {
  const text = PLAN.replace('  Check', '  BLOCKED: waits\n  Check');
  assert.deepEqual(readRows(skipRow(text).text)[1], { title: '2. Second', done: false, blocked: 'IMPOSSIBLE: skipped by the user' });
  assert.match(skipRow(text).text, /Check: `true`\n- \[ \] 3/u);
  assert.equal(skipRow(text, 3).title, '3. Third');
  assert.equal(skipRow(text, 1), null);
});
test('a lit word names its skill, and naming one starts nothing', async () => {
  const { said, open, run } = setup();
  const { ask, type, stop, bash } = open();
  assert.match(await ask('lit plan a small tool'), /Read \/\S+\/litpi-plan\/SKILL\.md/u);
  assert.match(await ask('lit plan review plans/a.md'), /litpi-review\/SKILL\.md/u);
  assert.match(await ask('lit make it faster'), /litpi-loop\/SKILL\.md/u);
  assert.match(await ask('lit start work on the parser please'), /nothing was started/u);
  assert.deepEqual(await type('lit'), { handled: true });
  assert.deepEqual(await type('lit help'), { handled: true });
  assert.match(said[1], /lit review: /u);
  assert.equal(await stop(), null);
  assert.equal(run(), undefined);
  assert.equal(await bash(PUSH), null); // the guard belongs to a running plan
});
test('a prompt without lit may get one hint per skill, and none while a plan runs', async () => {
  const { open } = setup();
  const { ask } = open();
  for (const prompt of ['add a review column', 'hello', 'please lit start work']) assert.equal(await ask(prompt), null, prompt);
  assert.match(await ask('why does the login test fail?'), /litpi-debug\/SKILL\.md may fit/u);
  assert.equal(await ask('why is it slow now?'), null);
  assert.match(await ask('make a deck from notes.md'), /litpi-extras/u);
  assert.match(await open('s2').ask('why does the login test fail?'), /litpi-debug/u);
  await ask('lit start work');
  assert.equal(await ask('split this into a few clean commits'), null);
});
test('a started plan goes on until no row is open, and then the guard is off', async () => {
  const { open, change, run } = setup();
  const { ask, stop } = open();
  assert.match(await ask('lit start work plans/a.md'), /litpi-start-work/u);
  assert.match(await stop(), /2 open row.*2\. Second/u);
  change('- [ ] 2', '- [x] 2');
  assert.match(await stop(), /1 open row.*3\. Third/u);
  change('3. Third', '3. Third\n  IMPOSSIBLE: no input');
  assert.equal(await stop(), null);
  assert.equal(run(), undefined);
});
test('a turn that changed nothing in the plan pauses the run and keeps the guard', async () => {
  const { open, said, run } = setup();
  const { ask, stop, bash, type } = open();
  await ask('lit start-work');
  assert.ok(await stop());
  assert.equal(await stop(), null);
  assert.equal(run().status, 'paused');
  assert.match(said.at(-1), /lit resume/u);
  assert.match(await bash(PUSH), /parked/u);
  assert.match((await type('lit resume')).text, /resumed/u);
  assert.match(await stop(), /Second/u);
});
test('nothing starts without exactly one plan inside the project', async () => {
  const two = { 'a.md': PLAN, 'b.md': PLAN };
  const outside = setup().path;
  for (const [prompt, plans] of [['lit start work', two], ['lit start work', { 'done.md': '- [x] 1. Done\n' }], ['lit start work plans/none.md', two], [`lit start work ${outside}`, two]]) {
    const { open, run } = setup(plans);
    assert.match(await open().ask(prompt), /nothing was started/u);
    assert.equal(run(), undefined);
  }
  const { open } = setup(two);
  await open().ask('lit start work plans/a.md');
  assert.match(await open('s2').ask('lit start work plans/b.md'), /plans\/a\.md is still open/u);
});
test('a push is parked, the other rows go on, and the user’s word runs it once', async () => {
  const { cwd, open, change, ran, said, run } = setup();
  const { ask, stop, bash, type } = open();
  await ask('lit start work');
  assert.match(await bash(PUSH), /parked this as step 1/u);
  assert.match(await bash(PUSH), /parked this as step 1/u);
  assert.match(await bash('cat .env'), /refused/u);
  change('2. Second', '2. Second\n  BLOCKED: waits for approval of step 1');
  assert.match(await stop(), /1 open row.*Third/u);
  change('- [ ] 3', '- [x] 3');
  assert.equal(await stop(), null);
  assert.match(said.at(-1), /1 step.*\n {2}1\. \[x\] git push origin main/u);
  assert.deepEqual(ran, []);

  assert.equal(await type('lit approve x', 'extension'), null);
  assert.deepEqual(await type('lit approve'), { handled: true }); // the smaller word does not cover a push
  assert.deepEqual(ran, []);
  const [one, two] = await Promise.all([type('lit approve x'), open('s2').type('lit approve x')]);
  assert.deepEqual(ran, [[PUSH, cwd]]);
  assert.match(`${one.text}${two.text}`, /Step 1 ran once, exit 0/u);
  await type('lit approve x');
  assert.equal(ran.length, 1);
  change('- [ ] 2. Second\n  BLOCKED: waits for approval of step 1', '- [x] 2. Second');
  await type('lit resume');
  assert.equal(await stop(), null);
  assert.equal(run(), undefined);
});
test('a step the user has not seen is shown first, and a changed script is not run', async () => {
  const { cwd, open, ran, said } = setup();
  const { ask, bash, type } = open();
  const script = join(cwd, 'ship.sh');
  writeFileSync(script, 'git push\n');
  await ask('lit start work');
  await bash('sh ship.sh');
  assert.deepEqual(await type('lit approve x'), { handled: true });
  assert.match(said.at(-1), /sh ship\.sh/u);
  writeFileSync(script, 'git push --force\n');
  assert.match((await type('lit approve x')).text, /did not run: a file it uses changed/u);
  assert.deepEqual(ran, []);
  await type('lit approve x'); // shown again above, so this answers the new content
  assert.equal(ran.length, 1);
});
test('parking again after a change of the script takes the new content', async () => {
  const { cwd, open, ran } = setup();
  const { ask, bash, type } = open();
  const script = join(cwd, 'ship.sh');
  writeFileSync(script, 'git push\n');
  await ask('lit start work');
  await bash('sh ship.sh');
  writeFileSync(script, 'git push --tags\n');
  assert.match(await bash('sh ship.sh'), /step 1/u);
  await type('lit approve x');
  await type('lit approve x');
  assert.equal(ran.length, 1);
});
test('deny, skip-row, pause and cancel', async () => {
  const { open, ran, said, path, run } = setup();
  const { ask, bash, type, stop } = open();
  assert.deepEqual(await type('lit approve'), { handled: true });
  assert.match(said.at(-1), /no plan is running/u);
  await ask('lit start work');
  await bash(PUSH);
  assert.match((await type('lit deny')).text, /refused these steps: git push/u);
  await type('lit approve x');
  assert.deepEqual(ran, []);
  assert.match((await type('lit skip-row 3')).text, /3\. Third/u);
  assert.match(readFileSync(path, 'utf8'), /3\. Third\n {2}IMPOSSIBLE: skipped by the user/u);
  assert.deepEqual(await type('lit pause'), { handled: true });
  assert.equal(await stop(), null);
  assert.match(await bash(PUSH), /parked/u);
  assert.deepEqual(await type('lit cancel'), { handled: true });
  assert.equal(run(), undefined);
  assert.equal(await bash(PUSH), null);
  assert.equal(await type('lit approve this idea'), null);
});
test('another session is guarded, is told about the plan and can take it over', async () => {
  const { open, said } = setup();
  await open().ask('lit start work');
  const other = open('s2');
  await other.begin();
  assert.match(said.at(-1), /still open/u);
  assert.match(await other.bash(PUSH), /parked/u);
  assert.equal(await other.stop(), null);
  await other.type('lit resume');
  assert.match(await other.stop(), /Second/u);
});
test('the commits a plan allows are fixed when the user starts it', async () => {
  const { cwd, open, change } = setup({ 'a.md': `Run charter: commit on feat/one in .\n${PLAN}` });
  mkdirSync(join(cwd, '.git'));
  const branch = (name) => writeFileSync(join(cwd, '.git', 'HEAD'), `ref: refs/heads/${name}\n`);
  branch('feat/one');
  const { ask, bash } = open();
  await ask('lit start work');
  assert.equal(await bash('git commit -m x'), null);
  branch('main');
  change('commit on feat/one', 'commit on main');
  assert.match(await bash('git commit -m x'), /parked/u);
});
