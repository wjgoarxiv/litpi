import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { cells, drawCard, drawRow, looksOf, moves, shortModel } from '../lib/card.mjs';
import { createCore } from '../lib/core.mjs';
import { connectOmp } from '../lib/omp.mjs';
import { connectPi } from '../lib/pi.mjs';
import { FIRE } from '../lib/words.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

delete process.env.TERN_PANE; // in a pane of Tern a session leaves a file in the real home
process.env.LITPI_HOME = mkdtempSync(join(tmpdir(), 'litpi-status-')); // and the user's own choices are there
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
    facts: (session = 's1') => parts.status(event(session)),
  };
}

test('the facts name the plan, the next row, the word and what waits, and no run when none is open', async () => {
  const { ask, facts, type, bash } = setup();
  await ask('hello');
  assert.deepEqual(await facts(), { run: null, word: null, handoff: null });
  await ask('lit debug the crash');
  assert.deepEqual(await facts(), { run: null, word: 'debug', handoff: null });
  await ask('lit start work');
  const run = { name: 'a', done: 1, total: 3, blocked: 0, next: '2. Second', waiting: 0, waitsForX: false, mine: true, paused: false };
  assert.deepEqual(await facts(), { word: 'start work', run, handoff: null });
  assert.deepEqual(await facts('s2'), { word: null, run: { ...run, mine: false }, handoff: null });
  await bash('git push origin main');
  await type('lit pause');
  assert.deepEqual(await facts(), { word: 'start work', run: { ...run, waiting: 1, waitsForX: true, paused: true }, handoff: null });
  await type('lit cancel');
  assert.deepEqual(await facts(), { run: null, word: 'start work', handoff: null });
});

test('the facts count the open rows with a mark under them, not a ticked one, and never say why', async () => {
  const { path, ask, facts } = setup();
  writeFileSync(path, '- [x] 1. First\n  BLOCKED: over\n- [ ] 2. Second\n  BLOCKED: the secret reason\n- [ ] 3. Third\n  - IMPOSSIBLE: no\n- [ ] 4. Fourth\n```\n- [ ] 5. Not a row\n  BLOCKED: no\n```\n');
  await ask('lit start work');
  const { run } = await facts();
  assert.deepEqual([run.done, run.total, run.blocked], [1, 4, 2]);
  assert.doesNotMatch(JSON.stringify(run), /secret/u);
  writeFileSync(path, '# No rows\n\nBLOCKED: nothing\n');
  assert.equal((await facts()).run.blocked, 0);
});

const RUN = { name: 'export-json', done: 2, total: 5, next: '3. Describe the flag', waiting: 0, waitsForX: false, mine: true, paused: false };
const NOW = 1e9;
const FACTS = {
  run: RUN, word: 'start work', percent: 42, window: 1e6, model: 'some-model', effort: 'high', version: '0.1.0', working: true, cost: 0.178, branch: 'main',
  skills: [{ id: 'start-work', now: true }, { id: 'plan', now: false }], tool: { name: 'bash', at: NOW - 12300 }, now: NOW, since: NOW - 60000,
};
const IDLE = { run: null, word: null, working: false, skills: [], tool: null };
const PLAIN = { depth: 0, round: false, motion: false };
const COLOUR = { depth: 24, round: true, motion: true };
const draw = (change = {}, width = 110, look = PLAIN) => drawCard({ ...FACTS, ...change }, width, look).join('\n');

test('the card says the state first, and what waits for the user before anything else', () => {
  assert.match(draw(), /\[🔥 LIT\] · export-json ─+ WORK ● ─╮\n│ plan ✓ ━━ \[work 2\/5\] ━━ done ·.*\n│ └ task 2\/5 ###----- · next ▸ 3\. Describe the flag +- bash · 0:12 │\n│ skills \[start-work\] \[plan\] /u);
  assert.match(draw(), /ctx 42% ##--- 1m · \$0\.18 · git main · some-model \[high\] · v0\.1\.0 ─+╯$/u);
  assert.match(draw({ run: { ...RUN, waiting: 2, waitsForX: true, paused: true } }), /YOUR TURN · 2 steps ●[\s\S]*lit approve x runs them · lit deny/u);
  assert.match(draw({ run: { ...RUN, waiting: 1 } }), /YOUR TURN · 1 step ●[\s\S]*lit approve runs them/u);
  assert.match(draw({ working: false, run: { ...RUN, paused: true } }), /PAUSED ●[\s\S]*lit resume goes on/u);
  assert.match(draw({ working: false, run: { ...RUN, mine: false } }), /OPEN PLAN ○[\s\S]*lit resume goes on/u);
  assert.match(draw(IDLE), /· ready ─+ READY ○ ─╮\n│ ○ PLAN ━━ ○ WORK ━━ ○ REVIEW[\s\S]*type lit <task>/u);
  assert.match(draw({ ...IDLE, asks: true, route: { skill: 'litpi-plan', word: 'plan' } }), /lit plan ─+ YOUR TURN ●[\s\S]*your answer/u);
  assert.match(draw({ ...IDLE, planned: 'csv', route: { skill: 'litpi-plan', word: 'plan' } }), /YOUR TURN ●[\s\S]*plan saved: csv · lit start work runs it/u);
  assert.match(draw({ ...IDLE, finished: { name: 'csv', total: 3, at: 0 } }), /· csv ─+ DONE ✓ ─╮\n│ plan ✓ ━━ work 3\/3 ✓ ━━ done ✓/u);
  assert.match(draw({ run: null, step: { at: 2 }, route: { skill: 'litpi-loop' } }), /GREEN ● ─╮\n│ PIN ✓ ━━ RED ✓ ━━ \[GREEN\] ━━ VERIFY · ── REVIEW ·/u);
});

test('blocked rows stand behind the count, and go first where room is short', () => {
  const run = { ...RUN, done: 3, total: 22, blocked: 18 };
  assert.match(draw({ run }), /└ task 3\/22 #------- · 18 blocked · next ▸ 3\. Describe the flag +- bash/u);
  assert.match(draw({ run: { ...run, next: null } }), /└ task 3\/22 #------- · 18 blocked +- bash/u);
  assert.match(draw({ run: { ...run, waiting: 1 } }), /└ task 3\/22 #------- · 18 blocked · lit approve runs them · lit deny drops them/u);
  for (const change of [{}, { next: '3. Short' }, { next: null }, { waiting: 1 }, { paused: true }]) {
    const seen = new Set();
    for (let width = 30; width < 130; width += 1) {
      const [told, bare] = [18, 0].map((blocked) => draw({ run: { ...run, ...change, blocked }, working: !change.paused }, width).split('\n').map((line) => line.replaceAll(/ {2,}|─+/gu, ' ')));
      const line = told.find((one) => one.includes('blocked'));
      seen.add(Boolean(line));
      if (!line) { assert.deepEqual(told, bare); continue; }
      const title = / ▸ (.*?)(?: [-│].*)?$/u.exec(line)?.[1];
      if (title) assert.ok(title.length >= 15 || title === '3. Short', `${width}: ${line}`);
      else assert.deepEqual(told.map((one) => one.replace(' · 18 blocked', '')), bare);
    }
    assert.deepEqual([...seen], [false, true]);
  }
});

test('each helper has a row with what it does, and a low window shows fewer of them', () => {
  const helpers = ['goal', 'code', 'tests'].map((name, at) => ({ name, state: ['back', 'running', 'waiting'][at], steps: at === 2 ? 0 : 4, tool: 'grep' }));
  assert.match(draw({ run: null, helpers }), /└ helpers 1\/3 back[\s\S]*┬ 3 helpers side by side[\s\S]*├─ ✓ goal +━+ back · 4 steps +│[\s\S]*├─ ● code +━+ running · 4 steps · grep[\s\S]*└─ ○ tests +━+ waiting/u);
  assert.match(draw({ run: null, helpers }, 110, { ...PLAIN, rows: 24 }), /\+1 more/u);
});

test('a narrow window keeps whole commands, the running tool and every stage', () => {
  const plan = { ...IDLE, planned: 'a-plan-with-a-long-name', route: { skill: 'litpi-plan', word: 'plan' } };
  assert.match(draw({}, 52), /done · +- bash 0:12 │\n│ └ task 2\/5 ###----- · next ▸ 3\. Describe/u);
  assert.match(draw({ tool: { name: 'a_tool_with_a_long_name', at: NOW - 750000 }, run: { ...RUN, done: 10, total: 12 } }, 52), /- a_tool_… [\d:]+ │\n│ └ task 10\/12 #+-+ · next ▸ 3\. Desc/u);
  assert.match(draw(plan, 52), /└ lit start work runs the saved plan/u);
  assert.match(draw({ run: { ...RUN, waiting: 2, waitsForX: true } }, 40), /YOUR TURN ●[\s\S]*└ lit approve x · lit deny +│/u);
  assert.match(draw({ run: null, step: { at: 2 }, route: { skill: 'litpi-loop' } }, 40), /PIN ✓ RED ✓ \[GREEN\] VERIFY REVIEW +│\n│ +- bash 0:12 │/u);
});

test('the card moves only while something happens, and its words stay where they are', () => {
  const bare = (text) => text.replace(/\u001b\[[\d;]*m/gu, '');
  const at = (change, now) => draw({ ...change, now }, 110, COLOUR);
  assert.notEqual(at({}, NOW), at({}, NOW + 400));
  assert.equal(bare(at({}, NOW)).split('\n')[1].slice(0, 32), bare(at({}, NOW + 400)).split('\n')[1].slice(0, 32));
  assert.equal(at(IDLE, NOW), at(IDLE, NOW + 400));
  assert.equal(moves({ ...FACTS, ...IDLE }), false);
  assert.equal(moves(FACTS), true);
  assert.equal(moves({ ...FACTS, ...IDLE, asks: true }), false); // it waited a minute already
  assert.equal(moves({ ...FACTS, ...IDLE, asks: true, since: NOW }), true);
  const still = (now) => draw({ now, tool: null, since: now }, 110, { ...COLOUR, motion: false });
  assert.equal(still(NOW), still(NOW + 400));
});

test('every line of the card is as wide as the window or 120 cells, and one line is left in a small one', () => {
  const odd = { ...RUN, name: '긴이름'.repeat(20), next: `3. \u001b[31m👩‍👩‍👧 é ⚠️ ${'가나다라'.repeat(40)}` };
  for (const run of [RUN, odd, null]) {
    for (const look of [PLAIN, { depth: 256, round: false, motion: true }, COLOUR]) {
      for (let width = 1; width < 200; width += 1) {
        const lines = drawCard({ ...FACTS, run }, width, look).map((line) => line.replace(/\u001b\[[\d;]*m/gu, ''));
        assert.equal(lines.length, width < 40 ? 1 : 5);
        for (const line of lines) assert.ok(width < 40 ? cells(line) <= width : cells(line) === Math.min(width, 120), `${width}: ${cells(line)} ${line}`);
        assert.doesNotMatch(lines.join(''), /\p{Cc}/u);
      }
    }
  }
  assert.equal(drawCard(FACTS, 120, { ...PLAIN, rows: 15 }).length, 1);
});

test('a fire word fits where "thinking" stood, and without one that word stands there', () => {
  assert.deepEqual(FIRE.filter((word) => !/^[a-z]{4,8}$/u.test(word)), []);
  assert.equal(new Set(FIRE).size, FIRE.length);
  const facts = { run: null, working: true, now: 60000, since: 48000 };
  for (const width of [40, 110]) {
    const [plain, fiery] = [null, 'igniting'].map((verb) => drawCard({ ...facts, verb }, width, PLAIN).join('\n'));
    assert.match(plain, /thinking/u);
    assert.equal(fiery, plain.replace('thinking', 'igniting'));
  }
});
test('the terminal decides about colour and round ends', () => {
  assert.deepEqual(looksOf({ TERM: 'xterm-256color' }, { iconFont: false }), { depth: 256, round: false, motion: true });
  assert.deepEqual(looksOf({ COLORTERM: 'truecolor', TERM_PROGRAM: 'ghostty' }), { depth: 24, round: true, motion: true });
  assert.deepEqual(looksOf({ COLORTERM: 'truecolor', TERM_PROGRAM: 'ghostty', LITPI_HUD_GLYPHS: 'square' }), { depth: 24, round: false, motion: true });
  assert.deepEqual(looksOf({ COLORTERM: 'truecolor', NO_COLOR: '1', LITPI_HUD_GLYPHS: 'round' }), PLAIN);
  assert.equal(looksOf({ LITPI_HUD_MOTION: 'off' }).motion, false);
  assert.doesNotMatch(draw(), /\u001b/u);
});

for (const [name, connect] of [['pi', connectPi], ['oh-my-pi', connectOmp]]) {
  test(`${name}: the card follows the session, and its failure or a missing screen changes nothing`, async () => {
    const play = async (ctx, status, seen = () => {}) => {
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
      const call = { toolCallId: '1', toolName: 'bash', args: { command: 'ls' } };
      for (const [event, more] of [['session_start'], ['input'], ['before_agent_start'], ['turn_start'], ['tool_execution_start', call], ['tool_execution_end', call], ['turn_end'], ['agent_end', { messages: [] }]]) {
        answers.push(await handlers[event]({ text: 'lit debug x', prompt: 'x', ...more }, ctx));
        await new Promise((done) => { setImmediate(done); });
        seen(event);
      }
      return answers;
    };
    let made = 0;
    let view = null;
    let asked = 0;
    let row = null;
    const ui = { setWidget: (key, make, where) => {
      if (key === 'litpi-row') {
        assert.deepEqual(where, { placement: 'belowEditor' });
        row = make();
        return;
      }
      made += 1;
      assert.equal(key, 'litpi');
      assert.deepEqual(where, { placement: 'aboveEditor' });
      view = make({ requestRender: () => { asked += 1; } });
    } };
    const session = (id) => ({ getSessionId: () => `${name}-${id}`, getBranch: () => [] });
    const cards = {};
    const good = await play({ cwd: '/work', ui, sessionManager: session(1), getContextUsage: () => ({ percent: 7.2, contextWindow: 200000 }) }, () => ({ run: null, word: 'debug' }), (event) => { cards[event] = view.render(110).join('\n').replace(/\u001b\[[\d;]*m/gu, ''); });
    assert.equal(made, 1); // one card that changes, not a new one each time
    assert.ok(asked >= 8);
    assert.match(cards.session_start, /READY/u);
    assert.match(row.render(110).join('\n').replace(/\u001b\[[\d;]*m/gu, ''), /^. ?🔥LIT v[\d.]+.? │ ctx .*7%\/200k\n└─ lit debug x$/u);
    const [, word] = /lit debug ─+ PIN ●[\s\S]* ([a-z]+) · 0:00[\s\S]*debug[\s\S]*7%/u.exec(cards.turn_start);
    assert.ok(FIRE.includes(word), word);
    assert.match(cards.tool_execution_start, /bash · 0:00/u);
    assert.match(cards.tool_execution_end, new RegExp(` ${word} · 0:00`, 'u'));
    assert.match(cards.agent_end, /READY/u);
    view.dispose();
    const before = asked;
    await play({ cwd: '/work', sessionManager: session(2), ui, hasUI: false }, () => null);
    assert.deepEqual([made, asked], [1, before]);
    assert.deepEqual(await play({ cwd: '/work', sessionManager: session(3) }, () => null), good);
    assert.deepEqual(await play({ cwd: '/work', sessionManager: session(4), ui }, () => { throw new Error('broken'); }), good);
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

test('the status line keeps the context, the note and both windows when there is little room', () => {
  const now = Date.UTC(2026, 0, 5);
  const hours = (n) => now + n * 3600000;
  const facts = { version: '0.1.0', model: 'claude-opus-5-5', effort: 'high', percent: 32, window: 445000, handoff: 39, limits: { five: { percent: 12, reset: hours(3.1) }, week: { percent: 10, reset: hours(60) } }, git: 'main +3 ✓', last: 'lit now', now };
  const row = (more, width = 140) => drawRow({ ...facts, ...more }, width, {});
  assert.deepEqual(row(), ['[🔥LIT v0.1.0] | O5.5 [high] │ ctx ▉░░ 32%/445k │ handoff@39% │ 5h ▎░ 12% ↻ 3h6m │ 1w ▎░ 10% ↻ 2d12h │ git main +3 ✓', '└─ lit now']);
  for (const width of [52, 60, 80]) assert.match(row({}, width).join('\n'), /ctx [\s\S]*handoff@39%[\s\S]*5h [\s\S]*1w /u, String(width));
  assert.equal(row({ handoff: null, percent: null, limits: null, last: '', git: null }).join(), '[🔥LIT v0.1.0] | O5.5 [high] │ ctx ?/445k');
  assert.match(row({ limits: { five: { percent: 90, reset: hours(-1) }, week: null } })[0], /5h ░░ --% │ 1w ░░ --%/u); // that window is over
  assert.match(row({ limits: { five: { percent: 80, reset: hours(3) }, week: null } })[0], /5h █▋ 80% ↻ 3h0m ! out ~30m/u);
  for (let width = 1; width < 200; width += 1) for (const line of row({ last: '한글 🔥 '.repeat(30) }, width)) assert.ok(cells(line) <= width, `${width}: ${line}`);
});

test('a Claude model gets its short name, and any other keeps its own', () => {
  for (const [id, name] of [['claude-opus-5-6', 'O5.6'], ['claude-sonnet-4-5-20250929', 'S4.5'], ['anthropic/claude-fable-5-2', 'F5.2'], ['claude-opus-4-20250514', 'O4'], ['grok-4-7', 'grok-4-7'], ['stand-in', 'stand-in']]) assert.equal(shortModel(id), name);
});
