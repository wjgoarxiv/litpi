// The card, the line below the input and the picture as nodes of oh-my-pi, for the Tern terminal. It lays an add-on's part into
// a box of its own width and cuts rows that were drawn for the whole pane; nodes fit themselves into it. The facts and
// their words come from `card.mjs`, the colours from the user's theme.
import { AMBER, BRAND, brushes, clean, cut, CYAN, detailOf, GREEN, GREY, HELPER, LAVENDER, left, print, RAMPS, RED, shortModel, sizeOf, stateOf, titleOf, windows } from './card.mjs';
import { LOOP } from './live.mjs';
import { drawMark, LEAST } from './mark.mjs';

const BETWEEN = /^(?:TMUX|STY|ZELLIJ|HERDR_(?:ENV|PANE_ID|TAB_ID|WORKSPACE_ID)|CMUX_(?:WORKSPACE_ID|SURFACE_ID|REMOTE_TRANSPORT)|WMUX|WMUX_SURFACE_ID|DEVENV_RELOAD_FILE)$/u;
/** Whether oh-my-pi speaks to Tern in nodes here. It asks the same: TERM does not count, as a Tern pane may inherit any. */
export const nodesHere = (env = process.env) => env.TERM_PROGRAM?.toLowerCase() === 'tern' && env.TERN_TSP !== '0' && env.PI_TUI_NATIVE !== '0'
  && !Object.keys(env).some((name) => env[name] && BETWEEN.test(name));

const TONES = { work: 'info', turn: 'warning', done: 'success', idle: 'muted' };
const STYLES = new Map([[CYAN, 'info'], [GREEN, 'success'], [AMBER, 'warning'], [RED, 'error'], [GREY, 'muted'], [LAVENDER, 'accent'], [HELPER.back[1], 'success']]);
for (const [tone, [ink]] of RAMPS) STYLES.set(ink, STYLES.get(tone));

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
const muted = (t) => ({ t, s: 'muted' });
const none = { gauge: () => [] };
const MOST = 60; // cells of the picture's lines, less than the box has in the narrowest pane
const LOW = 24; // rows of a window in which the card and the line below the input keep one row each
const CREW = 3; // rows of helpers; the others are counted
const heat = (percent, calm) => (percent >= 90 ? 'error' : percent >= 70 ? 'warning' : calm);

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
  if (finished) return { count: [finished.total, finished.total], next: false, words: [{ t: 'lit review', s: 'success strong' }, muted(' looks it over')] };
  const row = detailOf(facts, Infinity, none);
  const start = run ? [...`└ task ${run.done}/${run.total} · `].length : 2;
  const words = spans(row.slice(start));
  const next = words[0]?.t.startsWith('next ') ?? false;
  if (next) words.splice(0, 2);
  const plain = next || stateOf(facts)[0] === 'turn'; // what waits for the user, and what comes next, is not grey
  return { count: run ? [run.done, run.total] : null, next, words: plain ? words.map(({ t, s }) => ({ t, s: next || s === 'muted' ? '' : s })) : words };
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
  const { pill } = brushes(looks);
  const task = taskOf(facts);
  const [five, week] = windows(facts).map(([, one]) => (one ? { percent: one.percent, left: one.reset ? left(one.reset - now) : '' } : null));
  const ctx = { percent: facts.percent ?? null, size: facts.window ? sizeOf(facts.window) : '' };
  const here = facts.branch ? cut(clean(facts.branch), 28) : '';
  const called = facts.model ? cut(`${shortModel(facts.model)}${facts.effort ? ` [${clean(facts.effort)}]` : ''}`, 32) : '';
  return {
    picture: drawMark(facts, MOST, { ...looks, rows: LEAST }).slice(1, -1).join('\n'),
    tone: TONES[name],
    look: name,
    head: { pill: print(pill('🔥 LIT', BRAND, { ink: null }), looks.depth), title: titleOf(facts), state: `${label} ${dot}` },
    way: stagesOf(facts),
    live: name === 'work' ? { tool: clean(tool?.name ?? 'thinking'), at: tool?.at ?? since } : null,
    task,
    helpers: crewOf(helpers),
    skills: skills.map(({ id, now: lit }) => [clean(id), lit && name !== 'idle']),
    // The evening is three rows high.
    short: !task.count && task.words.length === 0 && helpers.length === 0 && name !== 'work',
    foot: { ...ctx, git: here, model: called, version: facts.version },
    line: { version: facts.version, model: called, ...ctx, handoff: facts.handoff ?? null, five: five ?? null, week: week ?? null, git: here },
    last: cut(clean(facts.last ?? ''), 120),
  };
}

/** `update` takes new facts; `card` and `row` build the nodes that follow them. `jsx` and `signal` are oh-my-pi's. */
export function createView({ jsx, signal }, looks) {
  const node = (kind, props, ...children) => jsx(kind, children.length > 0 ? { ...props, children } : props);
  const text = (list, more) => node('text', { spans: list, ...more });
  const line = (list, more) => text(list, { truncate: 'end', ...more });
  const row = (props, ...children) => node('row', { gap: 'sm', ...props }, ...children);
  const badge = (words, tone, more) => node('badge', { text: words, tone, ...more });
  // Empty places that `dress.mjs` draws in; without it they take no room.
  const place = (name, more, ...children) => node('el', { tag: 'div', role: `litpi.${name}`, ...more }, ...children);
  const low = (rows) => () => rows() < LOW && place('low');
  // The only place with colours of its own: a small terminal, as wide as its letters.
  const pill = (coded, wide) => node('ansi', { role: 'litpi.pill', text: coded, cols: wide, basis: `${wide}ch`, min: { w: `${wide}ch` }, shrink: 0 });

  const parts = {};
  const follow = (name, draw) => {
    const { value } = parts[name];
    return () => { const now = value(); return now === null || now === '' ? null : draw(now); };
  };
  // A row with three others below it stands higher than the evening, so it may be as wide as the card.
  const below = (own) => ({ mark: own + parts.helpers.value().rows.length + (parts.short.value() ? 2 : 1) >= 3 ? 'free' : 'near' });
  const stages = (way) => row({ wrap: true, ...below(parts.task.value().count || parts.task.value().words.length > 0 || parts.live.value() ? 1 : 0) }, ...(way ?? ['PLAN', 'WORK', 'REVIEW']).map((one, k, all) => {
    const part = (...both) => row({ shrink: 0 }, ...both); // a stage goes on to the next row with the rail before it
    if (!way) return part(k > 0 && text([muted('──')], { role: 'litpi.rail', mark: 'todo' }), text([muted(`○ ${one}`)]));
    const [stage, state] = one;
    const rail = k > 0 && text([muted(all[k - 1][1] === 'done' ? '━━' : '──')], { role: state === 'now' ? 'litpi.path' : 'litpi.rail', mark: all[k - 1][1] === 'done' ? `k${k}` : 'todo' });
    if (state === 'now') return part(rail, badge(stage, () => parts.tone.value(), { role: 'litpi.now' }));
    return part(rail, text(state === 'done' ? [{ t: `${stage} ✓`, s: 'success' }] : [muted(stage)], state === 'done' ? { role: 'litpi.done', mark: `k${k + 1}` } : {}));
  }));
  const live = ({ tool, at }) => row({ role: 'litpi.live', shrink: 0 }, looks.motion && node('spinner', { style: 'braille', tone: 'info' }), text([{ t: tool, s: '' }, muted(' ·')], { wrap: 'none' }),
    node('elapsed', { [looks.motion ? 'age' : 'stopped']: Date.now() - at, format: 'clock' }));
  const count = ({ count: is }) => is && text(named(is.join('/'), ''), { role: 'litpi.count' });
  const task = ({ count: is, next, words }, now) => (is || words.length > 0 || now) && row({ justify: 'between', gap: 'md', ...below(0) }, row({ shrink: 1, gap: 'sm' },
    (is || words.length > 0) && text([muted('└')], { shrink: 0 }), is && text([muted('task '), ...named(is.join('/'), '')], { wrap: 'none', shrink: 0 }), is && node('progress', { value: is[0] / Math.max(1, is[1]), tone: () => parts.tone.value(), min: { w: '5ch' } }),
    next && text([muted('next')], { role: 'litpi.next', wrap: 'none', shrink: 0 }), next && text([muted('▸')], { shrink: 0 }), words.length > 0 && text(words, { role: 'litpi.words', shrink: 1 })), now && live(now));
  const crew = ({ rows: list, more }) => list.length > 0 && node('col', {}, ...list.map(({ who, state }, k) => {
    const [mark, ink] = HELPER[state];
    const s = STYLES.get(ink);
    return row({}, line([muted(k === list.length - 1 ? '└─ ' : '├─ '), { t: `${mark} `, s }, { t: who, s: '' }], { role: 'litpi.who' }), text([muted('━━━━')], { role: 'litpi.track', mark: state, wrap: 'none' }),
      text([{ t: state, s }], { wrap: 'none' }), k === list.length - 1 && more > 0 && text([muted(`+${more} more`)], { wrap: 'none' }));
  }));
  const gauge = (percent, tone, wide) => node('progress', { value: percent / 100, tone, role: 'litpi.gauge', min: { w: `${wide - 1}ch` } });
  /** Facts in a row with a point between them; the context is `first`. */
  const dotted = (list) => list.filter(Boolean).map((one, k) => row({ role: 'litpi.fact', mark: k > 0 ? 'more' : 'first', shrink: 0 }, k > 0 && text([muted('·')]), ...one));
  /** A fact of the line below the input, with the bar before it. */
  const piece = (mark, ...inside) => row({ role: 'litpi.piece', shrink: 0 }, text([muted(' │ ')], { role: 'litpi.bar', mark, wrap: 'none' }), ...inside);
  const fact = (list) => text(list, { wrap: 'none' });
  const named = (words, s) => [{ t: words, s }];
  const limit = (mark, name, one) => { const percent = one?.percent ?? null; return piece(mark, fact(named(name, 'accent')), percent !== null && gauge(percent, heat(percent, 'success'), 4), fact(named(percent === null ? '--%' : `${percent}%`, percent === null ? 'accent' : heat(percent, 'success'))), one?.left && fact([muted(`↻ ${one.left}`)])); };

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
        follow('head', ({ pill: coded, title, state }) => row({ justify: 'between', gap: 'md', mark: 'edge' },
          row({ shrink: 1 }, pill(coded, 8), line([muted('· '), { t: title, s: 'strong' }], { role: 'litpi.title' }), () => count(parts.task.value())),
          low(rows), place('line'), place('side', { mark: 'left' }), place('side', { mark: 'right' }), place('evening', { mark: looks.motion ? 'moving' : 'still' }, place('meteor'), place('sea', { mark: 'left' }), place('sea', { mark: 'right' }),
            ...['s1', 's2', 's3', 's4', 's5'].map((mark) => place('star', { mark })), ...['up', 'middle', 'down'].map((mark) => place('sun', { mark }))),
          node('text', { role: 'litpi.state', spans: () => [{ t: state, s: `strong ${parts.tone.value()}` }], wrap: 'none', shrink: 0 }))),
        () => stages(parts.way.value()),
        () => task(parts.task.value(), parts.live.value()),
        follow('helpers', crew),
        follow('skills', (list) => (list.length > 0 ? row({ wrap: true }, text([muted('skills')]), ...list.map(([id, lit]) => badge(id, lit ? 'info' : 'neutral', { role: 'litpi.skill', mark: lit ? 'lit' : 'rest' })))
          : text(parts.look.value() === 'idle' ? [muted('no skill yet · type '), { t: 'lit <task>', s: 'info' }, muted(' to start one')] : [muted(' ')]))),
        follow('short', (yes) => yes && text([muted(' ')])),
        follow('foot', ({ percent, size, git, model, version }) => row({ mark: 'edge' }, ...dotted([
          percent !== null && [text([muted('ctx')]), text(named(`${percent}%`, heat(percent, 'info')), { wrap: 'none' }), gauge(percent, heat(percent, 'accent'), 6), size && text([muted(size)])],
          git && [text([muted('git '), { t: git, s: 'info' }], { wrap: 'none' })], model && [text(named(model, ''), { wrap: 'none' })], [text([muted(`v${version}`)], { wrap: 'none' })],
        ]), place('line')))),
      node('spacer', { size: 'xs' })), // oh-my-pi writes the scale of its input box over the last pixels
    row: (rows) => node('col', { role: 'litpi.row', mark: () => parts.look.value() }, low(rows),
      follow('line', ({ version, model, percent, size, handoff, five, week, git }) => row({ wrap: true, role: 'litpi.hud' },
        row({ wrap: true, role: 'litpi.half' }, badge(`🔥LIT v${version}`, 'info', { role: 'litpi.brand' }),
          model && piece('k1', fact(named(model, 'accent'))),
          piece('k2', fact(named('ctx', 'accent')), percent !== null && gauge(percent, heat(percent, 'accent'), 4), fact(named(`${percent === null ? '--' : percent}%${size && `/${size}`}`, percent === null ? 'accent' : heat(percent, 'accent')))),
          handoff !== null && piece('k3', fact(named(`handoff@${handoff}%`, 'accent')))),
        row({ wrap: true, role: 'litpi.half' }, limit('k4', '5h', five), limit('k5', '1w', week),
          git && piece('k6', fact([muted('git '), { t: git, s: 'info' }]))))),
      follow('last', (words) => rows() >= LEAST && row({ role: 'litpi.last' }, line([muted(`└─ ${words}`)], { shrink: 1 })))),
  };
}
