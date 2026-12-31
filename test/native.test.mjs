import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { cells, DOME, drawCard, drawRow } from '../lib/card.mjs';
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
/** What a reader sees. A pill is a cell for each letter, and its name stands beside them for a screen reader. */
const wordsOf = (list) => list.map(({ props, children }) => props.aria ?? [bare(props.spans ? props.spans.map(({ t }) => t).join('') : props.text ?? ''), wordsOf(children)].join(' ')).join(' ');
const roleOf = (list, role) => all(list).filter(({ props }) => props.role === `litpi.${role}`);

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
    // Borders, corners, gauges, rails and small signs are drawn otherwise, and the clock is a node of its own. On the left of the
    // sun a command takes the place of the count, which stands on the badge of the stage.
    const count = change.run && (change.run.waiting || change.run.paused || !change.run.mine) ? /└ task 2\/5/u : /(?!)/u;
    const told = rows.replace(count, ' ').replaceAll(/[#░▏▎▍▌▋▊▉█]+-*|-{2,}|[╭╮╰╯│─━[\]└├┬]| \| |[-\\|/] (?=bash|thinking)|[◔◑◕]|● (?=5h|1w)|\b0:12\b|\b1:00\b|\basked\b|\banswer\b|\bgit\b|all 3 rows are done|lit help lists all|\?(?=\/1m)/gu, ' ').split(/\s+/u).filter(Boolean);
    for (const word of told) assert.ok(shown.includes(word), `${word} is missing in ${shown}`);
  }
});

test('blocked rows stand behind the count with the cells they need, and take the evening away from a card of the usual width', () => {
  const task = (change) => wordsOf(grown([view(change).card(TALL)])).replaceAll(/\s+/gu, ' ');
  const run = { ...RUN, done: 3, total: 22, blocked: 18 };
  assert.match(task({ run }), /task 3\/22 · 18 blocked · next ▸ 3\. Describe the flag/u);
  assert.match(task({ run: { ...run, next: null } }), /task 3\/22 · 18 blocked/u);
  assert.doesNotMatch(task({ run: { ...run, waiting: 2 } }), /blocked/u); // the command has the place of the count
  assert.deepEqual(roleOf(grown([view({ run: { ...run, blocked: 0 } }).card(TALL)]), 'blocked'), []);
  const need = (change) => roleOf(grown([view({ run, ...change }).card(TALL)]), 'blocked')[0].props.mark;
  // Two cells on each side, the corner, the count, its gauge, the fact, 16 cells of the title, and the tool with its clock.
  assert.equal(need({}), `w${4 + 2 + 10 + 8 + 13 + 10 + 16 + 2 + 2 + 4 + 3 + 5 + 1}`);
  assert.equal(need({ working: false, run: { ...run, next: 'Go' } }), `w${4 + 2 + 10 + 8 + 13 + 10 + 2 + 1}`);
  assert.match(DRESS, new RegExp(`\\[data-mark="${need({})}"\\] \\{ display: none`, 'u'));
  assert.match(DRESS, /:has\(\[data-role="litpi\.blocked"\]\) \[data-role="litpi\.sky"\] \{ display: none; \}/u);
});

test('the clock is the terminal\'s own, and only what changed is sent again', () => {
  const made = view({ tool: { name: 'bash', at: Date.now() - 12300 } });
  const nodes = all(grown(made.card(TALL)));
  const { props } = nodes.find(({ kind }) => kind === 'elapsed');
  assert.ok(props.format === 'clock' && props.age >= 12300 && props.age < 15000);
  assert.ok(!all(grown(view({}, { ...LOOKS, motion: false }).card(TALL))).some((one) => one.props.age !== undefined || one.props.mark === 'moving'));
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
  assert.match(shown, /● code running ✓ goal back ○ tests waiting · \+1 more/u);
});

test('the line below the input: a limit nobody told has no gauge, and a low window has no last request', () => {
  const row = (change, rows) => grown([view(change).row(() => rows)]);
  assert.equal(roleOf(row({}, 40), 'gauge').length, 3);
  const bare = row({ percent: null, limits: null }, 40);
  assert.equal(roleOf(bare, 'gauge').length, 0);
  assert.match(wordsOf(row({}, 40)).replaceAll(/\s+/gu, ' '), /5h 80% ↻ 3h0m 1w 10% ↻ 2d12h git/u);
  assert.match(wordsOf(bare).replaceAll(/\s+/gu, ' '), /ctx --%\/1m handoff@40% 5h --% 1w --% git main lit start work/u);
  assert.doesNotMatch(wordsOf(row({}, 20)), /lit start work/u);
});

test('the line below the input knows how many cells its facts take, and grows from its middle where the pane has that room', () => {
  for (const change of [{}, { percent: null, limits: null, model: null, handoff: null, branch: null }, { model: 'a-model-with-a-very-long-name-that-is-cut', branch: '기능/가입-화면', percent: 100 }]) {
    const row = grown([view(change).row(TALL)]);
    const wide = { bar: 3, 'lg-line': 5, 'lg-limit': 4 };
    const count = ({ props, children }) => props.aria ? cells(props.aria) + 2 : (wide[props.role?.slice(6)] ?? wide[props.class] ?? cells((props.spans ?? []).map(({ t }) => t).join(''))) + children.reduce((sum, one) => sum + count(one), 0);
    const [size] = roleOf(row, 'size');
    const [tens, ones] = /^t(\d+) u(\d)$/u.exec(size?.props.class)?.slice(1).map(Number) ?? [];
    assert.equal(tens * 10 + ones, count(roleOf(row, 'hud')[0]));
    for (const [letter, n] of [['t', tens], ['u', ones]]) assert.ok(DRESS.includes(`:has(.${letter}${n}) { --${letter}: ${n}; }`), size.props.class);
  }
  assert.match(DRESS, /align-self: center; width: [^;]+; min-width: min\(calc\(var\(--row\) \+ 1px\), calc\(\([^;]+ - 32px - max\(0px, var\(--cn-gut, 12px\) - 12px\) - var\(--row\)\) \* 999\)\);/u); // 16 px on both sides
});

test('at rest the hint loses its last words in a narrow chat, not half a letter', () => {
  const card = grown([view({ ...REST, skills: [], route: null, word: null }).card(TALL)]);
  assert.match(wordsOf(card).replaceAll(/\s+/gu, ' '), /no skill yet · type lit <task> to start one/u);
  assert.equal(wordsOf(roleOf(card, 'more')).trim(), 'to start one');
  assert.match(DRESS, /@container litpi \(width < 460px\) \{[^}]*\[data-role="litpi\.more"\][^}]*\{ display: none; \} \}/u);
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

const pixels = (rule) => [...rule.matchAll(/(-?[\d.]+)px/gu)].map(([, n]) => Number(n));
/** The rule of the sheet for this part: what stands between its braces. */
const ruleOf = (selector) => { const at = DRESS.indexOf(`${selector} {`); assert.ok(at >= 0, selector); return DRESS.slice(at, DRESS.indexOf('}', at)); };

test('the letters are in the font of the user\'s terminal, and no font has its name in the sheet', () => {
  // Tern keeps the name in this variable and draws again when it changes. LitPi never reads it, so no name can break the sheet.
  for (const [, family] of DRESS.matchAll(/(?:font|font-family): ([^;]+);/gu)) assert.ok(family === 'inherit' || family.endsWith('px/16.5px var(--tv-font, var(--mono)), monospace'), family);
  assert.equal(DRESS.replaceAll('var(--tv-font, var(--mono))', '').includes('var(--mono)'), false);
  assert.doesNotMatch(DRESS, /Ioskeley|Menlo|url\(/u);
});

test('every letter stands on a cell of 7.8 px, one of Korean on two, whatever the font', () => {
  assert.match(DRESS, /letter-spacing: calc\(7\.8px - 1ch\)/u);
  assert.deepEqual([ruleOf(' .sf-t-num'), ruleOf(' .sf-t-mono')].map((rule) => pixels(rule)[0]), [7.8, 15.6]);
  const shown = grown([view({ run: { ...RUN, next: '3. 오류 문구 ✓' }, skills: [{ id: '한글-a', now: true }] }).card(TALL)]);
  const spans = all(shown).flatMap(({ props }) => props.spans ?? []);
  for (const { t, s } of spans) {
    if (/^[ -~]*$/u.test(t)) continue;
    assert.equal([...t].length, 1, t);
    assert.ok(s.split(' ').includes(cells(t) === 2 ? 'mono' : 'num'), `${t}: ${s}`);
  }
  assert.ok(spans.some(({ t }) => t === '류'));
  const [pill] = roleOf(shown, 'pill-skill');
  assert.equal(pill.props.aria, '한글-a');
  assert.deepEqual(pill.children.map(({ props }) => [props.text, props.class.includes('wide')]), [['', false], ['한', true], ['글', true], ['-', false], ['a', false], ['', false]]);
});

test('rows are 16.5 px high and touch, and a low chat keeps one of them on each side', () => {
  assert.match(ruleOf(' .sf-card-body > *'), /min-height: 16\.5px; margin: 0;/u);
  assert.match(DRESS, /\[data-role="litpi\.row"\]:has\([^{]+\{ height: 16\.5px; overflow-y: clip; \}/u); // to the side the last letters may stand beyond the box
  assert.doesNotMatch(DRESS, /\b(?:18|20)px/u);
});

test('the evening lies in the last three rows, and the running tool at the right end of its own', () => {
  const skies = (change) => roleOf(grown([view(change).card(TALL)]), 'body').map(({ children }) => children.map(({ props }) => [props.role.slice(6), props.mark, props.class].filter(Boolean).join(' ')).slice(1).join(' + '));
  assert.deepEqual(skies({}), ['sky up stage', 'sky middle busy + live', 'sky sea']);
  assert.deepEqual(skies({ working: false }), ['sky up stage', 'sky middle', 'sky sea']);
  assert.deepEqual(skies({ helpers: HELPERS }), ['', 'live', 'sky up', 'sky middle', 'sky sea'].toSpliced(2, 0, ''));
  // Nothing at all still leaves three rows.
  assert.equal(skies({ ...REST, skills: [], route: null, word: null }).length, 3);
  // The sun is cut as the blocks of the card in other terminals: 18, 16 and 14 cells wide.
  const wide = ['up', 'middle', 'sea'].map((name) => { const x = [...ruleOf(`[data-role="litpi.sun"][data-mark="${name}"]`).split('clip-path:')[1].matchAll(/([\d.]+)px (?:100%|[\d.]+px)/gu)].map(([, n]) => Number(n)); return Math.round((Math.max(...x) - Math.min(...x)) / 7.8); });
  assert.deepEqual(wide, DOME.map((row) => row.filter(Boolean).length));
});

test('the light on the sun comes and goes over its own colour, one row after the other', () => {
  assert.match(DRESS, /@keyframes litpi-glow \{ 0%, 100% \{ opacity: 0; \} 50% \{ opacity: 1; \} \}/u);
  for (const name of ['up', 'middle', 'sea']) {
    const rule = ruleOf(`[data-role="litpi.sun"][data-mark="${name}"]::before`);
    const lights = [...rule.matchAll(/rgba\(255, 255, 255, ([\d.]+)\)/gu)].map(([, n]) => Number(n));
    assert.ok(lights.length > 0 && Math.max(...lights) <= 0.38 && Math.min(...lights) >= 0.25, name); // the drawing mixes in 38 % white at most
    assert.match(rule, /litpi-glow 3s/u);
  }
});

test('the gauges are filled cell by cell, and the lower edge says what goes first when room is short', () => {
  const gauges = (list) => roleOf(list, 'gauge').map(({ props }) => [props.class, props.attrs['data-n'], props.attrs['data-p'], props.tone]);
  assert.deepEqual(gauges(grown([view({}).card(TALL)])), [['lg-task', 3, 2, undefined], ['lg-ctx', 2, 1, 'accent']]);
  assert.deepEqual(gauges(grown([view({}).row(TALL)])), [['lg-line', 2, 2, 'error'], ['lg-limit', 2, 5, 'warning'], ['lg-limit', 1, 2, 'success']]);
  assert.deepEqual(gauges(grown([view({ percent: 0 }).row(TALL)]))[0].slice(1, 3), [0, 0]);
  const facts = roleOf(grown([view({}).card(TALL)]), 'fact').map((one) => [wordsOf([one]).replaceAll(/\s+/gu, ' ').trim(), one.props.mark]);
  assert.deepEqual(facts.map(([words]) => words), ['ctx 42% 1m', '· 5h 80%', '· 1w 10%', '· main', '· some-model [high]', '· v0.1.0']);
  const needs = facts.slice(1).map(([, mark]) => Number(mark.slice(1)));
  const [five, week, git, model, version] = needs;
  assert.ok(git < five && five < week && week < model && model < version, needs.join(' '));
  for (const [, mark] of facts.slice(1)) assert.match(DRESS, new RegExp(`\\[data-mark="${mark}"\\] \\{ display: none`, 'u'));
});

let before;
beforeEach(() => { before = { ...process.env }; for (const name of ['TERN_PANE', 'TERN_TSP', 'PI_TUI_NATIVE', 'TMUX', 'STY', 'ZELLIJ', 'HERDR_ENV', 'HERDR_PANE_ID', 'HERDR_TAB_ID', 'HERDR_WORKSPACE_ID']) delete process.env[name]; Object.assign(process.env, { TERM_PROGRAM: 'tern', LITPI_HOME: mkdtempSync(join(tmpdir(), 'litpi-native-')) }); });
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
  const parts = new Set([...all(grown([view({ helpers: HELPERS }).card(TALL)])), ...all(grown([view({ run: null, step: { at: 2 } }).card(TALL), view({ ...REST, skills: [], route: null, word: null }).card(TALL), view({}).row(TALL), view({ run: { ...RUN, blocked: 1 } }).card(() => 20)]))].map(({ props }) => props.role));
  for (const [, role] of DRESS.matchAll(/data-role="(litpi\.[a-z]+)"/gu)) assert.ok(parts.has(role), role);
  const { made, fire } = host('undressed', async () => ({ ...kit, dress: () => { throw new Error('no sheets here'); } }));
  await fire('session_start');
  assert.match(wordsOf(grown(made.litpi.at(-1))), /READY/u);
});

test('while no tool runs the card says the fire word of the run, and a tool its own name', () => {
  const words = (change) => wordsOf(grown([view(change).card(TALL)]));
  assert.match(words({ tool: null, verb: 'igniting' }), /igniting/u);
  assert.doesNotMatch(words({ verb: 'igniting' }), /igniting/u);
  assert.match(words({ tool: null }), /thinking/u);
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
