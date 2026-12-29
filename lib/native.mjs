// The card, the line below the input and the picture as nodes of oh-my-pi, for the Tern terminal. It lays an add-on's part into
// a box of its own width and cuts rows that were drawn for the whole pane; nodes fit themselves into it. The facts and
// their words come from `card.mjs`, the colours from the user's theme.
import { AMBER, BRAND, brushes, clean, cut, CYAN, detailOf, footOf, GREEN, GREY, HELPER, LAVENDER, noSkill, piecesOf, print, RAMPS, RED, stateOf, titleOf, wayOf } from './card.mjs';
import { drawMark, LEAST } from './mark.mjs';

const BETWEEN = /^(?:TMUX|STY|ZELLIJ|HERDR_(?:ENV|PANE_ID|TAB_ID|WORKSPACE_ID)|CMUX_(?:WORKSPACE_ID|SURFACE_ID|REMOTE_TRANSPORT)|WMUX|WMUX_SURFACE_ID|DEVENV_RELOAD_FILE)$/u;
/** Whether oh-my-pi speaks to Tern in nodes here. It asks the same: TERM does not count, as a Tern pane may inherit any. */
export const nodesHere = (env = process.env) => env.TERM_PROGRAM?.toLowerCase() === 'tern' && env.TERN_TSP !== '0' && env.PI_TUI_NATIVE !== '0'
  && !Object.keys(env).some((name) => env[name] && BETWEEN.test(name));

const TONES = { work: 'info', turn: 'warning', done: 'success', idle: 'muted' };
const STYLES = new Map([[CYAN, 'info'], [GREEN, 'success'], [AMBER, 'warning'], [RED, 'error'], [GREY, 'muted'], [LAVENDER, 'accent'], [HELPER.back[1], 'success']]);
for (const [tone, [ink]] of RAMPS) STYLES.set(ink, STYLES.get(tone));

/** Cells as styled text. The place of a gauge, which nodes do not draw with letters, closes up. */
function spans(row) {
  const list = [];
  row.forEach(({ letter, ink, bold }, k) => {
    if (letter === ' ' && row[k - 1]?.letter === ' ') return;
    const s = [bold && 'strong', STYLES.get(ink)].filter(Boolean).join(' ');
    if (list.length > 0 && list.at(-1).s === s) list.at(-1).t += letter;
    else list.push({ t: letter, s });
  });
  return list;
}
/** On the line below the input only what has a warning is coloured; the bar before the model's name is a border. */
const quiet = (list) => list.map(({ t, s }, k) => ({ t: k > 0 ? t : t.replace(/^ \| /u, ''), s: s === 'accent' ? 'muted' : s }));
const muted = (t) => ({ t, s: 'muted' });
const none = { gauge: () => [] };
const MOST = 60; // cells of the picture's lines, less than the box has in the narrowest pane

/** What each part shows, as plain values: a part is only built again when its value has changed. */
function valuesOf(facts, looks) {
  const { run, skills = [], helpers = [], tool, now, since } = facts;
  const [name, label, dot] = stateOf(facts);
  const { pill } = brushes(looks);
  return {
    picture: drawMark(facts, MOST, { ...looks, rows: LEAST }).slice(1, -1).join('\n'),
    tone: TONES[name],
    look: name,
    head: { pill: print(pill('🔥 LIT', BRAND, { ink: null }), looks.depth), title: titleOf(facts), state: `${label} ${dot}` },
    way: wayOf(facts)?.stages ?? null,
    live: name === 'work' ? { tool: clean(tool?.name ?? 'thinking'), at: tool?.at ?? since } : null,
    detail: { spans: spans(detailOf(facts, Infinity, none)), done: run ? run.done / Math.max(1, run.total) : null },
    helpers: helpers.map(({ name: who, state, steps, tool: doing }) => ({ who: clean(who), state, steps, doing: doing && state === 'running' ? clean(doing) : '' })),
    skills: skills.map(({ id, now: lit }) => [clean(id), lit && name !== 'idle']),
    foot: footOf(facts, none).map(spans),
    line: { pill: print(pill(`🔥LIT v${facts.version}`, BRAND, { ink: null }), looks.depth), pieces: piecesOf(facts, none).map(([, row]) => quiet(spans(row))).filter((row) => row.length > 0) },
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
  // The only place with colours of its own: a small terminal, as wide as its letters.
  const pill = (coded, wide) => node('ansi', { role: 'litpi.pill', text: coded, cols: wide, basis: `${wide}ch`, min: { w: `${wide}ch` }, shrink: 0 });

  const parts = {};
  const follow = (name, draw) => {
    const { value } = parts[name];
    return () => { const now = value(); return now === null || now === '' ? null : draw(now); };
  };
  const stages = (way) => row({ wrap: true }, ...(way ?? ['PLAN', 'WORK', 'REVIEW']).flatMap((one, k, all) => {
    if (!way) return [k > 0 && text([muted('━━')]), text([muted(`○ ${one}`)])];
    const [stage, state] = one;
    const rail = k > 0 && text([muted(all[k - 1][1] === 'todo' ? '──' : '━━')], { role: 'litpi.rail', mark: all[k - 1][1] === 'done' ? `k${k}` : 'todo' });
    if (state === 'now') return [rail, badge(stage, () => parts.tone.value(), { role: 'litpi.now' })];
    return [rail, text(state === 'done' ? [{ t: `${stage} ✓`, s: 'success' }] : [muted(`${stage} ·`)], state === 'done' ? { role: 'litpi.done', mark: `k${k + 1}` } : {})];
  }));
  const live = ({ tool, at }) => row({ shrink: 0 }, looks.motion && node('spinner', { style: 'braille', tone: 'info' }), text([{ t: tool, s: '' }, muted(' ·')], { wrap: 'none' }),
    node('elapsed', { [looks.motion ? 'age' : 'stopped']: Date.now() - at, format: 'clock' }));
  const crew = (all, shown) => all.length > 0 && node('col', { gap: 'xs' },
    text([muted(`┬ ${all.length} helper${all.length === 1 ? '' : 's side by side'}${all.length > shown.length ? ` · +${all.length - shown.length} more` : ''}`)]),
    ...shown.map(({ who, state, steps, doing }, k) => {
      const [mark, ink] = HELPER[state];
      const s = STYLES.get(ink);
      return line([muted(`${k === shown.length - 1 ? '└─' : '├─'} `), { t: `${mark} `, s }, { t: `${who} `, s: '' }, { t: state, s }, muted(`${steps ? ` · ${steps} step${steps === 1 ? '' : 's'}` : ''}${doing ? ` · ${doing}` : ''}`)]);
    }));
  const joined = (list) => list.flatMap((one, k) => (k > 0 ? [muted(' · '), ...one] : one));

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
    // `rows` tells how high the window is now; a low one has no place for the picture, nor for all of the helpers.
    card: (rows) => node('col', { gap: 'sm' },
      follow('picture', (coded) => rows() >= LEAST && node('ansi', { role: 'litpi.picture', text: coded, cols: MOST })),
      node('card', { role: 'litpi.card', tone: () => parts.tone.value(), mark: () => parts.look.value() },
        follow('head', ({ pill: coded, title, state }) => row({ justify: 'between', gap: 'md', mark: 'edge' },
          row({ shrink: 1 }, pill(coded, 8), line([{ t: title, s: 'strong' }], { role: 'litpi.title' })),
          place('line'), place('side', { mark: 'left' }), place('side', { mark: 'right' }), place('evening', { mark: looks.motion ? 'moving' : 'still' }, place('meteor'), place('sea', { mark: 'left' }), place('sea', { mark: 'right' }),
            ...['s1', 's2', 's3', 's4', 's5'].map((mark) => place('star', { mark })), ...['up', 'middle', 'down'].map((mark) => place('sun', { mark }))),
          node('text', { role: 'litpi.state', spans: () => [{ t: state, s: `strong ${parts.tone.value()}` }], wrap: 'none', shrink: 0 }))),
        row({ justify: 'between', gap: 'md' }, () => stages(parts.way.value()), follow('live', live)),
        follow('detail', ({ spans: list, done }) => list.length > 0 && row({ gap: 'md' }, line(list, { shrink: 1 }), done !== null && node('progress', { value: done, tone: () => parts.tone.value(), min: { w: '8ch' } }))),
        follow('helpers', (all) => crew(all, all.slice(0, rows() < LEAST ? 1 : 5))),
        follow('skills', (list) => (list.length > 0 ? row({ wrap: true }, text([muted('skills')]), ...list.map(([id, lit]) => badge(id, lit ? 'info' : 'neutral', { role: 'litpi.skill', mark: lit ? 'lit' : 'rest' }))) : text(spans(noSkill())))),
        follow('foot', (list) => row({ mark: 'edge' }, text(list.length > 0 ? joined(list) : [muted('lit help')]), place('line')))),
      node('spacer', { size: 'xs' })), // oh-my-pi writes the scale of its input box over the last pixels
    row: (rows) => node('col', { role: 'litpi.row', gap: 'xs' },
      follow('line', ({ pill: coded, pieces }) => row({ wrap: true, gap: 'md' }, pill(coded, [...coded.replace(/\u001b\[[\d;]*m/gu, '')].length + 1), ...pieces.map((one) => text(one, { wrap: 'none' })))),
      follow('last', (words) => (rows() >= LEAST || parts.helpers.value().length === 0) && row({}, line([muted(`└─ ${words}`)], { shrink: 1 })))),
  };
}
