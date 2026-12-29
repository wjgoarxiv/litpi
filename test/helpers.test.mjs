import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { taskTool } from '../lib/helpers.mjs';
import { settingsDir, updateState } from '../lib/state.mjs';

// Stands in for pi: it answers with what it was given, or fails the way the task says.
const PROGRAM = `
const words = process.argv.slice(2);
const task = words.at(-1);
const say = (message) => process.stdout.write(JSON.stringify({ type: 'message_end', message: { role: 'assistant', stopReason: 'stop', ...message } }) + '\\n');
const text = (value) => [{ type: 'text', text: value }];
if (task.includes('crash')) { process.stderr.write('no key'); process.exitCode = 3; }
else if (task.includes('model error')) say({ content: [], stopReason: 'error', errorMessage: 'overloaded' });
else if (task.includes('silent')) process.stdout.write('not json\\n');
else if (task.includes('leaves')) { require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 6000)'], { stdio: 'inherit', detached: true }).unref(); say({ content: text('done') }); }
else if (task.includes('broke')) say({ content: text('half'), stopReason: 'length' });
else if (task.includes('hang')) setInterval(() => {}, 1000);
else if (task.includes('costs')) { say({ content: text('one'), usage: { cost: { total: 0.25 } } }); say({ content: text('two'), usage: { cost: { total: 0.5 } } }); }
else if (task.includes('long')) say({ content: text('é'.repeat(60000)) });
else { say({ content: text('first') }); setTimeout(() => say({ content: text(JSON.stringify({ words, helper: process.env.LITPI_HELPER, cwd: process.cwd() })) }), 300); }
`;

async function run(input, { signal, updates = [], tools = ['read', 'bash', 'edit', 'write', 'task'], ...ctx } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'litpi-helpers-'));
  const script = join(folder, 'pi.cjs');
  writeFileSync(script, PROGRAM);
  const before = process.argv[1];
  process.argv[1] = script;
  try {
    const answer = await taskTool(() => tools).execute('id', input, signal, (update) => updates.push(update.content[0].text), { cwd: folder, ...ctx });
    return { text: answer.content[0].text, failed: answer.isError, cost: answer.details.usage.cost.total };
  } finally {
    process.argv[1] = before;
    rmSync(folder, { recursive: true, force: true });
  }
}
const given = ({ text }) => JSON.parse(text.slice(text.indexOf('{')));

test('a helper gets the order, the model of the session and no saved conversation', async () => {
  const { words, helper } = given(await run({ context: 'Facts.', tasks: [{ name: 'A', task: 'Do it.' }] }, { model: { provider: 'local', id: 'small' }, thinkingLevel: 'high', isProjectTrusted: () => true }));
  assert.equal(helper, '1');
  assert.deepEqual(words.slice(-2), ['--', 'Task: Facts.\n\nDo it.']);
  for (const pair of [['--model', 'local/small'], ['--thinking', 'high']]) assert.equal(words[words.indexOf(pair[0]) + 1], pair[1]);
  for (const word of ['--no-session', '--approve', '--extension']) assert.ok(words.includes(word), word);
  assert.equal(words[words.indexOf('--tools') + 1], 'read,bash,edit,write');
});
test('a project the user does not trust is not trusted for a helper, and a reviewer cannot edit', async () => {
  const { words } = given(await run({ tasks: [{ name: 'A', agent: 'litpi-reviewer', task: 'Look.' }] }));
  assert.ok(words.includes('--no-approve') && !words.includes('--approve'));
  assert.equal(words[words.indexOf('--tools') + 1], 'read,grep,find,ls,bash');
  assert.match(words[words.indexOf('--append-system-prompt') + 1], /^\s*You do one look of a code review/u);
});
test('helpers run side by side, five at a time, and answer in the order of the list', async () => {
  const updates = [];
  const tasks = Array.from({ length: 6 }, (_, at) => ({ name: `part ${at}`, task: `number ${at}` }));
  const { text } = await run({ tasks }, { updates });
  assert.deepEqual([...text.matchAll(/^## part (\d)$/gmu)].map(([, at]) => at), ['0', '1', '2', '3', '4', '5']);
  assert.equal(updates.at(-1), '6 of 6 helpers are back');
});
test('a helper that brings nothing back is named, and the others count', async () => {
  const names = ['crash', 'model error', 'silent', 'fine'];
  const { text, failed } = await run({ tasks: names.map((name) => ({ name, task: name })) });
  assert.match(text, /## crash\nNO RESULT: no key/u);
  assert.match(text, /## model error\nNO RESULT: overloaded/u);
  assert.match(text, /## silent\nNO RESULT: the helper gave no answer/u);
  assert.equal(failed, false);
  assert.equal((await run({ tasks: [{ name: 'a', task: 'crash' }] })).failed, true);
});
test('a long answer is cut and says so', async () => {
  assert.match((await run({ tasks: [{ name: 'a', task: 'long' }] })).text, /cut off here: the answer has 60000 characters/u);
});
test('stopping the turn stops the helpers', async () => {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 300);
  const started = Date.now();
  const { text, failed } = await run({ tasks: Array.from({ length: 7 }, (_, at) => ({ name: `h${at}`, task: 'hang' })) }, { signal: stop.signal });
  assert.ok(Date.now() - started < 4000);
  assert.equal(failed, true);
  assert.equal(text.match(/stopped by the user/gu).length, 5);
  assert.equal(text.match(/not started/gu).length, 2);
});
test('a helper has no tool that the session lacks', async () => {
  const tools = async (own, agent) => {
    const { words } = given(await run({ tasks: [{ name: 'A', agent, task: 'x' }] }, { tools: own }));
    return words.includes('--no-tools') ? '' : words[words.indexOf('--tools') + 1];
  };
  assert.equal(await tools(['read', 'grep', 'task'], 'task'), 'read,grep');
  assert.equal(await tools(['read', 'grep', 'task'], 'litpi-reviewer'), 'read,grep');
  assert.equal(await tools(['task'], 'task'), '');
});
test('an order that cannot start does not disturb the others', async () => {
  const { text } = await run({ tasks: [{ name: 'bad', task: 'a\0b' }, { name: 'good', task: 'fine' }] });
  assert.match(text, /## bad\nNO RESULT: /u);
  assert.match(text, /## good\n\{/u);
});
test('a program left running does not hold the answer back, and half an answer is no result', async () => {
  const started = Date.now();
  assert.match((await run({ tasks: [{ name: 'a', task: 'leaves' }] })).text, /^## a\ndone$/u);
  assert.ok(Date.now() - started < 5000);
  assert.match((await run({ tasks: [{ name: 'a', task: 'broke' }] })).text, /NO RESULT: the answer broke off[^\n]*\nhalf/u);
});
test('what the helpers cost is told, for the card', async () => {
  assert.equal((await run({ tasks: [{ name: 'a', task: 'costs' }, { name: 'b', task: 'costs' }] })).cost, 1.5);
});

test('helpers take the model the user chose for them, and the one of the session when that cannot be used', async () => {
  const home = mkdtempSync(join(tmpdir(), 'litpi-home-'));
  const before = process.env.LITPI_HOME;
  process.env.LITPI_HOME = home;
  try {
    const known = { provider: 'router', id: 'maker/small' };
    const ctx = { model: { provider: 'local', id: 'big' }, modelRegistry: { find: (provider, id) => (provider === known.provider && id === known.id ? known : undefined), hasConfiguredAuth: () => signedIn } };
    let signedIn = true;
    const used = async () => {
      const answer = await run({ tasks: [{ name: 'A', task: 'Do it.' }] }, ctx);
      const { words } = JSON.parse(/\{.*\}/u.exec(answer.text)[0]);
      return [words[words.indexOf('--model') + 1], /Tell the user.*router\/maker\/small/u.test(answer.text)];
    };
    assert.deepEqual(await used(), ['local/big', false]);
    await updateState(settingsDir(home), (state) => ({ ...state, helperModel: 'router/maker/small' }));
    assert.deepEqual(await used(), ['router/maker/small', false]);
    signedIn = false;
    assert.deepEqual(await used(), ['local/big', true]);
  } finally {
    if (before === undefined) delete process.env.LITPI_HOME;
    else process.env.LITPI_HOME = before;
    rmSync(home, { recursive: true, force: true });
  }
});
