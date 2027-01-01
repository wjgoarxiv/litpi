// The look of the card of `native.mjs` in the Tern terminal: the same cells, colours and motion as the card of `card.mjs` in any
// other terminal. Every letter stands on a cell of 7.8 x 16.5 px, in the font the user gave their terminal. It only dresses nodes
// that stand without it too, so where Tern does not take it the card keeps the user's theme.
import { AMBER, BRAND, CYAN, DIVIDERS, DOME, FLAME, inkOn, LAVENDER, LOOKS, mix, PINK, RAMPS, STARS, SUN, TRACK, VIOLET, wave, waveAt } from './card.mjs';

const CELL = 7.8;
const ROW = 16.5;
export const STEPS = 16; // colours of a pill or of the way through the work, from its first to its last cell
export const SKY = 18; // cells on the right of the sun, where the running tool stands
const FREE = 16; // px of the pane beside a line that is wider than the card
const GAP = 'calc(6px + 14px)'; // over the line in Console: Tern's bar under the input reaches 6 px down to it, and Reader leaves 14
const LEAST = 84; // cells of a card that has room for the evening
const [HIGH, LEFT, MID] = [`${ROW}px`, `${CELL * 3}px`, `${ROW / 2 - 0.5}px`];
const px = (cells) => `${Math.round(cells * CELL * 1000) / 1000}px`;
const hex = (rgb) => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
const deep = (rgb) => `light-dark(${hex(rgb.map((value) => value * 0.66))}, ${hex(rgb)})`; // for letters and lines on a light window
const FONT = 'var(--tv-font, var(--mono)), monospace';

const CARD = '.sf-card.nohead[data-role="litpi.card"]'; // named in full, to come before what Tern says of every card
const HUD = '.sf-col[data-role="litpi.row"]'; // the line below the input
const CARD_BOX = `.sf-col:has(> ${CARD})`; // with the picture over the card
const MOVING = `${CARD}[data-mark="work"]:has([data-mark="moving"])`; // while work runs, unless the user wants no motion
const part = (name, rest = '') => `${CARD} [data-role="litpi.${name}"]${rest}`;
const both = (rest = '') => `${CARD}${rest}, ${HUD}${rest}`;
const count = (most, say) => Array.from({ length: most }, (_, k) => say(k)).join('\n');
/** The card and the line of a low chat: one row each. `chat` says which. */
const low = (chat) => [
  [[`${CARD}${chat} .sf-card-body > *:not(:first-child)`, `${CARD}${chat} [data-role="litpi.side"]`, `${CARD}${chat} [data-role="litpi.line"]`, `${HUD}${chat} [data-role="litpi.last"]`], 'display: none;'],
  [[`${CARD}${chat} [data-role="litpi.count"]`], 'display: block;'], [[`${CARD}${chat} .sf-card-body > [data-mark="edge"]`], 'padding: 0;'], [[`${HUD}${chat}`], `height: ${HIGH}; overflow-y: clip;`],
].map(([names, rules]) => `${names.join(', ')} { ${rules} }`).join('\n');

/** One colour for each cell. */
const cellwise = (colours) => `linear-gradient(90deg, ${colours.map((colour, k) => `${colour} ${px(k)} ${px(k + 1)}`).join(', ')})`;
/** The cells of a gauge from `--a` to `--b`; those of the line below have an end of the first and of the last colour. */
const filled = (size, ends = 0) => cellwise(Array.from({ length: size }, (_, k) => {
  const at = Math.max(0, Math.min(1, (k - ends) / (size - 1 - 2 * ends)));
  return `color-mix(in srgb, var(--b) ${Math.round(at * 100)}%, var(--a))`;
}));
const LINE = `no-repeat 0 ${MID} / 100% 1px`; // a thin line in the middle of its row
const THICK = `no-repeat 0 ${ROW / 2 - 1}px / 100% 2px`;

// What moves in the sky is a film: its frames stand under one another in a row that shows one of them.
const film = (frames) => `"${frames.map((line) => line.trimEnd().replaceAll('\\', '\\\\')).join('\\a ')}"`;
const FAR = 66; // cells of the sea on the left of the sun
const TURN = (3 * 2 * Math.PI) / 2.3; // seconds until the waves begin again
const SEA = 64; // frames in that time
const sea = (letters) => film(Array.from({ length: SEA }, (_, k) => Array.from({ length: FAR + SUN + SKY }, (__, x) => {
  const off = x - FAR - SUN / 2 + 0.5;
  // The native waves with their slower two brought to one pace, so that the film can begin again without a jump.
  const letter = Math.abs(off) < SUN / 2 ? null : waveAt(off, (k / SEA) * TURN, [CYAN, CYAN], undefined, [3, 1, 1].map((times) => (times * 2 * Math.PI) / TURN))?.[0].letter;
  return letters.includes(letter) ? letter : ' ';
}).join('')));
const TWINKLE = 12;
const NEAR = 28; // cells of the sky on the left of the sun
const stars = (row, letters) => film(Array.from({ length: TWINKLE }, (_, k) => {
  const line = Array.from({ length: NEAR + SUN + SKY }, () => ' ');
  for (const [at, off] of STARS) {
    if (at !== row || off > SUN + SKY - 4) continue;
    const light = wave((k / TWINKLE) * 3.7, 3.7, off * 0.33);
    const letter = light > 0.85 ? '*' : light > 0.45 ? '+' : '.';
    if (letters.includes(letter)) line[NEAR + off] = letter;
  }
  return line.join('');
}));
/** The colours of the stars, each in the cells around it. */
const starlight = (row) => {
  const here = STARS.filter(([at]) => at === row).map(([, off]) => [NEAR + off, off % 2 ? 'var(--violet)' : 'var(--star)']);
  return `linear-gradient(90deg, ${here.map(([x, colour], k) => `${colour} ${px(k ? (here[k - 1][0] + x) / 2 : 0)} ${px(k < here.length - 1 ? (x + here[k + 1][0]) / 2 : NEAR + SUN + SKY)}`).join(', ')})`;
};
/** The colours of the sea on both sides of the sun, as strong as the letters of its layer. */
const water = (share) => {
  const stop = (n) => `color-mix(in srgb, var(--w${n}) ${share}%, var(--rail))`;
  return `linear-gradient(90deg, ${[5, 4, 3, 2, 1, 2, 3, 4, 5].map((n, k) => `${stop(n)} ${px(FAR + SUN / 2 + (k - 4) * 13)}`).join(', ')})`;
};
/** One row of the sun, cut as its blocks are. */
const slice = (row) => {
  const [first, last] = [row.findIndex(Boolean), row.findLastIndex(Boolean)];
  const tops = row.flatMap((letter, x) => (letter ? [[x, letter], [x + 1, letter]] : [])).map(([x, letter]) => `${px(x)} ${Math.round((1 - (' ▁▂▃▄▅▆▇█'.indexOf(letter)) / 8) * ROW * 100) / 100}px`);
  return `clip-path: polygon(${px(first)} 100%, ${tops.join(', ')}, ${px(last + 1)} 100%);`;
};
/** The light on the sun at its strongest: a pattern over its columns. */
const GLOW = cellwise(Array.from({ length: 8 }, (_, x) => `rgba(255, 255, 255, ${Math.round(34 + 4 * Math.sin((x / 8) * 2 * Math.PI)) / 100})`));
const waters = ({ sea: stops }) => stops.map((rgb, k) => `--w${k + 1}: ${deep(rgb)};`).join(' ');
const suns = ({ sun }) => sun.map((rgb, k) => `--s${k + 1}: ${hex(rgb)};`).join(' ');
const FIRE = [FLAME, PINK, CYAN];

export const DRESS = `
${both()} {
  --ink: light-dark(#1f2430, #e8ecf4); --dim: light-dark(#5f6672, #767e89); --green: light-dark(#17783f, #6bdb8f); --amber: light-dark(#9a5b00, #ffaf3c); --red: light-dark(#c42f2f, #ff5f5f);
  --rail: light-dark(#c3cad4, #46505c); --track: light-dark(#ddd6ee, ${hex(TRACK)}); --quiet: light-dark(#e4e6ea, #2d333b); --quiet-ink: light-dark(#40474f, #adb5bf);
  --cyan: light-dark(#006f99, ${hex(CYAN)}); --violet: light-dark(#6a3fd1, ${hex(VIOLET)}); --lavender: light-dark(#8a35bd, ${hex(LAVENDER)}); --star: light-dark(#2f7fae, ${hex(BRAND[0])});
  --e1: light-dark(#e0247f, ${hex(PINK)}); --e2: light-dark(#8a5cf0, ${hex(VIOLET)}); --e3: light-dark(#1c9ccb, ${hex(CYAN)});
  --lead: var(--cyan); --on: ${hex(VIOLET)}; --off: ${hex(CYAN)}; --on-ink: #0b0f14; --use: ${hex(CYAN)}; --way: ${hex(PINK)}; --way-end: ${hex(CYAN)};
  ${suns(LOOKS.work)} ${waters(LOOKS.work)}
  font: 400 13px/${HIGH} ${FONT}; letter-spacing: calc(${CELL}px - 1ch); font-variant-ligatures: none; color: var(--ink);
}
/* Tern's look Console alone has \`--cn-gut\`. Its input is narrower than its part of the chat, so there the card and the line are moved
   in to it: 1040 px at most, in the middle, whose left end stands \`--cn-gut\` less 12 px further in. */
${CARD_BOX}, ${HUD} { --from: min(calc(max(0px, (100% - 1040px) / 2) + var(--cn-gut, 12px) - 12px), calc(var(--cn-gut, 0px) * 999)); --to: min(max(0px, (100% - 1040px) / 2), calc(var(--cn-gut, 0px) * 999)); }
${CARD_BOX} { margin: 0 var(--to) 0 var(--from); }
${CARD} { container: litpi / inline-size; position: relative; border: none; border-radius: 0; background: none; box-shadow: none; overflow: visible; }
${both('[data-mark="idle"]')} {
  --e1: light-dark(#d9a3bf, #aa3d79); --e2: light-dark(#b9a9dc, #8370b6); --e3: light-dark(#9cc4d4, #549bb6); --lead: var(--dim); --on: var(--quiet); --off: var(--quiet); --on-ink: var(--quiet-ink);
  --s1: light-dark(#bfe0ee, #5f88a5); --s2: light-dark(#bccaec, #5e759f); --s3: light-dark(#e0cbe6, #816d93);
}
${both('[data-mark="turn"]')} { --e1: ${deep(AMBER)}; --e2: ${deep([255, 208, 128])}; --e3: ${deep(AMBER)}; --lead: var(--amber); --on: #ff9a3c; --off: #ffc95a; --way: ${hex(FLAME)}; --way-end: ${hex(AMBER)}; --use: #ffc95a; ${suns(LOOKS.turn)} ${waters(LOOKS.turn)} }
${both('[data-mark="done"]')} { --e1: var(--cyan); --e2: var(--green); --e3: var(--cyan); --lead: var(--green); ${suns(LOOKS.done)} ${waters(LOOKS.done)} }
${CARD} > .sf-card-body { position: relative; display: flex; flex-direction: column; gap: 0; padding: 0; }
${CARD} .sf-card-body > * { min-height: ${HIGH}; margin: 0; padding: 0 ${px(2)}; }
${CARD} .sf-card-body > .sf-hidden { display: none; }
${CARD} .sf-card-body .sf-col, ${HUD} { gap: 0; }
${both(' .sf-row')} { min-height: ${HIGH}; gap: 0; align-items: flex-start; }
${part('body')} { position: relative; }
${both(' .sf-text')}, ${both(' .sf-text span')}, ${both(' .sf-elapsed')} { font: inherit; letter-spacing: inherit; font-variant-ligatures: inherit; }
${both(' .sf-text')} { color: var(--ink); min-height: ${HIGH}; white-space: pre; }
${both(' .sf-elapsed')} { color: var(--dim); }

/* A letter the user's font may not have, or not as wide as a cell, gets a cell of its own, and one of Korean, Chinese or Japanese two. */
${both(' .sf-t-num')} { display: inline-block; width: ${CELL}px; height: ${HIGH}; letter-spacing: 0; text-align: center; vertical-align: top; color: inherit; }
${both(' .sf-t-mono')} { display: inline-block; width: ${px(2)}; height: ${HIGH}; letter-spacing: 0; text-align: center; vertical-align: top; }
${both(' .sf-t-strong')} { color: var(--ink); } ${both(' .sf-text .sf-t-strong')} { font-weight: 700; }
${both(' .sf-t-muted')} { color: var(--dim); } ${both(' .sf-t-info')} { color: var(--cyan); } ${both(' .sf-t-accent')} { color: var(--lavender); }
${both(' .sf-t-success')} { color: var(--green); } ${both(' .sf-t-warning')} { color: var(--amber); } ${both(' .sf-t-error')} { color: var(--red); }

/* The frame: two sides with their corners, from the middle of the first row to the middle of the last, and a line in each of the
   two that fills what the words leave. */
${part('side')} { position: absolute; top: ${MID}; bottom: ${MID}; left: ${CELL / 2 - 0.5}px; width: ${CELL * 1.5 + 0.5}px; min-height: 0; padding: 0; border: 1px solid var(--e1); border-right: none; border-radius: 5px 0 0 5px; pointer-events: none; }
${part('side', '[data-mark="right"]')} { left: auto; right: ${CELL / 2 - 0.5}px; border: 1px solid var(--e3); border-left: none; border-radius: 0 5px 5px 0; }
${CARD} .sf-card-body > [data-mark="edge"] { padding: 0 ${LEFT}; }
${CARD} .sf-card-body > [data-mark="edge"]:last-child { padding-right: ${px(2)}; }
${part('line')} { position: relative; flex: 1 1 0; min-width: ${CELL}px; height: ${HIGH}; margin: 0 ${CELL}px; overflow: hidden; background: linear-gradient(90deg, var(--e1), var(--e2) 50%, var(--e3)) ${LINE}; }
${CARD} .sf-card-body > :last-child [data-role="litpi.line"] { margin-right: 0; background: linear-gradient(90deg, var(--e2), var(--e3)) ${LINE}; }
${part('title')} { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
${part('state')} { margin-left: auto; }
${part('title')} .sf-t-strong, ${part('state')} span { color: var(--lead); }
${CARD}[data-mark="idle"] :is([data-role="litpi.title"], [data-role="litpi.state"]) .sf-text .sf-t-strong, ${CARD}[data-mark="idle"] :is([data-role="litpi.title"], [data-role="litpi.state"]).sf-text .sf-t-strong { font-weight: 400; }
${part('count')} { display: none; }

/* Pills: a cell for each letter with a colour of its own, and a round cell at each end. */
${both(' [data-role^="litpi.pill"]')} { position: relative; display: flex; flex: none; height: ${HIGH}; border-radius: ${CELL}px / ${ROW / 2}px; overflow: hidden; font-weight: 700; color: var(--on-ink); letter-spacing: 0; }
${both(' [data-role^="litpi.pill"] > span')} { flex: none; width: ${CELL + 1}px; margin-right: -1px; padding-right: 1px; height: ${HIGH}; text-align: center; white-space: pre; background: var(--on); }
${both(' [data-role^="litpi.pill"] > .wide')} { width: ${CELL * 2 + 1}px; }
${count(STEPS + 1, (k) => `${both(` [data-role="litpi.pill-now"] > .lp${k}`)} { background: color-mix(in srgb, var(--off) ${Math.round((k / STEPS) * 100)}%, var(--on)); }
${both(` [data-role="litpi.pill-lit"] > .lp${k}`)} { background: ${hex(mix(BRAND, k / STEPS))}; color: ${hex(inkOn(mix(BRAND, k / STEPS)))}; }`)}
${part('pill-skill')} { margin-left: ${CELL}px; color: var(--quiet-ink); } ${part('pill-skill')} > span { background: var(--quiet); }
${part('pill-skill', '[data-mark="lit"]')} { color: #0b0f14; } ${part('pill-skill', '[data-mark="lit"]')} > span { background: var(--use); }

/* Gauges fill a cell at a time: \`--n\` whole cells and \`--p\` eighths. On the card the colour of the last cell says how far it is,
   below the input its fill ends there. */
${both(' [data-role="litpi.gauge"]')} { --n: 0; --p: 0; --rest: 100%; flex: none; height: ${HIGH}; border-radius: ${CELL}px / ${ROW / 2}px; --a: var(--violet); --b: var(--lavender); }
${both(' [data-role="litpi.gauge"].lg-task')} { --a: var(--way); --b: var(--way-end); width: ${px(8)}; --cells: ${filled(8)}; }
${both(' [data-role="litpi.gauge"].lg-ctx')} { width: ${px(5)}; --cells: ${filled(5)}; }
${both(' [data-role="litpi.gauge"].lg-line')} { width: ${px(5)}; --cells: ${filled(5, 1)}; }
${both(' [data-role="litpi.gauge"].lg-limit')} { width: ${px(4)}; --cells: ${filled(4, 1)}; }
${CARD} [data-role="litpi.gauge"] { background: linear-gradient(90deg, transparent calc(var(--n) * ${CELL}px), color-mix(in srgb, var(--track) var(--rest), transparent) calc(var(--n) * ${CELL}px) calc((var(--n) + 1) * ${CELL}px), var(--track) calc((var(--n) + 1) * ${CELL}px)), var(--cells); }
${HUD} [data-role="litpi.gauge"] { background: linear-gradient(90deg, transparent calc((var(--n) + var(--p) / 8) * ${CELL}px), var(--track) calc((var(--n) + var(--p) / 8) * ${CELL}px)), var(--cells); }
${count(8, (k) => `${both(` [data-role="litpi.gauge"][data-n="${k + 1}"]`)} { --n: ${k + 1}; } ${both(` [data-role="litpi.gauge"][data-p="${k}"]`)} { --p: ${k}; --rest: ${100 - 12.5 * k}%; }`)}
${CARD} [data-role="litpi.gauge"][data-tone="warning"] { --a: var(--amber); --b: var(--amber); } ${CARD} [data-role="litpi.gauge"][data-tone="error"] { --a: var(--red); --b: var(--red); }
${[...RAMPS.values()].slice(0, 3).map(([from, to], k) => `${HUD} [data-role="litpi.gauge"][data-tone="${['success', 'warning', 'error'][k]}"] { --a: ${hex(from)}; --b: ${hex(to)}; }`).join('\n')}

/* The way through the work, in the colours of a fire that cools down: behind the present stage a thick line, ahead of it a thin one. */
${count(STEPS + 1, (k) => `${CARD} [data-mark="f${k}"] { --f: ${deep(mix(FIRE, k / STEPS))}; --f1: ${deep(mix(FIRE, (k + 1) / STEPS))}; --f2: ${deep(mix(FIRE, (k + 3) / STEPS))}; }`)}
${part('done')}, ${part('done')} span { color: var(--f); }
${part('rail')} { position: relative; flex: none; width: ${px(2)}; height: ${HIGH}; margin: 0 ${CELL}px; background: linear-gradient(var(--rail), var(--rail)) ${LINE}; }
${part('tight')} [data-role="litpi.rail"] { width: ${CELL}px; }
${part('rail', '.thick')} { background: linear-gradient(90deg, var(--f1) ${CELL}px, var(--f2) ${CELL}px) ${THICK}; }
${part('rail', '.lit1')} { background: linear-gradient(90deg, var(--f1) ${CELL}px, var(--rail) ${CELL}px) ${THICK}; }
${part('rail', '.lit0')} { background: linear-gradient(var(--rail), var(--rail)) ${THICK}; }
${CARD}[data-mark="idle"] :is([data-role="litpi.done"], .thick) { opacity: 0.6; }

/* Small signs, drawn, because a font may lack them. */
${part('corner')} { flex: none; width: ${CELL}px; height: ${HIGH}; background: linear-gradient(var(--dim), var(--dim)) no-repeat ${CELL / 2 - 0.5}px 0 / 1px ${ROW / 2 + 0.5}px, linear-gradient(var(--dim), var(--dim)) no-repeat ${CELL / 2 - 0.5}px ${MID} / 100% 1px; }
${part('corner', '.long')}, ${HUD} [data-role="litpi.corner"] { width: ${px(2)}; }
${part('corner', '.tee')} { background-size: 1px 100%, 100% 1px; }
${HUD} [data-role="litpi.corner"] { flex: none; height: ${HIGH}; background: linear-gradient(var(--said), var(--said)) no-repeat ${CELL / 2 - 0.5}px 0 / 1px ${ROW / 2 + 0.5}px, linear-gradient(var(--said), var(--said)) no-repeat ${CELL / 2 - 0.5}px ${MID} / 100% 1px; }
${part('pie')} { flex: none; width: ${CELL}px; height: ${HIGH}; --t: var(--green); } ${part('pie', '[data-tone="warning"]')} { --t: var(--amber); } ${part('pie', '[data-tone="error"]')} { --t: var(--red); }
${part('pie')}::before { content: ""; display: block; width: 6.8px; height: 6.8px; margin: ${(ROW - 6.8) / 2}px 0.5px; border-radius: 50%; border: 1px solid var(--t); background: conic-gradient(var(--t) var(--q), transparent var(--q)); }
${count(4, (k) => `${part('pie', `[data-mark="q${k + 1}"]`)} { --q: ${90 * (k + 1)}deg; }`)}
${part('branch')} { position: relative; flex: none; width: ${CELL}px; height: ${HIGH}; background: linear-gradient(var(--dim), var(--dim)) no-repeat 1px 3.5px / 1px 10px; }
${part('branch')}::before { content: ""; position: absolute; left: 1px; top: 5.5px; width: 5.3px; height: 6px; border: 1px solid var(--dim); border-top: none; border-left: none; border-radius: 0 0 3.5px 0; }
${part('branch')}::after { content: ""; position: absolute; left: 4.5px; top: 3.6px; width: 2.6px; height: 2.6px; border-radius: 50%; background: var(--dim); }

/* The rows between the edges. A row under the evening gives it the right part; the words end two cells before the sun. */
${part('left')} { flex: 0 1 auto; min-width: 0; } ${part('live')} { flex: none; margin-left: auto; padding-left: ${px(2)}; }
${part('words')} { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
${part('tool')} { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
${part('skills')} { flex: 0 1 auto; min-width: 0; height: ${HIGH}; overflow: hidden; }
${part('track')} { position: relative; flex: none; width: ${px(5)}; height: ${HIGH}; background: linear-gradient(var(--rail), var(--rail)) ${THICK}; } ${part('track', '[data-mark="back"]')} { background: linear-gradient(var(--green), var(--green)) ${THICK}; opacity: 0.7; }
${part('spin')} { flex: none; width: ${px(2)}; height: ${HIGH}; overflow: hidden; white-space: pre; font-weight: 700; color: var(--cyan); } ${part('spin')}::before { content: ${film(['-', '\\', '|', '/'])}; display: block; }

/* What a card has no room for is left out, the least important first. */
${count(56, (k) => `@container litpi (width < ${px(20 + 2 * k)}) { ${CARD} [data-mark="w${20 + 2 * k}"] { display: none; } }`)}

/* The line below the input. The bar before a fact that begins a row lies left of the edge, where it is cut off. */
${HUD} { --said: light-dark(#5f6672, #a8a8a8); margin: min(${GAP}, calc(var(--cn-gut, 0px) * 999)) calc(var(--to) + ${LEFT}) 0 calc(var(--from) - ${LEFT}); }
/* Its row is \`--row\` long. One that needs more than the card's width grows to both sides, once ${FREE} px stay free at both ends of the pane;
   until then its facts wrap in the card's width. Tern pads the chat by \`--tv-px\`, but not in its look Spine, where it pads this
   part by \`--sp-side\` instead: there the line takes that room as its own, so that a share of 100% is the pane. In Console the middle
   of the input stands right of the pane's, and the line needs twice that much more. */
${HUD} { --row: calc((var(--t, 0) * 10 + var(--u, 0)) * ${CELL}px); align-self: center; width: calc(100% - var(--from) - var(--to)); min-width: min(calc(var(--row) + 1px), calc((100% + 2 * var(--tv-px, 0px) / var(--sf-zoom, 1) - min(2 * var(--tv-px, 0px), var(--sp-side, 0px)) - ${2 * FREE}px - max(0px, var(--cn-gut, 12px) - 12px) - var(--row)) * 999)); }
.sf-col:not([data-role]):has(> ${HUD}:only-child) { padding-left: 0; padding-right: 0; } ${HUD}:only-child { width: calc(100% - var(--from) - var(--to) - 2 * var(--sp-side, 0px)); }
${count(30, (k) => `${HUD}:has(.t${k}) { --t: ${k}; }`)} ${count(10, (k) => `${HUD}:has(.u${k}) { --u: ${k}; }`)}
${HUD} [data-role="litpi.size"] { display: none; }
${HUD} [data-role="litpi.last"] { padding-left: ${LEFT}; }
${HUD} [data-role="litpi.hud"] { margin-right: -${LEFT}; clip-path: inset(0 0 0 ${px(2)}); }
${HUD} [data-role="litpi.half"] { min-width: 0; }
${HUD} [data-role="litpi.pill-lit"] { margin-left: ${LEFT}; }
${HUD} [data-role="litpi.bar"] { flex: none; width: ${LEFT}; height: ${HIGH}; background: linear-gradient(var(--k), var(--k)) no-repeat ${CELL * 1.5 - 0.5}px 0 / 1px 100%; }
${HUD} [data-mark="k0"] { --k: var(--lavender); } ${DIVIDERS.map((rgb, k) => `${HUD} [data-mark="k${k + 1}"] { --k: ${deep(rgb)}; }`).join(' ')}
${[...RAMPS.values()].slice(0, 3).map(([from], k) => `${HUD} .sf-t-${['success', 'warning', 'error'][k]} { color: ${deep(from)}; }`).join(' ')}
${HUD} [data-role="litpi.said"] { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--said); }

/* What moves while work runs, as on the terminal's card: the pills breathe, a light sweeps over the stage at work and over the
   skill in use, a pill that is new opens with a flash, and a comet runs along the upper edge and back along the lower one. In
   steps, because a smooth motion would redraw the window sixty times a second. */
${part('pill-now')}::after, ${part('pill-skill', '[data-mark="lit"]')}::after { content: ""; position: absolute; inset: 0; opacity: 0; mix-blend-mode: overlay; background: linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.75), rgba(255, 255, 255, 0)) no-repeat -80% 0 / 42% 100%; }
${MOVING} [data-role="litpi.pill-lit"] { animation: litpi-breath 2.4s steps(12) infinite; }
${MOVING} [data-role="litpi.pill-now"] { animation: litpi-open 0.7s steps(12) 1, litpi-breath 2.4s steps(12) infinite 0.7s; }
${MOVING} [data-role="litpi.pill-skill"][data-mark="lit"] { animation: litpi-open 0.7s steps(12) 1; }
${MOVING} :is([data-role="litpi.pill-now"], [data-role="litpi.pill-skill"][data-mark="lit"])::after { opacity: 1; animation: litpi-sweep 1.8s steps(24) infinite; }
${MOVING} [data-role="litpi.line"]::after { content: ""; position: absolute; left: 0; right: 0; top: ${MID}; height: 1px; background: linear-gradient(90deg, transparent, ${hex(FLAME)} 25%, ${hex(PINK)} 82%, #fff 86%) no-repeat -${px(12)} 0 / ${px(12)} 100%; animation: litpi-comet 5.2s steps(104) infinite; }
${MOVING} .sf-card-body > :last-child [data-role="litpi.line"]::after { background-image: linear-gradient(270deg, transparent, ${hex(FLAME)} 25%, ${hex(PINK)} 82%, #fff 86%); animation-name: litpi-comet-back; }
${MOVING} .lit0::after, ${MOVING} .lit1::after, ${MOVING} [data-role="litpi.track"][data-mark="running"]::after { content: ""; position: absolute; left: 0; top: ${ROW / 2 - 1}px; width: ${CELL}px; height: 2px; background: rgba(255, 255, 255, 0.75); animation: litpi-hop 1.4s steps(2) infinite; }
${MOVING} [data-role="litpi.tight"] :is(.lit0, .lit1)::after { animation: none; opacity: 0.4; }
${MOVING} [data-role="litpi.track"]::after { background: #fff; animation: litpi-walk 1.4s steps(5) infinite; }
${MOVING} [data-role="litpi.spin"]::before { animation: litpi-spin 0.48s steps(4) infinite; }

/* The evening in the last three rows between the edges: half a sun in three stripes, stars, and the sea in the lowest. Light
   climbs the sun, the waves run outward from it and the stars grow and shrink. */
${part('sky')} { display: none; }
@container litpi (width >= ${px(LEAST)}) {
  ${CARD} [data-role="litpi.body"]:has([data-role="litpi.sky"]) { flex-wrap: nowrap; }
  ${CARD} [data-role="litpi.body"]:has([data-role="litpi.sky"]) > [data-role="litpi.tight"], ${CARD} [data-role="litpi.body"]:has([data-role="litpi.sky"]) > [data-role="litpi.left"] { flex-wrap: nowrap; }
  ${part('sky')} { position: relative; display: block; flex: 1 0 ${px(SUN + SKY)}; height: ${HIGH}; margin-left: ${px(2)}; overflow: hidden; pointer-events: none; }
  ${part('sky', '.stage')} { flex-basis: ${px(SUN + SKY - 2)}; margin-left: 0; }
  ${CARD} [data-role="litpi.body"]:has([data-role="litpi.sky"]) > [data-role="litpi.live"] { position: absolute; right: ${px(2)}; top: 0; padding-left: 0; max-width: ${px(SKY + 1)}; }
  ${part('sun')} { position: absolute; top: 0; right: ${px(SKY)}; width: ${px(SUN)}; height: ${HIGH}; }
  ${['up', 'middle', 'sea'].map((name, k) => `${part('sun', `[data-mark="${name}"]`)} { background: color-mix(in srgb, #fff 10%, var(--s${k + 1})); ${slice(DOME[k])} }
  ${MOVING} [data-role="litpi.sun"][data-mark="${name}"] { background: var(--s${k + 1}); }
  ${MOVING} [data-role="litpi.sun"][data-mark="${name}"]::before { content: ''; position: absolute; inset: 0; opacity: 0; background: ${GLOW} 0 0 / ${px(8)} 100%; animation: litpi-drift 4s steps(8) infinite, litpi-glow 3s ease-in-out infinite -${(k * 0.72).toFixed(2)}s; }`).join('\n  ')}
  ${part('sky')}::before, ${part('sky')}::after { position: absolute; top: 0; right: 0; width: ${px(NEAR + SUN + SKY)}; white-space: pre; color: transparent; background-clip: text; }
  ${part('sky')}::before { opacity: 0.6; }
  ${['up', 'middle'].map((name, k) => `${part('sky', `[data-mark="${name}"]`)}::before { content: ${stars(k, '.')}; background-image: ${starlight(k)}; } ${part('sky', `[data-mark="${name}"]`)}::after { content: ${stars(k, '+*')}; background-image: ${starlight(k)}; }`).join('\n  ')}
  ${part('sky', '.busy')}::before, ${part('sky', '.busy')}::after { clip-path: inset(0 ${px(SKY)} 0 0); }
  ${part('sky', '[data-mark="sea"]')}::before, ${part('sky', '[data-mark="sea"]')}::after { width: ${px(FAR + SUN + SKY)}; opacity: 1; }
  ${part('sky', '[data-mark="sea"]')}::before { content: ${sea('.')}; background-image: ${water(42)}; } ${part('sky', '[data-mark="sea"]')}::after { content: ${sea('-~')}; background-image: ${water(68)}; }
  ${CARD}[data-mark="idle"] [data-role="litpi.sky"]::before, ${CARD}[data-mark="idle"] [data-role="litpi.sky"]::after { opacity: 0.45; }
  ${MOVING} [data-role="litpi.sky"]::before, ${MOVING} [data-role="litpi.sky"]::after { animation: litpi-twinkle 3.7s steps(${TWINKLE}) infinite; }
  ${MOVING} [data-role="litpi.sky"][data-mark="sea"]::before, ${MOVING} [data-role="litpi.sky"][data-mark="sea"]::after { animation: litpi-sea ${TURN.toFixed(2)}s steps(${SEA}) infinite; }
}
/* The evening goes where a card of the usual width needs its place for the blocked rows. */
@container litpi (width < ${px(105)}) {
  ${CARD}:has([data-role="litpi.blocked"]) [data-role="litpi.sky"] { display: none; }
  ${CARD}:has([data-role="litpi.blocked"]) [data-role="litpi.body"] > [data-role="litpi.live"] { position: static; padding-left: ${px(2)}; max-width: none; }
}
/* A narrow chat keeps the words short, and a low one, as over the keyboard of a phone, keeps one row above the input and one below. */
@container litpi (width < 460px) { ${part('next')}, ${part('more')}, ${part('track')}, ${part('live')} { display: none; } }
${low(':has([data-role="litpi.low"])')}
@media (max-height: 600px) { ${low('')} }
@keyframes litpi-walk { to { transform: translateX(${px(5)}); } }
@keyframes litpi-hop { to { transform: translateX(${px(2)}); } }
@keyframes litpi-spin { to { transform: translateY(-${ROW * 4}px); } }
@keyframes litpi-breath { 50% { filter: brightness(1.14) saturate(0.85); } }
@keyframes litpi-sweep { from { background-position: -80% 0; } 75%, to { background-position: 180% 0; } }
@keyframes litpi-open { from { clip-path: inset(0 70% 0 0); filter: brightness(1.9); } 60% { clip-path: inset(0 0 0 0); } to { clip-path: inset(0 0 0 0); filter: brightness(1); } }
@keyframes litpi-comet { from { background-position: -${px(12)} 0; } 50%, to { background-position: calc(100% + ${px(12)}) 0; } }
@keyframes litpi-comet-back { from, 50% { background-position: calc(100% + ${px(12)}) 0; } to { background-position: -${px(12)} 0; } }
@keyframes litpi-drift { to { background-position: ${px(-8)} 0; } }
@keyframes litpi-glow { 0%, 100% { opacity: 0; } 50% { opacity: 1; } }
@keyframes litpi-twinkle { to { transform: translateY(-${ROW * TWINKLE}px); } }
@keyframes litpi-sea { to { transform: translateY(-${ROW * SEA}px); } }
@media (prefers-reduced-motion: reduce) { ${CARD} *, ${CARD} *::before, ${CARD} *::after { animation: none !important; } }
`;
