// The card, the line below the input and the picture as nodes of oh-my-pi, for the Tern terminal. It lays an add-on's part into
// a box of its own width and cuts rows that were drawn for the whole pane; nodes fit themselves into it. The facts and
// their words come from `card.mjs`, the colours from the user's theme.
import { AMBER, blockedOf, cells, clean, cut, CYAN, detailOf, gap, GREEN, GREY, heatOf, HELPER, LAVENDER, left, level, RED, shortModel, sizeOf, stateOf, TITLE, titleOf, windows } from './card.mjs';
import { STEPS } from './dress.mjs';
import { LOOP } from './live.mjs';
import { drawMark, LEAST } from './mark.mjs';

const BETWEEN = /^(?:TMUX|STY|ZELLIJ|HERDR_(?:ENV|PANE_ID|TAB_ID|WORKSPACE_ID)|CMUX_(?:WORKSPACE_ID|SURFACE_ID|REMOTE_TRANSPORT)|WMUX|WMUX_SURFACE_ID|DEVENV_RELOAD_FILE)$/u;
/** Whether a program such as tmux stands between the terminal and this one, so that what Tern said may be about another pane. */
export const between = (env = process.env) => Object.keys(env).some((name) => env[name] && BETWEEN.test(name));
/** Whether oh-my-pi speaks to Tern in nodes here. It asks the same: TERM does not count, as a Tern pane may inherit any. */
export const nodesHere = (env = process.env) => env.TERM_PROGRAM?.toLowerCase() === 'tern' && env.TERN_TSP !== '0' && env.PI_TUI_NATIVE !== '0' && !between(env);

const TONES = { work: 'info', turn: 'warning', done: 'success', idle: 'muted' };
const STYLES = new Map([[CYAN, 'info'], [GREEN, 'success'], [AMBER, 'warning'], [RED, 'error'], [GREY, 'muted'], [LAVENDER, 'accent'], [HELPER.back[1], 'success']]);

/** Cells as styled text. */
function spans(row) {
  const list = [];
  for (const { letter, ink, bold } of row) {
    const s = [bold && 'strong', STYLES.get(ink)].filter(Boolean).join(' ');
    if (list.length > 0 && list.at(-1).s === s) list.at(-1).t += letter;
    else list.push({ t: letter, s });
  }
  return list;
}
const split = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
/** The letters of a text, each with its cells. */
const lettersOf = (text) => [...split.segment(text)].map(({ segment }) => ({ letter: segment, wide: Math.min(2, cells(segment)) }));
/** Text on the grid: a letter the user's font may lack is a piece of its own, which `dress.mjs` puts on one cell (`num`) or two (`mono`). */
const onGrid = (list) => list.flatMap(({ t, s }) => (t.match(/[ -~]+|[^ -~]+/gu) ?? []).flatMap((run) => (/^[ -~]/u.test(run) ? [{ t: run, s }]
  : lettersOf(run).map(({ letter, wide }) => ({ t: letter, s: `${s} ${wide === 2 ? 'mono' : 'num'}`.trim() })))));
const wideOf = (list) => list.reduce((sum, { t }) => sum + cells(t), 0);
const muted = (t) => ({ t, s: 'muted' });
const plain = (t) => ({ t, s: '' });
const TONE_OF = new Map([[GREEN, 'success'], [AMBER, 'warning'], [RED, 'error']]);
const MOST = 60; // cells of the picture's lines, less than the box has in the narrowest pane
const LOW = 24; // rows of a window in which the card and the line below the input keep one row each
const CREW = 3; // rows of helpers; the others are counted
const ROOM = 50; // cells on the left of the sun in the usual box of Tern

const WAY = ['interview', 'plan', 'work', 'review', 'done'];
const ENTRY = { interview: 0, brainstorm: 0, crucible: 1, plan: 1, 'start-work': 2, goal: 2, autoresearch: 2, review: 3 };

/** The stages, the same for every chat in Tern: [label, 'done' | 'now' | 'todo'], or null while nothing says where the work is. */
export function stagesOf({ run, finished, step, route, planned }) {
  const way = (names, at) => names.map((name, k) => [name, k < at ? 'done' : k === at ? 'now' : 'todo']);
  if (run) return way(WAY.with(2, `work ${run.done}/${run.total}`), 2);
  if (finished) return way(WAY, WAY.length);
  if (step) return way([...LOOP, 'RECORD'], step.at + (step.passed ? 1 : 0));
  const at = planned ? 2 : ENTRY[route?.skill?.replace('litpi-', '')];
  return at === undefined ? null : way(WAY, at);
}

/** The row under the stages: how far the plan is, and then what comes next or what the user can type. */
function taskOf(facts) {
  const { run, finished } = facts;
  if (finished) return { count: [finished.total, finished.total], next: false, words: [{ t: 'lit review', s: 'strong success' }, muted(' looks it over')] };
  const tell = (space) => {
    const row = detailOf(facts, space, { gauge: (_, size) => gap(size) });
    const counted = row[2]?.letter === 't' && Boolean(run);
    return { count: counted ? [run.done, run.total] : null, words: spans(row.slice(counted ? `└ task ${run.done}/${run.total} ${' '.repeat(8)} · `.length : 2)) };
  };
  const { count, words } = tell(Infinity);
  const next = words[0]?.t === 'next ';
  // What comes next may be cut, a command may not: the first of its forms that fits stands there.
  const told = next ? { count, words: words.slice(2) } : tell(ROOM);
  return { ...told, next, blocked: told.count ? blockedOf(run) : '' };
}

/** The rows of the helpers, those at work first. */
function crewOf(helpers) {
  const sorted = [...helpers.filter(({ state }) => state === 'running'), ...helpers.filter(({ state }) => state !== 'running')];
  return { rows: sorted.slice(0, CREW).map(({ name, state }) => ({ who: cut(clean(name), 20), state })), more: Math.max(0, helpers.length - CREW) };
}

/** What each part shows, as plain values: a part is only built again when its value has changed. */
function valuesOf(facts, looks) {
  const { skills = [], helpers = [], tool, now, since } = facts;
  const [name, label, dot] = stateOf(facts);
  const [five, week] = windows(facts).map(([, one]) => (one ? { percent: one.percent, tone: TONE_OF.get(level(one.percent)), left: one.reset ? left(one.reset - now) : '' } : null));
  const percent = facts.percent ?? null;
  const ctx = { percent, size: facts.window ? sizeOf(facts.window) : '' };
  const here = facts.branch ? cut(clean(facts.branch), 28) : '';
  const called = facts.model ? cut(`${shortModel(facts.model)}${facts.effort ? ` [${clean(facts.effort)}]` : ''}`, 32) : '';
  return {
    picture: drawMark(facts, MOST, { ...looks, rows: LEAST }).slice(1, -1).join('\n'),
    tone: TONES[name],
    look: name,
    head: { title: titleOf(facts), state: `${label} ${dot}` },
    way: stagesOf(facts),
    part: facts.run ? facts.run.done / Math.max(1, facts.run.total) : 0,
    live: name === 'work' ? { tool: cut(clean(tool?.name ?? facts.verb ?? 'thinking'), 20), at: tool?.at ?? since } : null,
    task: taskOf(facts),
    helpers: crewOf(helpers),
    skills: skills.map(({ id, now: lit }) => [cut(clean(id), 28), lit && name !== 'idle']),
    foot: { ...ctx, tone: percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'accent', five: five ?? null, week: week ?? null, git: here, model: called, version: facts.version },
    line: { version: facts.version, model: called, ...ctx, tone: TONE_OF.get(heatOf(facts, null)) ?? 'accent', handoff: facts.handoff ?? null, five: five ?? null, week: week ?? null, git: here },
    last: cut(clean(facts.last ?? ''), 120),
  };
}

/** `update` takes new facts; `card` and `row` build the nodes that follow them. `jsx` and `signal` are oh-my-pi's. */
export function createView({ jsx, signal }, looks) {
  const node = (kind, props, ...children) => jsx(kind, children.length > 0 ? { ...props, children } : props);
  const text = (list, more) => node('text', { spans: onGrid(list), wrap: 'none', shrink: 0, ...more });
  const words = (list, role) => text(list, { role: `litpi.${role}`, shrink: 1 });
  const row = (role, more, ...children) => node('row', { role: `litpi.${role}`, ...more }, ...children);
  // Places that `dress.mjs` draws in; without it they take no room.
  const place = (name, more, ...children) => node('el', { tag: 'div', role: `litpi.${name}`, ...more }, ...children);
  const low = (rows) => () => rows() < LOW && place('low');
  const shade = (at) => Math.round(Math.max(0, Math.min(1, at)) * STEPS);
  /** A round pill: a cell for each letter with its share of the colours, and an end on both sides. In `whole` the ends have a share too. */
  const pill = (name, label, { whole = false, ...more } = {}) => {
    const letters = lettersOf(label);
    const share = (k) => `lp${shade(whole ? (k + 1) / (letters.length + 1) : k / Math.max(1, letters.length - 1))}`;
    const cell = (k, letter = '', wide = 1) => node('el', { tag: 'span', class: `${share(k)}${wide === 2 ? ' wide' : ''}`, text: letter });
    return place(`pill-${name}`, { aria: label, shrink: 0, ...more }, cell(-1), ...letters.map(({ letter, wide }, k) => cell(k, letter, wide)), cell(letters.length));
  };
  /** A gauge so many whole cells and eighths of the next one full. */
  const gauge = (kind, full, tone) => {
    const eighths = full > 0 ? Math.max(1, Math.round(full * 8)) : 0;
    return place('gauge', { class: `lg-${kind}`, tone, attrs: { 'data-n': Math.floor(eighths / 8), 'data-p': eighths % 8 } });
  };
  const inside = (percent) => Math.max(0, Math.min(100, percent)) / 100;

  const parts = {};
  const follow = (name, draw) => {
    const { value } = parts[name];
    return () => { const now = value(); return now === null || now === '' ? null : draw(now); };
  };
  // The evening lies in the last three rows between the edges; `up` counts them from the lowest. Under the picture there is none:
  // one sun is enough.
  const under = (up, left, { busy = null, stage = false } = {}) => {
    const mark = !parts.picture.value() && ['sea', 'middle', 'up'][up];
    return row('body', {}, left, mark && place('sky', { mark, class: `${busy ? 'busy ' : ''}${stage ? 'stage' : ''}`.trim() }, place('sun', { mark })), busy);
  };
  const crewed = () => parts.helpers.value().rows.length;

  const stages = (way) => {
    const rail = (state, more) => place('rail', { class: state, ...more });
    const part = (...both) => row('stage', { shrink: 0 }, ...both); // a stage goes on to the next row with the rail before it
    if (!way) return under(crewed() + 2, row('left', { wrap: true, shrink: 1 }, ...['PLAN', 'WORK', 'REVIEW'].map((one, k) => part(k > 0 && rail('lit0'), text([muted(`○ ${one}`)])))), { stage: true });
    const at = (k) => `f${shade(k / Math.max(1, way.length - 1))}`;
    const long = way.reduce((sum, [stage, state]) => sum + stage.length + 4 + (state === 'todo' ? 0 : 2), -4);
    return under(crewed() + 2, row(long > ROOM + 3 ? 'tight' : 'left', { wrap: true, shrink: 1 }, ...way.map(([stage, state], k) => {
      const from = way[k - 1]?.[1];
      const before = k > 0 && rail(from === 'done' ? 'thick' : from === 'now' ? `lit${Math.floor(parts.part.value() * 2)}` : 'ahead', { mark: at(k - 1) });
      if (state === 'now') return part(before, pill('now', stage));
      return part(before, text(state === 'done' ? [plain(`${stage} ✓`)] : [muted(stage)], state === 'done' ? { role: 'litpi.done', mark: at(k) } : {}));
    })), { stage: true });
  };
  const live = ({ tool, at }) => row('live', { shrink: 0 }, place('spin'), words([plain(tool)], 'tool'), text([muted(' · ')]),
    node('elapsed', { [looks.motion ? 'age' : 'stopped']: Date.now() - at, format: 'clock' }));
  /** The cells of a card with room for the blocked rows beside all that it says without them. */
  const needs = ({ count: is, words: told, blocked }, now) => 14 + cells(`task ${is.join('/')} ${blocked}`)
    + (told.length > 0 ? 10 + Math.min(TITLE, wideOf(told)) : 0) + (now ? 12 + cells(now.tool) : 0);
  const task = ({ count: is, next, words: told, blocked }, now) => under(crewed() + 1, row('left', { shrink: 1 },
    (is || told.length > 0) && place('corner'), (is || told.length > 0) && text([plain(' ')]),
    is && text([muted('task '), { t: String(is[0]), s: 'strong' }, muted(`/${is[1]} `)]), is && gauge('task', (is[0] / Math.max(1, is[1])) * 8),
    blocked && text([plain(blocked)], { role: 'litpi.blocked', mark: `w${2 * Math.ceil(needs({ count: is, words: told, blocked }, now) / 2)}` }),
    is && told.length > 0 && text([muted(' · ')]), next && text([muted('next '), { t: '▸ ', s: 'info' }], { role: 'litpi.next' }), told.length > 0 && words(told, 'words')), { busy: now && live(now) });
  const crew = ({ rows: list, more }) => {
    const longest = Math.max(0, ...list.map(({ who }) => cells(who)));
    return list.map(({ who, state }, k) => {
      const [mark, ink] = HELPER[state];
      const s = STYLES.get(ink);
      return under(list.length - k, row('left', { shrink: 1 }, place('corner', { class: k === list.length - 1 ? 'long' : 'long tee' }),
        text([plain(' '), { t: mark, s }, plain(` ${who}${' '.repeat(longest - cells(who) + 2)}`)]), place('track', { mark: state }),
        text([{ t: ` ${state}`, s }, ...(k === list.length - 1 && more > 0 ? [muted(` · +${more} more`)] : [])])));
    });
  };
  const used = (list) => under(0, row('skills', { wrap: true, shrink: 1 }, ...(list.length > 0
    ? [text([muted('skills')]), ...list.map(([id, lit]) => pill('skill', id, { mark: lit ? 'lit' : 'rest' }))]
    : parts.look.value() === 'idle' ? [row('left', { shrink: 1 }, text([muted('no skill yet · type '), { t: 'lit <task>', s: 'strong info' }]), text([muted(' to start one')], { role: 'litpi.more' }))] : [])));

  /** The facts of the lower edge with a point between them. Each is marked with the cells a card needs to have room for it. */
  const foot = ({ percent, size, tone, five, week, git, model, version }) => {
    const limit = (name, one) => one && [6 + cells(`${one.percent}%`), place('pie', { tone: one.tone, mark: `q${Math.min(4, Math.max(1, Math.ceil(one.percent / 25)))}` }), text([muted(` ${name} `), { t: `${one.percent}%`, s: one.tone }])];
    const list = [ // in the order they stand; the number says who goes last
      [0, percent !== null && [10 + cells(`${percent}%${size}`), text([muted('ctx '), { t: `${percent}%`, s: `strong ${tone}` }, plain(' ')]), gauge('ctx', inside(percent) * 5, tone), text([muted(size && ` ${size}`)])]],
      [2, limit('5h', five)], [3, limit('1w', week)],
      [1, git && [2 + cells(git), place('branch'), text([{ t: ` ${git}`, s: 'info' }])]],
      [4, model && [cells(model), text([plain(model)])]], [5, [1 + cells(version), text([muted(`v${version}`)])]],
    ].filter(([, one]) => one).map(([rank, [wide, ...nodes]]) => ({ rank, wide, nodes }));
    const first = list.reduce((a, b) => (b.rank < a.rank ? b : a)); // it always stays, so the points stand on the sides turned to it
    return list.map((one, k) => {
      const all = list.filter(({ rank }) => rank <= one.rank).reduce((sum, { wide }) => sum + wide + 3, 5);
      const point = text([muted(' · ')]);
      const before = k > list.indexOf(first);
      return row('fact', { mark: one === first ? 'first' : `w${2 * Math.ceil(all / 2)}`, shrink: 0 }, before && point, ...one.nodes, one !== first && !before && point);
    });
  };
  // The parts of the line below the input, each with its cells: `dress.mjs` asks how long the row is.
  const told = (...list) => ({ wide: wideOf(list), node: text(list) });
  const meter = (wide, ...of) => ({ wide, node: gauge(...of) });
  const sum = (list) => list.reduce((all, { wide }) => all + wide, 0);
  /** A fact with the bar before it. */
  const piece = (mark, ...of) => {
    const has = of.filter(Boolean);
    return { wide: 3 + sum(has), node: row('piece', { shrink: 0 }, place('bar', { mark }), ...has.map(({ node: one }) => one)) };
  };
  const limit = (mark, name, one) => piece(mark, told({ t: `${name} `, s: 'accent' }), one && meter(4, 'limit', one.percent > 0 ? 1 + inside(one.percent) * 2 : 0, one.tone),
    told(one ? { t: `${one.percent}%`, s: one.tone } : { t: '--%', s: 'accent' }, ...(one?.left ? [{ t: ` ↻ ${one.left}`, s: 'accent' }] : [])));
  const line = ({ version, model, percent, size, tone, handoff, five, week, git }) => {
    const label = `🔥LIT v${version}`;
    const halves = [[
      { wide: cells(label) + 2, node: pill('lit', label, { whole: true }) },
      model && piece('k0', told({ t: model, s: 'accent' })),
      piece('k1', told({ t: 'ctx ', s: 'accent' }), percent !== null && meter(5, 'line', percent > 0 ? 1 + inside(percent) * 3 : 0, tone), told({ t: `${percent === null ? '--' : percent}%${size && `/${size}`}`, s: 'accent' })),
      handoff !== null && piece('k2', told({ t: `handoff@${handoff}%`, s: 'accent' })),
    ], [limit('k3', '5h', five), limit('k4', '1w', week), git && piece('k5', told({ t: `git ${git}`, s: 'accent' }))]].map((half) => half.filter(Boolean));
    const wide = sum(halves.flat());
    return row('hud', { wrap: true }, ...halves.map((half) => row('half', { wrap: true }, ...half.map(({ node: one }) => one))), place('size', { class: `t${Math.floor(wide / 10)} u${wide % 10}` }));
  };

  return {
    update(facts) {
      for (const [name, value] of Object.entries(valuesOf(facts, looks))) {
        const code = JSON.stringify(value);
        if (!parts[name]) parts[name] = { code, value: signal(value) };
        else if (parts[name].code !== code) {
          parts[name].code = code;
          parts[name].value.set(value);
        }
      }
    },
    // `rows` tells how high the window is now; a low one has no place for the picture.
    card: (rows) => node('col', { gap: 'sm' },
      follow('picture', (coded) => rows() >= LEAST && node('ansi', { role: 'litpi.picture', text: coded, cols: MOST })),
      node('card', { role: 'litpi.card', tone: () => parts.tone.value(), mark: () => parts.look.value() },
        follow('head', ({ title, state }) => row('head', { mark: 'edge' },
          pill('lit', '🔥 LIT'), words([muted(' · '), { t: title, s: 'strong' }], 'title'),
          () => { const { count: is } = parts.task.value(); return is && text([{ t: ` ${is.join('/')}`, s: '' }], { role: 'litpi.count' }); },
          low(rows), place('line', { mark: looks.motion ? 'moving' : 'still' }), place('side', { mark: 'left' }), place('side', { mark: 'right' }),
          text([{ t: state, s: 'strong' }], { role: 'litpi.state' }))),
        () => stages(parts.way.value()),
        () => task(parts.task.value(), parts.live.value()),
        follow('helpers', crew),
        follow('skills', used),
        follow('foot', (facts) => row('foot', { mark: 'edge' }, ...foot(facts), place('line')))),
      node('spacer', { size: 'xs' })), // oh-my-pi writes the scale of its input box over the last pixels
    row: (rows) => node('col', { role: 'litpi.row', mark: () => parts.look.value() }, low(rows),
      follow('line', line),
      follow('last', (last) => rows() >= LEAST && row('last', {}, place('corner'), words([plain(` ${last}`)], 'said')))),
  };
}
