// The card above the input: what the core and the session's events know, drawn as rows of cells. Both programs cut or
// refuse a line that is too long, so every width here is counted on the safe side. `now` moves the light; at rest the
// same card stands still.
import { LOOP } from './live.mjs';
import { iconFontHere, roundHere, savedRound } from './round.mjs';
import { settingsDir } from './state.mjs';

const PINK = [255, 45, 149];
const VIOLET = [180, 140, 255];
const LAVENDER = [215, 135, 255];
const CYAN = [95, 215, 255];
const FLAME = [255, 99, 55];
const AMBER = [255, 175, 60];
const GREEN = [107, 219, 143];
const RED = [255, 95, 95];
const WHITE = [255, 255, 255];
export const GREY = [118, 126, 137];
const RAIL = [70, 80, 92];
const TRACK = [42, 35, 64];
const MUTED = [45, 51, 59];
const INK = [11, 15, 20];
const BRAND = [[125, 207, 255], [122, 162, 247], [187, 154, 247], [247, 118, 142]];
/** The border, the title and the evening of each state. */
const EVENING = { sun: [[125, 207, 255], [122, 162, 247], [200, 144, 220]], sea: [[247, 118, 142], [187, 154, 247], [122, 162, 247], [125, 207, 255], [61, 89, 161]] };
const LOOKS = {
  work: { mark: CYAN, edge: [PINK, VIOLET, CYAN], ...EVENING },
  idle: { mark: GREY, edge: [PINK, VIOLET, CYAN], ...EVENING },
  turn: { mark: AMBER, edge: [AMBER, [255, 208, 128], AMBER], sun: [[255, 201, 90], AMBER, [224, 138, 30]], sea: [[255, 217, 138], AMBER, [224, 138, 30], [154, 100, 32], [90, 64, 32]] },
  done: { mark: GREEN, edge: [CYAN, GREEN, CYAN], sun: [[214, 245, 170], [150, 230, 150], GREEN], sea: [[214, 245, 170], GREEN, CYAN, [122, 162, 247], [61, 89, 161]] },
};
export const WIDEST = 120;
const WIDE = /[\u1100-\u115f\u2329\u232a\u2e80-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1b000}-\u{1b2ff}\u{1f000}-\u{3fffd}]|\p{Extended_Pictographic}/u;
const cell = (letter) => (WIDE.test(letter) ? 2 : 1);
export const cells = (text) => [...text].reduce((sum, letter) => sum + cell(letter), 0);
/** Text of a plan or a program: no codes, nothing without a width of its own. */
const clean = (text) => String(text).normalize('NFC').replace(/\u001b\[[\d;:]*[A-Za-z]/gu, '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\ufe00-\ufe0f]+/gu, ' ').trim();
function cut(text, most) {
  if (cells(text) <= most) return text;
  let kept = '';
  for (const letter of text) {
    if (cells(kept + letter) > most - 1) break;
    kept += letter;
  }
  return most > 0 ? `${kept.trimEnd()}…` : '';
}

let answers = null;
let font = null;
// This runs with every drawing, so the settings and the font folders are read once and only when they decide something.
const once = {
  get saved() { return (answers ??= savedRound(settingsDir())); },
  iconFont: () => (font ??= iconFontHere()),
};
/** How this terminal shows colour (24, 256 or 0), whether it gets round ends, and whether the card may move. */
export function looksOf(env = process.env, known = once) {
  const depth = env.NO_COLOR || env.TERM === 'dumb' ? 0 : /truecolor|24bit/iu.test(env.COLORTERM ?? '') ? 24 : 256;
  return { depth, round: depth > 0 && roundHere(env, known), motion: depth > 0 && env.LITPI_HUD_MOTION !== 'off' };
}

const blend = (a, b, t) => a.map((value, k) => Math.round(value + (b[k] - value) * Math.max(0, Math.min(1, t))));
const mix = (stops, t) => {
  const at = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const from = Math.min(stops.length - 2, Math.floor(at));
  return blend(stops[from], stops[from + 1], at - from);
};
const light = (rgb) => rgb.reduce((sum, value, k) => sum + [0.2126, 0.7152, 0.0722][k] * (value <= 10 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4), 0);
const inks = new Map();
/** Letters for a coloured cell: the same hue, as deep as it takes to read them well (4.5 to 1). */
function inkOn(back, start = 0.4) {
  const key = `${back} ${start}`;
  if (!inks.has(key)) {
    const [low, high] = [Math.min(...back), Math.max(...back)];
    let ink;
    for (let deep = start; deep >= 0; deep -= 0.01) {
      ink = back.map((value) => Math.round(255 * deep * (0.05 + (1.9 * (value - low)) / Math.max(1, high - low))));
      if ((light(back) + 0.05) / (light(ink) + 0.05) >= 4.5) break;
    }
    if (inks.size > 500) inks.clear();
    inks.set(key, ink);
  }
  return inks.get(key);
}
const wave = (seconds, length, shift = 0) => 0.5 + 0.5 * Math.sin((seconds / length + shift) * 2 * Math.PI);
/** The hue circle, light enough for a dark window. */
const hue = (at) => [0, 1 / 3, 2 / 3].map((shift) => Math.round(165 + 90 * Math.cos((at + shift) * 2 * Math.PI)));

// A row is a list of cells: { letter, wide, ink, back, bold }. Colour becomes codes only at the very end.
const say = (text, ink = null, { back = null, bold = false } = {}) => [...text].map((letter) => ({ letter, wide: cell(letter), ink, back, bold }));
const room = (row) => row.reduce((sum, { wide }) => sum + wide, 0);
const gap = (count) => say(' '.repeat(Math.max(0, count)));
const fit = (row, most) => {
  const kept = [];
  let left = most;
  for (const one of row) {
    if (one.wide > left) break;
    kept.push(one);
    left -= one.wide;
  }
  return [...kept, ...gap(left)];
};
function codes({ ink, back, bold }, depth) {
  const colour = (rgb, start) => {
    if (depth === 24) return `;${start};2;${rgb.join(';')}`;
    const [r, g, b] = rgb.map((value) => (value < 48 ? 0 : value < 115 ? 1 : Math.floor((value - 35) / 40)));
    return `;${start};5;${16 + 36 * r + 6 * g + b}`;
  };
  return `${bold ? ';1' : ''}${ink ? colour(ink, 38) : ''}${back ? colour(back, 48) : ''}`;
}
function print(row, depth) {
  if (depth === 0) return row.map(({ letter }) => letter).join('');
  let text = '';
  let last = '';
  for (const one of row) {
    const next = codes(one, depth);
    if (next !== last) text += `${last ? '\u001b[0m' : ''}${next ? `\u001b[${next.slice(1)}m` : ''}`;
    text += one.letter;
    last = next;
  }
  return last ? `${text}\u001b[0m` : text;
}

/** A window of the Claude plan: [name, facts, its length]. */
const HOUR = 3600000;
/** A window that has started again since the last answer is not known until the next one. */
export const windows = ({ limits, now = 0 }) => (limits ? [['5h', limits.five, 5 * HOUR], ['1w', limits.week, 168 * HOUR]].map(([name, one, length]) => [name, one?.reset && one.reset <= now ? null : one, length]) : []);
const level = (percent) => (percent >= 90 ? RED : percent >= 70 ? AMBER : GREEN);
/** Amber within ten points of the automatic note, red from there on. */
const heatOf = ({ percent, handoff }, calm) => (percent >= (handoff ?? 90) ? RED : percent >= (handoff ?? 80) - 10 ? AMBER : calm);
export const sizeOf = (tokens) => (tokens >= 1e6 ? `${Math.round(tokens / 1e5) / 10}m` : `${Math.round(tokens / 1000)}k`);

/** m:ss, or h:mm:ss past the hour. */
export function clock(ms) {
  const all = Math.max(0, Math.floor(ms / 1000));
  const [h, m, s] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60].map((n) => String(n));
  return h === '0' ? `${m}:${s.padStart(2, '0')}` : `${h}:${m.padStart(2, '0')}:${s.padStart(2, '0')}`;
}

// The evening: half a sun over the sea, in the last three rows between the borders. Its rim is cut in eighths of a
// cell, so it is round, and two dark slits cross it.
const SUN = 18;
const domeOf = (size, high) => Array.from({ length: high }, (_, line) => Array.from({ length: size }, (__, x) => {
  const up = high - 1 - line;
  const side = (x + 0.5 - size / 2) / (size / 2);
  const eighths = Math.round(Math.sqrt(1 - side * side) * high * 8) - up * 8;
  if (eighths <= 0) return null;
  return eighths < 8 ? '▁▂▃▄▅▆▇'[eighths - 1] : '▆▇█'[up] ?? '█';
}));
const DOME = domeOf(SUN, 3);
const STARS = [[0, -27], [1, -21], [0, -16], [1, -11], [0, -7], [1, -4], [0, 21], [1, 24], [0, 28], [1, 31], [0, 34]];
const SPEEDS = [2.3, 1.1, 0.7];
/** The sea so far from the middle of the sun, or null where it is flat. */
function waveAt(off, s, stops, tone = (rgb) => rgb, [a, b, c] = SPEEDS) {
  const far = Math.abs(off);
  const level = 1.05 - far / 34 + 0.62 * (Math.sin(far * 0.62 - s * a) + 0.8 * Math.sin(off * 0.31 + s * b) + 0.6 * Math.sin(off * 1.37 - s * c));
  return level < 0.22 ? null : say(level > 1 ? '~' : level > 0.55 ? '-' : '.', tone(blend(RAIL, mix(stops, far / 52), Math.min(1, 0.2 + level * 0.55))), { bold: level > 1.5 });
}
/** Paints the evening into cells nothing uses. `t` is null at rest. The sun stays away when text needs its place. */
function evening(rows, look, t, dim) {
  const spread = rows.map((row) => row.flatMap((one) => (one.wide === 2 ? [one, null] : [one])));
  const width = spread[0].length;
  const free = (line, x) => spread[line][x]?.letter === ' ' && !spread[line][x].back;
  const clear = (line, from, to) => { for (let x = from; x < to; x += 1) if (!free(line, x)) return false; return true; };
  const tone = (rgb) => (dim ? blend(rgb, RAIL, 0.55) : rgb);
  const s = t ?? 0;
  let at = Math.round(width * 0.6);
  while (at + SUN + 2 <= width && ![0, 1, 2].every((line) => clear(line, at - 2, at + SUN + 2))) at += 1;
  if (at + SUN + 2 > width) return rows;
  const open = Array.from({ length: width }, (_, x) => clear(2, Math.max(0, x - 2), Math.min(width, x + 3)));
  for (const [line, off] of STARS) {
    const x = at + off;
    if (x < 3 || x > width - 4 || !clear(line, x - 3, x + 4)) continue;
    const light = wave(s, 3.7, off * 0.33);
    spread[line][x] = say(light > 0.85 ? '*' : light > 0.45 ? '+' : '.', tone(blend(RAIL, off % 2 ? VIOLET : BRAND[0], 0.35 + 0.65 * light)))[0];
  }
  for (let x = 0; x < width; x += 1) {
    if (!open[x]) continue;
    const drop = waveAt(x - at - SUN / 2 + 0.5, s, look.sea, tone);
    if (drop) [spread[2][x]] = drop;
  }
  DOME.forEach((line, up) => line.forEach((letter, x) => {
    if (!letter) return;
    const heat = t === null ? 0.25 : wave(s, 3, up * 0.24 + 0.09 * Math.sin(x * 0.8 + s * 1.6));
    const slit = up > 0 && '▇▆'.includes(letter) && x > 0 && x < SUN - 1 && letter === '█▇▆'[up];
    [spread[up][at + x]] = say(letter, tone(blend(look.sun[up], WHITE, 0.38 * heat)), { back: slit ? INK : null });
  }));
  return spread.map((line) => line.filter(Boolean));
}

/** What the state is called, and which look it takes. What waits for the user comes before everything else. */
export function stateOf({ run, working, asks, planned, finished, route, step }) {
  if (run?.waiting > 0) return ['turn', `YOUR TURN · ${run.waiting} step${run.waiting === 1 ? '' : 's'}`, '●'];
  if (working) return ['work', step ? LOOP[step.at] : route?.skill === 'litpi-plan' ? 'PLAN' : route?.skill === 'litpi-review' ? 'REVIEW' : 'WORK', '●'];
  if (run && !run.mine) return ['idle', 'OPEN PLAN', '○'];
  if (run?.paused) return ['turn', 'PAUSED', '●'];
  if (finished) return ['done', 'DONE', '✓'];
  if (run || asks || planned) return ['turn', 'YOUR TURN', '●'];
  return ['idle', 'READY', '○'];
}

/** Whether the card has something to move: work, the end of a plan, and at first what waits for the user. At rest it costs nothing. */
export const moves = (facts) => {
  const { now = 0, since = 0, finished } = facts;
  const [name] = stateOf(facts);
  return name === 'work' || (Boolean(finished) && now - finished.at < 1600) || (name === 'turn' && now - since < 20000);
};

/** The way the work goes: [label, 'done' | 'now' | 'todo'], and how much of the present stage is over. */
export function wayOf({ run, route, step, planned, finished, skills = [], working }) {
  const way = (names, at, part = 0) => ({ stages: names.map((name, k) => [name, k < at ? 'done' : k === at ? 'now' : 'todo']), part });
  const before = skills.some(({ id }) => id === 'interview') ? ['interview'] : [];
  if (run) return way([...before, 'plan', `work ${run.done}/${run.total}`, 'done'], before.length + 1, run.done / Math.max(1, run.total));
  if (finished) return way(['plan', `work ${finished.total}/${finished.total}`, 'done'], 3);
  if (step) return way(LOOP, step.at + (step.passed ? 1 : 0));
  if (route?.skill === 'litpi-interview') return way(['interview', 'plan', 'work', 'done'], working ? 0 : 1);
  if (route?.skill === 'litpi-plan') return way([...before, 'plan', 'work', 'done'], before.length + (planned ? 1 : 0));
  if (route) return way(['asked', route.skill.replace('litpi-', ''), 'answer'], working ? 1 : 3);
  return working ? way(['asked', 'work', 'answer'], 1) : null;
}

export const HELPER = { running: ['●', GREEN], waiting: ['○', GREY], back: ['✓', blend(GREEN, GREY, 0.4)], failed: ['✗', RED] };

const grey = (text) => say(text, GREY);
const plain = (text) => say(text, null, { bold: true }); // the terminal's own text colour, so it reads on light and dark
/** What the work is called on the card. */
export function titleOf({ run, finished, route, word: typed }) {
  const word = typed ?? route?.word;
  return run ? clean(run.name) : finished ? clean(finished.name) : route ? `lit ${word || 'loop'}` : word ? `lit ${word}` : 'ready';
}
/** The first of these that has room; a cut command would be a wrong one. */
const pick = (space, ...ways) => ways.find((way) => room(way) <= space) ?? fit(ways.at(-1), space);
export const TITLE = 16; // cells of the next row's title that the blocked rows leave it
export const blockedOf = (run) => (run?.blocked ? ` · ${run.blocked} blocked` : '');
/** The line under the stages: how far the plan is and what comes next, or what the user can type now. */
export function detailOf(facts, space, { gauge, breath = 0, blocked = '' }) {
  const { run, finished, helpers = [] } = facts;
  const [name] = stateOf(facts);
  const works = name === 'work';
  const next = run?.next ? clean(run.next) : '';
  const back = helpers.filter(({ state }) => state === 'back' || state === 'failed').length;
  /** The command to type, bright, and what it does. */
  const answers = (...parts) => parts.flatMap((part, k) => (k % 2 ? grey(part) : say(part, LOOKS[name].mark, { bold: true })));
  const lead = grey('└ ');
  const bar = run ? gauge(run.done / Math.max(1, run.total), 8, name === 'turn' ? [FLAME, AMBER] : [PINK, CYAN], works ? 0.5 * breath : 0) : [];
  const count = run ? [...grey('task '), ...plain(String(run.done)), ...grey(`/${run.total}${bar.length ? ' ' : ''}`), ...bar] : [];
  const start = [...lead, ...count];
  const starts = [blocked && [...start, ...plain(blocked)], run && start].filter(Boolean); // the blocked rows are the first to go
  const tell = (long, short) => pick(space, ...starts.map((one) => [...one, ...grey(' · '), ...long]), [...lead, ...long], [...lead, ...short]);
  if (run?.waiting > 0) {
    const yes = run.waitsForX ? 'lit approve x' : 'lit approve';
    return tell(answers(yes, ' runs them · ', 'lit deny', ' drops them'), answers(yes, ' · ', 'lit deny'));
  }
  if (run && !works && (run.paused || !run.mine)) return tell(answers('lit resume', ' goes on · ', 'lit cancel', ' ends it'), answers('lit resume', ' goes on'));
  if (finished) return tell([...say(`all ${finished.total} rows are done`, GREEN), ...grey(' · '), ...answers('lit review', ' looks it over')], answers('lit review', ' looks it over'));
  if (!works && facts.asks) return tell(answers('your answer', ' is what it waits for'), answers('your answer', ' is next'));
  if (!run && facts.planned) return tell([...grey('plan saved: '), ...plain(cut(clean(facts.planned), 28)), ...grey(' · '), ...answers('lit start work', ' runs it')], answers('lit start work', ' runs the saved plan'));
  if (run && next) {
    const lead2 = [...grey(' · next '), ...say('▸ ', CYAN)];
    const most = (one) => space - room(one) - room(lead2);
    const from = starts.find((one) => most(one) >= Math.min(TITLE, cells(next))) ?? start;
    return most(from) < 4 ? from : [...from, ...lead2, ...say(cut(next, most(from)))];
  }
  if (helpers.length) return [...lead, ...grey('helpers '), ...plain(String(back)), ...grey(`/${helpers.length} back`)];
  if (run) return pick(space, ...starts);
  if (facts.step) return pick(space, [...lead, ...grey(['say what done means', 'the check fails first', 'the smallest change that passes', facts.step.passed ? 'the tests passed' : 'the tests run', 'someone else reads the change'][facts.step.at])], []);
  if (name === 'idle' && facts.route) return tell(answers('lit now', ' says where this stands'), answers('lit now'));
  return [];
}
/** What the lower border tells: the context, the windows, the cost and where the session runs. */
export function footOf(facts, { gauge, branchSign = 'git ' }) {
  const { version, percent, window, model, effort, cost, branch } = facts;
  const heat = percent >= 90 ? RED : percent >= 70 ? AMBER : LAVENDER;
  return [
    percent !== null && percent !== undefined && [...grey('ctx '), ...say(`${percent}%`, heat, { bold: true }), ...gap(1), ...gauge(percent / 100, 5, heat !== LAVENDER ? [heat, heat] : [VIOLET, LAVENDER]), ...grey(window ? ` ${sizeOf(window)}` : '')],
    ...windows(facts).map(([called, one]) => one && [...say(`${'◔◑◕●'[Math.min(3, Math.max(0, Math.ceil(one.percent / 25) - 1))]} `, level(one.percent)), ...grey(`${called} `), ...say(`${one.percent}%`, level(one.percent))]),
    cost >= 0.005 && say(`$${cost.toFixed(2)}`, GREEN),
    branch && [...grey(branchSign), ...say(cut(clean(branch), 28), CYAN)],
    model && [...say(cut(clean(model), 32)), ...grey(effort ? ` [${clean(effort)}]` : '')],
    version && grey(`v${version}`),
  ].filter(Boolean);
}
export const noSkill = () => [...grey('no skill yet · type '), ...say('lit <task>', CYAN, { bold: true }), ...grey(' · '), ...say('lit help', CYAN, { bold: true }), ...grey(' lists all')];
const breathOf = (t) => (t === null ? 0 : wave(t, 2.4));
/** Pills and gauges in the depth and the form of the terminal. */
export function brushes({ depth, round, t = null }) {
  const pill = (text, stops, { ink = INK, lift = 0, sweep = false } = {}) => {
    if (depth === 0) return say(`[${text}]`);
    const letters = round ? [...text] : [...` ${text} `];
    const beam = sweep && t !== null ? ((t / 1.8) % 1) * 1.4 - 0.2 : null;
    const fill = (k) => {
      const at = letters.length < 2 ? 0 : k / (letters.length - 1);
      const light = beam === null ? 0 : Math.max(0, 1 - Math.abs(at - beam) / 0.18) * 0.6;
      return blend(mix(stops, at), WHITE, Math.min(0.8, lift + light));
    };
    const body = letters.flatMap((letter, k) => say(letter, ink ?? inkOn(fill(k)), { back: fill(k), bold: true }));
    return round ? [...say('\ue0b6', fill(0)), ...body, ...say('\ue0b4', fill(letters.length - 1))] : body;
  };
  const gauge = (share, size, stops, glow = 0) => {
    const whole = Math.max(0, Math.min(1, share)) * size;
    if (depth === 0) return say('#'.repeat(Math.round(whole)).padEnd(size, '-'));
    // The cell the fill ends in is part filled: its colour says how far.
    const colour = (k) => blend(TRACK, blend(mix(stops, k / (size - 1)), WHITE, k === Math.ceil(whole) - 1 ? glow : 0), whole - k);
    return Array.from({ length: size }, (_, k) => (round && (k === 0 || k === size - 1) ? say(k === 0 ? '\ue0b6' : '\ue0b4', colour(k)) : say(' ', null, { back: colour(k) }))).flat();
  };
  return { pill, gauge };
}
/** The border of a card. The installer draws the same one. */
export function frameOf({ width, look, name, t = null, fresh = false }) {
  const breath = breathOf(t);
  // Its own colours, a comet that runs along the top and back along the bottom, and a rainbow at the end.
  const trip = t === null || name !== 'work' ? null : ((t / 2.6) % 1) * 2;
  const edge = (text, at, side) => [...text].flatMap((letter, k) => {
    const x = at + k;
    let rgb = mix(look.edge, x / (width - 1));
    if (fresh && t !== null) rgb = hue(x / width - t * 0.8);
    else if (name === 'idle') rgb = blend(rgb, RAIL, 0.45);
    else if (name === 'turn') rgb = blend(rgb, INK, 0.35 * (1 - (t === null ? 1 : breath)));
    if (trip !== null && letter === '─' && (side === 'top') === (trip < 1)) {
      const long = width + 24;
      const tail = side === 'top' ? trip * long - 12 - x : x - (width + 12 - (trip - 1) * long);
      if (tail >= 0 && tail < 12) rgb = blend(rgb, tail < 2 ? WHITE : blend(PINK, FLAME, tail / 12), 1 - tail / 12);
    }
    return say(letter, rgb);
  });
  const border = ([open, close], side, left, right) => {
    const end = right ? [...gap(1), ...right, ...gap(1)] : [];
    const tail = `${right ? '─' : ''}${close}`;
    const head = [...edge(`${open}─`, 0, side), ...gap(1), ...left, ...gap(1)];
    const from = room(head);
    const line = Math.max(0, width - from - room(end) - tail.length);
    return [...head, ...edge('─'.repeat(line), from, side), ...end, ...edge(tail, width - tail.length, side)];
  };
  return { edge, border };
}
/** @returns the rows of the card, or one row for a narrow or low window. */
export function drawCard(facts, full, { rows = 40, depth = 0, round = false, motion = false, sun = true } = looksOf()) {
  const width = Math.min(full, WIDEST);
  const { run, percent, skills = [], tool, helpers = [], now = 0, since = 0, changed = 0, finished } = facts;
  const [name, label, dot] = stateOf(facts);
  const look = LOOKS[name];
  const works = name === 'work';
  const fresh = finished && now - finished.at < 1600; // the moment a plan is done
  const t = motion && moves(facts) ? now / 1000 : null;
  const breath = breathOf(t);
  const kick = t === null || now - changed > 700 ? 0 : 1 - (now - changed) / 700;
  const { pill, gauge } = brushes({ depth, round, t });

  const title = titleOf(facts);
  const next = run?.next ? clean(run.next) : '';
  const status = say(`${full < 46 ? label.split(' · ')[0] : label} ${dot}`, look.mark, { bold: name !== 'idle' });

  if (full < 40 || rows < 20) {
    // The piece that matters most stands first; what no longer fits is left out.
    const pieces = [pill('LIT', BRAND), say(` ${label}`, look.mark, { bold: true }), run && plain(` ${cut(title, 24)} ${run.done}/${run.total}`),
      tool && grey(` - ${cut(clean(tool.name), 16)}`), next && grey(` ▸ ${cut(next, 30)}`), !run && title !== 'ready' && plain(` ${title}`), percent !== null && percent !== undefined && grey(` · ctx ${percent}%`)].filter(Boolean);
    let line = [];
    for (const piece of pieces) if (room(line) + room(piece) <= full) line = [...line, ...piece];
    return [print(line, depth)];
  }

  const { edge, border } = frameOf({ width, look, name, t, fresh });
  const inside = width - 4;
  const both = (left, right) => (right.length && room(left) + room(right) + 2 <= inside ? [...left, ...gap(inside - room(left) - room(right)), ...right] : fit(left, inside));

  /** The stages, joined by rails: behind the present one graded, out of it filled by its count, ahead of it dim. */
  const map = (long) => {
    const way = wayOf(facts);
    if (!way) return ['PLAN', 'WORK', 'REVIEW'].flatMap((stage, k) => [...(k ? [...gap(1), ...say('━'.repeat(long), RAIL), ...gap(1)] : []), ...grey(`○ ${stage}`)]);
    const { stages, part } = way;
    const shade = (at) => blend(mix([FLAME, PINK, CYAN], at / Math.max(1, stages.length - 1)), RAIL, works || name === 'done' || name === 'turn' ? 0 : 0.5);
    return stages.flatMap(([stage, state], k) => {
      const rail = k === 0 ? [] : long === 0 ? gap(1) : [...gap(1), ...Array.from({ length: long }, (_, x) => {
        const from = stages[k - 1][1];
        const at = k - 1 + (x + 0.5) / long;
        if (from === 'todo') return say('─', RAIL);
        if (from === 'done') return say('━', shade(at));
        const lit = x < part * long ? shade(at) : RAIL;
        return say('━', works && t !== null && Math.floor(((t / 1.4) % 1) * long) === x ? blend(lit, WHITE, 0.75) : lit);
      }).flat(), ...gap(1)];
      if (state === 'done') return [...rail, ...say(`${stage} ✓`, shade(k))];
      if (state === 'todo') return [...rail, ...grey(long === 0 ? stage : `${stage} ·`)];
      const stops = name === 'turn' ? [[255, 154, 60], [255, 201, 90]] : works ? [VIOLET, CYAN] : [MUTED, MUTED];
      return [...rail, ...pill(stage, stops, { ink: works || name === 'turn' ? INK : [173, 181, 191], lift: works ? 0.18 * breath + 0.5 * kick : 0, sweep: works })];
    });
  };
  const detail = (space) => detailOf(facts, space, { gauge, breath, blocked: blockedOf(run) });
  const live = !works ? [] : [...say(`${'-\\|/'[t === null ? 0 : Math.floor(t / 0.12) % 4]} `, CYAN, { bold: true }), ...say(cut(clean(tool?.name ?? facts.verb ?? 'thinking'), inside < 76 ? 8 : 20)), ...grey(`${inside < 76 ? ' ' : ' · '}${clock(now - (tool?.at ?? since))}`)];

  const crew = (most) => {
    const shown = helpers.slice(0, most);
    const wideName = Math.min(26, Math.max(0, ...shown.map((one) => cells(clean(one.name)))));
    const list = shown.map(({ name: who, state, steps, tool: doing }, k) => {
      const [mark, rgb] = HELPER[state];
      const called = cut(clean(who), wideName);
      const pulse = Array.from({ length: 5 }, (_, x) => say('━', state === 'running' && t !== null && Math.floor(((t / 1.4 + k * 0.17) % 1) * 5) === x ? WHITE : state === 'back' ? HELPER.back[1] : RAIL)).flat();
      const row = [...grey(`${k === shown.length - 1 ? '└─' : '├─'} `), ...say(`${mark} `, rgb), ...say(called), ...gap(wideName - cells(called) + 2), ...pulse, ...say(` ${state}`, rgb)];
      const count = grey(steps ? ` · ${steps} step${steps === 1 ? '' : 's'}` : '');
      const busy = grey(doing && state === 'running' ? ` · ${cut(clean(doing), 16)}` : '');
      return pick(inside, [...row, ...count, ...busy], [...row, ...busy], row);
    });
    if (list.length === 0) return [];
    const more = helpers.length > shown.length ? grey(` · +${helpers.length - shown.length} more`) : [];
    return [[...grey(`┬ ${helpers.length} helper${helpers.length === 1 ? '' : 's side by side'}`), ...more], ...list];
  };
  const used = () => {
    if (skills.length === 0) return noSkill();
    let line = grey('skills');
    for (const one of skills) {
      const bright = one.now && name !== 'idle';
      const more = [...gap(1), ...pill(cut(clean(one.id), 28), bright ? [CYAN, CYAN] : [MUTED, MUTED], { ink: bright ? INK : [173, 181, 191], sweep: bright && works })];
      if (room(line) + room(more) > inside) break;
      line = [...line, ...more];
    }
    return line;
  };

  // In a narrow window the running tool goes beside the stages, so the next row keeps its title. Its place is as wide for
  // each tool: the rows do not jump when the tool changes.
  const place = inside < 76 && live.length ? [2, 1, 0].find((long) => room(map(long)) + 17 <= inside) : undefined;
  const beside = place !== undefined;
  const rail = place ?? [2, 1].find((long) => room(map(long)) <= inside) ?? 0;
  const space = inside - (live.length && !beside ? room(live) + 2 : 0);
  let body = [
    both(map(rail), beside ? live : []),
    // The next row's title makes place for the sun as long as enough of it is left.
    both(detail(inside >= 92 && !(run?.waiting > 0) ? Math.min(space, Math.max(56, space - SUN - 4)) : space), beside ? [] : live),
    ...crew(rows < 30 ? 2 : 5).map((row) => fit(row, inside)),
    fit(used(), inside),
  ];
  if (inside >= 80 && depth > 0 && sun) body = [...body.slice(0, -3), ...evening(body.slice(-3), look, works || fresh ? t : null, name === 'idle')];

  const mark = pill('🔥 LIT', BRAND, { ink: null, lift: works ? 0.22 * breath : 0, sweep: Boolean(fresh) });
  const top = [...mark, ...grey(' · '), ...say(cut(title, width - room(mark) - room(status) - 14), name === 'idle' ? GREY : look.mark, { bold: name !== 'idle' })];
  // Windows Terminal draws the round ends itself, but not the sign of a branch.
  const foot = footOf(facts, { gauge, branchSign: round && !process.env.WT_SESSION ? '\ue0a0 ' : 'git ' });
  let bottom = [];
  for (const piece of foot) {
    const longer = bottom.length ? [...bottom, ...grey(' · '), ...piece] : piece;
    if (room(longer) <= width - 8) bottom = longer;
  }
  return [border('╭╮', 'top', top, status), ...body.map((row) => [...edge('│', 0), ...gap(1), ...row, ...gap(1), ...edge('│', width - 1)]), border('╰╯', 'bottom', bottom.length ? bottom : grey('lit help'), null)]
    .map((row) => print(row, depth));
}

export const left = (ms) => {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const [days, hours] = [Math.floor(minutes / 1440), Math.floor(minutes / 60)];
  return days ? `${days}d${hours % 24}h` : hours ? `${hours}h${minutes % 60}m` : `${minutes}m`;
};
/** How long a window lasts at the pace so far; null when it lasts until it starts again, or when it is too early to say. */
const lasts = ({ percent, reset }, length, now) => {
  const [rest, gone] = [reset - now, length - (reset - now)];
  const out = ((100 - percent) / percent) * gone;
  return reset && rest > 0 && gone >= length / 10 && percent > 0 && percent < 100 && out < rest ? out : null;
};

/** The usual short name of a Claude model, `O5.6`; any other model keeps its own. */
export function shortModel(id) {
  const [, name, number, part] = /(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2})(?!\d))?/iu.exec(id) ?? [];
  return name ? `${name[0].toUpperCase()}${number}${part ? `.${part}` : ''}` : cut(clean(id), 32);
}

export const RAMPS = new Map([[GREEN, [[47, 214, 160], [107, 240, 200]]], [AMBER, [[255, 204, 68], [255, 136, 51]]], [RED, [[255, 85, 102], PINK]], [LAVENDER, [VIOLET, LAVENDER]]]);
const DIVIDERS = [PINK, [255, 102, 187], VIOLET, [143, 176, 255], [0, 229, 255]];
const about = (ms) => (ms >= 48 * HOUR ? `~${Math.round(ms / (24 * HOUR))}d` : ms >= HOUR ? `~${Math.round(ms / HOUR)}h` : `~${Math.max(5, Math.round(ms / 300000) * 5)}m`);

/** The facts of the status line behind the product's name, each with its weight. */
export function piecesOf(facts, { gauge }) {
  const { percent, window, handoff, model, effort, git, now = 0 } = facts;
  const text = (words) => say(words, LAVENDER);
  const known = percent !== null && percent !== undefined;
  return [
    [8, model ? text(` | ${shortModel(model)}${effort ? ` [${clean(effort)}]` : ''}`) : []],
    [9, [...text('ctx '), ...(known ? gauge(percent, 3, heatOf(facts, LAVENDER)) : []), ...text(`${known ? `${percent}%` : '?'}${window ? `/${sizeOf(window)}` : ''}`)]],
    [5, handoff && text(`handoff@${handoff}%`)],
    ...windows(facts).map(([called, one, length], k) => {
      if (!one) return [7 - k, [...text(`${called} `), ...gauge(0, 2, GREEN), ...text('--%')]];
      const out = lasts(one, length, now);
      const tone = out !== null && one.percent < 70 ? AMBER : level(one.percent);
      const [ink] = RAMPS.get(tone);
      return [7 - k, [...text(`${called} `), ...gauge(one.percent, 2, tone), ...say(`${one.percent}%`, ink), ...text(one.reset ? ` ↻ ${left(one.reset - now)}` : ''), ...say(out === null ? '' : ` ! out ${about(out)}`, ink)]];
    }),
    [2, git && text(`git ${cut(clean(git), 40)}`)],
  ].filter(([, row]) => row);
}
/** The status line under the input, on two lines where one is too narrow, and the user's last words under it. What has no room is left out, the least important first. */
export function drawRow(facts, full, { rows = 40, depth = 0, round = false } = looksOf()) {
  const { version, last } = facts;
  const gauge = (value, size, tone) => {
    const [from, to] = RAMPS.get(tone);
    const exact = (Math.max(0, Math.min(100, value)) * size) / 100;
    const whole = Math.floor(exact);
    const eighth = exact > whole ? Math.max(1, Math.min(7, Math.round((exact - whole) * 8))) : 0;
    const body = Array.from({ length: size }, (_, k) => say(k < whole ? '█' : k === whole && eighth ? '▏▎▍▌▋▊▉'[eighth - 1] : depth ? ' ' : '░', mix([from, to], k / (size - 1)), { back: TRACK })).flat();
    return round ? [...say('\ue0b6', exact > 0 ? from : TRACK), ...body, ...say('\ue0b4', whole >= size ? to : TRACK)] : [...body, ...gap(1)];
  };
  const label = depth ? ` 🔥LIT v${version} ` : `[🔥LIT v${version}]`;
  const brand = [...label].map((letter, k, { length }) => {
    const back = mix(BRAND, k / (length - 1));
    const end = depth && (k === 0 || k === length - 1);
    return end && round ? say(k ? '\ue0b4' : '\ue0b6', back)[0] : say(letter, inkOn(back, letter === '.' ? 0.48 : 0.4), { back, bold: true })[0];
  });
  const pieces = piecesOf(facts, { gauge });
  pieces[0][1].unshift(...brand);
  const pack = (list) => list.reduce((lines, [, row], k) => {
    const line = lines.at(-1);
    if (line && room(line) + 3 + room(row) <= full) line.push(...say(' │ ', round ? DIVIDERS[(k - 1) % DIVIDERS.length] : LAVENDER), ...row);
    else lines.push([...row]);
    return lines;
  }, []);
  const fitted = (most, least) => {
    const list = [...pieces];
    for (;;) {
      const lines = pack(list);
      const last = list.reduce((a, b) => (b[0] < a[0] ? b : a));
      if (lines.length <= most) return lines;
      if (list.length === 1 || last[0] >= least) return null;
      list.splice(list.indexOf(last), 1);
    }
  };
  // One line without git; a narrow window gets a second line before anything else goes.
  const lines = fitted(1, 3) ?? (full >= 40 && rows >= 24 ? fitted(2, 9) : null) ?? fitted(1, 9) ?? pack(pieces.slice(0, 1));
  const words = clean(last ?? '');
  return [...lines, words && full >= 40 && rows >= 24 && say(`└─ ${cut(words, Math.min(full - 3, 120))}`, [168, 168, 168])].filter(Boolean).map((row) => print(fit(row, Math.min(full, room(row))), depth));
}

// The installer and the card in Tern draw with the same paint, so that they look like this one.
export { AMBER, BRAND, clean, CYAN, cut, DIVIDERS, DOME, evening, fit, FLAME, gap, GREEN, grey, heatOf, inkOn, LAVENDER, level, LOOKS, mix, PINK, print, RED, room, say, STARS, SUN, TRACK, VIOLET, wave, waveAt, WHITE };
