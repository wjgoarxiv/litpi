import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createCore } from '../lib/core.mjs';
import { connectOmp } from '../lib/omp.mjs';
import { connectPi } from '../lib/pi.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

function setup() {
  const [cwd, home] = [1, 2].map(() => mkdtempSync(join(tmpdir(), 'litpi-')));
  mkdirSync(join(cwd, 'plans'));
  writeFileSync(join(cwd, 'plans', 'a.md'), '- [x] 1. First\n- [ ] 2. Second\n- [ ] 3. Third\n');
  const parts = createWorkflow({ home });
  const event = (session) => ({ cwd, session, say() {} });
  return {
    path: join(cwd, 'plans', 'a.md'),
    ask: (prompt, session = 's1') => parts.agentStart({ prompt, ...event(session) }),
    type: (text) => parts.prompt({ text, source: 'interactive', ...event('s1') }),
    bash: (command) => parts.toolCall({ tool: 'bash', input: { command }, ...event('s1') }),
    line: (percent = 41.6, session = 's1') => parts.status({ percent, ...event(session) }),
  };
}

test('the line shows the plan, the row, the word and the context, and nothing when nothing is in use', async () => {
  const { ask, line, type, bash } = setup();
  await ask('hello');
  assert.equal(await line(), null);
  await ask('lit debug the crash');
  assert.equal(await line(), 'LitPi: lit debug | context 42%');
  assert.equal(await line(null), 'LitPi: lit debug');
  await ask('lit start work');
  assert.equal(await line(), 'LitPi: a 1/3 | now 2. Second | lit start work | context 42%');
  assert.equal(await line(null, 's2'), 'LitPi: a 1/3 open | now 2. Second');
  await bash('git push origin main');
  await type('lit pause');
  assert.equal(await line(null), 'LitPi: a 1/3 paused | 1 waiting for you | now 2. Second | lit start work');
  await type('lit cancel');
  assert.equal(await line(null), 'LitPi: lit start work');
});
test('a long or odd title cannot spoil the line', async () => {
  const { ask, line, path } = setup();
  await ask('lit start work');
  writeFileSync(path, `- [ ] 1. \u001b[31m${'가나다라'.repeat(30)}\n`);
  const text = await line(null);
  assert.ok(text.length < 90, text);
  assert.doesNotMatch(text, /\p{Cc}/u);
  assert.doesNotMatch(text, /\[[#=▉░ ]+\]/u);
});

for (const [name, connect] of [['pi', connectPi], ['oh-my-pi', connectOmp]]) {
  test(`${name}: the line is drawn at each step, and its failure or a missing screen changes nothing`, async () => {
    const play = async (ctx, status) => {
      const handlers = {};
      connect({
        on: (event, handler) => {
          const earlier = handlers[event];
          handlers[event] = earlier ? async (...given) => { await earlier(...given); return handler(...given); } : handler;
        },
        sendMessage() {},
        getAllTools: () => [],
        registerTool() {},
      }, createCore({ status }, null));
      const answers = [];
      for (const event of ['session_start', 'input', 'before_agent_start', 'turn_end']) answers.push(await handlers[event]({ text: 'x', prompt: 'x' }, ctx));
      return answers;
    };
    const drawn = [];
    const ui = { setStatus: (...line) => drawn.push(line) };
    const good = await play({ cwd: '/work', ui, getContextUsage: () => ({ percent: 7 }) }, ({ percent }) => `at ${percent}`);
    assert.deepEqual(drawn, Array(4).fill(['litpi', 'at 7']));
    drawn.length = 0;
    await play({ cwd: '/work', ui }, () => null);
    assert.deepEqual(drawn, Array(4).fill(['litpi', undefined]));
    assert.deepEqual(await play({ cwd: '/work' }, () => 'x'), good);
    assert.deepEqual(await play({ cwd: '/work', ui }, () => { throw new Error('broken'); }), good);
  });
}

test('the review helper is shipped, reads only and cannot start helpers of its own', () => {
  const folder = new URL('../agents/', import.meta.url);
  assert.deepEqual(readdirSync(folder), ['litpi-reviewer.md']);
  const [, head] = /^---\n([\s\S]*?)\n---\n/u.exec(readFileSync(new URL('litpi-reviewer.md', folder), 'utf8'));
  assert.match(head, /^name: litpi-reviewer$/mu);
  assert.match(head, /^tools: read, grep, glob, bash$/mu);
  assert.doesNotMatch(head, /spawns/u);
  assert.ok(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).files.includes('agents'));
  const lanes = readFileSync(new URL('../skills/litpi-review/references/lanes.md', import.meta.url), 'utf8');
  assert.deepEqual([...lanes.matchAll(/^## \d\. (\w+)$/gmu)].map(([, look]) => look), ['Goal', 'Code', 'Security', 'Tests', 'Surroundings']);
  assert.match(readFileSync(new URL('../skills/litpi-review/SKILL.md', import.meta.url), 'utf8'), /`litpi-reviewer`/u);
});
