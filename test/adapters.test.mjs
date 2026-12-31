import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createCore } from '../lib/core.mjs';
import { connectOmp } from '../lib/omp.mjs';
import { connectPi } from '../lib/pi.mjs';
import { settingsDir, updateState } from '../lib/state.mjs';

function host(connect, parts, extra = {}) {
  const ctx = { cwd: '/work', ...extra };
  const handlers = {};
  const sent = [];
  const tools = [...(extra.tools ?? [])];
  connect({
    on: (name, handler) => { (handlers[name] ??= []).push(handler); },
    sendMessage: (...message) => sent.push(message),
    getAllTools: () => tools,
    getActiveTools: () => tools.map(({ name }) => name),
    registerTool: (tool) => tools.push(tool),
  }, createCore(parts, null));
  return Object.assign(async (name, event = {}) => {
    let answer;
    for (const handler of handlers[name]) answer = await handler(event, ctx) ?? answer;
    return answer;
  }, { sent, tools, handlers });
}

for (const [name, connect] of [['pi', connectPi], ['oh-my-pi', connectOmp]]) {
  test(`${name}: a refused tool call is blocked with its reason, another runs`, async () => {
    const toolCall = ({ tool, input, cwd }) => (tool === 'bash' && input.command === 'no' && cwd === '/work' ? 'refused' : null);
    const fire = host(connect, { toolCall });
    assert.deepEqual(await fire('tool_call', { toolName: 'bash', input: { command: 'no' } }), { block: true, reason: 'refused' });
    assert.equal(await fire('tool_call', { toolName: 'bash', input: { command: 'yes' } }), undefined);
  });
  test(`${name}: a check that throws blocks the call`, async () => {
    const fire = host(connect, { toolCall: () => { throw new Error('broken'); } });
    const answer = await fire('tool_call', { toolName: 'bash', input: {} });
    assert.equal(answer.block, true);
    assert.match(answer.reason, /broken/u);
  });
  test(`${name}: agent start adds a hidden note`, async () => {
    const fire = host(connect, { agentStart: ({ prompt }) => (prompt === 'lit go' ? 'context' : null) });
    assert.deepEqual(await fire('before_agent_start', { prompt: 'lit go' }), {
      message: { customType: 'litpi', content: 'context', display: false },
    });
    assert.equal(await fire('before_agent_start', { prompt: 'hello' }), undefined);
  });
  test(`${name}: session start and both compaction events reach the core`, async () => {
    const names = ['sessionStart', 'beforeCompact', 'afterCompact'];
    const seen = [];
    const fire = host(connect, Object.fromEntries(names.map((part) => [part, () => { seen.push(part); }])));
    for (const event of ['session_start', 'session_before_compact', 'session_compact']) assert.equal(await fire(event), undefined);
    assert.deepEqual(seen, names);
    assert.deepEqual(fire.sent, []);
  });
  test(`${name}: what the core says after a compaction reaches the agent`, async () => {
    const fire = host(connect, { afterCompact: () => 'row 2' });
    await fire('session_compact');
    assert.deepEqual(fire.sent, [[{ customType: 'litpi', content: 'row 2', display: false }, { deliverAs: 'steer' }]]);
  });
  test(`${name}: what the core sends later starts a turn, and a turn without a prompt is no error`, async () => {
    const fire = host(connect, {
      prompt: ({ send, screen }) => { send(`screen ${screen}`); return { handled: true }; },
      agentStart: ({ prompt }) => prompt.trim() || null,
    }, { hasUI: false });
    await fire('input', { text: 'x' });
    assert.deepEqual(fire.sent, [[{ customType: 'litpi', content: 'screen false', display: false }, { triggerTurn: true }]]);
    assert.equal(await fire('before_agent_start', {}), undefined);
  });
  test(`${name}: a word typed while the agent works is still read`, async () => {
    const parts = { agentStart: ({ prompt }) => (prompt === 'lit go' ? 'context' : null) };
    const text = async (idle, event) => (await host(connect, parts, { isIdle: () => idle })('input', event))?.text;
    assert.equal(await text(false, { text: 'lit go' }), 'lit go\n\ncontext');
    assert.equal(await text(false, { text: 'hello' }), undefined);
    assert.equal(await text(false, { text: 'lit go', source: 'extension' }), undefined);
    assert.equal(await text(true, { text: 'lit go' }), undefined);
  });
}

for (const [name, connect] of [['pi', connectPi], ['oh-my-pi', connectOmp]]) {
  test(`${name}: the core learns whether the agent works`, async () => {
    const seen = [];
    const parts = { prompt: ({ idle }) => { seen.push(idle); return { handled: true }; } };
    for (const idle of [true, false]) await host(connect, parts, { isIdle: () => idle })('input', { text: 'x' });
    await host(connect, parts)('input', { text: 'x' });
    assert.deepEqual(seen, [true, false, true]);
  });
}

const parts = {
  prompt: ({ text }) => ({ end: { handled: true }, change: { text: 'changed' } })[text],
  stop: () => 'go on',
};
test('pi: prompt and stop answers have its shapes', async () => {
  const fire = host(connectPi, parts);
  assert.deepEqual(await fire('input', { text: 'end' }), { action: 'handled' });
  assert.deepEqual(await fire('input', { text: 'change', images: ['i'] }), { action: 'transform', text: 'changed', images: ['i'] });
  assert.deepEqual(await fire('input', { text: 'other' }), { action: 'continue' });
  assert.deepEqual(await fire('agent_before_settle', { entries: ['before'] }), {
    entries: ['before', { type: 'custom_message', customType: 'litpi', content: 'go on', display: false }],
    continue: true,
  });
  assert.equal(await host(connectPi, {})('agent_before_settle', { entries: [] }), undefined);
});
test('oh-my-pi: prompt and stop answers have its shapes, and a switched session counts as a start', async () => {
  let starts = 0;
  const fire = host(connectOmp, { ...parts, sessionStart: () => { starts += 1; } });
  assert.deepEqual(await fire('input', { text: 'end' }), { handled: true });
  assert.deepEqual(await fire('input', { text: 'change' }), { text: 'changed' });
  assert.equal(await fire('input', { text: 'other' }), undefined);
  assert.deepEqual(await fire('session_stop'), { decision: 'block', reason: 'go on' });
  assert.equal(await host(connectOmp, {})('session_stop'), undefined);
  await fire('session_switch');
  await fire('session_branch');
  assert.equal(starts, 2);
});
test('pi: LitPi brings the task tool, and keeps one of the user', async () => {
  const fire = host(connectPi, {});
  await fire('session_start');
  assert.deepEqual(fire.tools.map(({ name }) => name), ['task']);
  const own = host(connectPi, {}, { tools: [{ name: 'task', own: true }] });
  await own('session_start');
  assert.deepEqual(own.tools, [{ name: 'task', own: true }]);
});
test('pi: a helper has the guard and nothing else', async () => {
  process.env.LITPI_HELPER = '1';
  try {
    const fire = host(connectPi, { toolCall: () => 'refused' });
    assert.deepEqual(Object.keys(fire.handlers), ['tool_call']);
    assert.equal((await fire('tool_call', { toolName: 'bash', input: {} })).block, true);
  } finally { delete process.env.LITPI_HELPER; }
});
test('the core does not name a host', () => {
  assert.doesNotMatch(readFileSync(new URL('../lib/core.mjs', import.meta.url), 'utf8'), /\b(?:omp|Bun|oh-my-pi)\b/u);
});
test('the package entry picks the adapter from the host API', async () => {
  const { default: load } = await import('../extensions/litpi.ts');
  const events = (extra) => {
    const names = [];
    load({ on: (name) => names.push(name), ...extra });
    return names;
  };
  assert.ok(events({}).includes('agent_before_settle'));
  assert.ok(events({ zod: {} }).includes('session_stop'));
});

test('the chosen style joins the system prompt in the form each program has, and only where a person reads', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'litpi-style-'));
  const before = process.env.LITPI_HOME;
  process.env.LITPI_HOME = home;
  t.after(() => {
    if (before === undefined) delete process.env.LITPI_HOME;
    else process.env.LITPI_HOME = before;
    rmSync(home, { recursive: true, force: true });
  });
  const plain = { agentStart: () => null };
  assert.equal(await host(connectPi, plain)('before_agent_start', { prompt: 'x', systemPrompt: 'base' }), undefined);
  await updateState(settingsDir(home), (state) => ({ ...state, style: 'eli5' }));
  const { systemPrompt } = await host(connectPi, plain)('before_agent_start', { prompt: 'x', systemPrompt: 'base' });
  assert.match(systemPrompt, /^base\n\n# How to word your answers[\s\S]*five-year-old[\s\S]*Never leave out a failure/u);
  const parts = (await host(connectOmp, plain)('before_agent_start', { prompt: 'x', systemPrompt: ['a', 'b'] })).systemPrompt;
  assert.deepEqual([parts.slice(0, 2), parts.length], [['a', 'b'], 3]);
  assert.equal(await host(connectOmp, plain, { hasUI: false })('before_agent_start', { prompt: 'x', systemPrompt: ['a'] }), undefined);
});
test('a fire word stands in the working text of both programs, one for each run, until it is switched off', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'litpi-words-'));
  const before = process.env.LITPI_HOME;
  process.env.LITPI_HOME = home;
  t.after(() => {
    if (before === undefined) delete process.env.LITPI_HOME;
    else process.env.LITPI_HOME = before;
    rmSync(home, { recursive: true, force: true });
  });
  const spinner = (on) => updateState(settingsDir(home), (state) => ({ ...state, spinner: on }));
  for (const [name, connect] of [['pi', connectPi], ['oh-my-pi', connectOmp]]) {
    await spinner(true);
    const said = [];
    const screen = (id, setWorkingMessage = (...words) => { said.push(words); }) => ({ ui: { setWorkingMessage }, sessionManager: { getSessionId: () => `${name}-${id}`, getBranch: () => [] } });
    const fire = host(connect, {}, screen('words'));
    await fire('session_start');
    assert.deepEqual(said, [], name);
    await fire('turn_start');
    assert.match(said[0][0], /^🔥 [A-Z][a-z]{3,7}…$/u);
    const call = { toolCallId: '1', toolName: 'bash', args: { command: 'ls' } };
    for (const event of ['tool_execution_start', 'tool_execution_end', 'turn_end']) await fire(event, call);
    assert.equal(said.length, 1, 'what a tool says about itself stays');
    await fire('turn_start');
    assert.deepEqual(said[1], said[0], 'the same word in the next turn of a run');
    await fire('agent_end', { messages: [] });
    await fire('turn_start');
    assert.notDeepEqual(said[2], said[0], 'another word for the next run');
    await spinner(false);
    await fire('turn_start');
    await fire('turn_start');
    assert.deepEqual(said.slice(3), [[]], 'the program has its own word back, told once');
    await spinner(true);
    await host(connect, {}, { ...screen('script'), hasUI: false })('turn_start');
    assert.equal(said.length, 4);
    await host(connect, {}, screen('broken', () => { throw new Error('no such row'); }))('turn_start');
    await host(connect, {}, { ...screen('old'), ui: {} })('turn_start');
  }
});
test('oh-my-pi: the review helper gets the chosen model, any other agent its own', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'litpi-model-'));
  const before = process.env.LITPI_HOME;
  process.env.LITPI_HOME = home;
  t.after(() => {
    if (before === undefined) delete process.env.LITPI_HOME;
    else process.env.LITPI_HOME = before;
    rmSync(home, { recursive: true, force: true });
  });
  const fire = host(connectOmp, {}, { model: { provider: 'one', id: 'large' } });
  assert.equal(await fire('before_subagent_spawn', { agent: 'litpi-reviewer' }), undefined);
  await updateState(settingsDir(home), (state) => ({ ...state, helperModel: 'one/small' }));
  assert.deepEqual(await fire('before_subagent_spawn', { agent: 'litpi-reviewer' }), { model: ['one/small', 'one/large'] });
  assert.equal(await fire('before_subagent_spawn', { agent: 'scout' }), undefined);
});
