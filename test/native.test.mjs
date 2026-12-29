import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { drawCard, drawRow } from '../lib/card.mjs';
import { createCore } from '../lib/core.mjs';
import { DRESS } from '../lib/dress.mjs';
import { drawMark } from '../lib/mark.mjs';
import { createView, nodesHere, stagesOf } from '../lib/native.mjs';
import { connectOmp } from '../lib/omp.mjs';

const TERN = { TERM_PROGRAM: 'tern', TERM: 'xterm-256color' };
test('nodes are for Tern alone, and not where something stands between or the user wants none', () => {
  assert.equal(nodesHere(TERN), true);
  assert.equal(nodesHere({ ...TERN, TERM: 'tmux-256color', TMUX: '' }), true); // only inherited
  for (const change of [{ TERM_PROGRAM: 'ghostty' }, { TERM_PROGRAM: undefined }, { TERN_TSP: '0' }, { PI_TUI_NATIVE: '0' }, { TMUX: '/tmp/x,1,0' }, { STY: '1.x' }, { ZELLIJ: '0' }, { HERDR_ENV: '1' }]) {
    assert.equal(nodesHere({ ...TERN, ...change }), false, JSON.stringify(change));
  }
});

const kit = {
  jsx: (kind, props) => ({ kind, props }),
  signal: (value) => Object.assign(() => value, { set: (next) => { value = next; } }),
  onCleanup() {},
};
/** The tree as it stands now: every accessor read, every empty child left out. */
function grown(one) {
  if (typeof one === 'function') return grown(one());
  if (Array.isArray(one)) return one.flatMap(grown);
  if (!one || typeof one !== 'object') return [];
  const props = Object.fromEntries(Object.entries(one.props).filter(([name]) => name !== 'children').map(([name, value]) => [name, typeof value === 'function' ? value() : value]));
  return [{ kind: one.kind, props, children: grown(one.props.children) }];
}
const all = (list) => list.flatMap((one) => [one, ...all(one.children)]);
const bare = (text) => text.replace(/\u001b\[[\d;]*m/gu, '');
const wordsOf = (list) => all(list).map(({ props }) => bare(props.spans ? props.spans.map(({ t }) => t).join('') : props.text ?? '')).join(' ');

const RUN = { name: 'export-json', done: 2, total: 5, next: '3. Describe the flag', waiting: 0, waitsForX: false, mine: true, paused: false };
const NOW = Date.UTC(2026, 0, 5);
const FACTS = {
  run: RUN, word: 'start work', percent: 42, window: 1e6, handoff: 40, model: 'some-model', effort: 'high', version: '0.1.0', working: true, cost: 0.178, branch: 'main', git: 'main +3 ↑1',
  limits: { five: { percent: 80, reset: NOW + 3.01 * 3600000 }, week: { percent: 10, reset: NOW + 60.01 * 3600000 } },
  skills: [{ id: 'start-work', now: true }, { id: 'plan', now: false }], tool: { name: 'bash', at: NOW - 12300 }, now: NOW, since: NOW - 60000, last: 'lit start work',
};
const REST = { run: null, working: false, tool: null };
const HELPERS = ['goal', 'code', 'tests', 'docs'].map((name, at) => ({ name, state: ['back', 'running', 'waiting', 'failed'][at], steps: at === 2 ? 0 : 4, tool: 'grep' }));
const TALL = () => 40;
const LOOKS = { depth: 24, round: true, motion: true };
const view = (change, looks = LOOKS) => {
  const made = createView(kit, looks);
  made.update({ ...FACTS, ...change });
  return made;
};

test('the nodes tell in every state what the rows of the card and of the line below tell', () => {
  for (const change of [
    {}, { helpers: HELPERS, run: null }, { run: { ...RUN, waiting: 2, waitsForX: true } }, { working: false, run: { ...RUN, paused: true } }, { working: false, run: { ...RUN, mine: false } },
    { ...REST, asks: true, route: { skill: 'litpi-plan', word: 'plan' }, word: null }, { ...REST, planned: 'csv', route: { skill: 'litpi-plan', word: 'plan' } }, { ...REST, finished: { name: 'csv', total: 3, at: 0 } },
    { run: null, step: { at: 2 }, route: { skill: 'litpi-loop' } }, { ...REST, word: null, skills: [], percent: null, model: null, limits: null, handoff: null, last: '' },
  ]) {
    // In Tern the card says less than its rows, as it does for other programs there: no costs, no steps of a helper, no times
    // of a window, of git the branch alone, and one hint for a chat without work.
    const facts = { ...FACTS, git: 'main', cost: 0, ...change, limits: change.limits === null ? null : { five: { percent: 80 }, week: { percent: 10 } }, ...(change.helpers ? { helpers: [] } : {}) };
    const made = view(change);
    const shown = wordsOf(grown([made.card(TALL), made.row(TALL)])).replaceAll(/\s+/gu, ' ');
    const plain = { depth: 0, round: false, motion: false, rows: 40 };
    const rows = [...drawCard(facts, 120, plain), ...drawRow(facts, 200, plain)].join('\n');
    // Borders, gauges and rails are drawn otherwise, and the clock is a node of its own.
    const told = rows.replaceAll(/[#░▏▎▍▌▋▊▉█]+-*|-{2,}|[╭╮╰╯│─━[\]]| \| |[-\\|/] (?=bash|thinking)|[◔◑◕]|● (?=5h|1w)|\b0:12\b|\b1:00\b|\basked\b|\banswer\b|all 3 rows are done|lit help lists all|\?(?=\/1m)/gu, ' ').split(/\s+/u).filter(Boolean);
    for (const word of told) assert.ok(shown.includes(word), `${word} is missing in ${shown}`);
  }
});

test('the clock and the waiting sign are the terminal\'s own, and only what changed is sent again', () => {
  const made = view({ tool: { name: 'bash', at: Date.now() - 12300 } });
  const nodes = all(grown(made.card(TALL)));
  assert.ok(nodes.some(({ kind }) => kind === 'spinner'));
  const { props } = nodes.find(({ kind }) => kind === 'elapsed');
  assert.ok(props.format === 'clock' && props.age >= 12300 && props.age < 15000);
  assert.ok(!all(grown(view({}, { ...LOOKS, motion: false }).card(TALL))).some((one) => one.kind === 'spinner' || one.props.age !== undefined));
  let sets = 0;
  const counted = createView({ ...kit, signal: (value) => Object.assign(kit.signal(value), { set: () => { sets += 1; } }) }, LOOKS);
  counted.update(FACTS);
  counted.update({ ...FACTS, now: NOW + 80 });
  assert.equal(sets, 0);
  counted.update({ ...FACTS, tool: { name: 'read', at: NOW } });
  assert.equal(sets, 1);
});

test('the stages are the five of the family, or the steps of the build loop', () => {
  const told = (facts) => stagesOf(facts)?.map(([name, state]) => ({ done: `${name} ✓`, now: `[${name}]`, todo: name })[state]).join(' ') ?? null;
  assert.equal(told({ run: RUN }), 'interview ✓ plan ✓ [work 2/5] review done');
  assert.equal(told({ finished: { total: 3 } }), 'interview ✓ plan ✓ work ✓ review ✓ done ✓');
  assert.equal(told({ route: { skill: 'litpi-interview' } }), '[interview] plan work review done');
  assert.equal(told({ route: { skill: 'litpi-plan' }, planned: 'csv' }), 'interview ✓ plan ✓ [work] review done');
  assert.equal(told({ route: { skill: 'litpi-review' } }), 'interview ✓ plan ✓ work ✓ [review] done');
  assert.equal(told({ step: { at: 3, passed: true }, route: { skill: 'litpi-loop' } }), 'PIN ✓ RED ✓ GREEN ✓ VERIFY ✓ [REVIEW] RECORD');
  assert.equal(told({ route: { skill: 'litpi-browser' } }), null);
});

test('helpers: those at work first, three of them, the others as a number', () => {
  const shown = wordsOf(grown([view({ helpers: HELPERS }).card(TALL)])).replaceAll(/\s+/gu, ' ');
  assert.match(shown, /├─ ● code ━━━━ running ├─ ✓ goal ━━━━ back └─ ○ tests ━━━━ waiting \+1 more/u);
});

test('the line below the input: a limit nobody told has no gauge, and a low window has no last request', () => {
  const row = (change, rows) => grown([view(change).row(() => rows)]);
  assert.equal(all(row({}, 40)).filter(({ kind }) => kind === 'progress').length, 3);
  const bare = row({ percent: null, limits: null }, 40);
  assert.equal(all(bare).filter(({ kind }) => kind === 'progress').length, 0);
  assert.match(wordsOf(row({}, 40)).replaceAll(/\s+/gu, ' '), /5h 80% ↻ 3h0m │ 1w 10% ↻ 2d12h │ git/u);
  assert.match(wordsOf(bare).replaceAll(/\s+/gu, ' '), /ctx --%\/1m │ handoff@40% │ 5h --% │ 1w --% │ git main └─ lit start work/u);
  assert.doesNotMatch(wordsOf(row({}, 20)), /lit start work/u);
});

test('the picture is whole and narrower than the box, and a low window has none', () => {
  const picture = (change, rows) => {
    const made = createView(kit, LOOKS);
    made.update({ ...FACTS, ...change });
    return all(grown(made.card(() => rows))).find((one) => one.props.role === 'litpi.picture')?.props;
  };
  const { text, cols } = picture({ fresh: true }, 40);
  assert.deepEqual(text.split('\n'), drawMark({ fresh: true, version: '0.1.0' }, 60, { depth: 24, rows: 40 }).filter(Boolean));
  assert.ok(cols <= 60);
  assert.match(bare(picture({ lit: { name: 'lit-plan', at: NOW } }, 40).text), /LIT IGNITED · lit-plan/u);
  assert.equal(picture({ fresh: true }, 27), undefined);
  assert.equal(picture({}, 40), undefined);
});

let before;
beforeEach(() => { before = { ...process.env }; for (const name of ['TERN_TSP', 'PI_TUI_NATIVE', 'TMUX', 'STY', 'ZELLIJ', 'HERDR_ENV', 'HERDR_PANE_ID', 'HERDR_TAB_ID', 'HERDR_WORKSPACE_ID']) delete process.env[name]; process.env.TERM_PROGRAM = 'tern'; });
afterEach(() => { process.env = before; });
/** oh-my-pi with one session; `made` has what each widget was given. */
function host(id, load) {
  const handlers = {};
  const made = {};
  connectOmp({ on: (name, handler) => { (handlers[name] ??= []).push(handler); }, sendMessage() {} }, createCore({ status: () => ({ run: null, word: 'debug' }) }, null), load);
  const ctx = { cwd: '/work', sessionManager: { getSessionId: () => id, getBranch: () => [] }, ui: { setWidget: (key, make) => { (made[key] ??= []).push(make({ size: () => ({ rows: 40 }) }, {})); } } };
  return { made, fire: async (name, event = {}) => { for (const handler of handlers[name]) await handler(event, ctx); } };
}

test('the style sheet names only parts the card has, and a card whose sheet cannot be sent still stands', async () => {
  const parts = new Set([...all(grown([view({ helpers: HELPERS }).card(TALL)])), ...all(grown([view({}).row(TALL)])), ...all(grown([view({}).card(() => 20)]))].map(({ props }) => props.role));
  for (const [, role] of DRESS.matchAll(/data-role="(litpi\.[a-z]+)"/gu)) assert.ok(parts.has(role), role);
  const { made, fire } = host('undressed', async () => ({ ...kit, dress: () => { throw new Error('no sheets here'); } }));
  await fire('session_start');
  assert.match(wordsOf(grown(made.litpi.at(-1))), /READY/u);
});

test('in Tern the card is made of nodes that follow the session, with one timer a minute for the time of a limit', async () => {
  let clean;
  const { setInterval, clearInterval } = globalThis;
  const ticks = [];
  globalThis.setInterval = (call, every) => { const timer = setInterval(call, every); ticks.push({ timer, every }); return timer; };
  globalThis.clearInterval = (timer) => { const at = ticks.findIndex((one) => one.timer === timer); if (at >= 0) ticks.splice(at, 1); clearInterval(timer); };
  const { made, fire } = host('nodes', async () => ({ ...kit, onCleanup: (call) => { clean = call; } }));
  await fire('session_start');
  const words = () => wordsOf(grown(made.litpi.at(-1)));
  assert.match(words(), /READY/u);
  await fire('turn_start');
  assert.match(words(), /WORK/u);
  assert.match(wordsOf(grown(made['litpi-row'][0])), /🔥LIT v/u);
  assert.equal(made.litpi.length, 1);
  assert.deepEqual(ticks.map(({ every }) => every), [60000]);
  clean(); // the program threw the card away
  assert.equal(ticks.length, 0);
  Object.assign(globalThis, { setInterval, clearInterval });
  await fire('turn_end');
  assert.equal(made.litpi.length, 2);
  clean();
});

test('without the parts for nodes, or outside Tern, the card stays rows', async () => {
  const broken = host('broken', () => Promise.reject(new Error('no such module')));
  await broken.fire('session_start');
  assert.match(bare(broken.made.litpi[0].render(110).join('\n')), /READY/u);
  broken.made.litpi[0].dispose();
  process.env.TERM_PROGRAM = 'ghostty';
  const other = host('other', () => assert.fail('it was loaded'));
  await other.fire('session_start');
  assert.match(bare(other.made.litpi[0].render(110).join('\n')), /READY/u);
  other.made.litpi[0].dispose();
});
