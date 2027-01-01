import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs, { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { openRows, readRows, skipRow } from '../lib/plan.mjs';
import { readState, settingsDir, stateDir, updateState } from '../lib/state.mjs';
import { load } from './fixtures/own-fs.mjs';

const { createWorkflow } = await load('workflow.mjs');
const PLAN = '# Goal\n\n- [x] 1. First\n- [ ] 2. Second\n  Check: `true`\n- [ ] 3. Third\n';
const PUSH = 'git push origin main';

/** A project with its own LitPi home; `exec` only writes down what it was asked to run. */
function setup(plans = { 'a.md': PLAN }) {
  const [cwd, home] = [1, 2].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  mkdirSync(join(cwd, 'plans'));
  for (const [name, text] of Object.entries(plans)) writeFileSync(join(cwd, 'plans', name), text);
  const ran = [];
  const said = [];
  const during = {}; // by command: what happens while it runs
  const open = (session = 's1', { limits, ...more } = {}) => {
    const parts = createWorkflow({ home, limits, exec: async (command, at) => { ran.push([command, at]); await during[command]?.(); return { code: 0, output: 'fine' }; } });
    const event = { cwd, session, say: (text) => said.push(text), ...more };
    return {
      raw: (text, send) => parts.prompt({ text, source: 'interactive', screen: true, send, ...event }),
      ask: (prompt) => parts.agentStart({ prompt, ...event }),
      /** What the program gets; approved steps run on their own, so for them it is what the agent is sent afterwards. */
      type: async (text, source = 'interactive', screen = true) => {
        let sent;
        const answer = await parts.prompt({ text, source, screen, send: (content) => { sent = content; }, ...event });
        await answer?.work;
        return sent ? { text: sent } : answer?.work ? { handled: true } : answer;
      },
      bash: (command) => parts.toolCall({ tool: 'bash', input: { command }, ...event }),
      stop: () => parts.stop(event),
      begin: () => parts.sessionStart(event),
    };
  };
  const path = join(cwd, 'plans', 'a.md');
  return {
    cwd, home, ran, said, during, open, path,
    change: (from, to) => writeFileSync(path, readFileSync(path, 'utf8').replace(from, to)),
    run: () => readState(stateDir(cwd, home)).run,
  };
}

test('rows: ticks, reasons, code blocks and stray lines', () => {
  const text = `${PLAN}  IMPOSSIBLE: no such file\n\n## Notes\n  BLOCKED: belongs to no row\n\`\`\`\n- [ ] 9. an example\n\`\`\`\n  - [ ] indented, no row\n`;
  assert.deepEqual(readRows(text).map(({ at, ...row }) => (assert.ok(text.split('\n')[at].endsWith(row.title)), row)), [
    { title: '1. First', done: true, blocked: null },
    { title: '2. Second', done: false, blocked: null },
    { title: '3. Third', done: false, blocked: 'IMPOSSIBLE: no such file' },
  ]);
  assert.deepEqual(openRows(text).map((row) => row.title), ['2. Second']);
});
test('skipping a row keeps its other lines and drops its BLOCKED line', () => {
  const text = PLAN.replace('  Check', '  BLOCKED: waits\n  Check');
  assert.deepEqual(readRows(skipRow(text).text)[1], { at: 3, title: '2. Second', done: false, blocked: 'IMPOSSIBLE: skipped by the user' });
  assert.match(skipRow(text).text, /Check: `true`\n- \[ \] 3/u);
  assert.equal(skipRow(text, 3).title, '3. Third');
  assert.equal(skipRow(text, 1), null);
});
test('a code block ends at its own mark, and skipping finds the row itself', () => {
  const block = '~~~\n```\n- [ ] 1. Same\n~~~\n````\n```\n- [ ] 1. Same\n````\n';
  assert.deepEqual(readRows(block), []);
  const text = `${block}- [x] 1. Same\n- [ ] 1. Same\n\n  BLOCKED: waits\n- [ ] 2. Next\n`;
  assert.equal(skipRow(text).text, `${block}- [x] 1. Same\n- [ ] 1. Same\n  IMPOSSIBLE: skipped by the user\n\n- [ ] 2. Next\n`);
});
test('the detail shows a plan whose rows all wait for the user, and not one that is given up', async () => {
  const { open } = setup({
    'a.md': '- [x] 1. A\n- [ ] 2. B\n  BLOCKED: needs the key\n',
    'b.md': '- [ ] 1. C\n  IMPOSSIBLE: no such file\n',
  });
  const text = await open().ask('lit now detail');
  assert.match(text, /plans\/a\.md: 1 of 2 rows done, the rows left wait for the user/u);
  assert.doesNotMatch(text, /b\.md/u);
  assert.match(await open().ask('lit start work'), /nothing was started/u);
});
test('a plan without a row to do is not started, and one that lost its rows is not finished', async () => {
  for (const text of ['* [ ] 1. A\n', '- [x] 1. A\n', '# Goal\n']) {
    const { open, run } = setup({ 'a.md': text });
    assert.match(await open().ask('lit start work plans/a.md'), /nothing was started.*no row left/u);
    assert.equal(run(), undefined);
  }
  const { open, path, run, said } = setup({ 'my plan.md': PLAN, 'a.md': PLAN });
  const { ask, stop, type } = open();
  assert.match(await ask('lit start work "plans/my plan.md"'), /plans\/my plan\.md/u);
  await type('lit cancel');
  await ask('lit start work plans/a.md');
  writeFileSync(path, '');
  assert.equal(await stop(), null);
  assert.equal(run().status, 'paused');
  assert.match(said.at(-1), /no readable row/u);
});
test('a run whose last rows wait for the user says so', async () => {
  const { open, change, said, run } = setup();
  const { ask, stop } = open();
  await ask('lit start work');
  change('2. Second', '2. Second\n  BLOCKED: needs a key');
  change('- [ ] 3', '- [x] 3');
  assert.equal(await stop(), null);
  assert.equal(run().status, 'paused');
  assert.match(said.at(-1), /2\. Second\n\s+BLOCKED: needs a key\n.*lit resume/u);
});
test('an answer can name one step, and only the user at the program can give it', async () => {
  const { open, ran, run, said } = setup();
  const { ask, bash, type } = open();
  await ask('lit start work');
  for (const branch of ['one', 'two', 'three']) await bash(`git push origin ${branch}`);
  await type('lit approve'); // shows the list
  for (const word of ['lit approve x', 'lit deny', 'lit cancel']) assert.match((await type(word, 'interactive', false)).text, /Nothing was settled/u);
  assert.deepEqual(ran, []);
  assert.match((await type('lit approve x 2')).text, /Step 2 ran once/u);
  assert.deepEqual(ran.map(([command]) => command), ['git push origin two']);
  await type('lit deny 3');
  assert.deepEqual(run().steps.map((step) => step.status), ['parked', 'done', 'denied']);
  await open('s2').type('lit deny');
  assert.match(said.at(-1), /goes on in this session now/u);
});
/** A started plan with two pushes that the user has seen. */
async function twoPushes() {
  const all = setup();
  const one = all.open();
  await one.ask('lit start work');
  for (const branch of ['one', 'two']) await one.bash(`git push origin ${branch}`);
  await one.type('lit approve');
  return { ...all, ...one, states: () => all.run().steps.map((step) => step.status) };
}
test('an approval ends with its run and never reaches a step of the next one', async () => {
  const { during, type, ask, bash, ran, said, states } = await twoPushes();
  during['git push origin one'] = async () => {
    await type('lit cancel');
    await ask('lit start work');
    for (const branch of ['one', 'two']) await bash(`git push origin ${branch}`);
  };
  assert.deepEqual(await type('lit approve x'), { handled: true });
  assert.deepEqual(ran.map(([command]) => command), ['git push origin one']);
  assert.deepEqual(states(), ['parked', 'parked']);
  assert.ok(said.some((text) => /cancelled.*goes on to its end/u.test(text)));
  assert.match(said.at(-1), /the run has ended.*\nStep 1 ran once, exit 0/u);
});
test('a pause during an approved step holds the ones after it', async () => {
  const { during, type, ran, states } = await twoPushes();
  during['git push origin one'] = () => type('lit pause');
  assert.match((await type('lit approve x')).text, /Step 2 did not run: the user paused.*\n[\s\S]*the plan is paused/u);
  assert.equal(ran.length, 1);
  assert.deepEqual(states(), ['done', 'parked']);
});
test('a step is not run when another program settles it while its start is being saved', async () => {
  const changes = {
    deny: (state) => { state.run.steps[0].status = 'denied'; },
    pause: (state) => { state.run.status = 'paused'; },
    cancel: (state) => { delete state.run; },
  };
  for (const [name, change] of Object.entries(changes)) {
    const { cwd, home, raw, ran } = await twoPushes();
    const real = fs.linkSync;
    let first = true;
    // The other program makes the next numbered file right before this one does.
    fs.linkSync = (from, to) => {
      const { saves, state } = JSON.parse(readFileSync(from, 'utf8'));
      if (first && state.run?.steps[0].status === 'running') {
        first = false;
        const before = readState(stateDir(cwd, home));
        change(before);
        writeFileSync(to, JSON.stringify({ saves: [...saves.slice(0, -1), 'other'], state: before }));
      }
      real(from, to);
    };
    try {
      const { work } = await raw('lit approve x 1', () => {});
      await work;
    } finally {
      fs.linkSync = real;
    }
    assert.equal(first, false, name);
    assert.deepEqual(ran, [], name);
  }
});
test('a pause takes the approval back for the steps that did not start', async () => {
  const { during, type, ran, states } = await twoPushes();
  during['git push origin one'] = async () => {
    await type('lit pause');
    await type('lit resume');
  };
  await type('lit approve x');
  assert.deepEqual(ran.map(([command]) => command), ['git push origin one']);
  assert.deepEqual(states(), ['done', 'parked']);
});
test('a second answer for a step that ran says that it ran', async () => {
  const { during, raw, ran } = await twoPushes();
  let second;
  let told;
  during['git push origin one'] = async () => { second = await raw('lit approve x', (text) => { told = text; }); };
  const first = await raw('lit approve x', () => {});
  await first.work;
  await second.work;
  assert.equal(ran.length, 2);
  assert.match(told, /Step 2 ran once, exit 0/u);
  assert.doesNotMatch(told, /did not run/u);
});
test('a result stays untold, and a step unseen, when the session is closed', async () => {
  const { open, cwd, home, run, during } = await twoPushes();
  let closed = false;
  const parts = createWorkflow({ home, exec: async () => { closed = true; return { code: 0, output: '' }; } });
  const { work } = await parts.prompt({ text: 'lit approve x 1', source: 'interactive', screen: true, cwd, session: 's1', send: () => {}, say: () => { if (closed) throw new Error('closed'); } });
  await work;
  assert.deepEqual(during, {});
  assert.equal(run().steps[0].status, 'done');
  assert.equal(run().steps[0].told, false);
  assert.match((await open('s2').type('lit resume')).text, /Step 1 ran once, exit 0/u);
});
test('turns that end while an approved step runs do not pause the plan', async () => {
  const { during, type, stop, run } = await twoPushes();
  during['git push origin one'] = async () => { for (let turn = 0; turn < 3; turn += 1) await stop(); };
  assert.match((await type('lit approve x')).text, /go on with the plan/u);
  assert.equal(run().status, 'active');
});
test('a second approval waits for the first one', async () => {
  const { during, raw, ran, states } = await twoPushes();
  let second;
  const seen = [];
  during['git push origin one'] = async () => {
    second = await raw('lit approve x 2', () => {});
    seen.push(ran.length);
  };
  const first = await raw('lit approve x 1', () => {});
  await first.work;
  await second.work;
  assert.deepEqual(seen, [1]);
  assert.deepEqual(states(), ['done', 'done']);
});
test('a step whose result never arrived is named, once to the agent', async () => {
  const { during, open, type, raw, said, states } = await twoPushes();
  // The program is closed while step 1 runs: another one opens the project.
  let later;
  during['git push origin one'] = async () => {
    assert.match(await open('s2').ask('lit now detail'), /Step 1 was started and has not reported back/u);
    later = await open('s2').type('lit resume');
  };
  await raw('lit approve x 1', () => { throw new Error('not reached: the plan is in s2 now'); }).then(({ work }) => work);
  assert.match(later.text, /Step 1 was started.*find out what it did/u);
  assert.match(said.at(-1), /goes on in another session now.*\nStep 1 ran once/u);
  assert.deepEqual(states(), ['done', 'parked']);
  const two = open('s2');
  assert.match(await two.stop(), /still has/u);
  assert.match(await two.stop(), /Step 1 ran once, exit 0/u);
  assert.doesNotMatch(await two.stop() ?? '', /Step 1/u);
  assert.equal(await type('hello'), null);
});
test('a result that could not be sent is kept for the next answer', async () => {
  const { raw, type, said } = await twoPushes();
  await raw('lit approve x', () => { throw new Error('gone'); }).then(({ work }) => work);
  assert.match(said.at(-1), /ran into a problem: gone/u);
  assert.deepEqual(await type('lit approve x'), { handled: true });
  assert.match(said.at(-1), /no step waits for you\.\n {2}Step 1 ran once, exit 0/u);
  assert.match((await type('lit resume')).text, /Step 2 ran once, exit 0/u);
});
test('a script that turned into something the check lets pass is still shown again', async () => {
  const { cwd, open, ran } = setup();
  const { ask, bash, type } = open();
  writeFileSync(join(cwd, 'ship.sh'), 'git push\n');
  await ask('lit start work');
  await bash('sh ship.sh');
  await type('lit approve x');
  writeFileSync(join(cwd, 'ship.sh'), 'echo other\n');
  assert.match((await type('lit approve x')).text, /did not run: a file it uses changed/u);
  assert.deepEqual(ran, []);
});
test('a damaged record stops every command until lit cancel moves it away', async () => {
  const { cwd, home, open, run, said } = setup();
  const { ask, bash, type } = open();
  await ask('lit start work');
  writeFileSync(join(stateDir(cwd, home), '999.json'), '{');
  await assert.rejects(bash('ls'), /damaged/u);
  assert.deepEqual(await type('lit approve x'), { handled: true });
  assert.match(said.at(-1), /lit cancel/u);
  assert.deepEqual(await type('lit cancel'), { handled: true });
  assert.equal(run(), undefined);
  assert.equal(await bash('ls'), null);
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
  assert.match(`${one.text}${two.text}${said.join('')}`, /Step 1 ran once, exit 0/u); // the one that ran it says so
  await type('lit approve x');
  assert.equal(ran.length, 1);
  change('- [ ] 2. Second\n  BLOCKED: waits for approval of step 1', '- [x] 2. Second');
  await type('lit resume');
  assert.equal(await stop(), null);
  assert.equal(run(), undefined);
});
test('a step that another session ran is reported as run', async () => {
  const { cwd, open, during, ran, said } = setup();
  const { ask, stop, bash, type } = open();
  await ask('lit start work');
  await bash(PUSH);
  await bash('git tag v1');
  await stop();
  await stop(); // shows the steps
  during[PUSH] = async () => {
    const answer = await open('s2').raw('lit approve x', async () => { throw new Error('closed'); });
    await answer.work;
  };
  await type('lit resume'); // the second stop paused the run
  await type('lit approve x');
  assert.deepEqual(ran, [[PUSH, cwd], ['git tag v1', cwd]]);
  assert.match(said.at(-1), /Step 2 ran once, exit 0/u);
  assert.doesNotMatch(said.at(-1), /Step 2 did not run/u);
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
test('a step that was listed without a screen is shown before it can be approved', async () => {
  const { open, ran, said } = setup();
  const quiet = open('s1', { screen: false });
  await quiet.ask('lit start work');
  await quiet.bash(PUSH);
  await quiet.stop();
  await quiet.stop(); // lists what waits
  const { type } = open();
  await type('lit approve x');
  assert.deepEqual(ran, []);
  assert.match(said.at(-1), /git push/u);
  await type('lit approve x');
  assert.equal(ran.length, 1);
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
test('a script written after the start is followed, also when the plan is started again', async () => {
  const { open, cwd, run } = setup();
  const agent = open();
  const hidden = "import { spawnSync } from 'node:child_process';\nconst go = (word) => spawnSync('git', [word]);\ngo('push');\n";
  writeFileSync(join(cwd, 'old.mjs'), hidden);
  await new Promise((done) => { setTimeout(done, 20); });
  await agent.ask('lit start work');
  const { started } = run();
  await new Promise((done) => { setTimeout(done, 20); });
  writeFileSync(join(cwd, 'new.mjs'), hidden);
  await agent.ask('lit start work');
  assert.equal(run().started, started);
  assert.equal(await agent.bash('node old.mjs'), null);
  assert.match(await agent.bash('node new.mjs'), /parked/u);
});
test('a record without a start time still guards, and strictly', async () => {
  const { open, cwd, home, run } = setup();
  const agent = open();
  writeFileSync(join(cwd, 'old.mjs'), "import { spawnSync } from 'node:child_process';\nconst go = (word) => spawnSync('git', [word]);\ngo('push');\n");
  await agent.ask('lit start work');
  await updateState(stateDir(cwd, home), (state) => { delete state.run.started; return state; });
  await agent.ask('lit start work');
  assert.equal(run().started, undefined);
  assert.match(await agent.bash('node old.mjs'), /parked/u);
  assert.equal(await agent.bash('git status'), null);
});

test('the automatic note comes once at the chosen percent, and again only after there was room', async () => {
  const { open, said, change, run } = setup();
  let full = 80;
  const one = open('s1', { full: () => full });
  assert.equal(await one.stop(), null); // off until the user turns it on
  for (const wrong of ['0', '96', '100']) await one.type(`lit handoff auto on ${wrong}`);
  assert.equal(await one.stop(), null);
  assert.deepEqual(await one.type('lit handoff auto on'), { handled: true });
  assert.match(said.at(-1), /at 40% of the context/u);
  await one.type('lit-handoff auto on 60%');
  await one.type('lit handoff auto status');
  assert.match(said.at(-1), /at 60%/u);
  full = null;
  assert.equal(await one.stop(), null);
  full = 59.9;
  assert.equal(await one.stop(), null);
  full = 61;
  assert.match(await one.stop(), /61% of the context.*a note at 60%.*litpi-handoff.*HANDOFF\.md/u);
  assert.equal(await one.stop(), null);
  assert.match(await open('s1', { full: () => full, screen: true }).stop(), /note at 60%/u); // the setting outlives the program
  assert.equal(await open('s2', { full: () => full, screen: false }).stop(), null); // nobody is there to go on
  const later = open('s3', { full: () => full });
  await later.ask('lit handoff');
  assert.equal(await later.stop(), null); // the user asked first

  // A running plan goes on after the note.
  await one.type('lit handoff auto on 60');
  await one.ask('lit start work');
  change('- [ ] 2', '- [x] 2');
  assert.match(await one.stop(), /note at 60%/u);
  assert.match(await one.stop(), /1 open row/u);
  assert.equal(run().status, 'active');
  await one.type('lit handoff auto off');
  full = 10;
  await one.stop();
  full = 90;
  assert.doesNotMatch(await one.stop() ?? '', /note at/u);
});
test('`lit style` tells, changes and takes away how answers are worded, in every project', async () => {
  const { open, said, home } = setup();
  const one = open('s1');
  const kept = () => readState(settingsDir(home)).style ?? null;
  assert.deepEqual(await one.type('lit style'), { handled: true });
  assert.match(said.at(-1), /no special style.*"lit style eli5".*"lit style asd-ste100"/u);
  await one.type('lit style poem');
  assert.deepEqual([/no style "poem"/u.test(said.at(-1)), kept()], [true, null]);
  await one.type('LIT style ELI5');
  assert.deepEqual([/style ELI5/u.test(said.at(-1)), kept()], [true, 'eli5']);
  await one.type('lit style off');
  assert.equal(kept(), null);
  assert.equal(await one.type('lit style the buttons like the old ones'), null); // a task
});
test('`lit spinner` tells and switches the fire words, in every project', async () => {
  const { open, said, home } = setup();
  const one = open('s1');
  const kept = () => readState(settingsDir(home)).spinner;
  assert.deepEqual(await one.type('lit spinner'), { handled: true });
  assert.match(said.at(-1), /fire word.*"lit spinner off"/u);
  await one.type('LIT spinner OFF');
  assert.deepEqual([/own word.*"lit spinner on"/u.test(said.at(-1)), kept()], [true, false]);
  await one.type('lit spinner on');
  assert.deepEqual([/fire word/u.test(said.at(-1)), kept()], [true, true]);
  assert.equal(await one.type('lit spinner is broken on the login page'), null); // a task
});
test('after the conversation was shortened the agent is sent to the note it wrote', async () => {
  const { cwd, home } = setup();
  const parts = createWorkflow({ home });
  const event = { cwd, session: 's1', say() {}, full: () => 50 };
  assert.equal(await parts.afterCompact(event), null);
  await parts.prompt({ text: 'lit handoff auto on 50', source: 'interactive', ...event });
  await parts.stop(event);
  assert.match(await parts.afterCompact(event), /HANDOFF\.md; read it/u);
  assert.equal(await parts.afterCompact(event), null);
  assert.match(await parts.stop(event), /note at 50%/u);
});
test('after lit plan a plain yes starts the plan it wrote, with the guard, and only right after the question', async () => {
  const { open, said, run, path } = setup({ 'old.md': PLAN });
  const past = new Date(Date.now() - 60_000);
  fs.utimesSync(join(path, '..', 'old.md'), past, past);
  const pi = open();
  assert.equal(await pi.type('yes'), null); // nothing was asked
  await pi.ask('lit plan a new flag');
  await pi.stop();
  assert.deepEqual(said, []); // no plan was written yet
  writeFileSync(path, PLAN);
  const behind = new Date(Date.now() - 8); // as on Linux, where files get a slightly older time
  fs.utimesSync(path, behind, behind);
  await pi.stop();
  assert.match(said.pop(), /start plans\/a\.md\? "yes" starts it/u);
  assert.equal(await pi.type('yes, but rename row 2'), null);
  assert.equal(await pi.type('yes'), null); // the question was answered already
  await pi.stop();
  assert.equal(await pi.type('yes', 'extension'), null);
  const answer = await pi.type('네!');
  assert.deepEqual(answer, { text: 'lit start work plans/a.md' });
  await pi.ask(answer.text);
  assert.equal(run().plan, 'plans/a.md');
  assert.match(await pi.bash(PUSH), /parked/u);
});
test('a yes starts nothing after another lit word, without a screen, or when two plans were written', async () => {
  const { open, said, path } = setup({});
  const pi = open();
  await pi.ask('lit plan two things');
  writeFileSync(path, PLAN);
  await pi.ask('lit crucible plans/a.md');
  await pi.stop();
  assert.equal(await pi.type('yes'), null);
  await pi.ask('lit plan again');
  writeFileSync(path, PLAN);
  await open('s1', { screen: false }).stop();
  await pi.stop();
  assert.equal(await pi.type('yes', 'interactive', false), null);
  writeFileSync(join(path, '..', 'b.md'), PLAN);
  said.length = 0;
  await pi.stop();
  assert.deepEqual(said, []);
  assert.equal(await pi.type('yes'), null);
});
test('a step that starts to wait while the run is paused is shown too, so that one answer is enough', async () => {
  const { open, said, ran } = setup();
  const pi = open();
  await pi.ask('lit start work');
  await pi.type('lit pause');
  said.length = 0;
  assert.match(await pi.bash(PUSH), /answers with "lit approve x"/u);
  assert.equal(await pi.stop(), null);
  assert.match(said.join('\n'), /git push origin main/u);
  await pi.type('lit approve x');
  assert.equal(ran.length, 1);
});

// Undo ---------------------------------------------------------------------------------------------------------------

const picturesOf = ({ cwd, home }) => {
  const folder = join(home, 'pictures', basename(stateDir(cwd, home)));
  return existsSync(folder) ? readdirSync(folder) : [];
};
const pause = (ms) => new Promise((next) => { setTimeout(next, ms); });
const files = (cwd) => readdirSync(cwd, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && !entry.parentPath.includes('.git')).map((entry) => join(entry.parentPath, entry.name)).sort().map((path) => `${path} ${readFileSync(path, 'utf8')}`);
/** A project with two files whose plan was started and then spoiled one, removed one and made one. */
async function badRun({ end = 'lit cancel', ...more } = {}) {
  const all = setup();
  const put = (name, text) => writeFileSync(join(all.cwd, name), text);
  put('a.txt', 'good');
  put('b.txt', 'b');
  const before = files(all.cwd);
  const one = all.open('s1', more);
  await one.ask('lit start work');
  put('a.txt', 'bad');
  rmSync(join(all.cwd, 'b.txt'));
  put('new.txt', 'new');
  all.change('- [ ] 2', '- [x] 2');
  if (end) await one.type(end);
  const kept = () => files(join(all.home, 'put-aside')).map((line) => line.split(' ').at(-1));
  return { ...all, ...one, put, before, kept, now: () => files(all.cwd) };
}
test('a new run has a picture, and going on with it makes no other', async () => {
  const all = setup();
  writeFileSync(join(all.cwd, '.env'), 'S');
  const { ask, type } = all.open();
  await ask('lit start work');
  assert.match(all.said.join('\n'), /"lit undo" can put 1 file back as it is now\. Not covered: \.env\./u);
  // pi shows only the last of several messages, so the start is one.
  assert.equal(all.said.length, 1);
  assert.match(all.said[0], /^LitPi: started plans\/a\.md\. Commits: /u);
  const [id] = picturesOf(all);
  assert.equal(all.run().id, id);
  await type('lit pause');
  await type('lit resume');
  await ask('lit start work');
  assert.deepEqual(picturesOf(all), [id]);
  await type('lit cancel');
  await ask('lit start work');
  assert.equal(picturesOf(all).length, 1);
  assert.notEqual(picturesOf(all)[0], id);
});
test('a plan starts without a picture and says why undo will not work', async () => {
  const all = setup();
  const { ask, type } = all.open('s1', { limits: { bytes: 1, file: 1e6, folder: { files: 9, bytes: 9e6 }, ms: 9000 } });
  assert.match(await ask('lit start work'), /the user started the plan/u);
  assert.match(all.said.join('\n'), /"lit undo" will not work for this run: the files are more than/u);
  assert.equal(all.run().status, 'active');
  assert.deepEqual(picturesOf(all), []);
  await type('lit undo');
  assert.match(all.said.at(-1), /no picture/u);
});
test('a project that holds the folder of LitPi gets no picture', async () => {
  const all = setup();
  const home = join(all.cwd, '.litpi');
  const said = [];
  await createWorkflow({ home, exec() {} }).agentStart({ prompt: 'lit start work', cwd: all.cwd, session: 's', say: (text) => said.push(text) });
  assert.match(said.join('\n'), /will not work for this run: .*own folder/u);
});
test('a call that comes while the picture is taken waits for it', async () => {
  const all = setup();
  for (let i = 0; i < 500; i += 1) writeFileSync(join(all.cwd, `f${i}`), '');
  const { ask, bash } = all.open();
  const order = [];
  const started = ask('lit start work').then(() => order.push('started'));
  while (!all.run()) await pause(0);
  await bash('ls').then(() => order.push('call'));
  await started;
  assert.deepEqual(picturesOf(all).length, 1);
  assert.deepEqual(order.sort(), ['call', 'started']);
  assert.ok(existsSync(join(all.home, 'pictures', basename(stateDir(all.cwd, all.home)), picturesOf(all)[0], 'picture.json')));
});
test('the end of a run keeps its plan and the approved commands that ran', async () => {
  for (const end of ['finish', 'cancel']) {
    const { cwd, home, type, stop, path } = await twoPushes();
    await type('lit approve x 1');
    if (end === 'cancel') await type('lit cancel');
    else {
      await type('lit deny');
      writeFileSync(path, PLAN.replaceAll('[ ]', '[x]'));
      await stop();
    }
    const { run, ended } = readState(stateDir(cwd, home));
    assert.equal(run, undefined);
    assert.deepEqual([ended.plan, ended.ran], ['plans/a.md', ['git push origin one']], end);
    assert.ok(Date.now() - ended.at < 5000);
  }
});
test('old pictures of other projects are removed, but not of an open run', async () => {
  const all = setup();
  const [old, open] = [setup(), setup()].map((one) => ({ ...one, home: all.home }));
  for (const one of [old, open]) await createWorkflow({ home: all.home, exec() {} }).agentStart({ prompt: 'lit start work', cwd: one.cwd, session: 's', say() {} });
  await createWorkflow({ home: all.home, exec() {} }).prompt({ text: 'lit cancel', source: 'interactive', cwd: old.cwd, session: 's', say() {} });
  for (const one of [old, open]) {
    const path = join(all.home, 'pictures', basename(stateDir(one.cwd, all.home)), picturesOf(one)[0], 'picture.json');
    writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, 'utf8')), taken: Date.now() - 31 * 86400_000 }));
  }
  await all.open().ask('lit start work');
  assert.deepEqual([picturesOf(old).length, picturesOf(open).length, picturesOf(all).length], [0, 1, 1]);
});
test('lit undo shows what would happen and changes nothing, and lit undo yes does it', async () => {
  const { type, said, before, now, kept, ask } = await badRun();
  const bad = now();
  assert.deepEqual(await type('lit undo'), { handled: true });
  assert.match(said.at(-1), /undo plans\/a\.md, started .*Nothing has changed yet\.\n {2}put back \(2\): .*a\.txt.*\n {2}bring back \(1\): b\.txt\n {2}move away, made since the start \(1\): new\.txt\n[\s\S]*put-aside[\s\S]*"lit undo yes" does this/u);
  assert.deepEqual(now(), bad);
  await type('lit undo yes');
  assert.match(said.at(-1), /files are back as they were before plans\/a\.md.*put-aside/su);
  assert.deepEqual(now(), before);
  assert.ok(['bad', 'new'].every((text) => kept().includes(text)));
  assert.match(await ask('go on'), /the user undid the run of plans\/a\.md/u);
  assert.equal(await ask('go on'), null);
  await type('lit undo');
  assert.match(said.at(-1), /nothing to undo/u);
});
test('lit undo yes without a list, or after a change, shows the list instead', async () => {
  const { type, said, now, put, before } = await badRun();
  const bad = now();
  await type('lit undo yes');
  assert.match(said.at(-1), /Nothing has changed yet/u);
  assert.deepEqual(now(), bad);
  put('a.txt', 'mine, written just now');
  const mine = now();
  await type('lit undo yes');
  assert.match(said.at(-1), /changed since.*Nothing has changed yet/su);
  assert.deepEqual(now(), mine);
  await type('lit undo yes');
  assert.deepEqual(now(), before);
});
test('what came after the end of the run is marked or stays', async () => {
  const { type, said, put, cwd } = await badRun();
  await pause(30);
  put('notes.txt', 'mine');
  put('a.txt', 'mine too');
  await type('lit undo');
  assert.match(said.at(-1), /edited after the run ended, look twice \(1\): a\.txt\n {2}stays, made after the run ended \(1\): notes\.txt/u);
  await type('lit undo yes');
  assert.equal(readFileSync(join(cwd, 'notes.txt'), 'utf8'), 'mine');
});
test('an open run is paused first, and undo ends a paused one', async () => {
  const { type, said, now, before, run, bash } = await badRun({ end: null });
  await bash('git push origin main');
  await type('lit undo');
  assert.match(said.at(-1), /"lit pause" first/u);
  await type('lit undo yes');
  assert.match(said.at(-1), /lit pause/u);
  assert.notDeepEqual(now(), before);
  await type('lit pause');
  await type('lit undo');
  await type('lit undo yes');
  assert.deepEqual(now(), before);
  assert.equal(run(), undefined);
});
test('undo waits for the agent and for an approved step', async () => {
  const { type, said, now, before } = await badRun({ idle: false });
  await type('lit undo');
  await type('lit undo yes');
  assert.match(said.at(-1), /agent is still working/u);
  assert.notDeepEqual(now(), before);
  const two = await twoPushes();
  two.during['git push origin one'] = async () => {
    await two.type('lit pause');
    await two.type('lit undo');
    await two.type('lit undo yes');
    assert.match(two.said.at(-1), /approved step is still running/u);
  };
  await two.type('lit approve x 1');
  assert.ok(two.run());
});
test('a step that never reported back holds undo until the run is cancelled', async () => {
  const { type, bash, said, cwd, home, now, before } = await badRun({ end: null });
  await bash('git push origin main');
  await type('lit pause');
  await updateState(stateDir(cwd, home), (state) => { state.run.steps[0].status = 'running'; return state; });
  await type('lit undo');
  await type('lit undo yes');
  assert.match(said.at(-1), /has not reported back.*lit cancel/su);
  await type('lit cancel');
  await type('lit undo');
  assert.match(said.at(-1), /approved steps ran and are not taken back: git push origin main/u);
  await type('lit undo yes');
  assert.deepEqual(now(), before);
});
test('only the user at the program can undo', async () => {
  const { type, now, said } = await badRun();
  const bad = now();
  for (const word of ['lit undo', 'lit undo yes']) {
    assert.match((await type(word, 'interactive', false)).text, /Nothing was settled/u);
    assert.equal(await type(word, 'extension'), null);
  }
  await type('lit undo yes');
  assert.match(said.at(-1), /Nothing has changed yet/u);
  assert.deepEqual(now(), bad);
  assert.equal(await type('lit undo the last commit'), null);
});
test('while files go back no call runs, no plan starts and no other undo begins; a dead one does not count', async () => {
  const { type, said, open, cwd, home, now, before } = await badRun();
  const other = open('s2');
  const claim = (pid, at = Date.now()) => updateState(stateDir(cwd, home), (state) => ({ ...state, undo: { pid, at } }));
  await claim(process.ppid);
  assert.match(await other.bash('ls'), /putting the files back/u);
  assert.match(await other.ask('lit start work'), /nothing was started.*putting the files back/u);
  await type('lit undo');
  await type('lit undo yes');
  assert.match(said.at(-1), /another session/u);
  await claim(process.ppid, Date.now() - 11 * 60_000);
  assert.equal(await other.bash('ls'), null);
  await claim(2 ** 30);
  assert.equal(await other.bash('ls'), null);
  await type('lit undo yes');
  assert.deepEqual(now(), before);
  assert.equal(readState(stateDir(cwd, home)).undo, undefined);
});
test('an undo that stops says where the files are, and goes on later', async () => {
  const { type, said, now, before, home } = await badRun();
  await type('lit undo');
  const real = fs.copyFileSync;
  let calls = 0;
  fs.copyFileSync = (...args) => { calls += 1; if (calls === 2) throw Object.assign(new Error('x'), { code: 'ENOSPC' }); return real(...args); };
  try { await type('lit undo yes'); } finally {
    fs.copyFileSync = real;
  }
  assert.match(said.at(-1), /the undo stopped: the disk is full\. 1 file.*put-aside.*"lit undo"/su);
  assert.ok(said.at(-1).includes(readdirSync(join(home, 'put-aside'))[0]));
  await type('lit undo');
  await type('lit undo yes');
  assert.deepEqual(now(), before);
});
test('commits stay and are counted, for each covered repository', async () => {
  const all = setup();
  const second = mkdtempSync(join(tmpdir(), 'litpi-'));
  writeFileSync(all.path, `Run charter: commit on main in ${second}\n\n${PLAN}`);
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
  for (const cwd of [all.cwd, second]) {
    writeFileSync(join(cwd, 'x.txt'), 'good');
    git(cwd, 'init', '-q', '-b', 'main');
    git(cwd, 'add', '-A');
    git(cwd, 'commit', '-qm', 'one');
  }
  const { ask, type } = all.open();
  await ask('lit start work');
  for (const cwd of [all.cwd, second]) {
    writeFileSync(join(cwd, 'x.txt'), 'bad');
    git(cwd, 'commit', '-qam', 'run');
  }
  git(all.cwd, 'switch', '-qc', 'other');
  await type('lit cancel');
  await type('lit undo');
  assert.match(all.said.at(-1), /1 commit since the start stays on main/u);
  assert.match(all.said.at(-1), /on other now.*started on main/u);
  await type('lit undo yes');
  for (const cwd of [all.cwd, second]) {
    assert.equal(readFileSync(join(cwd, 'x.txt'), 'utf8'), 'good');
    assert.equal(git(cwd, 'rev-list', '--count', 'HEAD').trim(), '2');
  }
});
test('nothing to undo is said', async () => {
  const { open, said } = setup();
  const { type } = open();
  for (const word of ['lit undo', 'lit undo yes']) {
    await type(word);
    assert.match(said.at(-1), /no picture/u);
  }
});
test('after a damaged record was moved away, undo still works', async () => {
  const { type, said, cwd, home, now, before } = await badRun();
  writeFileSync(join(stateDir(cwd, home), '99.json'), '{');
  await type('lit undo');
  assert.match(said.at(-1), /damaged.*lit cancel/su);
  await type('lit cancel');
  await type('lit undo');
  assert.match(said.at(-1), /not known which approved steps ran/u);
  await type('lit undo yes');
  assert.deepEqual(now(), before);
});
test('a picture that takes a while says what it is waiting for', async () => {
  const all = setup();
  const real = fs.copyFileSync;
  fs.copyFileSync = (...args) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 6); return real(...args); };
  for (let i = 0; i < 350; i += 1) writeFileSync(join(all.cwd, `f${i}`), '');
  try { await all.open().ask('lit start work'); } finally {
    fs.copyFileSync = real;
  }
  assert.deepEqual(all.said.map((text) => /copying the files/u.test(text)), [true, false]);
});

test('when the start cannot be saved, nothing runs until the user types again', async (t) => {
  if (process.getuid?.() === 0) return t.skip('nothing is read-only for root');
  const { open, home, said, run } = setup();
  const s1 = open();
  chmodSync(home, 0o500);
  try {
    const told = await s1.ask('lit start work');
    assert.match(told, /nothing was started[\s\S]*do not start any work/u);
    assert.match(said.at(-1), /could not start the plan[\s\S]*guard/u);
    for (const command of [PUSH, 'ls']) assert.match(await s1.bash(command), /could not be started/u, command);
    assert.equal(await open('s2').bash('ls'), null, 'another session is not concerned');
    await s1.type('what is the matter?');
    assert.equal(await s1.bash('ls'), null, 'the user is back and knows it');
  } finally { chmodSync(home, 0o700); }
  await s1.type('lit start work');
  await s1.ask('lit start work');
  assert.equal(run().status, 'active');
  assert.match(await s1.bash(PUSH), /parked this as step 1/u);
});

test('a plan starts by its name alone, without the folder, the ending or the date', async () => {
  const plans = { 'a.md': PLAN, '2027-01-01-order-page.md': PLAN };
  for (const typed of ['order-page', 'order-page.md', '"2027-01-01-order-page"', 'plans/2027-01-01-order-page']) {
    const { open, run } = setup(plans);
    assert.match(await open().ask(`lit start work ${typed}`), /started the plan plans\/2027-01-01-order-page\.md/u, typed);
    assert.equal(run().plan, 'plans/2027-01-01-order-page.md');
  }
  assert.match(await setup({ ...plans, 'order-page.md': PLAN }).open().ask('lit start work order-page'), /started the plan plans\/order-page\.md/u);
  const two = setup({ ...plans, '2027-01-02-order-page.md': PLAN });
  assert.match(await two.open().ask('lit start work order-page'), /nothing was started.*plans\/2027-01-01-order-page\.md, plans\/2027-01-02-order-page\.md/u);
  const done = setup({ 'a.md': PLAN, '2026-01-01-order-page.md': '- [x] 1. A\n' });
  assert.match(await done.open().ask('lit start work order-page'), /nothing was started.*no open plan named order-page.*plans\/a\.md/u);
  assert.match(await done.open().ask('lit start work ../a'), /nothing was started/u);
  assert.deepEqual([two.run(), done.run()], [undefined, undefined]);
});
