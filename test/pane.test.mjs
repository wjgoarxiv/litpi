import assert from 'node:assert/strict';
import { existsSync, lutimesSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import { createCore } from '../lib/core.mjs';
import { createLive } from '../lib/live.mjs';
import { between } from '../lib/native.mjs';
import { connectOmp } from '../lib/omp.mjs';
import { connectPi } from '../lib/pi.mjs';
import { settingsDir, updateState } from '../lib/state.mjs';

// The file each session keeps for the list in Tern's sidebar.
let home;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'litpi-pane-'));
  process.env.LITPI_HOME = home;
  process.env.TERN_PANE = '7';
  for (const name of Object.keys(process.env)) if (between({ [name]: '1' })) delete process.env[name]; // the tests may run in tmux
});
const folder = () => join(home, 'tern');
const file = () => join(folder(), '7.json');
const read = () => JSON.parse(readFileSync(file(), 'utf8'));

let count = 0;
/** A session in a program whose core tells `facts`. */
function chat(connect = connectPi, facts = {}) {
  const handlers = {};
  const id = `chat-${count += 1}`;
  const ctx = {
    cwd: '/work/signup', getContextUsage: () => ({ percent: 41.6, contextWindow: 200000 }),
    ui: { setWidget() {}, notify() {} }, sessionManager: { getSessionId: () => id, getBranch: () => [] },
  };
  connect({ on: (name, handler) => { (handlers[name] ??= []).push(handler); }, sendMessage() {}, getAllTools: () => [], registerTool() {} },
    createCore({ status: () => ({ run: null, word: null, handoff: null, ...facts }), agentStart: () => 'context' }, null));
  return { id, async fire(name, event = {}) {
    let answer;
    for (const handler of handlers[name] ?? []) answer = await handler(event, ctx) ?? answer;
    await new Promise((done) => { setImmediate(done); });
    return answer;
  } };
}
const says = (text, stopReason = 'stop') => ({ messages: [{ role: 'assistant', stopReason, content: [{ type: 'text', text }] }] });
const RUN = { name: 'signup-page', done: 2, total: 5, next: '3. Show an error', waiting: 0, waitsForX: false, mine: true, paused: false };

test('a pane with a long number has its file too, and one left there goes like any other', async () => {
  for (const pane of ['8589934745', '115964116994']) { // the second window of Tern counts from 2^33 on
    process.env.TERN_PANE = pane;
    await chat().fire('session_start');
    const long = join(folder(), `${pane}.json`);
    assert.equal(JSON.parse(readFileSync(long, 'utf8')).pane, Number(pane));
    utimesSync(long, 1, 1);
  }
  process.env.TERN_PANE = '7';
  await chat().fire('session_start');
  assert.deepEqual(readdirSync(folder()), ['7.json']);
});

test('a file that was taken away is there again with the next event, although nothing changed', async () => {
  const { fire } = chat();
  await fire('session_start');
  rmSync(file());
  await fire('session_start');
  assert.equal(read().state, 'idle');
});

for (const [name, connect] of [['pi', connectPi], ['oh-my-pi', connectOmp]]) {
  test(`${name}: the file of a pane follows the chat from its start to its end`, async () => {
    const { id, fire } = chat(connect);
    const from = Date.now();
    await fire('session_start');
    const { began, at, ...first } = read();
    assert.deepEqual(first, { version: 1, pane: 7, session: id, folder: 'signup', state: 'idle', since: null, work: null, stage: null, done: null, total: null, question: null, helpers: [], percent: 42 });
    assert.ok(began <= from && at >= from);
    if (process.platform !== 'win32') assert.deepEqual([statSync(file()).mode & 0o777, statSync(folder()).mode & 0o777], [0o600, 0o700]);
    await fire('input', { text: 'lit fix the crash' });
    await fire('turn_start');
    const works = read();
    assert.deepEqual([works.state, works.work, works.stage], ['working', 'lit loop', 'pin']);
    assert.ok(works.since >= from);
    await fire('tool_execution_start', { toolCallId: 'h', toolName: 'task', args: { tasks: [{ name: 'code' }, { name: 'tests' }] } });
    await fire('tool_execution_update', { toolCallId: 'h', toolName: 'task', partialResult: { details: { progress: [{ id: 'code', status: 'running' }, { id: 'tests', status: 'completed' }] } } });
    const [helper, ...more] = read().helpers;
    assert.deepEqual([helper.name, more], ['code', []]);
    assert.ok(helper.at >= from);
    await fire('tool_execution_end', { toolCallId: 'h', toolName: 'task' });
    await fire('agent_end', says('It works now.\n\n**Shall I use `CSV` for the export?**'));
    const asks = read();
    assert.deepEqual([asks.state, asks.question, asks.helpers], ['waiting', 'Shall I use CSV for the export?', []]);
    await fire('turn_start');
    await fire('agent_end', says('Done.'));
    assert.deepEqual([read().state, read().question], ['idle', null]);
    assert.ok(read().since >= asks.since, 'since when it is finished');
    assert.deepEqual(readdirSync(folder()), ['7.json'], 'no half file stays');
    await fire('session_shutdown');
    assert.ok(!existsSync(file()));
  });
}

test('a turn that failed is told, and one the user broke off is not', async () => {
  const { fire } = chat();
  for (const [reason, state] of [['error', 'failed'], ['aborted', 'idle']]) {
    await fire('turn_start');
    await fire('agent_end', says('', reason));
    assert.equal(read().state, state);
  }
});

test('a plan shows how far it is, and what the user can type stands where the question does', async () => {
  const facts = { run: RUN };
  const { fire } = chat(connectPi, facts);
  await fire('turn_start');
  assert.deepEqual([read().state, read().work, read().stage, read().done, read().total, read().blocked], ['working', 'signup-page', 'work', 2, 5, undefined]);
  facts.run = { ...RUN, blocked: 2 };
  await fire('turn_start');
  assert.equal(read().blocked, 2);
  for (const [run, question] of [
    [{ waiting: 2, waitsForX: true }, 'lit approve x runs them · lit deny drops them'],
    [{ paused: true }, 'lit resume goes on · lit cancel ends it'],
    [{}, 'next ▸ 3. Show an error'],
  ]) {
    facts.run = { ...RUN, ...run, blocked: 2 };
    await fire('agent_end', says('Row 2 is done.'));
    assert.deepEqual([read().state, read().question], ['waiting', question]);
  }
});

test('a question in a window of its own is told while its tool runs', async () => {
  for (const [args, question] of [
    [{ questions: [{ id: 'a', question: 'Which database?' }] }, 'Which database?'],
    [{ html: '<form><fieldset><legend>Which <b>port</b>?</legend><input name="p"></fieldset></form>' }, 'Which port?'],
    [{ html: '<form></form>' }, null],
  ]) {
    const { fire } = chat(connectOmp);
    await fire('turn_start');
    await fire('tool_execution_start', { toolCallId: 'a', toolName: 'ask', args });
    assert.deepEqual([read().state, read().question], ['waiting', question]);
    await fire('tool_execution_end', { toolCallId: 'a', toolName: 'ask' });
    assert.equal(read().state, 'working');
  }
});

test('a question is one short line without Markdown and without secrets', () => {
  const asked = (text) => {
    const live = createLive();
    live.answered(text);
    return live.question;
  };
  assert.equal(asked('Fixed. The tests pass. Shall I push it?'), 'Shall I push it?');
  assert.equal(asked('- **Which one**, `a.txt` or `b`? '), 'Which one, a.txt or b?');
  assert.equal(asked('고쳤습니다. 어느 형식으로 할까요？'), '어느 형식으로 할까요？');
  assert.equal(asked('Shall I go on?\n\nDone.'), null);
  const long = asked(`Shall I ${'really '.repeat(30)}do it?`);
  assert.ok([...long].length <= 80 && long.endsWith('…'), long);
  // Put together here, so that no scanner takes this file for one with a key in it.
  for (const made of [['sk', 'made-up-key-1234567890'], ['ghp', 'madeupmadeup1234']]) assert.equal(asked(`Is ${made.join(made[0] === 'sk' ? '-' : '_')} right?`), 'Is *** right?');
  assert.equal(asked(`Is ${'0a1b'.repeat(10)} right?`), 'Is *** right?');
  assert.equal(asked(`Is ${['password', ' made-up'].join(':')} right?`), 'Is password: *** right?');
  assert.equal(asked(`Use https://${['me', 'x1'].join(':')}@host.example/x ?`), 'Use https://***@host.example/x ?');
  const plain = 'Keep 2026-12-31-card-list-readme-and-more in src/a/long/path/to/file2.mjs?';
  assert.equal(asked(plain), plain);
});

test('without a plain number of a pane nothing is written', async () => {
  for (const pane of [undefined, '', '../7', '7 8', '7'.repeat(20)]) {
    delete process.env.TERN_PANE;
    if (pane !== undefined) process.env.TERN_PANE = pane;
    const { fire } = chat();
    for (const event of ['session_start', 'turn_start', 'session_shutdown']) await fire(event);
    assert.deepEqual(readdirSync(home), [], String(pane));
  }
});

test('where another program stands between Tern and the chat nothing is written', async () => {
  for (const [name, value] of [['TMUX', '/tmp/x,1,0'], ['STY', '1.x'], ['ZELLIJ', '0'], ['HERDR_ENV', '1']]) {
    process.env[name] = value;
    const { fire } = chat();
    for (const event of ['session_start', 'turn_start', 'session_shutdown']) await fire(event);
    delete process.env[name];
    assert.deepEqual(readdirSync(home), [], name);
  }
});

test('after a no to the list nothing is written, and after a later yes it is', async () => {
  await updateState(settingsDir(home), () => ({ tern: { no: true } }));
  const { fire } = chat();
  await fire('session_start');
  assert.ok(!existsSync(folder()));
  await updateState(settingsDir(home), () => ({ tern: { hash: 'x' } }));
  await fire('turn_start');
  assert.equal(read().state, 'working');
});

test('a chat that starts takes away what a crash left for more than a day, and only files of LitPi', async () => {
  const put = (name, hours) => {
    writeFileSync(join(folder(), name), '{}');
    utimesSync(join(folder(), name), new Date(), Date.now() / 1000 - hours * 3600);
  };
  mkdirSync(folder());
  for (const name of ['3.json', '3.json.55.tmp', 'notes.json', '3.json.bak', '3.json.x.tmp', '1234567890123456.json']) put(name, 25);
  for (const name of ['4.json', '4.json.55.tmp']) put(name, 23);
  mkdirSync(join(folder(), '5.json'));
  utimesSync(join(folder(), '5.json'), 1, 1);
  writeFileSync(join(home, 'mine'), '');
  if (process.platform !== 'win32') {
    symlinkSync(join(home, 'mine'), join(folder(), '6.json'));
    lutimesSync(join(folder(), '6.json'), 1, 1);
  }
  delete process.env.TERN_PANE; // in any terminal
  await chat().fire('session_start');
  const stays = ['1234567890123456.json', '3.json.bak', '3.json.x.tmp', '4.json', '4.json.55.tmp', '5.json', ...(process.platform === 'win32' ? [] : ['6.json']), 'notes.json'];
  assert.deepEqual(readdirSync(folder()).sort(), stays);
  assert.ok(existsSync(join(home, 'mine')));
});

test('a folder that is a link is left alone', { skip: process.platform === 'win32' }, async () => {
  const other = join(home, 'other');
  mkdirSync(other);
  writeFileSync(join(other, '3.json'), '{}');
  utimesSync(join(other, '3.json'), 1, 1);
  symlinkSync(other, folder());
  await chat().fire('session_start');
  assert.deepEqual(readdirSync(other), ['3.json']);
});

test('of two chats in one pane the newer one counts, and the end of the older one leaves its file', async () => {
  const [one, two] = [chat(), chat()];
  await one.fire('session_start');
  await two.fire('session_start');
  await one.fire('session_shutdown');
  assert.equal(read().session, two.id);
  const other = JSON.stringify({ ...read(), session: 'other', began: Date.now() + 1000 }); // a program that started later
  writeFileSync(file(), other);
  await two.fire('turn_start');
  await two.fire('session_shutdown');
  assert.equal(readFileSync(file(), 'utf8'), other);
});

test('a drawing that is under way at the end of a session does not bring its file back, and a reload does', async () => {
  const { fire } = chat();
  await fire('session_start');
  const late = fire('tool_execution_start', { toolCallId: 'a', toolName: 'bash', args: {} });
  await fire('session_shutdown');
  await late;
  assert.ok(!existsSync(file()));
  await fire('session_start');
  assert.ok(existsSync(file()));
});

test('the file stays small,and one that cannot be written changes nothing for the program', async () => {
  const { fire } = chat(connectPi, { run: { ...RUN, name: '가'.repeat(500), next: '나'.repeat(500) } });
  await fire('turn_start');
  const progress = Array.from({ length: 40 }, (_, k) => ({ id: `${'다'.repeat(300)}${k}`, status: 'running' }));
  await fire('tool_execution_start', { toolCallId: 'h', toolName: 'task', args: { tasks: [{}] } });
  await fire('tool_execution_update', { toolCallId: 'h', toolName: 'task', partialResult: { details: { progress } } });
  assert.equal(read().helpers.length, 8);
  assert.ok(statSync(file()).size < 4096, String(statSync(file()).size));
  writeFileSync(join(home, 'blocked'), '');
  process.env.LITPI_HOME = join(home, 'blocked');
  const { fire: next } = chat();
  await next('session_start');
  assert.equal((await next('before_agent_start', { prompt: 'x' })).message.content, 'context');
  await next('session_shutdown');
});
